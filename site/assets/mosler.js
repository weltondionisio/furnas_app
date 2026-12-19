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

export const EXPLICACAO_MOSLER = 'Mosler estima o risco por cenário, ativo ou processo e fase. As seis notas vão de 1 a 5. O índice ER = [(F × S) + (P × E)] × (A × V) pode variar de 2 a 1.250. As notas crescem com o risco. No painel, a falta de cobertura 4G pode apoiar a nota V de um cenário de comunicação, em faixas de 20 pontos percentuais. A referência municipal precisa ser confrontada com a rota, a redundância e os controles do projeto.';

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

/** Mantém as coberturas por município e usa a maior nota quando o recorte abrange ambos. */
export function referencia4G(camada, selecao) {
  const codigos = selecao === 'todos' ? ['1505536', '1504208'] : [selecao];
  const municipios = codigos.map(codigo => {
    const valor = camada && statusCamada(camada, codigo) === 'disponivel' ? camada.valores[codigo] : null;
    return {codigo, valor, nota: padronizarNota(valor, 0, 100, true)};
  });
  const nota = municipios.every(item => item.nota !== null) ? Math.max(...municipios.map(item => item.nota)) : null;
  return {municipios, nota};
}

/** Liga o formulário ao cálculo e mostra a referência de 4G na unidade publicada. */
export function iniciarMosler(painel, catalogo) {
  if (!painel) return;
  const form = painel.querySelector('form');
  const referencia = painel.querySelector('[data-mosler-referencia]');
  const resultado = painel.querySelector('output');
  const destaque = document.querySelector('[data-mosler-resumo]');
  const cobertura = catalogo.camadas.find(camada => camada.id === 'anatel_smp_202609__4g_moradores_pct');

  // As notas qualitativas são registradas pelo responsável pela avaliação.
  const controles = painel.querySelector('[data-criterios]');
  controles.innerHTML = Object.entries(CRITERIOS).map(([chave, [nome, descricao]]) =>
    `<label>${nome} (${chave})<select name="${chave}" required><option value="">Selecione</option>
    ${[1, 2, 3, 4, 5].map(n => `<option>${n}</option>`).join('')}</select><small>${descricao}</small></label>`).join('');

  /** Atualiza a referência territorial sem alterar as notas do avaliador. */
  function atualizarReferencia() {
    const selecao = form.elements.municipio.value;
    const {municipios, nota} = referencia4G(cobertura, selecao);
    btnReferencia.disabled = nota === null;
    const formatar = valor => valor.toLocaleString('pt-BR', {maximumFractionDigits: 2});
    const periodo = cobertura?.periodo || '09/2026';
    if (selecao === 'todos') {
      const valores = municipios.map(({codigo, valor}) =>
        `${catalogo.municipios[codigo]}: ${valor === null ? 'sem dados' : formatar(valor) + '%'}`);
      const sugestao = nota === null ? 'Sugestão conjunta indisponível.' : `Nota V indicativa: ${nota} (a maior entre os municípios).`;
      referencia.textContent = `Referência Anatel · ${periodo} · moradores em área com sinal 4G. ${valores.join(' · ')}. ${sugestao}`;
    } else {
      referencia.textContent = nota === null ? 'Cobertura 4G municipal indisponível.'
        : `Referência Anatel · ${periodo}: ${formatar(municipios[0].valor)}% dos moradores em área com sinal 4G. Nota V indicativa: ${nota}.`;
    }
    return nota;
  }

  /** Marca a avaliação como pendente quando o cenário ou as notas mudam. */
  function invalidarResultado() {
    resultado.textContent = 'Preencha o cenário e as seis notas para calcular.';
    destaque.textContent = 'A avaliar';
  }

  const btnReferencia = painel.querySelector('[data-usar-referencia]');
  atualizarReferencia();
  form.addEventListener('input', invalidarResultado);
  form.elements.municipio.addEventListener('change', () => {
    form.elements.V.value = '';
    atualizarReferencia();
  });
  btnReferencia.addEventListener('click', () => {
    const nota = atualizarReferencia();
    if (nota !== null) form.elements.V.value = String(nota);
    invalidarResultado();
  });
  form.addEventListener('submit', evento => {
    evento.preventDefault();
    const dados = new FormData(form);
    const notas = Object.fromEntries(Object.keys(CRITERIOS).map(chave => [chave, Number(dados.get(chave))]));
    const risco = calcularMosler(notas);
    if (!risco || !['ativo', 'evento', 'fase'].every(campo => String(dados.get(campo)).trim())) return;
    destaque.textContent = `${risco.indice} · ${risco.classe}`;
    resultado.textContent = `ER ${risco.indice} de 1.250 · ${risco.classe}. Magnitude ${risco.magnitude} × fator de ocorrência ${risco.possibilidade}.`;
  });
}
