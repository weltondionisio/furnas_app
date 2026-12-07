import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {AREA_STYLES,validarAreas,carregarAreas,adicionarAreasFurnas} from '../site/assets/areas-furnas.js';
const data=JSON.parse(await readFile(new URL('../site/data/areas_furnas.geojson',import.meta.url),'utf8'));
const copy=()=>structuredClone(data);
test('os dois perímetros têm coordenadas WGS84 e mantêm o nome e a procedência dos KMZ',()=>{
 assert.equal(validarAreas(data),data);assert.deepEqual(data.features.map(f=>f.properties.n_coordenadas),[6,83]);
 assert.deepEqual(data.features[0].bbox,[-50.049990689955926,-5.934077054241214,-49.96687642148554,-5.884638275895126]);
 assert.equal(data.features[0].properties.fonte_arquivo,'ADA Pesquisa_3.822,9095ha.kmz');
 assert.equal(data.features[1].properties.fonte_arquivo,'EIA_Furnas_ADA_17-11-2026.kmz');
 for(const f of data.features){assert.match(f.properties.sha256_origem,/^[a-f0-9]{64}$/);assert.equal(f.geometry.type,'Polygon');}
});
test('a ADA do EIA/RIMA é identificada como proposta, sem afirmar que a licença foi concedida',()=>{
 const feature=data.features.find(f=>f.properties.id==='ada_lp_eia_rima');
 assert.match(feature.properties.fase,/a ser protocolada/);assert.match(feature.properties.observacao,/não representa licença concedida/);
 assert.match(AREA_STYLES.ada_lp_eia_rima.rotulo,/proposta/);
 assert.notEqual(AREA_STYLES.ada_pesquisa_mineral.color,AREA_STYLES.ada_lp_eia_rima.color);
 assert.equal(AREA_STYLES.ada_pesquisa_mineral.dashArray,null);assert(AREA_STYLES.ada_lp_eia_rima.dashArray);
});
test('geometrias inválidas, anéis abertos, IDs duplicados e coordenadas fora do intervalo são rejeitados',()=>{
 let bad=copy();bad.features[0].geometry.coordinates[0].pop();assert.throws(()=>validarAreas(bad));
 bad=copy();bad.features[1].properties.id=bad.features[0].properties.id;assert.throws(()=>validarAreas(bad));
 bad=copy();bad.features[0].geometry.type='Point';assert.throws(()=>validarAreas(bad));
 bad=copy();bad.features[0].geometry.coordinates[0][0][1]=200;assert.throws(()=>validarAreas(bad));
});
class Element{
 constructor(doc,tag){this.ownerDocument=doc;this.tag=tag;this.children=[];this.attributes={};this.dataset={};this.listeners={};this.style={setProperty(name,value){this[name]=value;}};}
 setAttribute(name,value){this.attributes[name]=value;}
 append(...items){this.children.push(...items);}
 addEventListener(event,fn){this.listeners[event]=fn;}
}
function scene(){
 const doc={createElement(tag){return new Element(doc,tag);}},legend=new Element(doc,'div');legend.append(new Element(doc,'municipality'),new Element(doc,'municipality'));
 const map={panes:{},layers:[],fits:[],getPane(name){return this.panes[name];},createPane(name){return this.panes[name]={style:{}};},fitBounds(bounds,options){this.fits.push({bounds,options});}};
 const leaflet={geoJSON(data,options){return {data,options,addTo(map){map.layers.push(this);return this;},getLayers(){return data.features.map(feature=>({feature,getBounds(){return {bbox:feature.bbox,isValid(){return true;}};}}));}};}};
 return {map,legend,leaflet};
}
test('as duas áreas entram acima das camadas temáticas e preservam a legenda municipal',async()=>{
 const s=scene(),controller=await adicionarAreasFurnas(s.map,s.legend,'test:demarcacoes',{leaflet:s.leaflet,fetchImpl:async()=>Response.json(data)});
 assert.equal(s.map.layers.length,2);assert.equal(s.legend.children.length,3);assert.equal(s.legend.children[2].children.length,2);
 assert.equal(s.map.panes.furnasAreas.style.zIndex,450);assert.equal(s.map.panes.furnasAreas.style.pointerEvents,'none');
 assert.equal(controller.outlines.options.interactive,false);
 for(const feature of data.features){const style=controller.outlines.options.style(feature);assert.equal(style.fill,false);assert.equal(style.smoothFactor,0);assert.equal(style.color,AREA_STYLES[feature.properties.id].color);}
});
test('clique na legenda enquadra o polígono correspondente, sem mudar o indicador',async()=>{
 const s=scene(),controller=await adicionarAreasFurnas(s.map,s.legend,'test:enquadrar',{leaflet:s.leaflet,fetchImpl:async()=>Response.json(data)});
 const button=controller.keys.children[1];let stopped=false;
 button.listeners.click({preventDefault(){},stopPropagation(){stopped=true;}});
 assert(stopped);assert.deepEqual(s.map.fits[0].bounds.bbox,data.features[1].bbox);assert.equal(s.map.fits[0].options.maxZoom,14);
 assert.equal(s.map.layers.length,2);assert.match(button.attributes['aria-label'],/não indica licença concedida/i);
});
test('mapas da comparação compartilham uma leitura do arquivo, com camadas independentes',async()=>{
 let calls=0;const fetchImpl=async()=>{calls++;return Response.json(data);},a=scene(),b=scene();
 const [x,y]=await Promise.all([adicionarAreasFurnas(a.map,a.legend,'test:comparacao',{leaflet:a.leaflet,fetchImpl}),adicionarAreasFurnas(b.map,b.legend,'test:comparacao',{leaflet:b.leaflet,fetchImpl})]);
 assert.equal(calls,1);assert.notEqual(x.outlines,y.outlines);assert.equal(a.map.layers.length,2);assert.equal(b.map.layers.length,2);
});
test('erro no arquivo pode ser recuperado em uma nova leitura',async()=>{
 await assert.rejects(carregarAreas('test:recuperacao',async()=>new Response('',{status:404})));
 assert.equal(await carregarAreas('test:recuperacao',async()=>Response.json(data)).then(d=>d.features.length),2);
});
test('a legenda informa a ADA selecionada ao assistente e mantém uma única seleção por mapa',async()=>{
 const s=scene(),selected=[],controller=await adicionarAreasFurnas(s.map,s.legend,'test:contexto-ada',{leaflet:s.leaflet,fetchImpl:async()=>Response.json(data),onSelect:id=>selected.push(id)});
 controller.focus('ada_pesquisa_mineral');controller.focus('ada_lp_eia_rima');
 assert.deepEqual(selected,['ada_pesquisa_mineral','ada_lp_eia_rima']);
 assert.deepEqual(controller.keys.children.map(button=>button.attributes['aria-pressed']),['false','true']);
 assert.equal(s.map.layers.length,2);
});
