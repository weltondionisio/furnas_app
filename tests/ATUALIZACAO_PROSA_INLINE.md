# Respostas sem subtópicos — atualização completa

As respostas passam a usar parágrafos contínuos. As dimensões entram nas próprias frases, por exemplo: “Quanto aos dados **bioclimáticos** da região, a temperatura média anual…”. Somente os nomes das dimensões recebem negrito; não há cabeçalho de panorama, títulos de dimensão, subtítulos temáticos ou listas de “variável: valor”.

## Instalação

1. Extraia todo o ZIP em uma pasta temporária.
2. Execute `APLICAR_ATUALIZACAO.cmd`. Ele copia os arquivos de funcionamento para `C:\Users\Welton Dionisio\Desktop\Base de Dados\Projeto Furnas\furnas_app` e guarda uma cópia dos arquivos anteriores em uma pasta de backup ao lado do app.
3. Envie **todos os arquivos de funcionamento atualizados**, com suas subpastas, ao repositório GitHub usado pela Vercel. Faça um novo deploy. O instalador faz a cópia local; a publicação continua sendo feita pelo repositório.
4. Recarregue a página com `Ctrl+F5`, clique em **Limpar conversa** e teste “me fale dos dados da ada mineral”.

Também é possível extrair o ZIP diretamente na pasta `furnas_app`, mantendo as subpastas e aceitando substituir os arquivos correspondentes. Não crie outra pasta `furnas_app` dentro da existente.

No teste local, encerre o servidor com `Ctrl+C` no CMD e execute `npm run dev` novamente. Não é necessário executar os notebooks ou preparar os dados novamente para esta atualização de apresentação.

## Arquivos que precisam ser publicados

| Pasta | Arquivos |
| --- | --- |
| `api` | `assistente.js` |
| `server` | `assistente-core.js`, `assistente-perimetros.js`, `redacao-furnas.js` |
| `site/assets` | `app.js`, `assistente.js`, `perimetros.js`, `redacao-furnas.js`, `texto-assistente.js` |
| `site` | `index.html`, `comparacao.html`, `indicadores.html`, `dados.html` |

O novo arquivo `site/assets/redacao-furnas.js` contém a redação compartilhada entre servidor e interface; `server/redacao-furnas.js` carrega essas mesmas regras. Copie ambos. Os testes incluídos servem para conferência técnica e não são necessários para hospedar a aplicação.

O exemplo enviado ainda utilizava o formatador antigo, com “Panorama”, “Dimensão” e subtítulos temáticos. Esse formato também foi encontrado na versão consultada do repositório. Por isso, este pacote inclui o servidor e a interface completos da correção e atualiza as referências dos scripts de todas as páginas para evitar o carregamento do componente anterior pelo cache.

## Comportamento

A ordem permanece: dados demográficos e território; dados socioeconômicos, com FINBRA/SICONFI ao final; dados bioclimáticos. Valores, períodos, unidades e desvios padrão continuam vinculados aos fatos do app. Os agregados municipais não são atribuídos à ADA.

“ADA mineral” identifica a ADA da pesquisa mineral. A expressão “dos dados” não é mais confundida com um pedido sobre dois perímetros. As duas ADAs aparecem juntas quando a consulta pede uma comparação ou menciona ambas.

O componente do chat cria apenas parágrafos e negrito nos nomes das dimensões. Se receber uma resposta antiga, utiliza os fatos estruturados fornecidos pela API para apresentá-los em prosa. As estatísticas não são inferidas a partir da aparência do texto nem combinadas entre ADAs. Os dados de conferência continuam disponíveis na área recolhida de fontes.

## Conferência técnica

Os testes verificam a pergunta exata do exemplo, a ausência de títulos no componente visual, a seleção da ADA da pesquisa mineral, a comparação explícita entre ADAs, a preservação de valores e a compatibilidade com respostas anteriores. A versão de redação pode ser conferida tecnicamente no cabeçalho `X-Furnas-Redacao` da API; essa informação não adiciona um aviso à interface.

Para executar: `node --test tests/*.test.js`, `npm run check` e `npm run build`.
