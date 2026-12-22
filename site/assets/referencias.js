// As referências identificam as bases efetivamente usadas no observatório.
export const REFERENCIAS = [
  {grupo:'População e território', nome:'IBGE · Malha de setores censitários de 2022', uso:'Limites urbanos, rurais e massas de água no Pará. A ligação com os indicadores usa os 15 dígitos do código do setor.', link:'https://www.ibge.gov.br/geociencias/downloads-geociencias.html?caminho=organizacao_do_territorio%2Fmalhas_territoriais%2Fmalhas_de_setores_censitarios__divisoes_intramunicipais%2Fcenso_2022%2Fsetores%2Fshp%2FUF'},
  {grupo:'População e território', nome:'IBGE · Agregados por setor censitário', uso:'Censo 2022. Tabelas de resultados básicos, demografia, cor ou raça, alfabetização e características dos domicílios (partes 1 e 2). A densidade divide os moradores pela área em km². A taxa de alfabetização considera as pessoas com 15 anos ou mais.', link:'https://ftp.ibge.gov.br/Censos/Censo_Demografico_2022/Agregados_por_Setores_Censitarios/'},
  {grupo:'População e território', nome:'IBGE · Dicionário dos agregados de 2022', uso:'Definições e códigos das variáveis. O X identifica valores protegidos por sigilo estatístico.', link:'https://ftp.ibge.gov.br/Censos/Censo_Demografico_2022/Agregados_por_Setores_Censitarios/dicionario_de_dados_agregados_por_setores_censitarios_20261113.xlsx'},
  {grupo:'População e território', nome:'IBGE · Censo Demográfico 2022', uso:'População, educação, habitação e pirâmides etárias.', link:'https://censo2022.ibge.gov.br/'},
  {grupo:'População e território', nome:'IBGE · MUNIC', uso:'Gestão municipal, saneamento e segurança alimentar nos indicadores integrados.', link:'https://www.ibge.gov.br/estatisticas/sociais/saude/10586-pesquisa-de-informacoes-basicas-municipais.html'},
  {grupo:'População e território', nome:'IBGE · Malhas territoriais', uso:'Limites municipais e recortes espaciais.', link:'https://servicodados.ibge.gov.br/api/docs/malhas?versao=3'},
  {grupo:'Ambiente e áreas protegidas', nome:'MapBiomas', uso:'Uso da terra, água, fogo, mineração e vegetação.', link:'https://brasil.mapbiomas.org/'},
  {grupo:'Ambiente e áreas protegidas', nome:'WorldClim', uso:'Variáveis bioclimáticas dos mapas, climatologia de 1970–2000.', link:'https://www.worldclim.org/data/bioclim.html'},
  {grupo:'Ambiente e áreas protegidas', nome:'Funai · Geodados', uso:'Polígonos e informações cadastrais das terras indígenas.', link:'https://www.gov.br/funai/pt-br/atuacao/terras-indigenas/geoprocessamento-e-mapas/geprocessamento'},
  {grupo:'Ambiente e áreas protegidas', nome:'ICMBio · Unidades de conservação e SIMRPPN', uso:'Unidades de conservação federais e reservas particulares.', link:'https://www.gov.br/icmbio/pt-br'},
  {grupo:'Economia e gestão pública', nome:'Tesouro Nacional · FINBRA/SICONFI', uso:'Receitas brutas realizadas e deduções informadas na DCA.', link:'https://siconfi.tesouro.gov.br/siconfi/pages/public/consulta_finbra/finbra_list.jsf'},
  {grupo:'Economia e gestão pública', nome:'Novo Caged · Ministério do Trabalho e Emprego', uso:'Admissões, desligamentos, saldo de empregos e salários de admissão.', link:'https://pdet.mte.gov.br/novo-caged'},
  {grupo:'Economia e gestão pública', nome:'PNCP · Portal Nacional de Contratações Públicas', uso:'Compras, contratos públicos e seus valores publicados.', link:'https://pncp.gov.br/'},
  {grupo:'Economia e gestão pública', nome:'ANM · CFEM', uso:'Arrecadação e distribuição da compensação financeira pela mineração.', link:'https://dadosabertos.anm.gov.br/CFEM/'},
  {grupo:'Economia e gestão pública', nome:'ANM · SIGMINE', uso:'Processos minerários do Pará e suas interseções espaciais.', link:'https://dadosabertos.anm.gov.br/SIGMINE/PROCESSOS_MINERARIOS/PA.zip'},
  {grupo:'Segurança e infraestrutura', nome:'PRF · Dados abertos e MAPEAR', uso:'Sinistros e pontos de risco nas rodovias federais.', link:'https://www.gov.br/prf/pt-br/acesso-a-informacao/dados-abertos'},
  {grupo:'Segurança e infraestrutura', nome:'MJSP · Sinesp', uso:'Indicadores de segurança pública.', link:'https://dados.mj.gov.br/dataset/sistema-nacional-de-estatisticas-de-seguranca-publica'},
  {grupo:'Segurança e infraestrutura', nome:'Anatel · Mosaico', uso:'Shapefiles de sinal teórico por prestadora, tecnologia e limiar.', link:'https://sistemas.anatel.gov.br/se/public/cmap.php'},
  {grupo:'Segurança e infraestrutura', nome:'Anatel · Cobertura móvel', uso:'Área, moradores e domicílios com cobertura móvel estimada.', link:'https://informacoes.anatel.gov.br/paineis/infraestrutura/cobertura-movel'},
  {grupo:'Segurança e infraestrutura', nome:'Anatel · Cobertura rodoviária', uso:'Malhas de referência e extensões com sinal nas redes federal e estadual.', link:'https://informacoes.anatel.gov.br/paineis/infraestrutura/cobertura-movel-nas-rodovias'},
  {grupo:'Segurança e infraestrutura', nome:'Anatel · Rede de transporte', uso:'Backhaul, prestadoras e enlaces de fibra.', link:'https://informacoes.anatel.gov.br/paineis/infraestrutura/rede-de-transporte'},
  {grupo:'Área do projeto e mapas', nome:'Projeto Furnas · Áreas de influência', uso:'Geometrias das ADAs da pesquisa mineral e da Licença Prévia proposta.', link:'./data/areas_furnas.geojson'},
  {grupo:'Área do projeto e mapas', nome:'OpenFreeMap, OpenStreetMap e Esri', uso:'Fundos de referência, ruas e imagens de satélite. Os créditos aparecem no próprio mapa.', link:'https://openfreemap.org/'}
];

/** Mostra as fontes agrupadas na seção de referências. */
export function exibirReferencias(destino){
  if(!destino)return;
  const grupos=new Set(REFERENCIAS.map(item=>item.grupo));
  for(const grupo of grupos){
    const secao=document.createElement('section');
    const titulo=document.createElement('h3');titulo.textContent=grupo;
    const lista=document.createElement('ul');
    for(const item of REFERENCIAS.filter(referencia=>referencia.grupo===grupo)){
      const li=document.createElement('li'),link=document.createElement('a'),descricao=document.createElement('p');
      link.href=item.link;link.textContent=item.nome;
      if(item.link.startsWith('https:')){link.target='_blank';link.rel='noopener';}
      descricao.textContent=item.uso;li.append(link,descricao);lista.append(li);
    }
    secao.append(titulo,lista);destino.append(secao);
  }
}
