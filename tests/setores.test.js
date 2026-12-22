import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {escalaSetores, tabelaSetores} from '../site/assets/setores.js';

const arquivo = new URL('../site/data/setores_2022.geojson.gz', import.meta.url);
const {features, campos, fontes} = JSON.parse(gunzipSync(readFileSync(arquivo)));
const indice = id => campos.findIndex(c => c.id === id);

test('Os códigos dos setores são únicos e reproduzem o total municipal do Censo', () => {
  assert.equal(new Set(features.map(f => f.id)).size, 986);
  assert.equal(features.length, 986);
  for (const [prefixo,n,populacao] of [['1504208',525,266533],['1505536',461,267836]]) {
    const grupo = features.filter(f => f.id.startsWith(prefixo));
    assert.equal(grupo.length, n);
    assert.equal(grupo.reduce((s,f) => s + f.properties.valores[indice('V0001')], 0), populacao);
  }
});

test('Geometria, valores e dicionário pertencem à mesma malha', () => {
  assert.equal(fontes.length, 6);
  assert.equal(new Set(campos.map(c => c.tema)).size, 8);
  assert.equal(new Set(campos.map(c => c.id)).size, 54);
  for (const f of features) {
    assert.match(f.id, /^\d{15}$/);
    assert.ok(['Polygon','MultiPolygon'].includes(f.geometry.type));
    assert.ok(f.geometry.coordinates.length);
    const v = f.properties.valores;
    assert.equal(v.length, campos.length);
    assert.ok(v.every(x => x == null || x === 'X' || (Number.isFinite(x) && x >= 0)));
    const taxa = v[indice('taxa')];
    if (Number.isFinite(taxa)) assert.ok(taxa <= 100);
    assert.ok(Math.abs(v[indice('densidade')] - v[indice('V0001')] / v[indice('AREA_KM2')]) < .000051);
  }
});

test('A escala diferencia zero, sigilo e campo ausente, mesmo sem valores positivos', () => {
  const cores = escalaSetores([null,0,'X']);
  assert.equal(new Set(cores.map(f => f.cor)).size, 3);
  assert.deepEqual(escalaSetores([0,1,1,1,1,1]).map(f => f.limite), [0,1]);
  const i = indice('V00111');
  const valores = features.map(f => f.properties.valores[i]);
  assert.equal(valores.filter(x => x === null).length, 22);
  assert.equal(valores.filter(x => x === 'X').length, 70);
  assert.equal(valores.filter(x => x === 0).length, 147);
});

test('O CSV mantém a unidade, o código do setor e o status de divulgação', () => {
  const i = indice('V00111');
  const csv = tabelaSetores(features, campos[i], i, c => c === '1504208' ? 'Marabá' : 'Parauapebas');
  assert.equal(csv.split('\r\n').length, 987);
  assert.match(csv, /"1504208";"Marabá";"150420805000001".*"V00111";"230"/);
  assert.match(csv, /"0";"domicílios";"Publicado"/);
  assert.match(csv, /"";"domicílios";"Sigilo IBGE"/);
  assert.match(csv, /"";"domicílios";"Sem dados"/);
});
