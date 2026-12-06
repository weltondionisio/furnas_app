# Furnas — crédito Atenea e assistente de dados

## Instalar a atualização

Copie o conteúdo do ZIP para a pasta existente abaixo, mesclando as pastas e aceitando substituir os arquivos correspondentes:

`C:\Users\Welton Dionisio\Desktop\Base de Dados\Projeto Furnas\furnas_app`

O pacote contém os arquivos completos alterados, a imagem fornecida, a API, os scripts e a configuração. Seus arquivos `catalogo.json`, `censo.json`, rasters e planilhas não são substituídos por dados desta cópia de desenvolvimento. As exclusões anteriores são mantidas.

O crédito “Desenvolvido por Grupo Atenea LATAM”, com a imagem recebida e o link https://grupoatenealatam.com/, aparece alinhado à direita no rodapé das quatro páginas. O botão do assistente fica fixo no canto inferior direito, acima do rodapé, sem cobrir o crédito.

## Preparar os seus dados locais

Após preparar os mapas e as legendas, execute o notebook de uma célula incluído ou cole a célula abaixo no seu notebook atual:

```python
from pathlib import Path
import importlib.util, subprocess, sys, runpy
APP = Path(r"C:\Users\Welton Dionisio\Desktop\Base de Dados\Projeto Furnas\furnas_app")
deps = {"PIL":"Pillow", "numpy":"numpy", "openpyxl":"openpyxl", "rasterio":"rasterio", "pyproj":"pyproj"}
faltam = [p for m,p in deps.items() if not importlib.util.find_spec(m)]
if faltam: subprocess.check_call([sys.executable, "-m", "pip", "install", *faltam])
runpy.run_path(str(APP/"scripts/verificar_disponibilidade.py"))["auditar"](APP)
dados_ia = runpy.run_path(str(APP/"scripts/preparar_assistente.py"))["preparar"](APP)
```

Não há autenticação do Earth Engine ou novo download dos rasters nesta etapa. A primeira leitura dos TIFFs pode levar alguns minutos. As leituras seguintes reaproveitam os resultados quando arquivos, estatísticas, geometria e fatores de escala permanecem iguais.

O preparo usa:

- a planilha canônica em `dados_brutos/censo`, identificada pelo nome registrado em `site/data/censo.json`;
- os TIFFs finais em `dados_brutos/mapbiomas` e `dados_brutos/worldclim`, usando o catálogo local do MapBiomas quando disponível;
- as geometrias municipais do próprio app e a máscara de pixels válidos de cada TIFF;
- os nomes, unidades, datas e legendas já integrados ao catálogo.

A planilha é conferida contra os valores municipais publicados no app. Valores municipais repetidos nas linhas por faixa etária são usados uma vez, sem multiplicar os totais. As classes, contagens e médias dos rasters também são comparadas às estatísticas publicadas. Uma divergência gera pendência e impede o uso daquele enriquecimento, em vez de misturar dados de versões diferentes.

O arquivo gerado é `site/data/assistente_extra.json`. Ele acrescenta procedência da planilha, resolução, CRS, contagem de pixels válidos, DP espacial de camadas contínuas e áreas por classe quando a grade permite o cálculo geodésico. Os originais permanecem preservados. Pendências ficam em `dados_brutos/diagnostico/pendencias_assistente.csv`.

As áreas em hectares são aproximações dos pixels válidos mapeados na grade geográfica, não medições cadastrais. Para grades projetadas ou com rotação, o preparo atual não inventa áreas: conserva os percentuais e informa a limitação quando hectares são solicitados.

Se a planilha tiver outro nome/caminho, use `preparar(APP, planilha=Path(r"CAMINHO_DA_PLANILHA.xlsx"))`. Se um raster não for localizado, confira as pastas e `catalogo_local.json`. O assistente ainda pode consultar os valores municipais e estatísticas já publicados no catálogo; áreas e estatísticas adicionais dependem do preparo bem-sucedido.

## Ativar a IA

A integração segue o funcionamento do Regenera: **Gemini no servidor**, com seleção estruturada dos dados e redação validada. Não é um chat simulado. É necessário configurar uma chave válida do Gemini; a chave não acompanha o pacote.

Para rodar no Windows, use Node **22 ou superior**. Na raiz de `furnas_app`, crie `.env.local` a partir de `.env.example` e preencha:

```dotenv
GEMINI_API_KEY=COLOQUE_SUA_CHAVE_AQUI
GEMINI_MODEL=gemini-3.5-flash-lite
```

Você pode usar a chave do seu projeto Gemini já utilizado no Regenera, se ela permitir esse modelo e aplicação. Não escreva a chave nos arquivos JavaScript, no HTML ou em `site/data`.

Abra um terminal na raiz de `furnas_app` e execute:

```bash
npm run dev
```

Abra `http://localhost:5173`. Esse servidor entrega a interface e a API `/api/assistente` e carrega `.env.local` automaticamente. Um servidor somente estático, como `py -m http.server`, entrega os mapas mas não executa a API do chat. Depois de editar `.env.local`, reinicie `npm run dev`.

## Publicar depois na Vercel

Publique a raiz completa do projeto, com `api`, `server`, `site`, `scripts`, `package.json` e `vercel.json`. A função precisa estar incluída; enviar somente `dist` para hospedagem estática não ativa a IA.

Configurações:

- Framework Preset: **Other**;
- Node: **22 ou superior**;
- Build: `npm run build`;
- Output: `dist`;
- Environment Variables: `GEMINI_API_KEY` e, opcionalmente, `GEMINI_MODEL`;
- depois de preparar/alterar os dados locais, faça um novo build/deploy para publicar a mesma versão dos JSONs e imagens.

`vercel.json` já inclui os JSONs do app na função Node. Os TIFFs e o XLSX são processados antes da publicação; a IA usa seus resultados estruturados. Não precisa publicar gigabytes de arquivos brutos para responder às perguntas.

As credenciais e o provedor de IA têm cotas e condições próprias da sua conta. Não foi feita publicação nem alteração no repositório remoto.

## Como as respostas são calculadas

| Situação | Regra |
| --- | --- |
| Pergunta sobre os dois municípios ou sem município específico | Média simples dos valores municipais ± desvio padrão **amostral**, com peso igual para cada município |
| Pergunta que cita apenas Marabá ou Parauapebas | Valor e detalhes daquele município |
| “Nesse município” / “município selecionado” | Usa o filtro municipal quando ele identifica um município; caso contrário, a referência explícita recente da conversa |
| Variável categórica | Média ± DP dos percentuais de cada classe; nunca dos códigos |
| Raster contínuo | O valor municipal é a média dos pixels válidos. O DP entre municípios é diferente do DP espacial entre pixels |
| Área de classe em hectares | Usa a área calculada nos pixels originais, quando disponível; não multiplica percentuais de pixels pela área total do município |
| Percentuais do Censo | Preserva o universo de cada tabela; média municipal não equivale ao percentual combinado de todas as pessoas |
| Dado ausente ou excluído | Informa que a informação não está disponível; não preenche por estimativa |

O DP usa o divisor `n - 1`. Com apenas um município com informação, não é apresentado um DP entre municípios. O DP entre os municípios descreve a diferença entre eles e não é um intervalo de confiança, uma margem de erro ou a variabilidade interna de cada território.

Exemplo com os valores populacionais já integrados: Parauapebas, 267.836 pessoas; Marabá, 266.533 pessoas. Para ambos, a média é **267.184,5 ± 921,36 pessoas**. Para Marabá, a resposta informa **266.533 pessoas**.

A série histórica de população começa em 1991. As cinco variáveis retiradas anteriormente continuam fora do catálogo utilizado pela IA, mesmo que uma importação posterior recrie suas entradas.

## O que o assistente consulta

Ele utiliza os dados que alimentam os mapas e gráficos: valores do Censo, pirâmides etárias, estatísticas e classes do MapBiomas e médias do WorldClim. Pode detalhar a composição, explicar as escalas e o significado espacial do mapa, comparar valores e apresentar evolução populacional nos anos disponíveis.

O chat acompanha a variável e a faixa etária selecionadas. Há atalhos para abrir o mapa e os gráficos pertinentes. As respostas mostram “Fontes e dados utilizados”. Na página Território, “Ver mapa” pode selecionar a camada no próprio mapa, mantendo a navegação por páginas independentes.

Ele não executa geoprocessamentos arbitrários, calcula correlações livres, interpreta imagens enviadas ou inventa escores Mosler. Perguntas que dependam de dados de bairros ou de análises ainda não integradas recebem a limitação correspondente. A análise de mapas e gráficos é feita pelos dados que os geram.

## Restrição aos dados do projeto

O servidor lê os JSONs locais e envia ao Gemini a pergunta, um histórico curto e o catálogo das variáveis disponíveis. A IA seleciona somente IDs existentes e uma operação permitida. O código determina o escopo municipal, faz os cálculos e gera os fatos.

Na redação, os números são representados por marcadores vinculados à fonte. Números novos, IDs inventados, URLs externas, respostas truncadas e omissão dos pares média ± DP são recusados. Se a redação não passar na validação, o chat exibe o texto calculado a partir dos dados.

Não há ferramentas de Google Search, busca web, URL context ou execução de código habilitadas. A conexão com a API do Gemini continua necessária: **sem pesquisa na internet** não significa funcionamento offline. Perguntas, histórico curto e fatos agregados pertinentes são enviados ao Gemini. Nenhum TIFF ou XLSX completo é enviado ao modelo nesta integração.

As conversas ficam somente na memória da página e podem ser limpas. A aplicação não mantém banco de conversas. Uma assinatura compara a versão dos dados na página com a versão usada pela API e exige recarregar se elas divergirem. Se o índice adicional estiver antigo, suas informações são ignoradas até ser preparado novamente.

A validação controla a origem dos números e das variáveis; a pertinência da seleção e a formulação semântica do modelo ainda precisam ser observadas com sua chave real.

## Arquivos principais

| Arquivo | Destino dentro de furnas_app |
| --- | --- |
| Páginas HTML e estilos atualizados | `site` e `site/assets` |
| `assistente.js` | `site/assets` |
| `logo-atenea-latam.webp` | `site/assets` |
| `assistente.js` da API | `api` |
| `assistente-core.js` | `server` |
| `preparar_assistente.py` | `scripts` |
| `assistente_extra.json` | `site/data` — gerado novamente no seu computador |
| `package.json`, `vercel.json`, `.env.example`, `.gitignore` | raiz do projeto |

## Verificação realizada

- 18 testes Node, incluindo média e DP amostral, município específico, categorias, hectares, climatologia, exclusões, evolução, versão, origem e API com Gemini simulado.
- Leitura da planilha real do Censo, com 42 linhas, conferida sem somar repetições municipais.
- Rasters de teste: máscara municipal, NoData, escala/offset, DP espacial, áreas geodésicas, contagens e detecção de divergências.
- Interface conferida no navegador nas quatro páginas, com a imagem e o crédito corretos, abertura/fechamento, limpeza, envio e layout em largura de celular.
- A API retornou corretamente a necessidade de configuração quando a chave está ausente.
- Build concluído. Nenhuma chave real foi usada ou consulta real enviada ao Gemini. Os TIFFs do seu Windows serão lidos ao executar a célula de preparo.

## Referências

- Modelo funcional fornecido: https://github.com/weltondionisio/dashboard-regenera_v.2/tree/main/src
- Referência do assistente: https://github.com/weltondionisio/dashboard-regenera_v.2/blob/main/api/assistente.js
- Página de referência: https://dashboard-regenera-v-2.vercel.app/
- Gemini: https://ai.google.dev/gemini-api/docs/models/gemini-3.5-flash-lite
- API e saída estruturada: https://ai.google.dev/api/generate-content
- Vercel Node: https://vercel.com/docs/functions/runtimes/node-js
- Configuração Vercel: https://vercel.com/docs/project-configuration/vercel-json
