import {PERIMETROS,perimeterScopeFor} from './perimetros.js?v=prosa-inline3';
import {REDACAO_VERSION,enrichFact,dimensionOf,directParagraphs,proseForFact,renderOverview} from './redacao-furnas.js';
export {REDACAO_VERSION};
const dimensions=/^(demográficos|socioeconômicos|bioclimáticos)$/iu;
const legacyHeading=line=>/^\s*#{1,6}\s/.test(line)||/^\s*\*\*[^*\n]+\*\*\s*$/.test(line);
export function paragrafosDaResposta(text){
 return String(text??'').replace(/\r/g,'').split(/\n\s*\n/).map(block=>block.split('\n').filter(line=>!legacyHeading(line)&&!/^Síntese dos dados integrados ao app/i.test(line.trim())).map(line=>line.replace(/^\s*[-*•]\s+/,'').trim()).join(' ').replace(/~~([^~]+)~~/g,'$1').replace(/\*\*([^*\n]+)\*\*/g,(_,word)=>dimensions.test(word)?`**${word}**`:word).trim()).filter(Boolean);
}
// Somente parágrafos e ênfase nas dimensões. Nenhum texto vindo da API vira HTML.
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
function layerFor(f,catalogo){
 return catalogo.camadas?.find(l=>f.variavel===l.id||f.titulo===l.nome||f.id===`variavel.${l.id}`||f.id?.startsWith(`variavel.${l.id}.`)||f.id?.startsWith(`classes.${l.id}.`)||f.id?.endsWith(`.variavel.${l.id}`));
}
function metadataProse(f,ids){
 return ids.map(id=>{
  const name=PERIMETROS[id],part=String(f.texto||'').split(name)[1]?.split(/ADA da /)[0]||'',area=part.match(/Área vetorial geodésica:\s*([\d.,]+)\s*ha/i)?.[1];
  return `A ${name} é o perímetro fornecido pela equipe${area?` e tem área vetorial geodésica de ${area} ha`:''}.${id==='ada_lp_eia_rima'?' A área da LP é proposta e não indica licença concedida.':''}`;
 }).join(' ')+(ids.length>1?' As ADAs se sobrepõem, por isso são descritas separadamente, sem somar áreas ou pixels.':'')+' O Censo disponível é municipal; não há uma contagem de habitantes estimada para dentro da ADA.';
}
// Compatibilidade com respostas de um servidor ainda no formato anterior.
// A prosa é reconstruída com os valores já fornecidos nos fatos, sem inventar
// medições ou calcular estatísticas diferentes das que a API forneceu.
export function respostaParaExibir(payload,catalogo,question='',history=[],context={}){
 const raw=String(payload.resposta||''),facts=Array.isArray(payload.fatos)?payload.fatos:[];
 const legacy=/(?:^|\n)\s*(?:#{1,6}\s|\*\*(?:Panorama de|Dimensão |Delimitação |Como ler))/u.test(raw)||/\bBIO\d+\s*·/.test(raw)||/ADA da pesquisa mineral:\s*\d/u.test(raw);
 if(!legacy||!facts.length)return paragrafosDaResposta(raw).join('\n\n');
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
 if(overview&&prepared.some(f=>f.perimetro)&&!prepared.some(f=>dimensionOf(f)==='socioeconomica')){
  const first=prepared[0];prepared.push({id:'compat.limites_sociais',panorama:true,perimetro:true,escopo:first.escopo,escopo_nome:first.escopo_nome,familia:'socioeconomica',dimensao:'Dimensão socioeconômica',tema:'Cobertura dos dados',texto:'Os indicadores sociais e os dados fiscais do FINBRA/SICONFI disponíveis no app são municipais; eles não foram calculados para dentro da ADA e não são repartidos proporcionalmente por sua área.'});
 }
 const text=overview?renderOverview(directParagraphs(prepared),prepared):prepared.map(f=>proseForFact(f)).join('\n\n');
 return paragrafosDaResposta(text).join('\n\n');
}
