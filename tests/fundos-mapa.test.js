import test from 'node:test';
import assert from 'node:assert/strict';
import {criarControleFundos,adicionarSeletorFundo,FUNDOS_MAPA,URLS_FUNDOS,normalizarFundo} from '../site/assets/fundos-mapa.js';
const info={tiles:['https://tiles.example/{z}/{x}/{y}.pbf'],vector_layers:[{id:'water'},{id:'landcover'},{id:'waterway'},{id:'transportation'}],maxzoom:14};
function scene(){
 const retained=[{id:'rasters'},{id:'municipios'},{id:'adas'}],layers=new Set(retained),created=[],errors=[];
 const map={layers,hasLayer:l=>layers.has(l),removeLayer(l){layers.delete(l);l.children?.forEach(c=>layers.delete(c));},fitBounds(){throw new Error('A troca de fundo não deve alterar o enquadramento.');},setView(){throw new Error('A troca de fundo não deve alterar o centro.');}};
 const make=(kind,url,options={},children)=>{const l={kind,url,options,children,on(event,fn){this[event]=fn;return this;},addTo(map){map.layers.add(this);this.children?.forEach(c=>map.layers.add(c));return this;}};created.push(l);return l;};
 const leaflet={tileLayer:(u,o)=>make('raster',u,o),layerGroup:c=>make('grupo',null,{},c),vectorGrid:{protobuf:(u,o)=>make('vetorial',u,o)},canvas:{tile(){}}};
 return {map,leaflet,created,retained,errors,controller:metadata=>criarControleFundos(map,{leaflet,metadata:metadata||(()=>Promise.resolve(info)),onError:e=>errors.push(e)})};
}
test('trocar entre os três fundos preserva rasters, contornos e enquadramento e reutiliza os fundos já criados',async()=>{
 const s=scene(),c=s.controller();
 assert(await c.set('limpo'));assert.equal(s.created.length,1);const clean=s.created[0];
 assert(await c.set('satelite'));const satellite=s.created.at(-1);assert.equal(satellite.children.length,2);assert(!s.map.hasLayer(clean));assert.equal(satellite.children[1].options.pane,'referenceLabels');
 assert(await c.set('ruas'));assert(!s.map.hasLayer(satellite));assert(!s.map.hasLayer(satellite.children[1]));
 for(const l of s.retained)assert(s.map.hasLayer(l));
 const count=s.created.length;assert(await c.set('limpo'));assert.equal(s.created.length,count);assert(s.map.hasLayer(clean));assert.equal(s.errors.length,0);
});
test('resposta tardia do fundo natural não sobrepõe o satélite escolhido depois',async()=>{
 let resolve;const delayed=new Promise(r=>resolve=r),s=scene(),c=s.controller(()=>delayed),old=c.set('limpo');
 assert(await c.set('satelite'));const satellite=s.created.at(-1);resolve(info);assert.equal(await old,false);assert(s.map.hasLayer(satellite));assert(!s.map.hasLayer(s.created.at(-1)));
 assert(await c.set('limpo'));assert(!s.map.hasLayer(satellite));assert(s.map.hasLayer(s.created.at(-1)));
});
test('falha de um fundo mantém o anterior e permite repetir a seleção',async()=>{
 const s=scene();let fail=true;const c=s.controller(async()=>{if(fail)throw new Error('Falha de rede');return info;});
 assert(await c.set('ruas'));const street=s.created.at(-1);assert.equal(await c.set('limpo'),false);assert(s.map.hasLayer(street));assert.equal(s.errors.length,1);
 fail=false;assert(await c.set('limpo'));assert(!s.map.hasLayer(street));for(const l of s.retained)assert(s.map.hasLayer(l));
});
test('o fundo limpo mantém apenas água e floresta e as bases externas preservam as atribuições',async()=>{
 const s=scene(),c=s.controller();await c.set('limpo');const styles=s.created[0].options.vectorTileLayerStyles;
 assert.deepEqual(styles.transportation,[]);assert.deepEqual(styles.landcover({class:'urban'}),[]);assert(styles.landcover({class:'wood'}).fill);assert(styles.water.fill);
 await c.set('ruas');assert.match(s.created.at(-1).options.attribution,/OpenStreetMap/);assert.equal(s.created.at(-1).url,URLS_FUNDOS.ruas);
 await c.set('satelite');assert.match(s.created.at(-1).children[0].options.attribution,/Esri/);assert.match(s.created.at(-1).children[0].options.attribution,/Vantor/);
 assert.equal(FUNDOS_MAPA.length,4);assert.equal(normalizarFundo('desconhecido'),'calor');
});
test('o seletor usa grupos de rádio independentes e permite mostrar ou ocultar a variável sem trocar o fundo',()=>{
 const doc={createElement(tag){return {tag,ownerDocument:doc,children:[],listeners:{},append(...nodes){this.children.push(...nodes);},insertAdjacentHTML(){},setAttribute(k,v){this[k]=v;},addEventListener(k,fn){this.listeners[k]=fn;},contains(target){return this===target||this.children.some(n=>n.contains?.(target));},focus(){doc.focused=this;}};},addEventListener(){}};
 const nodes=root=>[root,...root.children.flatMap(nodes)],first=doc.createElement('div'),second=doc.createElement('div'),changes=[],visibility=[];
 const a=adicionarSeletorFundo(first,{onChange:id=>changes.push(id),onVisibility:v=>visibility.push(v)}),b=adicionarSeletorFundo(second);
 const radios=root=>nodes(root).filter(n=>n.type==='radio'),one=radios(first),two=radios(second);
 assert.equal(one.length,4);assert.notEqual(one[0].name,two[0].name);
 const satellite=one.find(n=>n.value==='satelite');satellite.checked=true;a.element.open=true;satellite.listeners.change();assert.deepEqual(changes,['satelite']);assert.equal(a.element.open,false);assert.equal(doc.focused.tag,'summary');
 const checkbox=nodes(first).find(n=>n.type==='checkbox');checkbox.checked=false;checkbox.listeners.change();assert.deepEqual(visibility,[false]);assert.deepEqual(changes,['satelite']);
 a.update('ruas',false);assert.deepEqual(one.map(n=>n.checked),[false,false,true,false]);assert.equal(checkbox.checked,false);
});

test('o mapa de calor retira o satélite e conserva as sobreposições locais',async()=>{
 const s=scene(),c=s.controller();
 assert(await c.set('satelite'));
 const satelite=s.created.at(-1);
 assert(await c.set('calor'));
 assert(!s.map.hasLayer(satelite));
 for(const camada of s.retained)assert(s.map.hasLayer(camada));
});
