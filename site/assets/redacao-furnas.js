// Redação local: não consulta serviços externos nem modifica as estatísticas.
// Definições BIO conferidas na documentação oficial WorldClim; os períodos e
// as unidades continuam sendo os publicados no catálogo específico do projeto.
import {PERIMETROS} from './perimetros.js';
import {FAMILIAS} from './dimensoes.js';
export const REDACAO_VERSION='comparacao-em-prosa-20261219';
/** Verifica se o valor é um número finito. */
const number=v=>typeof v==='number'&&Number.isFinite(v);
/** Remove os acentos e uniformiza a caixa para comparar textos. */
const norm=s=>String(s??'').normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase();
/** Formata os números da resposta segundo a convenção brasileira. */
const fmt=v=>!number(v)?'indisponível':new Intl.NumberFormat('pt-BR',{maximumFractionDigits:v!==0&&Math.abs(v)<.01?6:2}).format(v);
/** Coloca a inicial em minúscula para conectar orações. */
const lower=s=>s?s[0].toLocaleLowerCase('pt-BR')+s.slice(1):s;
/** Une os itens de uma enumeração com a conjunção final. */
const join=items=>items.length<2?items.join(''):items.slice(0,-1).join(', ')+' e '+items.at(-1);
const BIO={
 bio_01:'A temperatura média anual resume as temperaturas ao longo do ano',
 bio_02:'A amplitude térmica diária média descreve a diferença média entre as temperaturas máximas e mínimas do dia ao longo dos meses',
 bio_03:'A isotermalidade relaciona a amplitude térmica diária média com a amplitude térmica anual, em uma escala percentual',
 bio_04:'A sazonalidade da temperatura descreve a dispersão das temperaturas ao longo dos meses, na escala temporal padronizada pelo produto; ela é diferente do DP espacial apresentado entre pixels',
 bio_05:'A temperatura máxima do mês mais quente caracteriza o extremo térmico mensal mais elevado da climatologia',
 bio_06:'A temperatura mínima do mês mais frio caracteriza o extremo térmico mensal mais baixo da climatologia',
 bio_07:'A amplitude térmica anual expressa a diferença entre a máxima do mês mais quente e a mínima do mês mais frio',
 bio_08:'A temperatura do trimestre mais chuvoso descreve a média térmica desse período de maior precipitação',
 bio_09:'A temperatura do trimestre mais seco descreve a média térmica do período de menor precipitação',
 bio_10:'A temperatura do trimestre mais quente descreve a média térmica do período mais quente',
 bio_11:'A temperatura do trimestre mais frio descreve a média térmica do período mais frio',
 bio_12:'A precipitação anual representa o volume de chuva acumulado ao longo do ano na climatologia',
 bio_13:'A precipitação do mês mais chuvoso caracteriza a chuva acumulada no mês de maior precipitação',
 bio_14:'A precipitação do mês mais seco caracteriza a chuva acumulada no mês de menor precipitação',
 bio_15:'A sazonalidade da precipitação descreve a variação relativa da chuva entre os meses, expressa por seu coeficiente de variação',
 bio_16:'A precipitação do trimestre mais chuvoso representa a chuva acumulada nesse período de maior precipitação',
 bio_17:'A precipitação do trimestre mais seco representa a chuva acumulada nesse período de menor precipitação',
 bio_18:'A precipitação do trimestre mais quente representa a chuva acumulada durante o período mais quente',
 bio_19:'A precipitação do trimestre mais frio representa a chuva acumulada durante o período mais frio'
};
const MB={
 mb_cobertura_30m:'O mapa de cobertura e uso da terra identifica como a superfície está ocupada na resolução indicada pelo produto',
 mb_cobertura_10m:'O mapa de cobertura e uso da terra em maior detalhe identifica as classes de ocupação na resolução indicada pelo produto',
 mb_desmatamento:'O indicador de desmatamento e vegetação secundária distingue vegetação primária, vegetação secundária, uso antrópico e transições mapeadas',
 mb_mineracao:'O indicador de mineração identifica a substância declarada no processo minerário e a classe mapeada',
 mb_idade_pastagem:'O indicador de idade da pastagem descreve o tempo atribuído pelo produto às áreas mapeadas como pastagem',
 mb_vigor:'O vigor da pastagem caracteriza a condição da vegetação das áreas de pastagem nas classes de vigor do produto',
 mb_dias_sem_chuva:'O número de dias sem chuva descreve o indicador de ausência de chuva mapeado pelo produto',
 mb_queimada_anual:'A área queimada no ano identifica os pixels com registro de queima no período de referência',
 mb_queimada_cobertura:'A queimada por cobertura e uso mostra as classes de ocupação da superfície associadas aos pixels queimados',
 mb_cicatriz:'O tamanho da cicatriz de fogo agrupa as áreas queimadas segundo o tamanho de suas manchas',
 mb_severidade:'A severidade potencial do fogo descreve a classificação desse indicador nos pixels mapeados',
 mb_mes_fogo:'O mês da área queimada identifica o mês atribuído pelo produto aos pixels com registro de queima',
 mb_retorno_fogo:'O tempo de retorno do fogo descreve o intervalo atribuído pelo produto às recorrências de queima',
 mb_acumulada:'A área queimada acumulada corresponde ao recorte temporal publicado no catálogo',
 mb_acumulada_cobertura:'A área queimada acumulada por cobertura identifica as classes de ocupação associadas às queimas no recorte temporal publicado',
 mb_frequencia_fogo:'A frequência de fogo expressa a quantidade de ocorrências de queima considerada pelo produto no recorte temporal publicado',
 mb_ultimo_fogo:'O ano da última ocorrência de fogo identifica o ano atribuído à queima mais recente em cada pixel mapeado',
 mb_tempo_sem_fogo:'O tempo desde o último fogo expressa o intervalo desde a queima mais recente até a referência do produto',
 mb_agua:'A superfície de água identifica os pixels mapeados como água',
 mb_corpos:'Os tipos de corpos hídricos distinguem as categorias de água identificadas pelo produto',
 mb_irrigacao:'O sistema de irrigação identifica as modalidades de irrigação mapeadas pelo produto'
};
/** Explica o significado do indicador fiscal selecionado. */
function fiscalMeaning(layer){
 const q=norm(layer.nome),nature=norm(layer.natureza||layer.nome);
 if(/fundeb/.test(nature))return 'As deduções para o FUNDEB representam a parcela registrada nessa rubrica de dedução da receita';
 if(/dedu/.test(nature))return 'As outras deduções da receita representam os abatimentos declarados nessa rubrica';
 if(/total das receitas/.test(q))return 'O total de receitas brutas reúne o valor informado na conta de total da arrecadação municipal';
 if(/exceto intra/.test(q))return 'As receitas exceto intraorçamentárias representam a arrecadação bruta declarada sem as operações intraorçamentárias';
 if(/intra.orcamentarias/.test(q))return 'As receitas intraorçamentárias registram operações entre órgãos e entidades integrantes do mesmo orçamento';
 if(/receitas correntes/.test(q))return 'As receitas correntes agrupam as entradas classificadas nessa categoria de receita orçamentária';
 if(/impostos.*taxas/.test(q))return 'Os impostos, taxas e contribuições de melhoria representam as receitas tributárias declaradas nessa conta';
 if(/transferencias correntes/.test(q))return 'As transferências correntes representam recursos recebidos de outras entidades e classificados nessa conta';
 if(/receitas de capital/.test(q))return 'As receitas de capital agrupam as entradas classificadas nessa categoria de receita orçamentária';
 return `${cleanName(layer.nome)} corresponde à rubrica de receita declarada no FINBRA/SICONFI`;
}
/** Retira códigos e qualificadores redundantes do nome do indicador. */
export function cleanName(name){return String(name||'O indicador').replace(/^BIO\d+\s*[·:–-]\s*/i,'').replace(/\s*[—–]\s*(?:Receitas Brutas Realizadas|Deduções.*|Outras Deduções.*)$/i,'').replace(/\s*\([IVX]+\)(?:\s*=.*)?$/,'');}
/** Recupera a definição usada para explicar o indicador na resposta. */
export function meaningFor(layer){
 const id=layer.id||'',label=cleanName(layer.nome);
 if(layer.fiscal||id.startsWith('finbra_'))return fiscalMeaning(layer);
 if(BIO[id]||MB[id])return BIO[id]||MB[id];
 if(id==='area_territorial_km2')return 'A área territorial corresponde à extensão do município';
 if(id==='densidade_demografica_hab_km2')return 'A densidade demográfica relaciona o número de habitantes com a área do município';
 if(/^populacao_\d{4}_pessoas$/.test(id))return 'A população residente corresponde ao número de habitantes registrado no levantamento de referência';
 const category=lower(label.split(': ').slice(1).join(': ')||label);
 if(id.startsWith('populacao_sexo_'))return `A população de ${category} descreve o contingente de residentes dessa categoria`;
 if(id.startsWith('populacao_cor_raca_'))return `A população da categoria ${category} corresponde aos residentes dessa categoria de cor ou raça no levantamento`;
 if(id.startsWith('populacao_religiao_'))return `A população classificada em ${category} corresponde aos residentes dessa categoria de religião, mantendo o universo da tabela de origem`;
 if(id.startsWith('situacao_domicilio_'))return `A população ${category} descreve os residentes segundo a situação urbana ou rural do domicílio`;
 if(id.startsWith('composicao_domiciliar_'))return `A participação de ${category} indica a proporção de domicílios com essa composição`;
 if(id.startsWith('alfabetizacao_'))return `${layer.unidade==='%'?'A proporção':'O contingente'} de pessoas ${id.includes('nao_alfabetizados')?'não alfabetizadas':'alfabetizadas'} descreve a condição de leitura e escrita considerada no levantamento`;
 if(id.startsWith('instrucao_'))return `A categoria de escolaridade ${category} informa o contingente classificado nesse nível de instrução`;
 if(id.startsWith('domicilios_')){
  const access=id.includes('_nao_possui_')?'sem':'com',service=id.includes('esgoto')?'conexão à rede de esgoto':id.includes('agua')?'abastecimento pela rede geral de água':id.includes('banheiro')?'banheiro de uso exclusivo':id.includes('coleta_de_lixo')?'coleta de lixo':category;
  return `A proporção de domicílios ${access} ${service} informa a condição de acesso registrada pelo levantamento`;
 }
 if(id.startsWith('entorno_'))return `O indicador de ${category} descreve a disponibilidade dessa característica no entorno, mantendo o universo da tabela de origem`;
 if(id.startsWith('transporte_'))return `O uso de ${category} informa o contingente associado a esse meio de deslocamento`;
 if(id.startsWith('deficiencia_autismo_'))return `O indicador de ${category} expressa a participação dessa categoria na população considerada pela tabela`;
 if(id.startsWith('residencia_favelas_'))return `A população classificada como ${category} descreve a situação de residência considerada pelo levantamento`;
 return typeof layer.descricao==='string'&&layer.descricao.trim()&&!/Identificador da conta|siconfi-cor_/i.test(layer.descricao)?layer.descricao.replace(/[.\s]+$/,''):`${label} apresenta a medida publicada no catálogo da aplicação`;
}
/** Transforma o período dos metadados em uma expressão de leitura. */
function periodText(f){
 if(f.fonte_nome==='WorldClim')return /confirmar|nao informad|não informad/i.test(f.periodo||'')?'Na climatologia WorldClim disponível':'Na climatologia WorldClim de '+f.periodo;
 return f.periodo?'Nos dados de '+f.periodo:'';
}
/** Adiciona significado e contexto ao fato consultado. */
export function enrichFact(fact,layer){
 return {...fact,variavel:layer.id,familia:layer.familia,tipo:layer.tipo,periodo:layer.periodo,fonte_nome:layer.fonte,fiscal:layer.fiscal===true||layer.id.startsWith('finbra_'),explicacao:meaningFor(layer)};
}
/** Identifica a dimensão de uma evidência para organizar a resposta. */
export function dimensionOf(fact){
 const d=norm(fact.dimensao),family=fact.familia;
 if(Object.hasOwn(FAMILIAS,family))return family;
 if(fact.fiscal||family==='socioeconomica'||d.includes('socioeconom'))return 'socioeconomica';
 if(family==='demografica'||d.includes('demograf')||d.includes('delimitacao'))return 'demografica';
 if(family==='bioclimatica'||['ambiental','climatica'].includes(family)||d.includes('bioclim')||d.includes('climat'))return 'bioclimatica';
 return fact.perimetro?'demografica':'socioeconomica';
}
/** Ordena as evidências por dimensão e relevância temática. */
export function factRank(fact){
 const d=dimensionOf(fact),id=fact.variavel||fact.id;
 let theme=Number.isFinite(fact.ordem_tema)?fact.ordem_tema:50,within=0;
 if(d==='demografica'||d==='social'){
  if(/limites$|area_territorial/.test(id))theme=0;
  else if(/populacao_2022_pessoas/.test(id))theme=1;
  else if(/densidade_demografica/.test(id))theme=2;
  else if(/^populacao_\d{4}_pessoas$/.test(id)){theme=3;within=Number(id.match(/\d{4}/)[0]);}
  else if(/estrutura_etaria|populacao_sexo/.test(id))theme=4;
  else if(/crescimento/.test(id))theme=5;
  else if(/situacao_domicilio/.test(id))theme=6;
  else if(/cor_raca/.test(id))theme=7;
  else if(/religiao/.test(id))theme=8;
  else if(/composicao_domiciliar/.test(id))theme=9;
 }else if(d==='socioeconomica'||d==='economica'){
  if(/alfabetizacao|instrucao/.test(id))theme=0;
  else if(/domicilios_|residencia_favelas/.test(id))theme=1;
  else if(/entorno_|transporte_/.test(id))theme=2;
  else if(/deficiencia_autismo/.test(id))theme=3;
  if(fact.fiscal||/finbra/i.test(fact.tema||'')){theme=1000;within=/total_receitas_receita_bruta/.test(id)?0:/dedu/.test(id)?2:1;}
 }else{
  if(/^bio_/.test(id))theme=Number(id.slice(-2))<=11?0:1;
  else if(/dias_sem_chuva/.test(id))theme=1;
  else if(/cobertura_|pastagem|mb_vigor|mineracao/.test(id))theme=2;
  else if(/desmatamento|morfologia|borda|madeira/.test(id))theme=3;
  else if(/agua|corpos/.test(id))theme=4;
  else if(/fogo|queimada|acumulada|cicatriz|severidade/.test(id))theme=5;
  within=/^bio_/.test(id)?Number(id.slice(-2)):0;
 }
 return [Object.hasOwn(FAMILIAS,d)?Object.keys(FAMILIAS).indexOf(d):({demografica:0,socioeconomica:1,bioclimatica:2}[d] ?? 99),theme,within];
}
/** Compara a ordem de apresentação de dois fatos. */
export function compareFacts(a,b){const x=factRank(a),y=factRank(b);return x[0]-y[0]||x[1]-y[1]||x[2]-y[2];}
/** Identifica as evidências que podem compartilhar um parágrafo. */
export function narrativeGroup(fact){
 const rank=factRank(fact),d=dimensionOf(fact),id=fact.variavel||'',prefix=id.match(/^(populacao_cor_raca|populacao_religiao|populacao_sexo|situacao_domicilio|composicao_domiciliar|alfabetizacao|instrucao|domicilios|entorno|transporte|deficiencia_autismo|residencia_favelas)_/)?.[1];
 const theme=d==='demografica'&&rank[1]<=2?'territorio_populacao':rank[1];
 return `${d}.${theme}.${fact.fiscal?'fiscal':prefix||'geral'}`;
}
/** Formata média e dispersão na unidade publicada. */
function pair(mean,sd,unit){return `${fmt(mean)}${number(sd)?' ± '+fmt(sd):''}${unit?' '+unit:''}`;}
/** Liga a definição do indicador ao valor calculado. */
function withValue(description,value){
 const [meaning,...notes]=description.split('; '),match=meaning.match(/^(.+?)\s+(resume|descreve|representa|corresponde|relaciona|expressa|informa|indica|identifica|caracteriza|reúne|registra|distingue|agrupa|apresenta|agrupam|registram|representam)\s+(.+)$/u);
 const clause=match?`${match[1]}, que ${match[2]} ${match[3]}, `:meaning+' ';
 return clause+value+(notes.length?'; '+notes.join('; '):'')+'.';
}
/** Redige um parágrafo a partir da evidência numérica. */
function numericProse(f,{includeScope=true}={}){
 const s=f.estatistica,unit=s.unidade||f.unidade||'',fullDescription=f.explicacao||cleanName(f.titulo);
 // Os nomes destas medidas já esclarecem seu significado. A definição
 // completa continua nos fatos; não é repetida depois de cada temperatura.
 const description=/^bio_(01|05|06|08|09|10|11|12|13|14|16|17|18|19)$/.test(f.variavel||'')?'A '+lower(cleanName(f.titulo)):fullDescription;
 const plural=/^(As|Os)\b/.test(description),registered=plural?'foram de':'foi de',averaged=plural?'apresentaram':'apresentou';
 if(s.perimetros){
  if(s.perimetros.length===1&&s.perimetros[0].status==='ok'){
   const p=s.perimetros[0],location=includeScope||s.escopo==='ambas_adas'?` no interior da ${PERIMETROS[p.id]}`:'';
   return withValue(description,`${averaged} média de ${pair(p.media,p.dp_pixels,unit)}${location}${!number(p.dp_pixels)&&!f.panorama?', com DP indisponível porque há apenas um pixel válido':''}`);
  }
  if(s.perimetros.every(p=>p.status==='ok'))return withValue(description,`${averaged} médias de `+join(s.perimetros.map(p=>`${pair(p.media,p.dp_pixels,unit)} na ${PERIMETROS[p.id]}${!number(p.dp_pixels)&&!f.panorama?' (DP indisponível com apenas um pixel válido)':''}`)));
  const values=s.perimetros.map(p=>p.status==='ok'?`no interior da ${PERIMETROS[p.id]}, a média foi de ${pair(p.media,p.dp_pixels,unit)}${!number(p.dp_pixels)?', com DP indisponível porque há apenas um pixel válido':''}`:`na ${PERIMETROS[p.id]}, esta camada não tem estatística válida; isso não permite concluir pela ausência do fenômeno`);
  return `${fullDescription}. ${values.map((v,i)=>i?v:v[0].toUpperCase()+v.slice(1)).join('; ')}.`;
 }
 if(!s.n)return `${description}. O valor não está disponível para o recorte consultado.`;
 if(s.escopo==='ambos'){
  const lead=s.n===2?`${averaged} média municipal de ${pair(s.media,s.dp,unit)}`:`${registered} ${pair(s.media,null,unit)} em ${s.valores?.find(v=>number(v.valor))?.nome_municipio||'um município'}`;
  const spatial=f.tipo==='raster_continuo'?' As médias espaciais foram '+join(s.valores.filter(v=>number(v.valor)).map(v=>`${pair(v.valor,v.dp_pixels,unit)} em ${v.nome_municipio}${!number(v.dp_pixels)&&!f.panorama?' (DP espacial não disponível)':''}`))+'.':'';
  if(f.tipo==='municipal'&&!f.panorama&&s.n===2){
   const locais=join(s.valores.filter(v=>number(v.valor)).map(v=>`${pair(v.valor,null,unit)} em ${v.nome_municipio}`));
   return `${withValue(description,`${registered} ${locais}`)} Entre os municípios, a média foi de ${pair(s.media,s.dp,unit)}.`;
  }
  const ausente=f.tipo==='municipal'&&!f.panorama&&s.n===1?s.valores?.find(v=>!number(v.valor))?.nome_municipio:null;
  return withValue(description,lead)+spatial+(ausente?` Sem dados para ${ausente}.`:'');
 }
 return withValue(description,`${registered} ${pair(s.media,s.dp_pixels,unit)}${f.tipo==='raster_continuo'&&!number(s.dp_pixels)&&!f.panorama?'; o DP espacial não está disponível para esta camada':''}`);
}
/** Redige a síntese das categorias encontradas. */
function categoricalProse(f,{includeScope=true}={}){
 const description=f.explicacao||cleanName(f.titulo),s=f.estatistica;
 if(s?.perimetros){
  const entries=s.perimetros.map(p=>{
   if(p.status!=='ok')return `na ${PERIMETROS[p.id]}, não há estatística válida para esta camada; a falta de informação não comprova ausência do fenômeno`;
   const rows=p.classes||[];
   if(!rows.length)return `na ${PERIMETROS[p.id]}, as classes solicitadas não foram encontradas entre os pixels válidos, sem inferir ausência fora da cobertura mapeada`;
   return (includeScope||s.perimetros.length>1||s.escopo==='ambas_adas'?`na ${PERIMETROS[p.id]}, `:'')+'a composição dos pixels válidos reuniu '+join(rows.map(c=>`${c.rotulo} com ${fmt(c.percentual)}% (${fmt(c.area_ha)} ha estimados)`));
  });
  return `${description}. ${entries.map((v,i)=>i?v:v[0].toUpperCase()+v.slice(1)).join('; ')}.`;
 }
 const unit=f.unidade==='% dos pixels válidos'?'%':f.unidade||'%',rows=(f.classes||[]).map(c=>`${c.categoria} com ${pair(c.media,c.n===2?c.dp:null,unit)}`);
 return `${description}. A composição dos pixels válidos reuniu ${join(rows)}.`;
}
/** Escolhe a redação local apropriada para o tipo de evidência. */
export function proseForFact(f,{includePeriod=true,includeScope=true}={}){
 let text;
 if(Array.isArray(f.estatistica?.perimetros)&&!f.estatistica.perimetros.length)text=`Não há estatística fornecida para ${lower(cleanName(f.titulo))} dentro do perímetro solicitado.`;
 else if(f.redacao)text=f.redacao;
 else if(f.tipo==='raster_categorico'||f.estatistica?.perimetros?.some(p=>Array.isArray(p.classes))||f.classes)text=categoricalProse(f,{includeScope});
 else if(f.estatistica&&(number(f.estatistica.media)||f.estatistica.perimetros))text=numericProse(f,{includeScope});
 else text=f.texto;
 if(includePeriod&&f.periodo){const when=periodText(f);text=when+', '+lower(text);}
 return text;
}
/** Compara os percentuais da Anatel na ordem de leitura, com os valores de cada cidade. */
export function compararCoberturaMovel(fatos){
 const padrao=/^anatel_smp_\d{6}__(\w+)_(area|domicilios|moradores)_pct$/;
 if(fatos.length<2||fatos.length>3||fatos.some(f=>f.panorama||f.estatistica?.escopo!=='ambos'||f.estatistica?.n!==2))return null;
 const primeira=fatos[0].variavel?.match(padrao);
 if(!primeira||fatos.some(f=>f.variavel?.match(padrao)?.[1]!==primeira[1]||f.periodo!==fatos[0].periodo))return null;
 const dados=Object.fromEntries(fatos.map(f=>[f.variavel.match(padrao)[2],f.estatistica]));
 const porCidade=s=>Object.fromEntries(s.valores.map(v=>[v.codigo_municipio,v.valor]));
 if(Object.values(dados).some(s=>{const v=porCidade(s);return !number(v['1505536'])||!number(v['1504208']);}))return null;
 const tecnologia=primeira[1].toUpperCase(),periodo=fatos[0].periodo;
 const meses=['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
 const data=periodo?.match(/^(\d{2})\/(\d{4})$/);
 const dataLegivel=data&&meses[Number(data[1])-1]?`${meses[Number(data[1])-1]} de ${data[2]}`:periodo;
 const termos={moradores:'dos moradores',domicilios:'dos domicílios',area:'da área do município'};
 const ordem=['moradores','domicilios','area'].filter(k=>dados[k]);
 const frases=ordem.map((k,i)=>{
  const v=porCidade(dados[k]),par=`${fmt(v['1505536'])}% ${termos[k]} em Parauapebas e ${fmt(v['1504208'])}% em Marabá`;
  if(i===0)return `Em ${dataLegivel}, a Anatel estimou cobertura móvel ${tecnologia} para ${par}.`;
  if(k==='domicilios')return `Entre os domicílios, a cobertura estimada foi de ${par.replace(' dos domicílios','')}.`;
  return `Na área territorial, o sinal cobria ${par.replace(' da área do município','')}.`;
 });
 const medias=ordem.map(k=>`${fmt(dados[k].media)} ± ${fmt(dados[k].dp)}% ${termos[k]}`);
 return frases.join(' ')+`\n\nNa média entre as cidades, a cobertura foi de ${join(medias)}.`;
}

/** Agrupa indicadores municipais relacionados em texto corrido. */
function groupedMunicipalProse(group){
 if(group.length<2||group.length>8||group.some(f=>f.tipo!=='municipal'||f.fiscal||!number(f.estatistica?.media)))return null;
 const ids=group.map(f=>f.variavel),match=ids[0]?.match(/^(populacao_cor_raca|populacao_religiao|populacao_sexo|situacao_domicilio|composicao_domiciliar|alfabetizacao|instrucao|domicilios|entorno|transporte|deficiencia_autismo|residencia_favelas)_/);
 if(!match||!ids.every(id=>id.startsWith(match[0])))return null;
 const intros={
  populacao_cor_raca:'A composição por cor ou raça descreve os residentes classificados em cada categoria do levantamento',
  populacao_religiao:'A composição por religião descreve os contingentes de cada categoria, mantendo o universo considerado pela tabela de origem',
  populacao_sexo:'A distribuição por sexo descreve os contingentes de homens e mulheres registrados no levantamento',
  situacao_domicilio:'A situação do domicílio distingue os residentes em áreas urbanas e rurais',
  composicao_domiciliar:'A composição domiciliar descreve a participação dos arranjos familiares e de moradia identificados no levantamento',
  alfabetizacao:'A alfabetização descreve a condição de leitura e escrita considerada pelo levantamento',
  instrucao:'O nível de instrução descreve a escolaridade atingida pela população considerada na tabela',
  domicilios:'Os indicadores de acesso dos domicílios descrevem as condições de saneamento e de serviços básicos registradas pelo levantamento',
  entorno:'Os indicadores do entorno descrevem a presença das características de infraestrutura consideradas na tabela',
  transporte:'Os meios de transporte descrevem os contingentes de pessoas associados às modalidades de deslocamento registradas',
  deficiencia_autismo:'Os indicadores de deficiência e autismo descrevem a participação dessas categorias na população considerada pela tabela',
  residencia_favelas:'A situação de residência distingue a população dentro e fora de favelas, conforme a classificação do levantamento'
 };
 const rows=group.map(f=>{
  const s=f.estatistica,label=lower(f.titulo.split(': ').slice(1).join(': ')||f.titulo);
  return `${pair(s.media,s.escopo==='ambos'&&s.n===2?s.dp:null,s.unidade)} para ${label}`;
 });
 return `${intros[match[1]]}. ${group[0].escopo==='ambos'?'As médias municipais foram':'Os valores registrados foram'} ${join(rows)}.`;
}
// Texto de reserva também é prosa: une variáveis relacionadas em parágrafos
// legíveis em vez de despejar os registros técnicos quando o Gemini falha.
/** Monta os parágrafos de reserva usando os valores originais. */
export function directParagraphs(facts){
 const sorted=[...facts].sort(compareFacts),groups=new Map();
 for(const f of sorted){const key=narrativeGroup(f);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(f);}
 const out=[];let previousContext='';
 for(const group of groups.values()){
  const common=group.every(f=>f.periodo===group[0].periodo&&f.fonte_nome===group[0].fonte_nome),key=common&&group[0].periodo?JSON.stringify([group[0].periodo,group[0].fonte_nome]):'';
  const when=key&&key!==previousContext?periodText(group[0]):'';previousContext=key;
  if(group.length>1&&group.every(f=>/^populacao_\d{4}_pessoas$/.test(f.variavel||'')&&number(f.estatistica?.media))){
   const values=group.map(f=>`${pair(f.estatistica.media,f.escopo==='ambos'?f.estatistica.dp:null,f.estatistica.unidade)} em ${f.periodo}`);
   out.push({texto:`Na evolução histórica da população, ${group[0].escopo==='ambos'?'as médias municipais foram':'os levantamentos registraram'} ${join(values)}.`,fatos:group.map(f=>f.id)});continue;
  }
  const grouped=common?groupedMunicipalProse(group):null;
  if(grouped){out.push({texto:(when?when+', '+lower(grouped):grouped),fatos:group.map(f=>f.id)});continue;}
  let batch=[],body='',contextUsed=false;
  /** Adiciona ao resultado o grupo de frases já reunido. */
  const flush=()=>{if(!batch.length)return;out.push({texto:(when&&!contextUsed?when+', '+lower(body):body),fatos:batch.map(f=>f.id)});contextUsed=true;batch=[];body='';};
  for(const f of group){const sentence=proseForFact(f,{includePeriod:!common,includeScope:false});if(batch.length&&(body.length+sentence.length>1600||batch.length>=3))flush();batch.push(f);body+=(body?' ':'')+sentence;}
  flush();
 }
 return out;
}
/** Distribui os parágrafos do panorama nas dimensões correspondentes. */
export function renderOverview(paragraphs,facts){
 const byId=new Map(facts.map(f=>[f.id,f])),sections=new Map();
 for(const paragraph of paragraphs){
  const refs=paragraph.fatos.map(id=>byId.get(id)),first=refs[0],dimension=dimensionOf(first);
  if(refs.some(f=>!f||dimensionOf(f)!==dimension||Boolean(f.fiscal)!==Boolean(first.fiscal)))throw new Error('Mixed overview sections');
  if(!sections.has(dimension))sections.set(dimension,[]);
  sections.get(dimension).push({...paragraph,first:[...refs].sort(compareFacts)[0]});
 }
 const scope=facts[0]?.escopo_nome||'a região analisada',ada=facts.some(f=>f.perimetro),out=[];
 for(const dimension of [...Object.keys(FAMILIAS),'demografica','socioeconomica','bioclimatica']){
  const entries=sections.get(dimension);if(!entries?.length)continue;
  entries.sort((a,b)=>compareFacts(a.first,b.first));
  let first=true,fiscalStarted=false;
  for(const entry of entries){
   let text=entry.texto.replace(/^\*\*[^\n]+\*\*\s*/,'').trim();
   if(first){
    const intro=Object.hasOwn(FAMILIAS,dimension)?`Quanto à dimensão **${FAMILIAS[dimension].nome.toLocaleLowerCase('pt-BR')}**, `:dimension==='demografica'?(ada?'Quanto aos dados **demográficos** e à caracterização territorial, ':`Quanto aos dados **demográficos** e ao território, considerando ${scope}, `):dimension==='socioeconomica'?'Quanto aos dados **socioeconômicos** da região, ':'Quanto aos dados **bioclimáticos** da região, ';
    text=intro+lower(text);
    first=false;
   }
   if(entry.first.fiscal&&!fiscalStarted){text='Quanto às finanças municipais, os dados fiscais do FINBRA/SICONFI descrevem as receitas municipais. '+text;fiscalStarted=true;}
   out.push(text);
  }
 }
 return out.join('\n\n');
}
