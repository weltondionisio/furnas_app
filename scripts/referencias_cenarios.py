"""Prepara referências nacionais e áreas de sinal para os três cenários de Furnas.

Uso: python scripts/referencias_cenarios.py base.xlsx mosaico.zip
Requer numpy, shapely >= 2.1 e pyproj. Lê os SHP de polígonos WGS84 da Anatel.
"""
import gzip
import json
import re
from pathlib import Path
from statistics import quantiles
from xml.etree import ElementTree
from zipfile import ZipFile

import numpy as np
import shapely as geo
from pyproj import Transformer
from shapely.geometry import shape

PASTA = Path(__file__).resolve().parents[1] / 'site/data'
SECOES = 'ACDEFGHIJKLMNOPQRSTU'


def ler(nome):
    """Lê um arquivo JSON da aplicação."""
    return json.loads((PASTA / nome).read_text(encoding='utf8'))


def registros(arquivo):
    """Lê só as colunas necessárias na planilha nacional, preservando ausências."""
    campos = ['MUNIC_2025__populacao', 'CFEM_2025__distribuida_produtor_brl',
              'ANATEL_BACKHAUL_2026__prestadoras', 'ANATEL_FIBRA_2025__enlaces_intermunicipais']
    campos += ['CAGED_2025__' + chave for chave in (
        'TOTAL__admissoes', 'B__admissoes', 'B__desligamentos',
        'B__salario_medio_admissao_brl', 'TOTAL__salario_medio_admissao_brl')]
    campos += ['CAGED_2025__' + s + '__admissoes' for s in SECOES]
    with ZipFile(arquivo) as pacote, pacote.open('xl/worksheets/sheet2.xml') as tabela:
        resto, colunas = b'', []
        while bloco := tabela.read(4194304):
            partes = (resto + bloco).split(b'</row>')
            resto = partes.pop()
            for linha in partes:
                if not colunas:
                    raiz = ElementTree.fromstring(linha[linha.index(b'<row '):] + b'</row>')
                    ids = {''.join(c.itertext()): c.attrib['r'].rstrip('1').encode() for c in raiz}
                    colunas = [ids[c] for c in campos]
                    busca = re.compile(rb'<c r="(' + b'|'.join(colunas) + rb')\d+"[^>]*><v>([\d.eE+-]+)</v>')
                    continue
                valores = {c: float(v) for c, v in busca.findall(linha)}
                yield [valores.get(c) for c in colunas]


def quintis(arquivo):
    """Calcula referências com unidades e denominadores iguais aos da aplicação."""
    grupos = {k: [] for k in ('extracao', 'salario', 'cfem', 'saidas', 'concentracao', 'prestadoras', 'fibra')}
    for pop, cfem, operadoras, enlaces, total, b, saidas, salario, geral, *outras in registros(arquivo):
        if pop and pop >= 100000:
            if operadoras is not None and operadoras >= 0:
                grupos['prestadoras'].append(operadoras)
            if enlaces is not None and enlaces >= 0:
                grupos['fibra'].append(enlaces)
        if pop and pop > 0 and cfem and cfem > 0:
            grupos['cfem'].append(cfem / pop)
        if not total or total < 100 or not b or not 0 < b <= total:
            continue
        grupos['extracao'].append(100 * b / total)
        if b >= 10 and geral and geral > 0 and salario and salario > 0:
            grupos['salario'].append(salario / geral)
        if b >= 10 and saidas is not None and saidas >= 0:
            grupos['saidas'].append(saidas / b)
        if None not in outras and min(outras) >= 0 and sum(outras) == total - b > 0:
            grupos['concentracao'].append(sum((n / (total - b)) ** 2 for n in outras))
    if min(map(len, grupos.values())) < 100:
        raise ValueError({k: len(v) for k, v in grupos.items()})
    return {k: dict(n=len(v), cortes=quantiles(v, n=5, method='inclusive')) for k, v in grupos.items()}


def recortar(malha, limite):
    """Seleciona anéis que alcançam a região e respeita os vazios de cada polígono."""
    if int.from_bytes(malha[32:36], 'little') != 5:
        raise ValueError('Esperada uma camada de polígonos.')
    posicao = 100
    partes = []
    while posicao < len(malha):
        tamanho = int.from_bytes(malha[posicao+4:posicao+8], 'big') * 2
        inicio = posicao + 8
        posicao = inicio + tamanho
        if tamanho < 44:
            continue
        n, total = np.frombuffer(malha, '<i4', 2, inicio + 36)
        indices = np.frombuffer(malha, '<i4', n, inicio + 44)
        xy = np.frombuffer(malha, '<f8', 2 * total, inicio + 44 + 4*n).reshape(-1, 2)
        minimos = np.minimum.reduceat(xy, indices, axis=0)
        maximos = np.maximum.reduceat(xy, indices, axis=0)
        oeste, sul, leste, norte = limite.bounds
        intersecao = ((maximos[:,0] >= oeste) & (maximos[:,1] >= sul)
                      & (minimos[:,0] <= leste) & (minimos[:,1] <= norte))
        fim = np.append(indices[1:], total)
        aneis = [geo.LineString(xy[indices[i]:fim[i]]) for i in np.flatnonzero(intersecao)]
        if aneis:
            poligono = geo.build_area(geo.MultiLineString(aneis))
            partes.append(geo.make_valid(poligono).intersection(limite))
    return geo.union_all(partes)


def cobertura(arquivo, ids):
    """Une as operadoras antes de medir a área modelada em cada setor rural."""
    with gzip.open(PASTA / 'setores_2022.geojson.gz', 'rt') as f:
        setores = {s['id']: shape(s['geometry']) for s in json.load(f)['features'] if s['id'] in ids}
    limite = geo.union_all(list(setores.values()))
    projetar = Transformer.from_crs(4326, 31982, always_xy=True).transform
    with ZipFile(arquivo) as pacote:
        nomes = sorted(n for n in pacote.namelist() if n.startswith('4G_') and '_dbm-110/' in n and n.endswith('.shp'))
        if len(nomes) != 9:
            raise ValueError('Conferir as nove operadoras de 4G a −110 dBm.')
        sinal = geo.union_all([recortar(pacote.read(n), limite) for n in nomes])
    def area(g):
        """Mede em SIRGAS 2000, UTM 22 Sul."""
        return geo.transform(g, projetar, interleaved=False).area
    return {k: round(100 * area(g.intersection(sinal)) / area(g), 6) for k,g in setores.items()}


if __name__ == '__main__':
    import argparse
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('base')
    parser.add_argument('mapas')
    args = parser.parse_args()
    dados = ler('configuracao_app.json')
    config = dados['mosler']
    setores = config['territorio']['setores']
    sinal = cobertura(args.mapas, setores)
    if sinal.keys() != setores.keys():
        raise ValueError('Confira os setores cadastrados e a malha do Censo.')
    config['cenarios'] = {'sinal4g': sinal, 'quintis': quintis(args.base)}
    texto = json.dumps(dados, ensure_ascii=False, indent=2, allow_nan=False)
    (PASTA / 'configuracao_app.json').write_text(texto + '\n', encoding='utf8')
