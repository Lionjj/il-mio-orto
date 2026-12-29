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
const CROP30=['fagioli','ceci','fave','lenticchie','piselli','arachidi','peperoni','peperoncini','pomodori','melanzane','patate','spinaci','bietola','lattuga','rucola','carote','cipolle','aglio','patate-dolci','meloni','zucche','fragole','carciofi','topinambur','asparagi','basilico','menta','prezzemolo','finocchi','sedano'];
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
if(cropIds.length!==30)err(`colture: attese 30, trovate ${cropIds.length}`);
for(const c of CROP30)if(!crops[c])err(`coltura mancante: ${c}`);
for(const c of cropIds)if(!CROP30.includes(c))err(`coltura non prevista: ${c}`);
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
 if(!/^[LSR][123]-[a-z-]+$/.test(t.id||''))err(`${w}: id non valido`);
 else if(t.id[0]!==t.group||+t.id[1]!==t.row)err(`${w}: id incoerente con group/row`);
 for(const k of ['x','y','w','h'])if(typeof t[k]!=='number'||t[k]<0)err(`${w}.${k} non valido`);
 if(t.x+t.w>3.0001||t.y+t.h>0.9001)err(`${w}: esce dal letto 3.0 x 0.9`);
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
 if(!/^P[1-5]-[a-z-]+$/.test(p.id||''))err(`${w}: id non valido`);
 checkUsa({crop:p.crop,extra:false},p.usa,w,null);
 if(p.usaAnno1)checkUsa({crop:p.crop},{...p.usa,...p.usaAnno1},w+' usaAnno1',null);
 if(!isInt(p.primoRaccolto)||p.primoRaccolto<1)err(`${w}.primoRaccolto non valido`);
 if(!CERT.includes(p.primoRaccoltoCertezza))err(`${w}.primoRaccoltoCertezza non valida`);else cnt(p.primoRaccoltoCertezza);
}
// ogni coltura ha un tile o un perenne
for(const c of CROP30){if(!tiles.some(t=>t.crop===c&&!t.extra)&&!per.some(p=>p.crop===c))err(`coltura ${c} senza tile né perenne`)}
// ---- sovrapposizioni nel ciclo triennale (anni 1..6 = due cicli: copre il riavvio)
const ROT={A:['L','S','R'],B:['S','R','L'],C:['R','L','S']};
const STAFF_MAX=4;
for(const r of REG){
 const beds=new Map();
 for(const sec of Object.keys(ROT))for(let y=1;y<=6;y++){
  const g=ROT[sec][(y-1)%3];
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
 for(const p of m.piante||[])if(!piante.includes(p))err(`${w}: pianta "${p}" inesistente`);
 if(!(m.colture?.length||m.piante?.length))err(`${w}: né colture né piante`);
 if(!obj(m.rischio)||!m.rischio.centro)err(`${w}: rischio.centro mancante`);else for(const r of REG)if(m.rischio[r]!==undefined)checkWin(m.rischio[r],`${w}.rischio.${r}`);
 if(!CERT.includes(m.certezza))err(`${w}: certezza non valida`);else cnt(m.certezza);
 if(m.certezza==='fonte'&&!hasUrl(m.fonte))err(`${w}: "fonte" senza URL`);
 if(m.fonte!==undefined&&!hasUrl(m.fonte))err(`${w}.fonte: URL non valido`);
 noDose(m,w);
}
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
 if(a.pianta!==undefined&&!piante.includes(a.pianta))err(`${w}: pianta "${a.pianta}" inesistente`);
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
}
for(const m of mal)if(!prevented.has(m.id))err(`malattia ${m.id}: nessuna azione la previene`);
// copertura: ogni coltura ha una malattia o un'azione di prevenzione
for(const c of CROP30){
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
// ---- esito
if(errs.length){console.log(`FALLITO: ${errs.length} errori`);errs.slice(0,60).forEach(e=>console.log(' - '+e));if(errs.length>60)console.log(` ... altri ${errs.length-60}`);process.exit(1)}
console.log(`OK: ${cropIds.length} colture, ${tiles.length} tile, ${per.length} perenni, ${mal.length} malattie, ${azs.length} azioni, ${ids.size} id unici`);
console.log(`valori: fonte ${nF}, indicativo ${nI}`);
