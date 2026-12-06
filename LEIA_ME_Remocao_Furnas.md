# Atualização Furnas — retirada de variáveis

Copie o conteúdo do ZIP para a pasta existente:

`C:\Users\Welton Dionisio\Desktop\Base de Dados\Projeto Furnas\furnas_app`

Mescle as pastas `site` e `scripts` e aceite substituir os arquivos correspondentes. Preserve as demais pastas e arquivos existentes.

Esta atualização inclui as mudanças anteriores do mapa (fundo limpo, floresta e água em transparência, contornos distintos e legenda municipal fixa) e retira estas cinco variáveis do app:

| ID | Variável |
| --- | --- |
| mb_frequencia_cultivos | Frequência anual de cultivos |
| mb_segunda_safra | Cultivos de segunda safra |
| mb_irrigacao | Sistemas de irrigação |
| populacao_1970_pessoas | População de 1970 |
| populacao_1980_pessoas | População de 1980 |

Os dois anos são variáveis separadas. Eles também saem do gráfico de população e das notas da interface. A série passa a apresentar 1991, 2000, 2010 e 2022.

As exclusões ficam em `site/data/configuracao_app.json`. O app as respeita mesmo se uma importação posterior recriar essas entradas no catálogo. Os indicadores e mapas restantes continuam disponíveis segundo a verificação de cada município.

Depois de copiar os arquivos, execute a célula abaixo ou o notebook incluído para retirar as cinco entradas também do catálogo JSON local:

```python
from pathlib import Path
import runpy
APP = Path(r"C:\Users\Welton Dionisio\Desktop\Base de Dados\Projeto Furnas\furnas_app")
resultado = runpy.run_path(str(APP/"scripts/verificar_disponibilidade.py"))["auditar"](APP)
```

O verificador salva uma cópia do catálogo anterior em `dados_brutos/diagnostico/catalogo_antes_verificacao_<data>.json`, remove as cinco entradas de `site/data/catalogo.json` e atualiza o relatório. Os rasters, as planilhas de origem e os valores históricos na base original do Censo são preservados. Os dados originais podem continuar disponíveis nos arquivos de origem para outras análises.

Com base no relatório enviado, o resultado esperado da primeira execução é: **103 variáveis mantidas, 0 ocultas e 5 retiradas por solicitação**. Em execuções posteriores, a contagem de retiradas será zero se essas entradas já estiverem ausentes.

O relatório permanece em `dados_brutos/diagnostico/disponibilidade_app.csv`. Na primeira execução, as variáveis retiradas aparecem no relatório com `retirar_por_solicitacao` para registrar a alteração; elas não aparecem nos filtros ou na tabela do app.

Recarregue o navegador com Ctrl+F5. Se estiver utilizando `dist`, execute `npm run build` depois da célula. Nenhuma autenticação no Earth Engine ou novo download dos rasters é necessário.

O pacote não substitui seu catálogo atual por um catálogo de exemplo. Ele inclui somente a configuração de exclusões, os arquivos de interface e os scripts atualizados.

Verificação: exclusão de cinco entradas com backup e preservação dos originais; execução repetida; bloqueio de reexibição por nova importação; gráfico de população iniciando em 1991; filtros e notas sem 1970/1980; build concluído.
