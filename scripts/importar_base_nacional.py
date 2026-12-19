"""Recorta os dados públicos municipais que alimentam o catálogo e o assistente."""

import argparse
import json
import re
from pathlib import Path
from xml.etree import ElementTree
from zipfile import ZipFile

CODIGOS = ('1504208', '1505536')
REGISTRO = re.compile(rb'<row[^>]*><c r="A\d+"[^>]*><is><t>(1504208|1505536)</t>')

# Cada entrada conserva o identificador, a unidade e a origem da planilha.
FONTES = {
    'MUNIC_2025': ('politica', 'Gestão pública municipal', 'IBGE · MUNIC', '2025', 'https://www.ibge.gov.br/estatisticas/sociais/saude/10586-pesquisa-de-informacoes-basicas-municipais.html'),
    'SANUT_2024': ('social', 'Segurança alimentar', 'IBGE · MUNIC Segurança Alimentar', '2024', 'https://www.ibge.gov.br/estatisticas/sociais/saude/10586-pesquisa-de-informacoes-basicas-municipais.html'),
    'pncp': ('politica', 'Contratações públicas', 'PNCP', '2025', 'https://pncp.gov.br/'),
    'CAGED_2025': ('economica', 'Emprego formal', 'Novo Caged', '2025', 'https://pdet.mte.gov.br/novo-caged'),
    'CFEM_2025': ('economica', 'Compensação pela mineração', 'ANM · CFEM', '2025', 'https://dadosabertos.anm.gov.br/CFEM/'),
    'PRF_2025': ('seguranca', 'Segurança viária', 'PRF', '2025', 'https://www.gov.br/prf/pt-br/acesso-a-informacao/dados-abertos'),
    'PRF_2026_PARCIAL': ('seguranca', 'Segurança viária', 'PRF', '2026 · parcial', 'https://www.gov.br/prf/pt-br/acesso-a-informacao/dados-abertos'),
    'SINESP_2025': ('seguranca', 'Segurança pública', 'Sinesp · MJSP', '2025', 'https://dados.mj.gov.br/dataset/sistema-nacional-de-estatisticas-de-seguranca-publica'),
    'MAPEAR_2025': ('seguranca', 'Mapeamento de risco', 'PRF · MAPEAR', '2025', 'https://www.gov.br/prf/pt-br'),
    'RPPN_NACIONAL': ('ambiental', 'Áreas protegidas', 'ICMBio · SIMRPPN', 'Cadastro integrado', 'https://www.gov.br/icmbio/pt-br'),
    'ICMBIO_UCFED_20261118': ('ambiental', 'Áreas protegidas', 'ICMBio · UCs federais', '18/11/2026', 'https://www.gov.br/icmbio/pt-br'),
    'FUNAI_TI': ('geoespacial', 'Ordenamento territorial', 'Funai', 'Cadastro integrado', 'https://www.gov.br/funai/pt-br/atuacao/terras-indigenas/geoprocessamento-e-mapas/geprocessamento'),
    'SIGMINE_PA_20261216': ('geoespacial', 'Ordenamento territorial', 'ANM · SIGMINE', '16/12/2026', 'https://dadosabertos.anm.gov.br/SIGMINE/PROCESSOS_MINERARIOS/PA.zip'),
    'ANATEL_MOSAICO_2026': ('conectividade', 'Mapas de intensidade de sinal', 'Anatel · Mosaico', '2026 · por camada', 'https://sistemas.anatel.gov.br/se/public/cmap.php'),
    'ANATEL_SMP_202609': ('conectividade', 'Cobertura móvel', 'Anatel · SMP', '09/2026', 'https://informacoes.anatel.gov.br/paineis/infraestrutura/cobertura-movel'),
    'ANATEL_BACKHAUL_2026': ('conectividade', 'Rede de transporte', 'Anatel · Backhaul', '2026', 'https://informacoes.anatel.gov.br/paineis/infraestrutura/rede-de-transporte'),
    'ANATEL_FIBRA_2025': ('conectividade', 'Rede de transporte', 'Anatel · Enlaces de fibra', '2025', 'https://informacoes.anatel.gov.br/paineis/infraestrutura/rede-de-transporte'),
    'ANATEL_ROD_FED': ('geoespacial', 'Rede rodoviária federal', 'Anatel · SNV', '2026/07A', 'https://informacoes.anatel.gov.br/paineis/infraestrutura/cobertura-movel-nas-rodovias'),
    'ANATEL_ROD_EST': ('geoespacial', 'Rede rodoviária estadual', 'Anatel · ROD EST', '2021', 'https://informacoes.anatel.gov.br/paineis/infraestrutura/cobertura-movel-nas-rodovias'),
    'ANATEL_ROD_FED_LOTE_202609': ('conectividade', 'Sinal em rodovias federais', 'Anatel · Rodovias federais', 'Pacote 09/2026', 'https://informacoes.anatel.gov.br/paineis/infraestrutura/cobertura-movel-nas-rodovias'),
    'ANATEL_ROD_EST_LOTE_202609': ('conectividade', 'Sinal em rodovias estaduais', 'Anatel · Rodovias estaduais', 'Pacote 09/2026', 'https://informacoes.anatel.gov.br/paineis/infraestrutura/cobertura-movel-nas-rodovias'),
}
NOMES = {
    'MUNIC_2025__MREG0151': 'Imóveis no cadastro imobiliário municipal',
    'MUNIC_2025__MMAM12': 'Reuniões do Conselho Municipal de Meio Ambiente nos últimos 12 meses',
    'MUNIC_2025__MMAM13': 'Conselheiros municipais de meio ambiente',
    'SANUT_2024__SLIG07': 'Reuniões do Conselho Municipal de Segurança Alimentar',
    'SANUT_2024__SEQP011': 'Mercados públicos da gestão municipal',
    'SANUT_2024__SEQP111': 'Feiras livres em funcionamento',
    'SANUT_2024__SEQP441': 'Bancos de alimentos da gestão municipal',
    'pncp_2025_contratos': 'Contratos públicos registrados no PNCP',
    'pncp_2025_compras': 'Compras públicas registradas no PNCP',
    'pncp_2025_valor_contratos_brl': 'Valor dos contratos públicos registrados no PNCP',
    'pncp_2025_valor_compras_brl': 'Valor das compras públicas registradas no PNCP',
    'CAGED_2025__TOTAL__saldo': 'Saldo de empregos formais',
    'CFEM_2025__arrecadada_origem_brl': 'CFEM arrecadada no município de origem',
    'SINESP_2025__homicidio_doloso_vitimas': 'Vítimas de homicídio doloso',
    'FUNAI_TI__terras_indigenas_distintas': 'Terras indígenas com interseção municipal',
}
DESTAQUES = {
    'pncp_2025_contratos', 'CAGED_2025__TOTAL__saldo', 'CFEM_2025__arrecadada_origem_brl',
    'SINESP_2025__homicidio_doloso_vitimas', 'PRF_2025__sinistros', 'FUNAI_TI__terras_indigenas_distintas',
    'ANATEL_SMP_202609__4G_moradores_pct', 'ANATEL_BACKHAUL_2026__prestadoras_fibra',
    'ANATEL_ROD_FED__malha_referencia_km', 'ICMBIO_UCFED_20261118__uc_federais_distintas',
}


def ler_municipios(arquivo):
    """Lê o cabeçalho e as duas linhas selecionadas sem carregar a planilha nacional em memória."""
    linhas = {}
    with ZipFile(arquivo) as pacote, pacote.open('xl/worksheets/sheet2.xml') as planilha:
        resto = b''
        while bloco := planilha.read(4 * 1024 * 1024):
            partes = (resto + bloco).split(b'</row>')
            resto = partes.pop()
            for linha in partes:
                if not linhas:
                    codigo = 'cabecalho'
                    linha = linha[linha.index(b'<row '):]
                else:
                    selecao = REGISTRO.match(linha)
                    if not selecao:
                        continue
                    codigo = selecao[1].decode()
                celulas = {}
                for celula in ElementTree.fromstring(linha + b'</row>'):
                    texto = ''.join(celula.itertext())
                    if texto:
                        coluna = re.sub(r'\d+', '', celula.attrib['r'])
                        celulas[coluna] = float(texto) if celula.get('t', 'n') == 'n' else texto
                linhas[codigo] = celulas
            if set(CODIGOS) <= linhas.keys():
                break
    return {codigo: {linhas['cabecalho'][coluna]: valor for coluna, valor in linhas[codigo].items()} for codigo in CODIGOS}


def apresentacao(campo, chave):
    """Converte um nome técnico em rótulo de mapa e mantém a unidade da medida."""
    sufixo = campo.split('__', 1)[-1] if '__' in campo else campo.removeprefix('pncp_2025_')
    medida = re.search(r'_(ha|pct|brl|km|km_sinal)$', sufixo)
    unidade = {'ha': 'ha', 'pct': '%', 'brl': 'R$', 'km': 'km', 'km_sinal': 'km'}.get(medida[1], '') if medida else ''
    titulo = re.sub(r'_(ha|pct|brl|km|km_sinal)$', '', sufixo)
    if chave == 'ANATEL_SMP_202609':
        tecnologia, universo, _ = sufixo.split('_')
        titulo = f'Cobertura móvel {tecnologia} · {universo}'
    elif 'LOTE_202609' in chave:
        titulo = f'Extensão com sinal {titulo} · rede {"federal" if "_FED_" in chave else "estadual"}'
    elif chave == 'ANATEL_MOSAICO_2026':
        titulo = f'Sinal modelado · {titulo.replace("_", " ").replace("m82dBm", "−82 dBm").replace("m95dBm", "−95 dBm").replace("m102dBm", "−102 dBm").replace("m110dBm", "−110 dBm").replace("m90dBm", "−90 dBm")}'
    elif chave.startswith('ANATEL_ROD_'):
        titulo = f'Extensão da malha rodoviária de referência · {"federal" if chave.endswith("FED") else "estadual"}'
    elif chave == 'ANATEL_BACKHAUL_2026':
        titulo = 'Prestadoras de backhaul' + (f' · {titulo.removeprefix("prestadoras_")}' if titulo != 'prestadoras' else '')
    elif chave == 'ANATEL_FIBRA_2025':
        titulo = f'Fibra · {titulo.replace("_", " ")}'
    elif chave == 'CAGED_2025':
        titulo = f'Emprego formal · {titulo.replace("__", " · ").replace("_", " ")}'
    titulo = titulo.replace('_', ' ').strip()
    return NOMES.get(campo, titulo[:1].upper() + titulo[1:]), unidade


def gerar(arquivo, destino):
    """Gera indicadores agregados com proveniência, sem publicar registros individuais."""
    dados = ler_municipios(arquivo)
    chaves = sorted(set().union(*(linha.keys() for linha in dados.values())))
    camadas, temas = [], {}
    for campo in chaves:
        chave = 'pncp' if campo.startswith('pncp_2025_') else campo.split('__')[0]
        if chave not in FONTES or campo.endswith('presente') or campo.endswith('area_malha_ibge_ha'):
            continue
        if chave in {'MUNIC_2025', 'SANUT_2024'} and campo not in NOMES:
            continue
        valores = {cod: linha[campo] for cod, linha in dados.items() if isinstance(linha.get(campo), (int, float))}
        if not valores:
            continue
        familia, tema, fonte, periodo, url = FONTES[chave]
        nome, unidade = apresentacao(campo, chave)
        tema_id = f'nacional_{chave.lower()}'
        temas[tema_id] = {'nome': tema, 'familia': familia}
        camadas.append({
            'id': campo.lower(), 'nome': nome, 'unidade': unidade, 'tipo': 'municipal',
            'familia': familia, 'tema': tema_id, 'fonte': fonte, 'periodo': periodo, 'valores': valores,
            'resumo_panorama': campo in DESTAQUES,
            'proveniencia': {'arquivo_origem': arquivo.name, 'aba_origem': 'Base Brasil', 'campo': campo, 'url': url},
        })
    # As fontes e categorias originais ficam disponíveis no próprio catálogo.
    pacote = {'municipios': {'1504208': 'Marabá', '1505536': 'Parauapebas'}, 'temas': temas, 'camadas': camadas}
    destino.write_text(json.dumps(pacote, ensure_ascii=False, allow_nan=False, separators=(',', ':')) + '\n', encoding='utf-8')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('planilha', type=Path)
    parser.add_argument('--saida', type=Path, default=Path(__file__).resolve().parents[1] / 'site/data/recorte_nacional.json')
    args = parser.parse_args()
    gerar(args.planilha, args.saida)
