#!/usr/bin/env node
// Uso: node valida-orto.mjs [file.json]   (default: orto-dati.json accanto allo script)
import fs from 'fs';
import path from 'path';
import {fileURLToPath} from 'url';
const file=process.argv[2]||path.join(path.dirname(fileURLToPath(import.meta.url)),'orto-dati.json');
let D;
try{D=JSON.parse(fs.readFileSync(file,'utf8'))}catch(e){console.log('ERRORE: JSON non leggibile: '+e.message);process.exit(1)}
const errs=[];const err=m=>errs.push(m);
const REG=['centro','nord','sud'],FIELDS=['semProt','semCampo','trapianto','raccolta'];
const CROP42=['fagioli','ceci','fave','lenticchie','piselli','arachidi','peperoni','peperoncini','pomodori','melanzane','patate','spinaci','bietola','lattuga','rucola','carote','cipolle','aglio','patate-dolci','meloni','zucche','fragole','carciofi','topinambur','asparagi','basilico','menta','prezzemolo','finocchi','sedano','cavoli','rape','ravanelli','fagiolini','zucchine','cetrioli','anguria','barattiere','porro','barbabietola-zucchero','aglione','barbabietola-rossa'];
const isInt=Number.isInteger;
const isArr=Array.isArray;
const obj=(x)=>x&&typeof x==='object'&&!isArr(x);
// finestra [a,b]: 1<=a<=24, a<=b<=min(48,a+23)
const winOk=w=>isArr(w)&&w.length===2&&isInt(w[0])&&isInt(w[1])&&w[0]>=1&&w[0]<=24&&w[1]>=w[0]&&w[1]<=Math.min(48,w[0]+23);
const checkWin=(w,where)=>{if(!winOk(w))err(`${where}: finestra non valida ${JSON.stringify(w)} (1<=a<=24, a<=b<=a+23, b<=48)`)};
// periodo di un tile (from può essere <1, to >24): confronto con finestre ripetute di +-24
const inter=(a,b)=>[-24,0,24].some(k=>a[0]+k<=b[1]&&b[0]+k<=a[1]);
const url=u=>typeof u==='string'&&/^https?:\/\/\S+$/.test(u);
const urls=f=>f==null?[]:[].concat(f);
const hasUrl=f=>urls(f).length>0&&urls(f).every(url);
const CERT=['fonte','indicativo'];
const ids=new Map();
const uniq=(id,where)=>{if(typeof id!=='string'||!id){err(`${where}: id mancante`);return}if(ids.has(id))err(`id duplicato "${id}" (${where} e ${ids.get(id)})`);else ids.set(id,where)};
const crops=D.crops||{},extras=D.extras||{};
const cropIds=Object.keys(crops);
// ---- colture
if(cropIds.length!==42)err(`colture: attese 42, trovate ${cropIds.length}`);
for(const c of CROP42)if(!crops[c])err(`coltura mancante: ${c}`);
for(const c of cropIds)if(!CROP42.includes(c))err(`coltura non prevista: ${c}`);
let nF=0,nI=0;const cnt=c=>{if(c==='fonte')nF++;else nI++};
function checkCal(rec,where,optionalRaccolta){
 if(!obj(rec.cal)||!obj(rec.calCert)){err(`${where}: cal/calCert mancanti`);return}
 for(const r of REG){
  if(!obj(rec.cal[r])||!obj(rec.calCert[r])){err(`${where}: regione ${r} mancante`);continue}
  for(const f of FIELDS){
   const w=rec.cal[r][f],ce=rec.calCert[r][f];
   if(!isArr(w)||!isArr(ce)){err(`${where}.${r}.${f}: lista mancante`);continue}
   if(w.length!==ce.length)err(`${where}.${r}.${f}: calCert di lunghezza diversa`);
   w.forEach((x,i)=>{checkWin(x,`${where}.cal.${r}.${f}[${i}]`);const c=ce[i];if(c!=='f'&&c!=='i')err(`${where}.calCert.${r}.${f}[${i}]: deve essere f o i`);else cnt(c==='f'?'fonte':'indicativo')});
  }
 }
}
for(const [id,c] of Object.entries(crops)){
 const w=`colture.${id}`;
 if(!c.nome)err(`${w}: nome mancante`);
 checkCal(c,w);
 const g=c.giorni;
 if(!obj(g))err(`${w}: giorni mancante`);
 else{
  if(g.anni===undefined){if(!['semina','trapianto'].includes(g.da))err(`${w}.giorni.da deve essere semina|trapianto`);if(!(isInt(g.min)&&isInt(g.max)&&g.min>0&&g.max>=g.min))err(`${w}.giorni: min/max non validi`)}
  else if(typeof g.anni!=='string')err(`${w}.giorni.anni non valido`);
  if(!CERT.includes(g.certezza))err(`${w}.giorni.certezza non valida`);else cnt(g.certezza);
 }
 const s=c.spacing;
 if(!obj(s)||!isArr(s.fila)||!isArr(s.interfila)||s.fila.length!==2||s.interfila.length!==2||![...s.fila,...s.interfila].every(x=>typeof x==='number'&&x>0)||s.fila[1]<s.fila[0]||s.interfila[1]<s.interfila[0])err(`${w}: spacing non valido`);
 else{if(!CERT.includes(s.certezza))err(`${w}.spacing.certezza non valida`);else cnt(s.certezza)}
 const k=c.continuita;
 if(!obj(k))err(`${w}: continuita mancante`);
 else{
  if(!['turni','varieta','taglio','conserva','unico'].includes(k.tipo))err(`${w}.continuita.tipo non valido`);
  if(typeof k.testo!=='string'||k.testo.trim().length<20)err(`${w}.continuita.testo mancante o troppo corto`);
  if(!isArr(k.varieta))err(`${w}.continuita.varieta deve essere una lista`);
  else k.varieta.forEach((v,i)=>{if(!v.nome||!['precoce','medio','tardivo'].includes(v.ciclo))err(`${w}.continuita.varieta[${i}] non valida`)});
  if(k.tipo==='conserva'&&!k.conserva)err(`${w}: tipo conserva senza campo conserva`);
  if(k.conserva&&!(typeof k.conserva.come==='string'&&isArr(k.conserva.mesi)))err(`${w}.continuita.conserva non valido`);
 }
 if(!CERT.includes(c.certezza))err(`${w}.certezza non valida`);
 const anyF=JSON.stringify(c.calCert).includes('"f"')||g?.certezza==='fonte'||s?.certezza==='fonte'||c.certezza==='fonte';
 if(anyF&&!hasUrl(c.fonte))err(`${w}: valori "fonte" senza URL`);
 if(c.fonte!==undefined&&!hasUrl(c.fonte))err(`${w}.fonte: URL non valido`);
 if(c.certezza==='fonte'&&JSON.stringify(c.calCert).includes('"i"'))err(`${w}: certezza "fonte" ma contiene finestre indicative`);
}
for(const [id,e] of Object.entries(extras)){checkCal(e,`extras.${id}`);if(!CERT.includes(e.certezza))err(`extras.${id}.certezza non valida`)}
// ---- tile e perenni
const tiles=D.tiles||[],per=D.perennials||[];
// ---- geometria e rotazione: stanno nei dati (blocchi, uno o più). La durata del ciclo è la lunghezza degli array di rotazione, uguale in tutti i blocchi.
const num=v=>typeof v==='number'&&isFinite(v);
const BLS=isArr(D.blocchi)&&D.blocchi.length>0&&D.blocchi.every(obj)?D.blocchi:null;
if(!BLS)err('blocchi: serve almeno un blocco');
const BL_=BLS||[];
const ROT={},SEC_BLOCCO={};
for(const B of BL_)if(obj(B.rotazione))for(const z of Object.keys(B.rotazione)){
 if(z in ROT)err(`blocchi: settore ${z} in due blocchi`);
 else{ROT[z]=B.rotazione[z];SEC_BLOCCO[z]=B}
}
const SECS=Object.keys(ROT),N=SECS.length&&isArr(ROT[SECS[0]])?ROT[SECS[0]].length:0;
const ROWS=Object.keys(BL_[0]?.righe||{});
const GRP=new Set(SECS.flatMap(z=>isArr(ROT[z])?ROT[z]:[]));
const sizes=BL_.filter(B=>num(B.letto?.w)&&num(B.letto?.h));
const LW=sizes.length?Math.min(...sizes.map(B=>B.letto.w)):undefined,LH=sizes.length?Math.min(...sizes.map(B=>B.letto.h)):undefined; // un tile deve stare nel letto più piccolo
const blockIds=new Set(),stripIds=new Set();
const bbox=[];
for(const B of BL_){
 const W=`blocco ${B.id}`;
 if(typeof B.id!=='string'||!B.id)err('blocchi: id mancante');
 else if(blockIds.has(B.id))err(`blocchi: id blocco duplicato "${B.id}"`);else blockIds.add(B.id);
 if(!num(B.dx)||!num(B.dy))err(`${W}: dx/dy non numerici`);
 if(!(num(B.letto?.w)&&B.letto.w>0&&num(B.letto?.h)&&B.letto.h>0))err(`${W}: letto w/h non validi`);
 const rows=Object.keys(B.righe||{});
 if(!rows.length||!rows.every(r=>/^[1-9]$/.test(r)&&num(B.righe[r])))err(`${W}: righe non valide`);
 else if(rows.slice().sort().join()!==ROWS.slice().sort().join())err(`${W}: righe diverse dagli altri blocchi`);
 const bz=Object.keys(B.rotazione||{});
 if(!bz.length)err(`${W}: nessun settore`);
 for(const z of bz){
  if(!/^[A-Z]$/.test(z)||z==='P')err(`blocchi: settore "${z}" non valido (P è delle strisce)`);
  if(!isArr(ROT[z])||ROT[z].length!==N)err(`blocchi: rotazione ${z} lunga ${ROT[z]?.length}, attesi ${N} anni`);
  else if(new Set(ROT[z]).size!==N)err(`blocchi: rotazione ${z} ripete un gruppo`);
  if(!num(B.settori?.[z]))err(`blocchi: settore ${z} senza x`);
  if(isArr(ROT[z])&&ROT[z].some(g=>!/^[A-Z]$/.test(g)))err(`blocchi: gruppo non valido in ${z}`);
 }
 // una striscia può essere vuota (blocco di soli letti)
 if(!isArr(B.striscia))err(`${W}: striscia deve essere una lista (anche vuota)`);
 else B.striscia.forEach((p,i)=>{
  if(!/^P[1-9]$/.test(p?.id||'')||![p.x,p.y,p.w,p.h].every(num))err(`${W}.striscia[${i}] non valida`);
  else if(stripIds.has(p.id))err(`blocchi: striscia ${p.id} duplicata fra i blocchi`);else stripIds.add(p.id);
 });
 // ingombro del blocco (letti e strisce), per vedere se due blocchi si sovrappongono
 if(num(B.dx)&&num(B.dy)&&num(B.letto?.w)&&num(B.letto?.h)&&rows.every(r=>num(B.righe[r]))&&bz.every(z=>num(B.settori?.[z]))){
  const r=[...bz.map(z=>[B.settori[z],B.letto.w]).map(([x,w])=>[x,x+w])];
  const xs=r.flat(),ys=rows.flatMap(k=>[B.righe[k],B.righe[k]+B.letto.h]);
  for(const p of isArr(B.striscia)?B.striscia:[])if([p?.x,p?.y,p?.w,p?.h].every(num)){xs.push(p.x,p.x+p.w);ys.push(p.y,p.y+p.h)}
  bbox.push({id:B.id,x0:B.dx+Math.min(...xs),x1:B.dx+Math.max(...xs),y0:B.dy+Math.min(...ys),y1:B.dy+Math.max(...ys)});
 }
}
if(BLS&&!(N>=2))err('blocchi: rotazione senza settori o più corta di 2 anni');
for(let i=0;i<bbox.length;i++)for(let j=i+1;j<bbox.length;j++){
 const a=bbox[i],b=bbox[j];
 if(a.x0<b.x1-1e-9&&b.x0<a.x1-1e-9&&a.y0<b.y1-1e-9&&b.y0<a.y1-1e-9)err(`blocchi: ${a.id} e ${b.id} si sovrappongono`);
}
// ogni anno ogni gruppo sta in un solo settore, contando tutti i blocchi (settoreDi del motore ne vede uno)
for(let y=0;y<N;y++){const v=SECS.map(z=>ROT[z]?.[y]);if(new Set(v).size!==v.length)err(`blocchi: anno ${y+1} ha lo stesso gruppo in due settori`)}
const STRIPS=stripIds;
const src=(t)=>t.extra?extras[t.crop]:crops[t.crop];
function checkUsa(t,usa,label,period){
 if(!obj(usa)){err(`${label}: usa mancante`);return}
 const s=src(t);
 if(!s){err(`${label}: coltura "${t.crop}" inesistente`);return}
 for(const [f,idx] of Object.entries(usa)){
  if(!FIELDS.includes(f)){err(`${label}: campo usa "${f}" sconosciuto`);continue}
  if(!isInt(idx)||idx<0){err(`${label}.${f}: indice non valido`);continue}
  for(const r of REG){
   const w=s.cal?.[r]?.[f]?.[idx];
   if(!w){err(`${label}.${f}[${idx}] non si risolve in ${r} (${t.crop})`);continue}
   if(period&&f!=='semProt'&&!inter(w,period[r]))err(`${label}.${f}[${idx}] ${r} ${JSON.stringify(w)} fuori dal periodo del tile ${JSON.stringify(period[r])}`);
  }
 }
 if(!t.extra&&usa.raccolta===undefined&&label.indexOf('usaAnno1')<0)err(`${label}: usa.raccolta mancante`);
}
const periods=t=>Object.fromEntries(REG.map(r=>[r,t.win?.[r]||[t.from,t.to]]));
for(const t of tiles){
 const w=`tile ${t.id}`;uniq(t.id,w);
 if(!new RegExp(`^[${[...GRP].join('')||'-'}][${ROWS.join('')||'0'}]-[a-z-]+$`).test(t.id||''))err(`${w}: id non valido`);
 else if(t.id[0]!==t.group||+t.id[1]!==t.row)err(`${w}: id incoerente con group/row`);
 for(const k of ['x','y','w','h'])if(typeof t[k]!=='number'||t[k]<0)err(`${w}.${k} non valido`);
 if(t.x+t.w>LW+0.0001||t.y+t.h>LH+0.0001)err(`${w}: esce dal letto ${LW} x ${LH}`);
 if(!isInt(t.from)||!isInt(t.to)||t.from<-6||t.to>48||t.to<t.from)err(`${w}: from/to non validi`);
 for(const r of ['nord','sud'])if(t.win?.[r]&&(!isInt(t.win[r][0])||!isInt(t.win[r][1])||t.win[r][1]<t.win[r][0]))err(`${w}.win.${r} non valido`);
 const P=periods(t);
 checkUsa(t,t.usa,w,P);
 if(t.usaAnno1)checkUsa(t,{...t.usa,...t.usaAnno1},w+' usaAnno1',P);
 if(t.turni){
  const q=t.turni.reduce((a,x)=>a+x.quota,0);
  if(q>1.0001)err(`${w}: somma quote turni ${q}>1`);
  t.turni.forEach((x,i)=>{if(!x.id)err(`${w}.turni[${i}] senza id`);if(!x.avvio?.centro)err(`${w}.turni[${i}]: avvio.centro mancante`);
   for(const [r,a] of Object.entries(x.avvio||{})){if(!REG.includes(r))err(`${w}.turni[${i}]: regione ${r}`);else{checkWin(a,`${w}.turni[${i}].avvio.${r}`);if(winOk(a)&&!inter(a,P[r]))err(`${w}.turni[${i}].avvio.${r} fuori dal periodo`)}}});
 }
}
for(const p of per){
 const w=`perenne ${p.id}`;uniq(p.id,w);
 if(!/^P[1-9]-[a-z-]+$/.test(p.id||'')||!STRIPS.has((p.id||'').split('-')[0]))err(`${w}: id non valido`);
 checkUsa({crop:p.crop,extra:false},p.usa,w,null);
 if(p.usaAnno1)checkUsa({crop:p.crop},{...p.usa,...p.usaAnno1},w+' usaAnno1',null);
 if(!isInt(p.primoRaccolto)||p.primoRaccolto<1)err(`${w}.primoRaccolto non valido`);
 if(p.annoImpianto!==undefined&&!(isInt(p.annoImpianto)&&p.annoImpianto>=2000&&p.annoImpianto<=2100))err(`${w}.annoImpianto non valido`);
 if(p.impianto!==undefined&&!['esistente','nuovo'].includes(p.impianto))err(`${w}.impianto deve essere esistente|nuovo`);
 if(p.impianto==='esistente'&&p.annoImpianto!==undefined)err(`${w}: una pianta esistente non ha anno di impianto`);
 if(!CERT.includes(p.primoRaccoltoCertezza))err(`${w}.primoRaccoltoCertezza non valida`);else cnt(p.primoRaccoltoCertezza);
}
// ogni coltura ha un tile o un perenne
for(const c of CROP42){if(!tiles.some(t=>t.crop===c&&!t.extra)&&!per.some(p=>p.crop===c))err(`coltura ${c} senza tile né perenne`)}
// ---- sovrapposizioni nel ciclo (anni 1..2N = due cicli: copre il riavvio)
const STAFF_MAX=4;
for(const r of REG){
 if(N<2||!SECS.every(z=>isArr(ROT[z])&&ROT[z].length===N))break; // già segnalato sopra
 const beds=new Map();
 for(const sec of Object.keys(ROT))for(let y=1;y<=2*N;y++){
  const g=ROT[sec][(y-1)%N];
  for(const t of tiles.filter(t=>t.group===g)){
   const [a,b]=periods(t)[r];
   const key=`${sec}${t.row}`;if(!beds.has(key))beds.set(key,[]);
   beds.get(key).push({t,y,a:(y-1)*24+a,b:(y-1)*24+b});
  }}
 for(const [bed,list] of beds){
  for(let i=0;i<list.length;i++)for(let j=i+1;j<list.length;j++){
   const p=list[i],q=list[j];
   const ox=p.t.x<q.t.x+q.t.w-1e-9&&q.t.x<p.t.x+p.t.w-1e-9,oy=p.t.y<q.t.y+q.t.h-1e-9&&q.t.y<p.t.y+p.t.h-1e-9;
   if(!ox||!oy)continue;
   const lo=Math.max(p.a,q.a),hi=Math.min(p.b,q.b);
   if(lo>hi)continue;
   const n=hi-lo+1;
   if(p.t.staffetta||q.t.staffetta){if(n>STAFF_MAX)err(`sovrapposizione staffetta troppo lunga (${n}>${STAFF_MAX}): ${p.t.id}/${q.t.id} ${r} letto ${bed} anno ${p.y}/${q.y}`)}
   else err(`sovrapposizione: ${p.t.id} (anno ${p.y}) e ${q.t.id} (anno ${q.y}) nel letto ${bed}, ${r}, ${n} mezzi mesi`);
  }}
}
// ---- malattie, azioni
const CAT=['potatura','concime','pacciamatura','acqua','controllo','prevenzione','preparazione'];
const TIPO=['fungo','batterio','virus','insetto','nematode','fisiopatia'];
const piante=(D.piante||[]).map(p=>p.id);
(D.piante||[]).forEach(p=>uniq('pianta:'+p.id,'piante'));
// una "pianta" di azioni e malattie è vite/fico oppure un record di alberi, aromatiche o fiori
const PIANTE_ID=new Set([...piante,...['alberi','aromatiche','fiori'].flatMap(l=>(isArr(D[l])?D[l]:[]).map(r=>r?.id))]);
const mal=D.malattie||[],azs=D.azioni||[];
const malIds=new Set(mal.map(m=>m.id));
const prevented=new Set();
const DOSE=/\b\d+(?:[.,]\d+)?\s*(?:g|mg|kg|ml|cl|l|hl|cc|litri|grammi|gr|%)(?![a-zà-ù])(?:\s*\/\s*[a-z0-9]+)?/i;
const COPPER='28 kg/ha in 7 anni';
const strs=(x,out=[])=>{if(typeof x==='string')out.push(x);else if(isArr(x))x.forEach(y=>strs(y,out));else if(obj(x))Object.values(x).forEach(y=>strs(y,out));return out};
const noDose=(rec,w)=>{for(const s of strs({...rec,fonte:undefined})){const t=s.replace(COPPER,'');if(DOSE.test(t))err(`${w}: dosaggio nel testo ("${t.match(DOSE)[0]}")`)}};
const finOk=(f,w)=>{if(!obj(f)||!f.centro){err(`${w}: finestra.centro mancante`);return}for(const r of ['centro','nord','sud'])if(f[r]!==undefined)checkWin(f[r],`${w}.finestra.${r}`);if(f.spost!==undefined&&!obj(f.spost))err(`${w}: spost non valido`)};
for(const m of mal){
 const w=`malattia ${m.id}`;uniq(m.id,w);
 if(!/^m-[a-z-]+$/.test(m.id||''))err(`${w}: id non valido (m-...)`);
 if(!TIPO.includes(m.tipo))err(`${w}: tipo non valido`);
 for(const k of ['nome','sintomi','favorita','cosaFare'])if(typeof m[k]!=='string'||!m[k].trim())err(`${w}.${k} mancante`);
 if(!isArr(m.colture))err(`${w}: colture deve essere una lista`);
 else for(const c of m.colture)if(!crops[c])err(`${w}: coltura "${c}" inesistente`);
 for(const p of m.piante||[])if(!PIANTE_ID.has(p))err(`${w}: pianta "${p}" inesistente`);
 if(!(m.colture?.length||m.piante?.length))err(`${w}: né colture né piante`);
 if(!obj(m.rischio)||!m.rischio.centro)err(`${w}: rischio.centro mancante`);else for(const r of REG)if(m.rischio[r]!==undefined)checkWin(m.rischio[r],`${w}.rischio.${r}`);
 if(!CERT.includes(m.certezza))err(`${w}: certezza non valida`);else cnt(m.certezza);
 if(m.certezza==='fonte'&&!hasUrl(m.fonte))err(`${w}: "fonte" senza URL`);
 if(m.fonte!==undefined&&!hasUrl(m.fonte))err(`${w}.fonte: URL non valido`);
 noDose(m,w);
}
// un prodotto nominato in un testo di prevenzione o controllo vuole il blocco "prodotto" (è lui che porta l'avviso)
const PRODOTTO_NOMINATO=/\b(?:rame|zolfo|neem|sapone|equiset\w*|macerat\w*|bicarbonato|decott\w*|infus\w*|olio di|piretr\w*|bacillus)\b/i;
const SOW=/\b(semina|seminare|trapianta|trapiantare|raccogli|raccogliere|metti a dimora)\b/i;
for(const a of azs){
 const w=`azione ${a.id}`;uniq(a.id,w);
 if(!/^az-[a-z0-9-]+$/.test(a.id||''))err(`${w}: id non valido (az-...)`);
 if(!CAT.includes(a.categoria))err(`${w}: categoria non valida`);
 if(typeof a.testo!=='string'||!a.testo.trim())err(`${w}: testo mancante`);
 if(!['una','mese'].includes(a.freq))err(`${w}: freq non valida`);
 if(![1,2].includes(a.priorita))err(`${w}: priorita non valida`);
 finOk(a.finestra,w);
 for(const c of a.colture||[])if(!crops[c])err(`${w}: coltura "${c}" inesistente`);
 for(const c of a.extras||[])if(!extras[c])err(`${w}: extra "${c}" inesistente`);
 if(a.pianta!==undefined&&!PIANTE_ID.has(a.pianta))err(`${w}: pianta "${a.pianta}" inesistente`);
 if(!(a.colture?.length||a.extras?.length||a.pianta||a.previene?.length||a.categoria==='prevenzione'))err(`${w}: azione senza bersaglio`);
 for(const p of a.previene||[]){if(!malIds.has(p))err(`${w}: previene "${p}" inesistente`);else prevented.add(p)}
 if(a.anni&&!(isInt(a.anni.da)&&a.anni.da>=1&&isInt(a.anni.ogni)&&a.anni.ogni>=1))err(`${w}: anni non valido`);
 if(a.prodotto){if(typeof a.prodotto.sostanza!=='string'||!a.prodotto.sostanza)err(`${w}: prodotto.sostanza mancante`);if(!['verifica','si','no'].includes(a.prodotto.ammesso))err(`${w}: prodotto.ammesso non valido`);
  if(a.prodotto.ammesso==='si')err(`${w}: nessun prodotto può risultare confermato per uso hobbistico`)}
 if(!CERT.includes(a.certezza))err(`${w}: certezza non valida`);else cnt(a.certezza);
 if(a.certezza==='fonte'&&!hasUrl(a.fonte))err(`${w}: "fonte" senza URL`);
 if(a.fonte!==undefined&&!hasUrl(a.fonte))err(`${w}.fonte: URL non valido`);
 noDose(a,w);
 if(/\bTratta\b/.test(a.testo||''))err(`${w}: usare "Valuta il trattamento", non "Tratta"`);
 if(SOW.test(a.testo||''))err(`${w}: le azioni a mano non includono semina, trapianto o raccolta`);
 if(a.prodotto&&!/valut/i.test(a.testo))err(`${w}: il testo con prodotto deve dire "valuta..."`);
 if(['prevenzione','controllo'].includes(a.categoria)&&PRODOTTO_NOMINATO.test(a.testo||'')&&!a.prodotto)err(`${w}: il testo nomina un prodotto (${a.testo.match(PRODOTTO_NOMINATO)[0]}) senza blocco "prodotto": l'avviso non comparirebbe`);
}
for(const m of mal)if(!prevented.has(m.id))err(`malattia ${m.id}: nessuna azione la previene`);
// copertura: ogni coltura ha una malattia o un'azione di prevenzione
for(const c of CROP42){
 const ok=mal.some(m=>m.colture?.includes(c))||azs.some(a=>a.categoria==='prevenzione'&&a.colture?.includes(c));
 if(!ok)err(`coltura ${c}: nessuna malattia né azione di prevenzione`);
}
// vite e fico
const inWin=(a,lo,hi)=>a.finestra?.centro&&a.finestra.centro[0]<=hi&&a.finestra.centro[1]>=lo;
for(const p of ['vite','fico']){if(!piante.includes(p))err(`pianta ${p} mancante`);if(!azs.some(a=>a.pianta===p))err(`pianta ${p}: nessuna azione`)}
if(!azs.some(a=>a.pianta==='vite'&&a.categoria==='prevenzione'&&inWin(a,5,12)))err('vite: serve una azione di prevenzione in primavera (mezzi mesi 5-12)');
if(!azs.some(a=>a.pianta==='vite'&&a.categoria==='potatura'&&inWin(a,23,28)&&a.finestra.centro[0]>=21))err('vite: serve la potatura invernale (dicembre-febbraio)');
if(!azs.some(a=>a.pianta==='fico'&&a.categoria==='potatura'&&inWin(a,3,6)))err('fico: serve la potatura a febbraio-marzo');
if(!azs.some(a=>a.pianta==='fico'&&a.categoria==='potatura'&&inWin(a,11,14)))err('fico: serve la rimozione dei polloni a giugno-luglio');
if(!obj(D.convenzioni)||!D.convenzioni.finestre)err('convenzioni.finestre mancante');
// ---- pianta del lotto 10 x 40 m: zone, posizioni e distanze (metri, origine a nord-ovest)
const EPS=1e-9,GAP_ALBERI=0.25,GAP_ARBUSTI=0.15,DA_CISTERNA=0.5,MIN_CONFINE={'alto-fusto':3,'non-alto-fusto':1.5,arbusto:0.5};
const ESISTENTI={olivo:3,fico:2,melograno:2,cappero:3}; // le sole piante già presenti
const FORME={albero:'frutteto',spalliera:'spalliere',arbusto:'fascia-sud'};
const XYL=['autorizzata-fuori-fascia','da-non-comprare','non-in-elenco'];
const DA_CONF=['piante-esistenti','tetto','fori-muro-sud'];
const ZTIPI=['frutteto','viale','spalliere','sentiero','orto','aromatiche','fascia-sud'];
const PR=obj(D.progetto)?D.progetto:null;
const stat={};
if(!PR)err('progetto mancante');
else{
 const LW_=PR.w,LH_=PR.h,inLot=b=>b.x>=-EPS&&b.y>=-EPS&&b.x+b.w<=LW_+EPS&&b.y+b.h<=LH_+EPS;
 const isBox=b=>obj(b)&&[b.x,b.y,b.w,b.h].every(num)&&b.w>0&&b.h>0;
 const cross=(a,b)=>a.x<b.x+b.w-EPS&&b.x<a.x+a.w-EPS&&a.y<b.y+b.h-EPS&&b.y<a.y+a.h-EPS;
 const within=(a,z)=>a.x>=z.x-EPS&&a.y>=z.y-EPS&&a.x+a.w<=z.x+z.w+EPS&&a.y+a.h<=z.y+z.h+EPS;
 if(LW_!==10||LH_!==40)err(`progetto: il lotto è 10 x 40 m, trovato ${LW_} x ${LH_}`);
 // zone
 const zs=isArr(PR.zone)?PR.zone:[];const zok=[];
 if(!zs.length)err('progetto.zone mancante');
 const zid=new Set();
 zs.forEach((z,i)=>{
  const w=`progetto.zone[${i}]`;
  if(typeof z?.id!=='string'||!z.id||zid.has(z.id))err(`${w}: id mancante o duplicato`);else zid.add(z.id);
  if(!ZTIPI.includes(z?.tipo))err(`${w}: tipo non valido`);
  if(!isBox(z)){err(`${w}: x/y/w/h non validi`);return}
  if(!inLot(z))err(`${w} (${z.id}): fuori dal lotto`);
  zok.push(z);
 });
 zok.forEach((a,i)=>zok.slice(i+1).forEach(b=>{if(cross(a,b))err(`progetto: le zone ${a.id} e ${b.id} si sovrappongono`)}));
 const area=zok.reduce((s,z)=>s+z.w*z.h,0);
 if(Math.abs(area-LW_*LH_)>1e-6||Math.abs(LW_*LH_-400)>1e-6)err(`progetto: le zone coprono ${area.toFixed(2)} m², attesi 400.00`);
 stat.area=area;stat.sentieri=zok.filter(z=>z.tipo==='sentiero'||z.tipo==='viale').reduce((s,z)=>s+z.w*z.h,0);stat.zone=zok.length;
 // ogni blocco sta in una zona "orto" che lo nomina, una per blocco
 const zonaBlocco=new Set();
 for(const z of zok.filter(z=>z.tipo==='orto')){
  const b=bbox.find(q=>q.id===z.blocco);
  if(!b){err(`progetto.zone ${z.id}: blocco "${z.blocco}" inesistente`);continue}
  if(zonaBlocco.has(z.blocco))err(`progetto: blocco ${z.blocco} in due zone`);zonaBlocco.add(z.blocco);
  if(!within({x:b.x0,y:b.y0,w:b.x1-b.x0,h:b.y1-b.y0},z))err(`blocco ${b.id}: esce dalla zona ${z.id}`);
 }
 for(const b of bbox)if(!zonaBlocco.has(b.id))err(`blocco ${b.id}: nessuna zona orto lo contiene`);
 // lati, pendenza, acqua
 const L=PR.lati;
 if(!obj(L))err('progetto.lati mancante');
 else for(const s of ['nord','est','sud','ovest']){
  const l=L[s];
  if(!obj(l)||!['aperto','muro'].includes(l.tipo)){err(`progetto.lati.${s}: tipo deve essere aperto|muro`);continue}
  if(l.tipo==='muro'&&!(num(l.altezza)&&l.altezza>0))err(`progetto.lati.${s}: muro senza altezza`);
 }
 if(obj(L)&&obj(L.est)&&L.est.tipo!=='aperto')err('progetto.lati.est: il lato est resta aperto (uscita di acqua e aria fredda)');
 const pd=PR.pendenza;
 if(!obj(pd)||pd.verso!=='sud'||!isArr(pd.dislivello)||pd.dislivello.length!==2||!pd.dislivello.every(num)||!(pd.dislivello[0]>0&&pd.dislivello[1]>=pd.dislivello[0]))err('progetto.pendenza: serve {verso:"sud", dislivello:[min,max]}');
 const cis=PR.acqua?.cisterne,tet=PR.acqua?.tetto;
 if(!isBox(cis)||!inLot(cis))err('progetto.acqua.cisterne: x/y/w/h non validi o fuori dal lotto');
 else{
  const zc=zok.find(z=>z.tipo==='frutteto');
  if(!zc||!within(cis,zc))err('progetto.acqua.cisterne: fuori dal frutteto');
 }
 if(!obj(tet)||typeof tet.presente!=='boolean'||!('posizione' in tet)||!('area' in tet))err('progetto.acqua.tetto: serve {presente, posizione, area}');
 const dc=isArr(PR.daConfermare)?PR.daConfermare:null;
 if(!dc||!dc.every(x=>DA_CONF.includes(x)))err(`progetto.daConfermare: lista di ${DA_CONF.join('|')}`);
 else{
  if(obj(tet)&&(tet.posizione===null||tet.area===null)&&!dc.includes('tetto'))err('tetto senza posizione o area: segnalarlo in daConfermare');
  if(obj(L?.sud)&&L.sud.fori===null&&!dc.includes('fori-muro-sud'))err('muro sud con fori sconosciuti: segnalarli in daConfermare');
 }
 // posizioni: alberi, aromatiche, fiori
 const LISTE=[['alberi',D.alberi],['aromatiche',D.aromatiche],['fiori',D.fiori]];
 const recs=[],foot=[],crowns=[],circles=[];
 for(const [ln,lst] of LISTE){
  if(!isArr(lst)||!lst.length){err(`${ln}: lista mancante`);continue}
  lst.forEach((r,i)=>{
   const w=`${ln}[${i}] ${r?.id}`;
   if(!obj(r)){err(`${w}: non è un oggetto`);return}
   uniq('posto:'+r.id,ln);
   if(typeof r.nome!=='string'||!r.nome.trim())err(`${w}: nome mancante`);
   if(!['nuovo','esistente'].includes(r.impianto))err(`${w}: impianto deve essere nuovo|esistente`);
   if(r.impianto==='esistente'&&!['presunta','misurata'].includes(r.posizione))err(`${w}: pianta esistente senza posizione presunta|misurata`);
   if(r.impianto==='nuovo'&&r.posizione!==undefined)err(`${w}: una pianta nuova non ha "posizione"`);
   if(ln==='alberi'){
    if(!FORME[r.forma])err(`${w}: forma deve essere ${Object.keys(FORME).join('|')}`);
    if(r.forma!=='spalliera'&&!MIN_CONFINE[r.classe])err(`${w}: classe deve essere ${Object.keys(MIN_CONFINE).join('|')}`);
   }
   else if(r.impianto==='esistente')err(`${w}: le piante esistenti sono solo ${Object.keys(ESISTENTI).join(', ')}`);
   if(!isArr(r.posti)){err(`${w}: posti deve essere una lista`);return}
   if(r.xylella!==undefined&&(!obj(r.xylella)||!XYL.includes(r.xylella.stato)))err(`${w}: xylella.stato deve essere ${XYL.join('|')}`);
   const xs=r.xylella?.stato;
   const negli=r.negliOrti;
   if(negli!==undefined&&(!obj(negli)||!extras[negli.extra]))err(`${w}: negliOrti deve nominare un extra esistente`);
   if(negli!==undefined&&r.posti.length)err(`${w}: un record negliOrti non ha posti`);
   if(!r.posti.length&&xs!=='da-non-comprare'&&!(ln==='fiori'&&obj(negli)))err(`${w}: senza posti solo con xylella.stato "da-non-comprare" (o un fiore che sta già negli orti)`);
   if(r.posti.length&&xs==='da-non-comprare')err(`${w}: ha posti ma è "da-non-comprare": togliere i posti o cambiare lo stato`);
   if(xs==='da-non-comprare'&&typeof r.xylella.sostituto!=='string')err(`${w}: da-non-comprare senza sostituto`);
   recs.push(r);
   r.posti.forEach((p,j)=>{
    const pw=`${w}.posti[${j}]`;
    const circ=ln==='alberi'?r.forma!=='spalliera':num(p?.diametro);
    let box;
    if(circ){
     if(!(obj(p)&&num(p.x)&&num(p.y)&&num(p.diametro)&&p.diametro>0)){err(`${pw}: serve {x,y,diametro}`);return}
     box={x:p.x-p.diametro/2,y:p.y-p.diametro/2,w:p.diametro,h:p.diametro};
    }else{
     if(!isBox(p)){err(`${pw}: serve {x,y,w,h}`);return}
     box={x:p.x,y:p.y,w:p.w,h:p.h};
    }
    if(!inLot(box)){err(`${pw}: fuori dal lotto`);return}
    const e={id:r.id,pw,box,lista:ln,r,p};
    // zona in cui deve stare, intera
    const sotto=ln==='fiori'&&p.sotto!==undefined;
    if(sotto&&typeof p.sotto!=='string')err(`${pw}: sotto deve essere un id`);
    const tipi=ln==='alberi'?[FORME[r.forma]]:ln==='aromatiche'?['aromatiche']:sotto?['frutteto']:['spalliere','fascia-sud'];
    if(!zok.some(z=>tipi.includes(z.tipo)&&within(box,z)))err(`${pw}: ${r.id} deve stare per intero in una zona ${tipi.join('|')}`);
    if(ln==='alberi'&&circ){
     crowns.push({...e,x:p.x,y:p.y,rr:p.diametro/2,arbusto:r.forma==='arbusto'});
     const m=MIN_CONFINE[r.classe],c=Math.min(p.x,LW_-p.x,p.y,LH_-p.y);
     if(m&&c<m-EPS)err(`${pw}: tronco a ${c.toFixed(2)} m dal confine, ne servono ${m} (${r.classe})`);
    }
    if(sotto)circles.push({...e,x:p.x,y:p.y,rr:p.diametro/2});
    else if(!(ln==='alberi'&&r.forma==='albero'))foot.push(e); // le chiome degli alberi si controllano a parte
   });
  });
 }
 if(isBox(cis))foot.push({id:'cisterne',pw:'progetto.acqua.cisterne',box:cis});
 // letti e strisce dei blocchi: stessa lista di ingombri
 let nLetti=0,nStr=0,areaLetti=0;
 for(const B of BL_){
  if(!(num(B.dx)&&num(B.dy)&&num(B.letto?.w)&&num(B.letto?.h)&&obj(B.righe)&&obj(B.settori)&&obj(B.rotazione)))continue;
  for(const z of Object.keys(B.rotazione))for(const r of Object.keys(B.righe))if(num(B.settori[z])&&num(B.righe[r])){
   foot.push({id:`letto ${z}${r}`,pw:`blocco ${B.id}`,box:{x:B.dx+B.settori[z],y:B.dy+B.righe[r],w:B.letto.w,h:B.letto.h}});nLetti++;areaLetti+=B.letto.w*B.letto.h;
  }
  if(isArr(B.striscia))for(const s of B.striscia)if([s?.x,s?.y,s?.w,s?.h].every(num))foot.push({id:`striscia ${s.id}`,pw:`blocco ${B.id}`,box:{x:B.dx+s.x,y:B.dy+s.y,w:s.w,h:s.h}}),nStr++;
 }
 stat.letti=nLetti;stat.strisce=nStr;stat.areaLetti=areaLetti;
 foot.forEach((a,i)=>foot.slice(i+1).forEach(b=>{if(cross(a.box,b.box))err(`ingombri: ${a.id} (${a.pw}) e ${b.id} (${b.pw}) si sovrappongono`)}));
 // chiome: distanza fra chiome e dalle cisterne
 let gMin=Infinity,gAlb=Infinity,tMin=Infinity;
 crowns.forEach((a,i)=>{
  crowns.slice(i+1).forEach(b=>{
   const d=Math.hypot(a.x-b.x,a.y-b.y),g=d-a.rr-b.rr,need=a.arbusto||b.arbusto?GAP_ARBUSTI:GAP_ALBERI;
   gMin=Math.min(gMin,g);if(!a.arbusto&&!b.arbusto){gAlb=Math.min(gAlb,g);tMin=Math.min(tMin,d)}
   if(g<need-EPS)err(`chiome: ${a.id} e ${b.id} a ${g.toFixed(3)} m, ne servono ${need} (${a.pw} / ${b.pw})`);
  });
  if(!a.arbusto&&isBox(cis)){
   const cx=Math.max(cis.x,Math.min(cis.x+cis.w,a.x)),cy=Math.max(cis.y,Math.min(cis.y+cis.h,a.y));
   if(Math.hypot(a.x-cx,a.y-cy)<a.rr+DA_CISTERNA-1e-6)err(`${a.pw}: la chioma è a meno di ${DA_CISTERNA} m dalle cisterne`);
  }
 });
 // cerchi di fiori: dentro la chioma del loro albero e fuori dalle altre
 for(const c of circles){
  const own=crowns.filter(t=>t.id===c.p.sotto&&t.r.forma==='albero');
  if(!own.length)err(`${c.pw}: "sotto" ${c.p.sotto} non è un albero`);
  else if(!own.some(t=>Math.hypot(c.x-t.x,c.y-t.y)+c.rr<=t.rr+EPS))err(`${c.pw}: il cerchio non sta dentro la chioma di ${c.p.sotto}`);
  for(const t of crowns)if(!own.includes(t)&&Math.hypot(c.x-t.x,c.y-t.y)<c.rr+t.rr-EPS)err(`${c.pw}: il cerchio tocca la chioma di ${t.id}`);
 }
 circles.forEach((a,i)=>circles.slice(i+1).forEach(b=>{if(Math.hypot(a.x-b.x,a.y-b.y)<a.rr+b.rr-EPS)err(`cerchi di fiori: ${a.pw} e ${b.pw} si toccano`)}));
 // piante già presenti: solo queste, con questi numeri
 for(const [id,n] of Object.entries(ESISTENTI)){
  const r=recs.find(q=>q.id===id);
  if(!r||r.impianto!=='esistente'||r.posti.length!==n)err(`esistenti: ${id} deve avere ${n} posti con impianto "esistente"`);
 }
 for(const r of recs)if(r.impianto==='esistente'&&!(r.id in ESISTENTI))err(`esistenti: ${r.id} non è fra le piante già presenti`);
 if(recs.some(r=>r.posizione==='presunta')&&dc&&!dc.includes('piante-esistenti'))err('posizione "presunta" senza "piante-esistenti" in daConfermare');
 // sostituto della lavanda e parole vietate
 for(const r of recs){
  const s=r.xylella?.sostituto;
  if(s!==undefined&&!recs.some(q=>q.id===s&&q.posti.length))err(`${r.id}: sostituto "${s}" senza posti`);
  for(const t of strs(r))if(/\bpermess[aeio]\b/i.test(t))err(`${r.id}: usare "autorizzata-fuori-fascia", non "permessa"`);
 }
 // ---- schede, Xylella e arricchimento di ogni albero, aromatica e fiore (passo 4b)
 const SEMI=['impianto','potatura','fioritura','raccolta'],TXT_A=['forma','impollinazione','primoRaccolto'],TXT_B=['taglia','distanza','freddo','potatura','difesa','varieta'];
// la sola frase che nomina "ammesse": manda a chiedere, non dà il permesso
 const DOMANDA=/prima di comprare chiedi al servizio fitosanitario regionale quali varietà sono ammesse nella tua zona/gi;
 const senzaDomanda=t=>t.replace(DOMANDA,'');
 const VIETATE=/\b(?:permess\w*|consent\w*|ammess\w*|autorizzat\w*|via libera)\b|si può piantare/i;
 const ZONA=/^Se l'orto è in una zona delimitata/;
 if(recs.length!==29)err(`schede: attesi 29 record (21 alberi, 4 aromatiche, 4 fiori), trovati ${recs.length}`);
 let kg1=0;
 for(const r of recs){
  const w=`${r.id}`,isAlb=D.alberi.includes(r),S=r.scheda;
  if(!obj(S)){err(`${w}: scheda mancante`)}
  else{
   if(!['perenne','annuale'].includes(S.ciclo))err(`${w}.scheda.ciclo deve essere perenne|annuale`);
   const ass=obj(S.assenti)?S.assenti:{};
   for(const k of Object.keys(ass))if(!SEMI.includes(k)||typeof ass[k]!=='string'||!ass[k].trim())err(`${w}.scheda.assenti.${k}: chiave o motivo non validi`);
   if(!obj(S.cal)||!obj(S.calCert))err(`${w}.scheda: cal/calCert mancanti`);
   else for(const g of REG)for(const k of SEMI){
    const ww=S.cal[g]?.[k],ce=S.calCert[g]?.[k],p=`${w}.scheda.${g}.${k}`;
    if(!isArr(ww)||!isArr(ce)){err(`${p}: lista mancante`);continue}
    if(ww.length!==ce.length)err(`${p}: calCert di lunghezza diversa`);
    ww.forEach((x,i)=>{checkWin(x,`${p}[${i}]`);if(ce[i]!=='f'&&ce[i]!=='i')err(`${p}.calCert[${i}]: deve essere f o i`);if(ce[i]==='f'&&S.certezza==='indicativo'&&g!=='centro')err(`${p}: solo il Centro può avere f`)});
    if(k in ass&&ww.length)err(`${p}: la chiave è in "assenti" ma ha finestre`);
    if(!(k in ass)&&!ww.length)err(`${p}: nessuna finestra e nessun motivo in "assenti"`);
   }
   const dc=isArr(S.daConfermare)?S.daConfermare:null;
   if(!dc)err(`${w}.scheda.daConfermare deve essere una lista`);
   for(const k of [...(isAlb?TXT_A:[]),...TXT_B]){
    if(typeof S[k]!=='string'||!S[k].trim()){err(`${w}.scheda.${k}: testo mancante`);continue}
    if(dc&&dc.includes(k)!==/^Da confermare/.test(S[k]))err(`${w}.scheda.${k}: "Da confermare" nel testo e daConfermare non coincidono`);
   }
   for(const k of dc||[])if(![...TXT_A,...TXT_B].includes(k))err(`${w}.scheda.daConfermare: chiave "${k}" sconosciuta`);
   if(!isAlb)for(const k of TXT_A)if(S[k]!==undefined)err(`${w}.scheda.${k}: solo per gli alberi`);
   if(!CERT.includes(S.certezza))err(`${w}.scheda.certezza non valida`);
   else if(S.certezza==='fonte'&&(!hasUrl(S.fonte)||JSON.stringify(S.calCert).includes('"i"')))err(`${w}.scheda: "fonte" senza URL o con finestre indicative`);
   if(S.fonte!==undefined&&!hasUrl(S.fonte))err(`${w}.scheda.fonte: URL non valido`);
   noDose(S,`${w}.scheda`);
   for(const t0 of strs(S)){const t=senzaDomanda(t0);if(VIETATE.test(t))err(`${w}.scheda: parola vietata ("${t.match(VIETATE)[0]}")`)}
  }
  const X=r.xylella;
  if(!obj(X)||typeof X.testo!=='string')err(`${w}.xylella: serve {stato, testo, certezza}`);
  else{
   if(!ZONA.test(X.testo))err(`${w}.xylella.testo deve cominciare con "Se l'orto è in una zona delimitata"`);
   if(VIETATE.test(senzaDomanda(X.testo)))err(`${w}.xylella.testo: parola vietata ("${senzaDomanda(X.testo).match(VIETATE)[0]}")`);
   if(X.certezza!=='indicativo')err(`${w}.xylella.certezza deve essere indicativo (nessuna fonte ufficiale letta)`);
   if(X.fonte!==undefined)err(`${w}.xylella: nessuna fonte regionale nei dati pubblici`);
  }
  const A=r.arricchimento;
  if(!obj(A))err(`${w}: arricchimento mancante`);
  else{
   if(!['nuovo','anno-prima','nessuno'].includes(A.tipo))err(`${w}.arricchimento.tipo deve essere nuovo|anno-prima|nessuno`);
   if(typeof A.testo!=='string'||!A.testo.trim())err(`${w}.arricchimento.testo mancante`);
   if(!CERT.includes(A.certezza))err(`${w}.arricchimento.certezza non valida`);
   if(A.tipo==='nuovo'){
    const kp=A.kgPianta!==undefined,km=A.kgm2!==undefined;
    if(kp===km)err(`${w}.arricchimento: serve kgPianta oppure kgm2`);
    if(kp&&!(num(A.kgPianta)&&A.kgPianta>0&&A.kgPianta<=20))err(`${w}.arricchimento.kgPianta fuori da 0-20`);
    if(km&&!(num(A.kgm2)&&A.kgm2>=1&&A.kgm2<=5))err(`${w}.arricchimento.kgm2 fuori da 1-5`);
    checkWin(A.finestra,`${w}.arricchimento.finestra`);
    if(!(obj(A.anni)&&isInt(A.anni.da)&&A.anni.da>=1&&isInt(A.anni.ogni)&&A.anni.ogni>=1))err(`${w}.arricchimento.anni non valido`);
    else if(kp&&A.anni.da===1)kg1+=A.kgPianta*r.posti.length;
    if(A.kgImpianto!==undefined&&!(r.impianto==='nuovo'&&num(A.kgImpianto)&&A.kgImpianto>0))err(`${w}.arricchimento.kgImpianto non valido`);
    if(typeof A.lavoro!=='string'||!A.lavoro)err(`${w}.arricchimento.lavoro mancante`);
   }else{
    for(const k of ['kgPianta','kgm2','finestra','anni','lavoro'])if(A[k]!==undefined)err(`${w}.arricchimento.${k}: solo per il tipo nuovo`);
    if(A.kgImpianto!==undefined&&!(A.tipo==='nessuno'&&num(A.kgImpianto)&&A.kgImpianto>0))err(`${w}.arricchimento.kgImpianto non valido`);
   }
  }
  // ogni pianta nel lotto ha almeno un compito; la lavanda (senza posti) e il fiore negli orti no
  if(r.posti.length&&!azs.some(a=>a.pianta===r.id)&&!(r.id==='vite'||r.id==='fico'))err(`${w}: nessuna azione con pianta "${r.id}"`);
  if(obj(r.negliOrti)&&!azs.some(a=>a.extras?.includes(r.negliOrti.extra)&&a.categoria==='prevenzione'))err(`${w}: nessuna azione di prevenzione per l'extra ${r.negliOrti.extra}`);
 }
 if(Math.abs(kg1-52)>1e-9)err(`arricchimento: nel primo anno gli alberi già presenti ricevono ${kg1} kg, attesi 52 (3 olivi per 12, 2 melograni per 8)`);
 // una azione che previene una malattia di una pianta deve stare nella lista piante di quella malattia
 for(const a of azs)if(a.pianta&&PIANTE_ID.has(a.pianta))for(const m of a.previene||[]){const M=mal.find(x=>x.id===m);if(M&&!(M.piante||[]).includes(a.pianta))err(`azione ${a.id}: previene ${m} ma la malattia non nomina la pianta ${a.pianta}`)}
 // compiti sulla Xylella: parole, date e mezzi mesi
 for(const a of azs)if(/xylella|schiuma/i.test(a.testo||'')&&!ZONA.test(a.testo))err(`azione ${a.id}: il testo sulla Xylella deve cominciare con "Se l'orto è in una zona delimitata"`);
 const sp=azs.find(a=>a.id==='az-xylella-primavera');
 if(!sp)err('az-xylella-primavera mancante');
 else{
  if(sp.pianta!=='olivo'||!isArr(sp.finestra?.centro)||sp.finestra.centro[0]!==6||sp.finestra.centro[1]!==8)err('az-xylella-primavera: pianta olivo e finestra centro [6,8] (16 marzo-30 aprile)');
  for(const f of ['25 marzo','30 aprile','date 2026; 2027 da confermare'])if(!(sp.testo||'').includes(f))err(`az-xylella-primavera: nel testo manca "${f}"`);
 }
 // dati pubblici: nessun luogo, altitudine o distanza dal mare, nessun URL regionale
 const raw=fs.readFileSync(file,'utf8');
 const LUOGHI=/provincia di|comune di|dal mare|altitudine|sul livello del mare|regione\.[a-z-]+\.it/i;
 if(LUOGHI.test(raw))err(`dati pubblici: compare "${raw.match(LUOGHI)[0]}" (nessun luogo, altitudine o distanza dal mare)`);
 Object.assign(stat,{esemplari:crowns.length,chiome:crowns.filter(c=>!c.arbusto).reduce((s,c)=>s+Math.PI*c.rr**2,0),frutteto:zok.filter(z=>z.tipo==='frutteto').reduce((s,z)=>s+z.w*z.h,0),gMin,gAlb,tMin});
}
// ---- terreno: compost e letame (passo 4c)
{
 const T=D.terreno,ALL=['alberi','aromatiche','fiori'].flatMap(l=>isArr(D[l])?D[l]:[]);
 if(!obj(T)||!obj(T.regole)||!isArr(T.lavori)||!isArr(T.righe))err('terreno: servono regole, lavori e righe');
 else{
  const R=T.regole,iv=R.intervallo;
  if(!obj(iv)||!num(iv.min)||!num(iv.max)||iv.min>iv.max||iv.certezza!=='fonte'||!hasUrl(iv.fonte))err('terreno.regole.intervallo: servono min, max, certezza fonte e URL');
  for(const k of ['profondita','attesa','ritardo','letame','locale','certezza'])if(typeof R[k]!=='string'||!R[k].trim())err(`terreno.regole.${k}: testo mancante`);
  const MAT=['compost','letame-invecchiato'],MODI=['letto','buche','superficie'];
  const striscia=new Set((isArr(D.blocchi)?D.blocchi:[]).flatMap(b=>(b.striscia||[]).map(p=>p.id)));
  const bedTiles=(g,row,col)=>tiles.filter(t=>t.group===g&&t.row===row&&!t.extra&&(!col||col.includes(t.crop)));
  const righeCopre=(r,g,row,crop)=>r.gruppo===g&&isArr(r.righe)&&r.righe.includes(row)&&(!r.colture||r.colture.includes(crop));
  const sect=g=>SECS.filter(z=>ROT[z].includes(g));
  const yearsOf=(z,g)=>{const o=[];for(let y=1;y<=2*N;y++)if(ROT[z][(y-1)%N]===g)o.push(y);return o};
  const absW=(y,w)=>[(y-1)*24+w[0],(y-1)*24+w[1]];
  const primaRaccolta=(t,r)=>{const c=crops[t.crop],w=c?.cal?.[r]?.raccolta?.[t.usa?.raccolta];return isArr(w)?Math.max(w[0],periods(t)[r][0]):null};
  const chiavi=new Set(),stripUsate=new Set();
  const nuoviAlberi=new Map();
  for(const j of T.lavori){
   const w=`terreno.lavori.${j.id}`;uniq(j.id,'terreno');
   const forme=['gruppo','letti','alberi'].filter(k=>j[k]!==undefined);
   if(forme.length!==1){err(`${w}: serve una sola tra gruppo+riga, letti e alberi`);continue}
   const f=j.finestra;
   if(!obj(f)||!isArr(f.centro))err(`${w}.finestra.centro mancante`);
   else for(const r of REG)if(f[r]!==undefined)checkWin(f[r],`${w}.finestra.${r}`);
   if(!MODI.includes(j.modo))err(`${w}.modo deve essere letto|buche|superficie`);
   if(!isArr(j.materiali)||!j.materiali.length||!j.materiali.every(m=>MAT.includes(m)))err(`${w}.materiali: solo ${MAT.join(', ')}`);
   if(typeof j.perche!=='string'||!j.perche.trim())err(`${w}.perche mancante`);
   if(!CERT.includes(j.certezza))err(`${w}.certezza non valida`);
   if(j.soloAnno1!==undefined&&j.soloAnno1!==true)err(`${w}.soloAnno1 può essere solo true`);
   if(!obj(f)||!isArr(f.centro))continue;
   const win=r=>f[r]||f.centro;
   if(forme[0]==='alberi'){
    if(j.kgm2!==undefined)err(`${w}: i lavori sugli alberi usano la dose del record`);
    if(!isArr(j.alberi)||!j.alberi.length){err(`${w}.alberi vuoto`);continue}
    for(const id of j.alberi){
     const rec=ALL.find(x=>x.id===id);
     if(!rec){err(`${w}: albero "${id}" sconosciuto`);continue}
     if(nuoviAlberi.has(id))err(`${w}: "${id}" già in ${nuoviAlberi.get(id)}`);else nuoviAlberi.set(id,j.id);
     const A=rec.arricchimento;
     if(A?.tipo!=='nuovo')err(`${w}: "${id}" non ha arricchimento di tipo nuovo`);
     else{
      if(A.lavoro!==j.id)err(`${w}: "${id}" ha arricchimento.lavoro "${A.lavoro}"`);
      if(JSON.stringify(A.finestra)!==JSON.stringify(f.centro)||f.nord||f.sud)err(`${w}: la finestra deve essere uguale a quella di "${id}" in tutte le regioni`);
      if(j.materiali.includes('letame-invecchiato'))for(const r of REG){const h=rec.scheda?.cal?.[r]?.raccolta?.[0]?.[0];if(!(num(h)&&h-win(r)[1]>=8))err(`${w}: letame su "${id}" con il raccolto a meno di 8 mezzi mesi (${r})`)}
     }
    }
    continue;
   }
   if(!(num(j.kgm2)&&num(iv?.min)&&j.kgm2>=iv.min&&j.kgm2<=iv.max))err(`${w}.kgm2 fuori da ${iv?.min}-${iv?.max}`);
   if(forme[0]==='letti'){
    if(!isArr(j.letti)||!j.letti.length||j.letti.some(l=>!striscia.has(l)))err(`${w}.letti: ogni letto deve essere una striscia dei blocchi`);
    for(const l of j.letti||[]){if(stripUsate.has(l))err(`${w}: più di un lavoro sulla striscia ${l}`);stripUsate.add(l)}
    for(const p of per.filter(p=>(j.letti||[]).includes(p.id.split('-')[0])))for(const r of REG){
     const u={...p.usa,...p.usaAnno1},cal=crops[p.crop]?.cal?.[r];
     for(const k of ['semProt','semCampo','trapianto']){const x=u[k]!==undefined?cal?.[k]?.[u[k]]:null;if(isArr(x)&&win(r)[1]>=x[0])err(`${w}: il lavoro finisce dopo l'inizio dell'impianto di ${p.id} (${r}, ${k})`)}
    }
    continue;
   }
   // letto di un gruppo
   const key=`${j.gruppo}${j.riga}`;
   if(chiavi.has(key))err(`${w}: più di un lavoro sul letto ${key}`);chiavi.add(key);
   const bt=bedTiles(j.gruppo,j.riga,j.colture);
   if(!bt.length){err(`${w}: nessuna coltura nel letto ${key}`);continue}
   if(j.soloAnno1&&!T.righe.some(r=>r.tipo==='anno-prima'&&bt.every(t=>righeCopre(r,j.gruppo,j.riga,t.crop))))err(`${w}: soloAnno1 richiede una riga "anno-prima" per ${key}`);
   if(j.materiali.includes('letame-invecchiato')&&!bt.some(t=>t.crop==='patate'))err(`${w}: il letame invecchiato è ammesso solo sul letto delle patate e sugli alberi`);
   for(const z of sect(j.gruppo))for(const y of yearsOf(z,j.gruppo).filter(y=>!j.soloAnno1||y===1))for(const r of REG){
    const [a0,b0]=absW(y,win(r));let next=Infinity,nome='';
    for(let y2=0;y2<=2*N;y2++)for(const t of tiles.filter(t=>t.group===ROT[z][((y2-1)%N+N)%N]&&t.row===j.riga)){
     const [a,b]=absW(y2,periods(t)[r]);
     if(a<=b0&&b>=a0&&j.modo!=='buche')err(`${w}: letto ${z}${j.riga} occupato da ${t.id} (${r}, anno ${y})`);
     if(a>b0&&a<next){next=a;nome=t.id}
    }
    if(j.modo!=='buche'&&next!==Infinity&&next-b0-1<2)err(`${w}: meno di 2 mezzi mesi prima di ${nome} (${r}, anno ${y})`);
    if(j.materiali.includes('letame-invecchiato')&&j.modo!=='buche')for(const t of bt){const h=primaRaccolta(t,r);if(!(h!==null&&h-win(r)[1]>=8))err(`${w}: letame con il raccolto di ${t.id} a meno di 8 mezzi mesi (${r})`)}
   }
  }
  // righe senza lavoro
  T.righe.forEach((r,i)=>{
   const w=`terreno.righe[${i}]`;
   if(!['anno-prima','nessuno'].includes(r.tipo))err(`${w}.tipo deve essere anno-prima|nessuno`);
   if(typeof r.testo!=='string'||!r.testo.trim())err(`${w}.testo mancante`);
   if((r.gruppo===undefined)===(r.letti===undefined))err(`${w}: serve gruppo+righe oppure letti`);
   if(r.letti&&(!isArr(r.letti)||r.letti.some(l=>!striscia.has(l))))err(`${w}.letti: striscia sconosciuta`);
  });
  // ogni letto e ogni perenne ha un lavoro o una riga
  const lavoriDi=(t)=>T.lavori.filter(j=>j.gruppo===t.group&&j.riga===t.row&&(!j.colture||j.colture.includes(t.crop)));
  const righeDi=(t)=>T.righe.filter(r=>righeCopre(r,t.group,t.row,t.crop));
  for(const t of tiles.filter(t=>!t.extra)){
   const js=lavoriDi(t),rs=righeDi(t),perm=js.filter(j=>!j.soloAnno1);
   if(!js.length&&!rs.length)err(`terreno: ${t.id} non coperta da un lavoro o da una riga`);
   if(perm.length&&rs.length)err(`terreno: ${t.id} ha un lavoro e una riga insieme`);
   if(rs.length>1)err(`terreno: ${t.id} compare in più righe`);
  }
  for(const p of per){const l=p.id.split('-')[0];if(!T.lavori.some(j=>(j.letti||[]).includes(l))&&!T.righe.some(r=>(r.letti||[]).includes(l)))err(`terreno: ${p.id} non coperta da un lavoro o da una riga`)}
  // arricchimento delle colture = quello che dicono i lavori
  for(const [id,c] of Object.entries(crops)){
   const A=c.arricchimento,w=`colture.${id}.arricchimento`;
   if(!obj(A)){err(`${w} mancante`);continue}
   if(!['nuovo','anno-prima','nessuno'].includes(A.tipo))err(`${w}.tipo deve essere nuovo|anno-prima|nessuno`);
   if(typeof A.testo!=='string'||!A.testo.trim())err(`${w}.testo mancante`);
   if(!CERT.includes(A.certezza))err(`${w}.certezza non valida`);
   const nuovi=new Set(),ts=tiles.filter(t=>!t.extra&&t.crop===id);let anno=false,nessuno=false;
   for(const t of ts){for(const j of lavoriDi(t)){if(j.soloAnno1)anno=true;else nuovi.add(j.id)}for(const r of righeDi(t)){if(r.tipo==='anno-prima')anno=true;else nessuno=true}}
   for(const p of per.filter(p=>p.crop===id)){const l=p.id.split('-')[0];for(const j of T.lavori)if((j.letti||[]).includes(l))nuovi.add(j.id);if(T.righe.some(r=>(r.letti||[]).includes(l)))nessuno=true}
   const atteso=nuovi.size?'nuovo':anno?'anno-prima':'nessuno';
   if(A.tipo!==atteso)err(`${w}.tipo "${A.tipo}" diverso dai lavori (atteso "${atteso}")`);
   if(atteso==='nuovo'&&!nuovi.has(A.lavoro))err(`${w}.lavoro "${A.lavoro}" non è un lavoro di questa coltura`);
   if(atteso!=='nuovo'&&A.lavoro!==undefined)err(`${w}.lavoro solo per il tipo nuovo`);
  }
  // alberi, aromatiche e fiori nuovi: un lavoro ciascuno
  for(const r of ALL)if(r.arricchimento?.tipo==='nuovo'&&!nuoviAlberi.has(r.id))err(`${r.id}: arricchimento nuovo ma nessun lavoro di terreno lo elenca`);
 }
}
// ---- esito
if(errs.length){console.log(`FALLITO: ${errs.length} errori`);errs.slice(0,60).forEach(e=>console.log(' - '+e));if(errs.length>60)console.log(` ... altri ${errs.length-60}`);process.exit(1)}
console.log(`OK: ${cropIds.length} colture, ${tiles.length} tile, ${per.length} perenni, ${mal.length} malattie, ${azs.length} azioni, ${ids.size} id unici`);
console.log(`valori: fonte ${nF}, indicativo ${nI}`);
console.log(`pianta: ${stat.area.toFixed(2)} m² in ${stat.zone} zone (sentieri e viale ${stat.sentieri.toFixed(2)}), ${stat.letti} letti e ${stat.strisce} strisce (${stat.areaLetti.toFixed(1)} m² a rotazione), ${stat.esemplari} esemplari, chiome ${stat.chiome.toFixed(1)} su ${stat.frutteto.toFixed(1)} m², distanza minima fra chiome ${stat.gMin.toFixed(3)} (alberi ${stat.gAlb.toFixed(3)}), tronco più vicino ${stat.tMin.toFixed(2)} m`);
