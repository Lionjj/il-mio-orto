// Due schede aperte sullo stesso salvataggio, spunta "Pianta: ..." e contatori dei gruppi (T1-T21 + vicini/decimali).
// "on": gli eventi storage arrivano; "off": bloccati, come se il browser non li consegnasse (la sicurezza dei dati non deve dipenderne).
import {avvia,url} from './comune.mjs';
const T=await avvia('prova-schede');const {ok}=T;
const BLOCCA=()=>{const a=EventTarget.prototype.addEventListener;EventTarget.prototype.addEventListener=function(t,...r){if(t==='storage'||t==='visibilitychange')return;return a.call(this,t,...r)}};
const leggi=p=>p.evaluate(()=>JSON.parse(localStorage.getItem('orto50.v2')));
const fatti=async p=>((await leggi(p))||{}).fatti||{};
const att=p=>p.waitForTimeout(150);
const vai=(p,sc)=>p.evaluate(([a,m])=>{S.anno=a;S.mese=m;vai('dafare',false)},[sc.a,sc.m]);
// spunta un lavoro; se la riga non c'è (la scheda mostra un altro stato) lo segna come farebbe il clic
const spunta=(p,k)=>p.evaluate(k=>{const c=document.querySelector('#dafare input[data-key="'+k+'"]');if(c){c.click();return true}S.fatti[k]=dataSegno();scrivi();return false},k);
const pianta=(p,id)=>p.evaluate(id=>{document.querySelector('#dafare input[data-pt="'+id+'"]').click();document.querySelector('#dafare form.pf').requestSubmit()},id);
const togli=(p,id)=>p.evaluate(id=>pfTogli({dataset:{pfId:id,dove:'imp'}}),id);
const conta=p=>p.evaluate(()=>{const m=/(\d+) di (\d+)/.exec(document.querySelector('#n-conta').textContent);return {f:+m[1],t:+m[2]}});
// primo mese (centro/nord...) con almeno minImp lavori "Pianta" e tre lavori normali visibili
const TROVA=([reg,minImp])=>{for(let a=1;a<=4;a++)for(let m=1;m<=12;m++){
  const g=Object.entries(ORTO.daFare(anniCal(a),m,reg,{}).gruppi).filter(([k])=>k!=='ritardo'&&k!=='fatte').flatMap(([,l])=>l);
  const imp=g.filter(t=>t.origine==='impianto'),nor=g.filter(t=>t.origine!=='impianto'&&t.priorita!==2);
  if(imp.length>=minImp&&nor.length>=3)return {a,m,reg,imp:imp.map(t=>({id:t.id,p:t.pianta})),nor:nor.map(t=>t.id)}}return null};
async function pagina(ctx,tag){
  const p=await ctx.newPage();
  p.on('console',m=>{if(m.type()==='error'||m.type()==='warning')T.errs.push(tag+m.text())});
  p.on('pageerror',e=>T.errs.push(tag+'PE '+e.message));
  await p.goto(url);return p;
}
// una o due schede nello stesso contesto (stesso localStorage), sullo stesso stato; seme(sc,data) -> stato salvato prima dell'apertura
async function coppia(mode,reg,seme,minImp=2,due=true){
  const {ctx,p:A}=await T.nuova({init:mode==='off'?BLOCCA:undefined,etichetta:mode+' A '});
  const sc=await A.evaluate(TROVA,[reg,minImp]);
  ok(!!sc,'nessun mese adatto in '+reg+' con '+minImp+' lavori Pianta');
  const d=await A.evaluate(([a,m])=>anniCal(a)+'-'+pad2(m)+'-01',[sc.a,sc.m]);
  const stato=Object.assign({regione:reg},seme?seme(sc,d):{});
  await A.evaluate(s=>{localStorage.setItem('orto50.v2',JSON.stringify(s))},stato);
  await A.reload();await vai(A,sc);
  let B=null;if(due){B=await pagina(ctx,mode+' B ');await vai(B,sc)}
  return {ctx,A,B,sc,d};
}

for(const mode of ['on','off']){
  const E=m=>`${m} (${mode})`;
  { // T1: A pianta, B spunta -> restano entrambe
    const {ctx,A,B,sc}=await coppia(mode,'centro');
    await pianta(A,sc.imp[0].p);await att(B);await spunta(B,sc.nor[0]);
    const s=await leggi(A);
    ok(s.piantate&&s.piantate[sc.imp[0].p],E('T1 impianto perso'));ok(s.fatti&&s.fatti[sc.nor[0]],E('T1 spunta persa'));
    await ctx.close();
  }
  { // T2: ordine inverso
    const {ctx,A,B,sc}=await coppia(mode,'centro');
    await spunta(B,sc.nor[0]);await att(A);await pianta(A,sc.imp[0].p);
    const s=await leggi(A);
    ok(s.piantate&&s.piantate[sc.imp[0].p],E('T2 impianto perso'));ok(s.fatti&&s.fatti[sc.nor[0]],E('T2 spunta persa'));
    await ctx.close();
  }
  { // T3: A toglie una spunta, B ne mette un'altra -> la spunta tolta non torna
    const {ctx,A,B,sc}=await coppia(mode,'centro',(sc,d)=>({fatti:{[sc.nor[0]]:d}}));
    ok(!!(await fatti(A))[sc.nor[0]],E('T3 partenza senza spunta'));
    await spunta(A,sc.nor[0]);await att(B);await spunta(B,sc.nor[1]);
    const f=await fatti(A);
    ok(!f[sc.nor[0]],E('T3 la spunta tolta e tornata'));ok(!!f[sc.nor[1]],E('T3 manca la nuova spunta'));
    await ctx.close();
  }
  { // T4: A pianta e annulla, B spunta -> resta non piantata
    const {ctx,A,B,sc}=await coppia(mode,'centro');
    await pianta(A,sc.imp[0].p);await togli(A,sc.imp[0].p);await att(B);await spunta(B,sc.nor[0]);
    const s=await leggi(A);
    ok(!(s.piantate&&s.piantate[sc.imp[0].p]),E('T4 pianta tornata'));ok(s.fatti&&s.fatti[sc.nor[0]],E('T4 spunta persa'));
    await ctx.close();
  }
  { // T5: B ha spunte e impianti, A azzera, B spunta -> solo la nuova, nessun impianto, regione di partenza
    const {ctx,A,B,sc}=await coppia(mode,'nord',(sc,d)=>({fatti:{[sc.nor[0]]:d,[sc.nor[1]]:d},piantate:{[sc.imp[0].p]:{anno:2027,q:3}}}));
    await A.evaluate(()=>{const b=document.querySelector('#b-azzera');b.click();b.click()});
    const ra=(await leggi(A)).regione;await att(B);await spunta(B,sc.nor[2]);
    const s=await leggi(B);
    ok(Object.keys(s.fatti).join()===sc.nor[2],E('T5 spunte: '+Object.keys(s.fatti)));
    ok(Object.keys(s.piantate).length===0,E('T5 impianti tornati'));
    ok(s.regione===ra&&ra!=='nord',E('T5 regione '+s.regione+' / '+ra));
    await ctx.close();
  }
  { // T6: A sceglie Nord, B spunta -> Nord resta e B lo mostra dopo il suo salvataggio
    const {ctx,A,B,sc}=await coppia(mode,'centro');
    await A.evaluate(()=>document.querySelector('#seg-reg input[value=nord]').click());await att(B);
    await spunta(B,sc.nor[0]);
    const s=await leggi(A);
    ok(s.regione==='nord'&&s.fatti[sc.nor[0]],E('T6 regione/spunta '+s.regione));
    ok(await B.evaluate(()=>S.regione)==='nord',E('T6 B non mostra Nord'));
    await ctx.close();
  }
}

{ // T7: A spunta, B la mostra senza ricaricare; B tiene mese, vista, tema, scorrimento e fuoco
  const {ctx,A,B,sc}=await coppia('on','centro');
  const f=await B.evaluate(k0=>{const c=[...document.querySelectorAll('#dafare input[data-key]')].find(i=>i.offsetParent&&i.dataset.key!==k0&&!i.dataset.pt);
    if(!c)return null;c.focus();scrollTo(0,60);return {k:c.dataset.key,y:scrollY,m:S.mese,a:S.anno,v:S.vista,t:document.documentElement.dataset.tema}},sc.nor[0]);
  ok(!!f,'T7 nessuna riga visibile in B');
  await A.evaluate(()=>document.querySelector('#b-tema').click());
  await spunta(A,sc.nor[0]);
  await B.waitForFunction(k=>!!S.fatti[k],sc.nor[0],{timeout:3000}).catch(()=>{});
  await att(B);
  const r=await B.evaluate(([k,k0])=>{const c=document.querySelector('#dafare input[data-key="'+k0+'"]');return {chk:!!c&&c.checked,fatto:!!S.fatti[k0],m:S.mese,a:S.anno,v:S.vista,t:document.documentElement.dataset.tema,y:scrollY,fuoco:document.activeElement&&document.activeElement.dataset.key}},[f&&f.k,sc.nor[0]]);
  ok(r.fatto&&r.chk,'T7 B non mostra la spunta di A '+JSON.stringify(r));
  ok(f&&r.m===f.m&&r.a===f.a&&r.v===f.v&&r.t===f.t,'T7 B ha cambiato mese, vista o tema '+JSON.stringify([f,r]));
  ok(f&&Math.abs(r.y-f.y)<=2,'T7 scorrimento di B cambiato '+(f&&f.y)+' -> '+r.y);
  ok(f&&r.fuoco===f.k,'T7 fuoco di B perso: '+r.fuoco);
  await ctx.close();
}
{ // T8: A cambia solo mese -> B non ridisegna
  const {ctx,A,B,sc}=await coppia('on','centro');
  await B.evaluate(()=>{document.querySelector('#dafare').firstElementChild.__segno=1});
  await A.evaluate(()=>document.querySelector('#d-next').click());await att(B);await att(B);
  const r=await B.evaluate(()=>({s:!!document.querySelector('#dafare').firstElementChild.__segno,m:S.mese}));
  ok(r.s&&r.m===sc.m,'T8 B ha ridisegnato o cambiato mese '+JSON.stringify(r));
  await ctx.close();
}
{ // T9: scheda aperta in B mentre A pianta; poi modulo in B mentre A azzera
  const {ctx,A,B,sc}=await coppia('on','centro');
  await B.evaluate(()=>apriScheda(TUTTE[0]));
  const h0=await B.evaluate(()=>document.querySelector('#sh').innerHTML.length);
  await pianta(A,sc.imp[0].p);await att(B);
  const r=await B.evaluate(p=>({aperta:document.querySelector('#scheda').open,h:document.querySelector('#sh').innerHTML.length,mem:!!M.impostazioni().piantate[p],riga:!!document.querySelector('#dafare input[data-pt="'+p+'"]')}),sc.imp[0].p);
  ok(r.aperta&&r.h===h0&&r.mem&&r.riga,'T9 scheda: stato di B '+JSON.stringify(r)+' '+h0);
  await B.evaluate(()=>document.querySelector('#scheda').close());await att(B);
  ok(!(await B.evaluate(p=>!!document.querySelector('#dafare input[data-pt="'+p+'"]'),sc.imp[0].p)),'T9 B non mostra l\'impianto dopo la chiusura');
  await ctx.close();
}
{
  const {ctx,A,B,sc}=await coppia('on','centro',(sc,d)=>({piantate:{[sc.imp[0].p]:{anno:2027,q:3}}}));
  const id=sc.imp[1].p;
  await B.evaluate(id=>{document.querySelector('#dafare input[data-pt="'+id+'"]').click();const f=document.querySelector('#dafare form.pf');
    f.m.value='3';const o=[...f.a.options].find(x=>x.value==='2028');f.a.value=o?'2028':f.a.options[f.a.options.length-1].value},id);
  const v0=await B.evaluate(()=>{const f=document.querySelector('#dafare form.pf');return f.m.value+'/'+f.a.value});
  await A.evaluate(()=>{const b=document.querySelector('#b-azzera');b.click();b.click()});await att(B);
  const r=await B.evaluate(()=>{const f=document.querySelector('#dafare form.pf');return {aperto:!!f,v:f&&f.m.value+'/'+f.a.value,mem:Object.keys(M.impostazioni().piantate).length}});
  ok(r.aperto&&r.v===v0&&r.mem===0,'T9 modulo: valori o stato '+JSON.stringify(r)+' '+v0);
  await B.evaluate(()=>document.querySelector('#dafare [data-pf-annulla]').click());
  ok(!(await B.evaluate(()=>!!document.querySelector('#dafare form.pf'))),'T9 modulo non chiuso da Annulla');
  await ctx.close();
}

{ // T10: salvataggio rovinato mentre la pagina e' aperta -> si riscrive lo stato in memoria, la copia resta
  const {ctx,A,sc}=await coppia('on','centro',(sc,d)=>({fatti:{[sc.nor[1]]:d}}),2,false);
  await A.evaluate(()=>localStorage.setItem('orto50.v2','{bad'));
  await spunta(A,sc.nor[0]);
  const f=await fatti(A),c=await A.evaluate(()=>localStorage.getItem('orto50.v2.corrotto'));
  ok(f[sc.nor[0]]&&f[sc.nor[1]],'T10 stato non riscritto per intero '+JSON.stringify(f));ok(c==='{bad','T10 copia '+c);
  await ctx.close();
}
{ // T11: setItem fallisce, poi funziona -> avviso e poi riprova; localStorage bloccato -> nessun errore
  const {ctx,A,sc}=await coppia('on','centro',null,2,false);
  await A.evaluate(()=>{window.__rotto=true;const o=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(window.__rotto)throw new DOMException('piena','QuotaExceededError');return o.call(this,k,v)}});
  await spunta(A,sc.nor[0]);
  ok(/non è disponibile/.test(await A.evaluate(()=>document.querySelector('#salva-stato').textContent)),'T11 avviso assente');
  ok(!(await fatti(A))[sc.nor[0]],'T11 salvato nonostante l\'errore');
  await A.evaluate(()=>{window.__rotto=false});await spunta(A,sc.nor[1]);
  ok(/restano salvate/.test(await A.evaluate(()=>document.querySelector('#salva-stato').textContent)),'T11 avviso non tolto');
  const f=await fatti(A);ok(f[sc.nor[0]]&&f[sc.nor[1]],'T11 spunte dopo il ripristino '+JSON.stringify(f));
  await ctx.close();
  const b=await T.nuova({init:()=>{Object.defineProperty(window,'localStorage',{get(){throw new Error('blocked')}})}});
  await b.p.evaluate(()=>{S.mese=5;S.anno=1;S.vista='dafare';render()});
  ok(await b.p.evaluate(()=>{const c=document.querySelector('#dafare input:not([data-pt])');c.click();return c.checked}),'T11 con storage bloccato la spunta non regge');
  await b.ctx.close();
}
{ // T12: campi sconosciuti e vecchie spunte restano dopo i salvataggi di due schede; v1 migrata al primo salvataggio
  const {ctx,A,B,sc,d}=await coppia('off','centro',(sc,d)=>({foo:{a:1},ui:{zz:5},piante:{ignoto:true},piantate:{ignoto2:{anno:2027,q:3}},fatti:{[sc.imp[0].id]:d,'xx:sconosciuto':d}}));
  await spunta(A,sc.nor[0]);await spunta(B,sc.nor[1]);
  const s=await leggi(A);
  ok(s.foo&&s.foo.a===1&&s.ui.zz===5&&s.piante.ignoto===true&&s.piantate.ignoto2&&s.piantate.ignoto2.q===3,'T12 campi sconosciuti '+JSON.stringify(s).slice(0,300));
  ok(s.fatti[sc.imp[0].id]===d&&s.fatti['xx:sconosciuto']===d&&s.fatti[sc.nor[0]]&&s.fatti[sc.nor[1]],'T12 spunte '+JSON.stringify(s.fatti));
  await ctx.close();
  const {ctx:c2,p}=await T.nuova();
  await p.evaluate(()=>{localStorage.removeItem('orto50.v2');localStorage.setItem('orto50:v1',JSON.stringify({anno:2,regione:'sud',vista:'calendario',mese:4,tutto:false,cal:'anno',tema:'scuro',fatto:{'2027:L2-lenticchie:semina':1}}))});
  await p.reload();
  const n0=await p.evaluate(()=>Object.keys(S.fatti).length);
  await p.evaluate(()=>{S.fatti['2027:prova:x']='2027-01-02';scrivi()});
  const n1=Object.keys(await fatti(p)).length;
  ok(n0>0&&n1===n0+1,'T12 v1: '+n0+' migrate, '+n1+' salvate');
  await c2.close();
}
{ // T13: una scheda con la pagina pubblicata salva senza "piantate": la scheda nuova li rimette al salvataggio successivo
  const {ctx,A,sc,d}=await coppia('on','centro',(sc,d)=>({piantate:{[sc.imp[0].p]:{anno:2027,q:3}},fatti:{[sc.nor[1]]:d}}),2,false);
  await A.evaluate(()=>{const o=JSON.parse(localStorage.getItem('orto50.v2'));delete o.piantate;localStorage.setItem('orto50.v2',JSON.stringify(o))});
  await spunta(A,sc.nor[0]);
  const s=await leggi(A);
  ok(s.piantate&&s.piantate[sc.imp[0].p]&&s.fatti[sc.nor[0]]&&s.fatti[sc.nor[1]],'T13 impianti non ripristinati '+JSON.stringify(s).slice(0,200));
  await ctx.close();
}

// T14-T21: lavoro "Pianta: ..." dentro la riga "Pianta: N" (almeno tre) e contatori dei gruppi
const apri=(p,id)=>p.evaluate(id=>{const c=document.querySelector('#dafare input[data-pt="'+id+'"]');
  for(const sel of ['details.dg','details.pg']){const d=c.closest(sel);if(d&&!d.open)d.querySelector('summary').click()}
  return {vis:!!c.offsetParent,riga:!!c.closest('details.pg')}},id);
{
  const {ctx,A,sc}=await coppia('on','centro',null,3,false);
  const id=sc.imp[0].p,tid=sc.imp[0].id;
  const av=await apri(A,id);ok(av.vis&&av.riga,'T14 il lavoro non e\' dentro la riga Pianta '+JSON.stringify(av));
  { // (b) stato aperto per gruppo
    const r=await A.evaluate(()=>{render();return {k:Object.keys(S.aperti).filter(k=>k.startsWith('piantagr')),aperta:!!document.querySelector('#dafare details.pg[open]')}});
    ok(r.k.join()==='piantagr:alberi'&&r.aperta,'(b) stato per gruppo '+JSON.stringify(r));
  }
  const c0=await conta(A);
  await A.evaluate(id=>document.querySelector('#dafare input[data-pt="'+id+'"]').click(),id); // T14
  const r14=await A.evaluate(id=>{const c=document.querySelector('#dafare input[data-pt="'+id+'"]'),f=c.closest('li').querySelector('form.pf');return {chk:c.checked,form:!!f,fuoco:!!(f&&document.activeElement&&f.contains(document.activeElement))}},id);
  ok(!r14.chk&&r14.form&&r14.fuoco,'T14 '+JSON.stringify(r14));
  ok(!(await fatti(A))[tid],'T14 spunta salvata');
  await A.evaluate(()=>document.querySelector('#dafare [data-pf-annulla]').click()); // T15
  const r15=await A.evaluate(id=>{const c=document.querySelector('#dafare input[data-pt="'+id+'"]');return {chk:c.checked,form:!!document.querySelector('#dafare form.pf'),fuoco:document.activeElement===c}},id);
  const c1=await conta(A);
  ok(!r15.chk&&!r15.form&&r15.fuoco&&c1.f===c0.f&&c1.t===c0.t,'T15 '+JSON.stringify([r15,c0,c1]));
  ok(!(await fatti(A))[tid],'T15 spunta salvata');
  { // T16: modulo nella scheda della pianta, scheda chiusa e riaperta -> senza modulo
    const key=await A.evaluate(id=>{const p=PIANTE.find(q=>q.id===id);return p.kind+':'+id},id);
    const m=await A.evaluate(k=>{apriSchedaPianta(k);document.querySelector('#sh [data-pf-apri]').click();const a=!!document.querySelector('#sh form.pf');document.querySelector('#scheda').close();apriSchedaPianta(k);return {a,b:!!document.querySelector('#sh form.pf')}},key);
    ok(m.a&&!m.b,'T16 '+JSON.stringify(m));
    await A.evaluate(()=>document.querySelector('#scheda').close());
  }
  { // T17: modulo del lavoro aperto, cambio mese e ritorno -> chiuso e non spuntato
    await apri(A,id);
    await A.evaluate(id=>document.querySelector('#dafare input[data-pt="'+id+'"]').click(),id);
    const aperto=await A.evaluate(()=>!!document.querySelector('#dafare form.pf'));
    await A.evaluate(()=>{document.querySelector('#d-next').click();document.querySelector('#d-prev').click()});
    const r=await A.evaluate(id=>{const c=document.querySelector('#dafare input[data-pt="'+id+'"]');return {form:!!document.querySelector('#dafare form.pf'),chk:!!c&&c.checked,pf:S.pf}},id);
    ok(aperto&&!r.form&&!r.chk&&r.pf===null,'T17 '+JSON.stringify(r));
  }
  { // T18: Salva -> piantata, lavoro sparito, totale -1, "fatte" invariato, nessuna spunta salvata
    await apri(A,id);const prima=await conta(A);
    await pianta(A,id);
    const dopo=await conta(A),s=await leggi(A);
    ok(s.piantate&&s.piantate[id],'T18 impianto non salvato');
    ok(!(await A.evaluate(id=>!!document.querySelector('#dafare input[data-pt="'+id+'"]'),id)),'T18 il lavoro e\' ancora li');
    ok(dopo.t===prima.t-1&&dopo.f===prima.f,'T18 conteggio '+JSON.stringify([prima,dopo]));
    ok(!s.fatti||!Object.keys(s.fatti).some(k=>/pianta-/.test(k)),'T18 spunta salvata');
    // T20: annullo l'impianto -> il lavoro torna, non spuntato
    await togli(A,id);
    const r=await A.evaluate(id=>{const c=document.querySelector('#dafare input[data-pt="'+id+'"]');return !!c&&!c.checked&&!c.closest('[data-g=fatte]')},id);
    ok(r,'T20 lavoro non tornato da fare');
  }
  { // (c) virgola decimale nel testo "Terreno e arricchimento" dei vegetali, senza toccare il dato
    const r=await A.evaluate(()=>{if(typeof terrenoOrtaggio!=='function')return null;for(const i of TUTTE){const c=M.dati.crops[DID(i)]||(M.dati.extras||{})[DID(i)]||{},t=c.arricchimento&&c.arricchimento.testo;
      if(t&&/\d\.\d/.test(t)){const h=terrenoOrtaggio(i);return {html:!/\d\.\d/.test(h)&&/\d,\d/.test(h),dato:/\d\.\d/.test(M.dati.crops[DID(i)]?M.dati.crops[DID(i)].arricchimento.testo:t)}}}return null});
    ok(r&&r.html&&r.dato,'(c) virgola decimale '+JSON.stringify(r));
  }
  await ctx.close();
}
{ // T19: spunta "Pianta" vecchia con pianta non piantata -> da fare, non fra le fatte, e la chiave resta salvata
  const {ctx,A,sc,d}=await coppia('on','centro',(sc,d)=>({fatti:{[sc.imp[0].id]:d}}),2,false);
  const r=await A.evaluate(id=>{const c=document.querySelector('#dafare input[data-pt="'+id+'"]');return !!c&&!c.checked&&!c.closest('[data-g=fatte]')},sc.imp[0].p);
  ok(r,'T19 la spunta vecchia conta ancora');
  await spunta(A,sc.nor[0]);
  ok((await fatti(A))[sc.imp[0].id]===d,'T19 la chiave vecchia non e\' piu\' salvata');
  await ctx.close();
}
{ // T21: spunta e toglie un lavoro normale -> intestazione del gruppo 1/n e 0/n, stesso elemento col fuoco, stesso scorrimento
  const {ctx,A,sc}=await coppia('on','centro',null,2,false);
  const r=await A.evaluate(()=>{const c=[...document.querySelectorAll('#dafare details.dg:not([data-g=ritardo]):not([data-g=fatte]) input[data-key]:not([data-pt])')][0];
    const d=c.closest('details.dg');d.open=true;c.__segno=1;c.focus();scrollTo(0,40);const y=scrollY,n=()=>d.querySelector(':scope>summary .n').textContent.replace(/\s+/g,' ');
    const h0=n();c.click();const h1=n(),f1=document.activeElement===c&&c.__segno===1,y1=scrollY;c.click();return {h0,h1,h2:n(),f1,f2:document.activeElement===c,y,y1,y2:scrollY}});
  const m=/^(\d+)\/(\d+)/.exec(r.h0);
  ok(m&&+m[1]===0&&r.h1.startsWith('1/'+m[2])&&r.h2.startsWith('0/'+m[2]),'T21 intestazione '+JSON.stringify(r));
  ok(r.f1&&r.f2&&r.y===r.y1&&r.y===r.y2,'T21 fuoco o scorrimento '+JSON.stringify(r));
  await ctx.close();
}
{ // T22: modulo lasciato in Da fare, poi si cambia vista: un'altra scheda cambia regione -> la vista nuova si ridisegna
  const {ctx,A,B,sc}=await coppia('on','centro',null,2);
  await A.evaluate(id=>{document.querySelector('#dafare input[data-pt="'+id+'"]').click()},sc.imp[0].p);
  await A.evaluate(()=>vai('calendario',false));
  await B.evaluate(()=>document.querySelector('#seg-reg input[value=nord]').click());
  await A.waitForFunction(()=>S.regione==='nord',null,{timeout:3000}).catch(()=>{});await att(A);
  const r=await A.evaluate(()=>({reg:S.regione,rifare:RIFARE,radio:document.querySelector('#seg-reg input[value=nord]').checked}));
  ok(r.reg==='nord'&&r.radio&&!r.rifare,'T22 modulo nascosto blocca il ridisegno '+JSON.stringify(r));
  await ctx.close();
}
{ // T22b: modulo visibile: blocca il ridisegno e i valori scritti restano
  const {ctx,A,B,sc}=await coppia('on','centro',null,2);
  await A.evaluate(id=>{document.querySelector('#dafare input[data-pt="'+id+'"]').click();document.querySelector('#dafare form.pf').m.value='3'},sc.imp[0].p);
  await B.evaluate(()=>document.querySelector('#seg-reg input[value=nord]').click());
  await A.waitForFunction(()=>S.regione==='nord',null,{timeout:3000}).catch(()=>{});await att(A);
  const r=await A.evaluate(()=>{const f=document.querySelector('#dafare form.pf');return {reg:S.regione,rifare:RIFARE,form:!!f,m:f&&f.m.value}});
  ok(r.reg==='nord'&&r.rifare&&r.form&&r.m==='3','T22b modulo visibile '+JSON.stringify(r));
  await ctx.close();
}
{ // T23: fuoco di B su una riga in un altro gruppo (non il primo): la spunta di A ridisegna e il fuoco resta sulla riga, o sul titolo del suo gruppo
  const {ctx,A,B,sc}=await coppia('on','centro');
  const f=await B.evaluate(k0=>{const gs=[...document.querySelectorAll('#dafare details.dg:not([data-g=fatte])')].filter(d=>d.querySelector('input[data-key]:not([data-pt])'));
    const g=gs[gs.length-1],c=g&&[...g.querySelectorAll('input[data-key]:not([data-pt])')].find(i=>i.dataset.key!==k0);
    if(!c||g===gs[0])return null;g.open=true;c.focus();return {k:c.dataset.key,g:g.dataset.g,ok:document.activeElement===c}},sc.nor[0]);
  ok(f&&f.ok,'T23 nessuna riga in un altro gruppo '+JSON.stringify(f));
  await spunta(A,sc.nor[0]);
  await B.waitForFunction(k=>!!S.fatti[k],sc.nor[0],{timeout:3000}).catch(()=>{});await att(B);
  const r=await B.evaluate(()=>{const a=document.activeElement;return {key:a.dataset.key,sum:a.tagName==='SUMMARY'&&a.parentElement.dataset.g}});
  ok(f&&(r.key===f.k||r.sum===f.g),'T23 fuoco perso '+JSON.stringify([f,r]));
  await ctx.close();
}
{ // T24 (m9): un'altra scheda ha gia' salvato 5000 spunte, A ne aggiunge una -> restano 5000, la nuova c'e', la piu' vecchia no
  const {ctx,A,sc,d}=await coppia('on','centro',null,2,false);
  await A.evaluate(d=>{const o=JSON.parse(localStorage.getItem('orto50.v2'));o.fatti=Object.fromEntries(Array.from({length:5000},(_,i)=>['x:'+i,d]));localStorage.setItem('orto50.v2',JSON.stringify(o))},d);
  await spunta(A,sc.nor[0]);
  const f=await fatti(A);
  ok(Object.keys(f).length===5000&&f[sc.nor[0]]&&!f['x:0'],'T24 limite 5000: '+Object.keys(f).length);
  await ctx.close();
}
{ // T25 (m11): modifica non ancora salvata in A: ricarica() non la dichiara salvata, il prossimo scrivi() la scrive
  const {ctx,A,B,sc}=await coppia('on','centro');
  await A.evaluate(k=>{S.fatti[k]=dataSegno()},sc.nor[0]);
  await spunta(B,sc.nor[1]);
  await A.evaluate(()=>ricarica());
  await spunta(A,sc.nor[2]);
  const s=await fatti(A);
  ok(s[sc.nor[0]]&&s[sc.nor[1]]&&s[sc.nor[2]],'T25 spunta non salvata persa '+JSON.stringify(Object.keys(s)));
  await ctx.close();
}
await T.fine();
