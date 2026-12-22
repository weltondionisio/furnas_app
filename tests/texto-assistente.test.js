import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {respostaParaExibir,paragrafosDaResposta,renderTextoAssistente,REDACAO_VERSION} from '../site/assets/texto-assistente.js';
import {perimeterScopeFor,perimeterPlan} from '../site/assets/perimetros.js';
const ids=['ada_pesquisa_mineral','ada_lp_eia_rima'];
function legacy(){
 const temp={id:'bio_01',nome:'BIO1 · Temperatura média anual',familia:'bioclimatica',tema:'clima',tipo:'raster_continuo',periodo:'Período a confirmar',fonte:'WorldClim',unidade:'°C'};
 const cover={id:'mb_cobertura_30m',nome:'Cobertura e uso da terra · 30 m',familia:'bioclimatica',tema:'cobertura',tipo:'raster_categorico',periodo:'2025',fonte:'MapBiomas',unidade:'classe'};
 const base={panorama:true,perimetro:true,escopo:'ambas_adas',escopo_nome:'as ADAs da pesquisa mineral e da LP proposta (EIA/RIMA)'};
 const facts=[{...base,id:'ada.ambas_adas.limites',dimensao:'Delimitação territorial',titulo:'Perímetros e alcance da análise',texto:'ADA da pesquisa mineral: Pesquisa mineral. Área vetorial geodésica: 3.811,21 ha, calculada a partir do polígono WGS84. ADA da LP proposta (EIA/RIMA): LP a ser protocolada. Área vetorial geodésica: 3.569,52 ha.'},
  {...base,id:'ada.ambas_adas.variavel.bio_01',dimensao:'Dimensão bioclimática',tema:'Clima',titulo:temp.nome,texto:'BIO1 · Temperatura média anual. ADA da pesquisa mineral: 25,13 ± 0,36 °C. ADA da LP proposta (EIA/RIMA): 25,14 ± 0,3 °C.',unidade:'°C',estatistica:{escopo:'ambas_adas',perimetros:ids.map((id,i)=>({id,status:'ok',media:i?25.14:25.13,dp_pixels:i?.3:.36,n_pixels:i?41:44,minimo:24,maximo:26}))}},
  {...base,id:'ada.ambas_adas.variavel.mb_cobertura_30m',dimensao:'Dimensão bioclimática',tema:'Cobertura',titulo:cover.nome,texto:'Pastagem: 48,02% dos pixels válidos; 1.831,16 ha estimados.',estatistica:{escopo:'ambas_adas',perimetros:ids.map((id,i)=>({id,status:'ok',n_pixels:i?40124:42879,classes:[{codigo:15,rotulo:'Pastagem',percentual:i?49.94:48.02,area_ha:i?1781.87:1831.16}]}))}}
 ];
 return {catalogo:{camadas:[temp,cover]},payload:{resposta:'### Panorama de as ADAs da pesquisa mineral e da LP proposta (EIA/RIMA)\n\nSíntese dos dados integrados ao app, organizada por dimensão e tema.\n\n#### Delimitação territorial\n\n### Dimensão bioclimática\n\n#### Clima e bioclimáticas\n\nBIO1 · Temperatura média anual. ADA da pesquisa mineral: 25,13 ± 0,36 °C. ADA da LP proposta (EIA/RIMA): 25,14 ± 0,3 °C.\n\n#### Cobertura e uso da terra\n\nPastagem: 48,02% dos pixels válidos; 1.831,16 ha estimados.',fatos:facts}};
}
test('a pergunta exata do exemplo reconhece somente a ADA da pesquisa mineral; dos dados não significa dois perímetros',()=>{
 const question='me fale dos dados da ada mineral';
 assert.equal(perimeterScopeFor(question),'ada_pesquisa_mineral');assert.equal(perimeterPlan(question).acao,'panorama');
 assert.equal(perimeterScopeFor('Me fale dos dados desta ADA',[],{perimetro:ids[1]}),ids[1]);
 assert.equal(perimeterScopeFor('Compare los dos perímetros'),'ambas_adas');
});
test('resposta antiga do exemplo vira parágrafos e destaca apenas o nome das dimensões, preservando os valores solicitados',()=>{
 const {catalogo,payload}=legacy(),text=respostaParaExibir(payload,catalogo,'me fale dos dados da ada mineral');
 assert.match(text,/Quanto aos dados \*\*bioclimáticos\*\* da região,/);
 assert.match(text,/25,13 ± 0,36 °C/);assert.match(text,/48,02%/);assert.match(text,/1\.831,16 ha/);assert.match(text,/3\.811,21 ha/);
 assert.doesNotMatch(text,/#{1,6}|Panorama de|Dimensão |BIO1|LP proposta|25,14|3569|3\.569|Pastagem:|mineral:/);
 assert.deepEqual([...text.matchAll(/\*\*([^*]+)\*\*/g)].map(m=>m[1]),['demográficos','bioclimáticos']);
 assert.doesNotMatch(text,/FINBRA\/SICONFI|contagem de habitantes|referência temporal.*confirmada|Falta de informação/);
 assert.equal(payload.fatos[1].estatistica.perimetros.length,2); // Exibição não altera os fatos originais.
});
test('comparação explícita conserva os dois perímetros e não calcula uma média combinada',()=>{
 const {catalogo,payload}=legacy(),text=respostaParaExibir(payload,catalogo,'Compare as duas ADAs');
 assert.match(text,/25,13 ± 0,36 °C/);assert.match(text,/25,14 ± 0,3 °C/);assert.match(text,/se sobrepõem/);
 assert.match(text,/3\.569,52 ha/);assert.doesNotMatch(text,/25,135/);
});
test('uma resposta antiga de outra ADA não é usada como estatística do perímetro solicitado',()=>{
 const {catalogo,payload}=legacy();
 for(const f of payload.fatos)if(f.estatistica?.perimetros)f.estatistica.perimetros=f.estatistica.perimetros.filter(p=>p.id===ids[1]);
 const text=respostaParaExibir(payload,catalogo,'Fale da ADA mineral');
 assert.match(text,/3\.811,21 ha/);assert.doesNotMatch(text,/25,14|49,94|médias de \.|bioclimáticos|Não há estatística/i);
});
class Node{
 constructor(doc,tag,text=''){this.ownerDocument=doc;this.tag=tag;this.textContent=text;this.children=[];}
 append(...nodes){this.children.push(...nodes);}
}
const document={createElement(tag){return new Node(this,tag);},createTextNode(text){return new Node(this,'#text',text);}};
test('o componente de exibição cria apenas parágrafos e negrito dentro das frases, sem títulos ou HTML executável',()=>{
 const body=new Node(document,'div');
 renderTextoAssistente(body,'### Dimensão bioclimática\n\nQuanto aos dados **bioclimáticos** da região, a temperatura foi de 25,13 ± 0,36 °C.\n\n**Clima**\n\nO nome **Temperatura** fica em texto comum. <img src=x onerror=alert(1)>');
 assert.deepEqual(body.children.map(p=>p.tag),['p','p']);
 const descendants=node=>[node,...node.children.flatMap(descendants)],all=descendants(body);
 assert(all.every(n=>['div','p','strong','#text'].includes(n.tag)));
 assert.deepEqual(all.filter(n=>n.tag==='strong').map(n=>n.textContent),['bioclimáticos']);
 assert(all.some(n=>n.tag==='#text'&&n.textContent.includes('<img src=x')));
});
test('resposta moderna em prosa é mantida; limpeza não modifica números, horários ou o texto do usuário',()=>{
 const text='Quanto aos dados **bioclimáticos** da região, a temperatura foi de 25,13 ± 0,36 °C. O registro foi às 12:30.';
 assert.equal(respostaParaExibir({resposta:text,fatos:[],redacao:REDACAO_VERSION},{camadas:[]}),text);
 assert.deepEqual(paragrafosDaResposta(text),[text]);
});
test('arquivos de todas as páginas e do widget referenciam a atualização para evitar carregar o componente anterior do cache',async()=>{
 for(const file of ['index','comparacao','dados']){
  const text=await readFile(new URL(`../site/${file}.html`,import.meta.url),'utf8');assert.match(text,/app\.js\?v=sete-dimensoes/);
 }
 const app=await readFile(new URL('../site/assets/app.js',import.meta.url),'utf8'),widget=await readFile(new URL('../site/assets/assistente.js',import.meta.url),'utf8');
 assert.match(app,/assistente\.js\?v=sete-dimensoes/);assert.match(widget,/renderTextoAssistente\(body,text\)/);assert.doesNotMatch(widget,/el\(.*'h3'|\.body h[34]/);
});

test('Comparação reúne os mapas, os indicadores e uma única barra de filtros', async()=>{
 const abrir=nome=>readFile(new URL('../site/'+nome+'.html',import.meta.url),'utf8');
 for(const nome of ['index','comparacao','dados'])assert.doesNotMatch(await abrir(nome),/href=".\/indicadores.html"/);
 const html=await abrir('comparacao');
 for(const id of ['familia','tema','variavel','faixa-etaria','exportar-selecao','comparison-content','growth-chart','pyramid-city','pyramid-chart','services-heatmap']){
  assert.equal(html.split('id="'+id+'"').length,2,id);
 }
 assert.equal(html.match(/data-map data-city/g).length,2);
 assert.match(await abrir('indicadores'),/comparacao\.html' \+ location.search \+ location.hash/);
});
