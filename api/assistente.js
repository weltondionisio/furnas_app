import {AREA_PADRAO,EXPLICACAO_MOSLER,avaliarTerritorio,CENARIOS,ESCALA,nivelER} from '../site/assets/mosler.js';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {scopeFor,createCatalog,coveragePlan,overviewPlan,modelRequest,validatePlan,buildFacts,writerEvidence,writerRequest,validateNarrative,recoverOverviewNarrative,fallbackNarrative} from '../server/assistente-core.js';
import {integrarCatalogo} from '../site/assets/dimensoes.js';
import {PERIMETROS,perimeterPlan,perimeterScopeFor} from '../site/assets/perimetros.js';
import {validarAreas} from '../site/assets/areas-furnas.js';
import {dimensionOf,compararCoberturaMovel,REDACAO_VERSION} from '../server/redacao-furnas.js';

const root=existsSync(resolve(process.cwd(),'site/data/catalogo.json'))?process.cwd():resolve(import.meta.dirname,'..');
// Mesmo modelo declarado em api/assistente.js e .env.example do Regenera (branch main).
// Fixo aqui para evitar que uma GEMINI_MODEL antiga do Windows altere o modelo.
const GEMINI_MODEL_REGENERA='gemini-3.5-flash-lite';
/** Carrega os dados da API e verifica as assinaturas das camadas espaciais. */
export async function loadCatalog(dataDir=resolve(root,'site/data')){
 const [raw,censo,config,extraRaw,fiscalRaw,areasRaw,statsRaw,nacionalRaw]=await Promise.all([
  readFile(resolve(dataDir,'catalogo.json'),'utf8'),readFile(resolve(dataDir,'censo.json'),'utf8'),readFile(resolve(dataDir,'configuracao_app.json'),'utf8'),
  readFile(resolve(dataDir,'assistente_extra.json'),'utf8').catch(error=>{if(error.code==='ENOENT')return '{}';throw error;}),
  readFile(resolve(dataDir,'finbra.json'),'utf8').catch(error=>{if(error.code==='ENOENT')return '{}';throw error;}),
  readFile(resolve(dataDir,'areas_furnas.geojson'),'utf8').catch(error=>{if(error.code==='ENOENT')return '{}';throw error;}),
  readFile(resolve(dataDir,'estatisticas_adas.json'),'utf8').catch(error=>{if(error.code==='ENOENT')return '{}';throw error;}),
  readFile(resolve(dataDir,'recorte_nacional.json'),'utf8').catch(error=>{if(error.code==='ENOENT')return '{}';throw error;})
 ]);
 const extra=JSON.parse(extraRaw),valid=extra.catalogo_sha256===createHash('sha256').update(raw).digest('hex');
 const areas=JSON.parse(areasRaw),estatisticas=JSON.parse(statsRaw);
 if(areas.type)validarAreas(areas);
 const perimetrosValidos=areas.type==='FeatureCollection'&&estatisticas.versao===1&&estatisticas.catalogo_sha256===createHash('sha256').update(raw).digest('hex')&&estatisticas.areas_sha256===createHash('sha256').update(areasRaw).digest('hex');
 // O catálogo bruto continua sendo usado nas assinaturas dos dados espaciais.
 const integrado=integrarCatalogo(JSON.parse(raw),JSON.parse(fiscalRaw),JSON.parse(nacionalRaw));
 return createCatalog(integrado,JSON.parse(censo),JSON.parse(config),extra,valid,{},{areas,estatisticas},perimetrosValidos);
}
class RequestError extends Error{constructor(status,message){super(message);this.status=status;}}
/** Valida a pergunta, o histórico e o contexto recebidos pela API. */
async function readBody(req){
 if(!String(req.headers['content-type']||'').toLowerCase().startsWith('application/json'))throw new RequestError(415,'Envie uma pergunta no formato JSON.');
 let body=req.body;
 if(body===undefined){const chunks=[];let n=0;for await(const chunk of req){n+=Buffer.byteLength(chunk);if(n>30000)throw new RequestError(413,'A mensagem é muito longa.');chunks.push(Buffer.from(chunk));}body=Buffer.concat(chunks).toString('utf8');}
 if(Buffer.isBuffer(body))body=body.toString('utf8');
 if(typeof body==='string'){if(Buffer.byteLength(body)>30000)throw new RequestError(413,'A mensagem é muito longa.');try{body=JSON.parse(body);}catch{throw new RequestError(400,'Mensagem inválida.');}}
 if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).some(k=>!['pergunta','historico','versao','contexto'].includes(k))||Buffer.byteLength(JSON.stringify(body))>30000)throw new RequestError(400,'Formato de mensagem inválido.');
 if(typeof body.pergunta!=='string'||!body.pergunta.trim()||body.pergunta.length>1800)throw new RequestError(400,'Escreva uma pergunta de até 1.800 caracteres.');
 const history=body.historico??[];
 if(!Array.isArray(history)||history.length>6||history.some(item=>!item||typeof item!=='object'||!['user','assistant'].includes(item.role)||typeof item.content!=='string'||item.content.length>3000||Object.keys(item).some(k=>!['role','content'].includes(k))))throw new RequestError(400,'Histórico inválido.');
 if(typeof body.versao!=='string'||!/^[a-f0-9]{64}$/.test(body.versao))throw new RequestError(400,'Recarregue a página antes de consultar os dados.');
 const context=body.contexto??{};
 if(!context||typeof context!=='object'||Array.isArray(context)||Object.keys(context).some(k=>!['camada','municipio','faixa_etaria','pagina','perimetro'].includes(k))||Object.values(context).some(v=>typeof v!=='string'||v.length>180))throw new RequestError(400,'Contexto de seleção inválido.');
 if(context.municipio&&!['todos','1505536','1504208'].includes(context.municipio))throw new RequestError(400,'Município inválido.');
 if(context.perimetro&&!Object.hasOwn(PERIMETROS,context.perimetro))throw new RequestError(400,'Perímetro inválido.');
 return {question:body.pergunta.trim(),history,version:body.versao,context};
}
/** Consulta a mesma triagem por perímetro exibida no painel, inclusive sem o redator externo. */
function consultaMosler(question,history,context,catalog) {
 const q=question.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu,'');
 const escopo=scopeFor(question,history,context);
 const comparacao=/\b(ambos|dois municipios|municipios|cidades|territorio|regiao)\b/.test(q)
   || (/maraba|1504208/.test(q) && /parauapebas|1505536/.test(q));
 const selecao=escopo==='ambos' ? (comparacao?'todos':context.municipio||'todos') : escopo;
 const pedido=perimeterScopeFor(question,history,context);
 const atual=Object.hasOwn(PERIMETROS,pedido) ? pedido : context.perimetro || AREA_PADRAO;
 const areas=pedido==='ambas_adas' && /adas|perimetros|poligonos|pesquisa.*lp|lp.*pesquisa/.test(q)
   ? Object.keys(PERIMETROS) : [atual];
 const ids=Object.keys(CENARIOS).filter(id=>CENARIOS[id].busca.test(q));
 const adas=catalog.perimetrosValidos ? catalog.perimetros.estatisticas.perimetros : undefined;
 const config={...catalog.configuracao.mosler,adas};
 const itens=areas.flatMap(area=>avaliarTerritorio(catalog.byId,config,selecao,area))
   .filter(r=>!ids.length||ids.includes(r.id));
 const metodo=/como|metodo|formula|criterios|calculad|mediana/.test(q);
 const texto=['A análise considera a '+areas.map(id=>PERIMETROS[id]).join(' e a ')+'.'];
 if(metodo)texto.push(EXPLICACAO_MOSLER);
 const municipios=new Map(itens.map(r=>[r.codigo,r]));
 for(const r of municipios.values()){
  const moradores=r.evidencias.E?.valor;
  if(r.setores.length && r.evidencias.E?.setorial && Number.isFinite(moradores)){
   const n=moradores.toLocaleString('pt-BR');
   if(r.setores.length===1)texto.push('Em '+r.cidade+', a área do projeto ocupa parte do setor rural '+r.setores[0]+
     ', onde o Censo de 2022 registrou '+n+' moradores no conjunto do setor.');
   else texto.push('Em '+r.cidade+', a mediana é de '+n+' moradores por setor rural, segundo o Censo 2022.');
  }
 }
 if(metodo||/escala|faixa|classifica|nivel|pequeno/.test(q)){
  texto.push('Do menor para o maior risco, '+ESCALA.map((f,i)=>(i+1)+' de 5, '+f.nome.toLowerCase()+' ('+f.min+' a '+f.max+')').join(' · ')+'.');
 }
 for (const id of Object.keys(CENARIOS)) {
  const grupo=itens.filter(r=>r.id===id && r.risco);
  if(!grupo.length)continue;
  const valores=grupo.map(r=>r.risco.indice+' pontos ('+r.risco.classe.toLowerCase()+', nível '+nivelER(r.risco.indice)+' de 5) em '+r.cidade+(areas.length>1?' na '+PERIMETROS[r.area]:''));
  if(ids.length===1 && id==='seca')for(const r of municipios.values()){
   const percentual=r.evidencias.P?.valor;
   if(Number.isFinite(percentual) && r.evidencias.A)texto.push('No recorte de '+r.cidade+', '+
     percentual.toLocaleString('pt-BR',{maximumFractionDigits:2})+'% dos domicílios utilizam outras fontes de água. '+r.evidencias.A.texto);
  }
  if(ids.length===1 && CENARIOS[id].fonte){
   if(id==='mineracao')texto.push('A análise municipal considera como uma retração da mineração pode afetar o emprego, a renda e as receitas públicas.');
   if(id==='vegetacao')texto.push('A cobertura vegetal e as mudanças de uso do solo indicam a pressão sobre os habitats. A cobertura é medida no conjunto de cada ADA.');
   if(id==='comunicacao')texto.push('O cálculo combina a cobertura 4G estimada nos setores e nas rodovias com as alternativas de conexão de cada município.');
   if(metodo)for(const r of grupo){
    const medidas=['F','S','P','E','A','V'].map(k=>r.evidencias[k].texto.split(' Limites nacionais')[0]);
    texto.push('Em '+r.cidade+', o cálculo considera as seguintes condições. '+medidas.join(' '));
   }
  }
  texto.push('Para '+CENARIOS[id].nome.toLowerCase()+', o resultado foi de '+valores.join(' e ')+'.');
 }
 if(itens.some(r=>CENARIOS[r.id].campo))texto.push('As taxas municipais representam o contexto dos deslocamentos. A gravidade 5 pressupõe uma ocorrência fatal no cenário analisado.');

 const fatos=itens.map(r=>({id:'mosler.'+r.codigo+'.'+r.id+'.'+r.area,
   texto:r.cidade+' · '+r.nome+' · '+Object.entries(r.notas).map(([k,v])=>k+' = '+(v??'sem dados')).join(', '),
   fonte:'Mosler adaptado · '+(CENARIOS[r.id].fonte || 'IBGE, Novo Caged, Anatel'+(r.id==='fogo'?' e MapBiomas':r.id==='seca'?' e WorldClim':CENARIOS[r.id].campo?' e Sinesp':'')),
   links:[{rotulo:'Ver dados e cálculo',href:'/index.html?municipio='+selecao+'&perimetro='+r.area+'#mosler'}]}));
 return {resposta:texto.join('\n\n'),fatos,redacao:REDACAO_VERSION};
}
/** Configura o atendimento HTTP, a recuperação de fatos e a geração de respostas. */
export function createHandler({getCatalog=loadCatalog,fetchImpl=globalThis.fetch,env=process.env}={}){
 const requests=new Map();
 return async function handler(req,res){
  const deadline=Date.now()+52000;
  /** Escreve a resposta JSON com o código HTTP indicado. */
  const send=(status,data)=>{res.statusCode=status;res.setHeader('Content-Type','application/json; charset=utf-8');res.end(JSON.stringify(data));};
  res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('X-Furnas-Redacao',REDACAO_VERSION);
  if(req.method!=='POST'){res.setHeader('Allow','POST');return send(405,{erro:'Método não permitido.'});}
  try{
   const origin=req.headers.origin,host=String(req.headers['x-forwarded-host']||req.headers.host||'').split(',')[0].trim();
   if(origin){let o;try{o=new URL(origin);}catch{return send(403,{erro:'Origem não permitida.'});}if(o.host!==host)return send(403,{erro:'Origem não permitida.'});}
   const {question,history,version,context}=await readBody(req),catalog=await getCatalog();
   if(version!==catalog.versao)return send(409,{erro:'Os dados foram atualizados. Recarregue a página para consultar a mesma versão.'});
   const consulta=question.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu,'');
   const riscoNovo=/\briscos?\b/.test(consulta) && Object.values(CENARIOS).some(c=>c.fonte && c.busca.test(consulta));
   if(riscoNovo || /\bmosler\b|risco (?:de viabilidade|territorial calculado)/i.test(question)){
    return send(200,consultaMosler(question,history,context,catalog));
   }
   const key=env.GEMINI_API_KEY?.trim();
   if(!key||key.startsWith('COLOQUE_'))return send(503,{erro:'O serviço de IA ainda não foi configurado pelo responsável pelo projeto.',codigo:'IA_NAO_CONFIGURADA'});
   const model=GEMINI_MODEL_REGENERA;
   const ip=String(req.headers['x-forwarded-for']||req.socket?.remoteAddress||'local').split(',')[0].slice(0,100),now=Date.now(),prior=requests.get(ip);
   if(!prior||prior.until<now)requests.set(ip,{n:1,until:now+60000});else{if(prior.n>=12)return send(429,{erro:'Muitas perguntas em sequência. Aguarde um minuto e tente novamente.'});prior.n++;}
   if(requests.size>10000)for(const [k,v] of requests)if(v.until<now)requests.delete(k);
   /** Consulta o Gemini respeitando o prazo e interpreta o JSON retornado. */
   async function generate(request){
    const remaining=deadline-Date.now();if(remaining<500)throw new RequestError(504,'A consulta demorou mais que o esperado. Tente novamente.');
    const response=await fetchImpl(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,{method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':key},body:JSON.stringify(request),signal:AbortSignal.timeout(Math.min(request.generationConfig?.maxOutputTokens>7000?45000:25000,remaining))});
    let payload;
    try{payload=await response.json();}catch{throw new RequestError(502,`O Gemini retornou uma resposta inválida (HTTP ${response.status}).`);}
    if(!response.ok){
     const detail=String(payload.error?.message||response.statusText||'Sem detalhes fornecidos pelo serviço.')
      .replaceAll(key,'[CHAVE_OCULTA]')
      .replace(/\b(?:AIza|AQ\.)[A-Za-z0-9._-]{20,}/g,'[CHAVE_OCULTA]')
      .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi,'[CONTA_OCULTA]')
      .replace(/https?:\/\/[^\s)]+/g,'[DOCUMENTACAO_GOOGLE]').slice(0,650);
     const status=String(payload.error?.status||'').replace(/[^A-Z_]/g,'').slice(0,80);
     const reason=(payload.error?.details||[]).map(d=>d.reason).find(r=>typeof r==='string')||'';
     console.error('Assistente Furnas: Gemini',response.status,model,status,detail);
     let message=`O Gemini recusou a consulta (HTTP ${response.status}).`;
     if(response.status===401||/API_KEY_INVALID|ACCESS_TOKEN_TYPE_UNSUPPORTED/.test(reason))message='O Gemini não aceitou a autenticação da chave configurada.';
     else if(response.status===403)message='O Gemini negou acesso ao projeto, à chave ou à região desta consulta.';
     else if(response.status===404)message=`O Gemini não disponibilizou o modelo ${model} para esta consulta.`;
     else if(response.status===429)message='O limite ou a cota de consultas do Gemini foi atingido.';
     throw new RequestError(response.status===429?429:502,`${message} ${status?status+': ':''}${detail}`);
    }
    const candidate=payload.candidates?.[0];
    if(candidate?.finishReason!=='STOP')throw new Error('Incomplete model answer');
    const text=candidate.content?.parts?.filter(p=>typeof p.text==='string'&&!p.thought).map(p=>p.text).join('')||'';
    return JSON.parse(text);
   }
   const plan=validatePlan(perimeterPlan(question,history,context)||coveragePlan(question,catalog)||overviewPlan(question)||await generate(modelRequest(question,history,catalog,context)),catalog);
   const facts=buildFacts(plan,question,history,catalog,context);
   const comparacao=/\b(?:a cobertura|o sinal|dos municípios)\b/i.test(question)?compararCoberturaMovel(facts):null;
   let answer=comparacao||fallbackNarrative(facts),mode=facts.length?'dados_validados':'sem_dados';
   if(!comparacao&&facts.length&&answer.length<40000){
    try{
     const evidence=writerEvidence(facts);
     // Relatórios completos são redigidos por dimensão, em paralelo e sob o
     // mesmo prazo da requisição. Isso evita truncar um relatório extenso.
     const batches=facts.some(f=>f.panorama)&&facts.length>40?[...new Set(facts.map(dimensionOf))].map(d=>facts.filter(f=>dimensionOf(f)===d)).filter(group=>group.length):[facts];
     const drafts=await Promise.allSettled(batches.map(group=>{
      const ids=new Set(group.map(f=>f.id)),subset={fatos:evidence.fatos.filter(f=>ids.has(f.id)),valores:Object.fromEntries(Object.entries(evidence.valores).filter(([,v])=>ids.has(v.fato)))};
      return generate(writerRequest(question,history,group,subset)).then(draft=>{
       if(!Array.isArray(draft?.paragrafos)||draft.paragrafos.some(p=>!Array.isArray(p?.fatos)||p.fatos.some(id=>!ids.has(id))))throw new Error('Invalid batch references');
       return draft;
      });
     }));
     const available=drafts.filter(result=>result.status==='fulfilled');
     if(!available.length)throw new Error('No validated narrative draft');
     const draft={paragrafos:available.flatMap(result=>result.value.paragrafos)};
     try{answer=validateNarrative(draft,facts,evidence);mode='narrativo_validado';}
     catch(error){
      if(!facts.some(f=>f.panorama))throw error;
      const recovered=recoverOverviewNarrative(draft,facts,evidence);answer=recovered.texto;mode=recovered.temas_redigidos?'narrativo_com_dados_validados':'dados_validados';
     }
    }
    catch(error){console.warn('Assistente Furnas: texto dos dados utilizado;',error.name);}
   }
   return send(200,{resposta:answer,fatos:facts,versao:catalog.versao,redacao:REDACAO_VERSION,modo:mode,escopo:facts[0]?.estatistica?.escopo||facts[0]?.escopo||null,pesquisa_web:false});
  }catch(error){
   if(error instanceof RequestError)return send(error.status,{erro:error.message});
   if(['TimeoutError','AbortError'].includes(error.name))return send(504,{erro:'A consulta demorou mais que o esperado. Tente novamente.'});
   console.error('Assistente Furnas:',error.name);
   return send(502,{erro:'Não foi possível validar a resposta com os dados do projeto. Tente reformular a pergunta.'});
  }
 };
}
export default createHandler();
