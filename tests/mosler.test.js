import test from 'node:test';
import assert from 'node:assert/strict';
import {calcularMosler, padronizarNota} from '../site/assets/mosler.js';
import {loadCatalog} from '../api/assistente.js';
import {buildFacts} from '../server/assistente-core.js';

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
