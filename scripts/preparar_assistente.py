"""Indexa a planilha e os rasters locais para o assistente; não altera os originais."""
from pathlib import Path
from datetime import datetime, timezone
from collections import Counter, defaultdict
import argparse
import hashlib
import json
import math
import csv
import numpy as np
import openpyxl

ROOT=Path(__file__).resolve().parents[1]

def gravar(path,data):
    '''Grava a estrutura de dados em JSON codificado em UTF-8.'''
    path.parent.mkdir(parents=True,exist_ok=True)
    tmp=path.with_suffix('.tmp.json');tmp.write_text(json.dumps(data,ensure_ascii=False,allow_nan=False,separators=(',',':')),encoding='utf-8');tmp.replace(path)

def ler(path,padrao=None):
    '''Lê o JSON local, usando o valor padrão quando previsto.'''
    return json.loads(path.read_text(encoding='utf-8-sig')) if path.exists() else padrao

def assinatura(data):
    '''Gera a assinatura usada para relacionar a estatística à versão dos dados.'''
    return hashlib.sha256(json.dumps(data,ensure_ascii=False,sort_keys=True,default=str).encode()).hexdigest()

def origem_raster(app,layer,code,local):
    '''Localiza o GeoTIFF de origem da camada e do município.'''
    pasta=app/'dados_brutos'/('worldclim' if layer['id'].startswith('bio_') else 'mapbiomas')
    candidatos=[]
    if layer['id'].startswith('bio_'):candidatos.append(pasta/f"Bio_{int(layer['id'][-2:]):02d}_recorte.tif")
    else:
        produto=local.get(layer.get('origem_id'),{})
        for r in produto.get('arquivos',[]):
            if str(r.get('codigo_municipio'))==code:
                for key in ['raster_app','arquivo_local']:
                    if r.get(key):
                        raw=Path(r[key]);candidatos.extend([raw if raw.is_absolute() else pasta/raw,pasta/str(r[key]).replace('\\','/').split('/')[-1]])
        if layer.get('origem_id'):candidatos.append(pasta/f"{layer['origem_id']}_2025.tif")
    fonte=layer.get('territorios',{}).get(code,{}).get('fonte_arquivo')
    if fonte:candidatos.append(pasta/str(fonte).replace('\\','/').split('/')[-1])
    return next((p for p in candidatos if p.is_file()),None)

def medir(arquivo,geometria,layer,code,fator):
    '''Calcula estatísticas nos pixels válidos dentro da geometria selecionada.'''
    import rasterio
    from rasterio.features import geometry_mask, geometry_window
    from rasterio.warp import transform_geom
    from rasterio.windows import Window, transform as wtransform
    from pyproj import CRS
    cat=layer['tipo']=='raster_categorico';contagem=Counter();areas=defaultdict(float);n=0;media=0.;m2=0.;minimo=maximo=None;area_total=0.
    with rasterio.open(arquivo) as src:
        if src.crs is None or src.count!=1:raise ValueError('Esperado raster de banda única com CRS.')
        geom=transform_geom(4326,src.crs,geometria)
        try:limite=geometry_window(src,[geom]).intersection(Window(0,0,src.width,src.height))
        except rasterio.errors.WindowError:raise ValueError('Raster fora do município.')
        c0,r0=math.floor(limite.col_off),math.floor(limite.row_off);c1,r1=math.ceil(limite.col_off+limite.width),math.ceil(limite.row_off+limite.height)
        escala=float(src.scales[0]) if not cat else 1.;offset=float(src.offsets[0]) if not cat else 0.
        crs=CRS.from_user_input(src.crs);geod=crs.get_geod() if crs.is_geographic and src.transform.b==0 and src.transform.d==0 else None
        area_ok=geod is not None
        for row in range(r0,r1,1024):
            for col in range(c0,c1,1024):
                janela=Window(col,row,min(1024,c1-col),min(1024,r1-row));data=src.read(1,window=janela,masked=True)
                valido=geometry_mask([geom],out_shape=data.shape,transform=wtransform(janela,src.transform),invert=True)&~np.ma.getmaskarray(data)&np.isfinite(data.data)
                if not valido.any():continue
                raw=data.data[valido];weights=None
                if area_ok:
                    tr=src.transform;x0=tr.c+col*tr.a;x1=x0+tr.a
                    rows=np.arange(row,row+data.shape[0]);lat0=tr.f+rows*tr.e;lat1=lat0+tr.e
                    areas_linha=np.array([abs(geod.polygon_area_perimeter([x0,x1,x1,x0],[a,a,b,b])[0])/10000 for a,b in zip(lat0,lat1)])
                    weights=np.broadcast_to(areas_linha[:,None],data.shape)[valido];area_total+=float(weights.sum())
                if cat:
                    if not np.all(raw==np.floor(raw)):raise ValueError('Classe não inteira no raster.')
                    unicos,counts=np.unique(raw,return_counts=True)
                    for key,q in zip(unicos.tolist(),counts.tolist()):
                        codigo=int(key)
                        if str(codigo) not in layer.get('legenda',{}):raise ValueError(f'Classe {codigo} sem legenda.')
                        contagem[codigo]+=int(q)
                        if weights is not None:areas[codigo]+=float(weights[raw==codigo].sum())
                else:
                    values=(raw.astype('float64')*escala+offset)*fator;k=values.size;mean=float(values.mean());delta=mean-media
                    m2+=float(np.square(values-mean).sum())+delta*delta*n*k/(n+k);media+=delta*k/(n+k)
                    minimo=float(values.min()) if minimo is None else min(minimo,float(values.min()));maximo=float(values.max()) if maximo is None else max(maximo,float(values.max()))
                n+=int(raw.size)
        if not n:raise ValueError('Sem pixels válidos dentro do município.')
        published=layer['territorios'][code].get('estatisticas',{})
        if n!=published.get('n_pixels'):raise ValueError(f"Contagem diverge do app ({n} versus {published.get('n_pixels')}). Prepare os mapas novamente antes do índice.")
        if cat:
            esperado={int(c['codigo']):int(c['n_pixels']) for c in published.get('classes',[])}
            if dict(contagem)!=esperado:raise ValueError('As classes divergem das estatísticas publicadas no app.')
        elif not math.isclose(media,published.get('media',float('nan')),rel_tol=1e-7,abs_tol=1e-7):raise ValueError('A média do raster diverge da publicada no app. Confira os fatores de escala e prepare os mapas novamente.')
        result={'arquivo':arquivo.name,'n_pixels':n,'crs':str(src.crs),'resolucao':list(src.res),'escala_metadado':escala,'offset_metadado':offset,'fator_adicional':fator,'area_ha_disponivel':area_ok,'area_valida_ha':area_total if area_ok else None,'metodo_area':'área geodésica dos pixels por linha, grade geográfica sem rotação' if area_ok else 'área não calculada para este CRS/grade'}
        if cat:result['classes']=[{'codigo':k,'rotulo':layer['legenda'][str(k)]['rotulo'],'n_pixels':v,'percentual':100*v/n,'area_ha':areas[k] if area_ok else None} for k,v in sorted(contagem.items())]
        else:result.update(media=media,minimo=minimo,maximo=maximo,dp_pixels=math.sqrt(max(0,m2)/(n-1)) if n>1 else None,metodo_dp='desvio padrão amostral dos pixels válidos, ddof=1',metodo_media='média aritmética dos pixels válidos dentro do limite municipal')
        return result

def planilha_info(app,censo,camadas,arquivo=None):
    '''Reúne a procedência dos dados municipais para o assistente.'''
    pasta=app/'dados_brutos/censo';nome=censo.get('qualidade',{}).get('arquivo_origem')
    p=Path(arquivo) if arquivo else pasta/str(nome or 'Censo_2022_Parauapebas_Maraba_Unificado.xlsx')
    if not p.exists():raise FileNotFoundError('Planilha de origem não encontrada em dados_brutos/censo.')
    w=openpyxl.load_workbook(p,read_only=True,data_only=True)
    try:
        if 'Base' not in w.sheetnames:raise ValueError('A planilha deve conter a aba Base.')
        rows=list(w['Base'].values);header=list(rows[0]);registros=[dict(zip(header,r)) for r in rows[1:] if r and r[0] is not None]
        for layer in camadas:
            if layer['tipo']!='municipal' or layer['id'] not in header:continue
            for code,expected in layer.get('valores',{}).items():
                vals={r[layer['id']] for r in registros if str(r.get('codigo_municipio'))==code and r.get(layer['id']) is not None}
                if len(vals)>1:raise ValueError(f'Valores municipais conflitantes na planilha: {layer["id"]}/{code}.')
                actual=next(iter(vals),None)
                if actual!=expected and not (isinstance(actual,(int,float)) and isinstance(expected,(int,float)) and math.isclose(actual,expected,rel_tol=1e-9,abs_tol=1e-9)):raise ValueError(f'A planilha diverge do app: {layer["id"]}/{code}. Importe o Censo novamente antes do índice.')
        return {'arquivo':p.name,'sha256':hashlib.sha256(p.read_bytes()).hexdigest(),'abas':w.sheetnames,'aba_principal':'Base','n_linhas':len(registros),'n_colunas':len(header),'n_municipios':len({str(r.get('codigo_municipio')) for r in registros}),'variaveis_no_app':[c['id'] for c in camadas if c['id'] in header],'regra':'valores municipais repetidos por faixa etária são usados uma vez por município; nunca são somados entre linhas repetidas'}
    finally:w.close()

# Consolidação da procedência e das estatísticas recuperadas pelo assistente.
def preparar(app=None,ler_rasters=True,planilha=None):
    '''Prepara as estatísticas e as fontes consultadas pelo assistente.'''
    app=Path(app or ROOT).resolve();data=app/'site/data';catpath=data/'catalogo.json';raw=catpath.read_bytes();catalogo=json.loads(raw.decode('utf-8-sig'));censo=ler(data/'censo.json',{});cfg=ler(data/'configuracao_app.json',{})
    old=ler(data/'assistente_extra.json',{});local=ler(app/'dados_brutos/mapbiomas/catalogo_local.json',{});config=ler(app/'configuracao_dados.json',{});geo=ler(data/'municipios.geojson',{})
    geometrias={str(f['properties']['codigo_municipio']):f['geometry'] for f in geo.get('features',[])}
    camadas=[c for c in catalogo['camadas'] if c.get('exibir_app') is not False and c['id'] not in cfg.get('camadas_excluidas',[]) and (c['tipo'] in ['municipal','faixa_etaria'] or any(t.get('status')=='disponivel' for t in c.get('territorios',{}).values()))]
    result={'versao':1,'catalogo_sha256':hashlib.sha256(raw).hexdigest(),'gerado_em':datetime.now(timezone.utc).isoformat(),'planilhas':[],'rasters':{},'pendencias':[]}
    try:result['planilhas'].append(planilha_info(app,censo,camadas,planilha));print('Planilha validada com o catálogo do app.')
    except Exception as e:result['pendencias'].append({'variavel':'planilha','municipio':'','problema':str(e)});print('Planilha:',str(e))
    rast=[c for c in camadas if c['tipo'].startswith('raster')]
    for i,layer in enumerate(rast,1):
        feitos=0
        for code,info in layer.get('territorios',{}).items():
            if info.get('status')!='disponivel' or code not in geometrias:continue
            arquivo=origem_raster(app,layer,code,local)
            if arquivo is None:
                result['pendencias'].append({'variavel':layer['nome'],'municipio':code,'problema':'Raster de origem não encontrado; permanecem disponíveis as estatísticas já publicadas no app.'});continue
            fator=float(info.get('estatisticas',{}).get('fator_adicional',config.get('worldclim',{}).get('fatores_adicionais',{}).get(layer['id'],1))) if layer['id'].startswith('bio_') else 1.
            sig=assinatura({'arquivo':str(arquivo.resolve()),'tamanho':arquivo.stat().st_size,'mtime':arquivo.stat().st_mtime_ns,'geometria':geometrias[code],'estatisticas':info.get('estatisticas'),'fator':fator,'legenda':layer.get('legenda')})
            cached=old.get('rasters',{}).get(layer['id'],{}).get(code)
            try:
                if cached and cached.get('assinatura')==sig:extra=cached
                elif ler_rasters:extra=medir(arquivo,geometrias[code],layer,code,fator);extra['assinatura']=sig
                else:continue
                result['rasters'].setdefault(layer['id'],{})[code]=extra;feitos+=1
            except Exception as e:result['pendencias'].append({'variavel':layer['nome'],'municipio':code,'problema':str(e)})
        print(f'{i}/{len(rast)} — {layer["nome"]}: {feitos} municípios indexados',flush=True)
    if catpath.read_bytes()!=raw:raise RuntimeError('O catálogo mudou durante a preparação. Execute novamente para não misturar versões.')
    gravar(data/'assistente_extra.json',result)
    pasta=app/'dados_brutos/diagnostico';pasta.mkdir(parents=True,exist_ok=True)
    with (pasta/'pendencias_assistente.csv').open('w',newline='',encoding='utf-8-sig') as f:
        w=csv.DictWriter(f,fieldnames=['variavel','municipio','problema'],delimiter=';');w.writeheader();w.writerows(result['pendencias'])
    print(f"Índice atualizado: {len(result['planilhas'])} planilha(s), {sum(len(v) for v in result['rasters'].values())} recortes de rasters, {len(result['pendencias'])} pendências.")
    continuas=[(c,code) for c in rast if c['tipo']=='raster_continuo' for code,info in c.get('territorios',{}).items() if info.get('status')=='disponivel']
    com_dp=sum(isinstance(result['rasters'].get(c['id'],{}).get(code,{}).get('dp_pixels'),(int,float)) for c,code in continuas)
    print(f'DP espacial disponível em {com_dp}/{len(continuas)} recortes contínuos. Os demais serão identificados no assistente como DP indisponível, sem inventar valores.')
    print('Os resumos municipais existentes continuam sendo lidos diretamente do catálogo do app. Nenhum original foi alterado.')
    return result

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('--app',type=Path);p.add_argument('--sem-rasters',action='store_true');p.add_argument('--planilha',type=Path);a=p.parse_args();preparar(a.app,not a.sem_rasters,a.planilha)
