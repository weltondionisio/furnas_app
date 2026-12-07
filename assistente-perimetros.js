import {PERIMETROS,perimeterScopeFor,asksMunicipalIntersection} from '../site/assets/perimetros.js';
import {FAMILIAS} from '../site/assets/dimensoes.js';
import {enrichFact,compareFacts} from './redacao-furnas.js';
const num=v=>typeof v==='number'&&Number.isFinite(v);
const fmt=v=>!num(v)?'indisponível':new Intl.NumberFormat('pt-BR',{maximumFractionDigits:v!==0&&Math.abs(v)<.01?6:2}).format(v);
const near=(a,b)=>num(a)&&num(b)&&Math.abs(a-b)<=1e-6*Math.max(1,Math.abs(a),Math.abs(b));
const instructions='As estatísticas usam somente os pixels válidos cujos centros estão dentro do polígono da ADA, na resolução original e sem reamostragem. Média ± DP corresponde ao desvio padrão amostral entre esses pixels; não é margem de erro. As classes usam nomes e percentuais dos pixels válidos da própria camada, nunca médias de códigos. Hectares são estimativas das áreas dos pixels selecionados, inclusive nas bordas, e podem diferir da área vetorial da ADA. Camadas temáticas podem ter cobertura parcial. Ausência de informação não equivale a zero ou à ausência do fenômeno. Censo e FINBRA/SICONFI são agregados municipais: não permitem estimar população ou finanças dentro de uma ADA.';
export const PERIMETER_METHOD=instructions;
// Além da assinatura dos arquivos, confere a coerência interna de cada resultado.
export function validRasterStat(stat,layer){
 if(stat?.status!=='ok'||!Number.isSafeInteger(stat.n_pixels)||stat.n_pixels<1)return false;
 if(!num(stat.area_valida_ha)||stat.area_valida_ha<=0)return false;
 if(layer.tipo==='raster_continuo')return num(stat.media)&&num(stat.minimo)&&num(stat.maximo)&&stat.minimo<=stat.media&&stat.media<=stat.maximo&&(stat.n_pixels===1?stat.dp_pixels===null:num(stat.dp_pixels)&&stat.dp_pixels>=0);
 if(!Array.isArray(stat.classes)||!stat.classes.length)return false;
 const ids=new Set();let n=0,area=0;
 for(const row of stat.classes){
  const label=layer.legenda?.[String(row.codigo)]?.rotulo;
  if(!Number.isSafeInteger(row.codigo)||ids.has(row.codigo)||!label||row.rotulo!==label||!Number.isSafeInteger(row.n_pixels)||row.n_pixels<1||!near(row.percentual,100*row.n_pixels/stat.n_pixels)||!num(row.area_ha)||row.area_ha<=0)return false;
  ids.add(row.codigo);n+=row.n_pixels;area+=row.area_ha;
 }
 return n===stat.n_pixels&&near(area,stat.area_valida_ha);
}
function section(catalog,layer){
 const theme=catalog.catalogo.temas[layer.tema];
 return {dimensao:FAMILIAS[layer.familia]?.dimensao||'Dimensão bioclimática',tema:theme?.nome||layer.tema,ordem:1,ordem_tema:Object.keys(catalog.catalogo.temas).indexOf(layer.tema)};
}
function link(id,layer){return {rotulo:layer?'Ver camada e ADA no mapa':`Ver ${PERIMETROS[id]}`,href:'/index.html?'+new URLSearchParams({...layer?{camada:layer.id}:{},perimetro:id})};}
export function perimeterFacts(plan,question,history,catalog,context={}){
 const scope=perimeterScopeFor(question,history,context);if(!scope)return null;
 const names=scope==='ambas_adas'?'as ADAs da pesquisa mineral e da LP proposta (EIA/RIMA)':PERIMETROS[scope];
 const ids=scope==='ambas_adas'?Object.keys(PERIMETROS):Object.hasOwn(PERIMETROS,scope)?[scope]:[];
 const base=(suffix,title,text,props={})=>({id:`ada.${scope}.${suffix}`,titulo:title,texto:text,escopo:scope,escopo_nome:names,perimetro:true,fonte:'Perímetros fornecidos pela equipe · estatísticas dos rasters locais do app',links:ids.map(id=>link(id)),...props});
 if(!ids.length)return [base('selecao','Escolha a ADA','Você quer consultar a ADA da pesquisa mineral ou a ADA da LP proposta (EIA/RIMA)? Informe o nome ou selecione o perímetro na legenda do mapa; também é possível comparar ambas.')];
 if(plan.status==='sem_dados')return [base('limite','Informação não disponível para a ADA','A informação, o período ou a operação solicitada não está calculada para este perímetro. Não se usa um agregado municipal como substituto. É possível consultar os rasters preparados, sua composição e as estatísticas dos pixels dentro da ADA.')];
 if(asksMunicipalIntersection(question))return [base('intersecao','Interseção ainda não calculada','Os resultados disponíveis abrangem cada ADA inteira. O recorte da ADA pela divisa de um município ainda não foi calculado; não é possível responder à interseção usando a média municipal ou a média da ADA inteira.')];
 const stats=catalog.perimetros?.estatisticas||{},valid=catalog.perimetrosValidos===true;
 const overlap=scope==='ambas_adas'?' As ADAs se sobrepõem: os resultados são apresentados separadamente. Não se somam áreas ou pixels nem se calcula uma média conjunta que duplique a sobreposição.':'';
 const metadata=()=>base('limites','Perímetros e alcance da análise',ids.map(id=>{
  const f=catalog.perimetros?.areas?.features?.find(f=>f.properties.id===id),s=valid?stats.perimetros?.[id]:null;
  return `${PERIMETROS[id]}: ${f?.properties.fase||'perímetro fornecido pela equipe'}.${num(s?.area_geodesica_ha)?` Área vetorial geodésica: ${fmt(s.area_geodesica_ha)} ha, calculada a partir do polígono WGS84; não é uma medição cadastral.`:''}${id==='ada_lp_eia_rima'?' A LP está a ser protocolada; a demarcação não indica licença concedida.':''}`;
 }).join(' ')+overlap,{redacao:ids.map(id=>{
  const s=valid?stats.perimetros?.[id]:null;
  return `A ${PERIMETROS[id]} corresponde ao perímetro fornecido pela equipe${num(s?.area_geodesica_ha)?` e tem área vetorial geodésica estimada em ${fmt(s.area_geodesica_ha)} ha`:''}.${id==='ada_lp_eia_rima'?' Ela é a área proposta para a LP a ser protocolada, sem indicar licença concedida.':''}`;
 }).join(' ')+overlap,obrigatorio:ids.flatMap(id=>[PERIMETROS[id],...(valid&&num(stats.perimetros?.[id]?.area_geodesica_ha)?[`${fmt(stats.perimetros[id].area_geodesica_ha)} ha`]:[])])});
 if(plan.acao==='perimetro')return [metadata()];
 if(plan.acao==='metodo')return [base('metodo','Método por perímetro',instructions+overlap)];
 const panorama=plan.acao==='panorama',decorate=(f,layer)=>panorama?{...(layer?enrichFact(f,layer):f),panorama:true,...(layer?section(catalog,layer):{dimensao:'Dimensão demográfica',familia:'demografica',tema:'Território e população',ordem:0,ordem_tema:0})}:f;
 if(plan.acao==='listar'){
  if(!valid)return [base('preparacao','Estatísticas das ADAs pendentes','Os perímetros estão desenhados no mapa, mas o índice por ADA ainda precisa ser preparado ou atualizado. Execute o notebook Preparar_Estatisticas_ADAs.ipynb e publique o arquivo estatisticas_adas.json gerado. As estatísticas municipais não substituem esse cálculo.')];
  return [base('catalogo','Variáveis disponíveis por ADA',ids.map(id=>`${PERIMETROS[id]}: `+catalog.layers.filter(l=>l.tipo.startsWith('raster')&&validRasterStat(stats.perimetros?.[id]?.rasters?.[l.id],l)).map(l=>`${l.nome} (${l.periodo}; ${l.unidade})`).join('; ')+'.').join(' ')+overlap)];
 }
 const selected=panorama?catalog.layers.filter(l=>l.tipo.startsWith('raster')):plan.variaveis.map(id=>catalog.byId.get(id)).filter(Boolean);
 const facts=panorama?[decorate(metadata())]:[];
 if(panorama){
  facts[0].redacao+=' Não há uma contagem de população integrada para este perímetro; o Censo disponível descreve os municípios e não permite atribuir seus habitantes à ADA.';
  facts.push({...base('limites_sociais','Cobertura socioeconômica por ADA','Os indicadores de educação, domicílios, infraestrutura e inclusão disponíveis no app são municipais; não foram estimados dentro da ADA. As informações fiscais do FINBRA/SICONFI também se referem aos municípios. Não se reparte população, indicadores sociais ou receitas proporcionalmente pela área.'),panorama:true,familia:'socioeconomica',dimensao:'Dimensão socioeconômica',tema:'Cobertura dos dados',ordem:1,ordem_tema:0});
 }
 const municipal=selected.filter(l=>!l.tipo.startsWith('raster'));
 if(municipal.length||['tendencia','piramide'].includes(plan.acao))facts.push(decorate(base('agregados','Dados municipais não são dados da ADA',`Censo e FINBRA/SICONFI foram integrados por município. Não há população, indicadores sociais ou receitas fiscais calculados para ${names}. Esses valores não são distribuídos proporcionalmente pela área do perímetro.${municipal.length?' Variáveis solicitadas: '+municipal.map(l=>l.nome).join('; ')+'.':''}`)));
 const raster=selected.filter(l=>l.tipo.startsWith('raster'));
 if(!valid&&raster.length){facts.push({...decorate(base('preparacao','Estatísticas das ADAs pendentes','Os perímetros estão desenhados no mapa, mas as estatísticas dos pixels dentro das ADAs ainda não foram preparadas ou estão desatualizadas. Execute o notebook Preparar_Estatisticas_ADAs.ipynb e publique o arquivo estatisticas_adas.json gerado. Não são usados valores municipais no lugar de dados da ADA.')),familia:'bioclimatica',dimensao:'Dimensão bioclimática'});return facts;}
 for(const layer of raster){
  const required=[],entries=[],text=[];
  for(const id of ids){
   const stat=stats.perimetros?.[id]?.rasters?.[layer.id],name=PERIMETROS[id];
   if(!validRasterStat(stat,layer)){
    const reason=stat?.status==='sem_pixels_validos'?'não há pixels válidos nesta camada dentro do limite':'estatística local indisponível ou não validada';
    text.push(`${name}: ${reason}. Isso não comprova ausência do fenômeno e não é tratado como zero.`);entries.push({id,status:stat?.status||'nao_preparada'});continue;
   }
   required.push(name);
   if(layer.tipo==='raster_continuo'){
    const pair=num(stat.dp_pixels)?`${fmt(stat.media)} ± ${fmt(stat.dp_pixels)}`:fmt(stat.media),unit=layer.unidade||'';
    text.push(`${name}: ${pair} ${unit} (média${num(stat.dp_pixels)?' ± DP amostral dos pixels válidos':'; DP indisponível, pois há apenas um pixel válido'}). ${fmt(stat.n_pixels)} pixels válidos; mínimo ${fmt(stat.minimo)} e máximo ${fmt(stat.maximo)} ${unit}.`);
    required.push(pair,unit);entries.push({id,status:'ok',media:stat.media,dp_pixels:stat.dp_pixels,n_pixels:stat.n_pixels,minimo:stat.minimo,maximo:stat.maximo});
   }else{
    const wanted=plan.categorias||[],rows=stat.classes.filter(c=>!wanted.length||wanted.includes(c.rotulo)).sort((a,b)=>b.n_pixels-a.n_pixels);
    // Panorama: predominantes; detalhamento ou classe solicitada: todas as selecionadas.
    const shown=panorama?rows.slice(0,6):rows;
    text.push(`${name}: `+shown.map(c=>`${c.rotulo}: ${fmt(c.percentual)}% dos pixels válidos; ${fmt(c.area_ha)} ha estimados`).join('; ')+(shown.length?'.':'Nenhuma das classes solicitadas foi encontrada entre os pixels válidos; isso não comprova ausência em trechos sem informação.')+` ${fmt(stat.n_pixels)} pixels válidos no total.`+(rows.length>shown.length?' São apresentadas as classes predominantes; o detalhamento fornece todas as classes.':''));
    for(const label of wanted.filter(label=>!rows.some(r=>r.rotulo===label)))if(shown.length)text.push(`${name}: ${label} não foi encontrada nos pixels válidos; não se infere ausência fora da cobertura válida.`);
    required.push(...shown.flatMap(c=>[c.rotulo,`${fmt(c.percentual)}%`,`${fmt(c.area_ha)} ha`]));entries.push({id,status:'ok',n_pixels:stat.n_pixels,classes:shown,area_valida_ha:stat.area_valida_ha});
   }
  }
  const intro=`${layer.nome} · ${layer.periodo}. `+(layer.fonte==='WorldClim'?'WorldClim é climatologia, não observação anual de 2025. ':'');
  let tail=panorama?'':' '+instructions;
  if(['mapa','grafico'].includes(plan.acao))tail+=' O mapa permite enquadrar a ADA e ver a camada espacial. Os gráficos existentes com nomes de municípios continuam sendo municipais; as estatísticas da ADA são as apresentadas nesta resposta.';
  if(layer.observacao&&/miner/i.test(layer.id))tail+=' A substância é declarada no processo minerário e não comprova extração.';
  facts.push(decorate(base(`variavel.${layer.id}`,layer.nome,intro+text.join(' ')+tail,{links:ids.map(id=>link(id,layer)),obrigatorio:required,estatistica:{escopo:scope,metodo:'pixels_validos_dentro_de_cada_ada',perimetros:entries},unidade:layer.unidade}),layer));
 }
 if(!facts.length)return [base('limite','Informação não disponível para a ADA','A informação ou operação solicitada não está calculada para este perímetro. Não se usa um agregado municipal como substituto. É possível consultar os rasters preparados, sua composição e as estatísticas dos pixels dentro da ADA.')];
 if(!panorama&&scope==='ambas_adas')facts.unshift(base('comparacao','Comparação entre as ADAs',overlap.trim()));
 return panorama?facts.sort(compareFacts):facts;
}
