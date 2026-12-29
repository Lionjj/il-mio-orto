// Reinietta orto-dati.json e orto-motore.js nella pagina, tra i marcatori <!--DATI:INIZIO/FINE--> e <!--MOTORE:INIZIO/FINE-->.
// Uso: node unisci.mjs [pagina.html] [orto-dati.json] [orto-motore.js]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const qui = path.dirname(fileURLToPath(import.meta.url));
const pagina = process.argv[2] || path.join(qui, '..', 'index.html');
const dati = process.argv[3] || path.join(qui, 'orto-dati.json');
const motore = process.argv[4] || path.join(qui, 'orto-motore.js');

function fine(msg) { console.error('unisci: ' + msg); process.exit(1); }
function sostituisci(html, nome, corpo) {
  const a = `<!--${nome}:INIZIO-->`, b = `<!--${nome}:FINE-->`;
  const i = html.indexOf(a), j = html.indexOf(b);
  if (i < 0 || j < 0 || html.indexOf(a, i + 1) >= 0 || html.indexOf(b, j + 1) >= 0 || j < i) fine(`marcatori ${nome} mancanti, doppi o in ordine sbagliato`);
  return html.slice(0, i + a.length) + '\n<script>' + corpo + '</script>\n' + html.slice(j);
}

let json;
try { json = JSON.stringify(JSON.parse(fs.readFileSync(dati, 'utf8'))); } catch (e) { fine('orto-dati.json non valido: ' + e.message); }
// </script e <!-- chiuderebbero o altererebbero l'elemento: tutti i "<" diventano < (stesso valore per JSON.parse e per il JS)
const LS = String.fromCharCode(0x2028), PS = String.fromCharCode(0x2029);
const datiJs = 'window.ORTO_DATI=' + json.replace(/</g, '\\u003c').split(LS).join('\\u2028').split(PS).join('\\u2029') + ';';
const src = fs.readFileSync(motore, 'utf8');
if (/<\/script|<!--/i.test(src)) fine('il motore contiene </script o <!--');

let html = fs.readFileSync(pagina, 'utf8');
html = sostituisci(html, 'DATI', datiJs);
html = sostituisci(html, 'MOTORE', '\n' + src + '\n');
const tmp = pagina + '.tmp-' + process.pid;
fs.writeFileSync(tmp, html);
fs.renameSync(tmp, pagina);
console.log(`unisci: ok (${json.length} byte di dati, ${src.length} di motore) -> ${pagina}`);
