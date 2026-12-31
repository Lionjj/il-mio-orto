// Aiuti condivisi dai test della pagina: avvio del browser, errori/rete raccolti, esito con codice di uscita.
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
export const url=process.env.PAGINA||new URL('../index.html',import.meta.url).href;
export const out=new URL('../immagini-prova/',import.meta.url).pathname;
export async function avvia(nome){
  const b=await chromium.launch();
  const T={nome,b,falliti:[],controlli:0,errs:[],reqs:[]};
  T.ko=m=>{if(T.falliti.length<25)T.falliti.push(m);else T.altri=(T.altri||0)+1};
  T.ok=(c,m)=>{T.controlli++;if(!c)T.ko(m);return !!c};
  // pagina nuova: raccoglie errori di console, eccezioni e ogni richiesta che non sia file:/data:
  T.nuova=async(o={})=>{
    const ctx=await b.newContext({viewport:{width:o.w||1440,height:o.h||900},colorScheme:o.tema||'light',hasTouch:(o.w||1440)<800});
    if(o.init)await ctx.addInitScript(o.init,o.arg);
    const p=await ctx.newPage();p.errs=[];p.reqs=[];
    const tag=o.etichetta||'';
    p.on('console',m=>{if(m.type()==='error'||m.type()==='warning'){p.errs.push(tag+m.text());T.errs.push(tag+m.text())}});
    p.on('pageerror',e=>{p.errs.push(tag+'PE '+e.message);T.errs.push(tag+'PE '+e.message)});
    p.on('request',r=>{const u=r.url();if(!u.startsWith('file:')&&!u.startsWith('data:')&&!u.startsWith('about:')){p.reqs.push(u);T.reqs.push(u)}});
    await p.goto(url);
    return {ctx,p};
  };
  T.fine=async()=>{
    T.ok(T.reqs.length===0,'richieste esterne: '+T.reqs.slice(0,3).join(' '));
    T.ok(T.errs.length===0,'errori di pagina: '+JSON.stringify(T.errs.slice(0,3)));
    await b.close();
    T.falliti.forEach(f=>console.log('FALLITO',f));
    if(T.altri)console.log('... e altri',T.altri);
    console.log(nome+': '+T.controlli+' controlli, '+(T.falliti.length+(T.altri||0))+' falliti');
    process.exit(T.falliti.length?1:0);
  };
  // un'eccezione dello script non deve mai uscire con 0
  process.on('unhandledRejection',e=>{console.log('FALLITO errore dello script:',e&&e.message||e);process.exit(1)});
  return T;
}
// Funzioni eseguite nella pagina (passate a page.evaluate come testo): niente numeri scritti a mano, tutto dal dato.
export const MAPPA=`(()=>{
  const R=e=>e.getBoundingClientRect();
  const D=window.ORTO.dati;let atteso=0;
  ['alberi','aromatiche','fiori'].forEach(k=>(D[k]||[]).forEach(r=>atteso+=(r.posti||[]).length));
  atteso+=window.ORTO.letti.length+D.progetto.acqua.cisterne.numero+(D.progetto.acqua.tetto&&D.progetto.acqua.tetto.presente?1:0);
  const keys=[...document.querySelectorAll('#mappa [data-posto]')].map(e=>e.dataset.posto);
  const dup=keys.filter((k,i)=>keys.indexOf(k)!==i);
  const T=[...document.querySelectorAll('#mappa text.et,#mappa text.zn,#mappa text.sett,#mappa text.pillola,#mappa .pend text,#mappa text.lt')];
  const L=T.map(t=>{const r=R(t);return {t:t.textContent,x0:r.left,y0:r.top,x1:r.right,y1:r.bottom,svg:t.ownerSVGElement}}).filter(l=>l.x1>l.x0);
  const sovr=[];for(let i=0;i<L.length;i++)for(let j=i+1;j<L.length;j++){const a=L[i],c=L[j];if(a.svg!==c.svg)continue;
    const g=Math.max(Math.max(a.x0-c.x1,c.x0-a.x1),Math.max(a.y0-c.y1,c.y0-a.y1));if(g<2)sovr.push(a.t+' / '+c.t)}
  const fuori=L.filter(l=>{const s=R(l.svg);return l.x0<s.left-.5||l.x1>s.right+.5||l.y0<s.top-.5||l.y1>s.bottom+.5}).map(l=>l.t);
  return {atteso,n:new Set(keys).size,tot:keys.length,dup,sovr,fuori,etichette:L.length};
})()`;
// Forza una sovrapposizione: sposta la seconda etichetta sulla prima (stesso pannello). Restituisce quante coppie ora si toccano.
export const FORZA_SOVRAPPOSIZIONE=`(()=>{
  const ts=[...document.querySelectorAll('#mappa text.et')];
  for(let i=0;i<ts.length;i++)for(let j=i+1;j<ts.length;j++){
    if(ts[i].ownerSVGElement!==ts[j].ownerSVGElement)continue;
    const a=ts[i].getBoundingClientRect(),c=ts[j].getBoundingClientRect();
    const dx=a.left-c.left,dy=a.top-c.top;
    ts[j].style.transform='translate('+dx+'px,'+dy+'px)';
    ts[j].setAttribute('transform',(ts[j].getAttribute('transform')||'')+' translate('+dx+' '+dy+')');
    return true;
  }
  return false;
})()`;
// Testo di una scheda o di una pagina e' "completo": niente valori vuoti stampati
export const SPORCO=/undefined|NaN|\[object|\bnull\b/;
// Prodotti che chiedono l'avviso: elenco indipendente dalla pagina
export const PRODOTTI=/\b(rame|sapon\w*|neem|bicarbonat\w*|macerat\w*|equiset\w*|decott\w*|infus\w*|zolfo|insetticid\w*|fungicid\w*|ortica)\b/i;
