"""Recorta os agregados públicos do IBGE 2022 pela malha de setores do Pará.

Instalação: pip install pyshp "shapely>=2.1" pyproj
Uso: python scripts/importar_setores.py PA_setores_CD2022.zip pasta_dos_agregados
A pasta deve conter os seis arquivos ZIP indicados em FONTES, com ou sem
o prefixo Agregados_por_setores_. Os arquivos nacionais ficam fora do site.
"""
import argparse
import csv
import gzip
import json
from pathlib import Path
from zipfile import ZipFile

import shapefile
from pyproj import Transformer
from shapely import set_precision, transform
from shapely.geometry import shape, mapping

BASE = 'https://ftp.ibge.gov.br/Censos/Censo_Demografico_2022/Agregados_por_Setores_Censitarios/'
FONTES = {
    'basico': 'basico_BR_20260520',
    'demografia': 'demografia_BR',
    'cor': 'cor_ou_raca_BR',
    'educacao': 'alfabetizacao_BR',
    'domicilios': 'caracteristicas_domicilio1_BR_20261021',
    'saneamento': 'caracteristicas_domicilio2_BR_20250417',
}
MUNICIPIOS = {'1504208': (525, 266533), '1505536': (461, 267836)}
SAIDA = Path(__file__).resolve().parents[1] / 'site/data/setores_2022.geojson.gz'


def indicadores():
    """Associa os códigos do dicionário a nomes legíveis e unidades de medida."""
    campos = []

    def incluir(tema, codigo, nome, unidade='pessoas'):
        """Registra uma coluna do arquivo e a posição do valor em cada setor."""
        campos.append(dict(tema=tema, id=codigo, nome=nome, unidade=unidade))

    incluir('População', 'V0001', 'População residente')
    incluir('População', 'densidade', 'Densidade demográfica', 'hab./km²')
    incluir('População', 'V01007', 'Homens')
    incluir('População', 'V01008', 'Mulheres')
    incluir('População', 'AREA_KM2', 'Área do setor', 'km²')
    idades = ['0 a 4', '5 a 9', '10 a 14', '15 a 19', '20 a 24', '25 a 29',
              '30 a 39', '40 a 49', '50 a 59', '60 a 69', '70 ou mais']
    for i, nome in enumerate(idades, 1031):
        incluir('Faixa etária', f'V{i:05}', nome + ' anos')
    for i, nome in enumerate(['Branca', 'Preta', 'Amarela', 'Parda', 'Indígena'], 1317):
        incluir('Cor ou raça', f'V{i:05}', nome)
    incluir('Alfabetização', 'taxa', 'Taxa de alfabetização (15 anos ou mais)', '%')
    incluir('Alfabetização', 'alfabetizadas', 'Pessoas alfabetizadas (15 anos ou mais)')
    incluir('Alfabetização', 'adultos', 'Pessoas com 15 anos ou mais')
    for codigo, nome in {
        'V0002': 'Total de domicílios', 'V0003': 'Particulares', 'V0004': 'Coletivos',
        'V0007': 'Particulares ocupados', 'V00001': 'Particulares permanentes ocupados',
        'V0008': 'Particulares de uso ocasional', 'V0009': 'Particulares permanentes vagos'
    }.items():
        incluir('Domicílios', codigo, nome, 'domicílios')
    incluir('Domicílios', 'V0005', 'Média de moradores em particulares ocupados', 'pessoas/domicílio')
    for tema, inicio, nomes in [
        ('Abastecimento de água', 111, ['Rede geral', 'Poço profundo ou artesiano',
         'Poço raso, freático ou cacimba', 'Fonte, nascente ou mina', 'Carro-pipa',
         'Água da chuva armazenada', 'Rios, açudes, córregos, lagos e igarapés', 'Outra forma de abastecimento']),
        ('Esgotamento sanitário', 309, ['Rede geral ou pluvial', 'Fossa séptica ou filtro ligado à rede',
         'Fossa séptica ou filtro sem ligação à rede', 'Fossa rudimentar ou buraco', 'Vala',
         'Rio, lago, córrego ou mar', 'Outra destinação', 'Sem banheiro ou sanitário']),
        ('Destino do lixo', 397, ['Coleta no domicílio', 'Caçamba do serviço de limpeza',
         'Queimado na propriedade', 'Enterrado na propriedade', 'Terreno baldio, encosta ou área pública',
         'Outra destinação'])
    ]:
        for i, nome in enumerate(nomes, inicio):
            incluir(tema, f'V{i:05}', nome, 'domicílios')
    return campos


def recortar(malha):
    """Mantém os polígonos dos dois municípios e confere as chaves da malha."""
    setores = {}
    converter = Transformer.from_crs(4674, 4326, always_xy=True).transform
    with shapefile.Reader(str(malha)) as shp:
        for r in shp.iterRecords():
            if r.CD_MUN not in MUNICIPIOS:
                continue
            codigo = r.CD_SETOR
            if codigo in setores or len(codigo) != 15 or not codigo.startswith(r.CD_MUN):
                raise ValueError(f'Identificador inválido ou repetido em {codigo}')
            original = shape(shp.shape(r.oid).__geo_interface__)
            geometria = set_precision(transform(original, converter, interleaved=False), 0.000001)
            if geometria.is_empty or not geometria.is_valid or r.AREA_KM2 <= 0:
                raise ValueError(f'Geometria ou área inválida em {codigo}')
            situacao = 'Massa de água' if r.CD_SIT == '9' else r.SITUACAO
            setores[codigo] = dict(type='Feature', id=codigo, geometry=mapping(geometria),
                                   properties=dict(situacao=situacao, AREA_KM2=r.AREA_KM2))
    return setores


def numero(valor):
    """Preserva o sigilo estatístico (X), os campos vazios e os zeros publicados."""
    if valor == 'X':
        return 'X'
    if not valor:
        return None
    return int(valor) if valor.isdigit() else float(valor.replace(',', '.'))


def juntar(pasta, setores, ids):
    """Lê cada ZIP em fluxo e associa as linhas pelo código de 15 dígitos."""
    prefixos = tuple(f'"{c}'.encode() for c in MUNICIPIOS)
    for nome, arquivo in FONTES.items():
        caminho = pasta / f'Agregados_por_setores_{arquivo}.zip'
        if not caminho.exists():
            caminho = pasta / f'{arquivo}.zip'
        vistos = set()
        with ZipFile(caminho) as zipado, zipado.open(zipado.namelist()[0]) as dados:
            cabecalho = dados.readline().decode('utf-8-sig').upper()
            linhas = [l.decode('latin1') for l in dados if l.startswith(prefixos)]
            tabela = csv.DictReader([cabecalho] + linhas, delimiter=';')
            colunas = ids.intersection(tabela.fieldnames)
            for linha in tabela:
                codigo = linha[tabela.fieldnames[0]]
                if codigo in vistos or codigo not in setores:
                    raise ValueError(f'Chave incompatível em {arquivo}: {codigo}')
                vistos.add(codigo)
                props = setores[codigo]['properties']
                props.update({k: numero(linha[k]) for k in colunas})
        print(arquivo, len(vistos))
        if len(vistos) != (986 if nome == 'basico' else 964):
            raise ValueError(f'Conferir cobertura da tabela {arquivo}')


def somar_faixas(dados, inicio):
    """Só agrega idades de 15 anos em diante quando todas as faixas são públicas."""
    valores = [dados.get(f'V{i:05}') for i in range(inicio, inicio + 13)]
    if 'X' in valores:
        return 'X'
    return None if None in valores else sum(valores)


def montar(malha, pasta):
    """Valida as somas municipais e publica somente os indicadores selecionados."""
    setores = recortar(malha)
    campos = indicadores()
    ids = {c['id'] for c in campos if c['id'].startswith('V')}
    ids.update(f'V{i:05}' for inicio in (644, 748) for i in range(inicio, inicio + 13))
    juntar(pasta, setores, ids)
    for prefixo, (quantidade, populacao) in MUNICIPIOS.items():
        itens = [s['properties'] for k, s in setores.items() if k.startswith(prefixo)]
        if len(itens) != quantidade or sum(d['V0001'] for d in itens) != populacao:
            raise ValueError(f'Totais divergentes em {prefixo}')
    for setor in setores.values():
        d = setor['properties']
        d['densidade'] = round(d['V0001'] / d['AREA_KM2'], 4)
        total = d['adultos'] = somar_faixas(d, 644)
        alfabetizadas = d['alfabetizadas'] = somar_faixas(d, 748)
        if 'X' in (total, alfabetizadas):
            d['taxa'] = 'X'
        elif total and alfabetizadas is not None:
            d['taxa'] = round(100 * alfabetizadas / total, 2)
        setor['properties'] = dict(situacao=d['situacao'], valores=[d.get(c['id']) for c in campos])
    for i, campo in enumerate(campos):
        if not any(isinstance(s['properties']['valores'][i], (float, int)) for s in setores.values()):
            raise ValueError(f'Campo sem valores públicos: {campo}')
    fontes = [BASE + 'Agregados_por_Setor_csv/Agregados_por_setores_' + f + '.zip' for f in FONTES.values()]
    dados = dict(type='FeatureCollection', campos=campos, fontes=fontes, features=list(setores.values()))
    texto = json.dumps(dados, ensure_ascii=False, allow_nan=False, separators=(',', ':'))
    SAIDA.write_bytes(gzip.compress(texto.encode(), mtime=0))
    print(len(campos), 'indicadores em', SAIDA)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('malha', type=Path)
    parser.add_argument('pasta', type=Path)
    args = parser.parse_args()
    montar(args.malha, args.pasta)
