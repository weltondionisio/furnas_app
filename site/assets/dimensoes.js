// A interface e o assistente usam os mesmos nomes e a mesma ordem.
export const FAMILIAS = {
  politica: {nome: 'Política', icone: 'database', destaque: 'pncp_2025_contratos'},
  social: {nome: 'Social', icone: 'people', destaque: 'populacao_2022_pessoas'},
  economica: {nome: 'Econômica', icone: 'chart', destaque: 'caged_2025__total__saldo'},
  ambiental: {nome: 'Ambiental', icone: 'leaf', destaque: 'bio_12'},
  seguranca: {nome: 'Segurança', icone: 'check', destaque: 'sinesp_2025__homicidio_doloso_vitimas'},
  geoespacial: {nome: 'Geoespacial e infraestrutura', icone: 'map', destaque: 'anatel_rod_fed__malha_referencia_km'},
  conectividade: {nome: 'Cibernética e conectividade', icone: 'layers', destaque: 'anatel_smp_202609__4g_moradores_pct'}
};

/** Associa as camadas anteriores e as novas à dimensão temática do projeto. */
export function familiaDaCamada(layer) {
  if (Object.hasOwn(FAMILIAS, layer.familia)) return layer.familia;
  if (/^(area_territorial|entorno_|transporte_|domicilios_(abastecidos|conectados|tem_banheiro|tem_coleta))/.test(layer.id)) return 'geoespacial';
  if (layer.tipo?.startsWith('raster') || ['ambiental', 'climatica', 'bioclimatica'].includes(layer.familia)) return 'ambiental';
  if (layer.id.startsWith('finbra_')) return 'economica';
  return 'social';
}

/** Reúne catálogo, finanças e recorte nacional pelo identificador original da camada. */
export function integrarCatalogo(catalogo, fiscal = {}, nacional = {}) {
  const temas = {...catalogo.temas, ...fiscal.temas, ...nacional.temas};
  temas.demografia_diversidade = {nome: 'Composição da população', familia: 'social'};
  temas.demografia_domicilios = {nome: 'Composição domiciliar', familia: 'social'};
  const unicas = new Map();
  for (const camada of [...catalogo.camadas, ...(fiscal.camadas || []), ...(nacional.camadas || [])]) {
    if (!unicas.has(camada.id)) unicas.set(camada.id, camada);
  }

  // Alguns temas antigos reuniam indicadores que agora pertencem a dimensões distintas.
  const camadas = [...unicas.values()].map(layer => {
    const familia = familiaDaCamada(layer);
    const temaOriginal = /^populacao_(cor_raca|religiao)_/.test(layer.id) ? 'demografia_diversidade'
      : layer.id.startsWith('composicao_domiciliar_') ? 'demografia_domicilios' : layer.tema;
    const info = temas[temaOriginal] || {nome: temaOriginal};
    const tema = (temas[temaOriginal]?.familia && temas[temaOriginal].familia !== familia)
      ? `${familia}__${temaOriginal}` : temaOriginal;
    temas[tema] = {...info, familia};
    const clima = layer.fonte === 'WorldClim'
      ? {periodo: !layer.periodo || /confirmar/i.test(layer.periodo) ? '1970–2000' : layer.periodo,
        observacao: layer.observacao?.startsWith('Climatologia. O nome do arquivo não informa') ? '' : layer.observacao}
      : {};
    const unidade = layer.id.startsWith('anatel_backhaul_2026__prestadoras') ? 'prestadoras' : layer.unidade;
    return {...layer, ...clima, familia, tema, unidade};
  });
  return {...catalogo, temas, camadas, ...(fiscal.metadados ? {dados_fiscais: fiscal.metadados} : {})};
}
