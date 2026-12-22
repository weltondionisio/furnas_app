# Projeto Furnas | Observatório Territorial

O observatório reúne mapas, indicadores e análises de **Parauapebas e Marabá**, na região de Carajás, no Pará. A equipe do Projeto Furnas pode comparar os municípios, consultar as condições ambientais dentro dos perímetros do empreendimento e identificar situações que merecem verificação em campo.

**[Abrir o observatório](https://furnas-app-khaki.vercel.app/)** · [Comparar municípios](https://furnas-app-khaki.vercel.app/comparacao) · [Consultar dados e fontes](https://furnas-app-khaki.vercel.app/dados) · [Ver a análise de risco](https://furnas-app-khaki.vercel.app/?municipio=todos#mosler)

## Diagnóstico multidimensional do território

A versão de dezembro de 2026 reúne **564 variáveis**. Os cartões acima do mapa permitem explorar sete dimensões. Cada valor conserva a unidade e o período da fonte original.

| Dimensão | Variáveis | Exemplos de consulta |
| --- | ---: | --- |
| Política | 7 | Gestão municipal e contratações públicas |
| Social | 44 | População, escolaridade e composição domiciliar |
| Econômica | 215 | Emprego formal, salários, receitas municipais e compensação pela mineração |
| Ambiental | 48 | Temperatura, precipitação, vegetação, fogo e recursos hídricos |
| Segurança | 31 | Sinistros de trânsito e registros de segurança pública |
| Geoespacial e infraestrutura | 34 | Rodovias, saneamento, entorno urbano e uso do território |
| Cibernética e conectividade | 185 | Cobertura móvel, sinal nas rodovias, fibra e redes de transporte |

### Como explorar os dados

Em **Território**, escolha a dimensão, o tema, a variável e o município. A opção **Ambos** permite visualizar os dois municípios na mesma escala. Alterne entre mapa de calor, água e floresta, ruas e cidades ou satélite. Use **Exportar esta seleção** para baixar os dados em CSV.

As linhas contínuas delimitam os municípios. Os tracejados identificam as Áreas Diretamente Afetadas (ADAs) da pesquisa mineral e da proposta para o pedido de Licença Prévia. Uma medida municipal, como a receita pública, recebe uma cor por município. Já uma camada raster, como a precipitação, permite observar variações dentro de cada perímetro.

Em **Comparação**, examine os dois territórios lado a lado e consulte a evolução da população, a pirâmide etária e os gráficos comparativos. **Dados e fontes** permite conferir a origem, o período e a disponibilidade das variáveis.

## Assistente territorial

O assistente fica aberto abaixo do mapa. É possível fazer perguntas em português ou espanhol, por exemplo:

- Como a cobertura 4G de moradores se compara à cobertura das rodovias em Marabá?
- Qual é a temperatura média anual na ADA da pesquisa mineral?
- ¿Cómo se comparan los ingresos municipales de Parauapebas y Marabá?

A aplicação usa geração aumentada por recuperação (RAG). O servidor identifica a variável e o recorte, recupera os dados do catálogo e calcula as estatísticas. A API do Gemini auxilia na interpretação e na redação das consultas. As respostas usam as bases integradas ao observatório, sem pesquisa na web.

Em comparações numéricas, a média municipal atribui peso igual aos dois municípios. Para uma variável contínua dentro de uma ADA, a média e o desvio padrão descrevem os pixels válidos naquele perímetro. As classes de uso da terra são apresentadas por nome e participação na área analisada.

## Fontes e cobertura dos dados

O catálogo combina 363 indicadores do recorte nacional, 64 do Censo, 98 do FINBRA/Siconfi e 39 camadas do MapBiomas e do WorldClim. A chave de integração é o código IBGE de cada município, **1505536** para Parauapebas e **1504208** para Marabá.

As fontes incluem IBGE, Tesouro Nacional, Novo Caged, PNCP, ANM, Funai, ICMBio, PRF, Sinesp e Anatel. Os [endereços das fontes](site/assets/referencias.js) estão organizados por tema. O [recorte nacional](site/data/recorte_nacional.json) registra o arquivo, a aba e o campo de origem.

Um zero confirmado permanece disponível. Quando falta uma observação, o painel identifica o município sem dados. Variáveis ausentes nos dois municípios ficam fora das consultas e dos cálculos.

## Triagem de risco pelo método Mosler adaptado

O painel aplica a fórmula `ER = [(F × S) + (P × E)] × (A × V)` a nove cenários de risco territorial, econômico, ambiental e operacional. Cada cenário tem um cálculo independente para Marabá e Parauapebas. O destaque é o maior ER completo do recorte. A equipe precisa validar os indicadores indiretos e os cortes desta triagem antes de usá-los para uma decisão de viabilidade. Os controles observados são municipais.

O painel e o assistente compartilham a [rotina de cálculo](site/assets/mosler.js). Cada critério recebe uma nota de 1 a 5. Em **Ver dados e cálculo**, é possível conferir as evidências e as operações que produziram o índice. Se faltar um critério, o cenário fica sem pontuação.

| Nível | Índice ER | Classificação |
| --- | --- | --- |
| 1 | 2–250 | Muito baixo |
| 2 | 251–500 | Baixo |
| 3 | 501–750 | Moderado |
| 4 | 751–1.000 | Alto |
| 5 | 1.001–1.250 | Muito alto |

### Recorte censitário do empreendimento

O filtro inicia na ADA proposta para a Licença Prévia. A ADA da pesquisa mineral também está disponível. Os dois polígonos atravessam os setores rurais 150420805000640 (Marabá) e 150553605000475 (Parauapebas). Cada setor entra uma vez por município e perímetro, sempre que a interseção tiver área positiva. A população é a do setor inteiro. As duas ADAs compartilham os setores e, por isso, produzem os mesmos resultados com esta malha.

A rotina calcula a mediana de cada variável antes de atribuir as notas. Cada setor tem o mesmo peso. Para chuva, usa a mediana dos pixels cujo centro cai no setor, em cada banda do [WorldClim 2.1](https://worldclim.org/data/worldclim21.html). Para abastecimento, calcula 100 × (V00001 − V00111) / V00001 por setor e toma a mediana dos percentuais válidos. Zeros publicados participam. Valores protegidos e denominadores nulos ficam fora do cálculo.

Na ausência de uma medida local, usa-se a mediana das observações comparáveis no próprio município. Para a população e a água, são os setores rurais. Para chuva, são os pixels municipais. Totais e taxas publicados uma única vez conservam seu valor. A MUNIC mantém as categorias originais. Para o fogo, a base atual oferece a contagem de meses por município, calculada sobre a distribuição mensal da área queimada.

Exceto na dependência econômica, a classificação de extensão usa os quintis dos 136 setores rurais dos dois municípios. As demais regras de pontuação continuam específicas de cada cenário. Os índices servem à triagem do entorno e à seleção de prioridades para verificação em campo.

**Cenários e hipóteses de triagem**

- **Enchentes e queimadas** usam as consequências e medidas da MUNIC, com a distribuição mensal de fogo do MapBiomas para queimadas.
- **Deslizamentos** usam a maior consequência declarada, os tipos de área atingidos (MGRD1621 a 1626) e as medidas de estabilização, contenção, contingência e alerta. O recorte municipal não substitui a avaliação geotécnica da mina.
- **Seca** utiliza a parcela dos domicílios fora da rede geral como aproximação de dependência de outras fontes. A sazonalidade é medida pelo déficit relativo da chuva do trimestre seco em relação à média trimestral histórica. Os planos de seca e redução de riscos e a cobertura rodoviária compõem a vulnerabilidade.
- **Acidente fatal de trânsito e violência letal** pressupõem gravidade máxima (P = 5) pela definição dos cenários. A usa quintis de taxas municipais de mortes no trânsito e vítimas de homicídio doloso do Sinesp em 2025 por 100 mil habitantes, com população da MUNIC e referência de municípios com ao menos 100 mil habitantes. V usa a lacuna rodoviária de 4G como aproximação da dificuldade de pedir socorro. Não se inferem ocorrências da empresa a partir dos totais municipais.

- **Dependência econômica da mineração** considera a exposição a uma retração das indústrias extrativas (seção B do Novo Caged 2025). F é a parcela das admissões, S a razão entre o salário médio de entrada da seção e o geral, A a razão entre desligamentos e admissões e V a soma dos quadrados das participações das outras seções nas admissões fora da extração. Os quintis usam municípios com pelo menos 100 admissões e uma na seção B, exigindo 10 na seção B para S e A. Para E, comparamos a CFEM de produtor por habitante entre municípios com repasse positivo. P usa a razão entre esse repasse e a receita corrente bruta de 2025, com limites propostos de 1%, 5%, 10% e 20%. As medidas são municipais.
- **Supressão de vegetação e perda de biodiversidade** estima pressão sobre os habitats a partir do MapBiomas 2025. F usa a proporção de cobertura nativa na ADA inteira (30 m). Na camada de desmatamento, S usa a fração primária entre as classes 2 e 3, e A a fração suprimida entre as transições 4, 5 e 6, também na ADA inteira. No município, P usa a classe 4 sobre a soma de 4 e 6 e V a classe 1 sobre todos os pixels válidos. As frações avançam uma nota a cada 20 pontos percentuais. E representa o entorno rural. O cenário avalia a exposição potencial, sem quantificar espécies perdidas ou atribuir desmatamento ao projeto.
- **Interrupção das comunicações de campo e da conectividade operacional** usa F e E dos deslocamentos. S e V usam quintis inversos das prestadoras de backhaul (2026) e enlaces de fibra (2025) em municípios a partir de 100 mil habitantes. P usa a parcela das rodovias fora da cobertura 4G estimada. A usa o complemento da mediana da cobertura territorial 4G dos setores, com referência municipal quando necessário. P e A avançam uma nota a cada 20 pontos percentuais. A cobertura modelada indica alcance de sinal, não frequência de panes.

Para reproduzir os quintis e o cruzamento 4G, execute `python scripts/referencias_cenarios.py MUNIC_Brasil_Anatel_Infraestrutura_2026.xlsx Anatel_Mosaico_Shapefiles_2026.zip` com NumPy, Shapely 2.1 ou superior e pyproj. O script une as áreas de sinal das nove prestadoras a −110 dBm antes de medir a cobertura por setor em SIRGAS 2000 / UTM 22S. A aplicação lê os resultados em `configuracao_app.json` e as estatísticas das ADAs em `estatisticas_adas.json`.

A seleção é específica de Furnas. As referências temáticas incluem [gestão de riscos na mineração](https://vale.com/pt/esg/metodologias-e-mapeamentos-de-analise-de-risco), [gestão da água](https://www.vale.com/documents/d/guest/pol-0032-g_agua-e-recursos-hidricos_p) e [gestão estratégica de risco](https://grupoatenealatam.com/). Os indicadores e pesos são hipóteses do painel, sujeitos a validação em campo.

<details>
<summary>Regras de referência para cheias e queimadas</summary>

| Critério | Referência para a nota |
| --- | --- |
| Função | Participação das seções B, F e H nas admissões do Novo Caged 2025, em quintis nacionais com pelo menos 100 admissões totais e os três setores preenchidos. |
| Substituição | Quilômetros das malhas federal e estadual por mil km² da malha municipal Anatel Mosaico, em quintis nacionais inversos com os dois registros presentes. |
| Profundidade | Consequência mais grave na MUNIC 2025, campos MGRD08, 09 e 1011, 1013–1016 para cheias e MGRD16A, 16B, 16D1–3, 16D5–8 para queimadas naturais. |
| Extensão | Mediana de moradores por setor rural do Censo 2022. As faixas começam em 0, 69, 130, 254 e 470 moradores. |
| Agressão | Variedade de eventos hídricos na MUNIC (MGRD06, 08, 11) ou parcela dos meses com ao menos 1% dos pixels queimados no ano (MapBiomas 2025). |
| Vulnerabilidade | Média entre o percentual de extensão rodoviária sem 4G estimado pela Anatel e o percentual de medidas ausentes na MUNIC (MGRD177 e 181, 184, 186 para cheias ou 177 e 16E1, 16E2, 16E6 para queimadas). |

Os critérios A e V sobem uma nota a cada 20 pontos percentuais. Os cenários usam medidas de ocorrência diferentes e servem à priorização inicial. Os índices não são probabilidades. A avaliação de uma rota ou ativo específico requer dados locais de exposição, alternativas de acesso, efeitos da interrupção e controles operacionais.

A [memória de cálculo](https://www.nppg.org.br/patorreb/files/artigos/80659.pdf) e as [faixas de classificação](https://www.bdm.unb.br/bitstream/10483/1585/1/2008_GabrieladeCastroGilbertoPenha.pdf#page=55) são referências para a implementação.

</details>

## Execução local

Com Git e **Node.js 22 ou superior**, execute no terminal:

```sh
git clone https://github.com/weltondionisio/furnas_app.git
cd furnas_app
npm run dev
```

Abra [localhost:5173](http://localhost:5173). O repositório já inclui os dados preparados para visualizar os mapas, os gráficos e a triagem de risco.

Para habilitar as consultas ao Gemini, copie [.env.example](.env.example) para `.env.local` na raiz do projeto. Preencha `GEMINI_API_KEY` e reinicie o servidor. Na Vercel, configure essa variável no ambiente do projeto. Mantenha a chave fora do repositório e do código enviado ao navegador.

## Estrutura do projeto

| Diretório | Conteúdo |
| --- | --- |
| [site](site/) | Páginas, estilos, gráficos e mapas interativos em Leaflet |
| [site/data](site/data/) | Catálogo, geometrias, estatísticas e parâmetros de cálculo |
| [api](api/) e [server](server/) | Atendimento das consultas, recuperação de dados e validação das respostas |
| [scripts](scripts/) | Importação, processamento geoespacial, calibração, servidor local e compilação |
| [tests](tests/) | Testes automatizados do painel, dos cálculos e do assistente |

### Atualização das bases

Para reprocessar os dados, instale as dependências Python de [requirements.txt](requirements.txt). Ao substituir a planilha nacional, use o mesmo arquivo nas duas etapas abaixo. O primeiro comando extrai os municípios e o segundo recalcula os quintis nacionais e atualiza as respostas da MUNIC.

```sh
python -m pip install -r requirements.txt
python scripts/importar_base_nacional.py caminho/da/base.xlsx
python scripts/calibrar_mosler.py caminho/da/base.xlsx

# Após atualizar a malha, as ADAs ou o clima, recalcule os setores.
# A opção --fogo mes_fogo_2025.tif também permite calcular os meses por setor.
python scripts/medianas_mosler.py BRA_wc2.1_30s_bio.tif
```

Os módulos `importar_censo.py` e `importar_finbra.py` tratam as planilhas demográficas e fiscais. Para atualizar mapas e perímetros, confira [configuracao_dados.json](configuracao_dados.json), importe as geometrias com `importar_adas.py` e regenere os produtos com `preparar_mapas.py`, `preparar_assistente.py` e `preparar_perimetros.py`. Confira a disponibilidade com `verificar_disponibilidade.py` antes da publicação.

### Testes e publicação

```sh
npm run check
node --test tests/*.test.js
npm run build
```

O build copia o conteúdo de `site/` para `dist/`. A [configuração da Vercel](vercel.json) publica essa pasta e executa o assistente em `api/assistente.js`. Um servidor exclusivamente estático atende às páginas e aos mapas, mas exige uma API separada para as consultas ao assistente.

Consulte os [créditos das bibliotecas e dos recursos de terceiros](THIRD_PARTY_NOTICES.md).
