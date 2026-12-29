// Rompe una regola alla volta in una copia e verifica che valida-orto.mjs fallisca con il messaggio atteso.
import fs from 'fs';import {spawnSync} from 'child_process';import path from 'path';import {fileURLToPath} from 'url';
const dir=path.dirname(fileURLToPath(import.meta.url));
const base=JSON.parse(fs.readFileSync(path.join(dir,'orto-dati.json'),'utf8'));
const tmp=fs.mkdtempSync(path.join(dir,'mut-'));
const M=[
['finestra fuori limiti',d=>{d.crops.fave.cal.centro.raccolta[0]=[25,26]},/finestra non valida/],
['finestra b troppo lunga',d=>{d.crops.fave.cal.centro.raccolta[0]=[3,30]},/finestra non valida/],
['indice usa non risolto',d=>{d.tiles.find(t=>t.id==='L1-fave').usa.semCampo=5},/non si risolve/],
['tile sovrapposto nel tempo',d=>{d.tiles.find(t=>t.id==='S3-patate').to=18},/sovrapposizione: /],
['staffetta tolta',d=>{delete d.tiles.find(t=>t.id==='L1-zucche').staffetta;},/sovrapposizione: /],
['fonte senza URL',d=>{delete d.crops.fave.fonte},/senza URL/],
['id duplicato',d=>{d.azioni[1].id=d.azioni[0].id},/id duplicato/],
['giorni mancanti',d=>{delete d.crops.aglio.giorni},/giorni mancante/],
['continuita mancante',d=>{delete d.crops.aglio.continuita},/continuita mancante/],
['dosaggio nel prodotto',d=>{d.azioni.find(a=>a.prodotto).prodotto.nota='usa 5 g/l'},/dosaggio/],
['previene inesistente',d=>{d.azioni.find(a=>a.previene).previene.push('m-non-esiste')},/inesistente/],
['coltura senza prevenzione',d=>{for(const m of d.malattie)m.colture=m.colture.filter(c=>c!=='basilico');for(const a of d.azioni)if(a.colture)a.colture=a.colture.filter(c=>c!=='basilico')},/basilico: nessuna/],
['vite senza prevenzione primaverile',d=>{d.azioni=d.azioni.filter(a=>!(a.pianta==='vite'&&a.categoria==='prevenzione'))},/vite: serve/],
['coltura mancante (29)',d=>{delete d.crops.menta},/attese 30/],
['malattia senza azione',d=>{d.azioni.forEach(a=>{if(a.previene)a.previene=a.previene.filter(x=>x!=='m-afidi')})},/m-afidi: nessuna azione/],
['azione con "Tratta"',d=>{d.azioni[0].testo='Tratta le piante.'},/Tratta/],
['semina in azione manuale',d=>{d.azioni[0].testo='Semina le carote.'},/semina, trapianto/],
['rame oltre la regola (dose)',d=>{d.azioni.find(a=>a.prodotto).prodotto.nota='Usa 30 kg/ha'},/dosaggio/]
];
let bad=0;
for(const [nome,f,re] of M){
 const d=structuredClone(base);f(d);const p=path.join(tmp,'m.json');fs.writeFileSync(p,JSON.stringify(d));
 const r=spawnSync('node',[path.join(dir,'valida-orto.mjs'),p],{encoding:'utf8'});
 const ok=r.status===1&&re.test(r.stdout);if(!ok)bad++;
 console.log((ok?'CATTURATA ':'NON CATTURATA ')+nome);
}
fs.rmSync(tmp,{recursive:true});
console.log(bad?`${bad} mutazioni sfuggite`:`tutte ${M.length} le mutazioni catturate`);process.exit(bad?1:0);
