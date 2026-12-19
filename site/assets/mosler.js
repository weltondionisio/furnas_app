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

// Os nomes em linguagem corrente conservam os cortes da versão anterior.
export const ESCALA = [
  {min:2,max:250,nome:'Muito baixo'}, {min:251,max:500,nome:'Baixo'},
  {min:501,max:750,nome:'Moderado'}, {min:751,max:1000,nome:'Alto'},
  {min:1001,max:1250,nome:'Muito alto'}
];

/** Localiza a faixa ordinal do índice, com limites inclusivos. */
export function nivelER(indice) {
  if (!Number.isInteger(indice)) return 0;
  return ESCALA.findIndex(f => indice >= f.min && indice <= f.max) + 1;
}

export const EXPLICACAO_MOSLER = 'O painel compara seis cenários de interrupção dos acessos e do trabalho de campo em Furnas. A escala vai de 1 (muito baixo) a 5 (muito alto). O conjunto usa as sete dimensões e gera seis notas de 1 a 5 para cada cenário e município. O cálculo combina a magnitude dos danos com o fator de ocorrência pela fórmula ER = [(F × S) + (P × E)] × (A × V). O destaque mostra o maior índice do recorte. As regras de pontuação são uma adaptação para triagem municipal e ainda precisam de validação operacional pela equipe do projeto.';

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
  const classe = ESCALA[nivelER(indice)-1].nome;
  return {magnitude, possibilidade, indice, classe};
}

const CIDADES = {'1505536':'Parauapebas', '1504208':'Marabá'};
export const CENARIOS = {
  cheias: {
    nome: 'Enchentes e alagamentos', busca:/cheia|enchente|alagamento|inunda|enxurrada/, ano: '09', registro: '08',
    danos: [['1011','1013'],['1014'],['1015'],['1016']],
    controles: {'177':'plano de redução de riscos','181':'mapeamento','184':'plano de contingência','186':'alerta de cheias'}
  },
  fogo: {
    nome: 'Queimadas', busca:/queimada|fogo|incendio/, ano: '16B', registro: '16A',
    danos: [['16D1','16D2','16D3','16D5'],['16D6'],['16D7'],['16D8']],
    controles: {'177':'plano de redução de riscos','16E1':'aceiros','16E2':'monitoramento e alerta','16E6':'educação ambiental'}
  },
  encostas: {
    nome:'Deslizamentos em encostas e acessos', busca:/desliz|encosta|talude|movimento de massa/, ano:'15', registro:'14',
    danos:[['1611','1613'],['1614'],['1615'],['1616']],
    controles:{'1631':'estabilização de taludes','1633':'contenção','204':'contingência','206':'alerta antecipado'}
  },
  seca: {
    nome:'Seca e pressão sobre o abastecimento', busca:/seca|estiagem|abastecimento|hidric|agua/,
    controles:{'05':'plano para seca','177':'plano de redução de riscos'}
  },
  transito: {
    nome:'Acidente fatal no deslocamento de equipes', busca:/transito|acidente|sinistro|viari|colisao/,
    campo:'sinesp_2025__mortes_transito_fonte_estadual', medida:'mortes no trânsito'
  },
  violencia: {
    nome:'Violência letal nos deslocamentos', busca:/violencia|homicidio|seguranca publica/,
    campo:'sinesp_2025__homicidio_doloso_vitimas', medida:'vítimas de homicídio doloso'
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
  return {nota:padronizarNota(percentual,0,100),texto:ausentes.length+' de '+chaves.length+' medidas ausentes'+lista+
    ' e '+fmt(semSinal)+'% da malha sem 4G estimado. Média de '+fmt(percentual)+'%.'};
}

// Os cenários compartilham logística e alcance rural. Os demais critérios dependem do evento.
/** Mede a diversidade de áreas com deslizamentos informados à MUNIC. */
function encostas(dados) {
  const campos = ['1621','1622','1623','1624','1625','1626'];
  if (dados['14'] !== true || campos.some(k => typeof dados[k] !== 'boolean')) return null;
  const n = campos.filter(k => dados[k]).length;
  return {nota:padronizarNota(n,0,6),texto:n+' de 6 tipos de área com ocorrência de deslizamento na MUNIC 2025.'};
}

/** Estima a pressão sazonal pela chuva do trimestre mais seco em relação a um trimestre médio. */
function estiagem(camadas,codigo,dados) {
  const chuva = ['bio_12','bio_17'].map(id => camadas.get(id));
  if (dados['01'] !== true || chuva.some(c => !c || statusCamada(c,codigo) !== 'disponivel')) return null;
  const [ano,seco] = chuva.map(c => c.territorios[codigo].estatisticas.media);
  if (!(ano > 0 && seco >= 0 && seco <= ano/4)) return null;
  const deficit = 100 * (1 - 4*seco/ano);
  return {nota:padronizarNota(deficit,0,100),texto:'Seca registrada na MUNIC. No WorldClim, '+fmt(seco)+' mm no trimestre mais seco, '+fmt(deficit)+'% abaixo da média trimestral de '+fmt(ano/4)+' mm.'};
}

/** Compara taxas municipais com quintis nacionais, sem atribuir os casos à empresa. */
function taxaMunicipal(camadas,codigo,cenario,populacao,ref) {
  const casos = valor(camadas,codigo,cenario.campo);
  if (casos === null || !Number.isFinite(populacao) || populacao < 100000) return null;
  const taxa = 100000 * casos / populacao;
  return {nota:faixa(taxa,ref?.cortes),texto:'Sinesp 2025 registrou '+fmt(casos)+' '+cenario.medida+' no município. Para '+fmt(populacao)+' habitantes da base MUNIC, a taxa é de '+fmt(taxa)+' por 100 mil.'};
}

/** Escolhe os indicadores técnicos do evento. Uma lacuna impede o cálculo daquele índice. */
function especificos(id,cenario,camadas,codigo,dados,semSinal,referencias) {
  if (cenario.campo) {
    const P = {nota:5,texto:'O cenário pressupõe uma vítima fatal. A gravidade máxima decorre dessa hipótese.'};
    const A = taxaMunicipal(camadas,codigo,cenario,dados.populacao,referencias?.[id]);
    const V = Number.isFinite(semSinal) ? {nota:padronizarNota(semSinal,0,100),texto:fmt(semSinal)+'% da malha sem 4G estimado, referência para dificuldade de acionar socorro.'} : null;
    return {P,A,V};
  }
  const V = vulnerabilidade(dados,cenario,semSinal);
  if (id === 'seca') {
    const percentual = valor(camadas,codigo,'domicilios_abastecidos_pela_rede_geral_de_agua_nao_possui_pct');
    const P = percentual === null ? null : {nota:padronizarNota(percentual,0,100),texto:fmt(percentual)+'% dos domicílios fora da rede geral (Censo 2022). A medida indica dependência de outras fontes.'};
    return {P,A:estiagem(camadas,codigo,dados),V};
  }
  const P = profundidade(dados,cenario);
  const A = id === 'cheias' ? eventosHidricos(dados) : id === 'fogo' ? mesesComFogo(camadas,codigo) : encostas(dados);
  return {P,A,V};
}

/** Calcula cada cenário e município de forma independente para o painel e a API. */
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
      const {P,A,V} = especificos(id,cenario,camadas,codigo,dados,semSinal,referencias);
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
  const nivel = nivelER(risco.indice);
  return `<article data-nivel="${nivel}">
    <div class="er-cidade"><h3>${cidade}</h3><span>${nivel}/5 · ${risco.classe}</span></div>
    <div class="er-valor"><strong>${fmt(risco.indice)}</strong> de 1.250</div>
    <meter min="0" max="1250" value="${risco.indice}" aria-label="ER de ${cidade} para ${nome}"></meter>
    <dl>${notasVisiveis}</dl>
    <details><summary>Ver dados e cálculo</summary>${dados}<p><b>ER = ${conta}</b></p></details>
  </article>`;
}

/** Mantém o recorte sincronizado com o mapa e destaca um resultado completo, sem misturar municípios. */
export function iniciarMosler(painel, catalogo, config) {
  if (!painel) return;
  painel.querySelector('[data-escala]').innerHTML = ESCALA.map((f,i) =>
    '<li data-nivel="'+(i+1)+'"><b>'+(i+1)+' · '+f.nome+'</b><span>'+fmt(f.min)+' a '+fmt(f.max)+'</span></li>').join('');
  const resultados = avaliarTerritorio(new Map(catalogo.camadas.map(c => [c.id,c])),config);
  const destaque = document.querySelector('[data-mosler-resumo]');
  const seletor = painel.querySelector('[name="municipio"]');
  const lista = painel.querySelector('[data-resultados]');
  for (const chave of ['F','S','transito','violencia']) {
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
    destaque.textContent = maior ? fmt(maior.risco.indice)+' · '+maior.risco.classe+' ('+nivelER(maior.risco.indice)+'/5)' : 'Sem dados';
    destaque.parentElement.title = maior ? maior.cidade+' · '+maior.nome : 'Sem dados';
    painel.querySelector('[data-prioridade]').textContent = maior ? 'Maior índice no recorte: '+maior.nome+' em '+maior.cidade+' · '+fmt(maior.risco.indice)+' pontos.' : 'Sem dados completos.';
    lista.innerHTML = Object.entries(CENARIOS).map(([id,cenario]) =>
      '<section><h3>'+cenario.nome+'</h3><div class="er-grade">'+visiveis.filter(r => r.id===id).map(cartao).join('')+'</div></section>').join('');
  };
}
