// node prova-motore.mjs  -> prove del motore + 8 rotture volute (devono far fallire le prove). Esce 0 solo se tutto è come previsto.
// node prova-motore.mjs --suite  -> solo le prove (usato per le rotture; MOTORE=percorso sceglie il file da provare)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const QUI = path.dirname(fileURLToPath(import.meta.url));
const MOTORE = process.env.MOTORE || path.join(QUI, 'orto-motore.js');
const DATI = JSON.parse(fs.readFileSync(process.env.DATI || path.join(QUI, 'orto-dati.json'), 'utf8')); // DATI=percorso: prova un'altra copia dei dati
const clona = (x) => JSON.parse(JSON.stringify(x));

function carica(dati) {
  const win = { ORTO_DATI: clona(dati) };
  vm.runInNewContext(fs.readFileSync(MOTORE, 'utf8'), { window: win }, { filename: MOTORE });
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
      ok(!win.compiti(2027, m, r, { piante: { vite: false, fico: true } }).some((t) => t.pianta === 'vite'), `vite spenta ${r} ${m}`);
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
    const tutti = (opz) => { const s = new Set(); for (let m = 1; m <= 12; m++) win.compiti(2028, m, 'centro', opz).forEach((t) => { if (t.pianta) s.add(t.pianta); }); return [...s].sort(); };
    uguali(tutti(), ['fico', 'vite'], 'vite e fico accesi di default');
    uguali(tutti({ piante: { vite: false, fico: true } }), ['fico'], 'vite spenta');
    uguali(tutti({ piante: { vite: false, fico: false } }), [], 'entrambi spenti');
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
    uguali([st.annoInizio, st.regione, st.piante, st.fatti], [2027, 'centro', { vite: true, fico: true }, {}], 'stato vuoto');
    st.regione = 'nord'; st.fatti['2027:L2-lenticchie:semina'] = '2027-02-10'; st.piante.vite = false; st.annoInizio = 2028;
    ok(dep.salva(st) === true && 'orto50.v2' in s.d, 'salva sotto orto50.v2');
    o = W(); const st2 = o.deposito(s).carica();
    uguali([st2.regione, st2.fatti, st2.piante.vite, st2.annoInizio], ['nord', { '2027:L2-lenticchie:semina': '2027-02-10' }, false, 2028], 'ricarica');
    uguali(o.impostazioni().annoInizio, 2028, 'annoInizio applicato al motore');
    // bloccato
    const bloc = { getItem() { throw new Error('SecurityError'); }, setItem() { throw new Error('quota'); }, removeItem() { throw new Error('x'); } };
    const db = W().deposito(bloc); const sb = db.carica();
    ok(sb.annoInizio === 2027 && db.stato().ok === false && db.salva(sb) === false, 'storage bloccato tollerato');
    ok(W().deposito(null).carica().regione === 'centro', 'senza storage');
    // corrotto
    const sc = mem(); sc.d['orto50.v2'] = '{"fatti":'; const dc = W().deposito(sc); const x = dc.carica();
    ok(x.annoInizio === 2027 && dc.stato().corrotto === true && sc.d['orto50.v2.corrotto'] === '{"fatti":', 'JSON corrotto -> default e copia');
    // tipi sbagliati
    const sw = mem(); sw.d['orto50.v2'] = JSON.stringify({ annoInizio: '2030', regione: 'luna', vista: 5, piante: { vite: 'si' }, fatti: { a: 5, b: 'domani', c: '2027-02-31', ok: '2027-03-01', [('k').repeat(300)]: '2027-03-01' } });
    const xw = W().deposito(sw).carica();
    uguali([xw.annoInizio, xw.regione, xw.vista, xw.piante, xw.fatti], [2027, 'centro', '', { vite: true, fico: true }, { ok: '2027-03-01' }], 'campi non validi scartati');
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
    const PREPARA = ['az-compost-solanacee', 'az-compost-cucurbiti', 'az-tutori', 'az-nasturzio-semi'];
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
  ['rotazione del settore C scambiata', "C: ['R', 'L', 'S']", "C: ['L', 'R', 'S']"],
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
  ['storage corrotto non gestito', 'if (e instanceof SyntaxError) corrotto = true; else ok = false; return null;', 'throw e;']
];
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rotture-'));
let male = 0;
try {
  for (const [nome, da, a] of rotture) {
    if (!src.includes(da)) { console.log(`ROTTURA NON APPLICABILE: ${nome}`); male++; continue; }
    const f = path.join(tmp, 'm.js'); fs.writeFileSync(f, src.replace(da, a));
    const r = spawnSync(process.execPath, [fileURLToPath(import.meta.url), '--suite'], { env: { ...process.env, MOTORE: f }, encoding: 'utf8', timeout: 60000 });
    const cattura = r.status !== 0;
    console.log(`rottura "${nome}": ${cattura ? 'prove FALLITE (bene)' : 'prove ANCORA VERDI (male)'}`);
    if (!cattura) male++;
  }
} finally { fs.rmSync(tmp, { recursive: true, force: true }); }
console.log(male ? `${male} rotture non catturate` : `tutte le ${rotture.length} rotture catturate`);
process.exit(male ? 1 : 0);
