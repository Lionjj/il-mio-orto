#!/usr/bin/env node
// node prova-continuita.mjs                  -> prove di continuita-v2.json (esce 0 solo se tutto è a posto)
// node prova-continuita.mjs --senza-motore   -> salta valida-orto.mjs e prova-motore.mjs sulla copia unita
// node prova-continuita.mjs --unisci FILE    -> scrive continuita-v2.json dentro FILE (orto-dati.json), sul posto
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const QUI = path.dirname(fileURLToPath(import.meta.url));
const leggi = (f) => fs.readFileSync(path.join(QUI, f), 'utf8');
const ORIGINALI = ['orto-dati.json', 'orto-motore.js', 'valida-orto.mjs', 'prova-motore.mjs', 'continuita-v2.json'];

const NEW = JSON.parse(leggi('continuita-v2.json'));
const DATI = JSON.parse(leggi('orto-dati.json'));
const RICERCA = leggi('maturazione-orto.md');
const PIANO = leggi('piano-orto.md');

// ---------- utilità ----------
const norm = (s) => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’‘`]/g, "'");
const R = norm(RICERCA);
const PIANO_N = norm(PIANO);
const MESI = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
const meseDi = (i) => ((((i - 1) % 24) + 24) % 24 >> 1) + 1; // mezzo mese 1-24 -> mese 1-12
const mesiFin = (w) => { const s = new Set(); for (let i = w[0]; i <= w[1]; i++) s.add(meseDi(i)); return s; };
const mesiIntervallo = (a, b) => { const s = new Set(); let m = a; for (let k = 0; k < 12; k++) { s.add(m); if (m === b) break; m = (m % 12) + 1; } return s; };
const dentro = (w, p) => [-24, 0, 24].some((k) => w[0] >= p[0] + k && w[1] <= p[1] + k);

// URL ammessi: ricostruiti dalla sezione "Source key" della ricerca
function urlAmmessi() {
  const set = new Set();
  const righe = RICERCA.split('\n');
  const OC = 'https://www.ortodacoltivare.it';
  let OM = '', CC = '', giDir = '';
  for (const r of righe) {
    if (/^- OM = /.test(r)) OM = r.match(/`(https:[^`]+)`/)[1];
    if (/^- CC = /.test(r)) CC = r.match(/`(https:[^`]+)`/)[1];
  }
  for (const r of righe) {
    const toks = [...r.matchAll(/`([^`]+)`/g)].map((m) => m[1]);
    if (/^- OC pages:/.test(r)) toks.forEach((t) => t.startsWith('/') && set.add(OC + t));
    else if (/^- OM = /.test(r)) toks.slice(1).forEach((t) => set.add(OM + t));
    else if (/^- CC = /.test(r)) toks.slice(1).forEach((t) => set.add(CC + t));
    else if (/^- GI = /.test(r)) {
      toks.forEach((t) => { if (t.startsWith('https:')) { set.add(t); if (!giDir) giDir = t.replace(/[^/]+$/, ''); } });
      toks.forEach((t) => t.startsWith('.../') && set.add(giDir + t.slice(4)));
    } else toks.forEach((t) => t.startsWith('https:') && set.add(t));
  }
  return set;
}
const URL_OK = urlAmmessi();

// nomi di cultivar del piano (sezione 4), per le varietà "daPiano"
const COLTIVAR_PIANO = new Set();
for (const r of PIANO.split('\n')) {
  const c = r.split('|').map((x) => x.trim());
  if (c.length > 8 && /^[a-z-]+$/.test(c[1] || '') && c[4]) c[4].split(';').forEach((n) => COLTIVAR_PIANO.add(norm(n.replace(/\(.*?\)/g, '').trim())));
}
const SOLO_SNIPPET = new Set(['lingua di fuoco', 'agata', 'desiree']); // nella ricerca solo come "snippet only"

// ---------- finestre del piano per coltura ----------
function finestrePiano(id, anno1) {
  const c = DATI.crops[id];
  const out = [];
  const usi = [...DATI.tiles.filter((t) => t.crop === id), ...DATI.perennials.filter((p) => p.crop === id)];
  for (const t of usi) {
    const usa = anno1 ? t.usaAnno1 : t.usa;
    if (!usa) continue;
    for (const k of ['semProt', 'semCampo', 'trapianto']) if (usa[k] != null && c.cal.centro[k][usa[k]]) out.push(c.cal.centro[k][usa[k]]);
    if (!anno1 && t.turni) t.turni.forEach((u) => u.avvio.centro && out.push(u.avvio.centro));
  }
  return out;
}
const raccolteTutte = (id) => Object.values(DATI.crops[id].cal).flatMap((r) => r.raccolta);
const tutteFinestre = (id) => Object.values(DATI.crops[id].cal).flatMap((r) => [...r.semProt, ...r.semCampo, ...r.trapianto, ...r.raccolta]);

// ---------- mesi nel testo ----------
const RE_MESE = '(' + MESI.join('|') + ')';
function mesiDiClausola(cl) {
  const t = norm(cl);
  const s = new Set();
  let resto = t;
  const reRange = new RegExp(RE_MESE + '\\s*(?:-|\\s+a\\s+|\\s+ad\\s+)\\s*' + RE_MESE, 'g');
  for (const m of t.matchAll(reRange)) mesiIntervallo(MESI.indexOf(m[1]) + 1, MESI.indexOf(m[2]) + 1).forEach((x) => s.add(x));
  resto = t.replace(reRange, ' ');
  for (const m of resto.matchAll(new RegExp(RE_MESE, 'g'))) s.add(MESI.indexOf(m[1]) + 1);
  return s;
}
const VERBI_SEMINA = /\b(semin\w*|semina\w*|trapiant\w*|piantat\w*|semenzaio)\b|^\s*(e\s+)?pianta\b/;
const VERBI_RACCOLTA = /\b(raccogli\w*|raccolg\w*|raccolt\w*|tagli\w*|taglia\b|cogli\b|scava\b|mangia\b|produc\w*|produzione)\b/;

// ---------- le prove (funzione pura: ritorna la lista degli errori) ----------
function prove(NEW_, DATI_ = DATI) {
  const err = [];
  const e = (m) => err.push(m);
  const ids = Object.keys(NEW_);
  const attesi = Object.keys(DATI_.crops);
  if (ids.length !== 42) e(`attesi 42 id, trovati ${ids.length}`);
  for (const i of attesi) if (!NEW_[i]) e(`id mancante: ${i}`);
  for (const i of ids) if (!DATI_.crops[i]) e(`id sconosciuto: ${i}`);

  const KEYS = ['tipo', 'testo', 'varieta', 'conserva', 'giri', 'certezza', 'fonte'];
  const VKEYS = ['nome', 'ciclo', 'certezza', 'cicloNoto', 'nota', 'raccolta', 'fuoriPiano', 'daPiano'];
  const GKEYS = ['tipo', 'quando', 'raccolta', 'fuoriPiano', 'soloAnno1', 'nota'];
  const finOk = (w) => Array.isArray(w) && w.length === 2 && Number.isInteger(w[0]) && Number.isInteger(w[1]) && w[0] >= 1 && w[0] <= 24 && w[1] >= w[0] && w[1] <= Math.min(48, w[0] + 23);

  for (const id of ids) {
    const k = NEW_[id];
    if (!DATI_.crops[id]) continue;
    const w = id;
    // forma
    for (const x of Object.keys(k)) if (!KEYS.includes(x)) e(`${w}: campo non previsto "${x}"`);
    if (!['turni', 'varieta', 'taglio', 'conserva', 'unico'].includes(k.tipo)) e(`${w}: tipo non valido`);
    if (typeof k.testo !== 'string' || k.testo.trim().length < 20) e(`${w}: testo troppo corto`);
    if (!Array.isArray(k.varieta)) e(`${w}: varieta non è una lista`);
    if (!['fonte', 'indicativo'].includes(k.certezza)) e(`${w}: certezza non valida`);
    if (k.tipo === 'conserva' && !k.conserva) e(`${w}: tipo conserva senza conserva`);
    if (k.conserva && !(typeof k.conserva.come === 'string' && Array.isArray(k.conserva.mesi) && k.conserva.mesi.length === 2 && k.conserva.mesi.every((m) => Number.isInteger(m) && m >= 1 && m <= 12))) e(`${w}: conserva non valido`);
    // fonti
    const fonti = [].concat(k.fonte ?? []);
    if (k.certezza === 'fonte' && !fonti.length) e(`${w}: record "fonte" senza URL`);
    for (const u of fonti) if (!URL_OK.has(u)) e(`${w}: URL non presente nella ricerca: ${u}`);
    // frasi: 1-3
    const frasi = k.testo.trim().split(/(?<=[.!?])\s+(?=[A-ZÀ-Ý])/);
    if (frasi.length < 1 || frasi.length > 3) e(`${w}: ${frasi.length} frasi (devono essere 1-3)`);
    // varietà
    for (const v of k.varieta || []) {
      for (const x of Object.keys(v)) if (!VKEYS.includes(x)) e(`${w}: varietà "${v.nome}" campo non previsto "${x}"`);
      if (!v.nome || !['precoce', 'medio', 'tardivo'].includes(v.ciclo)) e(`${w}: varietà non valida ${JSON.stringify(v.nome)}`);
      if (!['fonte', 'indicativo'].includes(v.certezza)) e(`${w}: varietà "${v.nome}" senza certezza`);
      if (v.raccolta && !finOk(v.raccolta)) e(`${w}: varietà "${v.nome}" raccolta non valida`);
      const n = norm(v.nome);
      const inRicerca = n.length > 3 && R.includes(n);
      if (inRicerca) {
        if (v.daPiano) e(`${w}: "${v.nome}" è nella ricerca ma segnata daPiano`);
        if (SOLO_SNIPPET.has(n) && v.certezza !== 'indicativo') e(`${w}: "${v.nome}" è solo snippet nella ricerca, deve essere indicativo`);
      } else {
        if (!COLTIVAR_PIANO.has(n)) e(`${w}: varietà "${v.nome}" non è nella ricerca né nel piano`);
        else if (!(v.daPiano === true && v.certezza === 'indicativo')) e(`${w}: varietà del piano "${v.nome}" deve avere daPiano:true e certezza indicativo`);
      }
      if (v.cicloNoto === false && v.ciclo !== 'medio') e(`${w}: "${v.nome}" cicloNoto:false richiede ciclo "medio"`);
    }
    // giri: ogni semina/trapianto non coperto da un tile è fuoriPiano
    const piano = finestrePiano(id, false), piano1 = finestrePiano(id, true);
    const giri = k.giri || [];
    for (const g of giri) {
      for (const x of Object.keys(g)) if (!GKEYS.includes(x)) e(`${w}: giro campo non previsto "${x}"`);
      if (!['semina', 'trapianto'].includes(g.tipo) || !finOk(g.quando)) { e(`${w}: giro non valido ${JSON.stringify(g)}`); continue; }
      if (g.raccolta && !finOk(g.raccolta)) e(`${w}: giro raccolta non valida`);
      const coperto = g.soloAnno1 ? piano1.some((p) => dentro(g.quando, p)) : piano.some((p) => dentro(g.quando, p));
      if (g.soloAnno1 && !coperto) e(`${w}: giro soloAnno1 ${g.quando} non coperto da usaAnno1`);
      if (coperto && g.fuoriPiano) e(`${w}: giro ${g.quando} è coperto da un tile ma segnato fuoriPiano`);
      if (!coperto && !g.fuoriPiano) e(`${w}: giro ${g.quando} non coperto da alcun tile e non segnato fuoriPiano`);
    }
    if ((giri.some((g) => g.fuoriPiano) || (k.varieta || []).some((v) => v.fuoriPiano)) && !/in alternativa|fuori piano/i.test(k.testo)) e(`${w}: c'è del fuoriPiano ma il testo non dice "in alternativa"/"fuori piano"`);
    // mesi del testo
    const raccolta = new Set();
    raccolteTutte(id).forEach((x) => mesiFin(x).forEach((m) => raccolta.add(m)));
    giri.forEach((g) => g.raccolta && mesiFin(g.raccolta).forEach((m) => raccolta.add(m)));
    (k.varieta || []).forEach((v) => v.raccolta && mesiFin(v.raccolta).forEach((m) => raccolta.add(m)));
    if (k.conserva) mesiIntervallo(k.conserva.mesi[0], k.conserva.mesi[1]).forEach((m) => raccolta.add(m));
    const semina = new Set();
    giri.forEach((g) => mesiFin(g.quando).forEach((m) => semina.add(m)));
    const qualsiasi = new Set([...raccolta, ...semina]);
    tutteFinestre(id).forEach((x) => mesiFin(x).forEach((m) => qualsiasi.add(m)));
    for (const cl of k.testo.split(/[.;:,()]/)) {
      const ms = mesiDiClausola(cl);
      if (!ms.size) continue;
      const s = VERBI_SEMINA.test(norm(cl)), h = VERBI_RACCOLTA.test(norm(cl));
      for (const m of ms) {
        const ok = s || h ? (s && semina.has(m)) || (h && raccolta.has(m)) : qualsiasi.has(m);
        if (!ok) e(`${w}: "${MESI[m - 1]}" nella clausola "${cl.trim()}" non concorda con ${s && h ? 'semine/raccolte' : s ? 'le semine dichiarate (giri)' : h ? 'le finestre di raccolta' : 'nessuna finestra'}`);
      }
    }
    // coerenza interna: il testo non deve dire "un solo raccolto" se ci sono più giri di raccolta
    if (/\bun solo raccolto\b/i.test(k.testo) && giri.some((g) => g.raccolta && !g.fuoriPiano)) e(`${w}: "un solo raccolto" ma ci sono giri con raccolta nel piano`);
  }
  return err;
}

// ---------- esecuzione ----------
if (process.argv.includes('--unisci')) {
  const f = process.argv[process.argv.indexOf('--unisci') + 1];
  if (!f || !fs.existsSync(f)) { console.log('uso: --unisci percorso/orto-dati.json'); process.exit(2); }
  const err = prove(NEW);
  if (err.length) { err.slice(0, 20).forEach((x) => console.log('ERRORE: ' + x)); process.exit(1); }
  const d = JSON.parse(fs.readFileSync(f, 'utf8'));
  for (const id of Object.keys(NEW)) d.crops[id].continuita = NEW[id];
  fs.writeFileSync(f, JSON.stringify(d, null, 1) + '\n');
  console.log(`unito in ${f}: ${Object.keys(NEW).length} colture`);
  process.exit(0);
}

let fallite = 0, n = 0;
const ok = (c, m) => { n++; if (!c) { fallite++; console.log('FALLITO: ' + m); } };

const base = prove(NEW);
base.slice(0, 40).forEach((x) => console.log('ERRORE: ' + x));
ok(base.length === 0, `${base.length} errori nelle prove sul file`);

// rotture volute: ogni difetto deve essere preso dalle prove
const clona = () => JSON.parse(JSON.stringify(NEW));
const rotture = [
  ['varietà inventata', (d) => { d.fave.varieta.push({ nome: 'Zorbaxia', ciclo: 'medio', certezza: 'fonte' }); }],
  ['record "fonte" senza URL', (d) => { d.piselli.fonte = []; }],
  ['URL non della ricerca', (d) => { d.rucola.fonte = ['https://example.org/rucola']; }],
  ['semina fuori piano non segnata', (d) => { delete d.rucola.giri[1].fuoriPiano; }],
  ['semina nel piano segnata fuoriPiano', (d) => { d.spinaci.giri[0].fuoriPiano = true; }],
  ['mese del testo fuori dalla raccolta', (d) => { d.pomodori.testo = d.pomodori.testo.replace('da agosto a settembre', 'da gennaio a febbraio'); }],
  ['semina nel testo senza giro', (d) => { d.carote.testo = d.carote.testo.replace('Semina a marzo-aprile', 'Semina a dicembre'); }],
  ['id mancante', (d) => { delete d.menta; }],
  ['snippet dato come fonte', (d) => { d.patate.varieta.find((v) => v.nome === 'Agata').certezza = 'fonte'; }],
  ['cultivar del piano senza flag', (d) => { d.piselli.varieta.push({ nome: 'Telefono', ciclo: 'medio', cicloNoto: false, certezza: 'fonte' }); }],
  ['troppe frasi', (d) => { d.menta.testo += ' Una. Due. Tre.'; }]
];
for (const [nome, f] of rotture) {
  const d = clona(); f(d);
  ok(prove(d).length > 0, `rottura non vista dalle prove: ${nome}`);
}
console.log(`prove sul file: ${base.length ? 'ERRORI' : 'ok'}; rotture volute prese: ${rotture.filter(([, f]) => { const d = clona(); f(d); return prove(d).length > 0; }).length}/${rotture.length}`);

// copia unita in una cartella temporanea: validatore e prove del motore, senza toccare gli originali
const hash = (f) => crypto.createHash('sha256').update(fs.readFileSync(path.join(QUI, f))).digest('hex');
const prima = Object.fromEntries(ORIGINALI.map((f) => [f, hash(f)]));
if (!process.argv.includes('--senza-motore') && base.length === 0) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'continuita-'));
  try {
    for (const f of ['orto-dati.json', 'orto-motore.js', 'valida-orto.mjs', 'prova-motore.mjs', 'dati-prova.mjs']) fs.copyFileSync(path.join(QUI, f), path.join(tmp, f));
    const un = spawnSync(process.execPath, [fileURLToPath(import.meta.url), '--unisci', path.join(tmp, 'orto-dati.json')], { encoding: 'utf8' });
    ok(un.status === 0, 'unione nella copia temporanea fallita: ' + un.stdout + un.stderr);
    const va = spawnSync(process.execPath, [path.join(tmp, 'valida-orto.mjs'), path.join(tmp, 'orto-dati.json')], { encoding: 'utf8', timeout: 120000 });
    console.log('valida-orto.mjs (copia unita): ' + (va.stdout.trim().split('\n').slice(-1)[0] || va.stderr.trim()));
    ok(va.status === 0, 'valida-orto.mjs fallito sulla copia unita: ' + va.stdout.slice(0, 600));
    const pm = spawnSync(process.execPath, [path.join(tmp, 'prova-motore.mjs')], { encoding: 'utf8', timeout: 540000, env: { ...process.env, COMPITI_V1: path.join(QUI, '..', 'prove', 'compiti-v1.json') } });
    console.log('prova-motore.mjs (copia unita): ' + pm.stdout.trim().split('\n').filter(Boolean).slice(-3).join(' | '));
    ok(pm.status === 0, 'prova-motore.mjs fallito sulla copia unita: ' + (pm.stdout + pm.stderr).slice(0, 600));
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  const dopo = Object.fromEntries(ORIGINALI.map((f) => [f, hash(f)]));
  ok(ORIGINALI.every((f) => prima[f] === dopo[f]), 'un file originale è cambiato durante le prove');
}
console.log(fallite ? `${fallite} falliti su ${n}` : `OK ${n} verifiche`);
process.exit(fallite ? 1 : 0);
