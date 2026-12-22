import {camadaVisivel, statusCamada} from './disponibilidade.js?v=mapa-tematico';
import {assistenteFurnas} from './assistente.js?v=sete-dimensoes-cabecalho-mobile3-med1-relatorios';
import {FAMILIAS,integrarCatalogo} from './dimensoes.js?v=mapa-tematico';
import {exibirReferencias} from './referencias.js?v=censo22';
import {criarSetores} from './setores.js?v=censo22';
import {iniciarMosler} from './mosler.js?v=cenarios9';
import {PERIMETROS} from './perimetros.js?v=prosa-objetiva4';
import {adicionarAreasFurnas} from './areas-furnas.js?v=cabecalho';
import {MUNICIPAL_STYLES,limitesProjeto,opcoesEnquadramento,adicionarLocalizador} from './mapa-projeto.js?v=fundos1';
import {FUNDOS_MAPA,normalizarFundo,criarControleFundos,adicionarSeletorFundo} from './fundos-mapa.js?v=cabecalho';
const ROOT = new URL('../', import.meta.url);
/** Encontra o primeiro elemento que atende ao seletor. */
const $ = (s, p = document) => p.querySelector(s);
/** Lista os elementos que atendem ao seletor. */
const $$ = (s, p = document) => [...p.querySelectorAll(s)];
/** Escapa caracteres especiais antes de inserir texto no HTML. */
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
/** Formata um valor do painel com precisão adequada à unidade. */
const format = (v, decimals = 2) => v == null || !Number.isFinite(Number(v)) ? '—' : Number(v).toLocaleString('pt-BR', {maximumFractionDigits: Number.isInteger(Number(v)) ? 0 : decimals});
/** Verifica se o valor é numérico e finito. */
const numeric = v => typeof v === 'number' && Number.isFinite(v);
/** Resolve um caminho relativo à raiz do observatório. */
const url = path => new URL(path, ROOT).href;
const glyphs = {
  map:'<path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3V6Zm6-3v15m6-12v15"/>',
  compare:'<path d="M4 4h6v16H4zM14 4h6v16h-6zM12 2v20"/>',
  chart:'<path d="M4 3v17h17M8 16v-5m5 5V6m5 10V9"/>',
  layers:'<path d="m3 7 9-5 9 5-9 5-9-5Zm0 5 9 5 9-5M3 17l9 5 9-5"/>',
  pin:'<path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Z"/><circle cx="12" cy="10" r="2"/>',
  people:'<circle cx="9" cy="8" r="3"/><path d="M3 21v-3a6 6 0 0 1 12 0v3m1-16a3 3 0 0 1 0 6m3 10v-3a6 6 0 0 0-2-4"/>',
  filter:'<path d="M4 6h16M7 12h10m-7 6h4"/><circle cx="8" cy="6" r="2" fill="currentColor"/><circle cx="16" cy="12" r="2" fill="currentColor"/>',
  download:'<path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/>',
  expand:'<path d="M8 3H3v5m13-5h5v5M3 16v5h5m8 0h5v-5"/>',
  target:'<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3"/>',
  info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10v1"/>',
  leaf:'<path d="M20 3S5 2 4 13c-1 9 12 10 15 1 1-4 1-11 1-11ZM4 21 16 8"/>',
  cloud:'<path d="M7 18a5 5 0 1 1 1-10 7 7 0 0 1 13 3 4 4 0 0 1-1 8H7Z"/>',
  database:'<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 4 16 4 16 0V5M4 12c0 4 16 4 16 0"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
  check:'<path d="m5 12 4 4L19 6"/>',
};
/** Retorna o ícone usado nos controles da interface. */
const icon = name => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${glyphs[name] || glyphs.info}</svg>`;
$$('[data-icon]').forEach(node => node.innerHTML = icon(node.dataset.icon));

let catalog, censo, geo, current, configApp;
let maps = [];
let atualizarMosler;
const params = new URLSearchParams(location.search);
/** Lê as preferências de mapa registradas neste navegador. */
const loadSaved = () => {try {return JSON.parse(localStorage.getItem('furnas-filtros') || '{}');} catch {return {};}};
const saved = loadSaved();
const state = {layer: params.get('camada') || saved.layer || 'populacao_2022_pessoas', city: params.get('municipio') || saved.city || 'todos', age: saved.age || '0 a 4 anos', opacity: saved.opacity ?? 72, basemap: normalizarFundo(saved.basemap), showVariable: saved.showVariable!==false, perimetro: Object.hasOwn(PERIMETROS,params.get('perimetro')||'')?params.get('perimetro'):''};
let page = document.body.dataset.page;
let cicloPagina;
const CITY_COLORS=Object.fromEntries(Object.entries(MUNICIPAL_STYLES).map(([code,style])=>[code,style.color]));
/** Lista os códigos dos dois municípios presentes no catálogo. */
const townCodes = () => ['1505536','1504208'].filter(code => catalog.municipios[code]);
/** Obtém o nome do município para a interface. */
const townName = code => catalog.municipios[code] || code;
/** Obtém o valor da camada, considerando município e faixa etária. */
function valueFor(layer, code) {
  if (statusCamada(layer, code, censo) !== 'disponivel') return null;
  if (layer.tipo === 'faixa_etaria') return censo.piramides[code]?.find(r => r.grupo_idade === state.age)?.[layer.sexo] ?? null;
  if (layer.tipo === 'municipal') return layer.valores?.[code] ?? null;
  const info = layer.territorios?.[code];
  return layer.tipo === 'raster_continuo' ? info?.estatisticas?.media ?? null : null;
}
/** Verifica a disponibilidade da variável no município selecionado. */
function statusFor(layer, code) {
  const status = statusCamada(layer, code, censo);
  if (status === 'disponivel' && layer.tipo === 'faixa_etaria' && !numeric(valueFor(layer, code))) return 'sem_informacao';
  return status;
}
/** Gera o rótulo de disponibilidade apresentado no catálogo. */
function availability(layer) {
  const n = townCodes().filter(c => statusFor(layer, c) === 'disponivel').length;
  if (n === 2) return '<span class="badge">Disponível</span>';
  if (n === 1) return '<span class="badge">Disponível em 1/2</span>';
  if (layer.status === 'fora_da_cobertura') return '<span class="badge neutral">Fora de cobertura</span>';
  return '<span class="badge pending">A integrar</span>';
}
/** Guarda os filtros e a visualização escolhida no navegador. */
function persist() {try {localStorage.setItem('furnas-filtros', JSON.stringify(state));} catch {}}
/** Exibe uma mensagem breve de retorno para a ação. */
function toast(message) {
  const box = $('#toast'); if (!box) return; box.textContent = message; box.hidden = false;
  clearTimeout(toast.timer); toast.timer = setTimeout(() => box.hidden = true, 3800);
}
/** Converte um valor relativo em cor da escala visual. */
function color(t) {
  const a = [204,234,220], b = [0,108,103];
  return `rgb(${a.map((v,i) => Math.round(v + (b[i]-v)*Math.max(0,Math.min(1,t)))).join(',')})`;
}
/** Determina a faixa comum exibida na legenda. */
function rangeFor(layer) {
  if (layer.escala) return [layer.escala.min, layer.escala.max];
  const values = townCodes().map(c => valueFor(layer,c)).filter(numeric);
  return values.length ? [Math.min(...values), Math.max(...values)] : [0,1];
}
/** Define o rótulo da unidade na visualização. */
function unitLabel(layer) {return layer.tipo === 'raster_categorico' ? 'Classes mapeadas' : layer.unidade || '';}
/** Descreve o tipo de leitura que a camada permite. */
function captionFor(layer) {
  if (layer.tipo === 'raster_categorico') return 'As cores representam categorias; não são uma escala numérica de risco.';
  if (layer.tipo === 'raster_continuo') return 'Resumo: média dos pixels válidos. A imagem é uma visualização do raster.';
  return 'Valor agregado por município. O preenchimento não representa variação dentro do território.';
}
/** Formata o valor a ser mostrado ao selecionar um município. */
function displayValue(layer, code) {
  if (statusFor(layer, code) !== 'disponivel') return 'Sem dados';
  if (layer.tipo === 'raster_categorico') {
    const counts = layer.territorios?.[code]?.estatisticas?.classes || [];
    const top = [...counts].sort((a,b) => b.n_pixels-a.n_pixels)[0];
    return top ? layer.legenda?.[String(top.codigo)]?.rotulo || String(top.codigo) : '—';
  }
  return format(valueFor(layer,code));
}
/** Lista as faixas etárias que podem ser selecionadas. */
function ageValues() {return censo.piramides[townCodes()[0]].map(r=>r.grupo_idade);}

// Os títulos curtos cabem nos botões. O filtro conserva os nomes completos.
const titulosCurtos = {
  geoespacial: 'Infraestrutura',
  conectividade: 'Conectividade'
};

// A unidade comum aos dois valores aparece uma vez, junto ao indicador.
const indicadoresCurtos = {
  pncp_2025_contratos: 'Contratos públicos',
  populacao_2022_pessoas: 'População em 2022',
  caged_2025__total__saldo: 'Saldo de empregos',
  bio_12: 'Chuva anual (mm)',
  sinesp_2025__homicidio_doloso_vitimas: 'Vítimas de homicídio doloso',
  anatel_rod_fed__malha_referencia_km: 'Rodovias federais (km)',
  anatel_smp_202609__4g_moradores_pct: 'Moradores com 4G (%)'
};

/** Preenche os filtros e conecta os cartões das dimensões ao mapa. */
function prepararDimensoes() {
  const familias = Object.entries(FAMILIAS);
  const opcoes = familias.map(([id, item]) =>
    `<option value="${id}">${esc(item.nome)}</option>`).join('');
  if ($('#familia')) $('#familia').innerHTML = opcoes;
  if ($('#catalog-family')) $('#catalog-family').innerHTML = '<option value="todos">Todas as dimensões</option>' + opcoes;
  const grade = $('[data-dimensoes]');
  if (!grade) return;

  for (const [id, familia] of familias) {
    const camada = catalog.camadas.find(l => l.id === familia.destaque)
      || catalog.camadas.find(l => l.familia === id);
    if (!camada) continue;
    const botao = document.createElement('button');
    botao.type = 'button';
    botao.className = 'dimensao-card';
    botao.dataset.family = id;
    botao.dataset.camada = camada.id;
    botao.title = familia.nome + ' · ' + camada.nome;
    const nome = titulosCurtos[id] || familia.nome;
    const indicador = indicadoresCurtos[camada.id] || camada.nome;
    botao.innerHTML = `
      <span class="dimensao-titulo">
        <span class="dimensao-icone" aria-hidden="true">${icon(familia.icone)}</span>
        <strong>${esc(nome)}</strong>
      </span>
      <small>${esc(indicador)}</small>
      <span class="dimensao-valor" data-dimensao-valor></span>`;

    // A troca mantém o município e descarta a busca do tema anterior.
    botao.addEventListener('click', () => {
      maps.forEach(m => m.setores.sair());
      state.layer = camada.id;
      $('#familia').value = camada.familia;
      $('#buscar-variavel').value = '';
      fillThemes(camada.tema);
      updateLayerList(false);
    });
    grade.append(botao);
  }
  prepararFiltrosMoveis();
}

/** Usa os mesmos campos no painel lateral e na janela do celular. */
function prepararFiltrosMoveis() {
  const janela = $('#filtros-moveis');
  const painel = $('.filters-panel');
  const abrir = $('.abrir-filtros');
  if (!janela || !painel || !abrir) return;
  const estreita = matchMedia('(max-width: 900px)');
  // O botão fica junto ao título do indicador, inclusive após voltar de outra aba.
  abrir.addEventListener('click', () => {
    janela.prepend(painel);
    janela.showModal();
    painel.scrollTop = 0;
  });
  $('.ver-mapa', janela).addEventListener('click', () => janela.close());
  janela.addEventListener('close', () => janela.after(painel));

  // Ao girar a tela ou mudar de aba, libera o foco e a rolagem da página.
  estreita.addEventListener('change', () => janela.close(), {signal: cicloPagina.signal});
  cicloPagina.signal.addEventListener('abort', () => janela.close(), {once: true});
}

/** Mantém os indicadores de destaque alinhados com o recorte municipal. */
function atualizarDimensoes() {
  const codigos = state.city === 'todos' ? townCodes() : [state.city];
  for (const botao of $$('.dimensao-card')) {
    const camada = catalog.camadas.find(l => l.id === botao.dataset.camada);
    const valores = $('[data-dimensao-valor]', botao);
    if (valores.dataset.recorte !== state.city) {
      valores.dataset.recorte = state.city;
      valores.innerHTML = codigos.map(codigo => `
        <span class="dimensao-municipio">
          <span>${esc(townName(codigo))}</span>
          <b>${esc(displayValue(camada, codigo))}</b>
        </span>`).join('');
    }
    botao.setAttribute('aria-pressed', String(!maps.some(m => m.setores.ativo) && current.familia === botao.dataset.family));
  }
}

/** Inicializa os filtros e aplica as alterações ao mapa. */
function setupControls() {
  const layer = catalog.camadas.find(l => l.id === state.layer) || catalog.camadas[0];
  if(!layer) throw new Error('Nenhuma variável disponível. Execute scripts/verificar_disponibilidade.py depois de integrar os dados.');
  state.layer = layer.id;
  if (!catalog.municipios[state.city]) state.city = 'todos';
  if (!ageValues().includes(state.age)) state.age = ageValues()[0];
  $$('#familia option').forEach(option=>option.disabled=!catalog.camadas.some(l=>l.familia===option.value));
  $$('.theme-card[data-family]').forEach(button=>button.disabled=!catalog.camadas.some(l=>l.familia===button.dataset.family));
  $('#familia').value = layer.familia;
  fillThemes(layer.tema);
  if ($('#municipio')) $('#municipio').value = state.city;
  if ($('#opacidade')) $('#opacidade').value = state.opacity;
  if ($('#faixa-etaria')) $('#faixa-etaria').innerHTML = ageValues().map(v=>`<option${v===state.age?' selected':''}>${esc(v)}</option>`).join('');
  $('#familia').addEventListener('change', () => {$('#buscar-variavel') && ($('#buscar-variavel').value=''); fillThemes(); updateLayerList(true);});
  $('#tema').addEventListener('change', () => updateLayerList(true));
  $('#buscar-variavel')?.addEventListener('input', () => updateLayerList(false));
  $('#variavel').addEventListener('change', e => {state.layer=e.target.value; render();});
  $('#municipio')?.addEventListener('change', e => {state.city=e.target.value; render(true);});
  $('#faixa-etaria')?.addEventListener('change', e => {state.age=e.target.value; render();});
  $('#opacidade')?.addEventListener('input', e => {state.opacity=Number(e.target.value); $('#opacidade-valor').textContent=state.opacity+'%'; maps.forEach(m=>m.setOpacity(state.opacity/100)); persist();});
  $('#limpar-filtros')?.addEventListener('click', () => {maps.forEach(m => m.setores.sair(true));const initial=catalog.camadas.find(l=>l.id==='populacao_2022_pessoas')||catalog.camadas[0];state.layer=initial.id;state.city='todos';state.opacity=72;state.basemap='calor';maps.forEach(map=>map.setBasemap());state.age=ageValues()[0];$('#familia').value=initial.familia;fillThemes(initial.tema);if($('#municipio'))$('#municipio').value='todos';if($('#buscar-variavel'))$('#buscar-variavel').value='';if($('#opacidade'))$('#opacidade').value=72;if($('#faixa-etaria'))$('#faixa-etaria').value=state.age;updateLayerList(false);render(true);});
  $('#exportar-selecao')?.addEventListener('click',exportSelection);
  $$('.theme-card[data-family]').forEach(btn=>btn.addEventListener('click',()=>{$('#familia').value=btn.dataset.family;fillThemes();updateLayerList(true);$('#familia').focus();window.scrollTo({top:180,behavior:'smooth'});}));
  updateLayerList(false);
}
/** Carrega os temas da dimensão selecionada. */
function fillThemes(selected = '') {
  const family = $('#familia').value;
  const items = Object.entries(catalog.temas).filter(([id,v])=>v.familia===family && catalog.camadas.some(l=>l.tema===id));
  $('#tema').innerHTML = '<option value="todos">Todos os temas</option>' + items.map(([id,v])=>`<option value="${esc(id)}"${id===selected?' selected':''}>${esc(v.nome)}</option>`).join('');
}
/** Atualiza a lista de camadas depois de aplicar os filtros. */
function updateLayerList(forceFirst) {
  const family = $('#familia').value, theme=$('#tema').value;
  const search=($('#buscar-variavel')?.value||'').normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase();
  const items = catalog.camadas.filter(l=>l.familia===family && (theme==='todos'||l.tema===theme) && (l.nome+' '+l.unidade).normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase().includes(search));
  const select=$('#variavel');
  if(!items.length){select.innerHTML='<option value="">Nenhuma variável encontrada</option>';select.disabled=true;return;}
  select.disabled=false;
  if(forceFirst || !items.some(l=>l.id===state.layer)) state.layer=items.find(l=>l.id==='populacao_2022_pessoas')?.id || items.find(l=>l.periodo==='2022')?.id || items[0].id;
  select.innerHTML=items.map(l=>`<option value="${esc(l.id)}"${l.id===state.layer?' selected':''}>${esc(l.nome)}${l.unidade&&l.unidade!=='classe'?' ('+esc(l.unidade)+')':''}</option>`).join('');
  render();
}

/** Mantém o preenchimento ativo no modo temático e aplica a opção dos outros fundos. */
function opacidadeTematica(opacidade) {
  if(state.basemap==='calor')return Math.max(.35,opacidade);
  return state.showVariable?opacidade:0;
}

/** Distingue ausência de dado, raster e número publicado no preenchimento do município. */
function preenchimentoTematico(layer,codigo,[min,max],opacidade) {
  if(statusFor(layer,codigo)!=='disponivel'){
    return {stroke:false,fill:true,fillColor:'#aab8b5',fillOpacity:opacidade*.5};
  }
  if(layer.tipo.startsWith('raster'))return {stroke:false,fill:false,fillOpacity:0};
  const valor=valueFor(layer,codigo);
  const posicao=max===min ? .65 : (valor-min)/(max-min);
  return {stroke:false,fill:true,fillColor:color(posicao),fillOpacity:opacidade};
}

class TerritoryMap {
  /** Inicializa a instância e registra a configuração recebida. */
  constructor(element, fixedCity=null, areas) {
    this.element=element; this.fixedCity=fixedCity;
    this.projectBounds=limitesProjeto(areas);
    const canvas=$('.leaflet-map',element);
    this.map=L.map(canvas,{zoomControl:false,scrollWheelZoom:false,minZoom:5,maxZoom:17,zoomSnap:.25});
    // O gesto vertical rola a página. Em tela cheia, um dedo arrasta o mapa.
    const toque = matchMedia('(max-width: 900px) and (pointer: coarse)');
    const ajustarGestos = () => {
      const rolarPagina = toque.matches && !document.fullscreenElement && document.fullscreenEnabled;
      if (rolarPagina) this.map.dragging.disable();
      else this.map.dragging.enable();
    };
    const eventos = {signal: cicloPagina.signal};
    toque.addEventListener('change', ajustarGestos, eventos);
    document.addEventListener('fullscreenchange', ajustarGestos, eventos);
    ajustarGestos();
    this.map.attributionControl.setPrefix(false);
    this.map.createPane('naturalBase').style.zIndex=210;
    this.map.getPane('naturalBase').style.pointerEvents='none';
    this.map.createPane('municipalFills').style.zIndex=410;
    this.map.createPane('referenceLabels').style.zIndex=415;
    this.map.getPane('referenceLabels').style.pointerEvents='none';
    this.map.createPane('outlineCasing').style.zIndex=420;
    this.map.getPane('outlineCasing').style.pointerEvents='none';
    this.map.createPane('municipalOutlines').style.zIndex=430;
    this.map.getPane('municipalOutlines').style.pointerEvents='none';
    L.control.zoom({position:'topleft'}).addTo(this.map);
    if(!fixedCity)this.locator=adicionarLocalizador($('.map-canvas',element),geo,areas);
    const legend=$('.map-legend',element);
    legend.setAttribute('aria-label','Cores dos limites municipais');
    legend.innerHTML=townCodes().map(code=>`<div class="municipality-key" data-limite="${code}"><i style="--municipality-color:${CITY_COLORS[code]}"></i><span>${esc(townName(code))}</span></div>`).join('');
    $('.map-note',element)?.remove();
    this.basemapController=criarControleFundos(this.map,{onError:toast});
    this.basemapSelector=adicionarSeletorFundo($('.map-canvas',element),{
      fundo:state.basemap,
      signal:cicloPagina.signal,
      mostrarVariavel:state.showVariable,
      onChange:id=>{
        state.basemap=id;
        if(id==='calor') state.opacity=state.opacity||72;
        maps.forEach(map=>map.setBasemap());
        render();
      },
      onVisibility:visible=>{
        state.showVariable=visible;
        if(visible&&!state.opacity)state.opacity=72;
        maps.forEach(map=>map.basemapSelector.update(state.basemap,visible));
        render();
      }
    });
    this.setBasemap();
    const signal=cicloPagina.signal;
    // O mapa comparativo recebe os contornos. O painel principal também filtra os indicadores.
    this.setores = criarSetores({
      mapa:this.map, elemento:element, painel:fixedCity ? null : $('.filters-panel'),
      signal, municipio:townName, aviso:toast, baixar:download,
      render: ajustar => {
        if (this.setores.ativo) {
          state.showVariable = true;
          state.opacity ||= 72;
          this.basemapSelector.update(state.basemap, true);
        }
        render(ajustar);
      }
    });
    adicionarAreasFurnas(this.map,legend,url('data/areas_furnas.geojson'),{signal,onSelect:id=>{state.perimetro=id; atualizarMosler?.(state.city,id);}}).then(areas=>{if(signal.aborted)return;this.areasFurnas=areas;if(state.perimetro)areas.focus(state.perimetro);else this.fit();}).catch(error=>{if(signal.aborted)return;console.warn('Áreas Furnas:',error);toast('As demarcações das ADAs não carregaram. Confira o arquivo de áreas Furnas.');});
    this.overlays=[];this.drawn=false;

    // A rotação do celular e a tela cheia alteram o espaço disponível.
    const tamanho = new ResizeObserver(() => {
      if (signal.aborted) return;
      this.map.invalidateSize({pan: false});
      if (!state.perimetro) this.fit();
    });
    tamanho.observe(canvas);
    signal.addEventListener('abort', () => tamanho.disconnect(), {once: true});
    $('[data-recenter]',element)?.addEventListener('click',()=>this.fit());
    $('[data-fullscreen]',element)?.addEventListener('click',async()=>{try{await $('.map-canvas',element).requestFullscreen();this.map.invalidateSize();}catch{toast('Use o botão de tela cheia do seu navegador.');}});
    document.addEventListener('fullscreenchange',()=>this.map.invalidateSize(),{signal});
  }
  /** Troca o mapa de fundo e conserva as sobreposições. */
  async setBasemap() {
    const selected=state.basemap;
    this.basemapSelector.update(selected,state.showVariable);
    if(await this.basemapController.set(selected)){
      $('.leaflet-map',this.element).classList.toggle('modo-calor',selected==='calor');
      $('.panel-title p',this.element).textContent=FUNDOS_MAPA.find(f=>f.id===selected).legenda;
    }
  }
  /** Libera os recursos do mapa quando a aba perde o conteúdo. */
  destroy() {
    this.basemapController.dispose();
    this.map.remove();
  }
  /** Enquadra os limites relevantes no mapa. */
  fit() {
    if(this.setores?.enquadrar() || !this.projectBounds)return;
    // A legenda abaixo do mapa não ocupa espaço sobre os polígonos.
    const legenda = $('.map-legend', this.element);
    const sobreposta = getComputedStyle(legenda).position === 'absolute';
    const options = opcoesEnquadramento(
      this.map.getSize().x,
      this.locator?.getBoundingClientRect(),
      sobreposta ? legenda.getBoundingClientRect() : {}
    );
    this.map.fitBounds(this.projectBounds,options);
  }
  /** Ajusta a transparência da camada ativa. */
  setOpacity(opacity) {
    const visibleOpacity=opacidadeTematica(opacity);
    if(this.polygons&&current)this.polygons.eachLayer(poligono=>{
      const codigo=poligono.feature.properties.codigo_municipio;
      poligono.setStyle(preenchimentoTematico(current,codigo,rangeFor(current),visibleOpacity));
    });
    this.overlays.forEach(l=>l.setOpacity(visibleOpacity));
  }
  /** Atualiza o conteúdo com os dados e filtros atuais. */
  draw(layer, fit=false) {
    if(this.polygons)this.map.removeLayer(this.polygons);
    if(this.casing)this.map.removeLayer(this.casing);
    if(this.outlines)this.map.removeLayer(this.outlines);
    this.overlays.forEach(l=>this.map.removeLayer(l));this.overlays=[];
    const code=this.fixedCity || state.city;
    const features=geo.features.filter(f=>code==='todos'||f.properties.codigo_municipio===code);
    const [min,max]=rangeFor(layer);
    const thematicOpacity=opacidadeTematica(state.opacity/100);
    this.polygons=L.geoJSON({type:'FeatureCollection',features},{
      style:feature=>preenchimentoTematico(layer,feature.properties.codigo_municipio,[min,max],thematicOpacity),
      pane:'municipalFills',
      onEachFeature:(feature,polygon)=>{
        const c=feature.properties.codigo_municipio;
        polygon.bindPopup(`<strong>${esc(townName(c))}</strong><br><span style="font-size:.75rem">IBGE ${esc(c)}</span><span class="popup-value">${esc(displayValue(layer,c))}</span>${statusFor(layer,c)==='disponivel'?esc(layer.tipo==='raster_categorico'?'Classe predominante':unitLabel(layer)):''}<br><span style="font-size:.72rem;color:#647879">${esc(layer.periodo)}</span>`);
      },
    }).addTo(this.map);
    if(layer.tipo.startsWith('raster')) {
      features.forEach(feature=>{
        const info=layer.territorios?.[feature.properties.codigo_municipio];
        if(statusFor(layer,feature.properties.codigo_municipio)==='disponivel'&&info.imagem&&info.bounds){
          const overlay=L.imageOverlay(url(info.imagem),info.bounds,{opacity:thematicOpacity,interactive:false,pane:'municipalFills'}).addTo(this.map);
          overlay.on('error',()=>toast('Não foi possível carregar esta imagem. Execute a verificação de disponibilidade.'));
          this.overlays.push(overlay);
        }
      });
    }
    this.casing=L.geoJSON({type:'FeatureCollection',features},{pane:'outlineCasing',interactive:false,style:{color:'#ffffff',weight:5.3,opacity:.88,fill:false}}).addTo(this.map);
    this.outlines=L.geoJSON({type:'FeatureCollection',features},{pane:'municipalOutlines',interactive:false,style:feature=>({color:CITY_COLORS[feature.properties.codigo_municipio],dashArray:null,weight:2.5,opacity:1,fill:false})}).addTo(this.map);
    $('.map-layer-name',this.element).textContent=this.fixedCity?townName(this.fixedCity):layer.nome;
    $('.leaflet-map',this.element).setAttribute('aria-label','Mapa interativo · '+layer.nome+(this.fixedCity?' · '+townName(this.fixedCity):''));
    this.setores.atualizar(code, fit, thematicOpacity);
    if(!this.drawn||fit){this.fit();this.drawn=true;}
  }
}

/** Gera a legenda da variável ativa. */
function legendHTML(layer) {
  const [min,max]=rangeFor(layer);
  if(layer.tipo==='raster_categorico')return `<h4>${esc(layer.nome)}</h4><div class="legend-categories">${Object.entries(layer.legenda||{}).map(([c,l])=>`<div class="legend-item"><i class="swatch" style="background:${esc(l.cor)}"></i><span>${esc(l.rotulo)}</span></div>`).join('')}</div><div class="legend-foot">Sem informação: transparente</div>`;
  if(min===max&&townCodes().some(c=>numeric(valueFor(layer,c)))){
    const validos=townCodes().filter(c=>numeric(valueFor(layer,c)));
    return `<h4>${esc(layer.nome)}</h4><div class="legend-item"><i class="swatch" style="background:${color(.65)}"></i><span>${format(min)} ${esc(unitLabel(layer))}</span></div><div class="legend-foot">${validos.length===2?'Mesmo valor nos dois municípios':'Um município com dados'}</div>`;
  }
  const gradient=layer.escala?.cores?.length?`linear-gradient(90deg,${layer.escala.cores.join(',')})`:'';
  return `<h4>${esc(layer.tipo==='faixa_etaria'?state.age:layer.nome)} · ${esc(layer.unidade||'')}</h4><div class="legend-gradient"${gradient?` style="background:${esc(gradient)}"`:''}></div><div class="legend-range"><span>${format(min)}</span><span>${format(max)}</span></div><div class="legend-foot">${layer.tipo==='raster_continuo'?'Escala compartilhada pelos municípios':'Valores municipais · '+esc(layer.periodo)}</div>`;
}
/** Atualiza mapa, legenda, valores municipais e comparação. */
function render(fit=false) {
  if(state.basemap==='calor')state.opacity=Math.max(35,state.opacity);
  current=catalog.camadas.find(l=>l.id===state.layer);if(!current)return;
  atualizarDimensoes();
  atualizarMosler?.(state.city, state.perimetro);
  persist();
  if($('#faixa-field'))$('#faixa-field').hidden=current.tipo!=='faixa_etaria';
  if($('#fonte-atual'))$('#fonte-atual').textContent=current.fonte;
  if($('#periodo-atual'))$('#periodo-atual').textContent=(current.fonte==='WorldClim'?'Série histórica: ':'')+current.periodo;
  if($('#layer-description')){
    const missing=townCodes().every(c=>statusFor(current,c)!=='disponivel');
    $('#layer-description').hidden=current.fonte==='WorldClim'&&!current.observacao;
    $('#layer-description').innerHTML=esc(current.observacao||captionFor(current))+(missing?' <a href="./dados.html#guia">Ver disponibilidade e integração.</a>':'');
  }
  if($('#opacidade')){
    $('#opacidade').min=state.basemap==='calor'?35:0;
    $('#opacidade').value=state.opacity;
  }
  if($('#opacidade-valor'))$('#opacidade-valor').textContent=state.opacity+'%';
  if($('#variable-legend'))$('#variable-legend').innerHTML=legendHTML(current);
  if($('#layer-availability')){
    const absent=townCodes().filter(code=>statusFor(current,code)!=='disponivel');
    $('#layer-availability').hidden=!absent.length;
    $('#layer-availability').textContent=absent.length?'Sem dados para '+absent.map(townName).join(' e ')+'.':'';
  }
  maps.forEach(m=>m.draw(current,fit));
  // No celular, a própria legenda mostra os valores da variável em uso.
  for (const code of townCodes()) {
    const chave = $('[data-limite="' + code + '"]');
    if (chave && page === 'territorio') {
      chave.querySelector('b')?.remove();
      if (state.city === 'todos' || state.city === code) {
        const valor = document.createElement('b');
        const unidade = current.tipo === 'raster_categorico' ? ' (predominante)' : ' ' + unitLabel(current);
        valor.textContent = displayValue(current, code) + (statusFor(current, code) === 'disponivel' ? unidade : '');
        chave.append(valor);
      }
    }
    const container=$(`[data-value-city="${code}"]`);
    if(container){$('strong',container).textContent=displayValue(current,code);$('small',container).textContent=statusFor(current,code)!=='disponivel'?'':current.tipo==='raster_categorico'?'classe predominante':unitLabel(current);}
  }
  if($('#comparison-content'))renderComparison($('#comparison-content'),current);
  if($('#selected-title'))$('#selected-title').textContent=current.nome;
  if($('#selected-caption'))$('#selected-caption').textContent=`${current.fonte} · ${current.periodo} · ${captionFor(current)}`;
}
/** Gera uma mensagem para uma visualização sem dados. */
function emptyHTML(text='Integre os arquivos desta camada para visualizar os resultados.') {return `<div class="empty-state">${icon('layers')}<strong>Dados ainda não disponíveis</strong>${esc(text)}<br><a href="./dados.html#guia" class="button" style="margin-top:14px">Consultar dados e fontes</a></div>`;}
/** Desenha a comparação municipal da variável selecionada. */
function renderComparison(node,layer) {
  const codes=townCodes();
  if(layer.tipo==='raster_categorico'){
    node.innerHTML=`<div class="category-charts">${codes.map(code=>{
      const stats=statusFor(layer,code)==='disponivel'?layer.territorios?.[code]?.estatisticas:null, counts=stats?.classes||[];
      return `<div><h3>${esc(townName(code))}</h3><div style="max-height:390px;overflow:auto">${counts.length?[...counts].sort((a,b)=>b.n_pixels-a.n_pixels).map(c=>{
        const item=layer.legenda[String(c.codigo)]||{rotulo:String(c.codigo),cor:'#a9b3af'};
        const pct=stats.n_pixels?100*c.n_pixels/stats.n_pixels:0;
        return `<div class="class-bar"><div class="class-bar-label"><span>${esc(item.rotulo)}</span><b>${format(pct)}%</b></div><div class="bar-track"><div class="bar-fill" style="background:${esc(item.cor)};width:${pct}%"></div></div></div>`;
      }).join(''):emptyHTML()}</div></div>`;
    }).join('')}</div><p class="bar-caption">Distribuição dos pixels válidos. Não corresponde automaticamente ao percentual da área municipal. Pixels sem informação são excluídos do denominador.</p>`;return;
  }
  const values=codes.map(code=>valueFor(layer,code));
  if(values.every(v=>v==null)){node.innerHTML=emptyHTML();return;}
  const max=Math.max(...values.filter(numeric).map(Math.abs),1);
  let comparison='';
  if(values.every(numeric)){
    const difference=values[1]-values[0];
    comparison=`Diferença de ${format(Math.abs(difference),2)} ${esc(layer.unidade==='%'?'pontos percentuais':layer.unidade||'unidades')} entre os municípios.`;
  }
  node.innerHTML=`<div class="simple-bars">${codes.map((code,i)=>`<div class="simple-bar"><span>${esc(townName(code))}</span><div class="bar-track"><div class="bar-fill" style="width:${numeric(values[i])?Math.abs(values[i])/max*100:0}%"></div></div><span class="bar-value">${numeric(values[i])?format(values[i]):'Sem dados'}${layer.unidade==='%'&&values[i]!=null?'%':''}</span></div>`).join('')}</div><p class="bar-caption">${comparison} ${esc(captionFor(layer))}${layer.tipo==='faixa_etaria'?' Faixa: '+esc(state.age)+'.':''}</p>`;
}

/** Entrega ao navegador o arquivo gerado no painel. */
function download(name,text,type='text/csv;charset=utf-8') {
  const blob=new Blob([text],{type});const href=URL.createObjectURL(blob),a=document.createElement('a');a.href=href;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(href),1000);
}
/** Escapa o valor de uma célula do CSV de exportação. */
const csvCell = value => '"'+String(value??'').replaceAll('"','""')+'"';
/** Exporta o recorte e a variável atualmente selecionados. */
function exportSelection() {
  const codes=state.city==='todos'||page!=='territorio'?townCodes():[state.city];
  let rows;
  if(current.tipo==='raster_categorico'){
    rows=[['codigo_municipio','nome_municipio','variavel','periodo','codigo_classe','rotulo','n_pixels','percentual_pixels_validos','status']];
    codes.forEach(c=>{
      const stats=statusFor(current,c)==='disponivel'?current.territorios?.[c]?.estatisticas:null;
      if(!stats?.classes?.length)rows.push([c,townName(c),current.nome,current.periodo,'','','','',statusFor(current,c)]);
      else stats.classes.forEach(r=>rows.push([c,townName(c),current.nome,current.periodo,r.codigo,current.legenda[String(r.codigo)]?.rotulo||r.codigo,r.n_pixels,100*r.n_pixels/stats.n_pixels,statusFor(current,c)]));
    });
  }else{
    rows=[['codigo_municipio','nome_municipio','variavel','periodo','valor','unidade','faixa_etaria','status'],...codes.map(c=>[c,townName(c),current.nome,current.periodo,valueFor(current,c),current.unidade,current.tipo==='faixa_etaria'?state.age:'',statusFor(current,c)])];
  }
  download(`furnas_${current.id}.csv`,'\ufeff'+rows.map(row=>row.map(csvCell).join(';')).join('\r\n'));toast('Tabela da seleção exportada.');
}

/** Atualiza as contagens de dados disponíveis no painel. */
function renderKPIs() {
  const codes=townCodes(), total=codes.reduce((n,c)=>n+censo.municipios[c].populacao_2022_pessoas,0);
  $$('[data-kpi="populacao"]').forEach(n=>n.textContent=format(total));
  $$('[data-kpi="censo"]').forEach(n=>n.textContent=catalog.camadas.filter(l=>l.fonte==='IBGE · Censo').length);
  $$('[data-kpi="camadas"]').forEach(n=>n.textContent=catalog.camadas.filter(l=>l.tipo.startsWith('raster')).length);
  $$('[data-kpi="municipios"]').forEach(n=>n.textContent=codes.length);
  $$('[data-family-count]').forEach(n=>n.textContent=catalog.camadas.filter(l=>l.familia===n.dataset.familyCount).length);
}
/** Ajusta o desenho à coluna para manter os dois lados do gráfico visíveis no celular. */
function larguraGrafico(node) {
  return Math.max(300,Math.min(580,node.clientWidth));
}
/** Desenha a trajetória populacional dos dois municípios. */
function growthChart() {
  const node=$('#growth-chart');if(!node)return;
  const years=configApp.anos_populacao.filter(year=>catalog.camadas.some(layer=>layer.id===`populacao_${year}_pessoas`)),codes=townCodes();
  if(years.length<2){node.innerHTML=emptyHTML('Sem anos suficientes para comparar a população.');return;}
  const max=Math.max(...codes.flatMap(c=>years.map(y=>censo.municipios[c][`populacao_${y}_pessoas`]).filter(numeric)))*1.12;
  const W=larguraGrafico(node),H=285,left=56,top=18,bottom=35,right=20,pw=W-left-right,ph=H-top-bottom;
  const x=y=>left+(y-years[0])/(years.at(-1)-years[0])*pw,y=v=>top+ph-v/max*ph;
  let svg=`<svg class="chart-svg" style="min-width:0" viewBox="0 0 ${W} ${H}" role="img" aria-label="População dos municípios nos censos de ${years[0]} a ${years.at(-1)}.">`;
  for(let i=0;i<=3;i++){const v=i*100000,yy=y(v);if(yy>=top)svg+=`<line x1="${left}" x2="${W-right}" y1="${yy}" y2="${yy}" stroke="#e2eae6"/><text x="${left-10}" y="${yy+4}" text-anchor="end" fill="#788c86" font-size="11">${format(v/1000)} mil</text>`;}
  years.forEach(v=>svg+=`<text x="${x(v)}" y="${H-8}" text-anchor="middle" fill="#788c86" font-size="11">${v}</text>`);
  codes.forEach((c,i)=>{
    const values=years.map(yr=>({yr,v:censo.municipios[c][`populacao_${yr}_pessoas`]})),col=i?'#bd7959':'#007d7d';
    let path='',started=false;
    values.forEach(r=>{if(!numeric(r.v)){started=false;return;}path+=`${started?'L':'M'}${x(r.yr)},${y(r.v)} `;started=true;});
    svg+=`<path d="${path}" fill="none" stroke="${col}" stroke-width="3"/>`;
    values.filter(r=>numeric(r.v)).forEach(r=>svg+=`<circle cx="${x(r.yr)}" cy="${y(r.v)}" r="4" fill="${col}" stroke="white" stroke-width="2"><title>${esc(townName(c))} · ${r.yr}: ${format(r.v)} pessoas</title></circle>`);
  });
  node.innerHTML=svg+'</svg>';
}
/** Desenha a pirâmide etária do município selecionado. */
function pyramidChart() {
  const node=$('#pyramid-chart');if(!node)return;
  const code=$('#pyramid-city').value, rows=[...censo.piramides[code]].reverse();
  const max=Math.max(...rows.flatMap(r=>[r.feminina,r.masculina]).filter(numeric))*1.1;
  const W=larguraGrafico(node),H=352,mid=W/2,side=mid-54,rh=13,top=14;
  let svg=`<svg class="chart-svg" style="min-width:0" viewBox="0 0 ${W} ${H}" role="img" aria-label="Pirâmide etária de ${esc(townName(code))}. Homens à esquerda, mulheres à direita.">`;
  rows.forEach((r,i)=>{const yy=top+i*rh,m=Number(r.masculina)||0,f=Number(r.feminina)||0;
    svg+=`<rect x="${mid-38-m/max*side}" y="${yy}" width="${m/max*side}" height="10" rx="2" fill="#007d7d"><title>Homens · ${esc(r.grupo_idade)}: ${format(m)}</title></rect><rect x="${mid+38}" y="${yy}" width="${f/max*side}" height="10" rx="2" fill="#bd7959"><title>Mulheres · ${esc(r.grupo_idade)}: ${format(f)}</title></rect><text x="${mid}" y="${yy+8.5}" font-size="8.7" text-anchor="middle" fill="#5c756e">${esc(r.grupo_idade.replace(' anos',''))}</text>`;
  });
  [0,5000,10000,15000].filter(v=>v<=max).forEach(v=>{svg+=`<text x="${mid-38-v/max*side}" y="${top+rows.length*rh+21}" text-anchor="middle" fill="#788c86" font-size="10">${format(v/1000)} mil</text><text x="${mid+38+v/max*side}" y="${top+rows.length*rh+21}" text-anchor="middle" fill="#788c86" font-size="10">${format(v/1000)} mil</text>`;});
  node.innerHTML=svg+'</svg>';
}
/** Compara os indicadores de serviços na matriz de calor. */
function heatChart() {
  const rows=[['Rede de esgoto','domicilios_conectados_a_rede_de_esgoto_possui_pct'],['Abastecimento de água','domicilios_abastecidos_pela_rede_geral_de_agua_possui_pct'],['Banheiro exclusivo','domicilios_tem_banheiro_de_uso_exclusivo_possui_pct'],['Coleta de lixo','domicilios_tem_coleta_de_lixo_possui_pct'],['Arborização no entorno','entorno_arborizacao_possui_pct'],['Via pavimentada','entorno_via_pavimentada_possui_pct'],['Iluminação pública','entorno_iluminacao_publica_possui_pct'],['Alfabetização','alfabetizacao_alfabetizados_pct']];
  const node=$('#services-heatmap');if(!node)return;
  node.innerHTML='<span></span>'+townCodes().map(c=>`<span class="heat-heading">${esc(townName(c))}</span>`).join('')+rows.map(([name,id])=>`<span class="heat-name">${esc(name)}</span>`+townCodes().map(c=>{const v=censo.municipios[c][id];return `<span class="heat-value" style="background:${v==null?'#f0f2f1':color(v/100)};color:${v>62?'white':'#184c43'}">${format(v)}${v==null?'':'%'}</span>`;}).join('')).join('');
}
/** Inicializa a pesquisa, os filtros e a exportação do catálogo. */
function setupDataPage() {
  const search=$('#catalog-search'),family=$('#catalog-family');
  $('a[href="./data/catalogo.json"]')?.addEventListener('click',event=>{event.preventDefault();download('furnas_catalogo.json',JSON.stringify(catalog,null,2),'application/json;charset=utf-8');});
  $('a[href="./data/censo_municipios.csv"]')?.addEventListener('click',event=>{
    event.preventDefault();const layers=catalog.camadas.filter(l=>l.tipo==='municipal');
    const rows=[['codigo_municipio','nome_municipio',...layers.map(l=>l.id)],...townCodes().map(code=>[code,townName(code),...layers.map(l=>l.valores?.[code]??null)])];
    download('furnas_indicadores_municipais.csv','\ufeff'+rows.map(row=>row.map(csvCell).join(';')).join('\r\n'));
  });
  /** Atualiza o conteúdo com os dados e filtros atuais. */
  /** Filtra o catálogo sem exigir acentos e conserva os rótulos no modo de ficha. */
  function draw() {
    const normalizar = texto => texto.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
    const termo = normalizar(search.value);
    const rows = catalog.camadas.filter(camada => {
      if (family.value !== 'todos' && camada.familia !== family.value) return false;
      const tema = catalog.temas[camada.tema].nome;
      return normalizar([camada.nome, camada.fonte, tema].join(' ')).includes(termo);
    });
    $('#catalog-count').textContent=`${rows.length} variáveis`;
    $('#catalog-body').innerHTML=rows.map(l=>`<tr><td><a href="./index.html?camada=${encodeURIComponent(l.id)}">${esc(l.nome)}</a><small>${esc(l.unidade)} · ${l.tipo==='municipal'?'Município':l.tipo==='faixa_etaria'?'Município e faixa etária':'Raster'}</small></td>
      <td data-rotulo="Tema">${esc(catalog.temas[l.tema].nome)}</td>
      <td data-rotulo="Fonte">${esc(l.fonte)}</td>
      <td data-rotulo="Referência">${esc(l.periodo)}</td>
      <td data-rotulo="Disponibilidade">${availability(l)}</td></tr>`).join('') || '<tr><td colspan="5">Nenhuma variável encontrada.</td></tr>';
  }
  search.addEventListener('input',draw);family.addEventListener('change',draw);draw();
  $('#quality-notes').innerHTML=censo.qualidade.notas.filter(n=>!configApp.camadas_excluidas.some(id=>{const year=/^populacao_(\d{4})_pessoas$/.exec(id)?.[1];return year && new RegExp(`\\b${year}\\b`).test(n);})).map(n=>`<li>${esc(n)}</li>`).join('');
  $$('.source-card').forEach(card=>{const source=$('strong',card)?.textContent,p=$('p',card);if(source&&p)p.textContent=p.textContent.replace(/^\d+/,String(catalog.camadas.filter(layer=>layer.fonte===source).length));});
}

/** Carrega o catálogo e inicializa os componentes da página ativa. */
async function init() {
  const responses=await Promise.all(['catalogo.json','censo.json','municipios.geojson','configuracao_app.json','assistente_extra.json','finbra.json','areas_furnas.geojson','estatisticas_adas.json','recorte_nacional.json'].map(async file=>{const r=await fetch(url('data/'+file),{cache:'no-store'});if(['finbra.json','estatisticas_adas.json'].includes(file)&&r.status===404)return {};if(!r.ok)throw new Error(`Falha ao carregar ${file} (${r.status})`);return r.json();}));
  let extras,fiscal,areas,estatisticas,nacional;
  [catalog,censo,geo,configApp,extras,fiscal,areas,estatisticas,nacional]=responses;
  catalog=integrarCatalogo(catalog,fiscal,nacional);
  if(geo.features.some(f=>!catalog.municipios[f.properties.codigo_municipio]))throw new Error('Limite geográfico sem código IBGE correspondente aos municípios do catálogo.');
  const before=catalog.camadas.length;
  const originalCatalog=catalog;
  catalog={...catalog,camadas:catalog.camadas.filter(layer=>camadaVisivel(layer,townCodes(),censo,configApp.camadas_excluidas))};
  console.info(`${catalog.camadas.length} variáveis disponíveis; ${before-catalog.camadas.length} retiradas por configuração ou disponibilidade.`);
  const dadosAssistente={originalCatalog,extras,areas,estatisticas};
  montarPagina(dadosAssistente);
  prepararNavegacao(dadosAssistente);
  window.addEventListener('furnas-selecionar-camada',event=>{
    if(page!=='territorio')return;
    const perimetro=event.detail?.perimetro,layer=catalog.camadas.find(l=>l.id===event.detail?.id);
    if(!layer){if(Object.hasOwn(PERIMETROS,perimetro||''))maps.forEach(map=>map.areasFurnas?.focus(perimetro));return;}
    maps.forEach(m => m.setores.sair());
    state.layer=layer.id;state.city=catalog.municipios[event.detail.municipio]?event.detail.municipio:'todos';
    $('#familia').value=layer.familia;fillThemes(layer.tema);$('#municipio').value=state.city;updateLayerList(false);render(true);
    if(Object.hasOwn(PERIMETROS,perimetro||''))maps.forEach(map=>map.areasFurnas?.focus(perimetro));
  });
}

/** Monta os controles do conteúdo atual sem recriar o cabeçalho e o rodapé. */
function montarPagina({originalCatalog,extras,areas,estatisticas}) {
  cicloPagina=new AbortController();
  const destino=$('#assistente-territorial');
  const assistente=assistenteFurnas(originalCatalog,censo,configApp,extras,()=>({camada:current?.id||state.layer,municipio:state.city,faixa_etaria:state.age,pagina:page,perimetro:state.perimetro}),{areas,estatisticas},destino,cicloPagina.signal);
  if(!destino)$('[data-conteudo-pagina]').append(assistente);
  prepararDimensoes();
  // O seletor de perímetro e a legenda do mapa compartilham a mesma ADA.
  atualizarMosler = iniciarMosler($('#mosler'),catalog,{...configApp.mosler,adas:estatisticas.perimetros}, id => {
    state.perimetro = id;
    atualizarMosler(state.city,id);
    maps.forEach(m => m.areasFurnas?.focus(id));
  });
  renderKPIs();
  if(page==='dados'){exibirReferencias($('[data-referencias]'));setupDataPage();return;}
  if(!window.L)throw new Error('A biblioteca de mapas não foi carregada. Verifique os arquivos em assets/vendor.');
  maps=$$('[data-map]').map(node=>new TerritoryMap(node,node.dataset.city||null,areas));
  setupControls();
  if(page==='comparacao'){
    heatChart();
    const cidade = $('#pyramid-city');
    if (censo.piramides[state.city]) cidade.value = state.city;
    cidade.addEventListener('change',pyramidChart);
    // A largura dos cartões muda ao girar o aparelho ou redimensionar a janela.
    const redesenhar = () => { growthChart(); pyramidChart(); };
    redesenhar();
    window.addEventListener('resize',redesenhar,{signal:cicloPagina.signal});
  }
}
/** Troca apenas o conteúdo da aba, com suporte aos links diretos e ao botão Voltar. */
function prepararNavegacao(dadosAssistente) {
  const cabecalho=$('.site-header'), links=$$('.nav a',cabecalho);
  let navegacao;

  /** Busca o painel solicitado e aplica a troca se for a navegação mais recente. */
  async function visitar(destino, registrar, moverFoco=true) {
    navegacao?.abort();
    const pedido=new AbortController();
    navegacao=pedido;
    const conteudo=$('[data-conteudo-pagina]');
    conteudo.setAttribute('aria-busy','true');
    try{
      const resposta=await fetch(destino,{signal:pedido.signal});
      if(!resposta.ok)throw new Error('Aba indisponível');
      const doc=new DOMParser().parseFromString(await resposta.text(),'text/html');
      const painel=doc.querySelector('[data-conteudo-pagina]');
      if(pedido.signal.aborted)return;
      if(!painel||!doc.body.dataset.page)throw new Error('Aba inválida');
      cicloPagina.abort();
      maps.forEach(mapa=>mapa.destroy());
      maps=[];
      if(registrar)history.pushState(null,'',destino);
      page=doc.body.dataset.page;
      document.body.dataset.page=page;
      document.title=doc.title;
      const selecao=new URL(destino).searchParams;
      if(selecao.has('camada'))state.layer=selecao.get('camada');
      if(selecao.has('municipio'))state.city=selecao.get('municipio');
      if(Object.hasOwn(PERIMETROS,selecao.get('perimetro')||''))state.perimetro=selecao.get('perimetro');
      conteudo.replaceChildren(...painel.childNodes);
      links.forEach((link,i)=>{
        const ativo=['territorio','comparacao','dados'][i]===page;
        link.classList.toggle('active',ativo);
        if(ativo)link.setAttribute('aria-current','page');
        else link.removeAttribute('aria-current');
      });
      $$('[data-icon]',conteudo).forEach(node=>node.innerHTML=icon(node.dataset.icon));
      montarPagina(dadosAssistente);
      const ancora=destino.hash?document.getElementById(destino.hash.slice(1)):null;
      if(ancora)ancora.scrollIntoView();
      else window.scrollTo(0,0);
      if(moverFoco&&!ancora){
        const principal=$('#conteudo');
        principal.tabIndex=-1;
        principal.focus({preventScroll:true});
      }
    }catch(error){
      if(!pedido.signal.aborted)window.location.assign(destino);
    }finally{
      if(!pedido.signal.aborted)conteudo.removeAttribute('aria-busy');
    }
  }

  const abas='a[href="#conteudo"], .site-header a[href], .footer a[href="./dados.html#referencias"]';
  document.addEventListener('click',evento=>{
    const link=evento.target.closest(abas);
    if(!link||evento.defaultPrevented||evento.button!==0||evento.metaKey||evento.ctrlKey||evento.shiftKey||evento.altKey||link.target)return;
    const destino=new URL(link.href,location.href);
    if(destino.origin!==location.origin||!/^\/(?:index|comparacao|dados)(?:\.html)?$/.test(destino.pathname))return;
    evento.preventDefault();
    visitar(destino,true);
  });
  window.addEventListener('popstate',()=>visitar(new URL(location.href),false,false));
}

init().catch(error=>{console.error(error);const alert=document.createElement('div');alert.className='boot-error';alert.setAttribute('role','alert');alert.textContent='Não foi possível carregar o observatório. Abra o projeto por um servidor HTTP (npm run dev), e confira os arquivos de dados. Detalhe: '+error.message;$('.main').prepend(alert);});
