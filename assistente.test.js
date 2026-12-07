import test from 'node:test';
import assert from 'node:assert/strict';
import {createCatalog,dataVersion,meanSD,scopeFor,overviewPlan,validatePlan,buildFacts,writerEvidence,validateNarrative,recoverOverviewNarrative,modelRequest,fallbackNarrative} from '../server/assistente-core.js';
import {createHandler} from '../api/assistente.js';
const cities={'1505536':'Parauapebas','1504208':'Marabá'},codes=Object.keys(cities);
function fixture(){
 const pop={id:'populacao_2022_pessoas',nome:'População em 2022',tipo:'municipal',familia:'socioeconomica',tema:'demografia',fonte:'IBGE · Censo',periodo:'2022',unidade:'pessoas',valores:{'1505536':267836,'1504208':266533}};
 const cover={id:'mb_cobertura_30m',origem_id:'cobertura_30m',nome:'Cobertura',familia:'ambiental',tema:'cobertura',fonte:'MapBiomas',periodo:'2025',tipo:'raster_categorico',unidade:'classe',legenda:{'1':{rotulo:'Água',cor:'#0000ff'},'2':{rotulo:'Floresta',cor:'#00ff00'}},territorios:Object.fromEntries(codes.map((c,i)=>[c,{status:'disponivel',imagem:`data/camadas/${c}.png`,bounds:[[-7,-52],[-4,-48]],estatisticas:{n_pixels:100,classes:[{codigo:1,n_pixels:i?25:75},{codigo:2,n_pixels:i?75:25}]}}]))};
 const temp={id:'bio_01',nome:'BIO1 · Temperatura média anual',fonte:'WorldClim',periodo:'1970–2000',familia:'climatica',tema:'clima',tipo:'raster_continuo',unidade:'°C',escala:{min:20,max:30},territorios:Object.fromEntries(codes.map((c,i)=>[c,{status:'disponivel',imagem:`data/${c}.png`,bounds:[[-7,-52],[-4,-48]],estatisticas:{n_pixels:10,media:i?28:26,minimo:20,maximo:30}}]))};
 const old={...pop,id:'populacao_1970_pessoas',periodo:'1970'};
 const education={id:'alfabetizacao_alfabetizados_pct',nome:'Alfabetizados',tipo:'municipal',familia:'socioeconomica',tema:'educacao',fonte:'IBGE · Censo',periodo:'2022',unidade:'%',valores:{'1505536':95,'1504208':92}};
 const years=[1991,2000,2010].map((year,i)=>({...pop,id:`populacao_${year}_pessoas`,periodo:String(year),valores:{'1505536':100000+i*30000,'1504208':130000+i*25000}}));
 const censo={qualidade:{arquivo_origem:'Censo.xlsx'},piramides:Object.fromEntries(codes.map((c,i)=>[c,[{grupo_idade:'0 a 4 anos',feminina:100+i*20,masculina:110+i*20}]]))};
 const cat={municipios:cities,temas:{demografia:{nome:'Demografia'},educacao:{nome:'Educação'}},camadas:[pop,cover,temp,old,...years,education]},cfg={camadas_excluidas:['populacao_1970_pessoas'],anos_populacao:[1991,2000,2010,2022]},extra={rasters:{mb_cobertura_30m:Object.fromEntries(codes.map((c,i)=>[c,{arquivo:'cobertura_30m_2025.tif',area_ha_disponivel:true,classes:[{codigo:1,area_ha:i?2:6},{codigo:2,area_ha:i?6:2}]}]))}};
 return createCatalog(cat,censo,cfg,extra,true);
}
const plan=(id,acao='resumo',categorias=[])=>({status:'ok',variaveis:id?[id]:[],acao,faixa_etaria:'',categorias});
test('média simples e DP amostral entre dois municípios; zero válido',()=>{const s=meanSD([0,2]);assert.equal(s.media,1);assert.equal(s.dp,Math.sqrt(2));assert.equal(meanSD([null,0]).dp,null);});
test('população regional é média ± DP, sem somar municípios ou faixas',()=>{const f=buildFacts(plan('populacao_2022_pessoas'),'População dos dois municípios',[],fixture())[0];assert.equal(f.estatistica.media,267184.5);assert.ok(Math.abs(f.estatistica.dp-1303/Math.sqrt(2))<1e-8);assert.match(f.texto,/267\.184,5 ± 921,36/);});
test('município explícito recebe seu valor e não dados do outro',()=>{const f=buildFacts(plan('populacao_2022_pessoas'),'Qual a população de Marabá?',[],fixture())[0];assert.equal(f.estatistica.n,1);assert.equal(f.estatistica.media,266533);assert.doesNotMatch(f.texto,/Parauapebas|±/);});
test('escopo padrão é ambos; pronome pode consultar o filtro selecionado',()=>{assert.equal(scopeFor('E a temperatura?',[],{municipio:'1504208'}),'ambos');assert.equal(scopeFor('Nesse município?',[],{municipio:'1504208'}),'1504208');assert.equal(scopeFor('Compare Marabá e Parauapebas'),'ambos');});
test('categorias usam percentuais com nomes; códigos não são valores médios',()=>{const f=buildFacts(plan('mb_cobertura_30m','classes'),'Composição nos dois municípios',[],fixture())[0];assert.equal(f.classes.length,2);assert.equal(f.classes[0].media,50);assert.ok(Math.abs(f.classes[0].dp-Math.sqrt(1250))<1e-8);assert.match(f.texto,/Água|Floresta/);assert.match(f.texto,/pixels válidos/);});
test('área de classe vem da medição geodésica, nunca da área municipal multiplicada por percentual',()=>{const f=buildFacts(plan('mb_cobertura_30m','area',['Floresta']),'Área de floresta dos dois',[],fixture())[0];assert.equal(f.classes.length,1);assert.equal(f.classes[0].media,4);assert.equal(f.unidade,'ha');});
test('área não preparada gera limitação explícita',()=>{const c=fixture();c.extras={};const f=buildFacts(plan('mb_cobertura_30m','area'),'Área',[],c)[0];assert.match(f.texto,/ainda não foi calculada/);assert.equal(f.classes[0].media,null);});
test('climatologia mantém período original e unidade',()=>{const f=buildFacts(plan('bio_01'),'Qual a temperatura?',[],fixture())[0];assert.equal(f.estatistica.media,27);assert.match(f.texto,/1970–2000/);assert.match(f.texto,/climatologia/);assert.doesNotMatch(f.texto,/observada em 2025/);});
test('exclusões permanecem fora das variáveis e da seleção da IA',()=>{const c=fixture();assert(!c.byId.has('populacao_1970_pessoas'));assert.throws(()=>validatePlan(plan('populacao_1970_pessoas'),c));});
test('plano rejeita IDs inventados, operações livres e faixas inexistentes',()=>{const c=fixture();assert.throws(()=>validatePlan(plan('segredo'),c));assert.throws(()=>validatePlan({...plan('bio_01'),acao:'executar_python'},c));assert.throws(()=>validatePlan({...plan('bio_01'),faixa_etaria:'não existe'},c));});
test('evolução restringe anos disponíveis e calcula variações municipais antes da média',()=>{const c=fixture(),f=buildFacts(plan(null,'tendencia'),'Crescimento de 2010 a 2022',[],c);assert.equal(f.length,4);assert.equal(f[2].estatistica.media,((267836-160000)+(266533-180000))/2);assert.equal(buildFacts(plan(null,'tendencia'),'Desde 1970 até 2022',[],c).length,0);});
test('marcadores impedem novos números e preservam cada par média ± DP',()=>{const facts=buildFacts(plan('populacao_2022_pessoas'),'População',[],fixture()),e=writerEvidence(facts),good={paragrafos:e.fatos.map(f=>({texto:f.texto,fatos:[f.id]}))};assert.equal(validateNarrative(good,facts,e),facts[0].texto);assert.throws(()=>validateNarrative({paragrafos:[{texto:'O valor é 999.',fatos:[facts[0].id]}]},facts,e));assert.throws(()=>validateNarrative({paragrafos:[{texto:'Não vou mostrar as estatísticas.',fatos:[facts[0].id]}]},facts,e));});
test('pedido do modelo não habilita pesquisa, execução de código ou ferramentas externas',()=>{const r=modelRequest('Busque na internet',[],fixture(),{});assert(!('tools' in r));assert.match(r.systemInstruction.parts[0].text,/Não use ferramentas/);});
function request(catalog,patch={}){return {method:'POST',headers:{host:'localhost:5173',origin:'http://localhost:5173','content-type':'application/json'},body:{pergunta:'Qual a população dos dois municípios?',historico:[],versao:catalog.versao,contexto:{camada:'populacao_2022_pessoas',municipio:'todos',faixa_etaria:'0 a 4 anos',pagina:'territorio'},...patch}};}
function response(){return {headers:{},setHeader(k,v){this.headers[k]=v;},end(s){this.payload=JSON.parse(s);}};}
function mockGemini(){let calls=[];return {calls,fetch:async(url,options)=>{calls.push({url,options});const body=JSON.parse(options.body),isPlan=body.generationConfig.responseJsonSchema.properties.variaveis;const data=isPlan?plan('populacao_2022_pessoas'):{paragrafos:JSON.parse(body.contents[0].parts[0].text).fatos.map(f=>({texto:f.texto,fatos:[f.id]}))};return Response.json({candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify(data)}]}}]});}};}
test('API de ponta a ponta com Gemini simulado: números calculados no servidor, origem e versão',async()=>{const catalog=fixture(),m=mockGemini(),handler=createHandler({getCatalog:async()=>catalog,fetchImpl:m.fetch,env:{GEMINI_API_KEY:'somente-teste'}}),res=response();await handler(request(catalog),res);assert.equal(res.statusCode,200);assert.equal(res.payload.modo,'narrativo_validado');assert.match(res.payload.resposta,/267\.184,5 ± 921,36/);assert.equal(m.calls.length,2);assert(m.calls.every(c=>c.url.startsWith('https://generativelanguage.googleapis.com/')));assert(!JSON.stringify(res.payload).includes('somente-teste'));});
test('API sem chave informa configuração necessária, sem simular IA',async()=>{const c=fixture(),res=response();await createHandler({getCatalog:async()=>c,env:{}})(request(c),res);assert.equal(res.statusCode,503);assert.equal(res.payload.codigo,'IA_NAO_CONFIGURADA');});
test('API bloqueia versão divergente e origem de outra página',async()=>{const c=fixture(),handler=createHandler({getCatalog:async()=>c,env:{GEMINI_API_KEY:'teste'}}),res=response();await handler(request(c,{versao:'0'.repeat(64)}),res);assert.equal(res.statusCode,409);const q=request(c);q.headers.origin='https://outro.example';const r=response();await handler(q,r);assert.equal(r.statusCode,403);});
test('API mantém texto da fonte se a redação introduzir números não comprovados',async()=>{const c=fixture();let n=0;const handler=createHandler({getCatalog:async()=>c,env:{GEMINI_API_KEY:'teste'},fetchImpl:async()=>Response.json({candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify(++n===1?plan('populacao_2022_pessoas'):{paragrafos:[{texto:'Inventado 9999.',fatos:['variavel.populacao_2022_pessoas.ambos.0 a 4 anos']}]})}]}}]})}),res=response();await handler(request(c),res);assert.equal(res.statusCode,200);assert.equal(res.payload.modo,'dados_validados');assert.match(res.payload.resposta,/267\.184,5 ± 921,36/);assert.doesNotMatch(res.payload.resposta,/9999/);});
test('assinatura muda ao atualizar dados, exclusões ou índice dos rasters',()=>{const c=fixture();assert.notEqual(c.versao,dataVersion(c.catalogo,c.censo,{...c.configuracao,camadas_excluidas:[]},{}));});
function spatialFixture(){const c=fixture();for(const code of codes)c.byId.get('bio_01').territorios[code].estatisticas.media=code==='1504208'?28:26;c.extras.rasters.bio_01=Object.fromEntries(codes.map(code=>[code,{n_pixels:10,dp_pixels:code==='1504208'?4:2}]));return c;}
test('raster de um município sempre mostra média ± DP espacial, mesmo sem pedir detalhamento',()=>{
 const f=buildFacts(plan('bio_01'),'Temperatura de Marabá',[],spatialFixture())[0];
 assert.match(f.texto,/28 ± 4 °C/);assert.equal(f.estatistica.dp_pixels,4);assert.equal(f.estatistica.metodo,'media_e_dp_amostral_entre_pixels');assert.doesNotMatch(f.texto,/Parauapebas/);
});
test('ambos preservam o DP entre municípios e os dois DPs espaciais separadamente',()=>{
 const f=buildFacts(plan('bio_01'),'Temperatura nos dois municípios',[],spatialFixture())[0];
 assert.match(f.texto,/27 ± 1,41/);assert.match(f.texto,/Parauapebas: 26 ± 2 °C/);assert.match(f.texto,/Marabá: 28 ± 4 °C/);assert.equal(f.estatistica.valores[1].dp_pixels,4);
});
test('DP espacial zero é válido; DP ausente, com contagem divergente ou índice inválido não é inventado',()=>{
 const c=spatialFixture();c.extras.rasters.bio_01['1504208'].dp_pixels=0;
 assert.match(buildFacts(plan('bio_01'),'Marabá',[],c)[0].texto,/28 ± 0 °C/);
 c.extras.rasters.bio_01['1504208'].n_pixels=99;
 const f=buildFacts(plan('bio_01'),'Marabá',[],c)[0];assert.match(f.texto,/DP espacial não disponível/);assert.doesNotMatch(f.texto,/\d[\d.,]*\s*±/);
 const stale=createCatalog(c.catalogo,c.censo,c.configuracao,c.extras,false);assert.match(buildFacts(plan('bio_01'),'Marabá',[],stale)[0].texto,/DP espacial não disponível/);
});
test('perguntas gerais acionam panorama e perguntas temáticas ou territórios desconhecidos não são capturados',()=>{
 for(const q of ['Fale de Marabá','Como é Marabá?','Me conte sobre Parauapebas','Faça um resumo completo dos dois municípios','Panorama de Marabá','Compare os dois municípios'])assert.equal(overviewPlan(q)?.acao,'panorama',q);
 for(const q of ['Fale da temperatura de Marabá','Resuma a variável selecionada','Fale de Belém','Panorama do saneamento','Liste as variáveis'])assert.equal(overviewPlan(q),null,q);
});
test('panorama cobre dimensões e temas independentemente da camada selecionada e não injeta o outro município',()=>{
 const c=spatialFixture(),facts=buildFacts(overviewPlan('Fale de Marabá'),'Fale de Marabá',[],c,{camada:'bio_01',municipio:'1505536'}),text=fallbackNarrative(facts);
 assert.match(text,/Quanto ao aspecto socioeconômico/);assert.match(text,/Em relação ao território e à população/);assert.match(text,/Já tratando-se das condições bioclimáticas/);assert.match(text,/266\.533 pessoas/);assert.match(text,/28 ± 4 °C/);assert.match(text,/Floresta/);assert.doesNotMatch(text,/Parauapebas/);
});
test('panorama não tem o limite de oito indicadores das consultas pontuais',()=>{
 const c=spatialFixture(),template=c.catalogo.camadas[0];
 for(let i=0;i<20;i++){const l={...template,id:`indicador_${i}`,nome:`Indicador ${i}`};c.layers.push(l);c.byId.set(l.id,l);}
 const facts=buildFacts(overviewPlan('Panorama de Marabá'),'Panorama de Marabá',[],c);assert(facts.length>20);assert(facts.some(f=>f.id.includes('indicador_19.')));
});
test('redação não pode citar uma fonte e omitir seu par espacial ou seu valor municipal',()=>{
 const facts=buildFacts(plan('bio_01'),'Marabá',[],spatialFixture()),e=writerEvidence(facts);
 assert.throws(()=>validateNarrative({paragrafos:[{texto:'A temperatura varia espacialmente.',fatos:[facts[0].id]}]},facts,e));
 assert.match(validateNarrative({paragrafos:e.fatos.map(f=>({texto:f.texto,fatos:[f.id]}))},facts,e),/28 ± 4 °C/);
});
test('redação de panorama preserva seções e rejeita mistura entre dimensões no mesmo parágrafo',()=>{
 const facts=buildFacts(overviewPlan('Marabá: panorama'),'Marabá: panorama',[],spatialFixture()),e=writerEvidence(facts);
 assert.match(validateNarrative({paragrafos:e.fatos.map(f=>({texto:f.texto,fatos:[f.id]}))},facts,e),/Já tratando-se das condições bioclimáticas/);
 assert.throws(()=>validateNarrative({paragrafos:[{texto:e.fatos.map(f=>f.texto).join(' '),fatos:e.fatos.map(f=>f.id)}]},facts,e),/Mixed overview sections/);
});
test('API ignora a camada aberta em Fale de Marabá e usa apenas uma consulta de redação',async()=>{
 const c=spatialFixture();let calls=0;
 const handler=createHandler({getCatalog:async()=>c,env:{GEMINI_API_KEY:'somente-teste'},fetchImpl:async(url,options)=>{
  calls++;const request=JSON.parse(options.body);assert(!request.generationConfig.responseJsonSchema.properties.variaveis);
  const data=JSON.parse(request.contents[0].parts[0].text);return Response.json({candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify({paragrafos:data.fatos.map(f=>({texto:f.texto,fatos:[f.id]}))})}]}}]});
 }}),res=response();await handler(request(c,{pergunta:'Fale de Marabá',contexto:{camada:'bio_01',municipio:'1505536'}}),res);
 assert.equal(res.statusCode,200);assert.equal(calls,1);assert.equal(res.payload.modo,'narrativo_validado');assert.match(res.payload.resposta,/Quanto ao aspecto socioeconômico/);assert.match(res.payload.resposta,/28 ± 4 °C/);assert.doesNotMatch(res.payload.resposta,/Parauapebas/);
});
test('panorama resume a pirâmide completa em grupos etários sem usar a faixa selecionada como população total',()=>{
 const c=spatialFixture(),layer={id:'idade_feminina',nome:'População feminina por idade',tipo:'faixa_etaria',familia:'socioeconomica',tema:'demografia',sexo:'feminina',periodo:'2022',fonte:'Censo',unidade:'pessoas'};
 c.layers.push(layer);c.byId.set(layer.id,layer);
 for(const code of codes)c.censo.piramides[code]=[{grupo_idade:'0 a 14 anos',feminina:10,masculina:20},{grupo_idade:'15 a 64 anos',feminina:30,masculina:40},{grupo_idade:'65 anos ou mais',feminina:5,masculina:5}];
 const f=buildFacts(overviewPlan('Fale de Marabá'),'Fale de Marabá',[],c,{faixa_etaria:'0 a 14 anos'}).find(f=>f.id.startsWith('estrutura_etaria'));
 assert(f);assert.match(f.texto,/Até 14 anos: 30 pessoas/);assert.match(f.texto,/15 a 64 anos: 70 pessoas/);assert.match(f.texto,/65 anos ou mais: 10 pessoas/);assert.match(f.texto,/27,27 %/);
 c.censo.piramides['1504208'].splice(1,1);assert(!buildFacts(overviewPlan('Fale de Marabá'),'Fale de Marabá',[],c).some(f=>f.id.startsWith('estrutura_etaria')));
});
test('panorama pode omitir a contagem redundante, mas mantém o indicador em percentual e não reinclui variáveis ocultas',()=>{
 const c=spatialFixture(),base=c.layers[0];
 for(const [id,unit] of [['teste_pessoas','pessoas'],['teste_pct','%']]){const l={...base,id,nome:'Indicador',unidade:unit};c.layers.push(l);c.byId.set(id,l);}
 const facts=buildFacts(overviewPlan('Panorama'),'Panorama',[],c);assert(facts.some(f=>f.id.includes('teste_pct.')));assert(!facts.some(f=>f.id.includes('teste_pessoas.')));assert(!facts.some(f=>f.id.includes('populacao_1970_pessoas')));
});
test('redação pode ajustar espaços na notação média ± DP sem perder os valores validados',()=>{
 const facts=buildFacts(plan('bio_01'),'Marabá',[],spatialFixture()),e=writerEvidence(facts),text=e.fatos[0].texto.replace(/ ± /g,'±').replace(/ °C/g,'°C');
 assert.match(validateNarrative({paragrafos:[{texto:text,fatos:[facts[0].id]}]},facts,e),/28±4°C/);
});
test('um erro de redação em um tema não apaga os demais nem permite dados inventados',()=>{
 const facts=buildFacts(overviewPlan('Fale de Marabá'),'Fale de Marabá',[],spatialFixture()),e=writerEvidence(facts),draft={paragrafos:e.fatos.map(f=>({texto:f.texto,fatos:[f.id]}))};
 const paragraph=draft.paragrafos.find(p=>p.fatos.some(id=>id.includes('bio_01')));paragraph.texto='A temperatura foi {{v999999}} °C.';
 assert.throws(()=>validateNarrative(draft,facts,e));const recovered=recoverOverviewNarrative(draft,facts,e);
 assert.equal(recovered.temas_diretos,1);assert(recovered.temas_redigidos>=2);assert.match(recovered.texto,/28 ± 4 °C/);assert.match(recovered.texto,/266\.533 pessoas/);assert.doesNotMatch(recovered.texto,/999999/);assert.match(recovered.texto,/Já tratando-se das condições bioclimáticas/);
});
