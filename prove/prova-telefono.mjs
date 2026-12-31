// Telefono: niente scroll orizzontale a 320 e 375 (e piu' larghi), bersagli da toccare, mappa senza etichette sovrapposte, errori, chiaro e scuro.
import {avvia,MAPPA} from './comune.mjs';
const T=await avvia('prova-telefono');const {ok,ko}=T;
const clic=(p,sel)=>p.evaluate(s=>document.querySelector(s).click(),sel);
const ovf=p=>p.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);
const piccoli=p=>p.evaluate(()=>{const o=[];
  document.querySelectorAll('button,a[href],select,input:not([type=hidden]),summary,[role=tab],label').forEach(e=>{
    if(e.closest('[hidden]')||e.closest('dialog:not([open])')||e.closest('svg'))return;
    const cs=getComputedStyle(e);if(cs.display==='none'||cs.visibility==='hidden')return;
    let r=e.getBoundingClientRect();
    if(e.matches('input[type=checkbox],input[type=radio]')){const l=e.closest('label');if(l)r=l.getBoundingClientRect()}
    if(e.tagName==='LABEL'&&!e.querySelector('input'))return;
    if(!r.width||!r.height)return;
    if(e.matches('th.cropcol .lk')&&e.nextElementSibling)return; // nome nella tabella del calendario: la cella sotto di lui porta il nome della coltura, come nella prova precedente
    if(e.closest('p,.note,li.lp-h,.sh dd')&&e.matches('a,.lk'))return; // collegamenti dentro una frase
    if(r.height<43.5||r.width<43.5)o.push((e.id||e.className||e.tagName)+' '+(e.textContent||e.value||'').trim().slice(0,22)+' '+Math.round(r.width)+'x'+Math.round(r.height));
  });return [...new Set(o)]});

for(const w of [320,375,768,1440])for(const tema of ['light','dark']){
  const tag=w+' '+tema;
  const {ctx,p}=await T.nuova({w,h:w<800?812:1000,tema,etichetta:tag+' '});
  const viste=[];
  const misura=async nome=>{const o=await ovf(p);T.controlli++;if(o>0)ko(`${tag} scroll orizzontale ${o}px in ${nome}`);viste.push(nome)};
  for(const v of ['dafare','pianta','calendario','colture','difesa']){
    await clic(p,'#t-'+v);
    if(v==='dafare')await p.evaluate(()=>document.querySelectorAll('#dafare details').forEach(d=>d.open=true));
    await misura(v);
    if(v==='pianta'){
      // mappa: posizioni una volta, etichette senza sovrapposizioni, nei vari mesi e anni
      for(const [a,m] of [[1,'1'],[2,'6'],[4,'0']]){
        await p.evaluate(a=>{const s=document.querySelector('#sel-anno');s.value=String(a);s.dispatchEvent(new Event('change',{bubbles:true}))},a);
        await p.selectOption('#sel-mese',m);
        const r=await p.evaluate(MAPPA);T.controlli++;
        if(r.n!==r.atteso||r.tot!==r.atteso||r.dup.length||r.sovr.length||r.fuori.length)ko(`${tag} mappa a${a}/m${m}: ${JSON.stringify({...r,sovr:r.sovr.slice(0,3),fuori:r.fuori.slice(0,3)})}`);
        await misura('mappa');
      }
      await clic(p,'#seg-pianta input[value=rotazione]');await misura('rotazione');
      await clic(p,'#seg-pianta input[value=mappa]');
    }
    if(v==='colture')for(const s of ['alberi','fiori','ortaggi']){await clic(p,'#seg-col input[value='+s+']');await misura('colture-'+s)}
    if(v==='difesa'){await clic(p,'#seg-difesa input[value=quando]');await misura('difesa-quando');await clic(p,'#seg-difesa input[value=malattie]')}
    if(v==='calendario'){await clic(p,'#seg-cal input[value=anno]');await misura('calendario-anno');await clic(p,'#seg-cal input[value=mese]')}
    // bersagli da toccare, solo da telefono e tablet
    if(w<=768){const pc=await piccoli(p);T.controlli++;if(pc.length)ko(`${tag} bersagli piccoli in ${v}: ${pc.slice(0,4).join(' | ')}`)}
  }
  // una scheda di coltura e una di pianta, aperte, non allargano la pagina
  await clic(p,'#t-colture');
  await p.evaluate(()=>{document.querySelector('#seg-col input[value=ortaggi]').click();document.querySelector('#lista .card').click()});await misura('scheda coltura');
  await p.evaluate(()=>document.querySelector('#scheda').close());
  await p.evaluate(()=>window.apriSchedaPianta(PIANTE[0].kind+':'+PIANTE[0].id));await misura('scheda pianta');
  if(w<=768){const pc=await piccoli(p);T.controlli++;if(pc.length)ko(`${tag} bersagli piccoli nella scheda: ${pc.slice(0,4).join(' | ')}`)}
  await p.evaluate(()=>document.querySelector('#scheda').close());
  // Impostazioni con l'elenco delle piante aperto, e il modulo di impianto
  await p.evaluate(()=>{document.querySelector('#le-piante').open=true});await misura('impostazioni');
  await p.evaluate(()=>document.querySelector('#le-piante-b [data-pf-apri]').click());await misura('modulo di impianto');
  ok(p.errs.length===0,tag+' errori '+p.errs.slice(0,2));
  await ctx.close();
}
// Scheda di un albero appena piantato (Impostazioni > Le tue piante): la data e i pulsanti non si coprono, a nessuna larghezza, col nome e la data piu lunghi
for(const w of [320,375,414,768,1440]){
  const tag='piantata '+w;
  const {ctx,p}=await T.nuova({w,h:w<800?812:1000,etichetta:tag+' '});
  await clic(p,'#t-dafare');
  await p.evaluate(()=>{document.querySelector('#le-piante').open=true});
  const id=await p.evaluate(()=>{let b=null,n=0;document.querySelectorAll('#le-piante-b [data-pf-apri]').forEach(x=>{const l=x.closest('li').querySelector('[data-scheda-pianta]').textContent.length;if(l>n){n=l;b=x}});b.click();return b.dataset.pfId});
  await p.selectOption('#le-piante-b form.pf [name=m]','9');await p.selectOption('#le-piante-b form.pf [name=h]','2');
  await p.click('#le-piante-b form.pf button[type=submit]');
  await p.waitForFunction(()=>/Impianto salvato/.test(document.querySelector('#pf-ok').textContent),null,{timeout:5000}).catch(()=>{});
  ok(/Impianto salvato: .*settembre/.test(await p.innerText('#pf-ok'))&&await p.getAttribute('#pf-ok','role')==='status',tag+' conferma visibile del salvataggio mancante');
  const r=await p.evaluate(id=>{
    const li=document.querySelector('#le-piante-b [data-fk="'+id+':imp"]'),d=li.querySelector('.muted'),R=e=>e.getBoundingClientRect();
    const a=R(d),bs=[...li.querySelectorAll('.pc-b .ibtn')].map(b=>({t:b.textContent,r:R(b)}));
    const tocca=(x,y)=>x.left<y.right&&y.left<x.right&&x.top<y.bottom&&y.top<x.bottom;
    return {txt:d.textContent,tagliato:d.scrollWidth>d.clientWidth+1,n:bs.length,
      sovr:bs.filter(b=>tocca(a,b.r)).map(b=>b.t),basso:bs.filter(b=>b.r.height<43.5).map(b=>b.t),
      fuori:bs.filter(b=>b.r.right>innerWidth||b.r.left<0).map(b=>b.t),ovf:document.documentElement.scrollWidth-innerWidth};
  },id);
  ok(/Impianto: seconda metà di settembre/.test(r.txt)&&r.n===2,tag+' scheda non come atteso '+JSON.stringify(r));
  ok(r.sovr.length===0,tag+' la data e coperta da: '+r.sovr.join(' | '));
  ok(!r.tagliato&&!r.basso.length&&!r.fuori.length&&r.ovf<=0,tag+' data tagliata o pulsanti fuori/piccoli '+JSON.stringify(r));
  ok(p.errs.length===0,tag+' errori '+p.errs.slice(0,2));
  await ctx.close();
}
// Conferma di salvataggio e annullamento dell'impianto: sempre dentro la finestra, senza coprire ne' la barra in basso ne' il comando appena usato,
// e senza spostare niente quando sparisce. Da fare, Impostazioni (una pianta in fondo all'elenco) e scheda della pianta, a 375 e 1440.
const SNAP=`(()=>{const R=e=>{if(!e)return null;const r=e.getBoundingClientRect();return [r.top,r.left,r.width,r.height].map(x=>Math.round(x*10)/10)};
  const d=document.querySelector('#scheda');
  return {sy:scrollY,sh:document.documentElement.scrollHeight,dt:d?d.scrollTop:0,
    r:['#scheda','#sh>*:first-child','#sh .sh-head','#le-piante','#le-piante-s','#dafare>*:first-child','#dafare .pg'].map(s=>R(document.querySelector(s)))}})()`;
const GEO=`((a)=>{const el=[...document.querySelectorAll('.pf-ok')].find(e=>e.textContent.trim());if(!el)return {assente:true};
  const R=e=>e.getBoundingClientRect(),r=R(el),cs=getComputedStyle(el),vw=document.documentElement.clientWidth,vh=innerHeight;
  const tocca=(x,y)=>x.left<y.right&&y.left<x.right&&x.top<y.bottom&&y.top<x.bottom;
  const tb=document.querySelector('#tabs'),bar=tb&&getComputedStyle(tb).position==='fixed'?R(tb):null;
  const dlg=document.querySelector('dialog[open]');
  const bott=[...document.querySelectorAll('[data-fk="'+a.id+':'+a.dove+'"] button')].map(b=>R(b));
  return {txt:el.textContent,dentro:r.top>=-0.5&&r.left>=-0.5&&r.bottom<=vh+.5&&r.right<=vw+.5&&r.width>0,
    visibile:cs.display!=='none'&&+cs.opacity>.95&&cs.visibility==='visible'&&(!dlg||dlg.contains(el)),
    inFlusso:cs.position!=='fixed',click:cs.pointerEvents,
    sulBar:!!bar&&tocca(r,bar),sulComando:tocca(r,a.rif)||bott.some(b=>tocca(r,b)),
    live:el.getAttribute('role')==='status'&&el.getAttribute('aria-live')==='polite',r:[r.top,r.bottom]}})`;
async function confermaControlla(p,tag,id,dove,rif,txt){
  await p.waitForFunction(()=>{const e=[...document.querySelectorAll('.pf-ok')].find(x=>x.textContent.trim());return !!e&&+getComputedStyle(e).opacity>.95},null,{timeout:5000}).catch(()=>{});
  const g=await p.evaluate(GEO+'('+JSON.stringify({id,dove,rif})+')');
  if(g.assente){ko(tag+' nessuna conferma visibile');return}
  ok(txt.test(g.txt),tag+' testo della conferma: '+g.txt);
  ok(g.dentro,tag+' la conferma e fuori dalla finestra '+JSON.stringify(g.r));
  ok(g.visibile,tag+' la conferma non si vede (nascosta o dietro la finestra aperta)');
  ok(!g.inFlusso,tag+' la conferma occupa spazio nella pagina');
  ok(g.click==='none',tag+' la conferma blocca i tocchi');
  ok(!g.sulBar,tag+' la conferma copre la barra in basso');
  ok(!g.sulComando,tag+' la conferma copre il comando appena usato');
  ok(g.live,tag+' la conferma non e un avviso per lo screen reader');
  const prima=await p.evaluate(SNAP);
  await p.evaluate(()=>document.querySelectorAll('.pf-ok').forEach(e=>{e.textContent=''}));
  await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  const dopo=await p.evaluate(SNAP);
  ok(JSON.stringify(prima)===JSON.stringify(dopo),tag+' qualcosa si sposta quando la conferma sparisce: '+JSON.stringify(prima)+' -> '+JSON.stringify(dopo));
}
for(const w of [375,1440]){
  const base='conferma '+w;
  const {ctx,p}=await T.nuova({w,h:w<800?812:900,etichetta:base+' '});
  const salva=async(sel,id,dove,rifSel)=>{
    await p.locator(sel).first().click();
    const f=p.locator('form.pf[data-pf="'+id+'"]');
    await f.locator('button[type=submit]').scrollIntoViewIfNeeded();
    const rif=await f.evaluate(e=>{const r=e.getBoundingClientRect();return {top:r.top,bottom:r.bottom,left:r.left,right:r.right}});
    await f.locator('button[type=submit]').click();
    return rif;
  };
  const togli=async(id,dove,sel)=>{
    const b=p.locator(sel+' [data-pf-togli][data-pf-id="'+id+'"]');
    await b.scrollIntoViewIfNeeded();
    const rif=await b.evaluate(e=>{const r=e.getBoundingClientRect();return {top:r.top,bottom:r.bottom,left:r.left,right:r.right}});
    await b.click();return rif;
  };
  // Da fare: un lavoro "Pianta" dentro un gruppo, salvo; poi annullo dalla stessa pianta nell'elenco
  await clic(p,'#t-dafare');
  await p.evaluate(()=>document.querySelectorAll('#dafare details').forEach(d=>d.open=true));
  const idT=await p.evaluate(()=>document.querySelector('#dafare [data-pf-apri][data-dove=task]').dataset.pfId);
  let rif=await salva('#dafare [data-pf-apri][data-dove=task]',idT,'task');
  await confermaControlla(p,base+' Da fare, salva',idT,'task',rif,/Impianto salvato: /);
  await p.evaluate(()=>{document.querySelector('#le-piante').open=true});
  rif=await togli(idT,'imp','#le-piante-b');
  await confermaControlla(p,base+' Da fare, annulla',idT,'imp',rif,/Impianto annullato: /);
  // Impostazioni: l'ultima pianta dell'elenco
  const idI=await p.evaluate(()=>{const b=[...document.querySelectorAll('#le-piante-b [data-pf-apri]')].filter(x=>/piantato/.test(x.textContent)).pop();b.dataset.ultimo='1';return b.dataset.pfId});
  rif=await salva('#le-piante-b [data-ultimo="1"]',idI,'imp');
  await confermaControlla(p,base+' Impostazioni, salva',idI,'imp',rif,/Impianto salvato: /);
  rif=await togli(idI,'imp','#le-piante-b');
  await confermaControlla(p,base+' Impostazioni, annulla',idI,'imp',rif,/Impianto annullato: /);
  // scheda della pianta (finestra modale)
  const idS=await p.evaluate(()=>{const x=PIANTE.find(q=>{const s=statoPiante()[q.id];return s&&s.impianto==='nuovo'&&!s.piantata});window.apriSchedaPianta(x.kind+':'+x.id);return x.id});
  rif=await salva('#sh [data-pf-apri]',idS,'scheda');
  await confermaControlla(p,base+' scheda, salva',idS,'scheda',rif,/Impianto salvato: /);
  rif=await togli(idS,'scheda','#sh');
  await confermaControlla(p,base+' scheda, annulla',idS,'scheda',rif,/Impianto annullato: /);
  // alla scadenza vera (9 s) la conferma sparisce da sola e niente si sposta
  rif=await salva('#sh [data-pf-apri]',idS,'scheda');
  await p.waitForFunction(()=>[...document.querySelectorAll('.pf-ok')].some(x=>x.textContent.trim()&&+getComputedStyle(x).opacity>.95),null,{timeout:5000});
  const a=await p.evaluate(SNAP);
  const v=await p.waitForFunction(()=>[...document.querySelectorAll('.pf-ok')].every(e=>!e.textContent.trim()),null,{timeout:15000}).then(()=>true,()=>false);
  await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  ok(v,base+' la conferma non sparisce dopo 9 s');
  ok(JSON.stringify(a)===JSON.stringify(await p.evaluate(SNAP)),base+' la scheda si sposta quando la conferma scade da sola');
  // chiusa la scheda, la sua conferma non deve ricomparire aprendo subito un'altra pianta
  await togli(idS,'scheda','#sh');
  const vista=await p.waitForFunction(()=>document.querySelector('#pf-ok-s').textContent.trim(),null,{timeout:5000}).then(()=>true,()=>false);
  ok(vista,base+' conferma assente prima di chiudere la scheda');
  await clic(p,'#scheda [data-chiudi]');
  await p.waitForFunction(()=>!document.querySelector('#scheda').open,null,{timeout:5000});
  await p.evaluate(id=>{const x=PIANTE.find(q=>q.id!==id);window.apriSchedaPianta(x.kind+':'+x.id)},idS);
  ok(await p.evaluate(()=>document.querySelector('#scheda').open&&!document.querySelector('#pf-ok-s').textContent.trim()),base+' la conferma della scheda chiusa ricompare in un\'altra pianta');
  ok(p.errs.length===0,base+' errori '+p.errs.slice(0,2));
  await ctx.close();
}
await T.fine();
