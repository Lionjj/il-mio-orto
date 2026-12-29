// Pagina contro motore: tile disegnati = nelTerreno, calendario = finestreColtura (3 anni x 12 mesi x 3 regioni); spunte, rete, localStorage bloccato.
import {createRequire} from 'module';
const require=createRequire(import.meta.url);
const {chromium}=require('playwright');
const url=process.env.PAGINA||new URL('../index.html',import.meta.url).href;
const b=await chromium.launch();
const errs=[], reqs=[], falliti=[];
const ko=(m)=>{if(falliti.length<15)falliti.push(m)};
let n=0;
async function nuova(init,w=1440){
  const ctx=await b.newContext({viewport:{width:w,height:900}});
  if(init)await ctx.addInitScript(init);
  const p=await ctx.newPage();
  p.on('request',r=>reqs.push(r.url()));
  p.on('console',m=>{if(m.type()==='error'||m.type()==='warning')errs.push(m.text())});p.on('pageerror',e=>errs.push('PE '+e.message));
  await p.goto(url);return {ctx,p};
}
{
  const {ctx,p}=await nuova();
  for(const reg of ['nord','centro','sud'])for(const anno of [1,2,3]){
    await p.evaluate(([r,a])=>{document.querySelector('#seg-reg input[value="'+r+'"]').click();document.querySelector('#seg-anno input[value="'+a+'"]').click();document.querySelector('#t-pianta').click()},[reg,anno]);
    for(let m=1;m<=12;m++){
      const r=await p.evaluate(([m,anno,reg])=>{
        document.querySelector('#t-pianta').click();document.querySelector('#seg-mese input[value="'+m+'"]').click();
        const ys=window.ORTO.impostazioni().annoInizio-1+anno;
        const att=new Set(window.ORTO.nelTerreno(ys,m,reg).map(x=>x.id+'|'+x.stagione));
        const per=new Set(window.ORTO.perenni(ys,reg).map(x=>x.id));
        const dis=new Set(),disp=new Set();
        document.querySelectorAll('#mappa .tile').forEach(g=>{const id=g.dataset.id;if(/^P\d/.test(id))disp.add(id);else if(/nasturzio/.test(id)){}else dis.add(id+'|'+g.dataset.st)});
        const d1=[...att].filter(x=>!dis.has(x)),d2=[...dis].filter(x=>!att.has(x)),d3=[...per].filter(x=>!disp.has(x)),d4=[...disp].filter(x=>!per.has(x));
        return {tot:att.size,d:[d1,d2,d3,d4]};
      },[m,anno,reg]);
      n++;if(r.d.some(x=>x.length))ko(`pianta ${reg}/a${anno}/m${m}: ${JSON.stringify(r.d)}`);
      if(r.tot===0&&m===6)ko(`pianta vuota ${reg}/a${anno}/m${m}`);
    }
  }
  console.log('pianta: confronti',n);
  n=0;
  await p.evaluate(()=>document.querySelector('#t-calendario').click());
  for(const reg of ['nord','centro','sud'])for(const anno of [1,2,3])for(let m=1;m<=12;m++){
    await p.evaluate(([r,a,m])=>{document.querySelector('#seg-reg input[value="'+r+'"]').click();document.querySelector('#seg-anno input[value="'+a+'"]').click();document.querySelector('#seg-mese input[value="'+m+'"]').click()},[reg,anno,m]);
    const r=await p.evaluate(([reg,anno])=>{
      const M=window.ORTO,ys=M.impostazioni().annoInizio-1+anno,perenni=M.perenni(ys,reg),K={semProt:'sp',semCampo:'sc',trapianto:'tr',raccolta:'ra'};
      const bad=[];let righe=0;
      document.querySelectorAll('#calwrap tr[data-crop],#calwrap tr[data-extra]').forEach(tr=>{
        const id=tr.dataset.crop||tr.dataset.extra,d=id.replace(/_/g,'-'),f=M.finestreColtura(d,reg);righe++;
        if(!f){if(id!=='nasturzio')bad.push('senza finestre '+id);return}
        const pe=perenni.find(x=>x.coltura===d),exp={};
        for(const [kind,k] of Object.entries(K)){if(kind==='raccolta'&&pe&&!pe.inProduzione)continue;
          f[kind].forEach(w=>w.mesi.forEach(v=>{const mm=(v-1)%12+1;const e=exp[mm+k];if(e!=='fonte')exp[mm+k]=w.certezza}))}
        const got={};
        tr.querySelectorAll('td').forEach((td,i)=>td.querySelectorAll('svg.mk').forEach(s=>{const k=['sp','sc','tr','ra'].find(c=>s.classList.contains(c));got[(i+1)+k]=s.classList.contains('ind')?'indicativo':'fonte'}));
        const a=Object.keys(exp),g=Object.keys(got);
        const diff=[...a.filter(x=>exp[x]!==got[x]),...g.filter(x=>!(x in exp))];
        if(diff.length)bad.push(id+':'+diff.slice(0,4).join(','));
      });
      return {bad,righe};
    },[reg,anno]);
    n++;if(r.bad.length||r.righe!==33)ko(`calendario ${reg}/a${anno}/m${m}: righe ${r.righe} ${JSON.stringify(r.bad.slice(0,3))}`);
  }
  console.log('calendario: confronti',n);
  await ctx.close();
}
// spunte: sopravvivono al ricarico, una sola chiave, niente rete
{
  const {ctx,p}=await nuova();
  await p.evaluate(()=>{document.querySelector('#seg-mese input[value="5"]').click();document.querySelector('#t-dafare').click()});
  const k=await p.evaluate(()=>{const c=document.querySelector('.dg:not([data-g=ritardo]):not([aria-labelledby=g-ritardo]) .task input');c.click();return c.dataset.key});
  await p.reload();
  await p.evaluate(()=>{document.querySelector('#t-pianta').click();document.querySelector('#seg-mese input[value="5"]').click();document.querySelector('#t-dafare').click()});
  const r=await p.evaluate((k)=>{const el=[...document.querySelectorAll('.task input')].find(c=>c.dataset.key===k);return {ok:!!el&&el.checked,keys:Object.keys(localStorage),conta:document.querySelector('#n-conta').textContent,fatti:JSON.parse(localStorage.getItem('orto50.v2')).fatti}},k);
  if(!r.ok)ko('spunta persa dopo ricarico '+k);
  if(r.keys.join()!=='orto50.v2')ko('chiavi: '+r.keys);
  if(!/^\d{4}-\d\d-\d\d$/.test(r.fatti[k]||''))ko('data della spunta '+JSON.stringify(r.fatti));
  console.log('spunta',k,r.conta,r.keys.join());
  await ctx.close();
}
// migrazione v1 -> v2 sulla pagina
{
  const {ctx,p}=await nuova(()=>{if(!localStorage.getItem('orto50.v2')&&!sessionStorage.getItem('seed')){sessionStorage.setItem('seed','1');localStorage.setItem('orto50:v1',JSON.stringify({anno:2,regione:'sud',vista:'calendario',mese:4,tutto:false,cal:'anno',tema:'scuro',fatto:{'2027:L2-lenticchie:semina':1,'2027:XX-niente:semina':1}}))}});
  const r=await p.evaluate(()=>({anno:S.anno,reg:S.regione,vista:S.vista,tema:document.documentElement.dataset.tema,fatti:Object.keys(S.fatti),v1:!!localStorage.getItem('orto50:v1')}));
  console.log('migrazione',JSON.stringify(r));
  if(r.anno!==2||r.reg!=='sud'||r.vista!=='calendario'||r.tema!=='scuro'||r.fatti.join()!=='2027:L2-lenticchie:semina')ko('migrazione '+JSON.stringify(r));
  await ctx.close();
}
// localStorage bloccato
{
  const {ctx,p}=await nuova(()=>{Object.defineProperty(window,'localStorage',{get(){throw new Error('blocked')}})});
  await p.evaluate(()=>{document.querySelector('#seg-mese input[value="5"]').click();document.querySelector('#t-dafare').click()});
  const r=await p.evaluate(()=>{const c=document.querySelector('.task input');c.click();return {chk:c.checked,msg:document.querySelector('#salva-stato').textContent}});
  console.log('bloccato',JSON.stringify(r));
  if(!r.chk||!/non è disponibile/.test(r.msg))ko('storage bloccato '+JSON.stringify(r));
  await ctx.close();
}
const esterne=reqs.filter(u=>!u.startsWith('file://')&&!u.startsWith('data:'));
console.log('richieste totali',reqs.length,'esterne',esterne.length);
if(esterne.length)ko('rete: '+esterne.slice(0,3));
console.log('errori console',JSON.stringify(errs.slice(0,5)));
if(errs.length)ko('errori console');
await b.close();
if(falliti.length){falliti.forEach(f=>console.log('FALLITO',f));process.exit(1)}
console.log('verifica-pagina: OK');
