"""Metadados públicos usados pelo importador e pela aplicação."""

# Códigos IBGE usados nas chaves do catálogo.
MUNICIPIOS = {"1505536": "Parauapebas", "1504208": "Marabá"}

TEMAS = {
    "demografia": {"nome": "População e território", "familia": "socioeconomica"},
    "educacao": {"nome": "Educação", "familia": "socioeconomica"},
    "saneamento": {"nome": "Domicílios e saneamento", "familia": "socioeconomica"},
    "mobilidade": {"nome": "Infraestrutura e mobilidade", "familia": "socioeconomica"},
    "inclusao": {"nome": "Diversidade e inclusão", "familia": "socioeconomica"},
    "clima": {"nome": "Clima e bioclimáticas", "familia": "climatica"},
    "cobertura": {"nome": "Cobertura e uso da terra", "familia": "ambiental"},
    "fogo": {"nome": "Fogo e queimadas", "familia": "ambiental"},
    "agua": {"nome": "Água e corpos hídricos", "familia": "ambiental"},
    "degradacao": {"nome": "Vegetação e degradação", "familia": "ambiental"},
    "suscetibilidade": {"nome": "Suscetibilidade e segurança hídrica", "familia": "ambiental"},
}

MAPBIOMAS = [
    ("cobertura_30m", "Cobertura e uso da terra · 30 m", "cobertura", "2025"),
    ("cobertura_10m", "Cobertura e uso da terra · 10 m", "cobertura", "2025"),
    ("desmatamento", "Desmatamento e vegetação secundária", "degradacao", "2025"),
    ("irrigacao", "Sistemas de irrigação", "cobertura", "2025"),
    ("segunda_safra", "Cultivos de segunda safra", "cobertura", "2025"),
    ("mineracao", "Substância declarada no processo minerário", "cobertura", "2025"),
    ("vigor", "Vigor da pastagem", "cobertura", "2025"),
    ("deslizamento", "Suscetibilidade urbana a deslizamentos", "suscetibilidade", "2024"),
    ("inundacao", "Suscetibilidade urbana a inundação", "suscetibilidade", "2024"),
    ("ish", "Segurança hídrica · projeção 2035", "suscetibilidade", "Projeção 2035"),
    ("queimada_anual", "Área queimada no ano", "fogo", "2025"),
    ("queimada_cobertura", "Área queimada por cobertura e uso", "fogo", "2025"),
    ("cicatriz", "Tamanho da cicatriz de fogo", "fogo", "2025"),
    ("severidade", "Severidade potencial do fogo", "fogo", "2025"),
    ("mes_fogo", "Mês da área queimada", "fogo", "2025"),
    ("acumulada", "Área queimada acumulada", "fogo", "1985–2025"),
    ("acumulada_cobertura", "Área queimada acumulada por cobertura", "fogo", "1985–2025"),
    ("agua", "Superfície de água", "agua", "2025"),
    ("corpos", "Tipos de corpos hídricos", "agua", "2025"),
    ("borda", "Distância da borda · faixas", "degradacao", "2024"),
    ("morfologia", "Morfologia da paisagem", "degradacao", "2024"),
    ("madeira", "Exploração madeireira detectada", "degradacao", "2024"),
]

BIOCLIM = [
    (1, "Temperatura média anual", "°C"),
    (2, "Amplitude térmica diária média", "°C"),
    (3, "Isotermalidade", "%"),
    (4, "Sazonalidade da temperatura", "DP × 100"),
    (5, "Temperatura máxima do mês mais quente", "°C"),
    (6, "Temperatura mínima do mês mais frio", "°C"),
    (7, "Amplitude térmica anual", "°C"),
    (8, "Temperatura média do trimestre mais chuvoso", "°C"),
    (9, "Temperatura média do trimestre mais seco", "°C"),
    (10, "Temperatura média do trimestre mais quente", "°C"),
    (11, "Temperatura média do trimestre mais frio", "°C"),
    (12, "Precipitação anual", "mm"),
    (13, "Precipitação do mês mais chuvoso", "mm"),
    (14, "Precipitação do mês mais seco", "mm"),
    (15, "Sazonalidade da precipitação", "CV (%)"),
    (16, "Precipitação do trimestre mais chuvoso", "mm"),
    (17, "Precipitação do trimestre mais seco", "mm"),
    (18, "Precipitação do trimestre mais quente", "mm"),
    (19, "Precipitação do trimestre mais frio", "mm"),
]


def tema_censo(coluna):
    '''Identifica o tema correspondente à coluna do Censo.'''
    if coluna.startswith(("alfabetizacao_", "instrucao_")):
        return "educacao"
    if coluna.startswith(("domicilios_", "composicao_", "residencia_favelas_")):
        return "saneamento"
    if coluna.startswith(("entorno_", "transporte_")):
        return "mobilidade"
    if coluna.startswith(("populacao_cor_", "populacao_religiao_", "deficiencia_")):
        return "inclusao"
    return "demografia"


def camadas_raster():
    '''Monta a lista de camadas raster previstas para o observatório.'''
    camadas = []
    for id_, nome, tema, periodo in MAPBIOMAS:
        obs = "Pixels sem informação permanecem sem informação; não equivalem automaticamente à ausência do fenômeno."
        if id_ == "mineracao":
            obs += " A substância corresponde à declaração no processo minerário, não à confirmação da extração."
        if id_ in {"inundacao", "deslizamento"}:
            obs += " Suscetibilidade espacial; não é um escore de risco Mosler."
        if id_ == "borda":
            obs += " Faixas derivadas da distância em metros; a classe acima de 1.000 m foi acrescentada para visualização."
        if id_ == "segunda_safra":
            obs = "O Pará não integra a cobertura geográfica deste produto beta da Coleção 11."
        camadas.append({
            "id": "mb_" + id_, "origem_id": id_, "nome": nome,
            "familia": "ambiental", "tema": tema, "periodo": periodo,
            "fonte": "MapBiomas", "tipo": "raster_categorico", "unidade": "classe",
            "observacao": obs, "legenda": {}, "territorios": {},
            "status": "fora_da_cobertura" if id_ == "segunda_safra" else "aguardando_integracao",
            "fonte_url": "https://brasil.mapbiomas.org/",
        })
    for numero, nome, unidade in BIOCLIM:
        camadas.append({
            "id": f"bio_{numero:02d}", "nome": f"BIO{numero} · {nome}",
            "familia": "climatica", "tema": "clima", "periodo": "1970–2000",
            "fonte": "WorldClim", "tipo": "raster_continuo", "unidade": unidade,
            "observacao": "",
            "territorios": {}, "status": "aguardando_integracao",
            "fonte_url": "https://www.worldclim.org/data/bioclim.html",
        })
    return camadas
