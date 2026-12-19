import {renderTextoAssistente,respostaParaExibir,REDACAO_VERSION} from './texto-assistente.js?v=sete-dimensoes-comparacao';
/** Cria um elemento com texto e classe opcional. */
const el=(tag,text,className)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(className)n.className=className;return n;};
/** Monta a interface de conversa e conecta as consultas à API. */
export function assistenteFurnas(catalogo,censo,configuracao,extras,getContext,perimetros={},destino=null,signal){
 const root=el('div');root.id='assistente-furnas-root';root.dataset.redacao=REDACAO_VERSION;const shadow=root.attachShadow({mode:'open'}),style=el('style');
 style.textContent=`
 :host{font-family:Nunito,system-ui,sans-serif;color:#233a3b}*{box-sizing:border-box}button,textarea{font:inherit}button{cursor:pointer}button:focus-visible,a:focus-visible,textarea:focus-visible{outline:3px solid #bd7959;outline-offset:3px}
 .launch{position:fixed;right:22px;bottom:22px;z-index:1100;display:flex;align-items:center;gap:10px;border:1px solid #006b6b;border-radius:999px;padding:13px 19px;background:#007d7d;color:white;font-size:14px;font-weight:800;box-shadow:0 5px 20px #073f4030}.launch svg{width:22px;height:22px}.launch:hover{background:#006e6e}
 dialog{position:fixed;inset:auto 18px 18px auto;margin:0;width:min(510px,calc(100vw - 36px));max-width:none;height:min(750px,calc(100dvh - 36px));max-height:calc(100dvh - 36px);border:1px solid #cbded8;border-radius:20px;background:#fff;color:#233a3b;padding:0;box-shadow:0 18px 70px #052e3145;overflow:hidden}dialog::backdrop{background:#073f402b}.panel{height:100%;display:flex;flex-direction:column}.head{padding:18px;display:flex;justify-content:space-between;gap:12px;background:#073f40;color:#fff}.head h2{font-size:18px;margin:0 0 5px}.head p{font-size:13px;line-height:1.5;margin:0;color:#c7e1da}.close{height:32px;flex:none;border:1px solid #90b7ae;border-radius:8px;padding:4px 9px;background:transparent;color:#fff;font-size:14px}.log{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;display:flex;flex-direction:column;gap:14px;padding:17px}.message{padding:14px;border:1px solid #e2ece7;border-radius:13px;background:#f1f7f4;font-size:14px;line-height:1.65;overflow-wrap:anywhere}.message.user{align-self:flex-end;max-width:91%;border-color:#007d7d;background:#007d7d;color:white}.role{display:block;font-size:12px;letter-spacing:.02em;margin-bottom:6px}.body p{white-space:pre-wrap;margin:0 0 12px}.body p:last-child{margin-bottom:0}.sources{border-top:1px solid #d4e2db;margin-top:13px;padding-top:9px;font-size:12px;color:#576f66}.sources summary{cursor:pointer;padding:4px 0;font-weight:800}.sources ol{margin:8px 0 0;padding-left:17px;max-height:240px;overflow:auto}.sources li{padding-bottom:12px}.sources li p{margin:0 0 5px;white-space:pre-wrap}.sources small{font-size:11px;line-height:1.45;display:block;overflow-wrap:anywhere}.links{display:flex;flex-wrap:wrap;gap:7px;margin-top:11px}.links a{font-size:12px;color:#007d7d;border:1px solid #c5dad3;border-radius:7px;padding:5px 8px;text-decoration:none;background:white;font-weight:800}.error{background:#fff3eb;color:#835232;border-color:#f1d8c6}.status{padding:0 17px;min-height:22px;font-size:12px;color:#536e64}.form{border-top:1px solid #dde8e2;padding:13px 16px 16px;display:grid;gap:8px}.form label{font-size:13px;font-weight:800}textarea{width:100%;min-height:70px;max-height:140px;resize:vertical;border:1px solid #c7dbd1;border-radius:10px;padding:11px;font-size:14px;color:#233a3b;background:#fbfdfc}.actions{display:flex;justify-content:space-between;gap:10px}.send,.clear{font-size:14px;border-radius:8px;padding:9px 13px;font-weight:800}.send{background:#007d7d;color:white;border:1px solid #007d7d}.clear{background:white;color:#007d7d;border:1px solid #c8ddd4}.suggestions{display:flex;flex-wrap:wrap;gap:6px;padding:0 17px 10px}.suggestions button{font-size:12px;border:1px solid #cde0d6;background:white;color:#326453;border-radius:20px;padding:6px 9px}button:disabled{opacity:.5;cursor:wait}
 @media(max-width:520px){.launch{right:14px;bottom:14px;padding:12px 15px}dialog{inset:8px;width:calc(100vw - 16px);height:calc(100dvh - 16px);max-height:none}.log{padding:12px}.message{padding:12px}}
 .inline{display:block;width:100%;border:1px solid #cadfd8;border-radius:14px;overflow:hidden;background:white}.inline .head{background:#0e5148}.inline .log{max-height:340px;min-height:100px}.inline .form{background:#f5faf8}.inline textarea{min-height:54px}.inline .status:empty{min-height:0}
 .inline .head{order:0;padding:6px 11px;align-items:center}.inline .head h2{margin:0;font-size:15px}.inline .head p{display:none}.inline .close{height:auto;padding:3px 7px;font-size:12px}
 .inline .form{order:1;display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;padding:5px 9px;gap:6px}.inline .form label{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}.inline textarea{min-height:36px;height:36px;resize:vertical;padding:7px;font-size:13px}.inline .actions{gap:4px}.inline .send,.inline .clear{font-size:12px;padding:6px 8px}.inline .clear[hidden]{display:none}
 .inline .suggestions{order:2;flex-wrap:nowrap;overflow:auto;padding:0 9px 5px}.inline .suggestions button{white-space:nowrap;padding:3px 7px;font-size:11px}.inline .status{order:3}.inline .log{order:4;min-height:0;padding:8px}.inline .log:empty{padding:0}
 @media(prefers-reduced-motion:reduce){*{scroll-behavior:auto}}`;
 const launch=el('button',null,'launch');launch.type='button';launch.setAttribute('aria-haspopup','dialog');launch.setAttribute('aria-expanded','false');
 const symbol=document.createElementNS('http://www.w3.org/2000/svg','svg');symbol.setAttribute('viewBox','0 0 24 24');symbol.setAttribute('aria-hidden','true');
 const path=document.createElementNS('http://www.w3.org/2000/svg','path');path.setAttribute('d','M5 4h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-8l-5 3v-3H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2ZM7 9h10M7 13h7');path.setAttribute('fill','none');path.setAttribute('stroke','currentColor');path.setAttribute('stroke-width','1.6');path.setAttribute('stroke-linecap','round');symbol.append(path);launch.append(symbol,el('span','Assistente Furnas'));
 const dialog=destino?el('section',null,'inline'):el('dialog');dialog.setAttribute('aria-labelledby','furnas-assistant-title');const panel=el('div',null,'panel'),head=el('header',null,'head'),intro=el('div'),title=el('h2','Assistente Furnas');title.id='furnas-assistant-title';intro.append(title,el('p','Pergunte sobre os dados, mapas e gráficos do projeto.'));
 const close=el('button',destino?'Recolher':'Fechar','close');close.type='button';head.append(intro,close);
 const log=el('div',null,'log');log.setAttribute('role','log');log.setAttribute('aria-live','polite');log.setAttribute('aria-relevant','additions');
 const suggestions=el('div',null,'suggestions');for(const text of ['Compare a cobertura 4G dos municípios','Panorama de Parauapebas','Resumo da ADA da pesquisa mineral','Como funciona o método Mosler?']){const button=el('button',text);button.type='button';button.addEventListener('click',()=>{input.value=text;form.requestSubmit();});suggestions.append(button);}
 const status=el('div',null,'status');status.setAttribute('role','status');const form=el('form',null,'form'),label=el('label','Sua pergunta');label.htmlFor='furnas-assistant-question';
 const input=el('textarea');input.id='furnas-assistant-question';input.placeholder='Ex.: resuma a ADA da pesquisa mineral; ou compare a cobertura das duas ADAs.';input.maxLength=1800;input.required=true;
 const actions=el('div',null,'actions'),clear=el('button','Limpar conversa','clear'),send=el('button','Enviar','send');clear.type='button';send.type='submit';actions.append(clear,send);form.append(label,input,actions);
 panel.append(head,log,suggestions,status,form);dialog.append(panel);shadow.append(style);if(!destino)shadow.append(launch);shadow.append(dialog);
 const version=crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify({catalogo,censo,configuracao,extras,perimetros}))).then(buffer=>[...new Uint8Array(buffer)].map(v=>v.toString(16).padStart(2,'0')).join(''));
 let controller,generation=0,history=[],pending=false;
 signal?.addEventListener('abort',()=>{generation++;controller?.abort();},{once:true});
 /** Insere uma mensagem e suas evidências no histórico visível. */
 function message(role,text,facts=[],error=false){
  const box=el('article',null,`message ${role}${error?' error':''}`),body=el('div',null,'body');
  if(role==='assistant')renderTextoAssistente(body,text);
  else for(const paragraph of String(text).split(/\n\s*\n/).filter(Boolean))body.append(el('p',paragraph));
  box.append(el('strong',role==='user'?'Você':'Assistente','role'),body);
  if(facts.length){const details=el('details',null,'sources'),list=el('ol');details.append(el('summary','Fontes e dados utilizados'));for(const fact of facts){const li=el('li');li.append(el('p',fact.texto),el('small',fact.fonte));list.append(li);}details.append(list);box.append(details);
   const row=el('div',null,'links'),seen=new Set();for(const fact of facts)for(const link of fact.links||[]){if(seen.size>=5||!/^\/(?:index|comparacao|indicadores|dados)\.html(?:[?#].*)?$/.test(link.href)||seen.has(link.href))continue;seen.add(link.href);const a=el('a',link.rotulo);a.href=link.href;a.addEventListener('click',event=>{const target=new URL(a.href,location.href);if(/\/(?:index\.html)?$/.test(location.pathname)&&target.pathname==='/index.html'&&(target.searchParams.get('camada')||target.searchParams.get('perimetro'))){event.preventDefault();window.dispatchEvent(new CustomEvent('furnas-selecionar-camada',{detail:{id:target.searchParams.get('camada'),municipio:target.searchParams.get('municipio')||'todos',perimetro:target.searchParams.get('perimetro')||''}}));if(!destino)dialog.close();}});row.append(a);}box.append(row);
  }
  log.append(box);if(role==='assistant')log.scrollTop+=box.getBoundingClientRect().top-log.getBoundingClientRect().top-8;else log.scrollTop=log.scrollHeight;
 }
 /** Reativa os controles quando a consulta termina. */
 function ready(){pending=false;send.disabled=false;input.disabled=false;suggestions.querySelectorAll('button').forEach(b=>b.disabled=false);log.setAttribute('aria-busy','false');status.textContent='';}
 /** Cancela a consulta e reinicia a conversa. */
 function reset(){generation++;controller?.abort();history=[];log.replaceChildren();input.value='';ready();clear.hidden=Boolean(destino);if(!destino)message('assistant','Olá! Posso ajudar a explorar os dados dos municípios e das áreas do Projeto Furnas. O que você gostaria de conhecer?');if(dialog.open)input.focus();}
 reset();
 // No território, a conversa começa aberta e pode ser recolhida sem perder o histórico.
 if(destino){
  close.setAttribute('aria-expanded','true');
  close.addEventListener('click',()=>{
   const abrir=close.getAttribute('aria-expanded')==='false';
   close.setAttribute('aria-expanded',String(abrir));
   close.textContent=abrir?'Recolher':'Expandir';
   for(const parte of [log,suggestions,status,form])parte.style.display=abrir?'':'none';
  });
 }else{
  launch.addEventListener('click',()=>{dialog.showModal();launch.setAttribute('aria-expanded','true');input.focus();});
  close.addEventListener('click',()=>dialog.close());
  dialog.addEventListener('close',()=>{launch.setAttribute('aria-expanded','false');launch.focus();});
  dialog.addEventListener('click',event=>{if(event.target!==dialog)return;const r=dialog.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)dialog.close();});
 }
 clear.addEventListener('click',reset);input.addEventListener('keydown',event=>{if(event.key==='Enter'&&!event.shiftKey&&!event.isComposing){event.preventDefault();form.requestSubmit();}});
 form.addEventListener('submit',async event=>{
  event.preventDefault();const question=input.value.trim();if(!question||pending)return;const run=++generation;pending=true;send.disabled=true;input.disabled=true;suggestions.querySelectorAll('button').forEach(b=>b.disabled=true);log.setAttribute('aria-busy','true');status.textContent='Consultando os dados e preparando a explicação…';const previous=history.slice(-6),requestContext={...getContext()};message('user',question);clear.hidden=false;input.value='';controller=new AbortController();const timer=setTimeout(()=>controller.abort(),58000);
  try{
   const response=await fetch('/api/assistente',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({pergunta:question,historico:previous,versao:await version,contexto:requestContext}),signal:controller.signal});let payload;try{payload=await response.json();}catch{throw new Error('O serviço do assistente não está disponível neste endereço.');}
   if(run!==generation)return;if(!response.ok)throw new Error(payload.erro||'Não foi possível consultar o assistente.');if(typeof payload.resposta!=='string'||!Array.isArray(payload.fatos))throw new Error('A resposta recebida não é válida.');const answer=respostaParaExibir(payload,catalogo,question,previous,requestContext);message('assistant',answer,payload.fatos);root.dataset.redacaoServidor=payload.redacao||'anterior';history.push({role:'user',content:question},{role:'assistant',content:answer.slice(0,3000)});history=history.slice(-6);
  }catch(error){if(run===generation)message('assistant',error.name==='AbortError'?'A consulta foi interrompida. Tente novamente.':error.message,[],true);}
  finally{clearTimeout(timer);if(run===generation){ready();if(dialog.open)input.focus();}}
 });
 destino?.append(root);
 return root;
}
