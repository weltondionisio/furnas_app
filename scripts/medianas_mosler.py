"""Prepara o recorte censitário de cada ADA para o Mosler do painel e da API.

Requer numpy, shapely >= 2 e rasterio. Use a grade do Brasil em
https://geodata.ucdavis.edu/climate/worldclim/2_1/tiles/iso/BRA_wc2.1_30s_bio.tif
O GeoTIFF mensal do MapBiomas é opcional. As bandas de chuva usam milímetros.
"""
import argparse
import gzip
import json
from pathlib import Path

import numpy as np
import rasterio
from rasterio.mask import mask
from rasterio.warp import transform_geom
from shapely.geometry import mapping, shape
from shapely.ops import unary_union

PASTA = Path(__file__).resolve().parents[1] / 'site/data'


def ler(nome):
    """Lê os dados publicados no observatório."""
    return json.loads((PASTA / nome).read_text(encoding='utf-8'))


def pixels(fonte, geometria, bandas):
    """Seleciona os centros dos pixels válidos dentro da geometria original."""
    poligono = transform_geom('EPSG:4326', fonte.crs, mapping(geometria))
    recorte, _ = mask(fonte, [poligono], crop=True, indexes=bandas, filled=False)
    for banda in recorte:
        dados = banda.compressed()
        yield dados[np.isfinite(dados)]


def clima(fonte, geometria):
    """Calcula as medianas de precipitação anual e do trimestre mais seco."""
    resultado = {}
    for chave, dados in zip(('bio_12', 'bio_17'), pixels(fonte, geometria, [12, 17])):
        if dados.size:
            resultado[chave] = float(np.median(dados))
    return resultado


def fogo(fonte, geometria):
    """Conta meses com pelo menos 1% da área queimada no recorte."""
    meses = next(pixels(fonte, geometria, [1]))
    meses = meses[(meses >= 1) & (meses <= 12)]
    if meses.size:
        contagens = np.unique(meses, return_counts=True)[1]
        return int(np.sum(100 * contagens >= meses.size))
    return None


def preparar(worldclim, mapa_fogo=None):
    """Cruza cada ADA com a malha e conserva o valor de cada setor uma única vez."""
    config = ler('configuracao_app.json')
    with gzip.open(PASTA / 'setores_2022.geojson.gz', 'rt', encoding='utf-8') as arquivo:
        censo = json.load(arquivo)
    campos = {c['id']: i for i, c in enumerate(censo['campos'])}
    setores = censo['features']
    areas = {f['id']: shape(f['geometry']) for f in ler('areas_furnas.geojson')['features']}
    conjunto = unary_union(list(areas.values()))
    municipios = {f['properties']['codigo_municipio']: shape(f['geometry'])
                  for f in ler('municipios.geojson')['features']}
    rurais = []
    locais = {}
    for f in setores:
        if f['properties']['situacao'] != 'Rural':
            continue
        valores = f['properties']['valores']
        populacao = valores[campos['V0001']]
        if isinstance(populacao, int):
            rurais.append(populacao)
        geometria = shape(f['geometry'])
        if not geometria.intersects(conjunto):
            continue
        ids = [k for k, area in areas.items() if area.intersection(geometria).area > 0]
        if ids:
            locais[f['id']] = (geometria, ids, valores)

    # A referência é comum aos dois municípios e aos dois perímetros.
    cortes = np.quantile(rurais, [.2, .4, .6, .8], method='linear').tolist()
    dados = {'referencia': {'n': len(rurais), 'cortes': cortes}, 'municipios': {}, 'setores': {}}
    for codigo in municipios:
        # O valor municipal típico mantém a mesma unidade do indicador setorial.
        grupo = [f['properties']['valores'] for f in setores
                 if f['id'].startswith(codigo) and f['properties']['situacao'] == 'Rural']
        publicados = [v[campos['V0001']] for v in grupo if isinstance(v[campos['V0001']], int)]
        resumo = dados['municipios'][codigo] = {}
        if publicados:
            resumo['V0001'] = float(np.median(publicados))
        percentuais = []
        for v in grupo:
            total, rede = v[campos['V00001']], v[campos['V00111']]
            if isinstance(total, int) and isinstance(rede, int) and total > 0 and 0 <= rede <= total:
                percentuais.append(100 * (total - rede) / total)
        if percentuais:
            resumo['outrasFontes'] = float(np.median(percentuais))
    with rasterio.open(worldclim) as fonte:
        for codigo, geometria in municipios.items():
            dados['municipios'].setdefault(codigo, {}).update(clima(fonte, geometria))
        for codigo, (geometria, ids, valores) in locais.items():
            item = {k: valores[campos[k]] for k in ('V0001', 'V00001', 'V00111')}
            item.update(areas=ids, **clima(fonte, geometria))
            dados['setores'][codigo] = item
    if mapa_fogo:
        with rasterio.open(mapa_fogo) as fonte:
            for codigo, (geometria, _, _) in locais.items():
                dados['setores'][codigo]['mesesFogo'] = fogo(fonte, geometria)
    for codigo in municipios:
        for area in areas:
            if not any(k.startswith(codigo) and area in s['areas'] for k, s in dados['setores'].items()):
                raise ValueError(f'Conferir a interseção de {area} com {codigo}')
    config['mosler']['territorio'] = dados
    texto = json.dumps(config, ensure_ascii=False, indent=2, allow_nan=False)
    (PASTA / 'configuracao_app.json').write_text(texto + '\n', encoding='utf-8')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('worldclim', type=Path)
    parser.add_argument('--fogo', type=Path)
    args = parser.parse_args()
    preparar(args.worldclim, args.fogo)
