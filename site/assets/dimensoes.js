// A mesma classificação e integração são usadas pela interface e pelo assistente.
export const FAMILIAS={
 bioclimatica:{nome:'Bioclimáticos',dimensao:'Dimensão bioclimática'},
 socioeconomica:{nome:'Socioeconômicos',dimensao:'Dimensão socioeconômica'},
 demografica:{nome:'Demográficos',dimensao:'Dimensão demográfica'}
};
export function familiaDaCamada(layer){
 if(layer.tipo?.startsWith('raster')||['ambiental','climatica','bioclimatica'].includes(layer.familia))return 'bioclimatica';
 if(layer.id.startsWith('finbra_'))return 'socioeconomica';
 if(/^(populacao_|situacao_domicilio_|composicao_domiciliar_)/.test(layer.id)||layer.tema==='demografia'||layer.familia==='demografica')return 'demografica';
 return 'socioeconomica';
}
export function integrarCatalogo(catalogo,fiscal={}){
 const themes={...catalogo.temas,...(fiscal.temas||{})};
 themes.demografia_diversidade={nome:'Composição da população',familia:'demografica'};
 themes.demografia_domicilios={nome:'Composição domiciliar',familia:'demografica'};
 const existing=new Set(catalogo.camadas.map(l=>l.id));
 const layers=[...catalogo.camadas,...(fiscal.camadas||[]).filter(l=>!existing.has(l.id))].map(layer=>{
  const familia=familiaDaCamada(layer);
  const tema=/^populacao_(cor_raca|religiao)_/.test(layer.id)?'demografia_diversidade':layer.id.startsWith('composicao_domiciliar_')?'demografia_domicilios':layer.tema;
  const info=themes[tema]||{nome:tema};themes[tema]={...info,familia};
  // Atualiza os metadados confirmados sem alterar o catálogo assinado dos rasters.
  const clima=layer.fonte==='WorldClim'?{periodo:!layer.periodo||/confirmar/i.test(layer.periodo)?'1970–2000':layer.periodo,observacao:layer.observacao?.startsWith('Climatologia. O nome do arquivo não informa')?'':layer.observacao}:{};
  return {...layer,...clima,familia,tema};
 });
 return {...catalogo,temas:themes,camadas:layers,...(fiscal.metadados?{dados_fiscais:fiscal.metadados}:{})};
}
