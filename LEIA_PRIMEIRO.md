# Furnas · Observatório territorial

Aplicação com **quatro páginas HTML independentes**, pronta para execução local e publicação estática. A navegação troca de documento: não há roteador de SPA nem uma página longa dividida por âncoras.

O desenho usa o verde azulado e o cinza da Ero, a fonte Nunito e a organização por perspectivas e indicadores da referência RegeneraRS. O projeto é um painel de análise, sem afirmar que é um site institucional oficial da empresa.

## O que já funciona

- **Território:** mapa à esquerda, filtros de dimensão, tema, variável e município; legenda, consulta no mapa e exportação da seleção.
- **Comparação:** dois mapas da mesma variável, com a mesma escala de cores, e comparação dos valores ou das classes.
- **Indicadores:** comparação municipal, evolução populacional, pirâmide etária e mapa de calor de percentuais.
- **Dados e fontes:** catálogo pesquisável de 107 variáveis, períodos, unidades, disponibilidade e notas de qualidade.

A planilha anexada foi incorporada: **66 indicadores do Censo**, incluindo 64 municipais e dois indicadores por faixa etária. Os 42 registros da Base foram interpretados como dois municípios com 21 faixas etárias; os totais municipais repetidos não foram somados.

O catálogo também tem **22 produtos MapBiomas e 19 variáveis WorldClim**. Seus TIFFs estão no seu Windows e não vieram anexados ao chat. Por isso, essas camadas aparecem como pendentes até executar a integração abaixo. Não há mapas ambientais ou climáticos fictícios na entrega.

## 1. Onde extrair

Coloque a pasta `furnas_app` em:

```text
C:\Users\Welton Dionisio\Desktop\Base de Dados\Projeto Furnas\furnas_app
```

Ela já contém a cópia da planilha que você enviou e os limites municipais do IBGE preparados anteriormente neste projeto.

## 2. Abrir o app com os dados do Censo

Instale Node.js 22 ou superior, caso ainda não tenha. No PowerShell, execute:

```powershell
cd "C:\Users\Welton Dionisio\Desktop\Base de Dados\Projeto Furnas\furnas_app"
npm run dev
```

Abra **http://localhost:5173/**. Não é necessário executar `npm install`: o site não tem dependências npm. Leaflet e as fontes estão no pacote.

Alternativa sem Node.js, usando Python:

```powershell
cd "C:\Users\Welton Dionisio\Desktop\Base de Dados\Projeto Furnas\furnas_app"
py -m http.server 5173 --directory site
```

Abrir o HTML com duplo clique não é suficiente porque o navegador precisa carregar os arquivos de dados por HTTP.

## 3. Copiar automaticamente os rasters selecionados

O diretório que você mostrou na última execução foi:

```text
C:\Users\Welton Dionisio\MapBiomas_Carajas_APP\20261205_122429_442661
```

Mantenha `legendas_app.json` nesse diretório. O organizador lê os caminhos `raster_app` gravados nele e copia apenas os arquivos selecionados para os últimos períodos, sem carregar toda a série histórica.

Na pasta `furnas_app`, execute:

```powershell
py -m pip install -r requirements.txt

py scripts\organizar_dados.py --pasta-projeto "C:\Users\Welton Dionisio\Desktop\Base de Dados\Projeto Furnas" --mapbiomas-saida "C:\Users\Welton Dionisio\MapBiomas_Carajas_APP\20261205_122429_442661"
```

Se você gerar outra saída, troque apenas o caminho passado a `--mapbiomas-saida`. Também pode indicar a pasta `MapBiomas_Carajas_APP`: nesse caso o script escolhe o `legendas_app.json` com modificação mais recente dentro das subpastas.

### Organização criada

| Destino dentro de `furnas_app` | Arquivos | Finalidade |
|---|---|---|
| `dados_brutos/mapbiomas/` | TIFFs indicados em `raster_app`, `legendas_app.json`, CSVs da última execução e `catalogo_local.json` | Fonte das camadas ambientais. |
| `dados_brutos/worldclim/` | `Bio_01_recorte.tif` até `Bio_19_recorte.tif` | Fonte das 19 camadas climáticas. |
| `dados_brutos/vetores/` | `.shp`, `.shx`, `.dbf`, `.prj`, `.cpg` e o `.qgz`, quando encontrados na pasta original | Conservação do recorte fornecido e do projeto QGIS. |
| `dados_brutos/censo/` | `Censo_2022_Parauapebas_Maraba_Unificado.xlsx` | Planilha incorporada, já incluída no pacote. |
| `site/data/` | JSON, CSV, GeoJSON e imagens gerados | Apenas o que o navegador precisa carregar. |

Com os resultados que você mostrou, são esperados **40 TIFFs MapBiomas válidos**, incluindo os dois de borda reclassificada. A segunda safra fica indisponível para ambos os municípios. Irrigação e exploração madeireira não têm pixels válidos em Parauapebas; não se deve substituí-las por zero nem por outro ano.

Os nomes dos TIFFs copiados são normalizados como `cobertura_30m_1505536_2025.tif`, para facilitar a organização. Os arquivos de origem são preservados.

### Sobre os arquivos vetoriais

Mantenha os cinco arquivos com o mesmo nome-base:

```text
vetor_Marabá_Parauapeba_Pará.shp
vetor_Marabá_Parauapeba_Pará.shx
vetor_Marabá_Parauapeba_Pará.dbf
vetor_Marabá_Parauapeba_Pará.prj
vetor_Marabá_Parauapeba_Pará.cpg
```

O `.qgz` é usado pelo QGIS e não é necessário para o navegador. O painel e o preparo dos mapas usam os limites municipais IBGE 2025 incluídos em `site/data/municipios.geojson`; o vetor fornecido é guardado como referência. Se quiser substituir esses limites, converta os polígonos para GeoJSON em EPSG:4326 e preserve as propriedades `codigo_municipio` e `nome_municipio`. Não use um polígono da mina como se fosse o limite do município.

## 4. Confirmar os metadados do WorldClim

Os nomes `Bio_01_recorte.tif` etc. não informam a versão e o período. O painel inicialmente mostra **“Período a confirmar”**. WorldClim não deve ser apresentado como clima observado em 2025.

Se os arquivos forem confirmados como **WorldClim 2.1 histórico**, o período documentado é 1970–2000. Nesse caso, edite `configuracao_dados.json`:

```json
{
  "max_lado_imagem": 1800,
  "worldclim": {
    "periodo": "1970–2000",
    "versao": "2.1",
    "fatores_adicionais": {},
    "unidades_personalizadas": {}
  }
}
```

O importador aplica a escala e o offset declarados nos metadados do TIFF. Um fator adicional só deve ser configurado se a documentação da sua versão exigir. Não aplica automaticamente uma divisão por dez com base no nome do arquivo.

Exemplo de ajuste **somente se confirmado na origem**:

```json
"fatores_adicionais": {"bio_01": 0.1}
```

BIO4 é mantido como desvio-padrão × 100 e BIO15 como coeficiente de variação (%). Para transformar BIO4 em desvio-padrão em °C, configure fator adicional 0,01 e unidade personalizada, após confirmar a escala da versão utilizada.

## 5. Preparar os mapas

Depois de organizar os arquivos, execute:

```powershell
py scripts\preparar_mapas.py
```

O processo gera:

- Imagens PNG transparentes, reprojetadas para Web Mercator e recortadas por município.
- Legendas em português e cores no catálogo do app.
- Estatísticas calculadas nos pixels originais válidos, antes de reduzir a imagem.
- Escalas contínuas compartilhadas entre os municípios.
- Relatório em `dados_brutos/relatorio_importacao.json`.

Para começar por algumas camadas:

```powershell
py scripts\preparar_mapas.py --apenas mb_cobertura_30m bio_01 bio_12
```

As imagens são representações para navegação, com lado máximo de 1.800 pixels; não substituem os TIFFs originais em uma análise espacial de alta resolução. A aplicação não promete inspeção de cada pixel de 10 m no navegador. Para isso, uma etapa posterior pode gerar mosaicos de tiles ou publicar COGs em um serviço apropriado.

As categorias usam vizinho mais próximo. Variáveis contínuas usam interpolação bilinear somente na imagem. Médias e contagens são calculadas antes dessa redução. Percentuais de classes são percentuais dos pixels válidos, não estimativas de hectares nem da cobertura integral do município.

A imagem PNG usa diretamente as cores da legenda, portanto não depende da paleta embutida nos dois TIFFs de borda que emitiram o aviso do GDAL.

Recarregue o navegador depois da importação. Se o processo reportar pendências, consulte o relatório antes de publicar. Não substitui automaticamente dados ausentes por anos anteriores.

## 6. Atualizar o Censo no futuro

Substitua o XLSX na pasta `dados_brutos/censo/` e execute:

```powershell
py scripts\importar_censo.py
```

Ou forneça o caminho da nova planilha:

```powershell
py scripts\importar_censo.py "C:\caminho\Censo_2022_Parauapebas_Maraba_Unificado.xlsx"
```

O importador valida valores municipais divergentes entre faixas etárias e preserva as camadas raster já preparadas.

## 7. Publicar gratuitamente

**Recomendação: Cloudflare Pages**, por se tratar de um app estático que pode ser publicado sem servidor Python e sem banco de dados. O projeto também inclui configuração para Vercel.

Depois de preparar os dados:

```powershell
npm run build
```

Publique apenas a pasta **`dist`**. Os TIFFs, o XLSX e o projeto QGIS não entram no build.

### Cloudflare Pages

- Via Git: framework “None”, comando de build `npm run build`, diretório de saída `dist`.
- Via Direct Upload: envie o conteúdo da pasta `dist`.
- Sem Node.js: o conteúdo de `site` já é estático e pode ser publicado diretamente, depois da importação dos dados.
- Os limites consultados do plano Free são 20.000 arquivos e 25 MiB por arquivo. As imagens geradas com o limite padrão de 1.800 pixels ficam abaixo desse limite individual.

### Vercel

- Importe o repositório e use o arquivo `vercel.json` incluído.
- Comando de build: `npm run build`; saída: `dist`.
- A navegação continua sendo entre páginas HTML. Não crie um rewrite geral de todas as URLs para `index.html`.
- Verifique a elegibilidade e os limites do plano escolhido para o contexto de uso do projeto.

Não foram criados conta, repositório remoto nem publicação. A etapa de deploy fica com você, como solicitado.

## Fontes e limites de interpretação

- Ero, referência visual: https://www.ero.com/pt-br/o-que-fazemos/projeto-furnas/
- RegeneraRS, referência de organização: https://dashboard-regenera-v-2.vercel.app/
- WorldClim, definições BIO1–BIO19: https://www.worldclim.org/data/bioclim.html
- WorldClim 2.1, período histórico: https://www.worldclim.org/data/worldclim21.html
- MapBiomas: https://brasil.mapbiomas.org/
- Cloudflare Pages, limites: https://developers.cloudflare.com/pages/platform/limits/
- Vercel: https://vercel.com/docs/plans/hobby

Os mapas de fundo usam OpenStreetMap ou Esri, com atribuição visível. O carregamento depende da internet e das condições dos provedores. Não há chave de API obrigatória na configuração entregue.

Os limites do município não são a área da mina ou a área de influência do empreendimento. O painel não inventa coordenadas do empreendimento, dados de bairros nem escores de risco. As categorias de suscetibilidade não são um cálculo Mosler.

## Verificação da entrega

A importação do Censo foi validada contra a planilha anexada: 534.369 pessoas nos dois municípios, sem somar novamente as linhas das faixas etárias. O pipeline raster foi exercitado com arquivos de teste para validar códigos, máscaras, zeros válidos, escalas, reprojeção e exportação. Os TIFFs reais do seu computador serão processados quando você executar a integração local.
