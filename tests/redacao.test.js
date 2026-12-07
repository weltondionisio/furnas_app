import test from 'node:test';
import assert from 'node:assert/strict';
import {createCatalog,buildFacts,overviewPlan,writerEvidence,writerRequest,validateNarrative,fallbackNarrative,recoverOverviewNarrative,scopeFor} from '../server/assistente-core.js';
import {compareFacts,meaningFor,dimensionOf} from '../server/redacao-furnas.js';
import {perimeterScopeFor,perimeterPlan} from '../site/assets/perimetros.js';
import {createHandler} from '../api/assistente.js';
const codes=['1505536','1504208'];
function fixture(extra=0){
 const scalar=(id,nome,tema,familia,unidade,a,b)=>({id,nome,tema,familia,unidade,tipo:'municipal',periodo:'2022',fonte:'Censo',valores:{[codes[0]]:a,[codes[1]]:b}});
 const fiscal={...scalar('finbra_total_receitas_receita_bruta_brl','TOTAL DAS RECEITAS (III) = (I + II) — Receitas Brutas Realizadas','finbra_receitas','socioeconomica','R$ nominais',1234.56,9876.54),periodo:'2025',fiscal:true,natureza:'Receitas Brutas Realizadas',fonte:'FINBRA/SICONFI'};
 const temperature={id:'bio_01',nome:'BIO1 · Temperatura média anual',tipo:'raster_continuo',familia:'climatica',tema:'clima',unidade:'°C',periodo:'1970–2000',fonte:'WorldClim',escala:{min:20,max:30},territorios:Object.fromEntries(codes.map((code,i)=>[code,{status:'disponivel',imagem:`data/${code}.png`,bounds:[[-7,-52],[-4,-48]],estatisticas:{n_pixels:4,media:26+2*i,minimo:20,maximo:30}}]))};
 const layers=[fiscal,temperature,scalar('alfabetizacao_alfabetizados_pct','Alfabetização: Alfabetizados','educacao','socioeconomica','%',80,90),scalar('densidade_demografica_hab_km2','Densidade demográfica','demografia','demografica','hab/km²',10,10),scalar('populacao_2022_pessoas','População em 2022','demografia','demografica','pessoas',1000,2000),scalar('area_territorial_km2','Área territorial','demografia','demografica','km²',100,200)];
 for(let i=0;i<extra;i++)layers.push(scalar(`domicilios_teste_${i}_pct`,`Domicílios: Condição ${i}`,'saneamento','socioeconomica','%',i,i+1));
 return createCatalog({municipios:{[codes[0]]:'Parauapebas',[codes[1]]:'Marabá'},temas:{finbra_receitas:{nome:'Receitas'},clima:{nome:'Clima'},educacao:{nome:'Educação'},saneamento:{nome:'Saneamento'},demografia:{nome:'População e território'}},camadas:layers},{piramides:{}},{camadas_excluidas:[]},{rasters:{bio_01:{[codes[0]]:{n_pixels:4,dp_pixels:1},[codes[1]]:{n_pixels:4,dp_pixels:2}}}},true);
}
const factsFor=(c,q='Compare os dois municípios')=>buildFacts(overviewPlan(q),q,[],c);
test('prosa segue território/população, socioeconomia com fiscal ao final, e bioclimáticas mesmo com catálogo e redação em outra ordem',()=>{
 const facts=factsFor(fixture()),e=writerEvidence(facts),draft={paragrafos:[...e.fatos].reverse().map(f=>({texto:f.texto,fatos:[f.id]}))};
 const text=validateNarrative(draft,[...facts].reverse(),e);
 const area=text.indexOf('área territorial'),pop=text.indexOf('população residente'),density=text.indexOf('densidade demográfica'),social=text.indexOf('Quanto aos dados **socioeconômicos**'),education=text.indexOf('alfabetiza'),fiscal=text.indexOf('dados fiscais do FINBRA/SICONFI'),climate=text.indexOf('Quanto aos dados **bioclimáticos**');
 assert(area>=0&&area<pop&&pop<density&&density<social&&social<education&&education<fiscal&&fiscal<climate);
 assert.doesNotMatch(text,/(?:^|\n)\s*#|Dimensão |Como ler as estatísticas|Síntese dos dados/);assert.deepEqual([...text.matchAll(/\*\*([^*]+)\*\*/g)].map(m=>m[1]),['demográficos','socioeconômicos','bioclimáticos']);
 assert.match(text,/5\.555,55 ± 6\.110,8 R\$ nominais/);assert.match(text,/27 ± 1,41/);assert.match(text,/26 ± 1 °C/);assert.match(text,/28 ± 2 °C/);
});
test('texto de reserva também é prosa explicativa com dados e DPs preservados',()=>{
 const facts=factsFor(fixture()),text=fallbackNarrative(facts);
 assert.match(text,/área territorial, que corresponde à extensão do município/);assert.match(text,/temperatura média anual apresentou média municipal/);
 assert.equal((text.match(/Quanto aos dados \*\*socioeconômicos\*\*/g)||[]).length,1);assert.equal((text.match(/Quanto aos dados \*\*bioclimáticos\*\*/g)||[]).length,1);
 for(const fact of facts)for(const required of fact.obrigatorio||[])assert(text.replace(/\s/g,'').includes(required.replace(/\s/g,'')),required);
 assert.doesNotMatch(text,/BIO1 ·|média ± desvio padrão amostral entre os dois municípios/);
});
test('listas ou subtítulos na redação são recusados e a recuperação usa parágrafos naturais',()=>{
 const facts=factsFor(fixture()),e=writerEvidence(facts),draft={paragrafos:e.fatos.map(f=>({texto:f.texto,fatos:[f.id]}))};
 draft.paragrafos.find(p=>p.fatos[0].includes('bio_01')).texto='**Clima**\n'+e.fatos.find(f=>f.id.includes('bio_01')).texto;
 assert.throws(()=>validateNarrative(draft,facts,e),/Overview must be prose/);
 const recovered=recoverOverviewNarrative(draft,facts,e);assert(recovered.temas_diretos>=1);assert.match(recovered.texto,/27 ± 1,41/);assert.doesNotMatch(recovered.texto,/\*\*Clima\*\*/);
});
test('definições explicam medidas sem inferir risco, causas, despesas ou novos períodos',()=>{
 const c=fixture();assert.match(meaningFor(c.byId.get('bio_01')),/temperaturas ao longo do ano/);
 assert.match(meaningFor({id:'bio_03'}),/amplitude térmica diária média.*anual/);
 assert.match(meaningFor({id:'bio_04'}),/diferente do DP espacial/);
 assert.match(meaningFor({id:'finbra_total_deducao',nome:'Outras Deduções',natureza:'Outras Deduções da Receita',fiscal:true}),/abatimentos declarados/);
 const request=writerRequest('Compare os dois municípios',[],factsFor(c),writerEvidence(factsFor(c)));
 assert.match(request.systemInstruction.parts[0].text,/Não escreva títulos, subtítulos/);assert.match(request.systemInstruction.parts[0].text,/FINBRA\/SICONFI no final/);assert(!('tools' in request));
 assert.match(request.systemInstruction.parts[0].text,/Não some contas agregadas/);assert.match(request.systemInstruction.parts[0].text,/sem acrescentar avisos sobre dados ausentes/);
});
test('panorama sem DP preparado conserva a média validada e dispensa ressalvas automáticas',()=>{
 const c=fixture();c.extras.rasters={};
 const facts=factsFor(c),text=fallbackNarrative(facts),e=writerEvidence(facts);
 assert.match(text,/27 ± 1,41 °C/);assert.match(text,/26 °C em Parauapebas/);assert.match(text,/28 °C em Marabá/);
 assert.doesNotMatch(text,/DP espacial não disponível|margem de erro|Falta de informação|não são totais|contas agregadas/);
 assert.doesNotThrow(()=>validateNarrative({paragrafos:e.fatos.map(f=>({texto:f.texto,fatos:[f.id]}))},facts,e));
});
test('pedir mais variáveis mantém a ADA da conversa; citar município explicitamente muda o recorte',()=>{
 const history=[{role:'user',content:'Me dê informações do território da ADA pesquisa mineral'},{role:'assistant',content:'Resposta anterior.'}],question='Dê várias variáveis, não apenas o território';
 assert.equal(perimeterScopeFor(question,history,{}),'ada_pesquisa_mineral');assert.equal(perimeterPlan(question,history,{}).acao,'panorama');
 assert.equal(perimeterScopeFor('Fale de Marabá',history,{perimetro:'ada_pesquisa_mineral'}),null);
 assert.equal(scopeFor('Dê mais variáveis',[{role:'user',content:'Fale de Marabá'}]),'1504208');
 assert.equal(perimeterScopeFor('Dê mais variáveis dos dois municípios',history,{}),null);
});
test('API redige relatórios longos por dimensão e recupera só a parte que falhar, mantendo todo o relatório',async()=>{
 const c=fixture(42);let requests=[];
 const handler=createHandler({getCatalog:async()=>c,env:{GEMINI_API_KEY:'somente-teste'},fetchImpl:async(url,options)=>{
  const req=JSON.parse(options.body),input=JSON.parse(req.contents[0].parts[0].text);requests.push(req);
  const socio=input.fatos.some(f=>f.fiscal);
  if(socio)return Response.json({error:{message:'Serviço temporariamente indisponível',status:'UNAVAILABLE'}},{status:503});
  return Response.json({candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify({paragrafos:input.fatos.map(f=>({texto:f.texto,fatos:[f.id]}))})}]}}]});
 }}),res={setHeader(){},end(v){this.payload=JSON.parse(v);}};
 await handler({method:'POST',headers:{host:'localhost','content-type':'application/json'},body:{pergunta:'Compare os dois municípios',versao:c.versao,historico:[],contexto:{}}},res);
 assert.equal(res.statusCode,200);assert.equal(requests.length,3);assert.equal(res.payload.pesquisa_web,false);
 assert.match(res.payload.resposta,/5\.555,55 ± 6\.110,8/);assert.match(res.payload.resposta,/27 ± 1,41/);assert.match(res.payload.resposta,/Condição 41/i);
 assert(res.payload.resposta.indexOf('Quanto aos dados **socioeconômicos**')<res.payload.resposta.indexOf('Quanto aos dados **bioclimáticos**'));assert.doesNotMatch(res.payload.resposta,/^\*\*[^*]+\*\*$/m);
});
