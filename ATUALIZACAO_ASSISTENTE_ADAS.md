# Assistente por ADA — Projeto Furnas

Esta atualização permite consultar a **ADA da pesquisa mineral** e a **ADA da LP proposta (EIA/RIMA)**. As respostas municipais, o Censo e os indicadores FINBRA/SICONFI continuam disponíveis.

## Como instalar

1. Feche o servidor local com `Ctrl+C`, caso esteja aberto.
2. Extraia o conteúdo deste pacote em `C:\Users\Welton Dionisio\Desktop\Base de Dados\Projeto Furnas\furnas_app`, mantendo as subpastas e aceitando substituir os arquivos correspondentes. Não crie outra pasta `furnas_app` dentro dela.
3. Abra `Preparar_Estatisticas_ADAs.ipynb` no Jupyter ou no VS Code. Execute a única célula de código. O caminho da pasta do app já está preenchido; as dependências ausentes são instaladas pela própria célula.
4. Confira o resumo apresentado. O relatório completo fica em `dados_brutos\diagnostico\estatisticas_adas.csv`.
5. Envie os arquivos atualizados do pacote **e o arquivo gerado `site/data/estatisticas_adas.json`** para o repositório no GitHub. Faça um novo deploy na Vercel. Não é necessário enviar TIFFs ou dados brutos.

Para testar localmente, abra o CMD na pasta do app e execute `npm run dev`. Recarregue o navegador com `Ctrl+F5`. A configuração da chave Gemini continua sendo a mesma já utilizada no projeto.

O pacote não contém estatísticas reais pré-calculadas das ADAs: os TIFFs completos estão no seu computador. Até a execução do notebook e a publicação do JSON gerado, o assistente informará que as estatísticas por ADA estão pendentes. Ele não usará as médias municipais como substitutas.

## O que pode perguntar

- “Faça um panorama completo da ADA da pesquisa mineral.”
- “Qual a temperatura média na ADA da LP proposta?”
- “Quais classes de cobertura existem na ADA da pesquisa mineral, em percentuais e hectares?”
- “Compare a precipitação nas duas ADAs.”
- “Faça um resumo da ADA da LP em espanhol.”

Você também pode clicar no nome de uma ADA na legenda do mapa: o mapa enquadra a área e a seleciona para perguntas como “Qual a cobertura nesta ADA?”. Uma pergunta explícita sobre Marabá ou Parauapebas continua usando o município. Os links apresentados pelo assistente podem abrir a camada e enquadrar o perímetro correspondente.

## Dados utilizados e interpretação

O notebook lê os rasters originais de `dados_brutos/mapbiomas` e `dados_brutos/worldclim`, junto com `site/data/areas_furnas.geojson`. Para MapBiomas, prefere os TIFFs consolidados de 2025 já utilizados no projeto. Fontes municipais são reunidas somente quando vinculadas ao período do catálogo; grades desalinhadas ou pixels sobrepostos conflitantes são sinalizados para revisão, sem interpolação.

São usados os pixels válidos cujos **centros** estão dentro do polígono, excluindo buracos e NoData e preservando zeros válidos. A grade original é mantida. Um perímetro menor do que um pixel pode não conter centro algum; nesse caso não é criada uma estimativa artificial.

Variáveis contínuas apresentam **média ± desvio padrão amostral dos pixels válidos**, com unidade, período e número de pixels. WorldClim continua identificado como climatologia; não é renomeado como observação de 2025. Com apenas um pixel válido, a média é apresentada com DP indisponível.

Variáveis categóricas apresentam **nomes das classes**, percentuais dos pixels válidos e hectares estimados dos pixels selecionados. Códigos de classes não são promediados. Os hectares são estimativas da grade, incluindo pixels das bordas, e podem diferir da área vetorial da ADA. Percentual de pixels válidos não é automaticamente percentual de toda a ADA, sobretudo em produtos que só mapeiam um fenômeno específico. Falta de pixels não prova ausência de fogo, água, mineração ou outro fenômeno.

As ADAs se sobrepõem: cada uma é calculada separadamente. Os resultados não são somados nem combinados em uma média que duplique a sobreposição. A área da união e interseções de uma ADA com um município não são calculadas nesta atualização.

**Censo e FINBRA/SICONFI permanecem municipais.** Não há distribuição proporcional de população ou receita por hectare, nem criação de indicadores sociais para as ADAs. Os gráficos municipais existentes continuam representando municípios; os valores por ADA são apresentados pelo assistente. Não são criados escores Mosler ou relações causais.

O índice guarda a assinatura do catálogo e dos polígonos. Depois de atualizar rasters, fatores de escala, legendas ou perímetros, execute novamente o notebook e publique o JSON gerado. Resultados com catálogo ou geometria incompatíveis são recusados pelo assistente. Leituras inalteradas são reaproveitadas para acelerar novas execuções.

## Verificação técnica

Os testes de cálculo usam rasters sintéticos com recortes irregulares, anéis internos, NoData, zeros válidos, escalas, sobreposição de fontes, áreas geográficas e projetadas e cache. Os testes da API verificam escopo, assinaturas, manutenção das respostas municipais e preservação de valores e nomes. O Gemini é simulado nos testes: não há pesquisa externa ou consumo da chave.

Para reproduzir: `node --test tests/*.test.js`, `python -m unittest discover -s tests -p test_preparar_perimetros.py` e `npm run build`.
