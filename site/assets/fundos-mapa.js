export const FUNDOS_MAPA=Object.freeze([
 {id:'calor',nome:'Mapa de calor',legenda:'Cores da variável selecionada'},
 {id:'limpo',nome:'Água e floresta',legenda:'Água e floresta no fundo de referência'},
 {id:'ruas',nome:'Ruas e cidades',legenda:'Ruas, cidades e referências locais'},
 {id:'satelite',nome:'Satélite',legenda:'Vista de satélite com nomes de localidades'}
]);
// Fontes oficiais: operations.osmfoundation.org/policies/tiles/ e
// doc.esri.com/en/arcgis-online/latest/create-maps/use-url-parameters.html.
export const URLS_FUNDOS=Object.freeze({
 ruas:'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
 satelite:'https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
 localidades:'https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}'
});
export const normalizarFundo=id=>FUNDOS_MAPA.some(f=>f.id===id)?id:'calor';
let metadataPromise;
/** Monta os metadados visuais da camada natural. */
function naturalMetadata(){
 return metadataPromise ||= fetch('https://tiles.openfreemap.org/planet/latest',{signal:AbortSignal.timeout(12000)}).then(r=>{if(!r.ok)throw new Error('Fundo de referência indisponível.');return r.json();}).catch(error=>{metadataPromise=null;throw error;});
}
/** Gerencia a troca entre os fundos de mapa disponíveis. */
export function criarControleFundos(map,{leaflet=globalThis.L,metadata=naturalMetadata,onError=()=>{}}={}){
 const cache=new Map();let generation=0,active=null;
 /** Acompanha a disponibilidade da camada carregada. */
 const watch=(layer,nome)=>{let errors=0;layer.on('tileerror',()=>{if(map.hasLayer(layer)&&++errors===4)onError(`O fundo ${nome} não carregou. Tente outra opção de mapa.`);});return layer;};
 /** Instancia o fundo de mapa pedido. */
 async function create(id){
  const options={pane:'naturalBase',maxZoom:17,referrerPolicy:'strict-origin-when-cross-origin'};
  if(id==='ruas')return watch(leaflet.tileLayer(URLS_FUNDOS.ruas,{...options,maxNativeZoom:19,attribution:'© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors'}),'de ruas');
  if(id==='satelite'){
   const imagery=watch(leaflet.tileLayer(URLS_FUNDOS.satelite,{...options,maxNativeZoom:19,attribution:'<a href="https://www.esri.com/" target="_blank" rel="noopener">Powered by Esri</a> · Esri, Vantor, Earthstar Geographics, GIS User Community'}),'de satélite');
   const labels=watch(leaflet.tileLayer(URLS_FUNDOS.localidades,{...options,pane:'referenceLabels',maxNativeZoom:19,attribution:'Esri, HERE, Garmin, © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors'}),'de localidades');
   return leaflet.layerGroup([imagery,labels]);
  }
  if(!leaflet.vectorGrid?.protobuf)throw new Error('Fundo vetorial indisponível.');
  const info=await metadata();if(!info.tiles?.[0]||!info.vector_layers?.length)throw new Error('Fundo vetorial incompleto.');
  const styles=Object.fromEntries(info.vector_layers.map(layer=>[layer.id,[]]));
  const forest={fill:true,fillColor:'#7ba790',fillOpacity:.24,stroke:false,weight:0};
  styles.landcover=properties=>properties.class==='wood'?forest:[];
  styles.water={fill:true,fillColor:'#6ca1b5',fillOpacity:.40,stroke:false,weight:0};
  styles.waterway=properties=>['river','stream','canal'].includes(properties.class)?{color:'#6ca1b5',opacity:.42,weight:1.3,fill:false}:[];
  return watch(leaflet.vectorGrid.protobuf(info.tiles[0],{...options,vectorTileLayerStyles:styles,rendererFactory:leaflet.canvas.tile,interactive:false,maxNativeZoom:Math.min(info.maxzoom||14,14),attribution:'<a href="https://openfreemap.org/" target="_blank" rel="noopener">OpenFreeMap</a> · <a href="https://openmaptiles.org/" target="_blank" rel="noopener">© OpenMapTiles</a> · <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap</a>'}),'de referência');
 }
 return {async set(value){
  const id=normalizarFundo(value),run=++generation;
  // A base neutra usa apenas os dados locais e cancela pedidos de fundos anteriores.
  if(id==='calor'){
   if(active)map.removeLayer(active);
   active=null;
   return true;
  }
  if(!cache.has(id))cache.set(id,create(id).catch(error=>{cache.delete(id);throw error;}));
  try{
   const layer=await cache.get(id);if(run!==generation)return false;
   if(active!==layer){if(active)map.removeLayer(active);layer.addTo(map);active=layer;}
   return true;
  }catch(error){if(run===generation)onError('O fundo escolhido não carregou. Tente outra opção de mapa.');return false;}
 },
 /** Invalida carregamentos em andamento quando o mapa é desmontado. */
 dispose(){generation++;}
 };
}
let selectorId=0;
/** Adiciona o seletor de fundo aos controles do mapa. */
export function adicionarSeletorFundo(container,{fundo='calor',mostrarVariavel=true,signal,onChange=()=>{},onVisibility=()=>{}}={}){
 const doc=container.ownerDocument,root=doc.createElement('details'),summary=doc.createElement('summary'),panel=doc.createElement('div'),fieldset=doc.createElement('fieldset'),legend=doc.createElement('legend'),inputs=[];
 root.className='basemap-switcher';summary.className='basemap-summary';summary.textContent='Mapa';summary.insertAdjacentHTML('afterbegin','<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="m3 7 9-5 9 5-9 5-9-5Zm0 5 9 5 9-5M3 17l9 5 9-5"/></svg>');summary.setAttribute('aria-label','Escolher o modo do mapa');panel.className='basemap-options';legend.textContent='Modo do mapa';fieldset.append(legend);
 for(const option of FUNDOS_MAPA){
  const label=doc.createElement('label'),input=doc.createElement('input'),text=doc.createElement('span');input.type='radio';input.name=`furnas-fundo-${selectorId}`;input.value=option.id;text.textContent=option.nome;label.append(input,text);fieldset.append(label);inputs.push(input);
  input.addEventListener('change',()=>{if(input.checked){onChange(option.id);root.open=false;summary.focus();}});
 }
 selectorId++;
 const visibility=doc.createElement('label'),checkbox=doc.createElement('input'),label=doc.createElement('span');visibility.className='basemap-visibility';checkbox.type='checkbox';label.textContent='Mostrar variável';visibility.append(checkbox,label);checkbox.addEventListener('change',()=>onVisibility(checkbox.checked));
 panel.append(fieldset,visibility);root.append(summary,panel);container.append(root);
 doc.addEventListener('pointerdown',event=>{if(!root.contains(event.target))root.open=false;},{signal});
 root.addEventListener('keydown',event=>{if(event.key==='Escape'){root.open=false;summary.focus();event.stopPropagation();}});
 /** Sincroniza o estado visual dos controles. */
 const update=(value,visible)=>{
  for(const input of inputs)input.checked=input.value===normalizarFundo(value);
  const tematico=value==='calor';
  checkbox.checked=tematico||visible;
  checkbox.disabled=tematico;
  visibility.hidden=tematico;
 };update(fundo,mostrarVariavel);
 return {element:root,update};
}
