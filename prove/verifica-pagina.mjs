// Pagina contro dati e motore: conteggi dal dato, schede complete, calendario, mappa (posizioni, etichette), salvataggio, rete.
import {avvia,MAPPA,FORZA_SOVRAPPOSIZIONE,SPORCO} from './comune.mjs';
const T=await avvia('verifica-pagina');const {ok,ko}=T;
const clic=(p,sel)=>p.evaluate(s=>document.querySelector(s).click(),sel);

// 1. conteggi dal dato e schede complete (una carta per ogni coltura e per ogni pianta)
{
  const {ctx,p}=await T.nuova();
  const att=await p.evaluate(()=>{const D=ORTO.dati;return {ortaggi:Object.keys(D.crops).length+PIANO.extra.length,piano:PIANO.ordine.length===Object.keys(D.crops).length,alberi:D.alberi.length,fiori:D.aromatiche.length+D.fiori.length}});
  ok(att.piano,'ordine del piano diverso dalle colture del dato');
  ok(att.ortaggi>0&&att.alberi>0&&att.fiori>0,'dati vuoti '+JSON.stringify(att));
  await clic(p,'#t-colture');
  for(const [sub,n] of [['ortaggi',att.ortaggi],['alberi',att.alberi],['fiori',att.fiori]]){
    await p.evaluate(v=>document.querySelector('#seg-col input[value='+v+']').click(),sub);
    const carte=await p.evaluate(()=>[...document.querySelectorAll('#lista .card')].map((c,i)=>{c.dataset.i=i;return i}));
    ok(carte.length===n,`carte ${sub}: ${carte.length}, nel dato ${n}`);
    for(const i of carte){
      // si apre con il clic vero sulla carta
      await p.evaluate(i=>document.querySelector('#lista .card[data-i="'+i+'"]').click(),i);
      const r=await p.evaluate(()=>{const d=document.querySelector('#scheda');const h=document.querySelector('#sh');const t=document.querySelector('#sh-titolo');
        const res={aperta:d.open,titolo:t?t.textContent.trim():'',sporco:(h.innerText.match(/undefined|NaN|\[object|\bnull\b/)||[''])[0],lung:h.innerText.length,chiudi:!!h.querySelector('[data-chiudi]'),sezioni:h.querySelectorAll('dt,h3').length};
        if(d.open)d.close();return res});
      if(!r.aperta||!r.titolo||r.sporco||r.lung<150||!r.chiudi||r.sezioni<3)ko(`scheda ${sub} #${i} incompleta ${JSON.stringify(r)}`);
      T.controlli++;
    }
  }
  // la pagina Colture e la scheda: il numero di schede di pianta = elenco delle piante
  ok(await p.evaluate(()=>PIANTE.length===ORTO.dati.alberi.length+ORTO.dati.aromatiche.length+ORTO.dati.fiori.length),'piante in pagina diverse dal dato');
  await ctx.close();
}
// 2. calendario contro motore: ogni riga ha i suoi mesi, 4 anni x 3 regioni
{
  const {ctx,p}=await T.nuova();
  await clic(p,'#t-calendario');
  let n=0;
  const nAnni=await p.evaluate(()=>document.querySelectorAll('#seg-anno input').length||document.querySelectorAll('#sel-anno option').length);
  ok(nAnni>=3,'anni del piano '+nAnni);
  for(const reg of ['nord','centro','sud'])for(let anno=1;anno<=nAnni;anno++)for(const m of [1,4,7,10]){
    await p.evaluate(([r,a,m])=>{S.regione=r;S.anno=a;S.mese=m;S.cal='mese';render()},[reg,anno,m]);
    const r=await p.evaluate(()=>{
      const M=ORTO,ys=M.impostazioni().annoInizio-1+S.anno,reg=S.regione,perenni=M.perenni(ys,reg),K={semProt:'sp',semCampo:'sc',trapianto:'tr',raccolta:'ra'};
      const bad=[];let righe=0;
      document.querySelectorAll('#calwrap tr[data-crop],#calwrap tr[data-extra]').forEach(tr=>{
        const id=tr.dataset.crop||tr.dataset.extra,d=id.replace(/_/g,'-'),f=M.finestreColtura(d,reg);righe++;
        if(!f){if(id!=='nasturzio')bad.push('senza finestre '+id);return}
        const pe=perenni.find(x=>x.coltura===d),exp={};
        for(const [kind,k] of Object.entries(K)){if(kind==='raccolta'&&pe&&!pe.inProduzione)continue;
          f[kind].forEach(w=>w.mesi.forEach(v=>{const mm=(v-1)%12+1;const e=exp[mm+k];if(e!=='fonte')exp[mm+k]=w.certezza}))}
        const got={};
        tr.querySelectorAll('td').forEach((td,i)=>td.querySelectorAll('svg.mk').forEach(s=>{const k=['sp','sc','tr','ra'].find(c=>s.classList.contains(c));got[(i+1)+k]=s.classList.contains('ind')?'indicativo':'fonte'}));
        const diff=[...Object.keys(exp).filter(x=>exp[x]!==got[x]),...Object.keys(got).filter(x=>!(x in exp))];
        if(diff.length)bad.push(id+':'+diff.slice(0,4).join(','));
      });
      return {bad,righe,attese:Object.keys(ORTO.dati.crops).length+PIANO.extra.length};
    });
    n++;if(r.bad.length||r.righe!==r.attese)ko(`calendario ${reg}/a${anno}/m${m}: righe ${r.righe}/${r.attese} ${JSON.stringify(r.bad.slice(0,3))}`);
  }
  T.controlli+=n;console.log('calendario: confronti',n);
  await ctx.close();
}
// 3. mappa: ogni posto disegnato una volta, conteggio dal dato, etichette senza sovrapposizioni (e il controllo si accorge di una forzata)
{
  const {ctx,p}=await T.nuova();
  await clic(p,'#t-pianta');
  let n=0;
  for(const reg of ['nord','sud'])for(let a=1;a<=4;a++)for(const m of ['1','6','0']){
    await p.evaluate(r=>{S.regione=r},reg);
    await p.evaluate(a=>{document.querySelector('#sel-anno').value=String(a);document.querySelector('#sel-anno').dispatchEvent(new Event('change',{bubbles:true}))},a);
    await p.selectOption('#sel-mese',m);
    const r=await p.evaluate(MAPPA);n++;
    if(r.n!==r.atteso||r.tot!==r.atteso||r.dup.length||r.sovr.length||r.fuori.length||r.etichette<5)ko(`mappa ${reg}/a${a}/m${m}: ${JSON.stringify({...r,sovr:r.sovr.slice(0,3),fuori:r.fuori.slice(0,3)})}`);
  }
  T.controlli+=n;console.log('mappa: viste',n);
  // prova negativa: forzo due etichette una sull'altra, il controllo deve segnalarlo
  const forzata=await p.evaluate(FORZA_SOVRAPPOSIZIONE);
  const dopo=await p.evaluate(MAPPA);
  ok(forzata&&dopo.sovr.length>0,'il controllo non vede una sovrapposizione forzata '+JSON.stringify({forzata,sovr:dopo.sovr}));
  // la vista Rotazione si apre e ha contenuto
  await p.evaluate(()=>document.querySelector('#seg-pianta input[value=rotazione]').click());
  ok(await p.evaluate(()=>!document.querySelector('#sub-rot').hidden&&document.querySelector('#sub-rot').innerText.length>200),'vista Rotazione vuota');
  await ctx.close();
}
// 4. spunte: sopravvivono al ricarico, una sola chiave, niente rete
{
  const {ctx,p}=await T.nuova();
  await p.evaluate(()=>{S.mese=5;S.anno=1;S.vista='dafare';render()});await clic(p,'#t-dafare');
  const k=await p.evaluate(()=>{const c=document.querySelector('.dg:not([data-g=ritardo]) .task input:not([data-pt])');c.click();return c.dataset.key});
  ok(!!k,'nessun lavoro da spuntare a maggio');
  await p.reload();
  await clic(p,'#t-dafare');
  await p.evaluate(()=>{S.mese=5;S.anno=1;render()});
  const r=await p.evaluate((k)=>{const el=[...document.querySelectorAll('.task input')].find(c=>c.dataset.key===k);return {ok:!!el&&el.checked,keys:Object.keys(localStorage),conta:document.querySelector('#n-conta').textContent,fatti:JSON.parse(localStorage.getItem('orto50.v2')).fatti}},k);
  ok(r.ok,'spunta persa dopo ricarico '+k);
  ok(r.keys.join()==='orto50.v2','chiavi: '+r.keys);
  ok(/^\d{4}-\d\d-\d\d$/.test(r.fatti[k]||''),'data della spunta '+JSON.stringify(r.fatti));
  ok(/^1 di \d+ fatte/.test(r.conta),'conteggio '+r.conta);
  await ctx.close();
}
// 5. migrazione v1 -> v2
{
  const {ctx,p}=await T.nuova({init:()=>{if(!localStorage.getItem('orto50.v2')&&!sessionStorage.getItem('seed')){sessionStorage.setItem('seed','1');localStorage.setItem('orto50:v1',JSON.stringify({anno:2,regione:'sud',vista:'calendario',mese:4,tutto:false,cal:'anno',tema:'scuro',fatto:{'2027:L2-lenticchie:semina':1,'2027:XX-niente:semina':1}}))}}});
  const r=await p.evaluate(()=>({anno:S.anno,reg:S.regione,vista:S.vista,tema:document.documentElement.dataset.tema,fatti:Object.keys(S.fatti)}));
  ok(r.anno===2&&r.reg==='sud'&&r.vista==='calendario'&&r.tema==='scuro'&&r.fatti.join()==='2027:L2-lenticchie:semina','migrazione '+JSON.stringify(r));
  await ctx.close();
}
// 6. azzerare riporta alla regione di un nuovo utente
{
  const {ctx,p}=await T.nuova({init:()=>{if(!sessionStorage.getItem('seed')){sessionStorage.setItem('seed','1');localStorage.setItem('orto50.v2',JSON.stringify({regione:'nord',fatti:{}}))}}});
  const prima=await p.evaluate(()=>S.regione);
  await p.evaluate(()=>{const b=document.querySelector('#b-azzera');b.click();b.click()});
  const dopo=await p.evaluate(()=>S.regione);
  await p.evaluate(()=>localStorage.removeItem('orto50.v2'));await p.reload();
  const nuovo=await p.evaluate(()=>S.regione);
  ok(prima==='nord'&&dopo===nuovo&&dopo!=='nord','azzera '+[prima,dopo,nuovo]);
  await ctx.close();
}
// 7. localStorage bloccato: si spunta lo stesso e la pagina lo dice
{
  const {ctx,p}=await T.nuova({init:()=>{Object.defineProperty(window,'localStorage',{get(){throw new Error('blocked')}})}});
  await p.evaluate(()=>{S.mese=5;S.anno=1;S.vista='dafare';render()});await clic(p,'#t-dafare');
  const r=await p.evaluate(()=>{const c=document.querySelector('.task input:not([data-pt])');c.click();return {chk:c.checked,msg:document.querySelector('#salva-stato').textContent}});
  ok(r.chk&&/non è disponibile/.test(r.msg),'storage bloccato '+JSON.stringify(r));
  await ctx.close();
}
await T.fine();
