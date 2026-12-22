/** Camada independente dos indicadores municipais e das notas de risco. */
const arquivo = new URL('../data/setores_2022.geojson.gz', import.meta.url);
const formato = new Intl.NumberFormat('pt-BR', {maximumFractionDigits: 4});
const cores = ['#d2efdf', '#92d8bb', '#43b4a0', '#11817f', '#064860'];
const sigilo = '#c6b2dd', ausente = '#babfc2', zero = '#fff7de';
let carregamento;

/** Compartilha a malha entre os mapas, baixando-a só na primeira consulta. */
async function carregar() {
  const resposta = await fetch(arquivo);
  if (!resposta.ok) throw new Error('Falha na leitura dos setores');
  const bytes = new Uint8Array(await resposta.arrayBuffer());
  // O servidor pode já ter removido a compressão durante a transferência.
  if (bytes[0] !== 31 || bytes[1] !== 139) return new Response(bytes).json();
  const fluxo = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(fluxo).json();
}

/** Separa o zero e divide os valores positivos por quintis, sem repetir cortes. */
export function escalaSetores(valores) {
  const positivos = valores.filter(v => Number.isFinite(v) && v > 0).sort((a,b) => a-b);
  const limites = new Set();
  for (let i = 1; i <= 5 && positivos.length; i++) {
    limites.add(positivos[Math.ceil(positivos.length * i / 5) - 1]);
  }
  const faixas = [];
  if (valores.includes(0)) faixas.push({cor:zero, texto:'0', limite:0});
  let inicio = 0;
  for (const limite of limites) {
    const min = positivos[inicio];
    const cor = cores[limites.size === 1 ? 3 : Math.round([...limites].indexOf(limite)*4/(limites.size-1))];
    const texto = min === limite ? formato.format(min) : formato.format(min) + '–' + formato.format(limite);
    faixas.push({cor, texto, limite});
    while (positivos[inicio] <= limite) inicio++;
  }
  if (valores.includes('X')) faixas.push({cor:sigilo, texto:'Sigilo IBGE'});
  if (valores.includes(null)) faixas.push({cor:ausente, texto:'Sem dados'});
  return faixas;
}

/** Mantém separados os campos ausentes e os protegidos pelo IBGE. */
function descrever(valor, unidade) {
  if (valor === 'X') return 'Sigilo IBGE';
  if (valor == null) return 'Sem dados';
  return formato.format(valor) + ' ' + unidade;
}

/** Gera uma linha por setor com a unidade, a origem e o estado do valor. */
export function tabelaSetores(itens, campo, indice, municipio) {
  const linhas = [['codigo_municipio','nome_municipio','codigo_setor','situacao','tema','indicador',
    'codigo_indicador','valor','unidade','status','fonte','ano']];
  for (const {id, properties} of itens) {
    const codigo = id.slice(0,7);
    const valor = properties.valores[indice];
    const valido = Number.isFinite(valor);
    linhas.push([codigo, municipio(codigo), id, properties.situacao, campo.tema, campo.nome,
      campo.id, valido ? String(valor).replace('.', ',') : '', campo.unidade,
      valido ? (/^V|^AREA/.test(campo.id) ? 'Publicado' : 'Calculado') : descrever(valor), 'IBGE · Censo Demográfico', 2022]);
  }
  return '\ufeff' + linhas.map(linha => linha.map(v => '"' + String(v).replaceAll('"','""') + '"').join(';')).join('\r\n');
}

/** Acrescenta os filtros no mesmo painel que se abre no celular. */
function montarFiltros(painel) {
  painel.querySelector('.filters-heading').insertAdjacentHTML('afterend', `
    <div class="recorte-ibge" role="group" aria-label="Escala de consulta">
      <button type="button" aria-pressed="true">Geral</button>
      <button type="button" aria-pressed="false">Censo 2022 · Setores</button>
    </div>`);
  painel.querySelector('.fields-grid').insertAdjacentHTML('afterend', `
    <section class="filtros-ibge" hidden>
      <div class="field"><label for="ibge-tema">Tema do Censo 2022</label><select id="ibge-tema"></select></div>
      <div class="field"><label for="ibge-campo">Indicador por setor</label><select id="ibge-campo"></select></div>
      <div class="field"><label for="ibge-area">Situação do setor</label>
        <select id="ibge-area"><option value="">Todas</option></select></div>
      <div class="field"><label for="ibge-codigo">Setor censitário</label>
        <select id="ibge-codigo"><option value="">Todos os setores</option></select></div>
      <p class="resumo-ibge" role="status"></p>
      <button type="button" class="button" data-baixar-ibge>Exportar seleção em CSV</button>
      <a class="fonte-ibge" href="https://ftp.ibge.gov.br/Censos/Censo_Demografico_2022/Agregados_por_Setores_Censitarios/" target="_blank" rel="noopener">IBGE · Agregados por setor censitário ↗</a>
    </section>`);
  return {
    botoes:painel.querySelectorAll('.recorte-ibge button'), grupo:painel.querySelector('.filtros-ibge'),
    tema:painel.querySelector('#ibge-tema'), campo:painel.querySelector('#ibge-campo'),
    area:painel.querySelector('#ibge-area'), codigo:painel.querySelector('#ibge-codigo'),
    resumo:painel.querySelector('.resumo-ibge'), baixar:painel.querySelector('[data-baixar-ibge]')
  };
}

/** Instala os limites em cada mapa e a consulta temática na aba Território. */
export function criarSetores({mapa, elemento, painel, signal, municipio, render, aviso, baixar}) {
  const menu = elemento.querySelector('.basemap-options');
  const caixa = document.createElement('label');
  caixa.innerHTML = '<input type="checkbox"><span>Limites dos setores</span>';
  menu.prepend(caixa);
  const limites = caixa.querySelector('input');
  const filtros = painel && montarFiltros(painel);
  const legenda = document.createElement('div');
  legenda.className = 'legenda-ibge';
  legenda.hidden = true;
  elemento.querySelector('.map-canvas').append(legenda);
  const plano = mapa.createPane('setores');
  plano.style.zIndex = 416;
  const desenho = L.canvas({pane:'setores', padding:0.2});
  let base, camada, cidade, recorte = [], ativo = false, anterior = false, opacidade = 0.8;
  let pedido = 0;

  /** Afasta ou aproxima a vista conforme o município, a situação e o setor. */
  function enquadrar() {
    if (!ativo || !camada?.getLayers().length) return false;
    const direita = mapa.getSize().x >= 660 ? 172 : 14;
    mapa.fitBounds(camada.getBounds(), {animate:false, maxZoom:17,
      paddingTopLeft:[14,14], paddingBottomRight:[direita,20]});
    return true;
  }

  /** Mantém a seleção válida quando o usuário altera o município. */
  function listarSetores() {
    const {area, codigo} = filtros;
    const locais = base.features.filter(f => cidade === 'todos' || f.id.startsWith(cidade));
    const situacao = area.value, setor = codigo.value;
    area.replaceChildren(new Option('Todas',''));
    const tipos = new Set(locais.map(f => f.properties.situacao));
    for (const nome of ['Urbana','Rural','Massa de água']) {
      if (tipos.has(nome)) area.add(new Option(nome, nome));
    }
    if (tipos.has(situacao)) area.value = situacao;
    const opcoes = locais.filter(f => !area.value || f.properties.situacao === area.value);
    codigo.replaceChildren(new Option('Todos os setores (' + opcoes.length + ')',''),
      ...opcoes.map(f => new Option(f.id + ' · ' + municipio(f.id.slice(0,7)), f.id)));
    if (opcoes.some(f => f.id === setor)) codigo.value = setor;
  }

  /** Organiza somente os indicadores do tema escolhido. */
  function listarCampos() {
    const {campo, tema} = filtros;
    campo.replaceChildren();
    base.campos.forEach((c,i) => {
      if (c.tema === tema.value) campo.add(new Option(c.nome, i));
    });
  }

  /** Atualiza a chave de cores e informa a abrangência do indicador. */
  function apresentar(campo, faixas, valores) {
    const titulo = campo.tema === 'População' ? campo.nome + ' por setor' : campo.tema + ' · ' + campo.nome;
    elemento.querySelector('.map-layer-name').textContent = titulo;
    elemento.querySelector('.leaflet-map').setAttribute('aria-label', 'IBGE 2022 por setor · ' + titulo);
    const total = valores.length;
    const comValor = valores.filter(Number.isFinite).length;
    let resumo = comValor + ' de ' + total + ' setores com valor disponível.';
    if (total === 1) resumo = municipio(recorte[0].id.slice(0,7)) + ' · ' + descrever(valores[0], campo.unidade) + '.';
    if (['Abastecimento de água','Esgotamento sanitário','Destino do lixo'].includes(campo.tema)) {
      resumo += ' A contagem considera os domicílios particulares permanentes ocupados.';
    }
    if (campo.tema === 'Alfabetização') resumo += ' O cálculo requer todas as faixas de idade a partir dos 15 anos.';
    filtros.resumo.textContent = resumo;
    legenda.innerHTML = '<strong>IBGE 2022 · ' + campo.unidade + '</strong>' +
      faixas.map(f => `<span><i style="background:${f.cor}"></i>${f.texto}</span>`).join('');
    legenda.hidden = false;
  }

  /** Colore só os setores filtrados. No modo geral, desenha apenas as linhas. */
  function desenhar(ajustar = false) {
    if (camada) mapa.removeLayer(camada);
    camada = null;
    if (!base || (!ativo && !limites.checked)) return;
    recorte = base.features.filter(f => cidade === 'todos' || f.id.startsWith(cidade));
    const indice = ativo ? Number(filtros.campo.value) : 0;
    const campo = base.campos[indice];
    if (ativo) {
      const {area, codigo} = filtros;
      recorte = recorte.filter(f => (!area.value || f.properties.situacao === area.value)
        && (!codigo.value || f.id === codigo.value));
    }
    const valores = recorte.map(f => f.properties.valores[indice]);
    const faixas = escalaSetores(valores);
    if (ativo) apresentar(campo, faixas, valores);
    plano.style.pointerEvents = ativo ? 'auto' : 'none';
    camada = L.geoJSON(recorte, {
      pane:'setores', renderer:desenho, interactive:ativo, smoothFactor:0.25,
      style: f => {
        const valor = f.properties.valores[indice];
        const cor = valor === 'X' ? sigilo : valor == null ? ausente : faixas.find(t => valor <= t.limite).cor;
        return {color:'#203b47', opacity:0.78, weight:ativo ? 0.75 : 1.15, stroke:limites.checked,
          fill:ativo, fillColor:cor, fillOpacity:opacidade};
      },
      onEachFeature: (f, poligono) => {
        if (!ativo) return;
        const valor = descrever(f.properties.valores[indice], campo.unidade);
        poligono.bindPopup(() => {
          const ficha = document.createElement('div');
          ficha.innerHTML = `<strong>${municipio(f.id.slice(0,7))} · ${f.properties.situacao}</strong>
          <br>Setor ${f.id}<br>${campo.tema} · ${campo.nome}
          <span class="popup-value">${valor}</span>IBGE · Censo 2022`;
          const botao = document.createElement('button');
          botao.type = 'button';
          botao.className = 'text-button setor-foco';
          botao.textContent = filtros.codigo.value ? 'Ver todos os setores' : 'Ver este setor';
          botao.onclick = () => {
            filtros.codigo.value = filtros.codigo.value ? '' : f.id;
            desenhar(true);
          };
          ficha.append(botao);
          return ficha;
        }, {maxWidth:225});
      }
    }).addTo(mapa);
    if (ajustar) enquadrar();
  }

  /** Ignora respostas atrasadas após a troca de aba ou do modo de consulta. */
  async function atualizar(codigo, ajustar, transparencia) {
    const versao = ++pedido;
    const mudou = cidade !== codigo;
    cidade = codigo;
    opacidade = transparencia;
    mapa.getPane('municipalFills').style.display = ativo ? 'none' : '';
    if (!ativo && !limites.checked) return desenhar();
    if (!base) {
      if (ativo) {
        filtros.resumo.textContent = 'Carregando os setores do IBGE…';
        elemento.querySelector('.map-layer-name').textContent = 'Censo 2022 · Carregando setores…';
        filtros.baixar.disabled = true;
      }
      try {
        carregamento ||= carregar();
        const dados = await carregamento;
        if (signal.aborted || versao !== pedido) return;
        base = dados;
        if (filtros) {
          for (const tema of new Set(base.campos.map(c => c.tema))) filtros.tema.add(new Option(tema,tema));
          listarCampos();
          filtros.baixar.disabled = false;
        }
        ajustar = true;
      } catch {
        if (signal.aborted || versao !== pedido) return;
        carregamento = null;
        sair(true);
        render(true);
        aviso('Os setores do IBGE não carregaram. Tente novamente.');
        return;
      }
    }
    if (ativo && (mudou || ajustar)) {
      if (mudou) filtros.codigo.value = '';
      listarSetores();
    }
    desenhar(ajustar);
  }

  /** Alterna entre as camadas do painel e a consulta por setor. */
  function alternar(modo) {
    ativo = modo;
    painel.classList.toggle('setorial', modo);
    elemento.classList.toggle('setorial', modo);
    filtros.grupo.hidden = !modo;
    filtros.botoes[0].setAttribute('aria-pressed', String(!modo));
    filtros.botoes[1].setAttribute('aria-pressed', String(modo));
    if (!modo) legenda.hidden = true;
  }

  /** Restaura a visualização geral e, se solicitado, limpa os filtros do IBGE. */
  function sair(limpar = false) {
    if (ativo) {
      alternar(false);
      limites.checked = anterior;
    }
    if (!limpar) return;
    limites.checked = false;
    if (filtros && base) {
      filtros.area.value = filtros.codigo.value = '';
      filtros.tema.selectedIndex = 0;
      listarCampos();
    }
  }

  limites.addEventListener('change', () => {
    menu.parentElement.open = false;
    atualizar(cidade, false, opacidade);
  });
  if (filtros) {
    const {botoes, tema, campo, area, codigo, baixar:exportar} = filtros;
    botoes[0].onclick = () => { sair(); render(true); };
    botoes[1].onclick = () => {
      if (ativo) return;
      anterior = limites.checked;
      limites.checked = true;
      alternar(true);
      render(true);
    };
    tema.onchange = () => { listarCampos(); desenhar(); };
    campo.onchange = () => desenhar();
    area.onchange = () => { codigo.value = ''; listarSetores(); desenhar(true); };
    codigo.onchange = () => desenhar(true);
    exportar.onclick = () => {
      if (!base || !recorte.length) return;
      const indice = Number(campo.value);
      const indicador = base.campos[indice];
      baixar('ibge_setores_2022_' + indicador.id + '.csv', tabelaSetores(recorte, indicador, indice, municipio));
    };
    // O atalho do menu também abre o painel de consulta em telas pequenas.
    const atalho = document.createElement('button');
    atalho.className = 'text-button atalho-ibge';
    atalho.textContent = 'Censo 2022 por setor';
    atalho.type = 'button';
    atalho.onclick = () => {
      menu.parentElement.open = false;
      botoes[1].click();
      if (matchMedia('(max-width:900px)').matches && !document.fullscreenElement) {
        elemento.querySelector('.abrir-filtros').click();
      }
    };
    caixa.after(atalho);
  }
  return {atualizar, enquadrar, sair, get ativo() { return ativo; }};
}
