# Respostas em texto corrido — Assistente Furnas

Esta atualização substitui o formato de inventário por parágrafos explicativos, organizados em três blocos: primeiro os aspectos demográficos, depois os socioeconômicos e, por último, os bioclimáticos. As transições aparecem no próprio texto, sem uma sequência de títulos, subtítulos, marcadores ou rótulos de variáveis.

## Como atualizar

Extraia os arquivos deste ZIP em:

`C:\Users\Welton Dionisio\Desktop\Base de Dados\Projeto Furnas\furnas_app`

Mantenha as subpastas e aceite substituir os arquivos correspondentes. Os arquivos de funcionamento são:

| Pasta | Arquivos |
| --- | --- |
| `api` | `assistente.js` |
| `server` | `assistente-core.js`, `assistente-perimetros.js`, `redacao-furnas.js` |
| `site/assets` | `perimetros.js` |

Depois, envie os arquivos atualizados ao GitHub e faça um novo deploy na Vercel. Se estiver testando no computador, encerre o servidor com `Ctrl+C` no CMD e execute `npm run dev` novamente na pasta do app.

Recarregue a página com `Ctrl+F5` e use **Limpar conversa** antes do teste. Experimente “Faça um panorama completo de Marabá”, “Compare os dois municípios” ou “Faça um panorama da ADA da pesquisa mineral”.

**Não é necessário executar novamente os notebooks de dados para esta atualização.** Ela usa o catálogo e as estatísticas já preparados, inclusive o arquivo de estatísticas das ADAs quando disponível.

## Nova organização

O primeiro bloco começa com território, população e densidade, seguido da composição demográfica e das informações etárias e históricas disponíveis. O segundo apresenta educação, saneamento, infraestrutura, inclusão e demais indicadores socioeconômicos. As receitas e deduções FINBRA/SICONFI ficam ao final desse segundo bloco. As condições bioclimáticas vêm depois, com explicações das variáveis de temperatura, chuva e dos demais temas ambientais integrados.

As definições são fornecidas localmente ao assistente. As medidas BIO foram conferidas com a documentação oficial do WorldClim, disponível em https://www.worldclim.org/data/bioclim.html. Esse endereço é uma referência de desenvolvimento; o assistente continua respondendo somente com os fatos do app, sem pesquisa na internet.

As médias e os desvios padrão, as unidades, os períodos e os nomes das classes continuam vinculados às estatísticas validadas. Os percentuais de camadas temáticas não são apresentados como percentual de toda a ADA. Os agregados Censo e FINBRA não são atribuídos aos perímetros.

Para relatórios extensos, a redação é dividida por dimensão sob o prazo da mesma consulta. Se uma parte não puder ser redigida ou perder valores na validação, somente essa parte usa a redação local em prosa, preservando os demais blocos. O texto de reserva também explica as variáveis e agrupa informações relacionadas.

Pedidos como “Dê várias variáveis, não apenas o território” mantêm a ADA mencionada anteriormente. Uma pergunta explícita sobre Marabá ou Parauapebas continua mudando a consulta para o município indicado.

O arquivo de exemplo incluído mostra um recorte curto do novo estilo com valores já integrados ao app; uma pergunta geral continua abrangendo todas as variáveis disponíveis para o recorte consultado.

## Verificação

Foram verificados: ordem dos blocos independentemente da ordem do catálogo e da redação, finanças ao final dos dados socioeconômicos, preservação dos pares média ± DP, recuperação de falhas de redação e manutenção do perímetro em pedidos de mais informações. Os testes do Gemini usam respostas simuladas, sem consumir a chave do projeto.

Para reproduzir os testes: `node --test tests/*.test.js` e `npm run build`.
