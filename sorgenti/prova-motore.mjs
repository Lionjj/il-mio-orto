// node prova-motore.mjs  -> prove del motore + 8 rotture volute (devono far fallire le prove). Esce 0 solo se tutto è come previsto.
// node prova-motore.mjs --suite  -> solo le prove (usato per le rotture; MOTORE=percorso sceglie il file da provare)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { treBlocchi } from './dati-prova.mjs';

const QUI = path.dirname(fileURLToPath(import.meta.url));
const MOTORE = process.env.MOTORE || path.join(QUI, 'orto-motore.js');
const DATI_REALI = JSON.parse(fs.readFileSync(process.env.DATI || path.join(QUI, 'orto-dati.json'), 'utf8')); // DATI=percorso: prova un'altra copia dei dati
const clona = (x) => JSON.parse(JSON.stringify(x));
// Le prove 1-10 riguardano la forma di prima: un blocco, settori A B C, gruppi L S R, 3 anni, dy 0 (come nel file congelato).
// La ricavano dai dati reali togliendo solo i gruppi N U K Z Y, gli altri blocchi e lo spostamento del blocco; non aggiunge nulla.
// I dati reali a 3 blocchi e 4 anni sono provati per intero nella sezione 11.
function vecchio(d) {
  const v = clona(d), b = v.blocchi[0], GR = ['L', 'S', 'R'];
  v.blocchi = [b];
  b.dx = 0; b.dy = 0;
  b.settori = Object.fromEntries(Object.entries(b.settori).filter(([z]) => ['A', 'B', 'C'].includes(z)));
  b.rotazione = Object.fromEntries(Object.keys(b.settori).map((z) => [z, b.rotazione[z].filter((g) => GR.includes(g))]));
  v.tiles = v.tiles.filter((t) => GR.includes(t.group));
  return v;
}
const DATI = vecchio(DATI_REALI);
// id dei compiti di prima che geometria e ciclo passassero nei dati (2027-2030, 3 regioni): i segni salvati dall'utente li usano
const FISSO = JSON.parse(fs.readFileSync(process.env.COMPITI_V1 || path.join(QUI, '..', 'prove', 'compiti-v1.json'), 'utf8'));

// Dal passo 4c le piante "nuove" restano spente finché lo stato non le segna piantate. Le prove vecchie girano con tutte accese;
// chi prova proprio l'interruttore chiede {senzaPiante: true}.
const PRIMA = { anno: 2026, q: 1 }; // messa a dimora prima di ogni finestra del piano: nessun compito tagliato
const idPiante = (d) => [...new Set(['alberi', 'aromatiche', 'fiori', 'piante'].flatMap((l) => (d[l] || []).map((x) => x.id)))];
function carica(dati, { senzaPiante = false } = {}) {
  const win = { ORTO_DATI: clona(dati) };
  vm.runInNewContext(fs.readFileSync(MOTORE, 'utf8'), { window: win }, { filename: MOTORE });
  if (!senzaPiante) win.ORTO.imposta({ piantate: Object.fromEntries(idPiante(dati).map((i) => [i, PRIMA])) });
  return win;
}

function suite() {
  const falliti = []; let n = 0;
  const ok = (cond, msg) => { n++; if (!cond) falliti.push(msg); };
  const uguali = (a, b, msg) => ok(JSON.stringify(a) === JSON.stringify(b), `${msg}: ${JSON.stringify(a)} != ${JSON.stringify(b)}`);
  const win = carica(DATI), O = win.ORTO;
  const REG = ['nord', 'centro', 'sud'], ANNI = [2027, 2028, 2029];
  const AV = 'Solo se serve. Usa esclusivamente un prodotto autorizzato in Italia per uso non professionale, per questa coltura e questa malattia. Dosi, numero di trattamenti e protezioni: segui l\'etichetta. Mai durante la fioritura o con api in volo, nemmeno sulle erbe fiorite vicine. Prima di raccogliere rispetta i giorni di carenza indicati in etichetta.';

  // indipendente dal motore: mesi coperti da una finestra [a,b] (a<=b<=48), 1..12
  const mesiFin = (a, b) => { const s = new Set(); for (let h = a; h <= b; h++) s.add((Math.ceil((((h - 1) % 24) + 1) / 2))); return s; };

  ok(typeof win.compiti === 'function' && win.compiti === O.compiti, 'window.compiti esposto');
  ok(win.ORTO && win.ORTOMOTORE, 'window.ORTO e ORTOMOTORE esposti');

  // 1. 12 mesi x 3 anni x 3 regioni: niente id doppi, nessun mese vuoto
  for (const r of REG) for (const y of ANNI) for (let m = 1; m <= 12; m++) {
    const c = win.compiti(y, m, r);
    ok(c.length > 0, `mese vuoto ${r} ${y}-${m}`);
    const ids = c.map((t) => t.id);
    ok(new Set(ids).size === ids.length, `id doppi ${r} ${y}-${m}`);
  }

  // 2. raccolto fagioli, potatura fico, semina fave: ognuno in un mese consentito dai dati
  {
    const cr = DATI.crops, tl = (id) => DATI.tiles.find((t) => t.id === id);
    const fagioliOk = mesiFin(...[Math.max(cr.fagioli.cal.centro.raccolta[0][0], tl('L3-fagioli').from), Math.min(cr.fagioli.cal.centro.raccolta[0][1], tl('L3-fagioli').to)]);
    const t1 = [];
    for (let m = 1; m <= 12; m++) win.compiti(2028, m, 'centro').filter((t) => t.id.startsWith('2028:L3-fagioli:raccolta:')).forEach((t) => t1.push(+t.id.slice(-2)));
    ok(t1.length >= 3, 'fagioli: almeno 3 mesi di raccolto');
    ok(t1.every((m) => fagioliOk.has(m)), 'fagioli: raccolta fuori mese consentito ' + t1);
    ok([...fagioliOk].every((m) => t1.includes(m)), 'fagioli: manca un mese di raccolto');
    const fico = DATI.azioni.find((a) => a.id === 'az-fico-potatura').finestra.centro;
    const mf = []; for (let m = 1; m <= 12; m++) if (win.compiti(2028, m, 'centro').some((t) => t.azione === 'az-fico-potatura')) mf.push(m);
    uguali(mf, [...mesiFin(...fico)].sort((a, b) => a - b), 'fico potatura mesi');
    const fv = DATI.crops.fave.cal.centro.semCampo[0]; // [21,22] = novembre
    const mv = []; for (let m = 1; m <= 12; m++) if (win.compiti(2027, m, 'centro').some((t) => t.id === '2028:L1-fave:semina')) mv.push(m);
    uguali(mv, [...mesiFin(...fv)].sort((a, b) => a - b), 'fave semina mesi (Centro, stagione 2028 vista nel 2027)');
    ok(win.compiti(2027, 11, 'centro').find((t) => t.id === '2028:L1-fave:semina')?.nota === 'per il piano dell\'anno prossimo', 'nota anno prossimo');
  }

  // 3. letti delle fave in autunno
  const fave = (y, m, r) => win.compiti(y, m, r).filter((t) => /:L1-fave:semina$/.test(t.id));
  uguali(fave(2027, 11, 'centro').map((t) => [t.id, t.letto]), [['2028:L1-fave:semina', 'C1']], 'Centro nov 2027');
  uguali(fave(2028, 11, 'centro').map((t) => [t.id, t.letto]), [['2029:L1-fave:semina', 'B1']], 'Centro nov 2028');
  uguali(fave(2029, 11, 'centro').map((t) => t.letto), ['A1'], 'Centro nov 2029 (ciclo chiuso)');
  for (const y of ANNI) uguali(fave(y, 11, 'nord'), [], `Nord nov ${y} senza fave`);
  // anno 1: fave a fine inverno, letto del piano anno 1 (L in A)
  uguali(win.compiti(2027, 2, 'centro').filter((t) => /:L1-fave:semina$/.test(t.id)).map((t) => [t.id, t.letto]), [['2027:L1-fave:semina', 'A1']], 'anno 1 fave febbraio');
  // dove sta in terreno
  const dec27 = O.nelTerreno(2027, 12, 'centro').filter((t) => t.perAnnoProssimo).map((t) => t.id + '@' + t.letto).sort();
  uguali(dec27, ['L1-fave@C1', 'L1-piselli@C1', 'R3-aglio@B3'], 'in terreno a dicembre 2027 per l\'anno dopo');
  uguali(O.nelTerreno(2027, 12, 'nord').filter((t) => t.perAnnoProssimo), [], 'Nord nessuna semina autunnale nel piano');
  const feb28 = O.nelTerreno(2028, 2, 'centro');
  ok(feb28.some((t) => t.id === 'R3-spinaci-aut' && t.anniScorsi && t.letto === 'C3'), 'spinaci autunnali dell\'anno prima ancora in terra a febbraio');
  ok(!O.nelTerreno(2027, 2, 'centro').some((t) => t.anniScorsi), 'anno 1: niente dell\'anno prima');
  const l1 = O.nelTerreno(2028, 7, 'centro').find((t) => t.id === 'L1-zucche');
  ok(l1 && l1.rect.x === 7 && Math.abs(l1.rect.y - 1.5) < 1e-9, 'rect assoluto zucche C1');

  // 4. id stabili se una finestra si sposta di un mese (2 mezzi mesi)
  {
    const d2 = clona(DATI);
    for (const r of REG) for (const f of [d2.crops.fave.cal[r].semCampo, d2.crops.fagioli.cal[r].trapianto]) for (const w of f) { w[0] += 2; w[1] += 2; }
    d2.azioni.find((a) => a.id === 'az-fico-potatura').finestra.centro = [5, 8];
    const O2 = carica(d2).ORTO;
    const unaTantum = (o, y) => { const s = new Set(), mesi = {}; for (let m = 1; m <= 12; m++) for (const t of o.compiti(y, m, 'centro')) if (!t.mensile) { s.add(t.id); (mesi[t.id] ||= []).push(m); } return { s, mesi }; };
    for (const y of ANNI) {
      const a = unaTantum(O, y), b = unaTantum(O2, y);
      uguali([...a.s].sort(), [...b.s].sort(), `id una-tantum uguali con finestra spostata, ${y}`);
      ok(JSON.stringify(a.mesi['2028:az-fico-potatura'] || a.mesi[y + ':az-fico-potatura']) !== JSON.stringify(b.mesi[y + ':az-fico-potatura']), 'la finestra si è davvero spostata');
    }
    // il segno resta
    const id = `${2028}:az-fico-potatura`, fatti = { [id]: '2028-03-10' };
    ok(O2.daFare(2028, 3, 'centro', fatti).gruppi.fatte.some((t) => t.id === id), 'segno sopravvive con finestra spostata');
  }

  // 5. stagioni 2027 e 2030 separate
  {
    const t27 = new Set(), t30 = new Set();
    for (let m = 1; m <= 12; m++) { win.compiti(2027, m, 'centro').forEach((t) => t27.add(t.id)); win.compiti(2030, m, 'centro').forEach((t) => t30.add(t.id)); }
    ok(t27.has('2027:az-fico-potatura') && t30.has('2030:az-fico-potatura'), 'ids di stagioni diverse');
    ok(![...t27].some((i) => i.startsWith('2030:')) && ![...t30].some((i) => i.startsWith('2027:')), 'stagioni 2027 e 2030 non si mescolano');
    // stesso letto (anno piano 1), ma il segno 2027 non vale per il 2030
    const fatti = { '2027:az-fico-potatura': '2027-02-20' };
    ok(win.ORTO.daFare(2030, 2, 'centro', fatti).gruppi.alberi.some((t) => t.id === '2030:az-fico-potatura'), 'il segno 2027 non cancella il 2030');
    ok(win.ORTO.daFare(2027, 3, 'centro', fatti).gruppi.alberi.every((t) => t.id !== '2027:az-fico-potatura'), 'segno 2027 (fatto a febbraio) non resta a marzo');
    uguali(win.ORTO.annoPiano(2030), 1, 'anno piano 2030'); uguali(win.ORTO.annoPiano(2028), 2, 'anno piano 2028');
  }

  // 6. niente prima di annoInizio
  {
    for (let m = 1; m <= 12; m++) uguali(win.compiti(2026, m, 'centro'), [], `2026-${m} vuoto`);
    for (const opz of [{ annoInizio: 2027 }, { annoInizio: 2028 }]) for (const r of REG) for (let y = opz.annoInizio - 1; y <= opz.annoInizio + 4; y++) for (let m = 1; m <= 12; m++) {
      for (const t of win.compiti(y, m, r, opz)) {
        ok(t.stagione >= opz.annoInizio || (t.pianta && t.da.anno >= opz.annoInizio), `stagione ${t.stagione} prima dell'inizio ${opz.annoInizio} (${t.id})`);
        ok(t.da.anno >= opz.annoInizio, `data prima dell'inizio: ${t.id}`);
      }
    }
    ok(win.compiti(2027, 1, 'centro').length > 0, 'gennaio 2027 non vuoto');
    // cura di vite e fico prima dell'inizio: gennaio e febbraio 2027 la mostrano, solo azioni con pianta
    for (const r of REG) for (const m of [1, 2]) {
      const v = win.compiti(2027, m, r).filter((t) => t.stagione === 2026);
      ok(v.length > 0 && v.every((t) => t.pianta && t.origine === 'azione'), `cura pre-inizio ${r} ${m}`);
      ok(v.some((t) => t.pianta === 'vite'), `potatura vite ${r} ${m}`);
      ok(!win.compiti(2027, m, r, { piantate: {}, piante: { fico: true } }).some((t) => t.pianta === 'vite' && t.tipo !== 'impianto'), `vite spenta ${r} ${m}`);
    }
    uguali(O.avvio('2026-12-29').messaggio, 'L\'orto parte a gennaio 2027', 'messaggio avvio');
    uguali([O.avvio('2026-12-29').anno, O.avvio('2026-12-29').mese], [2027, 1], 'avvio gennaio');
    uguali(O.avvio('2028-05-03').prima, false, 'avvio dopo inizio');
  }

  // 7. data di raccolto: fine anno e cambio dell'ora
  {
    const att = (iso, g) => { const [y, m, d] = iso.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d + g)).toISOString().slice(0, 10); };
    const g = DATI.crops.fagioli.giorni;
    let r1 = O.dataRaccolto('fagioli', '2027-10-20');
    uguali([r1.da, r1.a], [att('2027-10-20', g.min), att('2027-10-20', g.max)], 'fagioli attraverso fine anno');
    ok(r1.a.startsWith('2028-') && r1.da.startsWith('2028-'), 'passa al 2028');
    ok(/2027/.test(O.dataRaccolto('fagioli', '2027-09-25').etichetta), 'etichetta con anni se attraversa l\'anno');
    const gp = DATI.crops.pomodori.giorni;
    const r2 = O.dataRaccolto('pomodori', '2027-02-10'); // +70..100 giorni: attraversa il 28 marzo 2027
    uguali([r2.da, r2.a], [att('2027-02-10', gp.min), att('2027-02-10', gp.max)], 'pomodori attraverso cambio ora');
    const r3 = O.dataRaccolto('rucola', '2027-03-20'); // +21..42, supera il 28 marzo
    uguali(r3.da, '2027-04-10', 'rucola cambio ora (da)'); uguali(r3.a, '2027-05-01', 'rucola cambio ora (a)');
    ok(r1.partenza === 'Data di semina' && r2.partenza === 'Data di trapianto', 'etichetta di partenza');
    ok(O.dataRaccolto('fagioli', '2027-02-30').errore, 'data impossibile rifiutata');
    ok(O.dataRaccolto('fagioli', 'ieri').errore && O.dataRaccolto('x', '2027-05-01').errore, 'input non valido');
    ok(O.dataRaccolto('fave', '2027-11-10').senzaConteggio === true && !O.dataRaccolto('fave', '2027-11-10').da, 'fave (sverna): niente conteggio giorni');
    uguali(O.dataRaccolto('asparagi', '2027-04-01').annoPrimoRaccolto, 2029, 'asparagi primo raccolto');
    for (const [k, d, a] of [['fragole', '2027-03-20', 2027], ['fragole', '2027-09-20', 2028], ['menta', '2027-04-10', 2027], ['menta', '2027-09-05', 2028], ['menta', '2027-10-20', 2028], ['topinambur', '2027-03-20', 2027], ['topinambur', '2027-11-20', 2028], ['carciofi', '2027-09-10', 2028]])
      uguali(O.dataRaccolto(k, d).annoPrimoRaccolto, a, `r8 primo raccolto ${k} ${d}`);
    ok(O.dataRaccolto('pomodori', '2027-01-05').fuoriFinestra && O.dataRaccolto('pomodori', '2027-05-20').fuoriFinestra === false, 'avviso fuori finestra');
  }

  // 8. azioni con prodotto: avviso, nessuna dose, "Valuta il trattamento"
  {
    const dose = /(\d|\b)\s*(g|mg|ml|cl|l|kg|%)\s*(\/|per)\s*(l|hl|ha|mq|m2|litro|ettolitro)\b|\d\s*(ml|cc|%|g\/l|g\/hl)\b/i;
    let np = 0;
    for (const r of REG) for (const y of ANNI) for (let m = 1; m <= 12; m++) for (const t of win.compiti(y, m, r)) {
      const testo = JSON.stringify([t.testo, t.perche, t.valuta, t.verifica, t.avviso, t.prodotto, t.nota]).replace(/28 kg\/ha in 7 anni/g, '');
      ok(!dose.test(testo), `dose in ${t.id}: ${testo.slice(0, 80)}`);
      ok(!/\bTratta\b/.test(t.testo), `"Tratta" in ${t.id}`);
      if (t.prodotto) {
        np++;
        ok(t.avviso === AV, `avviso mancante in ${t.id}`);
        ok(/^Valuta il trattamento/.test(t.valuta || ''), `manca "Valuta il trattamento" in ${t.id}`);
        ok(t.verifica === 'verifica prima dell\'acquisto', `manca verifica in ${t.id}`);
      } else ok(!t.avviso, `avviso su task senza prodotto ${t.id}`);
    }
    ok(np > 0, 'ci sono azioni con prodotto');
    const pom = [].concat(...[...Array(12)].map((_, i) => win.compiti(2027, i + 1, 'centro'))).find((t) => t.azione === 'az-prev-pomodori-peronospora');
    ok(pom && /deriva/.test(pom.avvisoDeriva || ''), 'avviso deriva sui pomodori');
  }

  // 9. perenni dell'anno 1: niente raccolto prima della messa a dimora
  {
    for (const r of REG) {
      const all = []; for (let m = 1; m <= 12; m++) all.push(...win.compiti(2027, m, r));
      for (const p of DATI.perennials) {
        const messa = all.filter((t) => t.tile === p.id && t.tipo !== 'raccolta');
        const rac = all.filter((t) => t.tile === p.id && t.tipo === 'raccolta' && t.stagione === 2027);
        if (p.primoRaccolto > 1) ok(rac.length === 0, `${p.id} ${r}: raccolto in anno 1`);
        ok(messa.length > 0, `${p.id} ${r}: manca la messa a dimora`);
        const fine = Math.max(...messa.map((t) => t.finestra[1]));
        for (const t of rac) ok(t.finestra[0] > fine, `${p.id} ${r}: raccolto prima della messa a dimora (${t.id})`);
      }
      // gli anni successivi: asparagi dal 3° anno, messa a dimora solo nell'anno 1 (tranne topinambur)
      const a28 = [].concat(...[...Array(12)].map((_, i) => win.compiti(2028, i + 1, r)));
      ok(!a28.some((t) => t.tile === 'P3-asparagi' && t.stagione === 2028), 'asparagi: niente nel 2° anno');
      ok(a28.some((t) => t.tile === 'P1-topinambur' && t.tipo === 'semina' && t.stagione === 2028), 'topinambur rimesso ogni anno');
      ok([].concat(...[...Array(12)].map((_, i) => win.compiti(2029, i + 1, r))).some((t) => t.tile === 'P3-asparagi' && t.tipo === 'raccolta'), 'asparagi: raccolto nel 3° anno');
    }
  }

  // interruttori vite/fico
  {
    const tutti = (opz) => { const s = new Set(); for (let m = 1; m <= 12; m++) win.compiti(2028, m, 'centro', opz).forEach((t) => { if ((t.pianta === 'vite' || t.pianta === 'fico') && t.tipo !== 'impianto') s.add(t.pianta); }); return [...s].sort(); };
    uguali(tutti(), ['fico', 'vite'], 'vite e fico accesi di default');
    uguali(tutti({ piantate: {}, piante: { fico: true } }), ['fico'], 'vite spenta');
    uguali(tutti({ piantate: {}, piante: { fico: false } }), [], 'entrambi spenti');
  }

  // piante del lotto (passo 4b): compiti per ogni record con posti, nessuno per la lavanda (senza posti), spegnere vite e fico non tocca gli altri
  {
    const con = (opz, r = 'centro') => { const s = new Set(); for (let y = 2027; y <= 2028; y++) for (let m = 1; m <= 12; m++) win.compiti(y, m, r, opz).forEach((t) => { if (t.pianta && t.tipo !== 'impianto') s.add(t.pianta); }); return s; };
    const REC = ['alberi', 'aromatiche', 'fiori'].flatMap((l) => DATI[l]);
    for (const r of REG) {
      const p = con({}, r);
      for (const x of REC) { if (x.id === 'vite' || x.id === 'fico') continue; uguali(p.has(x.id), x.posti.length > 0, `compiti ${r} di ${x.id}: solo se ha posti nel lotto`); }
      ok(!p.has('lavanda') && DATI.azioni.some((a) => a.pianta === 'lavanda'), 'lavanda: ha le azioni ma nessun compito');
    }
    const spr = (O2) => { const m = new Map(); for (let i = 1; i <= 12; i++) O2.compiti(2027, i, 'centro').filter((x) => x.azione === 'az-xylella-primavera').forEach((x) => m.set(x.id, x)); return [...m.values()]; };
    const sp = spr(O);
    uguali(sp.length, 1, 'compito Xylella di primavera: uno solo nell\'anno');
    uguali([sp[0].da.mezzo, sp[0].da.mese, sp[0].a.mezzo, sp[0].a.mese], [6, 3, 8, 4], 'compito Xylella: da metà marzo a fine aprile');
    ok(/25 marzo.*30 aprile.*date 2026; 2027 da confermare/.test(sp[0].testo) && /^Se l'orto è in una zona delimitata/.test(sp[0].testo), 'compito Xylella: date e zona delimitata nel testo');
    const spento = con({ piantate: {}, piante: { fico: false } });
    ok(spento.has('olivo') && !spento.has('vite') && !spento.has('fico'), 'vite e fico spenti: gli altri compiti restano');
    // ripristinare la lavanda (un posto): da quel momento i compiti compaiono
    const dl = clona(DATI), lv = dl.aromatiche.find((x) => x.id === 'lavanda');
    lv.posti = clona(dl.aromatiche.find((x) => x.id === 'origano').posti.slice(0, 1));
    const O3 = carica(dl).ORTO;
    ok([...Array(12)].some((_, i) => O3.compiti(2027, i + 1, 'centro').some((x) => x.pianta === 'lavanda')), 'lavanda con un posto: i compiti compaiono');
  }

  // daFare: ritardo, fatte, priorità
  {
    const id = '2027:L2-lenticchie:semina';
    const a = O.daFare(2027, 2, 'centro', {});
    ok(a.gruppi.semina.some((t) => t.id === id), 'lenticchie in Semina a febbraio');
    const b = O.daFare(2027, 2, 'centro', { [id]: '2027-02-10' });
    ok(b.gruppi.fatte.some((t) => t.id === id) && !b.gruppi.semina.some((t) => t.id === id), 'spuntato -> Fatte nel mese');
    uguali(b.conteggio.fatte, 1, 'conteggio fatte');
    ok(!O.daFare(2027, 3, 'centro', { [id]: '2027-02-10' }).gruppi.fatte.some((t) => t.id === id), 'Fatte solo nel mese della spunta');
    const w = DATI.crops.lenticchie.cal.centro.semCampo[DATI.tiles.find((t) => t.id === 'L2-lenticchie').usa.semCampo];
    const ultimo = Math.max(...[...mesiFin(...w)]);
    const r = O.daFare(2027, ultimo + 1, 'centro', {});
    ok(r.gruppi.ritardo.some((t) => t.id === id), 'finestra chiusa il mese scorso -> In ritardo');
    ok(!O.daFare(2027, ultimo + 1, 'centro', { [id]: '2027-03-01' }).gruppi.ritardo.some((t) => t.id === id), 'spuntato: non è in ritardo');
    const mm = (m) => `2027-${String(m).padStart(2, '0')}-05`;
    const rec = O.daFare(2027, ultimo + 1, 'centro', { [id]: mm(ultimo + 1) });
    uguali(rec.gruppi.fatte.filter((t) => t.id === id).length, 1, 'ritardo spuntato questo mese -> Fatte, una volta');
    uguali(rec.conteggio.totale - rec.conteggio.fatte, r.conteggio.totale - r.conteggio.fatte, 'ritardo spuntato: gli aperti non cambiano');
    ok(!O.daFare(2027, ultimo + 1, 'centro', { [id]: mm(ultimo) }).gruppi.fatte.some((t) => t.id === id), 'spuntato il mese prima: non torna tra le Fatte');
    ok(!O.daFare(2027, ultimo + 2, 'centro', {}).gruppi.ritardo.some((t) => t.id === id), 'ritardo solo il mese dopo');
  }

  // calendario e finestre con certezza
  {
    const f = O.finestreColtura('fave', 'centro');
    uguali(f.semCampo.map((w) => w.certezza), ['fonte', 'indicativo'], 'certezza per finestra (Centro fave)');
    uguali(f.semCampo[0].da, 21, 'finestra fave');
    ok(O.finestreColtura('fave', 'sud').semCampo.every((w) => w.certezza === 'indicativo'), 'Sud: indicativo');
    const c = O.calendario(2028, 11, 'centro');
    const fv = c.find((x) => x.coltura === 'fave');
    ok(fv && fv.attivita.some((a) => a.tipo === 'semina' && a.certezza === 'fonte'), 'calendario nov: fave semina fonte');
    ok(!O.calendario(2028, 11, 'nord').find((x) => x.coltura === 'fave'), 'calendario nov Nord: niente fave');
    ok(!O.calendario(2027, 6, 'centro').find((x) => x.coltura === 'asparagi')?.attivita.some((a) => a.tipo === 'raccolta'), 'asparagi: nessun raccolto nel 1° anno');
    ok(O.calendario(2029, 6, 'centro').find((x) => x.coltura === 'asparagi')?.attivita.some((a) => a.tipo === 'raccolta'), 'asparagi: raccolto nel 3° anno');
    ok(O.calendario(2028, 3, 'centro', 1).length > 0, 'mezzo mese');
  }

  // salvataggio
  {
    const mem = () => { const d = {}; return { d, getItem: (k) => (k in d ? d[k] : null), setItem: (k, v) => { d[k] = String(v); }, removeItem: (k) => { delete d[k]; } };
    };
    const W = () => carica(DATI).ORTO;
    // vuoto
    let o = W(), s = mem(), dep = o.deposito(s), st = dep.carica();
    uguali([st.annoInizio, st.regione, st.piante, st.fatti], [2027, 'sud', {}, {}], 'stato vuoto (utente nuovo: Sud, nessuna pianta nuova piantata)');
    st.regione = 'nord'; st.fatti['2027:L2-lenticchie:semina'] = '2027-02-10'; st.piante.vite = false; st.annoInizio = 2028;
    ok(dep.salva(st) === true && 'orto50.v2' in s.d, 'salva sotto orto50.v2');
    o = W(); const st2 = o.deposito(s).carica();
    uguali([st2.regione, st2.fatti, st2.piante.vite, st2.annoInizio], ['nord', { '2027:L2-lenticchie:semina': '2027-02-10' }, false, 2028], 'ricarica');
    uguali(o.impostazioni().annoInizio, 2028, 'annoInizio applicato al motore');
    // bloccato
    const bloc = { getItem() { throw new Error('SecurityError'); }, setItem() { throw new Error('quota'); }, removeItem() { throw new Error('x'); } };
    const db = W().deposito(bloc); const sb = db.carica();
    ok(sb.annoInizio === 2027 && db.stato().ok === false && db.salva(sb) === false, 'storage bloccato tollerato');
    ok(W().deposito(null).carica().regione === 'sud', 'senza storage: Sud');
    // corrotto
    const sc = mem(); sc.d['orto50.v2'] = '{"fatti":'; const dc = W().deposito(sc); const x = dc.carica();
    ok(x.annoInizio === 2027 && dc.stato().corrotto === true && sc.d['orto50.v2.corrotto'] === '{"fatti":', 'JSON corrotto -> default e copia');
    // tipi sbagliati
    const sw = mem(); sw.d['orto50.v2'] = JSON.stringify({ annoInizio: '2030', regione: 'luna', vista: 5, piante: { vite: 'si' }, fatti: { a: 5, b: 'domani', c: '2027-02-31', ok: '2027-03-01', [('k').repeat(300)]: '2027-03-01' } });
    const xw = W().deposito(sw).carica();
    uguali([xw.annoInizio, xw.regione, xw.vista, xw.piante, xw.fatti], [2027, 'sud', '', {}, { ok: '2027-03-01' }], 'campi non validi scartati (regione sconosciuta: Sud)');
    sw.d['orto50.v2'] = '[1,2]'; uguali(W().deposito(sw).carica().fatti, {}, 'array al posto di oggetto');
    sw.d['orto50.v2'] = 'x'.repeat(1000001); ok(W().deposito(sw).carica().annoInizio === 2027, 'valore enorme ignorato');
    // migrazione dai segni della pagina base
    const sm = mem();
    sm.d['orto50:v1'] = JSON.stringify({ regione: 'sud', fatto: { '2027:L2-lenticchie:semina': 1, '2028:L1-fave:semina': 1, '2027:L3-fagioli:raccolta:8': 1, '2027:L3-fagioli:raccolta:3': 1, '2027:XX-niente:semina': 1, '2027:L1-meloni:semina-riparo': 1, '2027:L3-fagioli:semina': 0, '__proto__': 1, 'a:b': 1, '2027:P3-asparagi:trapianto': 1 } });
    const om = W(), dm = om.deposito(sm), xm = dm.carica();
    uguali(Object.keys(xm.fatti).sort(), ['2027:L1-meloni:semina-riparo', '2027:L2-lenticchie:semina', '2027:L3-fagioli:raccolta:2027-08', '2027:P3-asparagi:trapianto', '2028:L1-fave:semina'], 'migrazione v1: solo i segni che esistono');
    ok(dm.stato().migrato && xm.regione === 'sud', 'migrato, regione presa dal v1');
    ok('orto50:v1' in sm.d, 'il vecchio salvataggio non si cancella');
    { const u = sm.d['orto50.v2'] ? JSON.parse(sm.d['orto50.v2']).ui : null; const sx = mem(); sx.d['orto50:v1'] = JSON.stringify({ anno: 2, mese: 7, tutto: true, cal: 'anno', tema: 'scuro', vista: 'calendario', fatto: {} });
      const lx = W().deposito(sx).carica(); uguali([lx.ui, lx.vista], [{ anno: 2, mese: 7, tutto: true, cal: 'anno', tema: 'scuro' }, 'calendario'], 'v1: preferenze migrate');
      const sy = mem(); sy.d['orto50.v2'] = JSON.stringify({ ui: { anno: 9, mese: 13, tutto: 'si', cal: 'x', tema: 'blu', extra: 1 } }); uguali(W().deposito(sy).carica().ui, {}, 'ui non valida scartata'); }
    for (const k of Object.keys(xm.fatti)) ok(/^\d{4}-\d{2}-01$/.test(xm.fatti[k]), 'data migrata valida');
    sm.d['orto50:v1'] = '{rotto'; ok(W().deposito(sm).carica().annoInizio === 2027, 'v1 corrotto ignorato');
    // azzera e segna
    const sa = mem(), da = W().deposito(sa); let s0 = da.carica();
    s0 = da.segna(s0, 'abc', '2027-05-01'); ok(JSON.parse(sa.d['orto50.v2']).fatti.abc === '2027-05-01', 'segna scrive');
    da.segna(s0, 'abc', 'oggi'); ok(JSON.parse(sa.d['orto50.v2']).fatti.abc === '2027-05-01', 'data non valida rifiutata');
    da.azzera(); ok(!('orto50.v2' in sa.d), 'azzera');
  }

  // imposta: annoInizio modificabile e validato
  {
    const o = carica(DATI).ORTO;
    let err = false; try { o.imposta({ annoInizio: 'x' }); } catch (e) { err = true; }
    ok(err, 'annoInizio non valido rifiutato');
    o.imposta({ annoInizio: 2028 });
    uguali(o.compiti(2027, 6, 'centro'), [], 'con inizio 2028 il 2027 è vuoto');
    ok(o.compiti(2028, 6, 'centro').length > 0, 'con inizio 2028 il 2028 parte');
  }

  // r9. Patate al Nord: semina da fine aprile, quindi nessun raccolto prima di luglio
  { let n = 0;
    for (let m = 1; m <= 12; m++) for (const t of O.compiti(2027, m, 'nord')) if (t.coltura === 'patate' && t.tipo === 'raccolta') { n++; ok(t.finestra[0] - 2027 * 24 + 1 >= 13, 'r9: patate al Nord raccolte prima di luglio'); }
    ok(n > 0, 'r9: patate al Nord senza raccolto'); }
  // r8. Il semenzaio di ogni turno si chiude prima che inizi il suo trapianto; la rete dei peperoni non precede il trapianto
  for (const r of ['centro', 'nord', 'sud']) {
    const v = new Map();
    for (let m = 1; m <= 12; m++) O.compiti(2028, m, r).forEach((t) => v.set(t.id, t));
    let n = 0;
    for (const t of v.values()) if (t.tipo === 'semina-riparo') {
      const tr = v.get(t.id.replace('semina-riparo', 'trapianto'));
      if (tr && t.turno) { n++; ok(t.finestra[1] < tr.finestra[0], `r8 ${r} ${t.id}: semenzaio aperto nel mezzo mese del trapianto`); }
    }
    ok(n >= 4, `r8 ${r}: turni confrontati ${n}`);
  }
  ok(DATI.azioni.find((a) => a.id === 'az-prev-reti-peperoni').finestra.centro[0] >= Math.min(...['peperoni', 'peperoncini'].map((k) => DATI.tiles.find((t) => t.crop === k).from)), 'r8: rete prima del trapianto dei peperoni');

  // r7. Letti: nessun compito di semina o trapianto mentre un'altra coltura tiene il letto, in tutte e 3 le regioni
  // (unica eccezione: la staffetta del Nord, tile con staffetta:true). Le finestre restano dentro il periodo del tile.
  {
    const per = (t, r) => { const w = t.win && t.win[r]; return w ? { from: w[0], to: w[1] } : { from: t.from, to: t.est ? Math.max(t.to, t.est) : (t.estendibileA ? Math.max(t.to, t.estendibileA) : t.to) }; };
    const sov = (a, b) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 1e-9 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 1e-9;
    const tileDi = Object.fromEntries(DATI.tiles.map((t) => [t.id, t]));
    for (const r of REG) for (const s of [2027, 2028, 2029]) {
      const tasks = O.stagione(s, r).filter((t) => t.origine === 'tile');
      for (const t of tasks.filter((x) => x.tipo === 'semina' || x.tipo === 'trapianto')) {
        const tt = tileDi[t.tile], L = O.letti.find((l) => l.id === t.letto), rect = { x: L.x + tt.x, y: L.y + tt.y, w: tt.w, h: tt.h };
        const p = per(tt, r);
        ok(t.finestra[0] >= s * 24 + p.from - 1 || t.finestra[0] < O.abs(O.impostazioni().annoInizio, 1), `r7 ${r} ${t.id}: inizia prima del tile`);
        ok(t.finestra[1] <= s * 24 + p.to - 1, `r7 ${r} ${t.id}: finisce dopo il tile`);
        for (let a = t.finestra[0]; a <= t.finestra[1]; a++) {
          const h = ((a % 24) + 24) % 24 + 1, y = Math.floor(a / 24);
          for (const o of O.nelTerreno(y, Math.ceil(h / 2), r, h % 2 ? 1 : 2)) {
            if (o.id === t.tile && o.stagione === s) continue;
            if (!sov(o.rect, rect)) continue;
            ok(tt.staffetta === true, `r7 ${r} ${t.id}: letto occupato da ${o.id} (${o.stagione}) a ${y}:${h}`);
          }
        }
      }
      // il primo raccolto non cade nel mezzo mese del trapianto
      for (const t of tasks.filter((x) => x.tipo === 'trapianto' && !x.turno)) {
        const rac = tasks.filter((x) => x.tipo === 'raccolta' && x.tile === t.tile).map((x) => x.finestra[0]);
        if (rac.length) ok(Math.min(...rac) > t.finestra[0], `r7 ${r} ${t.id}: raccolto già nel mezzo mese del trapianto`);
      }
    }
    // compiti a mano che nominano colture non nel terreno (la preparazione prima della messa a dimora è ammessa, per id)
    const PREPARA = ['az-tutori'];
    for (const r of REG) for (const a of DATI.azioni) {
      if (PREPARA.includes(a.id)) continue;
      const f = a.finestra, w = f[r] || (f.spost && typeof f.spost[r] === 'number' ? f.centro.map((x) => x + f.spost[r]) : f.centro);
      for (const c of a.colture || []) {
        const ts = DATI.tiles.filter((t) => t.crop === c);
        if (!ts.length) continue; // perenni: non hanno tile
        ok(ts.some((t) => { const p = per(t, r); return [-24, 0, 24].some((k) => w[0] <= p.to + k && w[1] >= p.from + k); }), `r7 ${r} ${a.id}: nomina ${c} fuori dal periodo in cui è nel terreno`);
      }
    }
  }

  // 9. id congelati: ogni id di prima dello spostamento nei dati esiste ancora (i segni salvati restano validi)
  {
    const sorted = (c) => c.map((t) => t.id).sort();
    // id che i dati di oggi hanno in più o in meno del file congelato. Oggi nessuno; chi aggiunge colture li elenca qui, con il motivo.
    const AZ_NUOVE = ['az-rete-brassiche', 'az-drenaggio-brassiche', 'az-tnt-cucurbitacee', 'az-acqua-cucurbitacee', 'az-fagiolini-terreno', 'az-fagiolini-tonchio', 'az-rete-porro', 'az-bietole-cercospora', 'az-pacciamatura-aglione']; // passo 3: azioni delle 12 colture nuove
    const AZ_4B = DATI.azioni.filter((a) => (a.pianta && a.pianta !== 'vite' && a.pianta !== 'fico') || a.id === 'az-girasoli-prev').map((a) => a.id); // passo 4b: compiti di alberi, aromatiche e fiori, e della Xylella
    const TE = (DATI.terreno.lavori || []).map((j) => j.id); // passo 4c: lavori del terreno, e il compito "Pianta" di ogni pianta nuova non ancora piantata
    // i due vecchi compost hanno tenuto l'id ma cambiato mese: per i mesi non valgono, per la stagione sì
    const SPOSTATI = ['az-compost-solanacee', 'az-compost-cucurbiti'];
    const PIU = { has: (i) => AZ_NUOVE.concat(AZ_4B, TE).some((a) => i.endsWith(':' + a) || i.split(':')[1] === a) || /:pianta-[a-z-]+$/.test(i) }, MENO = { has: (i) => i.endsWith(':az-nasturzio-semi') }; // tolto: la semina del nasturzio è il compito Pianta
    const manca = (att, fisso, msg, mesi) => { const a = new Set(att), dov = mesi ? fisso.filter((i) => !SPOSTATI.some((q) => i.endsWith(':' + q))) : fisso; ok(dov.every((i) => a.has(i) || MENO.has(i)), `${msg}: id congelato sparito ${dov.filter((i) => !a.has(i) && !MENO.has(i)).slice(0, 3)}`); ok(att.every((i) => fisso.includes(i) || PIU.has(i)), `${msg}: id nuovo non elencato ${att.filter((i) => !fisso.includes(i) && !PIU.has(i)).slice(0, 3)}`); };
    // con la sola vite piantata (come nel file congelato), non con tutte le piante accese
    const V = { piantate: { vite: PRIMA } };
    for (const r of REG) for (const y of [2027, 2028, 2029, 2030]) {
      manca(sorted(O.stagione(y, r, V)), FISSO.stagioni[r + '|' + y], `id stagione ${r} ${y}`);
      for (let m = 1; m <= 12; m++) manca(sorted(win.compiti(y, m, r, V)), FISSO.mesi[`${r}|${y}-${String(m).padStart(2, '0')}`], `id compiti ${r} ${y}-${m}`, true);
    }
    ok(SPOSTATI.every((a) => DATI.terreno.lavori.some((j) => j.id === a) && !DATI.azioni.some((x) => x.id === a)), 'i due vecchi id del compost sono lavori del terreno, non più azioni');
    uguali(O.letti, FISSO.geometria.letti, 'letti come nel file congelato');
    uguali(O.rotazione, FISSO.geometria.rotazione, 'rotazione come nel file congelato');
    for (const y of [2027, 2028, 2029, 2030]) for (const g of ['L', 'S', 'R']) uguali(O.settoreDi(g, y), FISSO.sett[y + '|' + g], `settore di ${g} nel ${y}`);
  }

  // 10. ciclo e geometria dai dati: stesso motore con 4 anni, un settore in più e il blocco spostato
  {
    const d4 = clona(DATI), b = d4.blocchi[0];
    b.settori.D = 10.5; b.dx = 2; b.dy = 15; b.letto = { w: 2.5, h: 0.9 };
    b.rotazione = { A: ['L', 'S', 'R', 'N'], B: ['S', 'R', 'N', 'L'], C: ['R', 'N', 'L', 'S'], D: ['N', 'L', 'S', 'R'] };
    const w4 = carica(d4), O4 = w4.ORTO;
    uguali(O4.ciclo, 4, 'ciclo di 4 anni dalla lunghezza della rotazione'); uguali(O.ciclo, 3, 'ciclo di 3 anni');
    uguali([2027, 2028, 2029, 2030, 2031, 2032].map((y) => O4.annoPiano(y)), [1, 2, 3, 4, 1, 2], 'anno piano su 4 anni');
    uguali([2027, 2028, 2029, 2030].map((y) => O4.settoreDi('N', y)), ['D', 'C', 'B', 'A'], 'settore del gruppo N');
    uguali([2027, 2030].map((y) => O4.settoreDi('L', y)), ['A', 'B'], 'settore del gruppo L');
    uguali(O4.gruppoDi('D', 2029), 'S', 'gruppo del settore D nel 2029');
    uguali(O4.letti.length, 5 + 4 * 3, 'letti: 5 perenni e 4 settori da 3');
    const d1 = O4.letti.find((l) => l.id === 'D1'), p1 = O4.letti.find((l) => l.id === 'P1');
    ok(d1 && d1.x === 12.5 && d1.y === 16.5 && d1.w === 2.5 && d1.h === 0.9 && d1.riga === 1 && p1 && p1.x === 2 && p1.y === 15, 'letti con dx/dy e settore D');
    // gli id non contengono settore né letto: con 4 anni restano quelli congelati (i gruppi senza tile non ne aggiungono)
    const incl = (att, fisso) => fisso.every((i) => att.includes(i));
    for (const r of REG) for (const y of [2027, 2028, 2029, 2030]) for (let m = 1; m <= 12; m++) ok(incl(w4.compiti(y, m, r, { piantate: { vite: PRIMA } }).map((t) => t.id), FISSO.mesi[`${r}|${y}-${String(m).padStart(2, '0')}`].filter((i) => !/:az-(compost-(solanacee|cucurbiti)|nasturzio-semi)$/.test(i))), `ogni id congelato esiste con 4 anni ${r} ${y}-${m}`);
    const l4 = O4.nelTerreno(2030, 7, 'centro').find((t) => t.id === 'L1-zucche');
    ok(l4 && l4.settore === 'B' && l4.letto === 'B1' && l4.rect.x === 2 + 3.5 && Math.abs(l4.rect.y - 16.5) < 1e-9, 'rect assoluto con blocco spostato e ciclo di 4');
    // pulisci: l'anno della vista arriva fino alla lunghezza del ciclo
    const st = (o, anno) => o.deposito({ getItem: () => JSON.stringify({ annoInizio: 2027, regione: 'sud', fatti: {}, ui: { anno } }), setItem() {} }).carica().ui.anno;
    uguali([st(O4, 4), st(O4, 5), st(O, 3), st(O, 4), st(O, 0)], [4, undefined, 3, undefined, undefined], 'ui.anno ammesso fino alla durata del ciclo');
    // dati incoerenti: il motore si rifiuta
    const male = (f) => { const d = clona(DATI); f(d.blocchi[0]); try { carica(d); return false; } catch (e) { return /ORTO/.test(e.message); } };
    ok(male((x) => { x.rotazione.B = ['S', 'R']; }), 'rotazione di lunghezza diversa rifiutata');
    ok(male((x) => { delete x.settori.C; }), 'settore senza x rifiutato');
    ok(male((x) => { x.dx = 'a'; }), 'dx non numerico rifiutato');
    try { const d = clona(DATI); delete d.blocchi; carica(d); ok(false, 'dati senza blocchi accettati'); } catch (e) { ok(/ORTO/.test(e.message), 'dati senza blocchi rifiutati'); }
  }

  // 11. tre blocchi, strisce vuote, 8 settori, 4 anni (dati di prova: sorgenti/dati-prova.mjs)
  {
    const d3 = treBlocchi(DATI), w3 = carica(d3), O3 = w3.ORTO;
    uguali(O3.ciclo, 4, 'tre blocchi: ciclo di 4 anni');
    uguali(O3.letti.length, 5 + 8 * 3, 'tre blocchi: 5 perenni e 8 settori da 3 letti');
    uguali([...new Set(O3.letti.map((l) => l.id))].length, O3.letti.length, 'tre blocchi: id dei letti unici');
    uguali(O3.letti.filter((l) => l.zona === 'P').length, 5, 'tre blocchi: la striscia è solo in O1, O2 e O3 ne hanno una vuota');
    for (const y of [2027, 2028, 2029, 2030, 2031]) {
      const sett = ['L', 'S', 'R', 'N', 'U', 'K', 'Z', 'Y'].map((g) => O3.settoreDi(g, y));
      uguali([...sett].sort(), ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'], `ogni gruppo in un settore diverso nel ${y}`);
    }
    uguali([2027, 2028, 2029, 2030, 2031].map((y) => O3.settoreDi('Y', y)), ['H', 'G', 'F', 'E', 'H'], 'settore del gruppo Y negli anni');
    const e2 = O3.letti.find((l) => l.id === 'E2'), h3 = O3.letti.find((l) => l.id === 'H3');
    ok(e2 && e2.x === 3.5 && Math.abs(e2.y - 7.3) < 1e-9 && h3 && h3.x === 3.5 && Math.abs(h3.y - 12.6) < 1e-9, 'letti di O2 e O3 con dx/dy del proprio blocco');
    uguali(O3.rotazione.H, ['Y', 'U', 'K', 'Z'], 'rotazione unita di tutti i blocchi');
    const incl = (att, fisso) => fisso.every((i) => att.includes(i));
    for (const r of REG) for (const y of [2027, 2028, 2029, 2030]) for (let m = 1; m <= 12; m++) ok(incl(w3.compiti(y, m, r, { piantate: { vite: PRIMA } }).map((t) => t.id), FISSO.mesi[`${r}|${y}-${String(m).padStart(2, '0')}`].filter((i) => !/:az-(compost-(solanacee|cucurbiti)|nasturzio-semi)$/.test(i))), `tre blocchi: id congelati ${r} ${y}-${m}`);
    // L, S, R stanno solo in O1: dove stava la coltura nel 2027 e nel 2030 (anno 4)
    const z30 = O3.nelTerreno(2030, 7, 'centro').find((t) => t.id === 'L1-zucche');
    ok(z30 && z30.settore === 'B' && z30.letto === 'B1', 'tre blocchi: zucche nel 2030 in B1');
    // dati incoerenti fra blocchi: il motore si rifiuta, uno per uno
    const male = (nome, f) => { const d = treBlocchi(DATI); f(d.blocchi); try { carica(d); ok(false, 'accettato: ' + nome); } catch (e) { ok(/ORTO/.test(e.message), 'rifiutato senza messaggio ORTO: ' + nome + ' ' + e.message); } };
    male('gruppo ripetuto in due blocchi nello stesso anno', (b) => { b[2].rotazione.G[0] = 'N'; });
    male('ciclo di lunghezza diversa fra blocchi', (b) => { for (const z of Object.keys(b[1].rotazione)) b[1].rotazione[z] = b[1].rotazione[z].slice(0, 3); });
    male('settore doppio in due blocchi', (b) => { b[2].settori.D = 0; b[2].rotazione.D = ['W', 'V', 'X', 'T']; });
    male('striscia doppia in due blocchi', (b) => { b[1].striscia = [{ id: 'P1', x: 0, y: 0, w: 1, h: 1 }]; });
    male('righe diverse fra blocchi', (b) => { b[2].righe = { 1: 0, 2: 1.3 }; });
    male('striscia mancante', (b) => { delete b[1].striscia; });
    male('nessun blocco', (b) => { b.length = 0; });
    // O1 sola con striscia vuota va bene
    { const d = clona(DATI); d.blocchi[0].striscia = []; d.perennials = []; carica(d); ok(true, 'striscia vuota accettata'); }
  }

  // 12. anno di messa a dimora: niente raccolto prima che la pianta porti frutto
  {
    const raccolti = (o, id, y, r = 'centro') => { const l = []; for (let m = 1; m <= 12; m++) o.compiti(y, m, r).forEach((t) => { if (t.tile === id && t.tipo === 'raccolta' && t.stagione === y) l.push(t); }); return l; };
    const messe = (o, id, y, r = 'centro') => { const l = []; for (let m = 1; m <= 12; m++) o.compiti(y, m, r).forEach((t) => { if (t.tile === id && t.tipo !== 'raccolta' && t.stagione === y) l.push(t.id); }); return [...new Set(l)]; };
    const dt = clona(DATI);
    dt.perennials.find((p) => p.id === 'P3-asparagi').annoImpianto = 2028; // porta frutto al 3º anno: dal 2030
    dt.perennials.find((p) => p.id === 'P4-menta').impianto = 'esistente'; // porta frutto dal 1º anno: senza il controllo verrebbe rimessa a dimora
    dt.perennials.find((p) => p.id === 'P2-carciofi').impianto = 'esistente'; // c'è già: nessuna messa a dimora, raccolto subito (primo raccolto al 2º anno, ma esiste da prima)
    const wt = carica(dt), Ot = wt.ORTO;
    for (const r of REG) {
      uguali([2027, 2028, 2029].map((y) => raccolti(Ot, 'P3-asparagi', y, r).length), [0, 0, 0], `${r}: asparagi messi nel 2028, nessun raccolto fino al 2029`);
      ok(raccolti(Ot, 'P3-asparagi', 2030, r).length > 0, `${r}: asparagi messi nel 2028, raccolto nel 2030`);
      uguali([messe(Ot, 'P3-asparagi', 2027, r).length, messe(Ot, 'P3-asparagi', 2028, r).length > 0, messe(Ot, 'P3-asparagi', 2029, r).length], [0, true, 0], `${r}: messa a dimora solo nel 2028`);
      ok(raccolti(Ot, 'P2-carciofi', 2027, r).length > 0, `${r}: carciofi esistenti raccolti già nel 2027`);
      uguali(messe(Ot, 'P2-carciofi', 2027, r), [], `${r}: carciofi esistenti senza messa a dimora`);
      uguali([messe(Ot, 'P4-menta', 2027, r), raccolti(Ot, 'P4-menta', 2027, r).length > 0], [[], true], `${r}: menta esistente: raccolto subito, nessuna messa a dimora`);
    }
    uguali(Ot.perenni(2027, 'centro').map((p) => p.id).includes('P3-asparagi'), false, 'perenne non ancora messo a dimora: assente');
    ok(Ot.perenni(2028, 'centro').find((p) => p.id === 'P3-asparagi').eta === 1, 'età 1 nell\'anno di messa a dimora');
    ok(Ot.perenni(2027, 'centro').find((p) => p.id === 'P2-carciofi').inProduzione, 'pianta esistente in produzione subito');
    ok(!Ot.calendario(2029, 6, 'centro').find((x) => x.coltura === 'asparagi')?.attivita.some((a) => a.tipo === 'raccolta'), 'calendario: asparagi messi nel 2028 senza raccolto nel 2029');
    ok(Ot.calendario(2030, 6, 'centro').find((x) => x.coltura === 'asparagi')?.attivita.some((a) => a.tipo === 'raccolta'), 'calendario: asparagi raccolto nel 2030');
    // senza i nuovi campi nulla cambia: gli asparagi di oggi restano al 3º anno dall'inizio
    uguali([2027, 2028, 2029].map((y) => raccolti(O, 'P3-asparagi', y).length > 0), [false, false, true], 'asparagi senza anno di impianto: dal 2029');
  }

  // 13. stato salvato: uno stato vecchio si carica intero; uno incompleto o rovinato non cancella i segni
  {
    const mem = () => { const d = {}; return { d, getItem: (k) => (k in d ? d[k] : null), setItem: (k, v) => { d[k] = String(v); }, removeItem: (k) => { delete d[k]; } }; };
    const W = (dati = DATI) => carica(dati).ORTO;
    const segni = { '2027:L2-lenticchie:semina': '2027-02-10', '2028:az-fico-potatura': '2028-03-10', '2027:L3-fagioli:raccolta:2027-08': '2027-08-20', '2027:id-che-non-esiste-piu': '2027-05-01' };
    const vecchio = { annoInizio: 2028, regione: 'centro', vista: 'calendario', piante: { vite: false, fico: true }, fatti: segni, ui: { anno: 3, mese: 7, tutto: true, cal: 'anno', tema: 'scuro' } };
    for (const [nome, dati] of [['3 anni', DATI], ['tre blocchi, 4 anni', treBlocchi(DATI)]]) {
      for (const reg of REG) {
        const sv = mem(); sv.d['orto50.v2'] = JSON.stringify({ ...vecchio, regione: reg });
        const o = W(dati), dep = o.deposito(sv), st = dep.carica();
        uguali([st.annoInizio, st.regione, st.vista, st.piante, st.fatti, st.ui], [2028, reg, 'calendario', { fico: true, vite: false }, segni, vecchio.ui], `stato vecchio (${nome}, ${reg}) caricato intero`);
        uguali([o.impostazioni().annoInizio, o.impostazioni().piante.vite], [2028, false], `stato vecchio (${nome}): impostazioni applicate`);
        ok(dep.salva(st) && JSON.stringify(JSON.parse(sv.d['orto50.v2']).fatti) === JSON.stringify(segni), `stato vecchio (${nome}, ${reg}): risalvato senza perdere segni`);
        ok(!dep.stato().corrotto, 'stato vecchio non è corrotto');
      }
    }
    // anno della vista oltre il ciclo: scartato, i segni restano
    { const sv = mem(); sv.d['orto50.v2'] = JSON.stringify({ ...vecchio, ui: { anno: 4 } }); const x = W().deposito(sv).carica(); uguali([x.ui, x.fatti], [{}, segni], 'anno 4 in un ciclo di 3 scartato, segni intatti');
      const y = W(treBlocchi(DATI)).deposito(sv).carica(); uguali(y.ui, { anno: 4 }, 'anno 4 valido nel ciclo di 4'); }
    // incompleto: solo i segni
    { const sv = mem(); sv.d['orto50.v2'] = JSON.stringify({ fatti: segni }); const x = W().deposito(sv).carica();
      uguali([x.fatti, x.regione, x.annoInizio], [segni, 'sud', 2027], 'stato con soli segni: segni intatti, regione di default'); }
    { const sv = mem(); sv.d['orto50.v2'] = JSON.stringify({ regione: 'nord' }); const x = W().deposito(sv).carica(); uguali([x.regione, x.fatti], ['nord', {}], 'stato con sola regione: la regione salvata vince'); }
    // rovinato in un campo: gli altri restano
    { const sv = mem(); sv.d['orto50.v2'] = JSON.stringify({ annoInizio: 'x', regione: 5, piante: 'no', ui: 'no', fatti: { ...segni, rotto: 'ieri', numero: 7, nullo: null } }); const x = W().deposito(sv).carica();
      uguali([x.fatti, x.regione, x.annoInizio, x.piante, x.ui], [segni, 'sud', 2027, {}, {}], 'campi rovinati scartati, segni validi tenuti'); }
    { const sv = mem(); sv.d['orto50.v2'] = '{"__proto__":{"regione":"nord"},"fatti":{"__proto__":"2027-01-01","a":"2027-01-02"}}'; const x = W().deposito(sv).carica();
      uguali([x.regione, Object.keys(x.fatti), ({}).regione], ['sud', ['a'], undefined], '__proto__ nello stato non inquina'); }
    // troppi segni: tiene gli ultimi 5000 senza errori
    { const sv = mem(), f = {}; for (let i = 0; i < 5200; i++) f['k' + i] = '2027-01-01'; sv.d['orto50.v2'] = JSON.stringify({ fatti: f }); const r = W().deposito(sv).carica().fatti; uguali(Object.keys(r).length, 5000, 'segni oltre il limite tagliati a 5000'); uguali([!!r.k5199, !!r.k199], [true, false], 'oltre il limite restano i segni più recenti'); }
    // non è uno stato: copia di sicurezza e stato nuovo
    for (const raw of ['5', '"testo"', '[1,2]', 'true']) { const sv = mem(); sv.d['orto50.v2'] = raw; const dep = W().deposito(sv), x = dep.carica();
      ok(x.regione === 'sud' && dep.stato().corrotto && sv.d['orto50.v2.corrotto'] === raw, `valore non oggetto ${raw}: copia e stato nuovo`); }
    { const sv = mem(); sv.d['orto50.v2'] = 'null'; const x = W().deposito(sv).carica(); ok(x.regione === 'sud', 'null: stato nuovo'); }
    // la regione di un salvataggio vecchio (v1) resta; senza regione resta il Centro che la v1 mostrava
    for (const [v1, att] of [[{ regione: 'centro', fatto: {} }, 'centro'], [{ regione: 'nord', fatto: {} }, 'nord'], [{ fatto: {} }, 'centro'], [{ regione: 'luna', fatto: {} }, 'centro']]) {
      const sv = mem(); sv.d['orto50:v1'] = JSON.stringify(v1); uguali(W().deposito(sv).carica().regione, att, `v1 con regione ${v1.regione}: ${att}`); }
    // chiave invariata
    uguali(O.chiave, 'orto50.v2', 'chiave di salvataggio invariata');
  }

  // 14. dati reali a 3 blocchi e 4 anni (2027-2030): rotazione, settori e id congelati
  {
    const wr = carica(DATI_REALI), Or = wr.ORTO;
    const ROT = { A: 'LSRN', B: 'SRNL', C: 'RNLS', D: 'NLSR', E: 'UKZY', F: 'KZYU', G: 'ZYUK', H: 'YUKZ' };
    uguali(Or.ciclo, 4, 'dati reali: ciclo di 4 anni');
    uguali(Or.letti.filter((l) => l.zona !== 'P').length, 24, 'dati reali: 8 settori da 3 letti');
    for (let y = 2027; y <= 2034; y++) {
      for (const [z, seq] of Object.entries(ROT)) uguali(Or.settoreDi(seq[(y - 2027) % 4], y), z, `dati reali: gruppo ${seq[(y - 2027) % 4]} nel ${y}`);
      uguali([...'LSRNUKZY'].map((g) => Or.settoreDi(g, y)).sort(), ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'], `dati reali: un gruppo per settore nel ${y}`);
    }
    // nessun gruppo torna nello stesso settore prima di 4 anni
    for (const g of 'LSRNUKZY') uguali(new Set([2027, 2028, 2029, 2030].map((y) => Or.settoreDi(g, y))).size, 4, `dati reali: il gruppo ${g} cambia settore ogni anno`);
    // ogni id congelato esiste ancora con i dati reali
    for (const r of REG) for (const y of [2027, 2028, 2029, 2030]) for (let m = 1; m <= 12; m++) {
      const ids = new Set(wr.compiti(y, m, r, { piantate: { vite: PRIMA } }).map((t) => t.id));
      ok(FISSO.mesi[`${r}|${y}-${String(m).padStart(2, '0')}`].filter((i) => !/:az-(compost-(solanacee|cucurbiti)|nasturzio-semi)$/.test(i)).every((i) => ids.has(i)), `dati reali: id congelati ${r} ${y}-${m}`);
    }
    // ogni tile dei gruppi nuovi produce almeno un compito di semina o messa a dimora nei 4 anni
    for (const t of DATI_REALI.tiles.filter((x) => 'NUKZY'.includes(x.group))) {
      const visti = REG.some((r) => [2027, 2028, 2029, 2030].some((y) => { for (let m = 1; m <= 12; m++) if (wr.compiti(y, m, r).some((c) => c.id.includes(':' + t.id + ':'))) return true; return false; }));
      ok(visti, `dati reali: il tile ${t.id} compare nei compiti`);
    }
  }

  // 15. passo 4c: piante nuove spente finché non segnate piantate (B) e lavori del terreno
  {
    const Od = carica(DATI_REALI, { senzaPiante: true }).ORTO, Ot = carica(DATI_REALI).ORTO;
    const REC = ['alberi', 'aromatiche', 'fiori'].flatMap((l) => DATI_REALI[l]);
    const NUOVE = REC.filter((x) => x.impianto === 'nuovo' && x.posti.length > 0).map((x) => x.id);
    const mesi = (O2, y, r, opz) => { const v = []; for (let m = 1; m <= 12; m++) v.push(O2.compiti(y, m, r, opz)); return v; };
    ok(NUOVE.length >= 8 && !NUOVE.includes('lavanda'), 'ci sono piante nuove con posti');
    for (const r of REG) {
      const tutto = mesi(Od, 2027, r).flat();
      // B: con le opzioni di default nessuna pianta nuova ha potatura, prevenzione o terreno, solo il compito "Pianta"
      for (const id of NUOVE) {
        const sue = tutto.filter((t) => t.pianta === id);
        ok(sue.length > 0 && sue.every((t) => t.tipo === 'impianto' && /^Pianta/.test(t.testo)), `${r}: ${id} nuova ha solo il compito Pianta`);
        const per = {}; sue.forEach((t) => { per[t.stagione] = (per[t.stagione] || new Set()).add(t.id); });
        ok(Object.values(per).every((q) => q.size === 1), `${r}: ${id} un solo compito Pianta per stagione`);
      }
      ok(!tutto.some((t) => t.pianta === 'lavanda' || (t.id || '').includes('lavanda')), `${r}: la lavanda non dà mai compiti`);
      ok(!tutto.some((t) => t.origine === 'terreno' && t.piante && t.piante.some((i) => NUOVE.includes(i))), `${r}: nessun terreno per piante nuove spente`);
      ok(!tutto.some((t) => t.lavoro === 'te-alberi' || t.lavoro === 'te-spalliere'), `${r}: nessun lavoro te-alberi o te-spalliere con le nuove spente`);
      // attivate: i compiti normali compaiono, il compito Pianta sparisce
      const acc = Object.fromEntries(NUOVE.map((i) => [i, PRIMA]));
      const att = mesi(Od, 2028, r, { piantate: acc }).flat();
      for (const id of NUOVE) ok(att.some((t) => t.pianta === id && t.tipo !== 'impianto') && !att.some((t) => t.pianta === id && t.tipo === 'impianto'), `${r}: ${id} piantata dà i compiti normali e non più "Pianta"`);
    }
    // una sola pianta accesa: solo la sua; il suo terreno ha la dose del suo record (ciliegio: 5 kg nell'anno 2)
    const solo = mesi(Od, 2028, 'centro', { piantate: { ciliegio: PRIMA } }).flat();
    ok(solo.some((t) => t.pianta === 'ciliegio' && t.tipo !== 'impianto') && !solo.some((t) => t.pianta === 'albicocco' && t.tipo !== 'impianto'), 'ciliegio acceso: solo lui');
    const te = solo.filter((t) => t.lavoro === 'te-alberi');
    uguali(te.map((t) => [t.piante, t.kg]), [[['ciliegio'], DATI_REALI.alberi.find((x) => x.id === 'ciliegio').arricchimento.kgPianta * DATI_REALI.alberi.find((x) => x.id === 'ciliegio').posti.length]], 'terreno del ciliegio: dose del record');
    // la stagione prima dell'inizio dà il compito Pianta se la finestra di impianto passa l'anno
    for (const r of REG) for (const id of NUOVE) {
      const w = REC.find((x) => x.id === id).scheda.cal[r].impianto[0], visto = Od.compiti(2027, 1, r).some((t) => t.id === '2026:pianta-' + id);
      uguali(visto, w[1] > 24, `${r}: ${id} compito Pianta della stagione 2026 solo se la finestra passa l'anno`);
    }
    ok(NUOVE.some((id) => REG.some((r) => REC.find((x) => x.id === id).scheda.cal[r].impianto[0][1] > 24)), 'almeno una finestra di impianto passa l\'anno (la prova sopra non è vuota)');
    // un oggetto che eredita "vite: true" non conta come stato salvato
    ok(!Od.attiva('vite', { piante: Object.create({ vite: true }) }) && !Od.attiva('vite', { piantate: Object.create({ vite: PRIMA }) }), 'valori ereditati ignorati');
    // stati vecchi: true/false di vite e fico mantengono il significato; chiavi estranee e valori non booleani non contano
    const vf = (opz) => { const v = new Set(); mesi(Od, 2028, 'centro', opz).flat().forEach((t) => { if (t.tipo !== 'impianto' && (t.pianta === 'vite' || t.pianta === 'fico')) v.add(t.pianta); }); return [...v].sort(); };
    uguali(vf({ piante: { vite: true, fico: true } }), ['fico'], 'vecchio stato vite e fico veri: la vite non è piantata, il fico c\'è');
    uguali(vf({ piante: { vite: false } }), ['fico'], 'vecchio stato vite falsa: il fico (esistente) resta');
    uguali(vf({ piante: { fico: false } }), [], 'fico spento, vite mai piantata');
    uguali(vf({ piante: JSON.parse('{"__proto__":{"vite":true},"constructor":true,"vite":"true","fico":1}') }), ['fico'], 'chiavi estranee e non booleani ignorati');
    uguali(vf({ piantate: { vite: PRIMA }, piante: { vite: false } }), ['fico', 'vite'], 'piante.vite=false non spegne una pianta nuova piantata');
    uguali(Od.piante().filter((x) => x.id === 'vite' || x.id === 'fico').map((x) => [x.id, x.impianto, x.attiva]), [['vite', 'nuovo', false], ['fico', 'esistente', true]].sort((a, b) => Od.piante().findIndex((x) => x.id === a[0]) - Od.piante().findIndex((x) => x.id === b[0])), 'ORTO.piante: impianto e stato');
    ok(Od.attiva('vite', { piantate: { vite: PRIMA } }) && !Od.attiva('vite', { piante: { vite: true } }) && !Od.attiva('vite') && Od.attiva('fico') && !Od.attiva('fico', { piante: { fico: false } }), 'ORTO.attiva');

    // terreno, gennaio 2027 (Centro): S1, S3, R1, R2 e la striscia, 43 kg
    const gen = Od.compiti(2027, 1, 'centro').filter((t) => t.origine === 'terreno');
    uguali(gen.map((t) => t.lavoro).sort(), ['te-r1', 'te-r2', 'te-s1', 'te-s3', 'te-striscia'], 'gennaio 2027: lavori del terreno');
    uguali(gen.reduce((a, t) => a + t.kg, 0), 43, 'gennaio 2027: 43 kg');
    ok(gen.every((t) => t.gruppoUI === 'terreno' && t.tipo === 'terreno' && t.materiali.includes('compost') && t.perche && t.dove), 'compiti del terreno: campi');
    uguali(Od.compiti(2027, 2, 'centro').filter((t) => t.lavoro === 'te-olivi' || t.lavoro === 'te-melograni').map((t) => [t.lavoro, t.kg]).sort(), [['te-melograni', 16], ['te-olivi', 36]], 'febbraio 2027: alberi già presenti');
    const kgAlberi = (O2, y, r, opz) => O2.stagione(y, r, opz).filter((t) => t.origine === 'terreno' && t.piante).reduce((a, t) => a + t.kg, 0);
    uguali(Od.compiti(2027, 2, 'centro').filter((t) => t.piante && t.origine === 'terreno').reduce((a, t) => a + t.kg, 0), 52, 'febbraio 2027: alberi 52 kg');
    uguali(kgAlberi(Od, 2027, 'centro'), 52, 'stagione 2027: alberi 52 kg');
    // lavori del primo anno: solo nel 2027; i vecchi id del compost restano e un segno già dato sopravvive
    for (const id of ['te-r1', 'te-r2', 'te-y1']) {
      ok(Od.stagione(2027, 'centro').some((t) => t.lavoro === id), `${id}: nel 2027`);
      for (const y of [2028, 2029, 2030]) ok(!Od.stagione(y, 'centro').some((t) => t.lavoro === id), `${id}: non nel ${y}`);
    }
    for (const id of ['az-compost-solanacee', 'az-compost-cucurbiti']) for (const r of REG) ok(Od.stagione(2027, r).some((t) => t.id === '2027:' + id && t.origine === 'terreno'), `${r}: id ${id} mantenuto`);
    const dm = Od.stagione(2027, 'centro').find((t) => t.id === '2027:az-compost-solanacee').da;
    const g = Od.daFare(2027, dm.mese, 'centro', { '2027:az-compost-solanacee': '2027-03-20' });
    ok(g.gruppi.fatte.some((t) => t.id === '2027:az-compost-solanacee'), 'spunta sul vecchio id del compost sopravvive');
    ok(g.ordine.includes('terreno') && g.nomi.terreno === 'Terreno' && g.ordine.indexOf('terreno') === 1, 'gruppo Terreno dopo In ritardo');
    // ogni lavoro del letto cade nel settore del suo gruppo, ogni anno, in ogni regione
    for (const r of REG) for (const y of [2027, 2028, 2029, 2030]) for (const j of DATI_REALI.terreno.lavori.filter((q) => q.gruppo)) {
      if (j.soloAnno1 && y > 2027) continue;
      if (!(j.finestra[r] || j.finestra.centro)) continue;
      const t = Od.stagione(y, r).find((q) => q.lavoro === j.id);
      ok(t && t.letto === Od.settoreDi(j.gruppo, y) + j.riga && t.settore === Od.settoreDi(j.gruppo, y), `${r} ${y}: ${j.id} nel settore del gruppo ${j.gruppo}`);
    }
    // alberi piantati più tardi: la dose segue gli anni dalla messa a dimora dell'anno d'inizio (anni.da, anni.ogni)
    const dosi = (y) => Ot.stagione(y, 'centro').filter((t) => t.lavoro === 'te-alberi').map((t) => t.piante.join());
    for (const x of DATI_REALI.alberi.filter((q) => q.arricchimento.tipo === 'nuovo' && q.arricchimento.anni && q.posti.length)) {
      for (let y = 2027; y <= 2034; y++) {
        const n = y - 2027 + 1, A = x.arricchimento.anni, atteso = n >= A.da && (n - A.da) % A.ogni === 0;
        if (x.arricchimento.lavoro !== 'te-alberi') continue;
        ok(dosi(y).some((l) => l.split(',').includes(x.id)) === atteso, `${x.id} ${y}: anni del terreno`);
      }
    }
    // piantate: la sola messa a dimora ({anno, q}) accende una pianta nuova; lo stato vecchio con piante.vite = true non la accende e non perde nessun segno
    {
      const mem = () => { const d = {}; return { d, getItem: (k) => (k in d ? d[k] : null), setItem: (k, v) => { d[k] = String(v); }, removeItem: (k) => { delete d[k]; } }; };
      const segni = { '2027:az-vite-potatura-inverno': '2027-01-20', '2027:az-fico-potatura': '2027-02-10', '2027:pianta-vite': '2027-03-01', '2027:te-spalliere': '2027-03-10' };
      for (const r of REG) {
        const sv = mem(); sv.d['orto50.v2'] = JSON.stringify({ annoInizio: 2027, regione: r, piante: { vite: true, fico: true }, fatti: segni });
        const o = carica(DATI_REALI).ORTO, dep = o.deposito(sv), st = dep.carica();
        ok(!o.attiva('vite') && o.attiva('fico'), `${r}: vecchio stato: vite non piantata, fico presente`);
        const t = []; for (let y = 2027; y <= 2030; y++) for (let m = 1; m <= 12; m++) o.compiti(y, m, r).forEach((q) => t.push(q));
        ok(!t.some((q) => q.pianta === 'vite' && q.tipo !== 'impianto') && !t.some((q) => q.lavoro === 'te-spalliere'), `${r}: vecchio stato: zero compiti della vite`);
        ok(o.compiti(2027, 1, r).concat(o.compiti(2027, 10, r)).some((q) => q.pianta === 'vite' && q.tipo === 'impianto' && /^Pianta: vite/.test(q.testo)), `${r}: vecchio stato: "Pianta: vite" visibile`);
        uguali([st.fatti, st.piante, st.piantate], [segni, { fico: true, vite: true }, {}], `${r}: vecchio stato: segni e piante tenuti`);
        dep.salva(st);
        const dopo = JSON.parse(sv.d['orto50.v2']);
        uguali([dopo.fatti, dopo.piante], [segni, { fico: true, vite: true }], `${r}: vecchio stato risalvato senza perdere nulla`);
        const dep2 = o.deposito(sv), st2 = dep2.carica(); st2.piantate.vite = { anno: 2028, q: 5 }; dep2.salva(st2);
        const o2 = carica(DATI_REALI).ORTO, st3 = o2.deposito(sv).carica();
        uguali([st3.piantate, st3.fatti, o2.attiva('vite')], [{ vite: { anno: 2028, q: 5 } }, segni, true], `${r}: piantata salvata e ricaricata, segni intatti`);
      }
      // piantate non valide scartate come gli altri campi; un oggetto che eredita non conta
      const sv = mem(); sv.d['orto50.v2'] = JSON.stringify({ piantate: { vite: { anno: 1999, q: 3 }, fico: { anno: 2027, q: 3 }, pero: { anno: 2027, q: 25 }, ciliegio: 'x', alloro: { anno: 2027, q: 3.5 }, nespolo: [2027, 3], gelso: { anno: '2027', q: 3 }, melo: { anno: 2027, q: 4, extra: 1 }, nonesiste: { anno: 2027, q: 4 } } });
      uguali(carica(DATI_REALI).ORTO.deposito(sv).carica().piantate, { melo: { anno: 2027, q: 4 } }, 'piantate non valide scartate');
      ok(!Od.attiva('vite', { piantate: JSON.parse('{"__proto__":{"vite":1}}') }) && !Od.attiva('vite', { piantate: { vite: true } }) && !Od.attiva('vite', { piantate: { vite: { anno: 2027, q: 99 } } }), 'piantate: valori storti non accendono');
      ok(Od.attiva('fico', { piantate: { fico: { anno: 2027, q: 3 } } }) && !Od.attiva('fico', { piante: { fico: false }, piantate: { fico: { anno: 2027, q: 3 } } }), 'una pianta esistente si spegne solo con piante[id] = false');
      // imposta: null toglie la messa a dimora
      const Oi = carica(DATI_REALI, { senzaPiante: true }).ORTO; Oi.imposta({ piantate: { pero: { anno: 2028, q: 3 } } });
      ok(Oi.attiva('pero'), 'imposta: pero piantato'); Oi.imposta({ piantate: { pero: null } }); ok(!Oi.attiva('pero'), 'imposta: null toglie la messa a dimora');
      ok(Oi.stagione(2028, 'centro', { piantate: { pero: { anno: 2028, q: 3 } } }) !== Oi.stagione(2028, 'centro', { piantate: { pero: { anno: 2028, q: 4 } } }), 'cache: la data di messa a dimora cambia la chiave');
    }
    // niente di già finito prima della messa a dimora, compost dal secondo anno dopo la messa a dimora, id del gruppo che nomina le piante
    {
      const giu = (anno) => ({ anno, q: 13 }), fin = (anno) => anno * 24 + 12;
      for (const r of REG) for (const id of ['ciliegio', 'pero', 'vite']) {
        const P = { anno: 2028, q: 13 }, vis = [];
        for (let y = 2026; y <= 2032; y++) Od.stagione(y, r, { piantate: { [id]: P } }).filter((t) => t.pianta === id).forEach((t) => vis.push(t));
        ok(vis.length > 0 && vis.every((t) => t.finestra[1] >= 2028 * 24 + 12), `${r}: ${id} piantata a luglio 2028: nessun compito già finito`);
        const tutti = []; for (let y = 2026; y <= 2032; y++) Od.stagione(y, r, { piantate: { [id]: PRIMA } }).filter((t) => t.pianta === id).forEach((t) => tutti.push(t));
        ok(tutti.some((t) => t.finestra[1] < 2028 * 24 + 12), `${r}: ${id}: senza data c'erano compiti da tagliare (prova non vuota)`);
      }
      const gr = (piantate, y) => Od.stagione(y, 'centro', { piantate }).filter((t) => t.lavoro === 'te-alberi').map((t) => t.id);
      uguali([2027, 2028, 2029, 2030, 2031, 2032, 2033].map((y) => gr({ ciliegio: giu(2028) }, y).length), [0, 0, 0, 1, 0, 1, 0], 'compost: primo lavoro nell\'anno di impianto + 2, poi ogni due anni');
      uguali(gr({ ciliegio: giu(2028) }, 2030), ['2030:te-alberi:ciliegio'], 'id del lavoro nomina la pianta');
      uguali(gr({ ciliegio: giu(2027), pero: giu(2027) }, 2029), ['2029:te-alberi:ciliegio+pero'], 'id del lavoro nomina tutte le piante');
      ok(!gr({ ciliegio: giu(2027), pero: giu(2029) }, 2029).includes('2029:te-alberi:ciliegio+pero') && gr({ ciliegio: giu(2027), pero: giu(2029) }, 2031).join() === '2031:te-alberi:ciliegio+pero', 'una pianta aggiunta dopo non eredita il segno del gruppo');
      const sp = (y) => Od.stagione(y, 'centro', { piantate: { vite: giu(2028) } }).filter((t) => t.lavoro === 'te-spalliere').map((t) => t.id);
      uguali([2028, 2029, 2030, 2031, 2032].map((y) => sp(y).length), [0, 0, 1, 0, 1], 'spalliere: vite piantata nel 2028, compost dal 2030');
      // un segno sul compito "Pianta" resta nello stato anche a pianta piantata, e il compito non compare più
      ok(!Od.stagione(2027, 'centro', { piantate: { pero: giu(2027) } }).some((t) => t.id === '2027:pianta-pero') && Od.stagione(2027, 'centro').some((t) => t.id === '2027:pianta-pero'), 'pianta piantata: niente "Pianta"');
    }
    // regole del terreno e del compito Pianta che le rotture del motore lasciavano passare
    {
      const sposta = (f, r) => { const w = f[r] || (f.spost && typeof f.spost[r] === 'number' ? f.centro.map((v) => v + f.spost[r]) : f.centro); return w; };
      for (const r of REG) for (const y of [2027, 2028, 2029, 2030]) for (const j of DATI_REALI.terreno.lavori) {
        const t = Ot.stagione(y, r).find((q) => q.lavoro === j.id); if (!t) continue;
        const w = sposta(j.finestra, r);
        uguali(t.finestra, [y * 24 + w[0] - 1, y * 24 + w[1] - 1], `${r} ${y}: finestra di ${j.id} secondo la regione`);
      }
      ok(DATI_REALI.terreno.lavori.some((j) => j.finestra.nord && j.finestra.nord[0] !== j.finestra.centro[0]), 'ci sono lavori con una finestra diversa a Nord');
      // striscia: i letti sconosciuti si scartano, la dose conta solo quelli del lotto
      const ds = clona(DATI_REALI); ds.terreno.lavori.find((j) => j.id === 'te-striscia').letti = ['P2', 'P9'];
      const ts = carica(ds).ORTO.stagione(2027, 'centro').find((t) => t.lavoro === 'te-striscia'), L2 = Ot.letti.find((l) => l.id === 'P2');
      uguali([ts.letti, ts.kg], [['P2'], Math.round(DATI_REALI.terreno.lavori.find((j) => j.id === 'te-striscia').kgm2 * L2.w * L2.h * 2) / 2], 'striscia: solo i letti del lotto');
      // dose per pianta: per posto o per m2 (spalliere: 14 kg), una pianta alla volta
      let conM2 = 0;
      for (const x of ['alberi', 'aromatiche', 'fiori'].flatMap((l) => DATI_REALI[l]).filter((q) => q.impianto === 'nuovo' && q.arricchimento && q.arricchimento.anni && q.posti.length)) {
        const A = x.arricchimento, att = A.kgPianta !== undefined ? A.kgPianta * x.posti.length : A.kgm2 * x.posti.reduce((a, p) => a + p.w * p.h, 0);
        if (A.kgm2 !== undefined) conM2++;
        const te = Od.stagione(2028, 'centro', { piantate: { [x.id]: PRIMA } }).filter((t) => t.lavoro === A.lavoro);
        uguali(te.map((t) => t.kg), [Math.round(att * 2) / 2], `${x.id}: dose del terreno (${A.kgPianta !== undefined ? 'per posto' : 'per m2'})`);
      }
      ok(conM2 >= 2, 'dosi per m2 provate');
      uguali(Od.stagione(2028, 'centro', { piantate: { vite: PRIMA, more: PRIMA, rosa: PRIMA } }).find((t) => t.lavoro === 'te-spalliere').kg, 14, 'spalliere insieme: 14 kg');
      // compito Pianta: dose di impianto e prima finestra
      let doppie = 0;
      for (const r of REG) for (const x of ['alberi', 'aromatiche', 'fiori'].flatMap((l) => DATI_REALI[l]).filter((q) => q.impianto === 'nuovo' && q.posti.length)) {
        const w = x.scheda.cal[r].impianto; if (w.length > 1) doppie++;
        const ts2 = Od.stagione(2028, r).concat(Od.stagione(2027, r)).filter((t) => t.pianta === x.id && t.tipo === 'impianto');
        ok(ts2.length > 0 && ts2.every((t) => t.finestra[1] - t.finestra[0] === w[0][1] - w[0][0] && (t.finestra[0] - 24 * t.stagione) === w[0][0] - 1), `${r}: ${x.id}: "Pianta" nella prima finestra di impianto`);
        const kgI = x.arricchimento && x.arricchimento.kgImpianto;
        ok(ts2.every((t) => (typeof kgI === 'number') ? t.kgImpianto === kgI && t.materiali.includes('compost') : t.kgImpianto === undefined), `${r}: ${x.id}: kgImpianto nel compito Pianta`);
      }
      ok(doppie > 0, 'ci sono piante con due finestre di impianto');
      // azioni "dal anno N" non escono prima dell'inizio, nemmeno con da = 0
      const da = clona(DATI_REALI), af = da.azioni.find((a) => a.id === 'az-fico-potatura'); af.anni = { da: 0, ogni: 1 }; af.finestra = { centro: [23, 26] }; // la finestra passa in gennaio 2027: senza il controllo uscirebbe anche dalla stagione 2026
      ok(!carica(da, { senzaPiante: true }).ORTO.stagione(2026, 'centro').some((t) => t.azione === 'az-fico-potatura') && carica(da, { senzaPiante: true }).ORTO.stagione(2027, 'centro').some((t) => t.azione === 'az-fico-potatura'), 'azione con anni: niente prima dell\'inizio');
      // compost degli alberi nuovi con ogni = 1: il primo lavoro resta nell'anno di impianto + 2, non + 1
      const d1 = clona(DATI_REALI); d1.alberi.find((x) => x.id === 'ciliegio').arricchimento.anni.ogni = 1;
      const O1 = carica(d1, { senzaPiante: true }).ORTO;
      uguali([2028, 2029, 2030, 2031].map((y) => O1.stagione(y, 'centro', { piantate: { ciliegio: { anno: 2028, q: 13 } } }).filter((t) => t.lavoro === 'te-alberi').length), [0, 0, 1, 1], 'compost con ogni 1: dal secondo anno dopo la messa a dimora');
      // alberi già presenti: gli anni contano dall'inizio del piano (anni.da, anni.ogni), non dalla messa a dimora
      for (const x of DATI_REALI.alberi.filter((q) => q.impianto === 'esistente' && q.arricchimento && q.arricchimento.anni && q.arricchimento.lavoro)) {
        for (let y = 2027; y <= 2034; y++) {
          const n = y - 2026, A = x.arricchimento.anni, atteso = n >= A.da && (n - A.da) % A.ogni === 0;
          ok(Od.stagione(y, 'centro').some((t) => t.lavoro === x.arricchimento.lavoro && t.piante.includes(x.id)) === atteso, `${x.id} ${y}: anni del terreno dei già presenti`);
        }
      }
      ok(Od.attiva('fico', { piante: Object.create({ fico: false }) }), 'valore ereditato false non spegne il fico');
      // "nelle buche" solo sui lavori in buca
      for (const r of REG) for (const t of Ot.stagione(2027, r).filter((q) => q.origine === 'terreno' && q.letto)) ok(/, nelle buche$/.test(t.testo) === (t.modo === 'buche'), `${r}: ${t.lavoro}: "nelle buche" solo in buca`);
      ok(Ot.stagione(2027, 'centro').some((t) => t.modo === 'buche' && /nelle buche$/.test(t.testo)), 'almeno un lavoro in buca');
    }
    // az-nasturzio-semi non esiste più: un segno vecchio resta nello stato e non fa danni; la semina è il compito Pianta
    {
      const mem = () => { const d = {}; return { d, getItem: (k) => (k in d ? d[k] : null), setItem: (k, v) => { d[k] = String(v); }, removeItem: (k) => { delete d[k]; } }; };
      const segni = { '2027:az-nasturzio-semi': '2027-05-10' }, sv = mem(); sv.d['orto50.v2'] = JSON.stringify({ fatti: segni });
      const o = carica(DATI_REALI, { senzaPiante: true }).ORTO, dep = o.deposito(sv), st = dep.carica();
      uguali(st.fatti, segni, 'segno su az-nasturzio-semi tenuto');
      dep.salva(st); uguali(JSON.parse(sv.d['orto50.v2']).fatti, segni, 'segno su az-nasturzio-semi risalvato');
      let g; try { g = o.daFare(2027, 5, 'centro', st.fatti); } catch (e) { g = null; }
      ok(g && !Object.values(g.gruppi).flat().some((t) => /nasturzio-semi/.test(t.id)), 'segno su az-nasturzio-semi: nessun compito, nessun errore');
      ok(!DATI_REALI.azioni.some((a) => a.id === 'az-nasturzio-semi') && o.compiti(2027, 4, 'centro').some((t) => t.id === '2027:pianta-nasturzio'), 'nasturzio: solo il compito Pianta');
    }
    // pesco: la primavera senza rame, il rame dopo la caduta delle foglie e con avviso
    {
      const prev = DATI_REALI.azioni.find((a) => a.id === 'az-pesco-prev'), rame = DATI_REALI.azioni.find((a) => a.id === 'az-pesco-rame');
      ok(!/rame/i.test(prev.testo) && prev.finestra.centro[0] <= 8, 'az-pesco-prev: niente rame nel testo di primavera');
      ok(/rame/i.test(rame.testo) && rame.finestra.centro[0] >= 21 && rame.prodotto && rame.prodotto.sostanza === 'rame', 'az-pesco-rame: autunno e blocco prodotto');
      const t = Od.stagione(2028, 'centro', { piantate: { pesco: PRIMA } }).find((q) => q.azione === 'az-pesco-rame');
      ok(t && t.avviso === win.ORTOMOTORE.AVVISO && t.finestra[0] >= 2028 * 24 + 20, 'az-pesco-rame: avviso presente, a fine anno');
      // ogni testo di prevenzione che nomina un prodotto ha l'avviso nel compito
      const PROD = /\b(?:rame|zolfo|neem|sapone|equiset\w*|macerat\w*|bicarbonato|decott\w*|infus\w*|olio di)\b/i;
      const tutti = Od.stagione(2028, 'centro', { piantate: Object.fromEntries(idPiante(DATI_REALI).map((i) => [i, PRIMA])) }).concat(Od.stagione(2029, 'centro', { piantate: Object.fromEntries(idPiante(DATI_REALI).map((i) => [i, PRIMA])) }));
      const nom = tutti.filter((q) => q.origine === 'azione' && (q.categoria === 'prevenzione' || q.categoria === 'controllo') && PROD.test(q.testo));
      ok(nom.length >= 10 && nom.every((q) => q.avviso && q.prodotto), 'prevenzione che nomina un prodotto: avviso presente');
    }
    // Xylella: nessuna frase che suoni come permesso; rosmarino e alloro come gli altri ospiti autorizzati
    {
      const rec = (id) => ['alberi', 'aromatiche', 'fiori'].flatMap((l) => DATI_REALI[l]).find((x) => x.id === id);
      const Q = /prima di comprare chiedi al servizio fitosanitario regionale quali varietà sono ammesse nella tua zona/i;
      for (const id of ['olivo', 'ciliegio', 'albicocco', 'prugno', 'pesco', 'mandorlo']) ok(Q.test(rec(id).xylella.testo), `${id}: Xylella: chiedi prima quali varietà sono ammesse`);
      ok(Q.test(rec('olivo').scheda.varieta) && !/Leccino|FS17|Lecciana|Leccio del Corno|indicate per le zone/.test(JSON.stringify(DATI_REALI.alberi)), 'nessuna varietà indicata per le zone delimitate');
      for (const id of ['ciliegio', 'mandorlo', 'rosmarino', 'alloro']) uguali(rec(id).xylella.stato, 'autorizzata-fuori-fascia', `${id}: stato Xylella`);
      uguali(rec('rosmarino').xylella.testo, rec('alloro').xylella.testo, 'rosmarino e alloro: stesso testo');
    }
    // dati vecchi senza terreno: nessun compito del terreno, nessun errore
    const dv = clona(DATI); delete dv.terreno;
    ok(carica(dv).ORTO.stagione(2027, 'centro').every((t) => t.origine !== 'terreno'), 'dati senza terreno: nessun lavoro');
    const dr = clona(DATI_REALI); dr.terreno = { lavori: 'x' };
    ok(carica(dr).ORTO.stagione(2027, 'centro').every((t) => t.origine !== 'terreno'), 'terreno storto: nessun lavoro');
  }

  return { n, falliti };
}

if (process.argv.includes('--suite')) {
  const { n, falliti } = suite();
  falliti.slice(0, 12).forEach((f) => console.log('FALLITO: ' + f));
  console.log(falliti.length ? `${falliti.length} falliti su ${n}` : `OK ${n} verifiche`);
  process.exit(falliti.length ? 1 : 0);
}

// ---- esecuzione completa: prove + rotture volute ----
const base = suite();
base.falliti.slice(0, 12).forEach((f) => console.log('FALLITO: ' + f));
console.log(base.falliti.length ? `prove: ${base.falliti.length} falliti su ${base.n}` : `prove: OK ${base.n} verifiche`);
if (base.falliti.length) process.exit(1);

const src = fs.readFileSync(MOTORE, 'utf8');
const rotture = [
  ['ciclo fisso a 3 anni', 'mod(stagione - opzioni(o).annoInizio, CICLO)', 'mod(stagione - opzioni(o).annoInizio, 3)'],
  ['settori fissi A B C', 'return SETTORI.filter(', "return ['A', 'B', 'C'].filter("],
  ['anno della vista fisso a 3', 'u.anno <= CICLO', 'u.anno <= 3'],
  ['spostamento dx ignorato', 'x: b.dx + b.settori[z]', 'x: b.settori[z]'],
  ['larghezza del letto fissa', 'w: b.letto.w, h: b.letto.h', 'w: 3, h: b.letto.h'],
  ['semina autunnale non spostata all\'anno prima', 'w[0] -= 24; w[1] -= 24;', 'w[0] -= 0; w[1] -= 0;'],
  ['avviso prodotto tolto', 'b.avviso = AVVISO;', "b.avviso = '';"],
  ['stagioni prima dell\'inizio generate', 'if (s >= o.annoInizio) out = out.concat', 'if (true) out = out.concat'],
  ['cura pre-inizio di vite e fico tolta', 'else if (s === o.annoInizio - 1) out =', 'else if (false) out ='],
  ['preferenze v1 non migrate', 's.ui = pulisciUi(v1);', ';'],
  ['ui non filtrata', 'if (u.tema === \'chiaro\' || u.tema === \'scuro\') o.tema = u.tema;', 'o.tema = u.tema;'],
  ['id con la data (non stabile)', "id: s + ':' + t.id + ':' + tipo + (", "id: s + ':' + t.id + ':' + tipo + ':' + w[0] + ("],
  ['raccolto del perenne prima della messa a dimora', 'a = Math.max(a, fineMessa + 1);', ';'],
  ['dose nel testo del prodotto', "nota: a.prodotto.nota || ''", "nota: (a.prodotto.nota || '') + ' 5 g/l'"],
  ['data di raccolto massima = minima', 'sommaGiorni(iso, gi.max)', 'sommaGiorni(iso, gi.min)'],
  ['finestra regionale (win) ignorata', 'if (okFin(w)) { from = w[0]; to = w[1]; }', 'if (false) { from = w[0]; to = w[1]; }'],
  ['segno vecchio non attivo migrato lo stesso', 'if (!m || !fatto[k] ||', 'if (!m ||'],
  ['anno di impianto ignorato', 'var da = Number.isInteger(p.annoImpianto) ? p.annoImpianto : o.annoInizio;', 'var da = o.annoInizio;'],
  ['pianta esistente rimessa a dimora', 'if (!esiste && (n === 1 ||', 'if ((n === 1 ||'],
  ['gruppo in due blocchi non rifiutato', "throw new Error('ORTO: gruppo '", "console.log('ORTO: gruppo '"],
  ['ciclo diverso fra blocchi non rifiutato', "if (len !== n) throw new Error(", "if (false) throw new Error("],
  ['settore doppio fra blocchi non rifiutato', "if (sett[z]) throw new Error(", "if (false) throw new Error("],
  ['striscia doppia fra blocchi non rifiutata', "if (strisce[p.id]) throw new Error(", "if (false) throw new Error("],
  ['righe diverse fra blocchi non rifiutate', "!== righe) throw", "=== 'x') throw"],
  ['solo il primo blocco letto', 'bl.forEach(function (b) {\n      b.striscia.forEach', 'bl.slice(0, 1).forEach(function (b) {\n      b.striscia.forEach'],
  ['regione di default Centro', "var REGIONE_NUOVO = 'sud';", "var REGIONE_NUOVO = 'centro';"],
  ['regione salvata sovrascritta dal default', 'if (REGIONI.indexOf(x.regione) >= 0) s.regione = x.regione;', ';'],
  ['valore non oggetto senza copia', "typeof raw !== 'object' || Array.isArray(raw))) { corrotto = true;", "typeof raw !== 'object' || Array.isArray(raw))) { corrotto = false;"],
  ['pianta nuova accesa di default', "return Object.prototype.hasOwnProperty.call(o.piantate, id);", "return o.piante[id] !== false;"],
  ['pianta nuova accesa da piante.vite = true', "return Object.prototype.hasOwnProperty.call(o.piantate, id);", "return Object.prototype.hasOwnProperty.call(o.piantate, id) || o.piante[id] === true;"],
  ['pianta esistente spenta di default', "return o.piante[id] !== false;\n    }", "return o.piante[id] === true;\n    }"],
  ['piantate non valide accettate', "Number.isInteger(v.q) && v.q >= 1 && v.q <= 24) out[k]", "true) out[k]"],
  ['piantate: la data non è nella chiave della cache', "o.piantate[q].anno + '/' + o.piantate[q].q", "''"],
  ['piantate: lo stato salvato senza piantate', "s.piantate = pulisciPiantate(x.piantate);", ";"],
  ['compiti già finiti prima della messa a dimora', "b.finestra[1] < dataImpianto(a.pianta, o)) return;", "false) return;"],
  ['compost del primo anno subito', "s - o.piantate[id].anno < 2 ||", "s - o.piantate[id].anno < 1 ||"],
  ['id del gruppo senza le piante', "b.id += ':' + ids.slice().sort().join('+');", ";"],
  ['finestra del terreno senza regione', "var w = finRegione(j.finestra, r);\n        if (!w || (j.soloAnno1", "var w = finRegione(j.finestra, 'centro');\n        if (!w || (j.soloAnno1"],
  ['striscia con letti sconosciuti', "var ar = 0, ok = j.letti.filter(function (l) { return lettoPer[l]; });", "var ar = 0, ok = j.letti.slice();"],
  ['dose per m2 con i posti', "A.kgm2 * posti.reduce(function (a, p) { return a + p.w * p.h; }, 0)", "A.kgm2 * posti.length"],
  ['kgImpianto tolto dal compito Pianta', "if (typeof A.kgImpianto === 'number') { b.kgImpianto", "if (false) { b.kgImpianto"],
  ['compito Pianta nell\'ultima finestra', "w = (cal.impianto || [])[0];", "w = (cal.impianto || []).slice(-1)[0];"],
  ['azioni con anni prima dell\'inizio', "        if (a.anni && n < 1) return;\n", ""],
  ['"nelle buche" tolto', " + (j.modo === 'buche' ? ', nelle buche' : '')", ""],
  ['chiavi estranee dello stato accettate', "if (Object.prototype.hasOwnProperty.call(p, k) && typeof p[k] === 'boolean') out[k] = p[k]; });", "if (typeof p[k] === 'boolean') out[k] = p[k]; });"],
  ['non booleani accettati nello stato', "&& typeof p[k] === 'boolean') out[k] = p[k]; });", "&& p[k] !== undefined) out[k] = p[k]; });"],
  ['compito Pianta anche per le piante accese', "|| attiva(x.id, o) || !(x.posti || []).length) return;", "|| !(x.posti || []).length) return;"],
  ['compito Pianta anche senza posti', "attiva(x.id, o) || !(x.posti || []).length) return;", "attiva(x.id, o)) return;"],
  ['compito Pianta prima dell\'inizio tolto', "stagioneAzioni(s, r, o).concat(stagionePianta(s, r, o))", "stagioneAzioni(s, r, o)"],
  ['lavori del primo anno ripetuti', "(j.soloAnno1 && n !== 1)", "(j.soloAnno1 && n < 1)"],
  ['terreno degli alberi spenti', "|| !A.anni || !attiva(id, o)) return;", "|| !A.anni) return;"],
  ['anni del terreno ignorati', "(n < A.anni.da || (n - A.anni.da) % A.anni.ogni !== 0)) return;", "false) return;"],
  ['dose degli alberi per pianta sbagliata', "A.kgPianta * posti.length", "A.kgPianta"],
  ['kg del terreno non arrotondati', "Math.round(kg * 2) / 2", "kg"],
  ['lavoro nel settore sbagliato', "var settore = settoreDi(j.gruppo, s, o),", "var settore = settoreDi(j.gruppo, s + 1, o),"],
  ['lavori del terreno tolti dalla stagione', "stagioneAzioni(s, r, o), stagioneTerreno(s, r, o), stagionePianta(s, r, o));", "stagioneAzioni(s, r, o), stagionePianta(s, r, o));"],
  ['gruppo Terreno fuori dall\'ordine', "['ritardo', 'terreno', 'semina'", "['ritardo', 'semina'"],
  ['cache senza le piante', ".sort().map(function (q) { return q + (o.piante[q] ? '+' : '-'); }).join(',')", ".sort().map(function (q) { return ''; }).join(',')"],
  ['storage corrotto non gestito', 'if (e instanceof SyntaxError) corrotto = true; else ok = false; return null;', 'throw e;']
];
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rotture-'));
let male = 0, nDati = 0;
try {
  for (const [nome, da, a] of rotture) {
    if (!src.includes(da)) { console.log(`ROTTURA NON APPLICABILE: ${nome}`); male++; continue; }
    const f = path.join(tmp, 'm.js'); fs.writeFileSync(f, src.replace(da, a));
    const r = spawnSync(process.execPath, [fileURLToPath(import.meta.url), '--suite'], { env: { ...process.env, MOTORE: f }, encoding: 'utf8', timeout: 60000 });
    const cattura = r.status !== 0;
    console.log(`rottura "${nome}": ${cattura ? 'prove FALLITE (bene)' : 'prove ANCORA VERDI (male)'}`);
    if (!cattura) male++;
  }
  // rotture dei dati (geometria e rotazione stanno lì): le prove devono accorgersene con il motore intatto
  const rotturaDati = [
    ['rotazione del settore C scambiata', (d) => { d.blocchi[0].rotazione.C = ['R', 'L', 'N', 'S']; }],
    ['letto B spostato di 10 cm', (d) => { d.blocchi[0].settori.B = 3.6; }],
    ['riga 2 spostata', (d) => { d.blocchi[0].righe['2'] = 2.9; }],
    ['striscia P3 accorciata', (d) => { d.blocchi[0].striscia[2].w = 3; }],
    ['ritorno anticipato della stessa famiglia nel settore D', (d) => { d.blocchi[1].rotazione.D = ['N', 'L', 'N', 'R']; }],
    ['settore G con un gruppo di O1', (d) => { d.blocchi[2].rotazione.G = ['Z', 'Y', 'U', 'S']; }]
  ];
  for (const [nome, f] of rotturaDati) {
    nDati++; const d = clona(DATI_REALI); f(d);
    const fd = path.join(tmp, 'd.json'); fs.writeFileSync(fd, JSON.stringify(d));
    const r = spawnSync(process.execPath, [fileURLToPath(import.meta.url), '--suite'], { env: { ...process.env, DATI: fd }, encoding: 'utf8', timeout: 60000 });
    const cattura = r.status !== 0;
    console.log(`rottura dati "${nome}": ${cattura ? 'prove FALLITE (bene)' : 'prove ANCORA VERDI (male)'}`);
    if (!cattura) male++;
  }
} finally { fs.rmSync(tmp, { recursive: true, force: true }); }
console.log(male ? `${male} rotture non catturate` : `tutte le ${rotture.length + nDati} rotture catturate`);
process.exit(male ? 1 : 0);
