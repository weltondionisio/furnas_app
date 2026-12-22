import test from 'node:test';
import assert from 'node:assert/strict';
import {nivelER, calcularMosler, padronizarNota, avaliarTerritorio, mediana, medidaLocal, outrasFontes, recorteMosler} from '../site/assets/mosler.js';
import {createHandler,loadCatalog} from '../api/assistente.js';
import {buildFacts,fallbackNarrative} from '../server/assistente-core.js';

/** Reúne as estatísticas das ADAs e a configuração da mesma forma que o painel. */
async function carregarDados() {
  const catalogo = await loadCatalog();
  assert.ok(catalogo.perimetrosValidos);
  catalogo.configuracao.mosler.adas = catalogo.perimetros.estatisticas.perimetros;
  return catalogo;
}

test('Mosler exige seis notas válidas e calcula os limites da escala', () => {
  assert.equal(calcularMosler({F: 1}), null);
  assert.equal(calcularMosler({F: 1, S: 1, P: 1, E: 1, A: 1, V: 1}).indice, 2);
  assert.equal(calcularMosler({F: 5, S: 5, P: 5, E: 5, A: 5, V: 5}).indice, 1250);
  assert.deepEqual(calcularMosler({F: 5, S: 4, P: 3, E: 2, A: 3, V: 4}),
    {magnitude: 26, possibilidade: 12, indice: 312, classe: 'Baixo'});
});

test('Padronização mantém a direção do risco e os limites absolutos do indicador', () => {
  assert.equal(padronizarNota(100, 0, 100, true), 1);
  assert.equal(padronizarNota(80, 0, 100, true), 2);
  assert.equal(padronizarNota(0, 0, 100, true), 5);
  assert.equal(padronizarNota(null, 0, 100), null);
  assert.equal(padronizarNota(101, 0, 100), null);
});

test('A base municipal entra no mapa e no assistente com o percentual original', async () => {
  const catalogo=await carregarDados();
  const id='anatel_smp_202609__4g_moradores_pct';
  const camada=catalogo.byId.get(id);
  assert.deepEqual(Object.keys(camada.valores).sort(), ['1504208','1505536']);
  assert.equal(camada.unidade,'%');
  assert.equal(new Set(catalogo.layers.map(l=>l.familia)).size,7);
  const fatos=buildFacts({status:'ok',acao:'resumo',variaveis:[id]},'Cobertura 4G em Marabá',[],catalogo);
  assert.equal(fatos[0].estatistica.media,93.4096547895);
  assert.match(fatos[0].fonte,/MUNIC_Brasil_Anatel_Infraestrutura_2026/);
});

// Uma comparação de cobertura liga os indicadores e preserva os valores da fonte.
test('A comparação 4G é escrita em prosa por município mesmo sem o redator', async () => {
  const catalogo=await carregarDados();
  const ids=['area','domicilios','moradores'].map(chave=>'anatel_smp_202609__4g_'+chave+'_pct');
  const pergunta='Compare a cobertura 4G dos municípios';
  const plano={status:'ok',acao:'resumo',variaveis:ids,faixa_etaria:'',categorias:[]};
  const fatos=buildFacts(plano,pergunta,[],catalogo);
  const texto=fallbackNarrative(fatos);
  assert.match(texto,/setembro de 2026/);
  assert.match(texto,/97,02% dos moradores em Parauapebas e 93,41% em Marabá/);
  assert.match(texto,/Entre os domicílios.*Na área territorial/);
  assert.match(texto,/95,21 ± 2,55% dos moradores/);
  assert.doesNotMatch(texto+fatos.map(f=>f.texto).join(' '),/universo da tabela|percentual agregado/i);
  let chamadas=0;
  const handler=createHandler({getCatalog:async()=>catalogo,env:{GEMINI_API_KEY:'somente-teste'},fetchImpl:async()=>{
    chamadas++;
    return Response.json({candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify(plano)}]}}]});
  }});
  const resposta={setHeader(){},end(v){this.payload=JSON.parse(v);}};
  await handler({method:'POST',headers:{host:'localhost','content-type':'application/json'},
    body:{pergunta,versao:catalogo.versao,historico:[],contexto:{}}},resposta);
  assert.equal(chamadas,0);
  assert.equal(resposta.statusCode,200);
  assert.equal(resposta.payload.resposta,texto);
});

test('Zero constatado permanece disponível e preenchimento marcado como ausente fica fora da síntese', async () => {
  const {camadaVisivel}=await import('../site/assets/disponibilidade.js');
  const catalogo=await carregarDados();
  const id='anatel_backhaul_2026__prestadoras_cabo';
  const cabo=catalogo.byId.get(id);
  assert.deepEqual(cabo.valores,{'1504208':0,'1505536':0});
  assert.equal(cabo.unidade,'prestadoras');

  const area={...cabo,disponibilidade_app:{'1504208':{status:'sem_informacao'}}};
  const plano={status:'ok',acao:'resumo',variaveis:[id],categorias:[]};
  catalogo.byId.set(id,area);
  const fatos=buildFacts(plano,'Compare os municípios',[],catalogo);
  assert.equal(fatos[0].estatistica.n,1);
  assert.deepEqual(fatos[0].estatistica.valores.map(item=>item.valor),[0,null]);
  assert.match(fallbackNarrative(fatos),/Sem dados para Marabá/);

  area.disponibilidade_app['1505536']={status:'sem_informacao'};
  assert.equal(camadaVisivel(area,catalogo.codes,catalogo.censo),false);
});

test('A triagem por setor abrange nove cenários e o recorte individual',async()=>{
  const {byId,configuracao}=await carregarDados();
  const resultados=avaliarTerritorio(byId,configuracao.mosler);
  assert.deepEqual(resultados.map(r=>r.risco.indice),[675,270,450,800,400,300,135,148,625,320,180,480,360,540,675,40,444,460]);
  assert.deepEqual(resultados[0].notas,{F:5,S:5,P:4,E:5,A:5,V:3});
  for(const codigo of ['1504208','1505536']){
    assert.deepEqual(avaliarTerritorio(byId,configuracao.mosler,codigo),resultados.filter(r=>r.codigo===codigo));
  }
  assert.deepEqual(avaliarTerritorio(byId,configuracao.mosler,'outro'),[]);
});

test('Cada ausência invalida apenas os cenários que dependem dela',async()=>{
  const {byId,configuracao}=await carregarDados();
  const config=configuracao.mosler;
  config.municipios['1504208']['184']=null;
  byId.get('mb_mes_fogo').territorios['1505536'].status='sem_pixels_validos';
  assert.deepEqual(avaliarTerritorio(byId,config).map(r=>r.risco?.indice??null),[675,null,450,800,400,300,135,148,625,null,180,480,360,540,675,40,444,460]);
  byId.delete('anatel_rod_est__malha_referencia_km');
  assert.deepEqual(avaliarTerritorio(byId,config).filter(r=>r.risco).map(r=>r.id),['mineracao','vegetacao','mineracao','vegetacao']);
  assert.ok(avaliarTerritorio(byId,undefined).every(r=>r.risco===null));
});

test('As notas reagem à cobertura, preservam zero e rejeitam denominadores inválidos',async()=>{
  const {byId,configuracao}=await carregarDados();
  const municipio='1505536';
  for(const rede of ['fed','est'])byId.get('anatel_rod_'+rede+'_lote_202609__4g_km_sinal').valores[municipio]=0;
  const [cheia]=avaliarTerritorio(byId,configuracao.mosler,municipio);
  assert.equal(cheia.notas.V,4);
  assert.equal(cheia.risco.indice,900);
  byId.get('caged_2025__total__admissoes').valores[municipio]=0;
  assert.deepEqual(avaliarTerritorio(byId,configuracao.mosler,municipio).filter(r=>r.risco).map(r=>r.id),['vegetacao']);
});

test('A API informa o mesmo ER do painel para o cenário e o município solicitados',async()=>{
  const catalogo=await carregarDados();
  const handler=createHandler({getCatalog:async()=>catalogo,env:{}});
  const resposta={setHeader(){},end(v){this.payload=JSON.parse(v);}};
  await handler({method:'POST',headers:{host:'localhost','content-type':'application/json'},
    body:{pergunta:'Qual o Mosler de queimadas em Marabá?',versao:catalogo.versao}},resposta);
  assert.equal(resposta.statusCode,200);
  assert.match(resposta.payload.resposta,/180 pontos/);
  assert.doesNotMatch(resposta.payload.resposta,/Parauapebas|320 pontos/);
  assert.equal(resposta.payload.fatos.length,1);
});

test('A escala de risco mantém os cinco intervalos e rejeita valores externos',()=>{
  assert.deepEqual([1,2,250,251,500,501,750,751,1000,1001,1250,1251].map(nivelER),
    [0,1,1,2,2,3,3,4,4,5,5,0]);
});

test('Ausências nos novos cenários não afetam cheias, queimadas ou o outro município',async()=>{
  const {byId,configuracao}=await carregarDados();
  const municipio=configuracao.mosler.municipios['1504208'];
  municipio['05']=null;
  municipio['204']=null;
  municipio.populacao=null;
  const dados=avaliarTerritorio(byId,configuracao.mosler);
  assert.deepEqual(dados.filter(r=>!r.risco).map(r=>r.id),['encostas','seca','transito','violencia','mineracao']);
});

test('A mediana aceita zero, ignora sigilo e só usa a referência da variável quando necessário', () => {
  assert.equal(mediana([null,'X',0,1,8,100]),4.5);
  assert.equal(mediana([null,0,'X']),0);
  assert.equal(mediana(['X',null]),null);
  assert.equal(outrasFontes({V00001:0,V00111:0}),null);
  assert.equal(outrasFontes({V00001:3,V00111:4}),null);
  assert.equal(outrasFontes({V00001:20,V00111:'X'}),null);
  const setores=[{V00001:20,V00111:0},{V00001:100,V00111:100}];
  const m=medidaLocal({setores},outrasFontes,()=>90);
  assert.equal(m.valor,50);
  assert.equal(m.n,2);
  assert.equal(medidaLocal({setores:[]},outrasFontes,()=>[15,20,95]).valor,20);
});

test('As duas ADAs identificam os setores corretos e cada município conserva sua população', async () => {
  const {byId,configuracao:{mosler}}=await carregarDados();
  assert.deepEqual(mosler.territorio.referencia,{n:136,cortes:[69,130,254,470]});
  for(const area of ['ada_lp_eia_rima','ada_pesquisa_mineral']){
    for(const [municipio,setor,populacao] of [['1504208','150420805000640',567],['1505536','150553605000475',1013]]){
      const itens=avaliarTerritorio(byId,mosler,municipio,area);
      assert.equal(itens.length,9);
      for(const r of itens){
        assert.deepEqual(r.setores,[setor]);
        assert.ok(r.risco);
        if(r.id==='mineracao')assert.match(r.evidencias.E.texto,/por habitante/);
        else assert.equal(r.evidencias.E.valor,populacao);
      }
      assert.equal(itens.find(r=>r.id==='seca').evidencias.P.valor,100);
    }
  }
  assert.deepEqual(avaliarTerritorio(byId,mosler,'todos','inválido'),[]);
});

test('O recorte, a mediana e a pontuação precedem o cálculo de cada cenário', async () => {
  const {byId,configuracao:{mosler}}=await carregarDados();
  const setores=mosler.territorio.setores;
  setores['150420805000641']={areas:['ada_lp_eia_rima'],V0001:0,V00001:50,V00111:50,bio_12:1500,bio_17:250};
  const [cheias,,,seca]=avaliarTerritorio(byId,mosler,'1504208');
  assert.equal(cheias.evidencias.E.valor,283.5);
  assert.equal(cheias.notas.E,4);
  assert.equal(seca.evidencias.P.valor,50);
  assert.equal(seca.notas.P,3);
  assert.equal(seca.notas.A,3);
  assert.equal(recorteMosler(mosler,'1504208','ada_pesquisa_mineral').setores.length,1);
  assert.equal(avaliarTerritorio(byId,mosler,'1505536')[3].risco.indice,800);
});

test('O cálculo substitui apenas as medidas protegidas pelas medianas municipais correspondentes', async () => {
  const {byId,configuracao:{mosler}}=await carregarDados();
  const setor=mosler.territorio.setores['150420805000640'];
  Object.assign(setor,{V0001:null,V00111:'X',bio_12:null,mesesFogo:1});
  mosler.territorio.municipios['1504208'].outrasFontes=30;
  const [cheias,fogo,,seca]=avaliarTerritorio(byId,mosler,'1504208');
  assert.equal(cheias.evidencias.E.valor,196);
  assert.equal(fogo.notas.A,1);
  assert.equal(seca.evidencias.P.valor,30);
  assert.match(seca.evidencias.A.texto,/1.835 mm .referência municipal.*108 mm .mediana setorial/);
});

test('O assistente segue a seleção de município e ADA e reconhece o pedido de comparação',async()=>{
  const c=await carregarDados();
  const handler=createHandler({getCatalog:async()=>c,env:{}});
  const resposta={setHeader(){},end(v){this.payload=JSON.parse(v);}};
  for(const [pergunta,n] of [['Mosler de seca na ADA',1],['Compare o Mosler de seca nos municípios',2]]){
    await handler({method:'POST',headers:{host:'localhost','content-type':'application/json'},
      body:{pergunta,versao:c.versao,contexto:{municipio:'1505536',perimetro:'ada_pesquisa_mineral'}}},resposta);
    assert.equal(resposta.payload.fatos.length,n);
    assert.match(resposta.payload.resposta,/800 pontos/);
    assert.match(resposta.payload.fatos[0].links[0].href,/perimetro=ada_pesquisa_mineral/);
    if(n===1)assert.doesNotMatch(resposta.payload.resposta,/Marabá/);
    else assert.match(resposta.payload.resposta,/360 pontos/);
  }
});

test('Cada cenário novo usa seu próprio recorte e aceita cobertura zero como observação', async () => {
  const {byId,configuracao:{mosler}}=await carregarDados();
  const calcular=area=>avaliarTerritorio(byId,mosler,'1505536',area).slice(-3);
  const [m,v,c]=calcular();
  assert.deepEqual(m.notas,{F:4,S:5,P:5,E:5,A:3,V:1});
  assert.equal(v.evidencias.F.valor,100*18620/40124);
  assert.equal(calcular('ada_pesquisa_mineral')[1].evidencias.F.valor,100*20643/42879);
  assert.equal(c.evidencias.A.valor,8.192919);
  mosler.cenarios.sinal4g['150553605000475']=0;
  assert.equal(calcular()[2].notas.A,5);
  mosler.cenarios.sinal4g['150553605000475']=null;
  assert.equal(calcular()[2].evidencias.A.valor,byId.get('anatel_smp_202609__4g_area_pct').valores['1505536']);
  byId.delete('cfem_2025__distribuida_produtor_brl');
  assert.equal(calcular()[0].risco,null);
  assert.ok(calcular()[1].risco);
  delete mosler.adas;
  assert.equal(calcular()[1].risco,null);
  assert.ok(calcular()[2].risco);
});

test('O assistente responde sobre os três cenários com os valores do painel',async()=>{
  const c=await loadCatalog();
  const handler=createHandler({getCatalog:async()=>c,env:{}});
  const resposta={setHeader(){},end(v){this.payload=JSON.parse(v);}};
  for (const [tema,indice] of [['dependência econômica da mineração',40],['supressão de vegetação e perda de biodiversidade',444],['comunicação das equipes e conectividade operacional',460]]){
    await handler({method:'POST',headers:{host:'localhost','content-type':'application/json'},
      body:{pergunta:'Qual o risco de '+tema+' em Marabá?',versao:c.versao}},resposta);
    assert.equal(resposta.statusCode,200);
    assert.equal(resposta.payload.fatos.length,1);
    assert.ok(resposta.payload.resposta.includes(indice+' pontos'));
  }
});
