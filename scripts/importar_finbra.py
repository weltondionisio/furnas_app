"""Exporta as receitas FINBRA da planilha unificada, sem somar linhas repetidas."""
from pathlib import Path
from decimal import Decimal
import argparse,csv,hashlib,json,math,re
import openpyxl

ROOT=Path(__file__).resolve().parents[1]
MUNICIPIOS={'1505536':'Parauapebas','1504208':'Marabá'}
RESUMO={
 'finbra_receitas_exceto_intra_orcamentarias_receita_bruta_brl',
 'finbra_ro1_0_0_0_00_0_0_receita_bruta_brl',
 'finbra_ro1_1_0_0_00_0_0_receita_bruta_brl',
 'finbra_ro1_7_0_0_00_0_0_receita_bruta_brl',
 'finbra_ro2_0_0_0_00_0_0_receita_bruta_brl',
 'finbra_receitas_intra_orcamentarias_receita_bruta_brl',
 'finbra_total_receitas_receita_bruta_brl',
 'finbra_total_receitas_deducao_fundeb_brl',
 'finbra_total_receitas_outras_deducoes_brl'
}
OBS='Receitas brutas e deduções são medidas distintas. Contas agregadas contêm subcontas e não devem ser somadas entre si. Ausência de declaração permanece nula, não é convertida em zero.'

# Leitura dos valores por conta, natureza da receita e exercício fiscal.
def importar(planilha,app=ROOT,auditoria=None):
 '''Importa as receitas e deduções municipais do FINBRA/SICONFI.'''
 planilha=Path(planilha);app=Path(app)
 w=openpyxl.load_workbook(planilha,read_only=True,data_only=True)
 try:
  rows=list(w['Base'].values);header=rows[0];records=[dict(zip(header,r)) for r in rows[1:] if r and r[0] is not None]
  source=list(w['Dicionario'].values);start=next(i for i,r in enumerate(source) if 'variavel' in r);positions={key:i for i,key in enumerate(source[start]) if key}
  dictionary={r[positions['variavel']]:{k:r[i] for k,i in positions.items()} for r in source[start+1:] if r[positions['variavel']]}
 finally:w.close()
 groups={code:[r for r in records if str(r['codigo_municipio'])==code] for code in MUNICIPIOS}
 if any(not r for r in groups.values()):raise ValueError('A planilha deve conter os dois municípios do projeto.')
 years={r.get('ano_finbra') for rows in groups.values() for r in rows}
 if len(years)!=1 or next(iter(years)) is None:raise ValueError('Exercício FINBRA ausente ou conflitante.')
 year=int(next(iter(years)));columns=[h for h in header if isinstance(h,str) and h.startswith('finbra_') and h.endswith('_brl')]
 if not columns:raise ValueError('A planilha não contém as colunas de receitas FINBRA.')
 raw={}
 if auditoria:
  for r in json.loads(Path(auditoria).read_text(encoding='utf-8'))['target_rows']:
   key=(str(r['Cod.IBGE']),r['Identificador da Conta'],r['Coluna'])
   if key in raw:raise ValueError('Conta duplicada no CSV de auditoria.')
   raw[key]=Decimal(r['Valor'].replace('.','').replace(',','.'))
 layers=[]
 for column in columns:
  d=dictionary[column];desc=d['descricao'];account=desc.split('Identificador da conta: ',1)[1].rstrip('.')
  label=desc.split(' — ',1)[0];label=re.sub(r'^\d[\d.]*\s*-\s*','',label)
  kind='Deduções - FUNDEB' if 'deducao_fundeb' in column else 'Outras Deduções' if 'outras_deducoes' in column else 'Receitas Brutas Realizadas'
  # A grafia da coluna vem do dicionário, inclusive "Deduções - Outras Deduções".
  source_kind=desc.split(' — ',1)[1].split('. Identificador',1)[0]
  values={}
  for code,rows in groups.items():
   distinct={r.get(column) for r in rows if r.get(column) is not None}
   if len(distinct)>1:raise ValueError(f'Valores conflitantes por faixa etária: {column}/{code}.')
   value=next(iter(distinct),None)
   if value is not None and (not isinstance(value,(int,float)) or isinstance(value,bool) or not math.isfinite(value)):raise ValueError(f'Valor fiscal não numérico: {column}/{code}.')
   if auditoria:
    expected=raw.get((code,account,source_kind))
    if (value is None)!=(expected is None) or value is not None and abs(Decimal(str(value))-expected)>Decimal('.005'):raise ValueError(f'Divergência em relação ao CSV original: {column}/{code}.')
   values[code]=value
  visible=all(v is not None for v in values.values())
  layers.append({'id':column,'nome':f'{label} — {source_kind}','familia':'socioeconomica','tema':'finbra_receitas' if kind=='Receitas Brutas Realizadas' else 'finbra_deducoes','fonte':'FINBRA/SICONFI · DCA','fonte_url':'https://siconfi.tesouro.gov.br/siconfi/pages/public/consulta_finbra/finbra_list.jsf','periodo':str(year),'tipo':'municipal','unidade':'R$ nominais','status':'disponivel','valores':values,'exibir_app':visible,'resumo_panorama':column in RESUMO,'descricao':desc,'observacao':OBS,'fiscal':True,'conta_siconfi':account,'natureza':source_kind,'proveniencia':{**d,'arquivo_origem':planilha.name,'aba':'Base','regra':'um valor por município; repetições por faixa etária não são somadas'}})
 meta={'arquivo_origem':planilha.name,'sha256_planilha':hashlib.sha256(planilha.read_bytes()).hexdigest(),'exercicio':year,'tabela':'DCA — Anexo I-C — Receitas Orçamentárias','n_variaveis_origem':len(layers),'n_variaveis_comparaveis':sum(l['exibir_app'] for l in layers),'criterio_exibicao':'Contas informadas nos dois municípios; as demais permanecem preservadas no arquivo de dados.','observacao':OBS}
 data={'versao':1,'metadados':meta,'temas':{'finbra_receitas':{'nome':'Finanças públicas · Receitas','familia':'socioeconomica'},'finbra_deducoes':{'nome':'Finanças públicas · Deduções','familia':'socioeconomica'}},'camadas':layers}
 target=app/'site/data';target.mkdir(parents=True,exist_ok=True)
 (target/'finbra.json').write_text(json.dumps(data,ensure_ascii=False,allow_nan=False,separators=(',',':')),encoding='utf-8')
 with (target/'finbra_municipios.csv').open('w',newline='',encoding='utf-8-sig') as f:
  writer=csv.writer(f,delimiter=';');writer.writerow(['codigo_municipio','nome_municipio','ano_finbra',*columns])
  for code,name in MUNICIPIOS.items():writer.writerow([code,name,year,*['' if l['valores'][code] is None else str(l['valores'][code]).replace('.',',') for l in layers]])
 print(f"FINBRA {year}: {len(layers)} variáveis na fonte; {meta['n_variaveis_comparaveis']} comparáveis nos dois municípios.")
 return data

if __name__=='__main__':
 p=argparse.ArgumentParser(description=__doc__);p.add_argument('planilha',type=Path);p.add_argument('--app',type=Path,default=ROOT);p.add_argument('--auditoria',type=Path);a=p.parse_args();importar(a.planilha,a.app,a.auditoria)
