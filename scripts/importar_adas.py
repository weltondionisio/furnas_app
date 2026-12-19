"""Converte os dois KMZ fornecidos pela equipe em demarcações GeoJSON para o app."""
from pathlib import Path
from zipfile import ZipFile
import argparse,hashlib,json,math
import xml.etree.ElementTree as ET

ROOT=Path(__file__).resolve().parents[1]

def anel(elemento):
 '''Lê as coordenadas de um anel do perímetro.'''
 if elemento is None or not elemento.text:raise ValueError('Anel sem coordenadas no KML.')
 pontos=[]
 for token in elemento.text.split():
  values=[float(v) for v in token.split(',')]
  if len(values)<2:raise ValueError('Coordenada KML incompleta.')
  lon,lat=values[:2]
  if not all(math.isfinite(v) for v in [lon,lat]) or not -180<=lon<=180 or not -90<=lat<=90:raise ValueError('Coordenada fora do intervalo WGS84.')
  pontos.append([lon,lat])
 if len(pontos)<4 or pontos[0]!=pontos[-1]:raise ValueError('O perímetro deve ter um anel fechado no arquivo original.')
 return pontos

def converter(arquivo,identificador,nome,fase,observacao):
 '''Converte a geometria do projeto para uma feição GeoJSON.'''
 arquivo=Path(arquivo);poligonos=[];nomes=[]
 with ZipFile(arquivo) as pacote:
  for member in pacote.infolist():
   if not member.filename.lower().endswith('.kml'):continue
   if member.file_size>20_000_000:raise ValueError('KML excede o tamanho esperado para os perímetros.')
   xml=ET.fromstring(pacote.read(member))
   for placemark in xml.findall('.//{*}Placemark'):
    original=placemark.find('{*}name')
    if original is not None and original.text:nomes.append(original.text)
    for polygon in placemark.findall('.//{*}Polygon'):
     exterior=anel(polygon.find('{*}outerBoundaryIs/{*}LinearRing/{*}coordinates'))
     interiores=[anel(e) for e in polygon.findall('{*}innerBoundaryIs/{*}LinearRing/{*}coordinates')]
     poligonos.append([exterior,*interiores])
 if not poligonos:raise ValueError(f'Nenhum polígono encontrado em {arquivo.name}.')
 geometria={'type':'Polygon' if len(poligonos)==1 else 'MultiPolygon','coordinates':poligonos[0] if len(poligonos)==1 else poligonos}
 pontos=[p for polygon in poligonos for ring in polygon for p in ring]
 bbox=[min(p[0] for p in pontos),min(p[1] for p in pontos),max(p[0] for p in pontos),max(p[1] for p in pontos)]
 return {'type':'Feature','id':identificador,'bbox':bbox,'properties':{'id':identificador,'nome':nome,'fase':fase,'observacao':observacao,'fonte_arquivo':arquivo.name,'nomes_originais':list(dict.fromkeys(nomes)),'sha256_origem':hashlib.sha256(arquivo.read_bytes()).hexdigest(),'crs_origem':'WGS84 — coordenadas geográficas do KML','n_poligonos':len(poligonos),'n_coordenadas':len(pontos)},'geometry':geometria}

# Publicação das duas geometrias usadas para delimitar análises do projeto.
def importar(pesquisa,lp,app=ROOT):
 '''Importa as duas áreas de influência e exporta suas geometrias e metadados.'''
 features=[
  converter(pesquisa,'ada_pesquisa_mineral','ADA da pesquisa mineral','Pesquisa mineral','Delimitação da pesquisa mineral fornecida pela equipe do projeto.'),
  converter(lp,'ada_lp_eia_rima','ADA proposta para LP — EIA/RIMA','LP a ser protocolada — EIA/RIMA','Área proposta para instruir o pedido de Licença Prévia, conforme informação da equipe. A demarcação não representa licença concedida.')
 ]
 boxes=[f['bbox'] for f in features]
 data={'type':'FeatureCollection','name':'Áreas de referência do Projeto Furnas','bbox':[min(b[0] for b in boxes),min(b[1] for b in boxes),max(b[2] for b in boxes),max(b[3] for b in boxes)],'observacao':'Demarcações de referência provenientes dos KMZ fornecidos pela equipe. A visualização não altera o recorte nem as estatísticas municipais das variáveis.','features':features}
 destino=Path(app)/'site/data/areas_furnas.geojson';destino.parent.mkdir(parents=True,exist_ok=True)
 destino.write_text(json.dumps(data,ensure_ascii=False,allow_nan=False,separators=(',',':')),encoding='utf-8')
 print(f'GeoJSON preparado: {len(features)} áreas, {sum(f["properties"]["n_coordenadas"] for f in features)} coordenadas.');return data

if __name__=='__main__':
 p=argparse.ArgumentParser(description=__doc__);p.add_argument('--pesquisa',type=Path,required=True);p.add_argument('--lp',type=Path,required=True);p.add_argument('--app',type=Path,default=ROOT);args=p.parse_args();importar(args.pesquisa,args.lp,args.app)
