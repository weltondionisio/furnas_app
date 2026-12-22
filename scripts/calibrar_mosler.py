"""Prepara os quintis nacionais e as respostas da MUNIC para a triagem de Furnas."""

import argparse
import json
import re
from pathlib import Path
from statistics import quantiles
from xml.etree import ElementTree
from zipfile import ZipFile

from importar_base_nacional import ler_municipios

# Cada referência usa as mesmas colunas e unidades nos municípios e na base nacional.
CAMPOS = ['CAGED_2025__' + setor + '__admissoes' for setor in ('B', 'F', 'H', 'TOTAL')]
CAMPOS += ['ANATEL_ROD_FED__malha_referencia_km', 'ANATEL_ROD_EST__malha_referencia_km',
           'ANATEL_MOSAICO_2026__area_malha_ibge_ha']
CAMPOS += ['MUNIC_2025__populacao', 'SINESP_2025__mortes_transito_fonte_estadual', 'SINESP_2025__homicidio_doloso_vitimas']
PERGUNTAS = '01 05 14 15 1611 1613 1614 1615 1616 1621 1622 1623 1624 1625 1626 1631 1633 204 206 06 08 11 09 1011 1013 1014 1015 1016 16A 16B 16D1 16D2 16D3 16D5 16D6 16D7 16D8 177 181 184 186 16E1 16E2 16E6'.split()


def linhas_nacionais(arquivo):
    """Lê as medidas necessárias por linha da aba Base Brasil, sem preencher ausências."""
    with ZipFile(arquivo) as pacote, pacote.open('xl/worksheets/sheet2.xml') as planilha:
        resto = b''
        colunas = {}
        while bloco := planilha.read(4194304):
            partes = (resto + bloco).split(b'</row>')
            resto = partes.pop()
            for linha in partes:
                if not colunas:
                    cabecalho = ElementTree.fromstring(linha[linha.index(b'<row '):] + b'</row>')
                    colunas = {''.join(c.itertext()): c.attrib['r'].rstrip('1') for c in cabecalho}
                    busca = re.compile(rb'<c r="(' + b'|'.join(colunas[k].encode() for k in CAMPOS)
                                       + rb')\d+"[^>]*><v>([\d.eE+-]+)</v>')
                    continue
                valores = {chave.decode(): float(v) for chave, v in busca.findall(linha)}
                yield [valores.get(colunas[k]) for k in CAMPOS]


def referencias(arquivo):
    """Calcula cortes de 20, 40, 60 e 80% com interpolação linear e amostras completas por indicador."""
    grupos = {'F': [], 'S': [], 'transito': [], 'violencia': []}
    for b, f, h, total, federal, estadual, hectares, populacao, transito, violencia in linhas_nacionais(arquivo):
        # Restringe a comparação a municípios com pelo menos 100 mil habitantes.
        if populacao is not None and populacao >= 100000:
            for evento, mortes in [('transito', transito), ('violencia', violencia)]:
                if mortes is not None and mortes >= 0:
                    grupos[evento].append(100000 * mortes / populacao)
        # O piso evita que poucas admissões determinem a participação setorial.
        if None not in (b, f, h, total) and total >= 100 and min(b, f, h) >= 0 and b + f + h <= total:
            grupos['F'].append(100 * (b + f + h) / total)
        if None not in (federal, estadual, hectares) and hectares > 0 and min(federal, estadual) >= 0:
            grupos['S'].append(100000 * (federal + estadual) / hectares)
    if any(len(valores) < 100 for valores in grupos.values()):
        raise ValueError('Verifique a cobertura nacional e o formato da planilha.')
    return {k: {'n': len(v), 'cortes': quantiles(v, n=5, method='inclusive')} for k, v in grupos.items()}


def preparar(arquivo, destino):
    """Grava apenas os cortes e os campos públicos dos dois municípios, preservando os demais ajustes."""
    config = json.loads(destino.read_text(encoding='utf-8'))
    dados = {}
    for codigo, linha in ler_municipios(arquivo).items():
        municipio = {'areaHa': linha.get(CAMPOS[6]), 'populacao': linha.get(CAMPOS[7])}
        for item in PERGUNTAS:
            valor = linha.get('MUNIC_2025__MGRD' + item)
            if item in ('09', '16B', '15'):
                municipio[item] = int(valor) if isinstance(valor, (float, int)) else None
            else:
                municipio[item] = {'Sim': True, 'Não': False}.get(valor)
        dados[codigo] = municipio
    # A atualização das referências municipais preserva os recortes censitários.
    config.setdefault('mosler', {}).update(arquivo=arquivo.name, referencias=referencias(arquivo), municipios=dados)
    destino.write_text(json.dumps(config, ensure_ascii=False, indent=2, allow_nan=False) + '\n', encoding='utf-8')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('planilha', type=Path)
    parser.add_argument('--saida', type=Path, default=Path(__file__).resolve().parents[1] / 'site/data/configuracao_app.json')
    args = parser.parse_args()
    preparar(args.planilha, args.saida)
