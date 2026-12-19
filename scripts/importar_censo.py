"""Converte a planilha unificada para o app, sem somar valores repetidos.

Uso: python scripts/importar_censo.py [caminho_da_planilha.xlsx]
"""
from pathlib import Path
import csv
import json
import sys
import openpyxl
from catalogo import MUNICIPIOS, TEMAS, camadas_raster, tema_censo

ROOT = Path(__file__).resolve().parents[1]


def gravar_json(caminho, conteudo):
    '''Grava o arquivo do catálogo em JSON codificado em UTF-8.'''
    caminho.parent.mkdir(parents=True, exist_ok=True)
    temporario = caminho.with_suffix(caminho.suffix + ".tmp")
    temporario.write_text(json.dumps(conteudo, ensure_ascii=False, allow_nan=False, separators=(",", ":")), encoding="utf-8")
    temporario.replace(caminho)


# Validação da chave municipal e das informações por faixa etária.
def importar(planilha):
    '''Importa os indicadores agregados e as faixas etárias do Censo.'''
    w = openpyxl.load_workbook(planilha, read_only=True, data_only=True)
    linhas = list(w["Base"].values)
    cabecalho = linhas[0]
    registros = [dict(zip(cabecalho, r)) for r in linhas[1:] if r[0] is not None]
    dlinhas = list(w["Dicionario"].values)
    inicio = next(i for i, r in enumerate(dlinhas) if "variavel" in r)
    pos = {v: i for i, v in enumerate(dlinhas[inicio]) if v is not None}
    dic = {}
    for linha in dlinhas[inicio + 1:]:
        chave = linha[pos["variavel"]]
        if chave in cabecalho:
            dic[chave] = {k: linha[i] if i < len(linha) else None for k, i in pos.items()}
    municipios, piramides = {}, {}
    for codigo, nome in MUNICIPIOS.items():
        grupo = [r for r in registros if str(r["codigo_municipio"]) == codigo]
        if not grupo:
            raise ValueError(f"Município ausente: {nome} / {codigo}")
        municipio = {"codigo_municipio": codigo, "nome_municipio": nome}
        for coluna in cabecalho[8:]:
            valores = {r[coluna] for r in grupo if r[coluna] is not None}
            if len(valores) > 1:
                raise ValueError(f"Valores municipais conflitantes: {nome}, {coluna}. Não foram somados.")
            municipio[coluna] = next(iter(valores), None)
        municipios[codigo] = municipio
        piramides[codigo] = [{"grupo_idade": r["grupo_idade"], "feminina": r["populacao_feminina_grupo_idade_pessoas"], "masculina": r["populacao_masculina_grupo_idade_pessoas"]} for r in grupo]
    camadas = []
    for coluna in cabecalho[8:]:
        entrada = dic.get(coluna, {})
        descricao = entrada.get("descricao") or coluna.replace("_", " ")
        nome = descricao.split(". Medida original:")[0].rstrip(".")
        nome = nome.replace("Características dos domicílios:", "Domicílios:").replace("Características do entorno:", "Entorno:")
        if "_nao_possui_" in coluna:
            nome += " — sem acesso"
        elif "_possui_" in coluna:
            nome += " — com acesso"
        unidade = "%" if coluna.endswith("_pct") else entrada.get("unidade", "")
        ano = entrada.get("ano_referencia") or 2022
        if coluna.startswith("populacao_") and coluna[10:14].isdigit():
            ano = int(coluna[10:14])
        camadas.append({
            "id": coluna, "nome": nome, "familia": "socioeconomica", "tema": tema_censo(coluna),
            "periodo": str(ano), "fonte": "IBGE · Censo", "tipo": "municipal", "unidade": unidade,
            "descricao": descricao, "status": "disponivel", "valores": {c: m[coluna] for c, m in municipios.items()},
            "fonte_url": "https://censo2022.ibge.gov.br/", "proveniencia": entrada,
            "observacao": "Indicador agregado por município, conforme universo da tabela de origem. Não representa variação dentro do município.",
        })
    for sexo, nome in [("feminina", "feminina"), ("masculina", "masculina")]:
        camadas.append({
            "id": "populacao_" + sexo + "_grupo_idade_pessoas", "nome": "População " + nome + " por faixa etária",
            "familia": "socioeconomica", "tema": "demografia", "periodo": "2022", "fonte": "IBGE · Censo",
            "tipo": "faixa_etaria", "unidade": "pessoas", "status": "disponivel", "sexo": sexo,
            "fonte_url": "https://censo2022.ibge.gov.br/",
            "observacao": "Selecione uma faixa etária. As faixas não são somadas aos indicadores municipais repetidos.",
        })
    anterior = ROOT / "site/data/catalogo.json"
    rasters = camadas_raster()
    if anterior.exists():
        atuais = json.loads(anterior.read_text(encoding="utf-8"))["camadas"]
        rasters = [r for r in atuais if r.get("tipo", "").startswith("raster")] or rasters
    config = ROOT / "site/data/configuracao_app.json"
    excluidas = set(json.loads(config.read_text(encoding="utf-8-sig")).get("camadas_excluidas", [])) if config.exists() else set()
    catalogo = {"versao": 1, "titulo": "Furnas · Observatório territorial", "temas": TEMAS, "municipios": MUNICIPIOS, "camadas": [c for c in camadas + rasters if c["id"] not in excluidas]}
    qualidade = {
        "linhas_origem": len(registros), "municipios": len(municipios), "indicadores_municipais": len(cabecalho[8:]),
        "notas": ["Os indicadores municipais repetidos em 21 faixas etárias foram utilizados uma única vez por município.", "Parauapebas não tem população de 1970 e 1980 preenchida na fonte; mantida como indisponível.", "As categorias de cor ou raça somam 10 pessoas a menos que a população total em cada município; valores originais preservados.", "Percentuais mantidos na escala 0–100, sem transformação em proporções.", "A unidade territorial do Censo é municipal; não há dados de bairros ou setores censitários nesta planilha."],
        "arquivo_origem": Path(planilha).name,
    }
    gravar_json(ROOT / "site/data/catalogo.json", catalogo)
    gravar_json(ROOT / "site/data/censo.json", {"municipios": municipios, "piramides": piramides, "qualidade": qualidade})
    with (ROOT / "site/data/censo_municipios.csv").open("w", newline="", encoding="utf-8-sig") as f:
        writer = csv.DictWriter(f, fieldnames=list(next(iter(municipios.values()))), delimiter=";")
        writer.writeheader(); writer.writerows(municipios.values())
    print(f"Censo importado: {len(registros)} linhas → {len(municipios)} municípios, {len(camadas)} indicadores. Sem multiplicar totais por faixa etária.")
    w.close()
    return catalogo


if __name__ == "__main__":
    arquivo = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "dados_brutos/censo/Censo_2022_Parauapebas_Maraba_Unificado.xlsx"
    importar(arquivo)
