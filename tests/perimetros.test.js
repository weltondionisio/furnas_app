import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdtemp,rm,copyFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {perimeterScopeFor,perimeterPlan,PERIMETROS} from '../site/assets/perimetros.js';
import {validRasterStat} from '../server/assistente-perimetros.js';
import {createCatalog,dataVersion,buildFacts,validatePlan,writerEvidence,validateNarrative,fallbackNarrative,modelRequest} from '../server/assistente-core.js';
import {createHandler,loadCatalog} from '../api/assistente.js';
import {integrarCatalogo} from '../site/assets/dimensoes.js';
const areaRaw=await readFile(new URL('../site/data/areas_furnas.geojson',import.meta.url),'utf8'),areas=JSON.parse(areaRaw);
const ids=Object.keys(PERIMETROS),codes=['1505536','1504208'];
const plan=(id,acao='resumo',categorias=[])=>({status:'ok',variaveis:id?[id]:[],acao,faixa_etaria:'',categorias});
function data(){
 const territory=Object.fromEntries(codes.map(c=>[c,{status:'disponivel',imagem:`data/${c}.png`,bounds:[[-7,-52],[-4,-48]],estatisticas:{n_pixels:100,media:99,minimo:90,maximo:110,classes:[{codigo:3,n_pixels:50},{codigo:33,n_pixels:50}]}}]));
 const temp={id:'bio_01',nome:'BIO1 · Temperatura média anual',fonte:'WorldClim',periodo:'1970–2000',familia:'climatica',tema:'clima',tipo:'raster_continuo',unidade:'°C',escala:{min:90,max:110},territorios:territory};
 const cover={id:'mb_cobertura_30m',nome:'Cobertura e uso',fonte:'MapBiomas',periodo:'2025',familia:'ambiental',tema:'cobertura',tipo:'raster_categorico',unidade:'classe',legenda:{3:{rotulo:'Formação Florestal',cor:'#119900'},33:{rotulo:'Rio, lago e oceano',cor:'#0000aa'}},territorios:territory};
 const pop={id:'populacao_2022_pessoas',nome:'População 2022',tipo:'municipal',familia:'demografica',tema:'demografia',periodo:'2022',unidade:'pessoas',valores:{'1505536':267836,'1504208':266533}};
 const fiscal={...pop,id:'finbra_total',nome:'Receitas fiscais',tema:'fiscal',familia:'socioeconomica',unidade:'R$ nominais',periodo:'2025',valores:{'1505536':100000000,'1504208':200000000}};
 const cat={municipios:{'1505536':'Parauapebas','1504208':'Marabá'},temas:{clima:{nome:'Clima'},cobertura:{nome:'Cobertura'},demografia:{nome:'Demografia'},fiscal:{nome:'Receitas'}},camadas:[temp,cover,pop,fiscal]};
 const stats={versao:1,perimetros:Object.fromEntries(ids.map((id,i)=>[id,{area_geodesica_ha:3800+i*200,rasters:{
  bio_01:{status:'ok',n_pixels:4,media:24+i,dp_pixels:1+i,minimo:22,maximo:29,area_valida_ha:4},
  mb_cobertura_30m:{status:'ok',n_pixels:10,area_valida_ha:1,classes:[{codigo:3,rotulo:'Formação Florestal',n_pixels:7,percentual:70,area_ha:.7},{codigo:33,rotulo:'Rio, lago e oceano',n_pixels:3,percentual:30,area_ha:.3}]}
 }}]))};
 return {cat,stats,censo:{piramides:{}},cfg:{camadas_excluidas:[]}};
}
function fixture(valid=true){const {cat,stats,censo,cfg}=data();return createCatalog(cat,censo,cfg,{},false,{}, {areas,estatisticas:stats},valid);}
test('reconhece as duas ADAs em português e espanhol sem transformar consultas municipais em consultas de ADA',()=>{
 for(const q of ['Fale da ADA da pesquisa mineral','Temperatura no perímetro de pesquisa','Resumen de la ADA de investigación mineral'])assert.equal(perimeterScopeFor(q),ids[0]);
 for(const q of ['Qual a floresta na ADA da LP?','Datos del perímetro EIA/RIMA','Resumen de la licencia previa'])assert.equal(perimeterScopeFor(q),ids[1]);
 for(const q of ['Compare as duas ADAs','Precipitação nos dois perímetros','Pesquisa mineral versus LP'])assert.equal(perimeterScopeFor(q),'ambas_adas');
 for(const q of ['Fale de Marabá','Área florestal em Parauapebas','E a temperatura?'])assert.equal(perimeterScopeFor(q,[],{perimetro:ids[0]}),null);
});
test('seleção ou referência anterior resolve nesta ADA; sem referência pede esclarecimento',()=>{
 assert.equal(perimeterScopeFor('Qual a temperatura nesta ADA?'),'especificar_ada');
 assert.equal(perimeterScopeFor('Qual a temperatura nesta ADA?',[],{perimetro:ids[1]}),ids[1]);
 assert.equal(perimeterScopeFor('E a floresta nesse perímetro?',[{role:'user',content:'Fale da ADA da pesquisa mineral'}]),ids[0]);
 assert.match(fallbackNarrative(buildFacts(plan('bio_01'),'Qual a temperatura nesta ADA?',[],fixture())),/Você quer consultar/);
});
test('perguntas gerais por ADA ignoram a camada selecionada; perguntas de variável continuam específicas',()=>{
 for(const q of ['Fale da ADA da pesquisa mineral','Resumo da LP EIA/RIMA','Compare as duas ADAs','Resumen de la ADA de investigación mineral'])assert.equal(validatePlan(perimeterPlan(q),fixture()).acao,'panorama');
 for(const q of ['Qual a temperatura na ADA pesquisa mineral?','Área de floresta na ADA LP'])assert.equal(perimeterPlan(q),null);
 assert.equal(perimeterPlan('Qual a área da ADA da LP?').acao,'perimetro');
 const facts=buildFacts(perimeterPlan('Fale da ADA da pesquisa mineral'),'Fale da ADA da pesquisa mineral',[],fixture(),{camada:'populacao_2022_pessoas'});
 const text=fallbackNarrative(facts);assert.match(text,/24 ± 1 °C/);assert.match(text,/Formação Florestal/);assert.doesNotMatch(text,/267\.836|266\.533|99 ±|População 2022/);
 assert.doesNotMatch(text,/contagem de população|Cobertura socioeconômica|Quanto aos dados \*\*socioeconômicos|Falta de informação|Nos rasters contínuos/);
 assert.match(fallbackNarrative(buildFacts(plan(null,'metodo'),'Qual o método na ADA da pesquisa mineral?',[],fixture())),/pixels válidos cujos centros estão dentro do polígono/);
});
test('uma ADA usa sua média e DP dos pixels nativos, preservando período e climatologia',()=>{
 const f=buildFacts(plan('bio_01'),'Temperatura da ADA pesquisa mineral',[],fixture())[0];
 assert.match(f.texto,/24 ± 1 °C/);assert.match(f.texto,/1970–2000/);assert.match(f.texto,/climatologia/i);assert.equal(f.estatistica.perimetros[0].n_pixels,4);
 assert.doesNotMatch(f.texto,/99|Marabá:|Parauapebas:/);
 const e=writerEvidence([f]);assert.match(validateNarrative({paragrafos:e.fatos.map(f=>({texto:f.texto,fatos:[f.id]}))},[f],e),/24 ± 1 °C/);
 assert.throws(()=>validateNarrative({paragrafos:[{texto:'Temperatura agradável.',fatos:[f.id]}]},[f],e));
});
test('comparação conserva as duas distribuições e avisa sobre a sobreposição, sem calcular média conjunta',()=>{
 const facts=buildFacts(plan('bio_01'),'Temperatura nas duas ADAs',[],fixture()),text=fallbackNarrative(facts);
 assert.match(text,/24 ± 1 °C/);assert.match(text,/25 ± 2 °C/);assert.match(text,/se sobrepõem/);assert.doesNotMatch(text,/24,5 ±/);
 assert.deepEqual(facts[1].estatistica.perimetros.map(v=>v.id),ids);assert(!Object.hasOwn(facts[1].estatistica,'media'));
});
test('classes de uma ADA usam nomes, percentuais de pixels e hectares medidos; não médias dos códigos',()=>{
 const facts=buildFacts(plan('mb_cobertura_30m','area',['Formação Florestal']),'Área florestal na ADA LP',[],fixture());
 assert.match(facts[0].texto,/Formação Florestal: 70% dos pixels válidos; 0,7 ha estimados/);
 assert.equal(facts[0].estatistica.perimetros[0].classes.length,1);assert(!Object.hasOwn(facts[0].estatistica,'media'));
 assert.match(facts[0].links[0].href,/perimetro=ada_lp_eia_rima/);
});
test('sem pixels, DP de pixel único, índice inválido e estatística incoerente têm limites explícitos',()=>{
 const c=fixture(),s=c.perimetros.estatisticas.perimetros[ids[0]].rasters;
 s.bio_01={status:'sem_pixels_validos',n_pixels:0};
 assert.match(buildFacts(plan('bio_01'),'Temperatura da ADA pesquisa mineral',[],c)[0].texto,/não há pixels válidos/);
 assert.match(buildFacts(plan('bio_01'),'Temperatura da ADA pesquisa mineral',[],fixture(false))[0].texto,/ainda não foram preparadas ou estão desatualizadas/);
 s.bio_01={status:'ok',n_pixels:1,media:24,dp_pixels:null,minimo:24,maximo:24,area_valida_ha:1};
 assert.match(buildFacts(plan('bio_01'),'Temperatura da ADA pesquisa mineral',[],c)[0].texto,/DP indisponível/);
 s.bio_01.dp_pixels=0;assert(!validRasterStat(s.bio_01,c.byId.get('bio_01')));
 s.mb_cobertura_30m.classes[0].percentual=100;assert(!validRasterStat(s.mb_cobertura_30m,c.byId.get('mb_cobertura_30m')));
});
test('panorama omite camadas sem estatística e conserva zeros válidos; consulta específica informa a disponibilidade',()=>{
 const c=fixture(),s=c.perimetros.estatisticas.perimetros[ids[0]].rasters;
 s.mb_cobertura_30m={status:'sem_pixels_validos',n_pixels:0};
 s.bio_01={status:'ok',n_pixels:1,media:0,dp_pixels:null,minimo:0,maximo:0,area_valida_ha:1};
 const q='Fale da ADA da pesquisa mineral',facts=buildFacts(perimeterPlan(q),q,[],c),text=fallbackNarrative(facts);
 assert.equal(facts.length,2);assert.match(text,/média de 0 °C/);assert.doesNotMatch(text,/Formação Florestal|DP indisponível|sem pixels|não há|FINBRA|±/i);
 const evidence=writerEvidence(facts);assert.doesNotThrow(()=>validateNarrative({paragrafos:evidence.fatos.map(f=>({texto:f.texto,fatos:[f.id]}))},facts,evidence));
 const focused=buildFacts(plan('mb_cobertura_30m'),'Qual a cobertura na ADA da pesquisa mineral?',[],c);
 assert.match(fallbackNarrative(focused),/não há pixels válidos/);assert.equal(focused[0].estatistica.perimetros[0].status,'sem_pixels_validos');
});
test('comparação parcial identifica a ADA com dados sem atribuir seus valores ao outro perímetro',()=>{
 const c=fixture();c.perimetros.estatisticas.perimetros[ids[0]].rasters.bio_01={status:'sem_pixels_validos',n_pixels:0};
 c.perimetros.estatisticas.perimetros[ids[0]].rasters.mb_cobertura_30m={status:'sem_pixels_validos',n_pixels:0};
 const q='Compare as duas ADAs',facts=buildFacts(perimeterPlan(q),q,[],c),text=fallbackNarrative(facts),raster=facts.filter(f=>f.estatistica);
 assert(raster.every(f=>f.estatistica.perimetros.length===1&&f.estatistica.perimetros[0].id===ids[1]));
 assert.match(text,/25 ± 2 °C no interior da ADA da LP proposta/);assert.match(text,/Na ADA da LP proposta.*a composição dos pixels válidos/s);
 assert.doesNotMatch(text,/24 ± 1|não há estatística|falta de informação/i);
});
test('Censo, FINBRA e interseção município × ADA não são substituídos por valores municipais',()=>{
 for(const id of ['populacao_2022_pessoas','finbra_total']){
  const text=fallbackNarrative(buildFacts(plan(id),`${id} dentro da ADA LP`,[],fixture()));assert.match(text,/agregados|por município/);assert.doesNotMatch(text,/267\.836|100\.000\.000/);
 }
 assert.match(fallbackNarrative(buildFacts(plan('bio_01'),'Temperatura apenas na parte da ADA pesquisa mineral dentro de Marabá',[],fixture())),/interseção/);
 const missing=buildFacts({status:'sem_dados',variaveis:[],acao:'resumo',faixa_etaria:'',categorias:[]},'Risco na ADA LP',[],fixture());assert.match(missing[0].texto,/não está calculada/);
});
test('planner descreve o escopo por ADA sem habilitar ferramentas ou pesquisa externa',()=>{
 const r=modelRequest('Temperatura na ADA LP',[],fixture(),{}),input=JSON.parse(r.contents[0].parts[0].text);
 assert.equal(input.escopo,ids[1]);assert(!('tools' in r));assert.match(r.systemInstruction.parts[0].text,/não médias municipais/);
});
test('assinatura cobre catálogo bruto e geometria; mudar limites ou catálogo invalida o índice por ADA sem invalidar indevidamente o índice municipal',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'furnas-ada-'));
 try{
  const {cat,stats,censo,cfg}=data(),raw=JSON.stringify(cat),extra={catalogo_sha256:createHash('sha256').update(raw).digest('hex'),rasters:{preservado:true}};
  stats.catalogo_sha256=extra.catalogo_sha256;stats.areas_sha256=createHash('sha256').update(areaRaw).digest('hex');
  for(const [name,value] of Object.entries({'catalogo.json':raw,'censo.json':JSON.stringify(censo),'configuracao_app.json':JSON.stringify(cfg),'assistente_extra.json':JSON.stringify(extra),'areas_furnas.geojson':areaRaw,'estatisticas_adas.json':JSON.stringify(stats)}))await writeFile(join(dir,name),value);
  let c=await loadCatalog(dir);assert.equal(c.perimetrosValidos,true);assert.equal(c.extraValido,true);
  const browser=dataVersion(integrarCatalogo(cat),censo,cfg,extra,{areas,estatisticas:stats});assert.equal(c.versao,browser);
  const changed=structuredClone(areas);changed.features[0].properties.observacao+=' Atualizada.';
  await writeFile(join(dir,'areas_furnas.geojson'),JSON.stringify(changed));c=await loadCatalog(dir);assert.equal(c.perimetrosValidos,false);assert.equal(c.extraValido,true);assert.notEqual(c.versao,browser);
  await writeFile(join(dir,'areas_furnas.geojson'),areaRaw);await writeFile(join(dir,'catalogo.json'),raw+'\n');c=await loadCatalog(dir);assert.equal(c.perimetrosValidos,false);assert.equal(c.extraValido,false);
  await rm(join(dir,'estatisticas_adas.json'));c=await loadCatalog(dir);assert.equal(c.perimetrosValidos,false);assert.match(fallbackNarrative(buildFacts(plan('bio_01'),'Temperatura na ADA LP',[],c)),/desatualizadas/);
 }finally{await rm(dir,{recursive:true,force:true});}
});
test('API aceita contexto ADA válido, mantém a resposta no perímetro e rejeita ID desconhecido',async()=>{
 const c=fixture(),handler=createHandler({getCatalog:async()=>c,env:{GEMINI_API_KEY:'somente-teste'},fetchImpl:async(url,options)=>{
  const r=JSON.parse(options.body),input=JSON.parse(r.contents[0].parts[0].text),answer=r.generationConfig.responseJsonSchema.properties.variaveis?plan('bio_01'):{paragrafos:input.fatos.map(f=>({texto:f.texto,fatos:[f.id]}))};
  return Response.json({candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify(answer)}]}}]});
 }});
 const req={method:'POST',headers:{host:'localhost','content-type':'application/json'},body:{pergunta:'Qual a temperatura nesta ADA?',historico:[],versao:c.versao,contexto:{perimetro:ids[1]}}};
 const res=()=>({setHeader(){},end(v){this.payload=JSON.parse(v);}}),r=res();await handler(req,r);
 assert.equal(r.statusCode,200);assert.equal(r.payload.escopo,ids[1]);assert.equal(r.payload.pesquisa_web,false);assert.match(r.payload.resposta,/25 ± 2 °C/);
 const invalid=res();await handler({...req,body:{...req.body,contexto:{perimetro:'outra'}}},invalid);assert.equal(invalid.statusCode,400);
});
test('configuração da função Vercel inclui os arquivos JSON e GeoJSON necessários à validação das ADAs',async()=>{
 const config=JSON.parse(await readFile(new URL('../vercel.json',import.meta.url),'utf8'));
 assert.equal(config.framework,null);assert.equal(config.functions['api/assistente.js'].includeFiles,'site/data/*json');
});
