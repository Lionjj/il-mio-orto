// I cinque requisiti guidati come farebbe un utente, piu' il comportamento delle piante nuove. Numeri sempre dal dato.
import {avvia,PRODOTTI} from './comune.mjs';
const T=await avvia('prova-requisiti');const {ok,ko}=T;
const clic=(p,sel)=>p.evaluate(s=>document.querySelector(s).click(),sel);
const vaiMese=(p,anno,mese,reg)=>p.evaluate(([a,m,r])=>{if(r)S.regione=r;S.anno=a;S.mese=m;S.vista='dafare';render()},[anno,mese,reg]);
const compiti=p=>p.evaluate(()=>[...document.querySelectorAll('#dafare li.tk')].map(t=>({k:t.querySelector('input').dataset.key,t:t.innerText.replace(/\s+/g,' '),c:t.querySelector('input').checked,avv:!!t.querySelector('.avv')})));
const apriScheda=(p,sel)=>p.evaluate(s=>{document.querySelector(s).click();return document.querySelector('#scheda').open},sel);
const chiudi=p=>p.evaluate(()=>{const d=document.querySelector('#scheda');if(d.open)d.close()});

for(const tema of ['light','dark']){
  const {ctx,p}=await T.nuova({tema,w:1000,etichetta:tema+' '});
  if(tema==='dark')await p.evaluate(()=>{if(document.documentElement.dataset.tema!=='scuro')document.querySelector('#b-tema').click()});
  if(tema==='dark')ok(await p.evaluate(()=>document.documentElement.dataset.tema)==='scuro',"tema scuro non applicato");

  // R5: elenco mensile spuntabile, conteggio uguale al motore, ogni mese e ogni regione
  for(const reg of ['nord','centro','sud'])for(let m=1;m<=12;m++){
    await vaiMese(p,1,m,reg);
    // "Mostra altre" nasconde i lavori secondari: si aprono tutti; i lavori in ritardo sono un altro elenco
    await p.evaluate(()=>{for(let i=0;i<20;i++){const b=[...document.querySelectorAll('[data-altre]')].find(b=>b.getAttribute('aria-expanded')!=='true');if(!b)break;b.click()}});
    const r=await p.evaluate(()=>{const c=ORTO.daFare(anniCal(S.anno),S.mese,S.regione,S.fatti).conteggio;return {tot:c.totale,box:document.querySelectorAll('#dafare details.dg:not([data-g=ritardo]) input[type=checkbox]').length,conta:document.querySelector('#n-conta').textContent}});
    if(r.tot!==r.box&&tema==='light')ko(`Da fare ${reg}/m${m}: ${r.box} caselle, il motore dice ${r.tot}`);
    if(r.conta!==`0 di ${r.tot} fatte`)ko(`Da fare ${reg}/m${m}: conteggio "${r.conta}" invece di 0 di ${r.tot}`);
    T.controlli++;
  }

  // lavoro del terreno: spuntato, resta dopo il ricarico, il conteggio sale
  {
    await vaiMese(p,1,1,'sud');
    const k=await p.evaluate(()=>{const c=[...document.querySelectorAll('#dafare input')].find(i=>/:te-/.test(i.dataset.key));if(!c)return null;c.click();return c.dataset.key});
    ok(k,tema+' nessun lavoro del terreno a gennaio');
    if(k){
      ok(await p.evaluate(()=>/^1 di \d+ fatte/.test(document.querySelector('#n-conta').textContent)),tema+' conteggio dopo la spunta');
      await p.reload();
      await vaiMese(p,1,1,'sud');
      const r=await p.evaluate(k=>({chk:[...document.querySelectorAll('#dafare input')].some(i=>i.dataset.key===k&&i.checked),salvato:JSON.parse(localStorage.getItem('orto50.v2')).fatti[k]}),k);
      ok(r.chk&&/^\d{4}-\d\d-\d\d$/.test(r.salvato||''),tema+' spunta del terreno persa dopo il ricarico '+JSON.stringify(r));
      await clic(p,'#b-tema');await clic(p,'#b-tema');
    }
  }
  if(tema==='dark'){await ctx.close();continue}

  // R1: piu' raccolti nell'anno, per ogni coltura che nel dato ha il consiglio
  await clic(p,'#t-colture');
  const ids=await p.evaluate(()=>Object.keys(ORTO.dati.crops).filter(k=>ORTO.dati.crops[k].continuita&&ORTO.dati.crops[k].continuita.testo));
  ok(ids.length>0,'nessuna coltura con consigli sui piu raccolti nel dato');
  let senza=[];
  for(const id of ids){
    const t=await p.evaluate(id=>{apriScheda(ID(id));const h=document.querySelector('#sh').innerText;document.querySelector('#scheda').close();return h},id);
    if(!/pi[uù] raccolti/i.test(t))senza.push(id);
  }
  ok(!senza.length,'schede senza il blocco sui piu raccolti: '+senza.slice(0,5));
  T.controlli+=ids.length;

  // R4: giorni alla maturazione sulle carte (uno per coltura con giorni nel dato) e data di semina -> raccolto
  {
    await p.evaluate(()=>document.querySelector('#seg-col input[value=ortaggi]').click());
    // ogni coltura con i giorni nel dato mostra sulla carta una riga di maturazione non vuota
    const senzaGg=await p.evaluate(()=>Object.keys(ORTO.dati.crops).filter(k=>{const g=ORTO.dati.crops[k].giorni;if(!(g&&g.min!=null&&g.max!=null))return false;
      const c=document.querySelector('#lista .card[data-crop="'+k+'"],#lista .card[data-crop="'+k.replace(/-/g,'_')+'"]');const e=c&&c.querySelector('.gg');return !e||!e.textContent.trim()}));
    ok(!senzaGg.length,'carte senza la riga di maturazione: '+senzaGg.slice(0,5));
    ok(await p.evaluate(()=>[...document.querySelectorAll('#lista .card .gg')].filter(e=>/\d+\s*giorni/.test(e.textContent)).length>=20),'poche carte con i giorni alla raccolta');
    const prova=await p.evaluate(()=>{const r=[];for(const id of Object.keys(ORTO.dati.crops)){const x=ORTO.dataRaccolto(id,'2027-05-10','sud');if(x&&x.etichetta)r.push([id,!!x.senzaConteggio])}return r});
    const con=prova.find(x=>!x[1]),sen=prova.find(x=>x[1]);
    ok(con&&sen,'servono una coltura con conteggio e una senza');
    for(const [id,senza] of [con,sen].filter(Boolean)){
      await p.evaluate(id=>apriScheda(ID(id)),id);
      const r=await p.evaluate(id=>{const i=document.querySelector('#dr-data');if(!i)return null;i.value='2027-05-10';i.dispatchEvent(new Event('input',{bubbles:true}));i.dispatchEvent(new Event('change',{bubbles:true}));
        return {out:document.querySelector('#dr-out').innerText,att:ORTO.dataRaccolto(id,'2027-05-10',S.regione).etichetta}},id);
      ok(r&&r.out.includes(r.att),`data di raccolta ${id}: pagina "${r&&r.out}" motore "${r&&r.att}"`);
      if(!senza&&r)ok(/\d/.test(r.out),'data di raccolta senza numeri '+id);
      await chiudi(p);
    }
  }

  // R2 + R3: malattie e prevenzione per calendario, contro il dato
  await clic(p,'#t-difesa');
  {
    const r=await p.evaluate(()=>{const tot=ORTO.dati.malattie.length;const vis=document.querySelectorAll('#difesa details.mal').length;
      const m=document.querySelector('#difesa').innerText.match(/(\d+)\s+malatti[ae]\s+nascost/);return {tot,vis,nasc:m?+m[1]:0}});
    ok(r.vis>0&&r.vis+r.nasc===r.tot,`malattie: ${r.vis} visibili + ${r.nasc} nascoste, nel dato ${r.tot}`);
    const sc=await p.evaluate(()=>[...document.querySelectorAll('#difesa details.mal')].map(d=>{d.open=true;const t=d.innerText;return {id:d.dataset.id,sporco:/undefined|NaN|\[object|\bnull\b/.test(t),lung:t.length}}).filter(x=>x.sporco||x.lung<80));
    ok(!sc.length,'schede di malattia incomplete '+JSON.stringify(sc.slice(0,3)));
    await clic(p,'#seg-difesa input[value=quando]');
    const q=await p.evaluate(()=>({righe:document.querySelectorAll('#difesa .tl-r:not(.tl-h)').length,vis:ORTO.dati.malattie.length,aria:document.querySelectorAll('#difesa .tl-r [aria-label]').length,mesi:document.querySelectorAll('#difesa .tl-h .tl-t span').length}));
    ok(q.righe===r.vis,`Quando prevenire: ${q.righe} righe, ${r.vis} malattie visibili`);
    ok(q.mesi===12&&q.aria>=q.righe,'Quando prevenire: mesi/barre '+JSON.stringify(q));
    // il collegamento dal lavoro del mese apre la scheda della malattia
    await clic(p,'#seg-difesa input[value=malattie]');
    let aperto=false;
    outer:for(const reg of ['sud','centro','nord'])for(let m=1;m<=12;m++){
      await vaiMese(p,1,m,reg);await clic(p,'#t-dafare');
      const id=await p.evaluate(()=>{const b=document.querySelector('#dafare [data-mal]');return b?b.dataset.mal:null});
      if(id){await p.evaluate(()=>document.querySelector('#dafare [data-mal]').click());
        aperto=await p.evaluate(id=>document.querySelector('#t-difesa').getAttribute('aria-selected')==='true'&&!!document.querySelector('#mal-'+id+'[open]'),id);break outer}
    }
    ok(aperto,'il collegamento "Previene" non apre la malattia in Difesa');
  }
  await ctx.close();
}

// avvisi sul prodotto: ogni testo che nomina un prodotto porta l'avviso, e il controllo sa fallire
{
  const {ctx,p}=await T.nuova({w:1000});
  const RX=PRODOTTI.source;
  const chk=()=>p.evaluate(rx=>{const RX=new RegExp(rx,'i');const bad=[];let n=0,con=0;
    for(const c of document.querySelectorAll('li.tk,#sh,details.mal')){
      const cl=c.cloneNode(true);cl.querySelectorAll('.avv').forEach(e=>e.remove());
      const m=cl.textContent.match(RX);if(!m)continue;con++;n++;
      if(!c.querySelector('.avv'))bad.push((c.dataset&&c.dataset.id||c.className||c.id)+': '+m[0]);
    }return {bad,con}},RX);
  let nomina=0;
  for(const reg of ['nord','centro','sud'])for(let m=1;m<=12;m++){
    await vaiMese(p,1,m,reg);await p.evaluate(()=>{for(let i=0;i<20;i++){const b=[...document.querySelectorAll('[data-altre]')].find(b=>b.getAttribute('aria-expanded')!=='true');if(!b)break;b.click()}document.querySelectorAll('#dafare details').forEach(d=>d.open=true)});
    const r=await chk();nomina+=r.con;if(r.bad.length)ko(`avviso mancante in Da fare ${reg}/m${m}: ${r.bad.slice(0,3)}`);T.controlli++;
  }
  await clic(p,'#t-difesa');
  let r=await chk();ok(r.con>0,'Difesa non nomina nessun prodotto: il controllo non prova nulla');ok(!r.bad.length,'avviso mancante in Difesa '+r.bad.slice(0,3));
  const ids=await p.evaluate(()=>Object.keys(ORTO.dati.crops).map(c=>'c:'+c).concat(PIANTE.map(x=>'p:'+x.kind+':'+x.id)));
  let schedeConProdotto=0;
  for(const id of ids){
    await p.evaluate(id=>{if(id[0]==='c')apriScheda(ID(id.slice(2)));else window.apriSchedaPianta(id.slice(2))},id);
    const x=await chk();schedeConProdotto+=x.con;if(x.bad.length)ko(`avviso mancante nella scheda ${id}: ${x.bad.slice(0,2)}`);
    await chiudi(p);T.controlli++;
  }
  ok(schedeConProdotto>0,'nessuna scheda nomina un prodotto: controllo vuoto');
  // prova negativa: tolgo gli avvisi dalla Difesa e il controllo deve accorgersene
  await clic(p,'#t-difesa');
  await p.evaluate(()=>document.querySelectorAll('#difesa .avv').forEach(e=>e.remove()));
  r=await chk();ok(r.bad.length>0,'il controllo non si accorge degli avvisi tolti');
  await ctx.close();
}

// lavanda: scheda con l'avviso Xylella, nessun comando per piantarla, nessun lavoro in nessun mese
{
  const {ctx,p}=await T.nuova({w:1000});
  const sp=await p.evaluate(()=>PIANTE.filter(x=>!(x.rec.posti||[]).length).map(x=>({key:x.kind+':'+x.id,id:x.id,xy:!!(x.rec.xylella&&x.rec.xylella.testo)})));
  ok(sp.some(x=>x.id==='lavanda'),'la lavanda non e senza posti nel dato');
  for(const s of sp){
    await p.evaluate(k=>window.apriSchedaPianta(k),s.key);
    const r=await p.evaluate(()=>({apri:!!document.querySelector('#sh [data-pf-apri],#sh [data-pf-esiste]'),dt:[...document.querySelectorAll('#sh dt')].map(d=>d.textContent),testo:document.querySelector('#sh').innerText}));
    ok(!r.apri,`${s.id}: la scheda offre di piantarla ma non ha lavori`);
    if(s.xy)ok(r.dt.some(d=>/prima di comprare/i.test(d)),`${s.id}: manca l'avviso prima di comprare`);
    ok(/non ha un posto segnato|non ci sono lavori/i.test(r.testo),`${s.id}: la scheda non dice che non e nel lotto`);
    await chiudi(p);
    const lav=await p.evaluate(id=>{let n=0;for(let y=2027;y<=2030;y++)for(let m=1;m<=12;m++)for(const reg of ['nord','centro','sud']){
      const x=ORTO.daFare(y,m,reg,{piantate:{[id]:{anno:2027,q:1}}});Object.values(x.gruppi).flat().forEach(k=>{if(k.pianta===id)n++})}return n},s.id);
    ok(lav===0,`${s.id}: ${lav} lavori nel motore`);
  }
  // e nella pagina nessun lavoro cita la lavanda, in nessun mese
  let cita=0;
  for(const reg of ['nord','centro','sud'])for(let m=1;m<=12;m++){await vaiMese(p,1,m,reg);cita+=(await compiti(p)).filter(t=>/lavanda/i.test(t.t)).length}
  ok(cita===0,'lavori che citano la lavanda: '+cita);
  // e non e fra le piante da segnare in Impostazioni
  ok(await p.evaluate(()=>![...document.querySelectorAll('#le-piante-b [data-pf-apri]')].some(b=>b.dataset.pfId==='lavanda')),'lavanda in Impostazioni con il comando "piantato"');
  await ctx.close();
}

// vecchio stato {vite:true,fico:true} con spunte: spunte tenute, la vite non e piantata, il fico resta
{
  const {ctx:c0,p:p0}=await T.nuova({w:1000});
  const tid=await p0.evaluate(()=>{const x=ORTO.daFare(2027,1,'sud',{});return (x.gruppi.terreno[0]||{}).id});
  await c0.close();
  ok(tid,'nessun lavoro del terreno per il vecchio stato');
  const {ctx,p}=await T.nuova({w:1000,arg:tid,init:id=>{if(!localStorage.getItem('orto50.v2')&&!sessionStorage.getItem('s')){sessionStorage.setItem('s','1');localStorage.setItem('orto50.v2',JSON.stringify({annoInizio:2027,regione:'sud',piante:{vite:true,fico:true},fatti:{[id]:'2027-01-05'},sconosciuto:{a:1}}))}}});
  const r=await p.evaluate(()=>({vite:ORTO.attiva('vite'),fico:ORTO.attiva('fico'),pv:ORTO.piante().find(x=>x.id==='vite')}));
  ok(r.vite===false&&r.fico===true,'vecchio stato: vite '+r.vite+' fico '+r.fico);
  // la vite non da lavori finche non e piantata, ma offre "Pianta: ..."
  const lv=await p.evaluate(()=>{let az=0,imp=0;for(let y=2027;y<=2030;y++)for(let m=1;m<=12;m++)for(const reg of ['nord','centro','sud']){
    Object.values(ORTO.daFare(y,m,reg,{}).gruppi).flat().forEach(k=>{if(k.pianta==='vite'){if(k.origine==='impianto')imp++;else az++}})}return {az,imp}});
  ok(lv.az===0,'la vite non piantata da lavori: '+lv.az);ok(lv.imp>0,'la vite non piantata non offre di essere piantata');
  // un'azione dell'utente fa salvare: la spunta vecchia e i campi sconosciuti restano
  await vaiMese(p,1,1,'sud');
  await p.evaluate(()=>{const c=[...document.querySelectorAll('#dafare input')].find(i=>!i.checked&&!i.dataset.pt);c.click()});
  const st=await p.evaluate(()=>JSON.parse(localStorage.getItem('orto50.v2')));
  ok(st.fatti[tid]==='2027-01-05'&&st.sconosciuto&&st.sconosciuto.a===1&&st.piante&&st.piante.vite===true,'vecchio stato perso al salvataggio '+JSON.stringify(st).slice(0,200));
  await p.reload();
  ok(await p.evaluate(()=>ORTO.attiva('vite')===false&&ORTO.attiva('fico')===true),'dopo il ricarico la vite risulta piantata');
  // la scheda della vite dice "Da piantare"
  await p.evaluate(()=>window.apriSchedaPianta(PIANTE.find(x=>x.id==='vite').kind+':vite'));
  ok(/da piantare/i.test(await p.innerText('#sh .pc')),'scheda vite non dice "Da piantare"');
  await ctx.close();
}

// piantare, ricaricare, togliere: una pianta nuova con posti nel lotto, presa dal dato
{
  const {ctx,p}=await T.nuova({w:1000});
  const id=await p.evaluate(()=>{const x=PIANTE.find(p=>p.rec.impianto==='nuovo'&&(p.rec.posti||[]).length&&ORTO.daFare(2027,1,'sud',{}).gruppi);return x.kind+':'+x.id});
  const pid=id.split(':')[1];
  const lavori=()=>p.evaluate(pid=>{let n=0;for(let y=2027;y<=2030;y++)for(let m=1;m<=12;m++)Object.values(ORTO.daFare(y,m,S.regione,S.fatti).gruppi).flat().forEach(k=>{if(k.pianta===pid&&k.origine!=='impianto')n++});return n},pid);
  ok(await lavori()===0,pid+': lavori prima di piantarla');
  await p.evaluate(k=>window.apriSchedaPianta(k),id);
  ok(/da piantare/i.test(await p.innerText('#sh .pc')),pid+' non dice "Da piantare"');
  await p.click('#sh [data-pf-apri]');
  ok(await p.isVisible('#sh form.pf'),'form di impianto non visibile');
  await p.selectOption('#sh form.pf [name=m]','3');await p.selectOption('#sh form.pf [name=h]','2');await p.selectOption('#sh form.pf [name=a]','2027');
  await p.click('#sh form.pf button[type=submit]');
  let st=await p.evaluate(()=>JSON.parse(localStorage.getItem('orto50.v2')));
  ok(st.piantate&&st.piantate[pid]&&st.piantate[pid].anno===2027&&st.piantate[pid].q===6,pid+' non salvata '+JSON.stringify(st.piantate));
  ok(await p.evaluate(pid=>ORTO.attiva(pid),pid),pid+' non attiva dopo averla piantata');
  ok(await lavori()>0,pid+': piantata ma senza lavori');
  await p.reload();
  ok(await p.evaluate(pid=>ORTO.attiva(pid),pid),pid+' persa dopo il ricarico');
  await p.evaluate(k=>window.apriSchedaPianta(k),id);
  ok(/impianto/i.test(await p.innerText('#sh .pc')),'scheda dopo il ricarico non mostra l\'impianto');
  await p.click('#sh [data-pf-togli]');
  ok(!(await p.evaluate(pid=>ORTO.attiva(pid),pid)),pid+' ancora attiva dopo "Non e ancora piantato"');
  st=await p.evaluate(()=>JSON.parse(localStorage.getItem('orto50.v2')));
  ok(!(st.piantate&&st.piantate[pid]),pid+' ancora nel salvataggio');
  ok(await lavori()===0,pid+': lavori rimasti dopo averla tolta');
  await p.reload();
  ok(!(await p.evaluate(pid=>ORTO.attiva(pid),pid)),pid+' torna attiva dopo il ricarico');
  await ctx.close();
}
await T.fine();
