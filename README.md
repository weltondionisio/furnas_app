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

O índice é calculado para um cenário, definido por ativo ou processo, evento e fase. As seis notas vão de 1 a 5. O cálculo segue `ER = [(F × S) + (P × E)] × (A × V)`. Em cenários de comunicação por telefonia móvel, a ausência de cobertura estimada de 4G entre moradores pode sugerir uma nota V pelas faixas de 20 pontos percentuais, com direção de risco invertida em relação à cobertura. Essa regra é uma referência territorial do painel e depende de validação para uso no projeto. As demais notas dependem de avaliação do cenário e dos controles operacionais. O painel deixa o cenário a avaliar até as seis notas serem preenchidas.

A [memória de cálculo](https://www.nppg.org.br/patorreb/files/artigos/80659.pdf) e as [faixas de classificação](https://www.bdm.unb.br/bitstream/10483/1585/1/2008_GabrieladeCastroGilbertoPenha.pdf#page=55) são referências para a implementação.
