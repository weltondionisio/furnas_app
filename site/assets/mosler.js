import {PERIMETROS} from './perimetros.js';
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

export const AREA_PADRAO = 'ada_lp_eia_rima';
export const EXPLICACAO_MOSLER = 'Para cada município, usamos a mediana de cada indicador nos setores rurais que a Área Diretamente Afetada (ADA) atravessa. Quando há um único setor, a mediana coincide com o valor dele. Os indicadores municipais entram pela mediana das observações comparáveis do próprio município ou pelo valor único publicado. Depois, convertemos as medidas em seis notas de 1 a 5 e calculamos o índice de cada cenário pela fórmula ER = [(F × S) + (P × E)] × (A × V).';

/** Preserva zeros e considera só observações numéricas divulgadas. */
export function mediana(valores) {
  const serie = valores.filter(Number.isFinite).sort((a,b) => a - b);
  if (!serie.length) return null;
  const meio = Math.floor(serie.length / 2);
  return serie.length % 2 ? serie[meio] : (serie[meio - 1] + serie[meio]) / 2;
}

/** Cada setor participa uma vez no município indicado pelos sete primeiros dígitos. */
export function recorteMosler(config, codigo, area = AREA_PADRAO) {
  const territorio = config?.territorio;
  const locais = Object.entries(territorio?.setores || {})
    .filter(([id,s]) => id.startsWith(codigo) && s.areas.includes(area));
  return {
    ids:locais.map(([id]) => id), setores:locais.map(([,s]) => s),
    municipio:territorio?.municipios?.[codigo], referencia:territorio?.referencia
  };
}

/** Calcula a mediana antes da pontuação, com referência municipal por variável. */
export function medidaLocal(recorte, extrair, municipal) {
  const serie = recorte.setores.map(extrair).filter(Number.isFinite);
  if (serie.length) return {valor:mediana(serie), origem:'Mediana setorial', n:serie.length};
  const valor = municipal();
  return {valor:mediana(Array.isArray(valor) ? valor : [valor]), origem:'Referência municipal', n:0};
}

/** Obtém um percentual por setor antes de comparar os setores entre si. */
export function outrasFontes(setor) {
  const total = setor.V00001, rede = setor.V00111;
  if (!Number.isFinite(total) || total <= 0 || !Number.isFinite(rede) || rede < 0 || rede > total) return null;
  return 100 * (total - rede) / total;
}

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
  },
  mineracao: {
    nome:'Dependência econômica da mineração', busca:/dependencia economica|mineracao|minerari|extrativ|cfem/,
    fonte:'Novo Caged, ANM/CFEM, FINBRA/Siconfi e IBGE/MUNIC'
  },
  vegetacao: {
    nome:'Supressão de vegetação e perda de biodiversidade', busca:/supressao|vegetacao|desmata|biodiversidade|habitat/,
    fonte:'MapBiomas 2025 e IBGE/Censo 2022'
  },
  comunicacao: {
    nome:'Interrupção das comunicações de campo e da conectividade operacional', busca:/comunica|conectividade|sinal|\b4g\b|fibra|telefonia/,
    fonte:'Anatel, IBGE/Censo 2022 e Novo Caged'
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
  return {nota:faixa(percentual, referencia?.cortes), texto:'No município, em 2025, as indústrias extrativas, a construção e o setor de transporte, armazenagem e correio responderam por '+fmt(b+f+h)+' das '+fmt(total)+' admissões ('+fmt(percentual)+'%).'};
}

/** Estima a disponibilidade de alternativas pela densidade da rede rodoviária de referência. */
function redeViaria(camadas, codigo, areaHa, referencia) {
  const federal = valor(camadas,codigo,'anatel_rod_fed__malha_referencia_km');
  const estadual = valor(camadas,codigo,'anatel_rod_est__malha_referencia_km');
  if (federal === null || estadual === null || !Number.isFinite(areaHa) || areaHa <= 0) return {};
  const km = federal + estadual;
  const densidade = 100000 * km / areaHa;
  const substituicao = {nota:faixa(densidade, referencia?.cortes,true),
    texto:'A malha de referência do município soma '+fmt(km)+' km em '+fmt(areaHa/100)+' km² ('+fmt(densidade)+' km por 1.000 km²).'};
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
  return {nota:nivel+1, texto:'A pesquisa MUNIC registrou '+tipos[nivel]+' em '+dados[cenario.ano]+' no município.'};
}

/* A unidade de comparação é o setor rural inteiro, inclusive nos recortes parciais. */
/** Compara a população típica com os quintis rurais da região. */
function extensao(recorte) {
  const m = medidaLocal(recorte, s => s.V0001, () => recorte.municipio?.V0001);
  if (m.valor === null) return null;
  return {nota:faixa(m.valor,recorte.referencia?.cortes),
    texto:m.origem+' · '+fmt(m.valor)+' moradores por setor rural (Censo 2022). A população descreve o entorno do projeto.', valor:m.valor, setorial:m.n > 0};
}

/** Mede a variedade de eventos hídricos relatados na janela de quatro anos da MUNIC. */
function eventosHidricos(dados) {
  const tipos = {'06':'alagamentos','08':'enchentes graduais','11':'enxurradas'};
  if (Object.keys(tipos).some(k => typeof dados[k] !== 'boolean')) return null;
  const eventos = Object.keys(tipos).filter(k => dados[k]).map(k => tipos[k]);
  return {nota:padronizarNota(eventos.length,0,3),texto:'A MUNIC registrou '+eventos.length+' de 3 tipos de evento no município ('+(eventos.join(', ') || 'nenhum')+').'};
}

/** Conta os meses que representam ao menos 1% dos pixels queimados do ano. */
function mesesComFogo(camadas, codigo, recorte) {
  const m = medidaLocal(recorte, s => s.mesesFogo, () => {
    const mapa = camadas.get('mb_mes_fogo');
    if (!mapa || statusCamada(mapa,codigo) !== 'disponivel') return null;
    const {classes,n_pixels} = mapa.territorios[codigo].estatisticas;
    return classes.filter(item => item.n_pixels * 100 >= n_pixels).length;
  });
  if (m.valor === null) return null;
  return {nota:padronizarNota(m.valor,0,12),texto:m.origem+' de '+fmt(m.valor)+' meses com pelo menos 1% da área queimada em 2025, segundo o MapBiomas.'};
}

/** Pondera igualmente as lacunas de prevenção municipal e de comunicação rodoviária. */
function vulnerabilidade(dados, cenario, semSinal) {
  const chaves = Object.keys(cenario.controles);
  if (!Number.isFinite(semSinal) || chaves.some(k => typeof dados[k] !== 'boolean')) return null;
  const presentes = chaves.filter(k => dados[k]);
  const percentual = (100 * (chaves.length - presentes.length) / chaves.length + semSinal) / 2;
  return {nota:padronizarNota(percentual,0,100),texto:'O município dispõe de '+presentes.length+' das '+chaves.length+
    ' medidas avaliadas. A cobertura 4G estimada alcança '+fmt(100-semSinal)+'% da malha rodoviária. Com pesos iguais, a parcela de exposição é de '+fmt(percentual)+'%.'};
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
function estiagem(recorte, dados) {
  if (dados['01'] !== true) return null;
  const [anual, trimestre] = ['bio_12','bio_17'].map(id =>
    medidaLocal(recorte, s => s[id], () => recorte.municipio?.[id]));
  const ano = anual.valor, seco = trimestre.valor;
  if (!(ano > 0 && Number.isFinite(seco) && seco >= 0 && seco <= ano/4)) return null;
  const deficit = 100 * (1 - 4*seco/ano);
  return {nota:padronizarNota(deficit,0,100),texto:'Segundo o WorldClim, a precipitação anual é de '+
    fmt(ano)+' mm ('+anual.origem.toLowerCase()+') e a do trimestre mais seco, de '+fmt(seco)+
    ' mm ('+trimestre.origem.toLowerCase()+'). Nesse trimestre chove '+fmt(deficit)+'% menos que em um trimestre médio.'};
}

/** Compara taxas municipais com quintis nacionais, sem atribuir os casos à empresa. */
function taxaMunicipal(camadas,codigo,cenario,populacao,ref) {
  const casos = valor(camadas,codigo,cenario.campo);
  if (casos === null || !Number.isFinite(populacao) || populacao < 100000) return null;
  const taxa = 100000 * casos / populacao;
  return {nota:faixa(taxa,ref?.cortes),texto:'Sinesp 2025 registrou '+fmt(casos)+' '+cenario.medida+' no município. Para '+fmt(populacao)+' habitantes da base MUNIC, a taxa é de '+fmt(taxa)+' por 100 mil.'};
}

/** Escolhe os indicadores técnicos do evento. Uma lacuna impede o cálculo daquele índice. */
function especificos(id,cenario,camadas,codigo,dados,semSinal,referencias,recorte) {
  if (cenario.campo) {
    const P = {nota:5,texto:'O cenário pressupõe uma vítima fatal. A gravidade máxima decorre dessa hipótese.'};
    const A = taxaMunicipal(camadas,codigo,cenario,dados.populacao,referencias?.[id]);
    const V = Number.isFinite(semSinal) ? {nota:padronizarNota(semSinal,0,100),texto:'A cobertura 4G estimada alcança '+fmt(100-semSinal)+'% da malha rodoviária do município. A nota considera a facilidade de acionar socorro.'} : null;
    return {P,A,V};
  }
  const V = vulnerabilidade(dados,cenario,semSinal);
  if (id === 'seca') {
    const agua = medidaLocal(recorte, outrasFontes, () =>
      recorte.municipio?.outrasFontes ?? valor(camadas,codigo,'domicilios_abastecidos_pela_rede_geral_de_agua_nao_possui_pct'));
    const P = agua.valor === null ? null : {nota:padronizarNota(agua.valor,0,100),
      valor:agua.valor, texto:agua.origem+' · '+fmt(agua.valor)+'% dos domicílios utilizam outras fontes de água (Censo 2022).'};
    return {P,A:estiagem(recorte,dados),V};
  }
  const P = profundidade(dados,cenario);
  const A = id === 'cheias' ? eventosHidricos(dados) : id === 'fogo' ? mesesComFogo(camadas,codigo,recorte) : encostas(dados);
  return {P,A,V};
}

/** Classifica o indicador pelos quintis da base nacional, mantendo sua unidade no painel. */
function referenciaNacional(valor, grupo, texto, inversa = false) {
  const nota = faixa(valor,grupo?.cortes,inversa);
  if (!nota) return null;
  return {nota, texto:texto + ' Limites nacionais das faixas: ' + grupo.cortes.map(fmt).join(' · ') + '.'};
}

/** Mede a exposição do município a uma retração do emprego e das receitas minerais. */
function dependencia(camadas,codigo,populacao,ref) {
  const caged = campo => valor(camadas,codigo,'caged_2025__'+campo);
  const b = caged('b__admissoes'), total = caged('total__admissoes');
  const saidas = caged('b__desligamentos');
  const salario = caged('b__salario_medio_admissao_brl');
  const geral = caged('total__salario_medio_admissao_brl');
  const cfem = valor(camadas,codigo,'cfem_2025__distribuida_produtor_brl');
  const receita = valor(camadas,codigo,'finbra_ro1_0_0_0_00_0_0_receita_bruta_brl');
  const notas = {};
  if (total >= 100 && b > 0 && b <= total) {
    const parcela = 100*b/total;
    notas.F = referenciaNacional(parcela,ref.extracao,'Em 2025, as indústrias extrativas responderam por '+fmt(parcela)+'% das admissões municipais (Novo Caged).');
    if (b >= 10 && salario > 0 && geral > 0) {
      const razao = salario/geral;
      notas.S = referenciaNacional(razao,ref.salario,'O salário médio de admissão nas extrativas foi de R$ '+fmt(salario)+', equivalente a '+fmt(razao)+' vezes a média municipal. Quanto maior a razão, mais difícil repor essa renda.');
    }
    if (b >= 10 && saidas !== null) {
      notas.A = referenciaNacional(saidas/b,ref.saidas,'As extrativas registraram '+fmt(saidas)+' desligamentos e '+fmt(b)+' admissões em 2025. A razão de '+fmt(saidas/b)+' indica a pressão sobre o emprego.');
    }
    // A concentração das admissões nas demais seções indica a variedade de alternativas de emprego.
    const outras = [...'acdefghijklmnopqrstu'].map(s => caged(s+'__admissoes'));
    if (b < total && outras.every(Number.isFinite) && outras.reduce((a,v)=>a+v,0) === total-b) {
      const hhi = outras.reduce((a,v)=>a+(v/(total-b))**2,0);
      notas.V = referenciaNacional(hhi,ref.concentracao,'O índice de concentração das admissões fora das extrativas foi '+fmt(hhi)+'. Quanto mais próximo de 1, mais as vagas se concentram em poucas atividades.');
    }
  }
  if (cfem !== null && receita > 0) {
    const peso = 100*cfem/receita;
    notas.P = {nota:faixa(peso,[1,5,10,20]),texto:'Em 2025, a CFEM distribuída ao município produtor pela ANM equivaleu a '+fmt(peso)+'% das receitas correntes brutas (FINBRA/Siconfi).'};
  }
  if (cfem !== null && populacao > 0) {
    notas.E = referenciaNacional(cfem/populacao,ref.cfem,'A CFEM recebida como município produtor equivaleu a R$ '+fmt(cfem/populacao)+' por habitante do município (ANM e IBGE/MUNIC).');
  }
  return notas;
}

/** Pontua percentuais em intervalos de vinte pontos, com a direção própria da medida. */
function percentual(parte,total,descricao,inversa = false) {
  if (!Number.isFinite(parte) || !Number.isFinite(total) || total <= 0) return null;
  const valor = 100*parte/total;
  const nota = padronizarNota(valor,0,100,inversa);
  return nota ? {nota,valor,texto:descricao+' '+fmt(valor)+'%.'} : null;
}

/** Distingue a vegetação de toda a ADA da dinâmica de uso do solo no município. */
function vegetacao(camadas,codigo,rasters,E) {
  const cobertura = rasters?.mb_cobertura_30m, local = rasters?.mb_desmatamento;
  const camada = camadas.get('mb_desmatamento');
  const notas = {E};
  /** Confere os pixels válidos antes de atribuir zero a classes ausentes no histograma. */
  function contagem(mapa) {
    const classes = mapa?.classes;
    if (!classes?.length || classes.reduce((s,c)=>s+c.n_pixels,0) !== mapa.n_pixels) return null;
    return (...ids) => classes.reduce((s,c)=>s+(ids.includes(c.codigo) ? c.n_pixels : 0),0);
  }
  const habitats = contagem(cobertura), ada = contagem(local);
  if (habitats) notas.F = percentual(habitats(3,4,5,6,11,12,32,49,50),cobertura.n_pixels,'Segundo o MapBiomas 2025 (30 m), a proporção de vegetação nativa em toda a ADA foi de');
  if (ada) {
    notas.S = percentual(ada(2),ada(2,3),'Entre as áreas com vegetação primária e secundária da ADA, a parcela de vegetação primária foi de');
    notas.A = percentual(ada(4,6),ada(4,5,6),'Entre as áreas da ADA onde houve supressão ou regeneração em 2025, a supressão respondeu por');
  }
  if (camada && statusCamada(camada,codigo)==='disponivel') {
    const mapa = camada.territorios[codigo].estatisticas;
    const mun = contagem(mapa);
    if (mun) {
      notas.P = percentual(mun(4),mun(4,6),'No município, a parcela da supressão de 2025 que atingiu vegetação primária foi de');
      notas.V = percentual(mun(1),mapa.n_pixels,'A parcela do município classificada como área de uso antrópico pelo MapBiomas foi de');
    }
  }
  return notas;
}

/** Integra a cobertura das equipes em campo e as alternativas de conexão no município. */
function comunicacao(camadas,codigo,recorte,config,F,E,semSinal) {
  const ref = config.quintis || {};
  const operadoras = valor(camadas,codigo,'anatel_backhaul_2026__prestadoras');
  const enlaces = valor(camadas,codigo,'anatel_fibra_2025__enlaces_intermunicipais');
  const local = mediana(recorte.ids.map(id=>config.sinal4g?.[id]));
  const sinal = local ?? valor(camadas,codigo,'anatel_smp_202609__4g_area_pct');
  const origem = local === null ? 'na área do município (setembro de 2026)' : 'nos setores rurais da ADA (mediana da cobertura por área, −110 dBm)';
  return {
    F,E,
    S:referenciaNacional(operadoras,ref.prestadoras,'A Anatel registrou '+operadoras+' prestadoras de transporte de dados no município em 2026. Mais prestadoras sugerem mais alternativas de conexão.',true),
    P:percentual(semSinal,100,'Na malha rodoviária municipal de referência, a extensão fora da cobertura 4G estimada em setembro de 2026 foi de'),
    A:percentual(sinal,100,'A cobertura 4G estimada pela Anatel '+origem+' foi de',true),
    V:referenciaNacional(enlaces,ref.fibra,'A Anatel registrou '+enlaces+' enlaces intermunicipais de fibra em 2025. A nota diminui conforme aumenta o número de conexões.',true)
  };
}

/** Calcula cada cenário e município de forma independente para o painel e a API. */
export function avaliarTerritorio(camadas, config, selecao = 'todos', area = AREA_PADRAO) {
  if (!Object.hasOwn(PERIMETROS,area)) return [];
  const codigos = ['1505536','1504208'].filter(c => selecao === 'todos' || c === selecao);
  const referencias = config?.referencias;
  const resultados = [];
  for (const codigo of codigos) {
    const dados = config?.municipios?.[codigo] || {};
    const F = funcao(camadas,codigo,referencias?.F);
    const {substituicao:S, semSinal} = redeViaria(camadas,codigo,dados.areaHa,referencias?.S);
    const recorte = recorteMosler(config,codigo,area);
    const E = extensao(recorte);
    for (const [id,cenario] of Object.entries(CENARIOS)) {
      const base = config?.cenarios || {};
      let evidencias;
      if (id === 'mineracao') evidencias = dependencia(camadas,codigo,dados.populacao,base.quintis || {});
      else if (id === 'vegetacao') evidencias = vegetacao(camadas,codigo,config?.adas?.[area]?.rasters,E);
      else if (id === 'comunicacao') evidencias = comunicacao(camadas,codigo,recorte,base,F,E,semSinal);
      else evidencias = {F,S,E,...especificos(id,cenario,camadas,codigo,dados,semSinal,referencias,recorte)};
      const notas = Object.fromEntries(Object.keys(CRITERIOS).map(k => [k,evidencias[k]?.nota ?? null]));
      resultados.push({codigo, area, setores:recorte.ids, cidade:CIDADES[codigo], id, nome:cenario.nome, notas, evidencias, risco:calcularMosler(notas)});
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
export function iniciarMosler(painel, catalogo, config, selecionarArea) {
  if (!painel) return;
  painel.querySelector('[data-escala]').innerHTML = ESCALA.map((f,i) =>
    '<li data-nivel="'+(i+1)+'"><b>'+(i+1)+' · '+f.nome+'</b><span>'+fmt(f.min)+' a '+fmt(f.max)+'</span></li>').join('');
  const camadas = new Map(catalogo.camadas.map(c => [c.id,c]));
  const perimetro = painel.querySelector('[name="area-mosler"]');
  const referencia = config.territorio.referencia;
  painel.querySelector('[data-cortes="E"]').textContent = referencia.cortes.map(fmt).join(' · ')+' ('+referencia.n+' setores rurais)';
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

  perimetro.addEventListener('change', () => selecionarArea(perimetro.value));

  /** Conserva os detalhes abertos ao trocar apenas a camada do mapa. */
  return function atualizar(selecao, idArea) {
    const area = Object.hasOwn(PERIMETROS,idArea) ? idArea : AREA_PADRAO;
    const chave = selecao + '/' + area;
    if (lista.dataset.recorte === chave) return;
    lista.dataset.recorte = chave;
    seletor.value = selecao;
    perimetro.value = area;
    const visiveis = avaliarTerritorio(camadas, config, selecao, area);
    const grupos = [...new Map(visiveis.map(r => [r.codigo,r])).values()];
    const rotulos = grupos.map(r => {
      const rotulo = document.createElement('span');
      const tipo = r.setores.length > 1 ? 'setores ' : 'setor ';
      rotulo.textContent = r.cidade+' · '+(r.setores.length ? tipo+r.setores.join(', ') : 'referência municipal');
      return rotulo;
    });
    painel.querySelector('[data-setores-mosler]').replaceChildren(...rotulos);
    const maior = visiveis.filter(r => r.risco).sort((a,b) => b.risco.indice-a.risco.indice)[0];
    destaque.textContent = maior ? fmt(maior.risco.indice)+' · '+maior.risco.classe+' ('+nivelER(maior.risco.indice)+'/5)' : 'Sem dados';
    destaque.parentElement.title = maior ? maior.cidade+' · '+maior.nome : 'Sem dados';
    painel.querySelector('[data-prioridade]').textContent = maior ? 'Maior índice do recorte · '+maior.nome+' em '+maior.cidade+' · '+fmt(maior.risco.indice)+' pontos.' : 'Sem dados completos.';
    lista.innerHTML = Object.entries(CENARIOS).map(([id,cenario]) =>
      '<section><h3>'+cenario.nome+'</h3><div class="er-grade">'+visiveis.filter(r => r.id===id).map(cartao).join('')+'</div></section>').join('');
  };
}
