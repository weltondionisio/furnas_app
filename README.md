# Observatório territorial Furnas

Painel de Parauapebas (1505536) e Marabá (1504208) organizado em Política, Social, Econômica, Ambiental, Segurança, Geoespacial e infraestrutura, e Cibernética e conectividade.

## Execução local

Execute `npm run dev` na raiz do repositório e abra o endereço mostrado no terminal. O build estático usa `npm run build`. A API do assistente lê `GEMINI_API_KEY` no servidor ou no arquivo local indicado em `.env.example`.

## Dados municipais

O catálogo incorpora `site/data/recorte_nacional.json` junto às bases do Censo, FINBRA, aos rasters e às estatísticas das áreas do projeto. O recorte publica indicadores municipais agregados selecionados, com campo original, período, unidade e fonte. O catálogo e os valores exportados no site mantêm a unidade usada na planilha. Para gerar novamente a partir da base consolidada, execute:

```sh
python scripts/importar_base_nacional.py caminho/da/base.xlsx
```

## Mosler

O painel aplica a fórmula `ER = [(F × S) + (P × E)] × (A × V)` a dois cenários de interrupção de acesso e trabalho de campo durante a implantação. Enchentes e queimadas são avaliadas separadamente por município. O destaque é o maior ER completo do recorte. A equipe precisa validar os indicadores indiretos e os cortes desta triagem antes de usá-los para uma decisão de viabilidade. Os controles observados são municipais.

Ao substituir a base nacional, execute também `python scripts/calibrar_mosler.py caminho/da/base.xlsx` com o mesmo arquivo do recorte nacional. O script atualiza os quintis e os campos da MUNIC em `site/data/configuracao_app.json`. O cálculo em `site/assets/mosler.js` é compartilhado pelo painel e pela API. A seção de metodologia exibe os limites e pesos. Um critério incompleto suspende o cálculo daquele cenário.

| Critério | Referência para a nota |
| --- | --- |
| Função | Participação das seções B, F e H nas admissões do Novo Caged 2025, em quintis nacionais com pelo menos 100 admissões totais e os três setores preenchidos. |
| Substituição | Quilômetros das malhas federal e estadual por mil km² da malha municipal Anatel Mosaico, em quintis nacionais inversos com os dois registros presentes. |
| Profundidade | Consequência mais grave na MUNIC 2025, campos MGRD08, 09 e 1011, 1013–1016 para cheias e MGRD16A, 16B, 16D1–3, 16D5–8 para queimadas naturais. |
| Extensão | Moradores rurais do Censo 2022. As faixas propostas começam em 0, 1.000, 5.000, 10.000 e 25.000. |
| Agressão | Variedade de eventos hídricos na MUNIC (MGRD06, 08, 11) ou parcela dos meses com ao menos 1% dos pixels queimados no ano (MapBiomas 2025). |
| Vulnerabilidade | Média entre o percentual de extensão rodoviária sem 4G estimado pela Anatel e o percentual de medidas ausentes na MUNIC (MGRD177 e 181, 184, 186 para cheias ou 177 e 16E1, 16E2, 16E6 para queimadas). |

Os critérios A e V sobem uma nota a cada 20 pontos percentuais. Os dois cenários usam medidas de ocorrência diferentes e servem à priorização inicial. Os índices não são probabilidades. A avaliação de uma rota ou ativo específico requer dados locais de exposição, alternativas de acesso, efeitos da interrupção e controles operacionais.

A [memória de cálculo](https://www.nppg.org.br/patorreb/files/artigos/80659.pdf) e as [faixas de classificação](https://www.bdm.unb.br/bitstream/10483/1585/1/2008_GabrieladeCastroGilbertoPenha.pdf#page=55) são referências para a implementação.
