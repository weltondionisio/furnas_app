// A disponibilidade depende de valores válidos; zero é um valor válido.
/** Verifica se o valor é um número finito. */
const number = value => typeof value === 'number' && Number.isFinite(value);
/** Confere se os limites da imagem correspondem a coordenadas válidas. */
export function boundsValid(bounds) {
  return Array.isArray(bounds) && bounds.length === 2 && bounds.every(p => Array.isArray(p) && p.length === 2 && p.every(number)) && bounds[0][0] < bounds[1][0] && bounds[0][1] < bounds[1][1] && bounds.flatMap(p => [Math.abs(p[0]) <= 90, Math.abs(p[1]) <= 180]).every(Boolean);
}
/** Determina se a camada tem dados suficientes para ser exibida. */
export function statusCamada(layer, code, censo) {
  // O estado publicado para o município prevalece sobre valores de preenchimento.
  const estadoPublicado = layer.disponibilidade_app?.[code]?.status;
  if (estadoPublicado && estadoPublicado !== 'disponivel') return estadoPublicado;
  if (layer.tipo === 'municipal') return number(layer.valores?.[code]) ? 'disponivel' : 'sem_informacao';
  if (layer.tipo === 'faixa_etaria') return censo.piramides?.[code]?.some(row => number(row[layer.sexo])) ? 'disponivel' : 'sem_informacao';
  const info = layer.territorios?.[code];
  if (info?.status !== 'disponivel') return info?.status || layer.status || 'aguardando_integracao';
  if (!info.imagem || !boundsValid(info.bounds) || !number(info.estatisticas?.n_pixels) || info.estatisticas.n_pixels <= 0) return 'visualizacao_incompleta';
  if (layer.tipo === 'raster_continuo') return number(info.estatisticas.media) && number(layer.escala?.min) && number(layer.escala?.max) && layer.escala.min <= layer.escala.max ? 'disponivel' : 'estatisticas_incompletas';
  if (layer.tipo !== 'raster_categorico') return 'tipo_nao_suportado';
  const classes = info.estatisticas.classes || [];
  return classes.length && classes.every(c => number(c.n_pixels) && c.n_pixels > 0 && typeof layer.legenda?.[String(c.codigo)]?.rotulo === 'string' && layer.legenda[String(c.codigo)].rotulo.trim() && /^#[\da-f]{6}$/i.test(layer.legenda[String(c.codigo)].cor || '')) && classes.reduce((n,c) => n+c.n_pixels, 0) === info.estatisticas.n_pixels ? 'disponivel' : 'legenda_incompleta';
}
/** Aplica os critérios de disponibilidade e configuração do catálogo. */
export function camadaVisivel(layer, codes, censo, excluidas = []) {
  return !excluidas.includes(layer.id) && layer.exibir_app !== false && codes.some(code => statusCamada(layer, code, censo) === 'disponivel');
}
