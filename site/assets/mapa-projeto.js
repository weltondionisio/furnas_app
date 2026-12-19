// Referência cartográfica local, compartilhada pelos contornos e pelo minimapa.
export const MUNICIPAL_STYLES=Object.freeze({
 '1505536':{color:'#007D7D',nome:'Parauapebas'},
 '1504208':{color:'#2563EB',nome:'Marabá'}
});
export const ZOOM_IDEAL=11;
/** Escapa caracteres especiais antes de inserir texto no HTML. */
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
/** Lista os anéis que compõem a geometria. */
const rings=geometry=>geometry.type==='Polygon'?geometry.coordinates:geometry.coordinates.flat();
/** Extrai vértices para enquadramento ou desenho. */
const points=data=>data.features.flatMap(f=>rings(f.geometry).flat());
/** Calcula os limites das áreas incluídas no projeto. */
export function limitesProjeto(areas){
 const coords=points(areas);
 if(!coords.length)return null;
 return [[Math.min(...coords.map(p=>p[1])),Math.min(...coords.map(p=>p[0]))],[Math.max(...coords.map(p=>p[1])),Math.max(...coords.map(p=>p[0]))]];
}
// Mantém os polígonos visíveis ao lado dos controles, inclusive no celular.
/** Define o enquadramento inicial dos mapas. */
export function opcoesEnquadramento(width,locator={},legend={}){
 const top=locator.height||0,bottom=legend.height||0;
 return {animate:false,maxZoom:ZOOM_IDEAL,...(width>=640?
  {paddingTopLeft:[22,22],paddingBottomRight:[Math.max(locator.width||0,legend.width||0)+28,26]}:
  {paddingTopLeft:[16,top+20],paddingBottomRight:[16,bottom+36]})};
}
/** Desenha o localizador das áreas no mapa. */
export function svgLocalizador(municipios,areas){
 /** Projeta a latitude para o desenho em Mercator. */
 const mercator=([lon,lat])=>[lon,-Math.log(Math.tan(Math.PI/4+lat*Math.PI/360))*180/Math.PI];
 const coords=points(municipios).map(mercator),xs=coords.map(p=>p[0]),ys=coords.map(p=>p[1]);
 const minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys);
 const scale=Math.min(200/(maxX-minX),116/(maxY-minY)),offsetX=(220-scale*(maxX-minX))/2,offsetY=(140-scale*(maxY-minY))/2;
 /** Transforma uma coordenada em posição no localizador. */
 const project=point=>{const [x,y]=mercator(point);return [offsetX+(x-minX)*scale,offsetY+(y-minY)*scale];};
 /** Converte os anéis em comandos de desenho do localizador. */
 const path=geometry=>rings(geometry).map(ring=>ring.map((p,i)=>(i?'L':'M')+project(p).map(n=>n.toFixed(2)).join(' ')).join('')+'Z').join('');
 /** Estima a posição do rótulo da geometria. */
 const centroid=geometry=>{
  const ring=(geometry.type==='Polygon'?geometry.coordinates:geometry.coordinates.reduce((a,b)=>b[0].length>a[0].length?b:a))[0].map(project);
  let sum=0,x=0,y=0;
  for(let i=0;i<ring.length-1;i++){const a=ring[i],b=ring[i+1],cross=a[0]*b[1]-b[0]*a[1];sum+=cross;x+=(a[0]+b[0])*cross;y+=(a[1]+b[1])*cross;}
  return sum?[x/(3*sum),y/(3*sum)]:ring[0];
 };
 const boundaries=municipios.features.map(f=>{
  const style=MUNICIPAL_STYLES[f.properties.codigo_municipio],color=style?.color||'#64748B';
  return `<path d="${path(f.geometry)}" fill="${color}" fill-opacity=".08" stroke="${color}" stroke-width="1.5" stroke-linejoin="round" fill-rule="evenodd"/>`;
 }).join('');
 const labels=municipios.features.map(f=>{const [x,y]=centroid(f.geometry);return `<text class="locator-town" x="${x.toFixed(2)}" y="${y.toFixed(2)}">${esc(f.properties.nome_municipio||MUNICIPAL_STYLES[f.properties.codigo_municipio]?.nome)}</text>`;}).join('');
 const bounds=limitesProjeto(areas),center=project([(bounds[0][1]+bounds[1][1])/2,(bounds[0][0]+bounds[1][0])/2]);
 const [x,y]=center.map(n=>Number(n.toFixed(2))),labelX=Math.min(x+30,175),labelY=Math.min(y+26,132);
 return `<svg viewBox="0 0 220 140" role="img" aria-label="Localização do Projeto Furnas nos municípios de Parauapebas e Marabá">${boundaries}${labels}<path d="M${x} ${y}L${labelX-3} ${labelY-4}" fill="none" stroke="#354C49" stroke-width="1"/><circle cx="${x}" cy="${y}" r="4.5" fill="#fff" stroke="#354C49" stroke-width="1.4"/><circle cx="${x}" cy="${y}" r="1.5" fill="#354C49"/><text class="locator-project" x="${labelX}" y="${labelY}">Furnas</text></svg>`;
}
/** Adiciona o mapa de localização ao quadro principal. */
export function adicionarLocalizador(container,municipios,areas){
 const doc=container.ownerDocument,figure=doc.createElement('figure'),caption=doc.createElement('figcaption');
 figure.className='project-locator';caption.textContent='Localização';figure.append(caption);figure.insertAdjacentHTML('beforeend',svgLocalizador(municipios,areas));container.append(figure);return figure;
}
