"""Copia somente os rasters selecionados, sem modificar os originais.

python scripts/organizar_dados.py --pasta-projeto "C:\\...\\Projeto Furnas"
O diretório MapBiomas_Carajas_APP é localizado automaticamente, ou use
--mapbiomas-saida "C:\\...\\MapBiomas_Carajas_APP\\20261205_122429_442661".
"""
from pathlib import Path
import argparse
import json
import shutil
from importar_censo import ROOT, gravar_json


def encontrar_legenda(pasta):
    '''Procura o arquivo de legenda junto aos dados do MapBiomas.'''
    pasta = Path(pasta)
    if (pasta / "legendas_app.json").exists():
        return pasta / "legendas_app.json"
    candidatos = list(pasta.glob("*/legendas_app.json"))
    if not candidatos:
        raise FileNotFoundError(f"Não encontrei legendas_app.json em {pasta}")
    return max(candidatos, key=lambda p: p.stat().st_mtime)


def copiar(origem, destino):
    '''Copia a fonte para a estrutura de dados do projeto.'''
    destino.parent.mkdir(parents=True, exist_ok=True)
    if origem.resolve() != destino.resolve():
        shutil.copy2(origem, destino)


# Preparação das pastas que recebem os dados brutos.
def organizar(pasta_projeto, mapbiomas_saida):
    '''Distribui os arquivos de origem nas pastas usadas pelos scripts de importação.'''
    base = Path(pasta_projeto)
    if not base.is_dir():
        raise FileNotFoundError(f"Pasta do projeto não encontrada: {base}")
    brutos = ROOT / "dados_brutos"
    clim = []
    por_nome = {p.name.lower(): p for p in base.iterdir() if p.is_file()}
    for i in range(1, 20):
        nome = f"Bio_{i:02d}_recorte.tif"
        arquivo = por_nome.get(nome.lower())
        if arquivo:
            copiar(arquivo, brutos / "worldclim" / nome)
            clim.append(nome)
        else:
            print(f"WorldClim ausente: {nome}")
    extensoes = {".shp", ".shx", ".dbf", ".prj", ".cpg", ".qgz"}
    vetores = []
    for arquivo in base.iterdir():
        if arquivo.is_file() and arquivo.suffix.lower() in extensoes:
            copiar(arquivo, brutos / "vetores" / arquivo.name)
            vetores.append(arquivo.name)
    legenda = encontrar_legenda(mapbiomas_saida)
    produtos = json.loads(legenda.read_text(encoding="utf-8-sig"))
    local = {}
    total = 0
    for id_, produto in produtos.items():
        item = {k: v for k, v in produto.items() if k != "arquivos"}
        item["arquivos"] = []
        for registro in produto.get("arquivos", []):
            novo = {k: v for k, v in registro.items() if k not in {"arquivo_origem", "raster_app"}}
            original = registro.get("raster_app")
            novo["arquivo_local"] = None
            if original and registro.get("status") in {"ok", "revisar_legenda"}:
                origem = Path(original)
                if not origem.is_file():
                    candidato = legenda.parent / origem.name
                    if candidato.is_file():
                        origem = candidato
                    else:
                        raise FileNotFoundError(f"Raster selecionado não encontrado: {original}. Mantenha o caminho original ou restaure esse arquivo.")
                codigo = str(registro["codigo_municipio"])
                ano = registro.get("ano_referencia") or registro.get("ano_fim_arquivo") or "sem_ano"
                destino = brutos / "mapbiomas" / f"{id_}_{codigo}_{ano}.tif"
                copiar(origem, destino)
                novo["arquivo_local"] = destino.name
                total += 1
            item["arquivos"].append(novo)
        local[id_] = item
    copiar(legenda, brutos / "mapbiomas" / "legendas_app.json")
    for nome in ["arquivos_ultimo_ano.csv", "classes_ultimo_ano.csv", "pendencias.csv"]:
        if (legenda.parent / nome).exists():
            copiar(legenda.parent / nome, brutos / "mapbiomas" / nome)
    gravar_json(brutos / "mapbiomas" / "catalogo_local.json", local)
    print(f"Organização concluída: {total} TIFFs MapBiomas, {len(clim)} WorldClim e {len(vetores)} arquivos de vetores/QGIS.")
    print(f"Destino: {brutos}")
    print("Próximo passo: python scripts/preparar_mapas.py")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--pasta-projeto", type=Path, default=Path.home()/"Desktop"/"Base de Dados"/"Projeto Furnas")
    parser.add_argument("--mapbiomas-saida", type=Path, default=Path.home()/"MapBiomas_Carajas_APP")
    args = parser.parse_args()
    organizar(args.pasta_projeto, args.mapbiomas_saida)
