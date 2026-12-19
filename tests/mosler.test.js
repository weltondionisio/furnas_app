import test from 'node:test';
import assert from 'node:assert/strict';
import {calcularMosler, padronizarNota, referencia4G} from '../site/assets/mosler.js';
import {createHandler,loadCatalog} from '../api/assistente.js';
import {buildFacts,fallbackNarrative} from '../server/assistente-core.js';

test('Mosler exige seis notas válidas e calcula os limites da escala', () => {
  assert.equal(calcularMosler({F: 1}), null);
  assert.equal(calcularMosler({F: 1, S: 1, P: 1, E: 1, A: 1, V: 1}).indice, 2);
  assert.equal(calcularMosler({F: 5, S: 5, P: 5, E: 5, A: 5, V: 5}).indice, 1250);
  assert.deepEqual(calcularMosler({F: 5, S: 4, P: 3, E: 2, A: 3, V: 4}),
    {magnitude: 26, possibilidade: 12, indice: 312, classe: 'Pequeno'});
});

test('Padronização mantém a direção do risco e os limites absolutos do indicador', () => {
  assert.equal(padronizarNota(100, 0, 100, true), 1);
  assert.equal(padronizarNota(80, 0, 100, true), 2);
  assert.equal(padronizarNota(0, 0, 100, true), 5);
  assert.equal(padronizarNota(null, 0, 100), null);
  assert.equal(padronizarNota(101, 0, 100), null);
});

test('A base municipal entra no mapa e no assistente com o percentual original', async () => {
  const catalogo=await loadCatalog();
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
  const catalogo=await loadCatalog();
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
  const catalogo=await loadCatalog();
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

test('Referência 4G conjunta preserva os valores municipais e usa a maior nota disponível para ambos', () => {
  const camada = {tipo:'municipal',valores:{1505536:95,1504208:60}};
  assert.deepEqual(referencia4G(camada,'todos'),{
    municipios:[{codigo:'1505536',valor:95,nota:1},{codigo:'1504208',valor:60,nota:3}],nota:3
  });
  assert.equal(referencia4G(camada,'1505536').nota,1);
  camada.disponibilidade_app={1504208:{status:'sem_informacao'}};
  assert.equal(referencia4G(camada,'todos').nota,null);
});
