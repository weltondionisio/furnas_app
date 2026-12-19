"""Gera PNGs georreferenciados e estatísticas dos TIFFs locais.

Os originais são preservados. Imagens categóricas usam vizinho mais próximo;
imagens contínuas usam interpolação bilinear. Estatísticas usam os pixels
originais válidos, antes da redução da imagem. Não há rasters simulados.
"""
from collections import Counter
from pathlib import Path
import argparse
import json
import math
import numpy as np
import rasterio
from rasterio.enums import Resampling
from rasterio.features import geometry_mask, geometry_window
from rasterio.transform import from_bounds
from rasterio.vrt import WarpedVRT
from rasterio.warp import transform_geom, transform_bounds
from rasterio.windows import Window, transform as window_transform
from PIL import Image
from catalogo import MUNICIPIOS
from importar_censo import ROOT, gravar_json

CORES_CONTINUAS = ["#edf4d7", "#9bd1b4", "#369d97", "#08787c", "#154b66"]
CORES_TEMPERATURA = ["#d8eee5", "#a1d1ba", "#eedca4", "#d59a65", "#ab594f"]


def normalizar_legenda(legenda):
    '''Padroniza o identificador e a apresentação das classes do raster.'''
    saida = {}
    for codigo, item in legenda.items():
        nome = item["rotulo"].replace("Outras Área não Vegetadas", "Outras áreas não vegetadas").replace("Outras Áreas não Vegetadas", "Outras áreas não vegetadas").replace("Sem Substância", "Sem substância associada no cadastro")
        saida[str(codigo)] = {"rotulo": nome, "cor": item["cor"]}
    return saida


def blocos_recortados(src, geometry):
    '''Percorre as janelas de pixels que intersectam a geometria.'''
    geometria = transform_geom("EPSG:4326", src.crs, geometry)
    try:
        limite = geometry_window(src, [geometria]).intersection(Window(0, 0, src.width, src.height))
    except rasterio.errors.WindowError:
        return
    c0, r0 = math.floor(limite.col_off), math.floor(limite.row_off)
    c1, r1 = math.ceil(limite.col_off+limite.width), math.ceil(limite.row_off+limite.height)
    for row in range(r0, r1, 1024):
        for col in range(c0, c1, 1024):
            janela = Window(col, row, min(1024,c1-col), min(1024,r1-row))
            dados = src.read(1, window=janela, masked=True)
            dentro = geometry_mask([geometria], out_shape=dados.shape, transform=window_transform(janela,src.transform), invert=True)
            valido = dentro & ~np.ma.getmaskarray(dados) & np.isfinite(dados.data)
            yield dados.data[valido]


def estatisticas(arquivo, geometria, categorico, legenda, fator_extra=1.0):
    '''Resume os valores válidos de uma camada recortada.'''
    contagens = Counter(); n = 0; soma = 0.0; minimo = maximo = None
    with rasterio.open(arquivo) as src:
        if src.crs is None:
            raise ValueError("Raster sem CRS: informe a projeção correta antes de importar.")
        if src.count != 1:
            raise ValueError("Esperado um TIFF de banda única.")
        escala = float(src.scales[0]) if not categorico else 1.0
        offset = float(src.offsets[0]) if not categorico else 0.0
        for valores in blocos_recortados(src, geometria):
            if not valores.size:
                continue
            if categorico:
                if not np.all(valores == np.floor(valores)):
                    raise ValueError("Valores não inteiros em uma camada categórica.")
                unicos, totais = np.unique(valores, return_counts=True)
                for codigo, total in zip(unicos.tolist(), totais.tolist()):
                    chave = str(int(codigo))
                    if chave not in legenda:
                        raise ValueError(f"Código {codigo} sem legenda. A imagem não foi gerada para evitar um rótulo incorreto.")
                    contagens[int(codigo)] += int(total)
            else:
                valores = (valores.astype('float64')*escala+offset)*fator_extra
                soma += float(valores.sum(dtype='float64'))
                minimo = float(valores.min()) if minimo is None else min(minimo,float(valores.min()))
                maximo = float(valores.max()) if maximo is None else max(maximo,float(valores.max()))
            n += int(valores.size)
    resultado = {"n_pixels": n}
    if categorico:
        resultado["classes"] = [{"codigo": int(k), "n_pixels": int(v)} for k,v in sorted(contagens.items())]
    else:
        resultado.update({"minimo": minimo, "maximo": maximo, "media": soma/n if n else None, "fator_metadado": escala, "offset_metadado": offset, "fator_adicional": fator_extra})
    return resultado


def limites_geometria(geom):
    '''Converte a extensão da geometria para os limites do mapa.'''
    coords=[]
    def visitar(x):
        '''Percorre a geometria para reunir as coordenadas do perímetro.'''
        if isinstance(x[0],(int,float)):
            coords.append(x[:2])
        else:
            for filho in x: visitar(filho)
    visitar(geom["coordinates"])
    a=np.asarray(coords)
    return float(a[:,0].min()),float(a[:,1].min()),float(a[:,0].max()),float(a[:,1].max())


def imagem(arquivo, geometria, destino, categorico, legenda, escala_cor, max_lado=1800, fator_extra=1):
    '''Gera a sobreposição visual do raster recortado.'''
    oeste,sul,leste,norte=limites_geometria(geometria)
    left,bottom,right,top=transform_bounds('EPSG:4326','EPSG:3857',oeste,sul,leste,norte)
    largura=right-left;altura=top-bottom
    w=max(1,round(max_lado*largura/max(largura,altura)))
    h=max(1,round(max_lado*altura/max(largura,altura)))
    transform=from_bounds(left,bottom,right,top,w,h)
    geom3857=transform_geom('EPSG:4326','EPSG:3857',geometria)
    with rasterio.open(arquivo) as src:
        # Alpha explícito preserva a máscara de validade no WarpedVRT.
        with WarpedVRT(src,crs='EPSG:3857',transform=transform,width=w,height=h,add_alpha=True,resampling=Resampling.nearest if categorico else Resampling.bilinear) as vrt:
            a=vrt.read(1,masked=True)
            valido=~np.ma.getmaskarray(a)&np.isfinite(a.data)
            valido &= geometry_mask([geom3857],out_shape=(h,w),transform=transform,invert=True)
            valores=a.data.astype('float64')
            if not categorico:
                valores=(valores*float(src.scales[0])+float(src.offsets[0]))*fator_extra
    rgba=np.zeros((h,w,4),dtype='uint8')
    if categorico:
        for codigo,classe in legenda.items():
            cor=tuple(int(classe['cor'][i:i+2],16) for i in (1,3,5))
            rgba[valido & (valores==int(codigo)),:3]=cor
    else:
        low,high=escala_cor['min'],escala_cor['max']
        cores=np.asarray([[int(c[i:i+2],16) for i in (1,3,5)] for c in escala_cor['cores']],dtype=float)
        t=np.clip((valores-low)/(high-low),0,1) if high!=low else np.full(valores.shape,.5)
        t=np.nan_to_num(t,nan=0,posinf=1,neginf=0)
        pos=t*(len(cores)-1);idx=np.minimum(pos.astype(int),len(cores)-2);frac=(pos-idx)[...,None]
        rgb=cores[idx]*(1-frac)+cores[idx+1]*frac
        rgba[...,:3]=np.round(rgb).astype('uint8')
    rgba[...,3]=np.where(valido,255,0).astype('uint8')
    destino.parent.mkdir(parents=True,exist_ok=True)
    temporario=destino.with_suffix('.tmp.png')
    Image.fromarray(rgba).save(temporario,optimize=True)
    temporario.replace(destino)
    return {"imagem":destino.relative_to(ROOT/'site').as_posix(),"bounds":[[sul,oeste],[norte,leste]],"largura":w,"altura":h}


# Processamento local das camadas e registro do catálogo para a interface.
def preparar(config_path=None, apenas=None):
    '''Recorta, mede e exporta os rasters utilizados nos mapas.'''
    config=json.loads((config_path or ROOT/'configuracao_dados.json').read_text(encoding='utf-8-sig'))
    path=ROOT/'site/data/catalogo.json';catalogo=json.loads(path.read_text(encoding='utf-8'))
    geo=json.loads((ROOT/'site/data/municipios.geojson').read_text(encoding='utf-8'))
    geometrias={f['properties']['codigo_municipio']:f['geometry'] for f in geo['features']}
    local_path=ROOT/'dados_brutos/mapbiomas/catalogo_local.json'
    mb=json.loads(local_path.read_text(encoding='utf-8')) if local_path.exists() else {}
    cfgclima=config.get('worldclim',{});relatorio=[];imagens=0
    for camada in catalogo['camadas']:
        if not camada['tipo'].startswith('raster') or (apenas and camada['id'] not in apenas):continue
        print('Preparando:',camada['nome'],flush=True)
        categorico=camada['tipo']=='raster_categorico';entradas={}
        if categorico or camada.get('origem_id') in mb:
            produto=mb.get(camada['origem_id'])
            if not produto:continue
            camada['periodo']=produto['periodo'];camada['legenda']=normalizar_legenda(produto.get('classes_por_codigo',{}))
            for r in produto.get('arquivos',[]):
                code=str(r['codigo_municipio'])
                if code not in MUNICIPIOS:continue
                if r.get('arquivo_local'):
                    entradas[code]=ROOT/'dados_brutos/mapbiomas'/r['arquivo_local']
                else:
                    camada['territorios'][code]={"status":'fora_da_cobertura' if r['status']=='fora_da_cobertura_geografica' else r['status']}
        else:
            arquivo=ROOT/'dados_brutos/worldclim'/f"Bio_{int(camada['id'][-2:]):02d}_recorte.tif"
            if not arquivo.exists():continue
            entradas={c:arquivo for c in MUNICIPIOS}
            camada['periodo']=cfgclima.get('periodo') or '1970–2000'
            camada['versao_fonte']=cfgclima.get('versao','Não informada')
            camada['unidade']=cfgclima.get('unidades_personalizadas',{}).get(camada['id'],camada['unidade'])
        fator=float(cfgclima.get('fatores_adicionais',{}).get(camada['id'],1)) if camada['id'].startswith('bio_') else 1
        estat={}
        for code,arquivo in entradas.items():
            try:
                s=estatisticas(arquivo,geometrias[code],categorico,camada.get('legenda',{}),fator)
                if not s['n_pixels']:
                    camada['territorios'][code]={"status":"sem_pixels_validos"};continue
                estat[code]=s
            except Exception as exc:
                camada['territorios'][code]={"status":"erro","mensagem":str(exc)}
                relatorio.append({"variavel":camada['id'],"codigo_municipio":code,"problema":str(exc)})
        if not estat:continue
        if not categorico:
            camada['escala']={"min":min(s['minimo'] for s in estat.values()),"max":max(s['maximo'] for s in estat.values()),"cores":CORES_TEMPERATURA if camada['unidade']=='°C' else CORES_CONTINUAS}
        for code,s in estat.items():
            destino=ROOT/'site/data/camadas'/camada['id']/f'{code}.png'
            try:
                preview=imagem(entradas[code],geometrias[code],destino,categorico,camada.get('legenda',{}),camada.get('escala'),int(config.get('max_lado_imagem',1800)),fator)
                camada['territorios'][code]={"status":"disponivel","estatisticas":s,"fonte_arquivo":entradas[code].name,**preview};imagens+=1
            except Exception as exc:
                camada['territorios'][code]={"status":"erro","mensagem":str(exc)}
                relatorio.append({"variavel":camada['id'],"codigo_municipio":code,"problema":str(exc)})
        camada['status']='disponivel' if any(v.get('status')=='disponivel' for v in camada['territorios'].values()) else 'sem_pixels_validos'
        gravar_json(path,catalogo)
    gravar_json(path,catalogo)
    gravar_json(ROOT/'dados_brutos/relatorio_importacao.json',relatorio)
    from verificar_disponibilidade import auditar
    auditar(ROOT)
    print(f'Concluído: {imagens} imagens geradas; {len(relatorio)} pendências. Ver dados_brutos/relatorio_importacao.json.')
    if relatorio:raise SystemExit(2)


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--config',type=Path)
    parser.add_argument('--apenas',nargs='*',help='IDs, por exemplo bio_01 mb_cobertura_30m')
    args=parser.parse_args();preparar(args.config,args.apenas)
