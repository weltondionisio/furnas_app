"""Verifica os dados preparados e oculta camadas sem dados, sem apagar originais."""
from pathlib import Path
from datetime import datetime, timezone
from urllib.parse import unquote, urlsplit
from functools import lru_cache
import argparse
import csv
import json
import math
import re
import shutil
from PIL import Image


def numero(valor):
    '''Verifica se o dado pode ser usado como valor numérico.'''
    return isinstance(valor, (int, float)) and not isinstance(valor, bool) and math.isfinite(valor)


def limites_validos(bounds):
    '''Confere a ordem e os intervalos das coordenadas do raster.'''
    return isinstance(bounds, list) and len(bounds) == 2 and all(isinstance(p, list) and len(p) == 2 and all(numero(v) for v in p) for p in bounds) and -90 <= bounds[0][0] < bounds[1][0] <= 90 and -180 <= bounds[0][1] < bounds[1][1] <= 180


def verificar_territorio(camada, codigo, censo, site, verificar_imagem):
    '''Verifica se os dados e a imagem da camada estão disponíveis para o município.'''
    tipo = camada.get('tipo')
    if tipo == 'municipal':
        ok = numero(camada.get('valores', {}).get(codigo))
        return ('disponivel', 'Valor municipal válido.') if ok else ('sem_informacao', 'Valor municipal ausente ou não numérico.')
    if tipo == 'faixa_etaria':
        ok = any(numero(r.get(camada.get('sexo'))) for r in censo.get('piramides', {}).get(codigo, []))
        return ('disponivel', 'Há valores válidos por faixa etária.') if ok else ('sem_informacao', 'Sem valores válidos por faixa etária.')
    info = (camada.get('territorios') or {}).get(codigo) or {}
    status = info.get('status', camada.get('status', 'aguardando_integracao'))
    if status != 'disponivel':
        motivos = {'fora_da_cobertura': 'Território fora da cobertura do produto.', 'fora_da_cobertura_geografica': 'Território fora da cobertura do produto.', 'sem_pixels_validos': 'Sem pixels válidos; não equivale à ausência do fenômeno.', 'aguardando_integracao': 'Camada ainda não preparada para o app.', 'erro': info.get('mensagem', 'Erro na preparação da camada.')}
        return status, motivos.get(status, 'Camada não marcada como disponível na preparação: '+str(status))
    if not limites_validos(info.get('bounds')):
        return 'limites_invalidos', 'Limites geográficos da imagem ausentes ou inválidos.'
    stats = info.get('estatisticas') or {}
    if not numero(stats.get('n_pixels')) or stats['n_pixels'] <= 0:
        return 'sem_pixels_validos', 'Contagem de pixels válidos ausente ou nula.'
    if tipo == 'raster_categorico':
        classes = stats.get('classes') or []
        legenda = camada.get('legenda') or {}
        for classe in classes:
            item = legenda.get(str(classe.get('codigo')), {})
            if not numero(classe.get('n_pixels')) or classe['n_pixels'] <= 0 or not isinstance(item.get('rotulo'), str) or not item['rotulo'].strip() or not re.fullmatch(r'#[0-9a-fA-F]{6}', str(item.get('cor') or '')):
                return 'legenda_incompleta', 'Há classe sem nome, cor válida ou contagem de pixels.'
        if not classes or sum(r['n_pixels'] for r in classes) != stats['n_pixels']:
            return 'legenda_incompleta', 'Contagens das classes não conferem com o total de pixels.'
    elif tipo == 'raster_continuo':
        escala = camada.get('escala', {})
        if not all(numero(v) for v in [stats.get('media'), escala.get('min'), escala.get('max')]) or escala['min'] > escala['max']:
            return 'estatisticas_incompletas', 'Média ou escala numérica ausente ou inválida.'
    else:
        return 'tipo_nao_suportado', 'Tipo de variável não reconhecido pelo app.'
    referencia = info.get('imagem')
    if not isinstance(referencia, str) or not referencia:
        return 'imagem_ausente', 'O catálogo não informa a imagem preparada para o app.'
    partes = urlsplit(referencia)
    if partes.scheme or partes.netloc:
        return 'imagem_nao_local', 'Esperada uma imagem local dentro da pasta site.'
    caminho = (site / unquote(partes.path).lstrip('/')).resolve()
    if not caminho.is_relative_to(site.resolve()):
        return 'imagem_fora_do_site', 'A referência da imagem aponta para fora da pasta site.'
    return verificar_imagem(caminho)


# Conferência dos valores e arquivos necessários para publicar cada camada.
def auditar(app=None, aplicar=True):
    '''Confere o catálogo publicado e registra as pendências de visualização.'''
    app = Path(app or Path(__file__).resolve().parents[1]).resolve()
    site = app/'site'
    arquivo = site/'data/catalogo.json'
    catalogo = json.loads(arquivo.read_text(encoding='utf-8-sig'))
    config = site/'data/configuracao_app.json'
    excluidas = set(json.loads(config.read_text(encoding='utf-8-sig')).get('camadas_excluidas', [])) if config.exists() else set()
    censo = json.loads((site/'data/censo.json').read_text(encoding='utf-8-sig'))
    codigos = [str(c) for c in catalogo['municipios']]
    agora = datetime.now(timezone.utc)
    pasta = app/'dados_brutos/diagnostico'
    pasta.mkdir(parents=True, exist_ok=True)
    marca = agora.strftime('%Y%m%d_%H%M%S_%f')
    backup = pasta/f'catalogo_antes_verificacao_{marca}.json'

    @lru_cache(maxsize=None)
    def verificar_imagem(caminho):
        '''Confere se a imagem necessária para a camada existe no site.'''
        if not caminho.is_file():
            return 'imagem_ausente', 'PNG preparado não encontrado: '+caminho.name
        try:
            with Image.open(caminho) as imagem:
                if imagem.format != 'PNG':
                    return 'imagem_invalida', 'Esperado um arquivo PNG.'
                imagem.load()
                if imagem.width < 1 or imagem.height < 1 or imagem.convert('RGBA').getchannel('A').getbbox() is None:
                    return 'imagem_vazia', 'Imagem sem pixels visíveis (inteiramente transparente).'
        except (OSError, ValueError, Image.DecompressionBombError) as erro:
            return 'imagem_invalida', 'Falha ao abrir PNG: '+str(erro)
        return 'disponivel', 'Imagem, estatísticas e legenda verificadas.'

    linhas = []
    for camada in catalogo['camadas']:
        verificacoes = {codigo: verificar_territorio(camada, codigo, censo, site, verificar_imagem) for codigo in codigos}
        n = sum(status == 'disponivel' for status, _ in verificacoes.values())
        acao = 'manter' if n == len(codigos) else 'manter_parcial' if n else 'ocultar'
        if camada['id'] in excluidas:
            acao = 'retirar_por_solicitacao'
        camada['exibir_app'] = bool(n) and camada['id'] not in excluidas
        camada['disponibilidade_app'] = {c: {'status': s, 'motivo': m} for c, (s, m) in verificacoes.items()}
        for codigo, (status, motivo) in verificacoes.items():
            linhas.append({'codigo_municipio': codigo, 'nome_municipio': catalogo['municipios'][codigo], 'variavel': camada['nome'], 'id': camada['id'], 'periodo': camada.get('periodo', ''), 'status': status, 'acao_app': acao, 'motivo': motivo})
    relatorio = pasta/'disponibilidade_app.csv'
    with relatorio.open('w', newline='', encoding='utf-8-sig') as f:
        w = csv.DictWriter(f, fieldnames=list(linhas[0]) if linhas else ['codigo_municipio', 'nome_municipio', 'variavel', 'id', 'periodo', 'status', 'acao_app', 'motivo'], delimiter=';')
        w.writeheader()
        w.writerows(linhas)
    retiradas = [c for c in catalogo['camadas'] if c['id'] in excluidas]
    catalogo['camadas'] = [c for c in catalogo['camadas'] if c['id'] not in excluidas]
    if aplicar:
        shutil.copy2(arquivo, backup)
        catalogo['verificacao_app'] = {'data_utc': agora.isoformat(), 'politica': 'Retirar as variáveis excluídas na configuração do app e ocultar as demais sem dados utilizáveis; preservar os dados originais.', 'retiradas_por_solicitacao': [c['id'] for c in retiradas]}
        temporario = arquivo.with_suffix('.tmp.json')
        temporario.write_text(json.dumps(catalogo, ensure_ascii=False, indent=2, allow_nan=False)+'\n', encoding='utf-8')
        temporario.replace(arquivo)
    mantidas = sum(c['exibir_app'] for c in catalogo['camadas'])
    print(f'{mantidas} variáveis mantidas; {len(catalogo["camadas"])-mantidas} ocultas; {len(retiradas)} retiradas por solicitação. Nenhum dado bruto foi apagado.')
    print('Relatório:', relatorio)
    if aplicar:
        print('Catálogo atualizado. Recarregue o app com Ctrl+F5. Backup:', backup.name)
    else:
        print('Modo de consulta: catálogo preservado.')
    return linhas


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--app', type=Path)
    parser.add_argument('--somente-consultar', action='store_true')
    args = parser.parse_args()
    auditar(args.app, aplicar=not args.somente_consultar)
