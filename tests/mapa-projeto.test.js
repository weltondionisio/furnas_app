import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {MUNICIPAL_STYLES,limitesProjeto,opcoesEnquadramento,svgLocalizador} from '../site/assets/mapa-projeto.js';
import {AREA_STYLES} from '../site/assets/areas-furnas.js';
const read=async name=>JSON.parse(await readFile(new URL('../site/data/'+name+'.geojson',import.meta.url),'utf8'));
const [areas,municipios]=await Promise.all([read('areas_furnas'),read('municipios')]);
test('o enquadramento usa a união exata das duas ADAs, sem se expandir para os municípios',()=>{
 const bounds=limitesProjeto(areas),box=areas.features.map(f=>f.bbox);
 assert.deepEqual(bounds,[[Math.min(...box.map(b=>b[1])),Math.min(...box.map(b=>b[0]))],[Math.max(...box.map(b=>b[3])),Math.max(...box.map(b=>b[2]))]]);
 const full=limitesProjeto(municipios),span=b=>(b[1][0]-b[0][0])*(b[1][1]-b[0][1]);assert(span(bounds)<span(full)/100);
});
test('as quatro demarcações têm cores distintas e as duas ADAs têm tracejados distintos',()=>{
 const styles=[...Object.values(MUNICIPAL_STYLES),...Object.values(AREA_STYLES)];assert.equal(new Set(styles.map(s=>s.color.toUpperCase())).size,4);
 assert(Object.values(AREA_STYLES).every(s=>s.dashArray));assert.notEqual(AREA_STYLES.ada_pesquisa_mineral.dashArray,AREA_STYLES.ada_lp_eia_rima.dashArray);
});
test('o enquadramento reserva espaço para o minimapa e a legenda no desktop e no celular',()=>{
 const locator={width:184,height:135},legend={width:235,height:140};
 const desktop=opcoesEnquadramento(740,locator,legend),mobile=opcoesEnquadramento(375,{width:140,height:104},legend);
 assert(desktop.paddingBottomRight[0]>legend.width);assert(mobile.paddingTopLeft[1]>104);assert(mobile.paddingBottomRight[1]>legend.height);assert.equal(desktop.animate,false);assert.equal(desktop.maxZoom,11);assert.equal(mobile.maxZoom,11);
});
test('o localizador estático usa os polígonos reais, nomeia os dois municípios e marca o projeto sem coordenadas inválidas',()=>{
 const svg=svgLocalizador(municipios,areas);assert.match(svg,/<svg[^>]+role="img"/);assert.match(svg,/>Marabá<\/text>/);assert.match(svg,/>Parauapebas<\/text>/);assert.match(svg,/>Furnas<\/text>/);
 assert.doesNotMatch(svg,/NaN|Infinity|undefined|<script/);assert.equal((svg.match(/fill-rule="evenodd"/g)||[]).length,2);
 const c=structuredClone(municipios);c.features[0].properties.nome_municipio='<img src=x>';assert.match(svgLocalizador(c,areas),/&lt;img src=x&gt;/);
});
