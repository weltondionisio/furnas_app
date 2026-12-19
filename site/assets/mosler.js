import {statusCamada} from './disponibilidade.js';

// Os critérios avaliam um cenário de risco de um ativo ou processo.
export const CRITERIOS = {
  F: ['Função', 'Gravidade da interrupção da atividade'],
  S: ['Substituição', 'Dificuldade de substituir o ativo ou processo'],
  P: ['Profundidade', 'Intensidade do dano provocado'],
  E: ['Extensão', 'Alcance do dano'],
  A: ['Agressão', 'Possibilidade de ocorrência no cenário'],
  V: ['Vulnerabilidade', 'Suscetibilidade do ativo ao dano, considerando controles']
};

export const EXPLICACAO_MOSLER = 'O painel estima como enchentes e queimadas podem afetar os acessos e o trabalho de campo na implantação de Furnas. Para cada município e cenário, os indicadores das sete dimensões geram seis notas de 1 a 5. O cálculo combina a magnitude dos danos com o fator de ocorrência pela fórmula ER = [(F × S) + (P × E)] × (A × V). O destaque mostra o maior índice do recorte. As regras de pontuação são uma adaptação para triagem municipal e ainda precisam de validação operacional pela equipe do projeto.';

/** Converte um indicador com limites conhecidos para cinco faixas de risco. */
export function padronizarNota(valor, minimo, maximo, menorPior = false) {
  if (![valor, minimo, maximo].every(Number.isFinite) || maximo <= minimo || valor < minimo || valor > maximo) return null;
  const proporcao = menorPior ? (maximo - valor) / (maximo - minimo) : (valor - minimo) / (maximo - minimo);
  return Math.min(5, Math.floor(proporcao * 5 + 1e-10) + 1);
}

/** Retorna os produtos intermediários e o índice ER quando as seis notas são válidas. */
export function calcularMosler(notas) {
  const valores = Object.keys(CRITERIOS).map(chave => notas?.[chave]);
  if (!valores.every(valor => Number.isInteger(valor) && valor >= 1 && valor <= 5)) return null;
  const [f, s, p, e, a, v] = valores;
  const magnitude = f * s + p * e;
  const possibilidade = a * v;
  const indice = magnitude * possibilidade;
  const classe = indice <= 250 ? 'Muito baixo' : indice <= 500 ? 'Pequeno' : indice <= 750 ? 'Normal' : indice <= 1000 ? 'Grande' : 'Elevado';
  return {magnitude, possibilidade, indice, classe};
}

const CIDADES = {'1505536':'Parauapebas', '1504208':'Marabá'};
const CENARIOS = {
  cheias: {
    nome: 'Enchentes e alagamentos', ano: '09', registro: '08',
    danos: [['1011','1013'],['1014'],['1015'],['1016']],
    controles: {'177':'plano de redução de riscos','181':'mapeamento','184':'plano de contingência','186':'alerta de cheias'}
  },
  fogo: {
    nome: 'Queimadas', ano: '16B', registro: '16A',
    danos: [['16D1','16D2','16D3','16D5'],['16D6'],['16D7'],['16D8']],
    controles: {'177':'plano de redução de riscos','16E1':'aceiros','16E2':'monitoramento e alerta','16E6':'educação ambiental'}
  }
};

/** Mostra as medidas na escala original, arredondando apenas para leitura. */
function fmt(valor) {
  return valor.toLocaleString('pt-BR', {maximumFractionDigits: 2});
}

/** Compara a medida com quatro limites fixos, sem recalibrar ao mudar o município. */
function faixa(valor, cortes, inversa = false) {
  if (!Number.isFinite(valor) || cortes?.length !== 4 || !cortes.every(Number.isFinite)) return null;
  const posicao = cortes.filter(limite => valor >= limite).length;
  return inversa ? 5 - posicao : 1 + posicao;
}

/** Consulta os dados municipais sem converter ausências em zero. */
function valor(camadas, codigo, id) {
  const item = camadas.get(id);
  if (item?.tipo !== 'municipal' || statusCamada(item, codigo) !== 'disponivel') return null;
  return item.valores[codigo] >= 0 ? item.valores[codigo] : null;
}

/** Usa as admissões em indústrias extrativas, construção e transporte como referência da dependência local. */
function funcao(camadas, codigo, referencia) {
  const [b,f,h,total] = ['b','f','h','total'].map(setor => valor(camadas,codigo,'caged_2025__'+setor+'__admissoes'));
  if ([b,f,h,total].includes(null) || total < 100 || b+f+h > total) return null;
  const percentual = 100 * (b+f+h) / total;
  return {nota:faixa(percentual, referencia?.cortes), texto:'Em 2025, as indústrias extrativas, a construção e o setor de transporte, armazenagem e correio responderam por '+fmt(b+f+h)+' das '+fmt(total)+' admissões ('+fmt(percentual)+'%).'};
}

/** Estima a disponibilidade de alternativas pela densidade da rede rodoviária de referência. */
function redeViaria(camadas, codigo, areaHa, referencia) {
  const federal = valor(camadas,codigo,'anatel_rod_fed__malha_referencia_km');
  const estadual = valor(camadas,codigo,'anatel_rod_est__malha_referencia_km');
  if (federal === null || estadual === null || !Number.isFinite(areaHa) || areaHa <= 0) return {};
  const km = federal + estadual;
  const densidade = 100000 * km / areaHa;
  const substituicao = {nota:faixa(densidade, referencia?.cortes,true),
    texto:fmt(km)+' km em '+fmt(areaHa/100)+' km² ('+fmt(densidade)+' km por 1.000 km²).'};
  const sinalFed = valor(camadas,codigo,'anatel_rod_fed_lote_202609__4g_km_sinal');
  const sinalEst = valor(camadas,codigo,'anatel_rod_est_lote_202609__4g_km_sinal');
  if (!km || sinalFed === null || sinalEst === null || sinalFed > federal || sinalEst > estadual) return {substituicao};
  return {substituicao, semSinal:100 * (km-sinalFed-sinalEst) / km};
}

/** Classifica a consequência mais grave do ano de maior impacto informado à MUNIC. */
function profundidade(dados, cenario) {
  if (dados[cenario.registro] !== true || !Number.isInteger(dados[cenario.ano])) return null;
  const tipos = ['nenhum dos danos avaliados','danos ambientais ou agrícolas','edificações atingidas','pessoas desalojadas ou desabrigadas','óbitos'];
  if (cenario.danos.flat().some(k => typeof dados[k] !== 'boolean')) return null;
  const nivel = 1 + cenario.danos.findLastIndex(grupo => grupo.some(k => dados[k]));
  return {nota:nivel+1, texto:tipos[nivel].charAt(0).toUpperCase()+tipos[nivel].slice(1)+' em '+dados[cenario.ano]+'.'};
}

/** Dimensiona o alcance potencial no entorno rural, sem atribuir moradores à ADA. */
function extensao(camadas, codigo) {
  const moradores = valor(camadas,codigo,'situacao_domicilio_rural_pessoas');
  if (moradores === null) return null;
  return {nota:faixa(moradores,[1000,5000,10000,25000]), texto:fmt(moradores)+' moradores na zona rural do município.'};
}

/** Mede a variedade de eventos hídricos relatados na janela de quatro anos da MUNIC. */
function eventosHidricos(dados) {
  const tipos = {'06':'alagamentos','08':'enchentes graduais','11':'enxurradas'};
  if (Object.keys(tipos).some(k => typeof dados[k] !== 'boolean')) return null;
  const eventos = Object.keys(tipos).filter(k => dados[k]).map(k => tipos[k]);
  return {nota:padronizarNota(eventos.length,0,3),texto:eventos.length+' de 3 tipos registrados ('+(eventos.join(', ') || 'nenhum')+').'};
}

/** Conta os meses que representam ao menos 1% dos pixels queimados do ano. */
function mesesComFogo(camadas, codigo) {
  const mapa = camadas.get('mb_mes_fogo');
  if (!mapa || statusCamada(mapa,codigo) !== 'disponivel') return null;
  const {classes,n_pixels} = mapa.territorios[codigo].estatisticas;
  const meses = classes.filter(item => item.n_pixels * 100 >= n_pixels).length;
  return {nota:padronizarNota(meses,0,12),texto:meses+' meses com pelo menos 1% da área queimada anual cada.'};
}

/** Pondera igualmente as lacunas de prevenção municipal e de comunicação rodoviária. */
function vulnerabilidade(dados, cenario, semSinal) {
  const chaves = Object.keys(cenario.controles);
  if (!Number.isFinite(semSinal) || chaves.some(k => typeof dados[k] !== 'boolean')) return null;
  const ausentes = chaves.filter(k => !dados[k]).map(k => cenario.controles[k]);
  const percentual = (100 * ausentes.length / chaves.length + semSinal) / 2;
  const lista = ausentes.length ? ' ('+ausentes.join(', ')+')' : '';
  return {nota:padronizarNota(percentual,0,100),texto:ausentes.length+' de 4 medidas ausentes'+lista+
    ' e '+fmt(semSinal)+'% da malha sem 4G estimado. Média de '+fmt(percentual)+'%.'};
}

/** Calcula os dois cenários separadamente em cada município, com as mesmas regras no painel e na API. */
export function avaliarTerritorio(camadas, config, selecao = 'todos') {
  const codigos = ['1505536','1504208'].filter(c => selecao === 'todos' || c === selecao);
  const referencias = config?.referencias;
  const resultados = [];
  for (const codigo of codigos) {
    const dados = config?.municipios?.[codigo] || {};
    const F = funcao(camadas,codigo,referencias?.F);
    const {substituicao:S, semSinal} = redeViaria(camadas,codigo,dados.areaHa,referencias?.S);
    const E = extensao(camadas,codigo);
    for (const [id,cenario] of Object.entries(CENARIOS)) {
      const P = profundidade(dados,cenario);
      const A = id === 'cheias' ? eventosHidricos(dados) : mesesComFogo(camadas,codigo);
      const V = vulnerabilidade(dados,cenario,semSinal);
      const evidencias = {F,S,P,E,A,V};
      const notas = Object.fromEntries(Object.keys(CRITERIOS).map(k => [k,evidencias[k]?.nota ?? null]));
      resultados.push({codigo, cidade:CIDADES[codigo], id, nome:cenario.nome, notas, evidencias, risco:calcularMosler(notas)});
    }
  }
  return resultados;
}

/** Mostra os valores que sustentam cada nota e as duas parcelas do cálculo. */
function cartao(item) {
  const {cidade,nome,risco,notas,evidencias} = item;
  const criterios = Object.entries(CRITERIOS);
  const faltantes = criterios.filter(([k]) => notas[k] === null).map(([,v]) => v[0]);
  if (!risco) return '<article><h3>'+cidade+' · '+nome+'</h3><p>Sem dados para '+faltantes.join(', ')+'.</p></article>';
  const notasVisiveis = criterios.map(([k,[rotulo]]) =>
    '<div><dt>'+rotulo+'</dt><dd>'+notas[k]+'</dd></div>').join('');
  const dados = criterios.map(([k,[rotulo]]) =>
    '<p><b>'+rotulo+' ('+k+')</b> · '+evidencias[k].texto+'</p>').join('');
  const {F,S,P,E,A,V} = notas;
  const conta = '[('+F+' × '+S+') + ('+P+' × '+E+')] × ('+A+' × '+V+') = '+risco.magnitude+' × '+risco.possibilidade+' = '+fmt(risco.indice);
  return `<article>
    <div class="er-cidade"><h3>${cidade}</h3><span>${risco.classe}</span></div>
    <div class="er-valor"><strong>${fmt(risco.indice)}</strong> de 1.250</div>
    <meter min="0" max="1250" value="${risco.indice}" aria-label="ER de ${cidade} para ${nome}"></meter>
    <dl>${notasVisiveis}</dl>
    <details><summary>Ver dados e cálculo</summary>${dados}<p><b>ER = ${conta}</b></p></details>
  </article>`;
}

/** Mantém o recorte sincronizado com o mapa e destaca um resultado completo, sem misturar municípios. */
export function iniciarMosler(painel, catalogo, config) {
  if (!painel) return;
  const resultados = avaliarTerritorio(new Map(catalogo.camadas.map(c => [c.id,c])),config);
  const destaque = document.querySelector('[data-mosler-resumo]');
  const seletor = painel.querySelector('[name="municipio"]');
  const lista = painel.querySelector('[data-resultados]');
  for (const chave of ['F','S']) {
    const ref = config?.referencias?.[chave];
    if (ref) painel.querySelector('[data-cortes="'+chave+'"]').textContent =
      ref.cortes.map(v => fmt(v)).join(' · ')+' ('+fmt(ref.n)+' municípios)';
  }
  seletor.addEventListener('change', () => {
    const mapa = document.getElementById('municipio');
    mapa.value = seletor.value;
    mapa.dispatchEvent(new Event('change'));
  });

  /** Conserva os detalhes abertos quando o usuário troca apenas a camada do mapa. */
  return function atualizar(selecao) {
    if (lista.dataset.recorte === selecao) return;
    lista.dataset.recorte = selecao;
    seletor.value = selecao;
    const visiveis = resultados.filter(r => selecao === 'todos' || selecao === r.codigo);
    const maior = visiveis.filter(r => r.risco).sort((a,b) => b.risco.indice-a.risco.indice)[0];
    destaque.textContent = maior ? fmt(maior.risco.indice)+' · '+maior.risco.classe : 'Sem dados';
    destaque.parentElement.title = maior ? maior.cidade+' · '+maior.nome : 'Sem dados';
    lista.innerHTML = Object.entries(CENARIOS).map(([id,cenario]) =>
      '<section><h3>'+cenario.nome+'</h3><div class="er-grade">'+visiveis.filter(r => r.id===id).map(cartao).join('')+'</div></section>').join('');
  };
}
