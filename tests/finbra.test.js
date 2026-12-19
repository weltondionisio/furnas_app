import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {FAMILIAS,integrarCatalogo} from '../site/assets/dimensoes.js';
import {createCatalog,dataVersion,buildFacts,overviewPlan,modelRequest} from '../server/assistente-core.js';
import {loadCatalog} from '../api/assistente.js';
const read=async name=>JSON.parse(await readFile(new URL('../site/data/'+name,import.meta.url),'utf8'));
const [original,censo,config,extra,fiscal,nacional]=await Promise.all(['catalogo.json','censo.json','configuracao_app.json','assistente_extra.json','finbra.json','recorte_nacional.json'].map(read));
const plan=id=>({status:'ok',variaveis:[id],acao:'resumo',faixa_etaria:'',categorias:[]});
test('classificação contém as sete dimensões solicitados e mantém a transformação idempotente',()=>{
 assert.deepEqual(Object.values(FAMILIAS).map(v=>v.nome),['Política','Social','Econômica','Ambiental','Segurança','Geoespacial e infraestrutura','Cibernética e conectividade']);
 const before=JSON.stringify(original),result=integrarCatalogo(original,fiscal,nacional);
 assert.equal(JSON.stringify(original),before);assert.deepEqual(integrarCatalogo(result),result);
 for(const l of result.camadas)assert.equal(result.temas[l.tema].familia,l.familia);
 assert.equal(result.camadas.find(l=>l.id==='populacao_2022_pessoas').familia,'social');
 assert(result.camadas.filter(l=>l.tipo.startsWith('raster')).every(l=>l.familia==='ambiental'));
 assert(result.camadas.filter(l=>l.id.startsWith('finbra_')).every(l=>l.familia==='economica'));
});
test('fonte FINBRA de 2025 preserva as 198 contas e mantém os 98 indicadores comparáveis',()=>{
 assert.equal(fiscal.metadados.exercicio,2025);assert.equal(fiscal.camadas.length,198);assert.equal(fiscal.camadas.filter(l=>l.exibir_app).length,98);
 assert.equal(new Set(fiscal.camadas.map(l=>l.id)).size,198);
 for(const l of fiscal.camadas){assert.equal(l.periodo,'2025');assert.equal(l.unidade,'R$ nominais');assert.equal(l.exibir_app,Object.values(l.valores).every(v=>typeof v==='number'&&Number.isFinite(v)));}
 const receita=fiscal.camadas.find(l=>l.id==='finbra_receitas_exceto_intra_orcamentarias_receita_bruta_brl');
 assert.equal(receita.valores['1504208'],2127406297.34);assert.equal(receita.valores['1505536'],2698005857.3);
 const missing=fiscal.camadas.find(l=>Object.values(l.valores).includes(null));assert(missing);assert.equal(missing.exibir_app,false);
});
test('filtros incluem FINBRA sem perder nenhuma camada original utilizável',()=>{
 const previous=createCatalog(original,censo,config,extra,true),updated=createCatalog(original,censo,config,extra,true,fiscal);
 assert.equal(updated.layers.filter(l=>l.fiscal).length,98);
 for(const layer of previous.layers){assert(updated.byId.has(layer.id));assert.deepEqual(updated.byId.get(layer.id).territorios,layer.territorios);}
});
test('catálogo do navegador e API têm a mesma assinatura, com dados fiscais incluídos',async()=>{
 const backend=await loadCatalog(),frontend=dataVersion(integrarCatalogo(original,fiscal,nacional),censo,config,extra,backend.perimetros);
 assert.equal(backend.versao,frontend);assert(backend.byId.has('finbra_total_receitas_receita_bruta_brl'));
 assert.notEqual(backend.versao,dataVersion(integrarCatalogo(original),censo,config,extra));
});
test('adição fiscal preserva a validade do índice espacial e seus DPs',()=>{
 const raw=JSON.stringify(original),dpExtra={catalogo_sha256:createHash('sha256').update(raw).digest('hex'),rasters:{bio_01:{'1504208':{n_pixels:12,dp_pixels:3.25}}}};
 const catalog=createCatalog(original,censo,config,dpExtra,true,fiscal);
 assert.equal(catalog.extras.rasters.bio_01['1504208'].dp_pixels,3.25);assert.equal(catalog.extraValido,true);
});
test('receita municipal usa o ano fiscal, a unidade e o valor originais, sem somar faixas etárias',()=>{
 const catalog=createCatalog(original,censo,config,extra,false,fiscal),id='finbra_total_receitas_receita_bruta_brl';
 const city=buildFacts(plan(id),'Receitas de Marabá',[],catalog)[0];assert.equal(city.estatistica.media,2250363062.03);assert.match(city.texto,/2025/);assert.match(city.texto,/R\$ nominais/);assert.doesNotMatch(city.texto,/Parauapebas/);
 const both=buildFacts(plan(id),'Receitas dos dois municípios',[],catalog)[0];assert.equal(both.estatistica.n,2);assert.equal(both.estatistica.media,(2250363062.03+2698005857.3)/2);assert.match(both.texto,/±/);
});
test('panorama usa agregados fiscais, sem despejar subcontas nem somar hierarquias',()=>{
 const catalog=createCatalog(original,censo,config,extra,false,fiscal),facts=buildFacts(overviewPlan('Fale de Marabá'),'Fale de Marabá',[],catalog),financial=facts.filter(f=>f.id.includes('.finbra_'));
 assert(financial.length>0&&financial.length<=9);assert(financial.some(f=>f.id.includes('finbra_total_receitas_receita_bruta_brl')));
 const request=modelRequest('Receitas',[],catalog,{});assert.match(request.systemInstruction.parts[0].text,/Não some contas agregadas/);assert.match(request.systemInstruction.parts[0].text,/Não são despesas/);assert(!('tools' in request));
});
