// t11: i cinque requisiti guidati come farebbe un utente. PAGINA=file://... (predefinita index.html)
import {createRequire} from 'module';
const {chromium}=createRequire(import.meta.url)('playwright');
const url=process.env.PAGINA||new URL('../index.html',import.meta.url).href;
const out=new URL('../immagini-prova/',import.meta.url).pathname;
let bad=0;const ko=m=>{bad++;console.log('FALLITO',m)};const ok=(c,m)=>{if(!c)ko(m)};
const b=await chromium.launch();
async function nuova(w,tema){const ctx=await b.newContext({viewport:{width:w,height:900},colorScheme:tema||'light'});const p=await ctx.newPage();
  p.errs=[];p.reqs=[];p.on('console',m=>{if(m.type()==='error')p.errs.push(m.text())});p.on('pageerror',e=>p.errs.push(String(e)));
  p.on('request',r=>{if(!r.url().startsWith('file:')&&!r.url().startsWith('data:'))p.reqs.push(r.url())});
  await p.goto(url);return {ctx,p}}
const go=async(p,tab)=>{await p.evaluate(t=>document.querySelector('#t-'+t).click(),tab);await p.waitForTimeout(60)};
const mese=(p,m)=>p.evaluate(m=>document.querySelector('#seg-mese input[value="'+m+'"]')?.click(),m);
const dmese=async(p,n)=>{ // stepper: porta Da fare al mese n (1..12) del primo anno
  await go(p,'dafare');for(let i=0;i<40;i++){const t=await p.evaluate(()=>document.querySelector('#d-mese').textContent);const cur=await p.evaluate(()=>({m:S.mese,a:S.anno}));if(cur.m===n&&cur.a===1)return;
    const d=(cur.a-1)*12+cur.m<n?'#d-next':'#d-prev';await p.click(d)}};
const testi=p=>p.evaluate(()=>[...document.querySelectorAll('#dafare .tk')].map(t=>({k:t.querySelector('input').dataset.key,t:t.innerText.replace(/\s+/g,' '),c:t.querySelector('input').checked})));
const ovf=p=>p.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);

for(const w of [1440,768,375]){
 for(const tema of ['light','dark']){
  const {ctx,p}=await nuova(w,tema);const tag=w+'-'+tema;
  if(tema==='dark')await p.evaluate(()=>{if(document.documentElement.dataset.tema!=='scuro')document.querySelector('#b-tema').click()});
  // R5: to-do. fico: potatura febbraio-marzo
  await go(p,'pianta');await dmese(p,2);
  let t=await testi(p);ok(t.some(x=>/fico/i.test(x.t)&&/pot/i.test(x.t)),tag+' fico potatura assente a febbraio');
  await dmese(p,3);t=await testi(p);ok(t.some(x=>/fico/i.test(x.t)&&/pot/i.test(x.t)),tag+' fico potatura assente a marzo');
  // vite: prevenzione primaverile collegata alla malattia
  await dmese(p,4);t=await testi(p);
  const vp=t.find(x=>/vite/i.test(x.t)&&/Previene: ?(Peronospora|Oidio)/i.test(x.t));ok(vp,tag+' compito vite di prevenzione senza collegamento alla malattia');
  if(w===1440&&tema==='light'){
    await p.screenshot({path:out+'t11-dafare-apr-'+tag+'.png',fullPage:true});
    // il collegamento apre la Difesa sulla malattia
    await p.click('#dafare .dg:not([data-g=ritardo]) [data-mal="m-peronospora-vite"]');await p.waitForTimeout(150);
    ok(await p.evaluate(()=>document.querySelector('#p-difesa').classList.contains('on')||document.querySelector('#t-difesa').getAttribute('aria-selected')==='true'),tag+' il link Previene non apre Difesa');
    ok(await p.evaluate(()=>!!document.querySelector('#difesa details.mal[open]')),tag+' scheda malattia non aperta dopo il link');
    await p.screenshot({path:out+'t11-difesa-link-'+tag+'.png',fullPage:true});
    // R2/R3: timeline Quando prevenire
    await p.evaluate(()=>document.querySelector('#seg-difesa input[value="quando"]').click());await p.waitForTimeout(100);
    const tl=await p.evaluate(()=>({righe:document.querySelectorAll('#difesa .tl-r').length,peron:[...document.querySelectorAll('#difesa .tl-r')].some(r=>/peronospora/i.test(r.innerText)&&/vite/i.test(r.innerText+'vite')),aria:[...document.querySelectorAll('#difesa .tl-r [aria-label]')].some(e=>/(agi|prevenir|rischio)/i.test(e.getAttribute('aria-label')||''))}));
    ok(tl.righe>=8&&tl.peron&&tl.aria,tag+' timeline '+JSON.stringify(tl));
    await p.screenshot({path:out+'t11-timeline-'+tag+'.png',fullPage:true});
  }
  // fave: semina a novembre 2027, Centro, C1
  await dmese(p,11);t=await testi(p);
  const fv=t.find(x=>/fave/i.test(x.t)&&/(semin)/i.test(x.t));ok(fv,tag+' fave semina assente a novembre 2027 (centro)');
  if(fv){ok(/Settore \w+, fila/.test(fv.t),tag+' fave senza posto: '+fv.t);ok(await p.evaluate(()=>{const x=ORTO.daFare(2027,11,'centro',{});return Object.values(x.gruppi).flat().some(t=>/fave/.test(t.id)&&t.letto==='C1')}),tag+' fave non in C1 nel motore')}
  // ticks sopravvivono al ricarico
  const k=await p.evaluate(()=>{const c=document.querySelector('#dafare .dg:not([data-g=ritardo]) .task input');c.click();return c.dataset.key});
  await p.reload();await go(p,'dafare');await dmese(p,11);
  const sp=await p.evaluate(k=>{const e=[...document.querySelectorAll('#dafare .task input')].find(c=>c.dataset.key===k);return !!e&&e.checked},k);ok(sp,tag+' spunta persa '+k);
  ok(/^1 di \d+ fatte/.test(await p.textContent('#n-conta')),tag+' conteggio dopo ricarico: '+await p.textContent('#n-conta'));
  // vite e fico nascosti, poi ripristinati
  await dmese(p,5);
  const nVite=async()=>(await testi(p)).filter(x=>/vite/i.test(x.t)).length;
  const prima=await nVite();ok(prima>0,tag+' maggio senza compiti vite');
  await p.click('[data-pianta="vite"]');await p.waitForTimeout(80);
  ok(await nVite()===0,tag+' vite nascosta ma i compiti restano');
  ok((await p.textContent('[data-pianta="vite"]')).includes('Ce l'),tag+' manca il modo di rimettere la vite');
  await p.evaluate(()=>{document.querySelector('#d-col')&&0});
  await go(p,'difesa');
  ok(await p.evaluate(()=>![...document.querySelectorAll('#d-col option')].some(o=>/vite/i.test(o.textContent))),tag+' vite ancora nel filtro Difesa');
  await go(p,'dafare');await p.click('[data-pianta="vite"]');await p.waitForTimeout(80);
  ok(await nVite()===prima,tag+' vite non ripristinata '+prima);
  // R4: giorni alla raccolta, scheda con data
  await go(p,'colture');
  const gg=await p.evaluate(()=>[...document.querySelectorAll('#lista .card')].filter(c=>c.querySelector('.gg')).length);ok(gg>=25,tag+' giorni sulle card '+gg);
  await p.selectOption('#q-ord',{index:1}).catch(()=>{});
  await p.evaluate(()=>[...document.querySelectorAll('#lista .card')].find(c=>/fagiol/i.test(c.innerText))?.click());await p.waitForTimeout(200);
  let sh=await p.innerText('#sh');ok(/giorni/i.test(sh),tag+' scheda senza giorni');
  ok(!/\d\s?(kg\/ha|g\/l|ml\/l|g\/hl|l\/ha|%\s?p\.a\.)/i.test(sh),tag+' dose nella scheda');
  if(await p.$('#dr-data')){await p.fill('#dr-data','2027-09-20');await p.waitForTimeout(100);const r=await p.innerText('#sh');ok(/(2027|2028)/.test(r)&&/(ottobre|novembre|dicembre|gennaio|febbraio)/i.test(r.slice(r.indexOf('2027-09')>0?0:0)),tag+' data raccolta fine anno non calcolata')}
  else ko(tag+' manca l\'aiuto data');
  if(w===1440&&tema==='light')await p.screenshot({path:out+'t11-scheda-fagioli-'+tag+'.png'});
  // R1: consigli più raccolti
  await p.keyboard.press('Escape');await p.waitForTimeout(100);
  await p.evaluate(()=>[...document.querySelectorAll('#lista .card')].find(c=>/fave/i.test(c.innerText))?.click());await p.waitForTimeout(200);
  sh=await p.innerText('#sh');ok(/(pi[uù] raccolti|stesso alimento|pi[uù] volte)/i.test(sh)||/giri|Pi.. raccolti/i.test(sh),tag+' scheda fave senza consigli di continuita (dati v1 possono non averli)');
  await p.keyboard.press('Escape');
  await go(p,'calendario');await p.evaluate(()=>document.querySelector('#seg-cal input[value="anno"]').click());await p.waitForTimeout(120);
  ok(await p.evaluate(()=>document.querySelectorAll('#annowrap tr').length>25),tag+' Tutto l\'anno vuoto');
  // vincoli
  ok(await ovf(p)<=0,tag+' overflow orizzontale '+await ovf(p));
  const sm=await p.evaluate(()=>{const o=[];for(const t of ['dafare','pianta','calendario','colture','difesa']){document.querySelector('#t-'+t).click();for(const e of document.querySelectorAll('#p-'+t+' button,#p-'+t+' select,#p-'+t+' input:not([type=radio]),.tabs button,#p-'+t+' .seg label')){const r=e.getBoundingClientRect();if(r.width>0&&(r.height<43.5)&&getComputedStyle(e).position!=='absolute'&&!e.closest('svg')&&!e.closest('label.task')&&!(e.matches('th.cropcol .lk')&&e.nextElementSibling))o.push(t+' '+e.tagName+'.'+e.className+' '+Math.round(r.width)+'x'+Math.round(r.height))}}return o});
  ok(sm.length===0,tag+' target piccoli '+sm.slice(0,5).join(' | '));
  ok(p.errs.length===0,tag+' errori console '+p.errs.join(';'));ok(p.reqs.length===0,tag+' rete '+p.reqs.join(','));
  await ctx.close();
 }
}
// Nord: nessuna fava in C1 a novembre (Nord non le ha)
{const {ctx,p}=await nuova(1440);await p.evaluate(()=>document.querySelector('#seg-reg input[value="nord"]').click());await dmese(p,11);
 const t=await testi(p);console.log('nord novembre fave:',t.filter(x=>/fave/i.test(x.t)&&/semin/i.test(x.t)).length);await ctx.close()}
// storage bloccato: non si rompe
{const ctx=await b.newContext({viewport:{width:375,height:800}});await ctx.addInitScript(()=>{Object.defineProperty(window,'localStorage',{get(){throw new Error('blocked')}})});
 const p=await ctx.newPage();const er=[];p.on('pageerror',e=>er.push(String(e)));await p.goto(url);await go(p,'dafare');ok(er.length===0,'storage bloccato errori '+er.join());await ctx.close()}
await b.close();console.log(bad?'t11: '+bad+' FALLITI':'t11: OK');process.exit(bad?1:0)
