// Demarcações independentes da variável e do município selecionados no mapa.
import {ZOOM_IDEAL} from './mapa-projeto.js';
export const AREA_STYLES=Object.freeze({
 ada_pesquisa_mineral:{rotulo:'ADA · Pesquisa mineral',color:'#7545A0',dashArray:'9 5',hint:'Enquadrar a área da pesquisa mineral e selecioná-la para consultas como “nesta ADA”.'},
 ada_lp_eia_rima:{rotulo:'ADA · LP proposta (EIA/RIMA)',color:'#C56A08',dashArray:'4 4',hint:'Enquadrar e selecionar a área proposta para a Licença Prévia, a ser protocolada. Não indica licença concedida.'}
});
const requests=new Map();
/** Valida os identificadores e geometrias das áreas do projeto. */
export function validarAreas(data){
 const ids=Object.keys(AREA_STYLES),found=new Set();
 if(data?.type!=='FeatureCollection'||!Array.isArray(data.features)||data.features.length!==ids.length)throw new Error('Esperadas as duas ADAs do Projeto Furnas.');
 for(const feature of data.features){
  const id=feature.properties?.id,geometry=feature.geometry;
  if(feature.type!=='Feature'||!ids.includes(id)||found.has(id)||!['Polygon','MultiPolygon'].includes(geometry?.type))throw new Error('Demarcação Furnas inválida.');
  found.add(id);
  const polygons=geometry.type==='Polygon'?[geometry.coordinates]:geometry.coordinates;
  if(!Array.isArray(polygons)||!polygons.length)throw new Error('Polígono sem coordenadas.');
  for(const polygon of polygons){
   if(!Array.isArray(polygon)||!polygon.length)throw new Error('Polígono sem anel exterior.');
   for(const ring of polygon){
    if(!Array.isArray(ring)||ring.length<4||ring.some(p=>!Array.isArray(p)||p.length!==2||p.some(v=>typeof v!=='number'||!Number.isFinite(v))||Math.abs(p[0])>180||Math.abs(p[1])>90))throw new Error('Coordenadas inválidas na ADA.');
    if(ring[0][0]!==ring.at(-1)[0]||ring[0][1]!==ring.at(-1)[1])throw new Error('O perímetro da ADA não está fechado.');
   }
  }
 }
 return data;
}
/** Carrega e valida o arquivo geográfico das áreas de Furnas. */
export function carregarAreas(sourceUrl,fetchImpl=globalThis.fetch){
 const key=String(sourceUrl);
 if(!requests.has(key)){
  const promise=Promise.resolve().then(()=>fetchImpl(key,{cache:'no-store'})).then(async response=>{
   if(!response.ok)throw new Error(`Não foi possível ler as ADAs (${response.status}).`);
   return validarAreas(await response.json());
  }).catch(error=>{requests.delete(key);throw error;});
  requests.set(key,promise);
 }
 return requests.get(key);
}
/** Instala as áreas do projeto como sobreposição no mapa. */
export async function adicionarAreasFurnas(map,legend,sourceUrl,{leaflet=globalThis.L,fetchImpl=globalThis.fetch,signal,onSelect=()=>{}}={}){
 const data=await carregarAreas(sourceUrl,fetchImpl);
 if(signal?.aborted)return null;
 for(const [name,z] of [['furnasAreaCasing',440],['furnasAreas',450]]){
  const pane=map.getPane(name)||map.createPane(name);pane.style.zIndex=z;pane.style.pointerEvents='none';
 }
 const casing=leaflet.geoJSON(data,{pane:'furnasAreaCasing',interactive:false,style:feature=>({color:'#ffffff',dashArray:AREA_STYLES[feature.properties.id].dashArray,lineCap:'butt',weight:6,opacity:.9,fill:false,smoothFactor:0})}).addTo(map);
 const outlines=leaflet.geoJSON(data,{pane:'furnasAreas',interactive:false,style:feature=>({color:AREA_STYLES[feature.properties.id].color,dashArray:AREA_STYLES[feature.properties.id].dashArray,lineCap:'butt',weight:3.2,opacity:1,fill:false,smoothFactor:0})}).addTo(map);
 const doc=legend.ownerDocument,keys=doc.createElement('div');keys.className='project-area-keys';
 legend.setAttribute('aria-label','Cores dos limites municipais e das áreas Furnas');
 /** Enquadra o perímetro solicitado. */
 const focus=id=>{
  const area=outlines.getLayers().find(layer=>layer.feature.properties.id===id),bounds=area?.getBounds();
  if(bounds?.isValid()){
   map.fitBounds(bounds,{padding:[28,28],maxZoom:ZOOM_IDEAL});
   for(const button of keys.children)button.setAttribute('aria-pressed',String(button.dataset.perimetro===id));
   onSelect(id);
  }
 };
 for(const id of Object.keys(AREA_STYLES)){
  const style=AREA_STYLES[id],button=doc.createElement('button'),swatch=doc.createElement('i'),label=doc.createElement('span');
  button.type='button';button.className='project-area-key';button.title=style.hint;button.setAttribute('aria-label',style.hint);button.dataset.perimetro=id;button.setAttribute('aria-pressed','false');
  swatch.setAttribute('aria-hidden','true');swatch.style.setProperty('--project-area-color',style.color);swatch.style.setProperty('--project-area-line',style.dashArray?'dashed':'solid');
  label.textContent=style.rotulo;button.append(swatch,label);
  button.addEventListener('click',event=>{event.preventDefault();event.stopPropagation();focus(id);});keys.append(button);
 }
 legend.append(keys);
 return {data,casing,outlines,keys,focus};
}
