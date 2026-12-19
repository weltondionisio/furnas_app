// Escopo territorial compartilhado pela interface e pelo servidor.
export const PERIMETROS=Object.freeze({
 ada_pesquisa_mineral:'ADA da pesquisa mineral',
 ada_lp_eia_rima:'ADA da LP proposta (EIA/RIMA)'
});
export const normalizar=text=>String(text??'').normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase();
export const isOverviewFollowup=text=>{
 const q=normalizar(text);
 return !/\b(liste|listar|quais|catalogo)\b/.test(q)&&/\b(?:mais|outras?|varias?|diferentes|todas?|demais)\s+(?:as\s+)?variaveis\b|\b(?:nao apenas|nao somente)\s+(?:o\s+)?territorio\b|\bmais informacoes\b/.test(q);
};
/** Identifica os perímetros citados na pergunta. */
function nomes(text){
 const q=normalizar(text),ids=[];
 if(/ada_pesquisa_mineral|\bpesquisa\s+mineral\b|\bada\s+mineral\b|\b(?:ada|perimetro|poligono)\s+(?:(?:da|de|do|para a)\s+)?pesquisa\b|\blopm\b|\b(?:investigacion|exploracion)\s+mineral\b/.test(q))ids.push('ada_pesquisa_mineral');
 if(/ada_lp_eia_rima|\blp\b|\beia\s*[/ -]?\s*rima\b|\blicen[çc]a\s+previa\b|\blicencia\s+previa\b/.test(q))ids.push('ada_lp_eia_rima');
 return ids;
}
/** Resolve o perímetro explicitamente solicitado ou retomado do histórico. */
export function perimeterScopeFor(question,history=[],context={}){
 const q=normalizar(question),explicit=nomes(q);
 // Uma pergunta municipal explícita continua municipal, mesmo com uma ADA selecionada.
 const hasArea=/\badas?\b|\bperimetros?\b|\bpoligonos?\b/.test(q);
 if(explicit.length)return explicit.length>1?'ambas_adas':explicit[0];
 if(!/\badas?\b/.test(q)&&/\bmaraba\b|\bparauapebas\b|\b1504208\b|\b1505536\b/.test(q))return null;
 if(isOverviewFollowup(q)&&!hasArea&&!/\bmunicipios\b|\bcidades\b/.test(q)){
  for(const item of [...history].reverse())if(item.role==='user'){
   const prior=nomes(item.content);
   if(prior.length)return prior.length>1?'ambas_adas':prior[0];
   if(/\bmaraba\b|\bparauapebas\b|\bmunicipios\b|\bcidades\b/.test(normalizar(item.content)))return null;
  }
  if(Object.hasOwn(PERIMETROS,context.perimetro||''))return context.perimetro;
 }
 if(hasArea&&(/\b(ambos|ambas|dois|duas|as duas|os dois|cada|comparar|compare|comparacion)\b/.test(q)||/\bdos\s+(?:adas|perimetros|poligonos)\b/.test(q)))return 'ambas_adas';
 const reference=/\b(nesta|nessa|neste|nesse|desta|dessa|deste|desse|esta|essa|este|esse|dentro da|en esta|en este|dicha|dicho)\s+(?:mesma?\s+)?(?:area|ada|perimetro|poligono)\b/.test(q)||/\barea selecionada\b|\barea seleccionada\b/.test(q);
 if(hasArea||reference){
  if(Object.hasOwn(PERIMETROS,context.perimetro||''))return context.perimetro;
  for(const item of [...history].reverse())if(item.role==='user'){
   const prior=nomes(item.content);
   if(prior.length)return prior.length>1?'ambas_adas':prior[0];
   if(/\badas\b|\bperimetros\b/.test(normalizar(item.content))&&/\b(ambas|duas|ambos|dois)\b/.test(normalizar(item.content)))return 'ambas_adas';
   if(/\bmaraba\b|\bparauapebas\b/.test(normalizar(item.content)))break;
  }
  return 'especificar_ada';
 }
 return null;
}
/** Monta o plano de consulta local para o perímetro. */
export function perimeterPlan(question,history=[],context={}){
 const scope=perimeterScopeFor(question,history,context);if(!scope)return null;
 const q=normalizar(question).replace(/[^\p{L}\p{N}\s]/gu,' ').replace(/\s+/g,' ').trim();
 /** Prepara a ação e os parâmetros da consulta ao perímetro. */
 const plan=acao=>({status:'ok',variaveis:[],acao,faixa_etaria:'',categorias:[]});
 if(scope==='especificar_ada')return plan('perimetro');
 if(isOverviewFollowup(question))return plan('panorama');
 const rest=q.replace(/ada_pesquisa_mineral|ada_lp_eia_rima|\b(pesquisa|mineral|investigacion|exploracion|lopm|lp|eia|rima|licenca|licencia|previa|proposta|proposto|protocolada|adas?|perimetros?|poligonos?)\b/g,' ')
  .replace(/\b(fale|falar|conte|diga|apresente|resuma|resumo|panorama|caracterize|caracterizacao|perfil|visao|geral|gerais|completo|completa|detalhado|detalhada|abrangente|integrado|integrada|conhecer|compare|comparativo|comparativa|faca|como|sao|me|nos|quero|gostaria|saber|entender|melhor|um|uma|os|as|o|a|de|do|da|dos|das|sobre|acerca|e|com|por|favor|para|mim|ambos|ambas|dois|duas|esse|essa|esses|essas|este|esta|estes|estas|nesse|nessa|neste|nesta|selecionado|selecionada|selecionados|selecionadas|projeto|furnas|dentro|dados|informacoes|en|esta|este|las|los|el|la|del|resumen|general|compara|describa|describe|habla|hable|un|una|y|ambas|ambos)\b/g,' ').trim();
 if(!rest)return plan('panorama');
 if(/^(qual|cual|quanto|cuanto|informe|informa|mostre|muestra|diga|me|e|a|o|es|e|sao|ainda|area|tamanho|extensao|superficie|hectares|ha|dimensao|territorio|fase|situacao|da|do|de|em|en|o|as|os|las|los|el|la|tem|tiene|total|projeto|furnas|\s)+$/.test(rest))return plan('perimetro');
 return null;
}
/** Reconhece perguntas sobre interseção com limites municipais. */
export function asksMunicipalIntersection(question){
 const q=normalizar(question);
 return /\bmaraba\b|\bparauapebas\b|\b1504208\b|\b1505536\b/.test(q)&&/\b(parte|porcao|trecho|intersecao|interseccao|interseccion|intersecta|apenas|somente|so|dentro|contida|contido|pertence|pertencente|em|en|no municipio|na cidade)\b/.test(q);
}
