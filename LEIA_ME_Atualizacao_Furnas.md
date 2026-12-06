# Atualização do mapa e da disponibilidade — Furnas

Extraia o conteúdo deste pacote dentro da pasta existente:

`C:\Users\Welton Dionisio\Desktop\Base de Dados\Projeto Furnas\furnas_app`

Mescle as pastas `site` e `scripts` e aceite substituir os arquivos correspondentes. Não apague as pastas existentes. O pacote contém somente os arquivos alterados e os novos componentes necessários; não inclui arquivos de dados para substituir os seus.

## Alterações

- Municípios sem nomes permanentes sobre o mapa. Os detalhes continuam acessíveis ao clicar no território.
- Parauapebas: contorno verde-petróleo contínuo (#007d7d). Marabá: contorno cobre tracejado (#bd7959).
- A legenda dos dois contornos permanece no canto inferior direito em qualquer variável e filtro municipal.
- Fundo fixo cinza-esverdeado (#eef2ef), com somente floresta e água em transparência. Sem estradas, nomes de cidades ou pontos de interesse. As camadas selecionadas continuam sobrepostas ao fundo.
- A legenda da variável aparece no painel de filtros; na comparação e nos indicadores, abaixo dos filtros.
- Variáveis sem dados utilizáveis nos dois municípios são ocultadas. Variáveis com disponibilidade parcial são mantidas e sinalizadas fora do mapa.
- Os indicadores municipais são agregados por município; não representam diferenças dentro dele. As estatísticas das classes usam apenas pixels válidos.

## Verificar os seus dados

Depois de executar a preparação das camadas, abra o notebook de uma célula incluído neste pacote, ou execute a célula abaixo no seu notebook atual:

```python
from pathlib import Path
import runpy, importlib.util, subprocess, sys
import pandas as pd
APP = Path(r"C:\Users\Welton Dionisio\Desktop\Base de Dados\Projeto Furnas\furnas_app")
if not importlib.util.find_spec("PIL"): subprocess.check_call([sys.executable, "-m", "pip", "install", "Pillow"])
linhas = runpy.run_path(str(APP/"scripts/verificar_disponibilidade.py"))["auditar"](APP, aplicar=True)
df = pd.DataFrame(linhas)
resumo = df.pivot(index=["id", "variavel", "acao_app"], columns="nome_municipio", values="status").reset_index()
resumo.columns.name = None
with pd.option_context("display.max_rows", None, "display.max_colwidth", 90): display(resumo)
print("Relatório detalhado:", APP/"dados_brutos/diagnostico/disponibilidade_app.csv")
```

A verificação confere valores numéricos (incluindo zero), disponibilidade por município, limites das imagens, estatísticas, nomes e cores de classes, abertura dos PNGs e presença de pixels visíveis. Ela verifica o que o app consegue usar; não reavalia cientificamente os rasters, a máscara de corte ou a exatidão da classificação.

As ações no relatório são:

- `manter`: dados utilizáveis em todos os municípios;
- `manter_parcial`: pelo menos um município tem dados utilizáveis;
- `ocultar`: nenhum município tem dados utilizáveis.

A atualização afeta a exibição das camadas no catálogo do app. Ela preserva todos os dados brutos, as imagens e as entradas do catálogo, acrescentando campos de disponibilidade e exibição. O catálogo anterior é copiado para `dados_brutos/diagnostico/catalogo_antes_verificacao_<data>.json`.

O relatório completo fica em `dados_brutos/diagnostico/disponibilidade_app.csv`, com os códigos e nomes dos municípios nas duas primeiras colunas e o motivo de cada status. Execute novamente após preparar ou corrigir as imagens para reativar camadas recuperadas.

Uma camada marcada como aguardando integração não comprova ausência dos dados de origem: ela ainda precisa ser preparada para uso no app. Um raster sem pixels válidos não comprova ausência do fenômeno.

Ao terminar, atualize o navegador com Ctrl+F5. Se você serve/publica a pasta `dist`, execute `npm run build` novamente **depois da verificação**. O servidor de desenvolvimento e `py -m http.server --directory site` já usam `site` diretamente.

## Arquivos do pacote

| Arquivo/pasta | Destino dentro de furnas_app |
| --- | --- |
| `site/index.html`, `site/comparacao.html`, `site/indicadores.html` | `site` |
| `site/assets/app.js`, `style.css`, `disponibilidade.js` | `site/assets` |
| `site/assets/vendor/*` | `site/assets/vendor` |
| `scripts/preparar_mapas.py`, `verificar_disponibilidade.py` | `scripts` |
| `THIRD_PARTY_NOTICES.md` | raiz do projeto |

A página Dados e fontes existente é preservada; o JavaScript atualizado também oculta as variáveis indisponíveis na tabela dessa página.

## Fundo de referência e licenças

Água e floresta provêm de OpenStreetMap/OpenMapTiles, servidas por OpenFreeMap. Essa base é uma referência cartográfica, não uma variável MapBiomas de 2025. O acesso a essas feições de fundo exige internet. Se ele falhar, o app mantém a cor do fundo, os limites e as camadas locais de dados. As atribuições necessárias permanecem discretas no rodapé do mapa.

Referências: https://openfreemap.org/quick_start/ ; https://github.com/hyperknot/openfreemap ; https://leaflet.github.io/Leaflet.VectorGrid/vectorgrid-api-docs.html

A integração foi conferida nas quatro páginas, incluindo troca de variável, legenda fixa e ocultação da camada de segunda safra. A verificação de arquivos foi exercitada com casos de dados parciais, zero válido, PNG ausente/corrompido/transparente e legenda incompleta. A lista real da sua máquina será produzida pela célula acima.
