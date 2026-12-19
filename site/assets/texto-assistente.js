import {PERIMETROS,perimeterScopeFor} from './perimetros.js?v=prosa-objetiva4';
import {REDACAO_VERSION,compararCoberturaMovel,enrichFact,directParagraphs,proseForFact,renderOverview} from './redacao-furnas.js?v=comparacao-em-prosa';
export {REDACAO_VERSION};
const dimensions=/^(demográficos|socioeconômicos|bioclimáticos|política|social|econômica|ambiental|segurança|geoespacial e infraestrutura|cibernética e conectividade)$/iu;
/** Identifica títulos antigos que devem entrar como texto corrido. */
const legacyHeading=line=>/^\s*#{1,6}\s/.test(line)||/^\s*\*\*[^*\n]+\*\*\s*$/.test(line);
/** Separa a resposta em parágrafos exibíveis. */
export function paragrafosDaResposta(text){
 return String(text??'').replace(/\r/g,'').split(/\n\s*\n/).map(block=>block.split('\n').filter(line=>!legacyHeading(line)&&!/^Síntese dos dados integrados ao app/i.test(line.trim())).map(line=>line.replace(/^\s*[-*•]\s+/,'').trim()).join(' ').replace(/~~([^~]+)~~/g,'$1').replace(/\*\*([^*\n]+)\*\*/g,(_,word)=>dimensions.test(word)?`**${word}**`:word).trim()).filter(Boolean);
}
// Somente parágrafos e ênfase nas dimensões. Nenhum texto vindo da API vira HTML.
/** Exibe o texto da resposta sem interpretar HTML recebido. */
export function renderTextoAssistente(body,text){
 const doc=body.ownerDocument;
 for(const paragraph of paragrafosDaResposta(text)){
  const p=doc.createElement('p');
  for(const part of paragraph.split(/(\*\*[^*\n]+\*\*)/g)){
   const word=part.startsWith('**')&&part.endsWith('**')?part.slice(2,-2):null;
   if(word&&dimensions.test(word)){const strong=doc.createElement('strong');strong.textContent=word;p.append(strong);}
   else p.append(doc.createTextNode(word??part));
  }
  body.append(p);
 }
}
/** Identifica a camada referenciada no fato recebido. */
function layerFor(f,catalogo){
 return catalogo.camadas?.find(l=>f.variavel===l.id||f.titulo===l.nome||f.id===`variavel.${l.id}`||f.id?.startsWith(`variavel.${l.id}.`)||f.id?.startsWith(`classes.${l.id}.`)||f.id?.endsWith(`.variavel.${l.id}`));
}
/** Redige a descrição local a partir dos metadados do perímetro. */
function metadataProse(f,ids){
 return ids.map(id=>{
  const name=PERIMETROS[id],part=String(f.texto||'').split(name)[1]?.split(/ADA da /)[0]||'',area=part.match(/Área vetorial geodésica:\s*([\d.,]+)\s*ha/i)?.[1];
  return `A ${name} é o perímetro fornecido pela equipe${area?` e tem área vetorial geodésica de ${area} ha`:''}.${id==='ada_lp_eia_rima'?' Ela é a área proposta para o protocolo da LP (EIA/RIMA).':''}`;
 }).join(' ')+(ids.length>1?' As ADAs se sobrepõem e são descritas separadamente.':'');
}
// Compatibilidade com respostas de um servidor ainda no formato anterior.
// A prosa é reconstruída com os valores já fornecidos nos fatos, sem inventar
// medições ou calcular estatísticas diferentes das que a API forneceu.
/** Seleciona a versão da resposta apropriada para a conversa. */
export function respostaParaExibir(payload,catalogo,question='',history=[],context={}){
 const raw=String(payload.resposta||''),facts=Array.isArray(payload.fatos)?payload.fatos:[];
 const ressalva=/O percentual mantém o universo da tabela de origem[.;]\s*(?:a média não é um percentual agregado das duas populações\.)?/gi;
 const comparacao=facts.length&&raw.search(ressalva)>=0?compararCoberturaMovel(facts):null;
 if(comparacao)return comparacao;
 const resposta=raw.replace(ressalva,'').trim();
 const legacy=/(?:^|\n)\s*(?:#{1,6}\s|\*\*(?:Panorama de|Dimensão |Delimitação |Como ler))/u.test(raw)||/\bBIO\d+\s*·/.test(raw)||/ADA da pesquisa mineral:\s*\d/u.test(raw);
 if(!legacy||!facts.length)return paragrafosDaResposta(resposta).join('\n\n');
 const scope=perimeterScopeFor(question,history,context),selected=Object.hasOwn(PERIMETROS,scope||'')?[scope]:scope==='ambas_adas'?Object.keys(PERIMETROS):null;
 const overview=facts.some(f=>f.panorama)||/Panorama de|Dimensão /u.test(raw);
 let prepared=facts.map(original=>{
  let f={...original},layer=layerFor(f,catalogo);if(layer)f=enrichFact(f,layer);
  if(selected&&f.perimetro){
   f.escopo=scope;f.escopo_nome=selected.length===1?PERIMETROS[selected[0]]:'as ADAs da pesquisa mineral e da LP proposta (EIA/RIMA)';
   if(f.estatistica?.perimetros)f.estatistica={...f.estatistica,escopo:scope,perimetros:f.estatistica.perimetros.filter(p=>selected.includes(p.id))};
  }
  if(f.perimetro&&f.id?.endsWith('.limites')){
   const ids=selected||(Object.hasOwn(PERIMETROS,f.escopo||'')?[f.escopo]:Object.keys(PERIMETROS));
   f.redacao=metadataProse(f,ids);f.familia='demografica';f.dimensao='Dimensão demográfica';
  }
  return {...f,panorama:overview};
 });
 if(overview)prepared=prepared.filter(f=>!f.id?.endsWith('.limites_sociais')).map(f=>Array.isArray(f.estatistica?.perimetros)?{...f,estatistica:{...f.estatistica,perimetros:f.estatistica.perimetros.filter(p=>p.status==='ok')}}:f).filter(f=>!Array.isArray(f.estatistica?.perimetros)||f.estatistica.perimetros.length);
 const text=overview?renderOverview(directParagraphs(prepared),prepared):prepared.map(f=>proseForFact(f)).join('\n\n');
 return paragrafosDaResposta(text).join('\n\n');
}
