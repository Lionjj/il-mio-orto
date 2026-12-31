/* Motore dell'orto: logica pura, script classico, nessun DOM e nessuna rete.
   Da incollare inline nella pagina DOPO un blocco che definisce  window.ORTO_DATI = {...orto-dati.json...}.
   Espone window.ORTOMOTORE (fabbrica), window.ORTO (istanza) e window.compiti.
   Mezzi mesi: 1..24 (1 = 1-15 gen). Una finestra [a,b] può avere b>24 (anno dopo) e un tile from<1 (autunno prima). */
(function () {
  'use strict';

  var AVVISO = 'Solo se serve. Usa esclusivamente un prodotto autorizzato in Italia per uso non professionale, per questa coltura e questa malattia. Dosi, numero di trattamenti e protezioni: segui l\'etichetta. Mai durante la fioritura o con api in volo, nemmeno sulle erbe fiorite vicine. Prima di raccogliere rispetta i giorni di carenza indicati in etichetta.';
  var AVVISO_DERIVA = 'Attenzione alla deriva: il basilico accanto si mangia in foglia';
  var NOTA_ANTICIPO = 'per il piano dell\'anno prossimo';
  var CHIAVE = 'orto50.v2', CHIAVE_V1 = 'orto50:v1';
  var REGIONI = ['nord', 'centro', 'sud'];
  var REGIONE_NUOVO = 'sud'; // solo per chi non ha nulla di salvato: una regione salvata vince sempre
  var MESI = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
  var ANNO_INIZIO_DEFAULT = 2027;
  var REIMPIANTO_ANNUALE = { topinambur: true }; // si riscavano e si rimettono 2 tuberi ogni inverno
  var GRUPPI_ORDINE = ['ritardo', 'terreno', 'semina', 'raccolta', 'cure', 'prevenzione', 'alberi', 'fatte'];
  var GRUPPI_NOMI = { ritardo: 'In ritardo', terreno: 'Terreno', semina: 'Semina e trapianto', raccolta: 'Raccolta', cure: 'Cure', prevenzione: 'Prevenzione', alberi: 'Alberi e vite', fatte: 'Fatte' };
  var KIND_TIPO = { semProt: 'semina-riparo', semCampo: 'semina', trapianto: 'trapianto' };
  var KIND_TESTO = { 'semina-riparo': 'Semina al riparo', semina: 'Semina in campo', trapianto: 'Trapianto', raccolta: 'Raccolta', sfalcio: 'Sfalcio' };
  var MAX_FATTI = 5000, MAX_RAW = 1000000;

  // Geometria e rotazione stanno nei dati (dati.blocchi: uno o più blocchi), in metri (origine NW, x a est, y a sud). Vedi piano-orto.md sez. 1 e 3.
  // Una striscia può essere vuota. Settori, strisce e letti hanno id unici fra tutti i blocchi; il ciclo è lungo uguale ovunque
  // e ogni gruppo sta in un solo settore all'anno, contando tutti i blocchi insieme.
  function bloccoValido(b) {
    if (!b || typeof b !== 'object' || typeof b.dx !== 'number' || typeof b.dy !== 'number' || !isFinite(b.dx) || !isFinite(b.dy) || !b.settori || !b.righe || !b.letto || !b.rotazione || !Array.isArray(b.striscia)) throw new Error('ORTO: ogni blocco ha dx, dy, settori, righe, letto, rotazione, striscia');
    var ids = Object.keys(b.rotazione), n = ids.length ? b.rotazione[ids[0]].length : 0;
    if (n < 1 || ids.some(function (z) { return !Array.isArray(b.rotazione[z]) || b.rotazione[z].length !== n || !(z in b.settori); })) throw new Error('ORTO: rotazione incoerente con i settori');
    return b;
  }
  function bloccoDi(dati) {
    var bl = Array.isArray(dati.blocchi) ? dati.blocchi : [];
    if (!bl.length) throw new Error('ORTO: serve almeno un blocco in dati.blocchi');
    bl.forEach(bloccoValido);
    var n = null, sett = {}, strisce = {}, righe = Object.keys(bl[0].righe).sort().join(), anno = [];
    bl.forEach(function (b) {
      Object.keys(b.rotazione).forEach(function (z) {
        var len = b.rotazione[z].length;
        if (n === null) n = len;
        if (len !== n) throw new Error('ORTO: ciclo di lunghezza diversa fra i settori');
        if (sett[z]) throw new Error('ORTO: settore ' + z + ' in due blocchi');
        sett[z] = 1;
        b.rotazione[z].forEach(function (g, y) { anno[y] = anno[y] || {}; if (anno[y][g]) throw new Error('ORTO: gruppo ' + g + ' in due settori nello stesso anno'); anno[y][g] = 1; });
      });
      b.striscia.forEach(function (p) { if (strisce[p.id]) throw new Error('ORTO: striscia ' + p.id + ' doppia'); strisce[p.id] = 1; });
      if (Object.keys(b.righe).sort().join() !== righe) throw new Error('ORTO: i blocchi hanno righe diverse');
    });
    return bl;
  }
  function lettiGeometria(bl) {
    var out = [];
    bl.forEach(function (b) {
      b.striscia.forEach(function (p) { out.push({ id: p.id, zona: 'P', x: b.dx + p.x, y: b.dy + p.y, w: p.w, h: p.h }); });
      Object.keys(b.rotazione).forEach(function (z) {
        Object.keys(b.righe).forEach(function (r) { out.push({ id: z + r, zona: z, riga: +r, x: b.dx + b.settori[z], y: b.dy + b.righe[r], w: b.letto.w, h: b.letto.h }); });
      });
    });
    return out;
  }

  /* ---------- aritmetica dei mezzi mesi ---------- */
  function fl(n, d) { return Math.floor(n / d); }
  function mod(n, d) { return ((n % d) + d) % d; }
  // indice assoluto di (anno, mezzo mese 1..24); h fuori da 1..24 scivola nell'anno vicino
  function abs(anno, h) { return anno * 24 + (h - 1); }
  function hm(a) { var h = mod(a, 24) + 1; return { anno: fl(a, 24), mezzo: h, mese: Math.ceil(h / 2) }; }
  function meseDi(a) { var x = hm(a); return x.anno * 12 + x.mese - 1; } // indice mese assoluto
  function mesiIn(a, b) { var out = [], m; for (m = meseDi(a); m <= meseDi(b); m++) out.push({ anno: fl(m, 12), mese: mod(m, 12) + 1 }); return out; }
  function mezziDelMese(anno, mese) { return [abs(anno, mese * 2 - 1), abs(anno, mese * 2)]; }
  function okFin(w) { return Array.isArray(w) && w.length === 2 && isFinite(w[0]) && isFinite(w[1]) && w[0] <= w[1]; }
  function mezzoTesto(h) { h = mod(h - 1, 24) + 1; return (h % 2 ? 'inizio ' : 'fine ') + MESI[Math.ceil(h / 2) - 1]; }

  function isoValido(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s));
    if (!m) return null;
    var y = +m[1], mo = +m[2], d = +m[3], t = new Date(Date.UTC(y, mo - 1, d));
    if (t.getUTCFullYear() !== y || t.getUTCMonth() !== mo - 1 || t.getUTCDate() !== d) return null;
    return { anno: y, mese: mo, giorno: d, t: t.getTime() };
  }
  function isoDa(t) { return new Date(t).toISOString().slice(0, 10); }
  function sommaGiorni(iso, n) { var p = isoValido(iso); return isoDa(p.t + n * 86400000); } // UTC: l'ora legale non sposta il giorno

  function clona(x) { return JSON.parse(JSON.stringify(x)); }
  function bordo(v, lo, hi) { return typeof v === 'number' && isFinite(v) && v >= lo && v <= hi; }

  /* ---------- fabbrica ---------- */
  function crea(dati) {
    if (!dati || !Array.isArray(dati.tiles) || !dati.crops) throw new Error('ORTO: dati mancanti');
    var imp = { annoInizio: ANNO_INIZIO_DEFAULT, piante: {}, piantate: {} };
    var cache = {};
    var blocchi = bloccoDi(dati), ROTAZIONE = {};
    blocchi.forEach(function (b) { Object.keys(b.rotazione).forEach(function (z) { ROTAZIONE[z] = b.rotazione[z]; }); });
    var SETTORI = Object.keys(ROTAZIONE), CICLO = ROTAZIONE[SETTORI[0]].length;
    var letti = lettiGeometria(blocchi), lettoPer = {};
    letti.forEach(function (l) { lettoPer[l.id] = l; });
    var tileDi = {};
    dati.tiles.forEach(function (t) { tileDi[t.id] = t; });
    var perDi = {};
    (dati.perennials || []).forEach(function (p) { perDi[p.id] = p; });
    // Piante gestite: alberi, aromatiche, fiori e le due vecchie voci dati.piante. Una pianta "nuova" resta spenta finché lo stato non dice piante[id] = true;
    // una "esistente" (o una voce vecchia) è accesa salvo piante[id] = false.
    var PIANTE_DATI = [], IMPIANTO = {};
    ['alberi', 'aromatiche', 'fiori'].forEach(function (l) {
      (dati[l] || []).forEach(function (x) { if (!x || typeof x.id !== 'string' || Object.prototype.hasOwnProperty.call(IMPIANTO, x.id)) return; IMPIANTO[x.id] = x.impianto === 'nuovo' ? 'nuovo' : 'esistente'; PIANTE_DATI.push(x); });
    });
    (dati.piante || []).forEach(function (x) { if (x && typeof x.id === 'string' && !Object.prototype.hasOwnProperty.call(IMPIANTO, x.id)) IMPIANTO[x.id] = 'esistente'; });
    function pulisciPiante(p) {
      var out = {};
      if (!p || typeof p !== 'object' || Array.isArray(p)) return out;
      Object.keys(IMPIANTO).forEach(function (k) { if (Object.prototype.hasOwnProperty.call(p, k) && typeof p[k] === 'boolean') out[k] = p[k]; });
      return out;
    }
    // Piantate: solo questo attiva una pianta nuova ({anno, q}: anno e mezzo mese 1-24 della messa a dimora). piante[id] === false spegne soltanto una pianta esistente;
    // ogni altro valore di piante per una pianta nuova resta nello stato salvato ma non conta.
    function pulisciPiantate(p) {
      var out = {};
      if (!p || typeof p !== 'object' || Array.isArray(p)) return out;
      Object.keys(IMPIANTO).forEach(function (k) {
        var v = Object.prototype.hasOwnProperty.call(p, k) ? p[k] : null;
        if (IMPIANTO[k] !== 'nuovo' || !v || typeof v !== 'object' || Array.isArray(v)) return;
        if (Number.isInteger(v.anno) && v.anno >= 2000 && v.anno <= 2100 && Number.isInteger(v.q) && v.q >= 1 && v.q <= 24) out[k] = { anno: v.anno, q: v.q };
      });
      return out;
    }
    function attiva(id, o) {
      if (IMPIANTO[id] === 'nuovo') return Object.prototype.hasOwnProperty.call(o.piantate, id);
      return o.piante[id] !== false;
    }
    function dataImpianto(id, o) { var v = o.piantate[id]; return v ? abs(v.anno, v.q) : null; }

    function opzioni(o) {
      var ai = o && o.annoInizio !== undefined ? o.annoInizio : imp.annoInizio;
      return { annoInizio: ai, piante: pulisciPiante((o && o.piante) || imp.piante), piantate: pulisciPiantate((o && o.piantate) || imp.piantate) };
    }
    function reg(r) { return REGIONI.indexOf(r) >= 0 ? r : 'centro'; }
    function imposta(p) {
      if (p && p.annoInizio !== undefined) {
        if (!(Number.isInteger(p.annoInizio) && p.annoInizio >= 2000 && p.annoInizio <= 2100)) throw new Error('annoInizio non valido');
        imp.annoInizio = p.annoInizio;
      }
      if (p && p.piante) { var np = pulisciPiante(p.piante); Object.keys(np).forEach(function (k) { imp.piante[k] = np[k]; }); }
      if (p && p.piantate && typeof p.piantate === 'object' && !Array.isArray(p.piantate)) {
        var pp = pulisciPiantate(p.piantate);
        Object.keys(pp).forEach(function (k) { imp.piantate[k] = pp[k]; });
        Object.keys(IMPIANTO).forEach(function (k) { if (Object.prototype.hasOwnProperty.call(p.piantate, k) && p.piantate[k] === null) delete imp.piantate[k]; }); // null toglie la messa a dimora
      }
      cache = {};
      return clona(imp);
    }

    /* ---- rotazione ---- */
    function annoPiano(stagione, o) { return mod(stagione - opzioni(o).annoInizio, CICLO) + 1; }
    function gruppoDi(settore, stagione, o) { return ROTAZIONE[settore][annoPiano(stagione, o) - 1]; }
    function settoreDi(gruppo, stagione, o) { return SETTORI.filter(function (z) { return gruppoDi(z, stagione, o) === gruppo; })[0]; }

    /* ---- finestre regionali: esplicito, poi spostamento, poi Centro ---- */
    function finRegione(f, r) {
      if (!f) return null;
      if (okFin(f[r])) return f[r].slice();
      if (f.spost && typeof f.spost[r] === 'number' && okFin(f.centro)) return [f.centro[0] + f.spost[r], f.centro[1] + f.spost[r]];
      return okFin(f.centro) ? f.centro.slice() : null;
    }
    function colturaDi(id, extra) { return (extra ? (dati.extras || {})[id] : dati.crops[id]) || dati.crops[id] || (dati.extras || {})[id]; }
    function calCol(c, r, kind) { var cr = c.cal[r] || c.cal.centro; return (cr && cr[kind]) || []; }
    function certCol(c, r, kind, i) { var cc = c.calCert && (c.calCert[r] || c.calCert.centro); var l = cc && cc[kind]; return l && l[i] === 'f' ? 'fonte' : 'indicativo'; }

    // periodo del tile in una regione, con from/to; estendibileA vale solo dove non c'è win
    function periodo(t, r) {
      var w = t.win && t.win[r], from = t.from, to = t.to;
      if (okFin(w)) { from = w[0]; to = w[1]; } else if (t.estendibileA) to = Math.max(to, t.estendibileA);
      return { from: from, to: to };
    }

    /* ---- generazione per stagione ---- */
    function task(base, s, r) {
      base.stagione = s; base.regione = r; base.certezza = base.certezza || 'indicativo';
      return base;
    }

    function stagioneTile(s, r, o) {
      var out = [], ai = o.annoInizio, anno1 = s === ai;
      dati.tiles.forEach(function (t) {
        var settore = settoreDi(t.group, s, o), letto = settore + t.row;
        var c = colturaDi(t.crop, t.extra), per = periodo(t, r);
        var usa = {}; Object.keys(t.usa || {}).forEach(function (k) { usa[k] = t.usa[k]; });
        if (anno1 && t.usaAnno1) Object.keys(t.usaAnno1).forEach(function (k) { usa[k] = t.usaAnno1[k]; });
        var dove = 'aiuola ' + letto;
        function finKind(kind, idx) {
          var w = calCol(c, r, kind)[idx];
          if (!okFin(w)) return null;
          w = w.slice();
          // semina autunnale: finestra che inizia dopo la fine del tile = autunno dell'anno prima
          if (kind !== 'raccolta' && per.from < 1 && w[0] > per.to && w[1] <= 24) { w[0] -= 24; w[1] -= 24; }
          return { w: w, cert: certCol(c, r, kind, idx) };
        }
        function metti(tipo, w, cert, extra) {
          var b = { id: s + ':' + t.id + ':' + tipo + (extra && extra.turno && extra.turno !== 't1' ? ':' + extra.turno : ''),
            tipo: tipo, origine: 'tile', tile: t.id, coltura: t.crop, nome: c.nome || t.crop, gruppo: t.group, letto: letto, settore: settore,
            dove: dove, finestra: [abs(s, w[0]), abs(s, w[1])], certezza: cert, priorita: 1, extra: !!t.extra };
          if (extra) Object.keys(extra).forEach(function (k) { b[k] = extra[k]; });
          b.testo = (KIND_TESTO[tipo] || tipo) + ': ' + b.nome.toLowerCase() + ', ' + dove;
          // staffetta: il trapianto entra mentre la coltura precedente finisce ancora nel letto
          var pr = tipo === 'trapianto' && t.staffetta ? precedente(t, r) : null;
          if (pr && periodo(pr, r).to >= w[0]) b.testo += ', nei vuoti mentre finisce il raccolto di ' + (colturaDi(pr.crop, pr.extra).nome || pr.crop).toLowerCase();
          out.push(task(b, s, r));
        }
        var startKind = usa.trapianto !== undefined ? 'trapianto' : (usa.semCampo !== undefined ? 'semCampo' : null);
        var turni = t.turni && t.turni.length ? t.turni : null;
        ['semProt', 'semCampo', 'trapianto'].forEach(function (kind) {
          if (usa[kind] === undefined) return;
          var f = finKind(kind, usa[kind]);
          if (!f) return;
          if (!turni) {
            var wk = f.w;
            // in campo la finestra resta dentro il periodo del tile; se superava la fine, si chiude con i giorni minimi di crescita prima della fine. Il semenzaio non occupa il letto
            if (kind !== 'semProt') {
              var gm = c.giorni && c.giorni.min, fine = per.to;
              if (wk[1] > per.to && isFinite(gm) && !c.giorni.sverna && c.giorni.da === (kind === 'semCampo' ? 'semina' : 'trapianto')) fine = per.to - Math.ceil(gm / 15);
              wk = [Math.max(wk[0], per.from), Math.min(wk[1], fine)];
              if (wk[0] > wk[1]) return;
            }
            metti(KIND_TIPO[kind], wk, f.cert); return;
          }
          var base0 = startKind && finKind(startKind, usa[startKind]);
          turni.forEach(function (tu) {
            var av = tu.avvio[r] || tu.avvio.centro;
            if (!okFin(av) || !base0) return;
            var w;
            if (kind === startKind) w = av.slice();
            else { // il semenzaio precede l'avvio: stesso scarto, e si chiude almeno mezzo mese prima
              var dlt = av[0] - base0.w[0];
              w = [f.w[0] + dlt, Math.min(f.w[1] + dlt, av[0] - 1)];
              if (w[0] > w[1]) w[0] = w[1];
            }
            metti(KIND_TIPO[kind], w, f.cert, { turno: tu.id, quota: tu.quota });
          });
        });
        if (usa.raccolta !== undefined) {
          var fr = finKind('raccolta', usa.raccolta);
          if (fr) {
            var lo = per.from, hi = per.to;
            // il primo raccolto non cade nel mezzo mese del trapianto: aspetta i giorni minimi dopo l'inizio del trapianto
            var ft = usa.trapianto !== undefined && !t.extra && !turni ? finKind('trapianto', usa.trapianto) : null;
            if (ft && fr.w[0] <= ft.w[0] && c.giorni && c.giorni.da === 'trapianto' && isFinite(c.giorni.min)) lo = Math.max(lo, ft.w[0] + Math.ceil(c.giorni.min / 15));
            if (t.extra) { metti('sfalcio', [Math.max(fr.w[0], lo), Math.min(fr.w[1], hi)], fr.cert); }
            else {
              var a = Math.max(fr.w[0], lo), b = Math.min(fr.w[1], hi);
              if (a <= b) mensile(out, { tipo: 'raccolta', origine: 'tile', idBase: s + ':' + t.id + ':raccolta', tile: t.id, coltura: t.crop, nome: c.nome || t.crop,
                gruppo: t.group, letto: letto, settore: settore, dove: dove, certezza: fr.cert, priorita: 1, testo: 'Raccolta: ' + (c.nome || t.crop).toLowerCase() + ', ' + dove }, abs(s, a), abs(s, b), s, r);
            }
          }
        }
        // sgombero: il primo tile che segue sulla stessa area
        var nx = successore(t, r);
        if (nx && !t.extra) {
          var pn = periodo(nx, r), lim = Math.min(per.to, pn.from), lim2 = Math.max(per.to, pn.from);
          var sg = { id: s + ':' + t.id + ':sgombero', tipo: 'sgombero', origine: 'tile', tile: t.id, coltura: t.crop, nome: c.nome || t.crop, gruppo: t.group, letto: letto, settore: settore,
            dove: dove, finestra: [abs(s, lim), abs(s, lim2)], certezza: 'indicativo', priorita: 2, dopo: nx.crop,
            testo: 'Libera ' + dove + ' per ' + ((colturaDi(nx.crop, nx.extra).nome) || nx.crop).toLowerCase() };
          out.push(task(sg, s, r));
        }
      });
      return out;
    }
    function precedente(t, r) {
      var pt = periodo(t, r), best = null, bp = null;
      dati.tiles.forEach(function (u) {
        if (u === t || u.group !== t.group || u.row !== t.row || u.crop === t.crop || !sovrappone(t, u)) return;
        var pu = periodo(u, r);
        if (pu.from < pt.from && (!best || pu.from > bp.from)) { best = u; bp = pu; }
      });
      return best;
    }
    function sovrappone(a, b) { var ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y); return ox > 1e-9 && oy > 1e-9; }
    function successore(t, r) {
      var pt = periodo(t, r), best = null, bp = null;
      dati.tiles.forEach(function (u) {
        if (u === t || u.group !== t.group || u.row !== t.row || u.crop === t.crop || !sovrappone(t, u)) return;
        var pu = periodo(u, r);
        if (pu.from > pt.from && (!best || pu.from < bp.from)) { best = u; bp = pu; }
      });
      return best;
    }
    function mensile(out, base, a, b, s, r) {
      mesiIn(a, b).forEach(function (m) {
        var mz = mezziDelMese(m.anno, m.mese), x = Math.max(a, mz[0]), y = Math.min(b, mz[1]);
        var o = {}; Object.keys(base).forEach(function (k) { o[k] = base[k]; });
        o.id = base.idBase + ':' + m.anno + '-' + (m.mese < 10 ? '0' : '') + m.mese; delete o.idBase;
        o.finestra = [x, y]; o.mensile = true;
        out.push(task(o, s, r));
      });
    }

    // età della pianta nella stagione s (1 = anno di messa a dimora), 0 se non c'è ancora.
    // annoImpianto: anno solare di messa a dimora (default: annoInizio). impianto 'esistente': c'è già, fruttifica dal primo anno e non ha messa a dimora.
    function etaPerenne(p, s, o) {
      if (s < o.annoInizio) return 0;
      if (p.impianto === 'esistente') return Math.max(s - o.annoInizio + 1, p.primoRaccolto || 1);
      var da = Number.isInteger(p.annoImpianto) ? p.annoImpianto : o.annoInizio;
      return Math.max(s - da + 1, 0);
    }
    function stagionePerenni(s, r, o) {
      var out = [];
      (dati.perennials || []).forEach(function (p) {
        var n = etaPerenne(p, s, o), esiste = p.impianto === 'esistente';
        if (n < 1) return;
        var c = colturaDi(p.crop, false), letto = p.id.split('-')[0], dove = 'striscia nord, ' + letto;
        var usa = {}; Object.keys(p.usa || {}).forEach(function (k) { usa[k] = p.usa[k]; });
        if (s === o.annoInizio && p.usaAnno1) Object.keys(p.usaAnno1).forEach(function (k) { usa[k] = p.usaAnno1[k]; });
        var fineMessa = null;
        if (!esiste && (n === 1 || REIMPIANTO_ANNUALE[p.crop])) {
          ['semProt', 'semCampo', 'trapianto'].forEach(function (kind) {
            if (usa[kind] === undefined) return;
            var w = calCol(c, r, kind)[usa[kind]];
            if (!okFin(w)) return;
            var b = { id: s + ':' + p.id + ':' + KIND_TIPO[kind], tipo: KIND_TIPO[kind], origine: 'perenne', tile: p.id, coltura: p.crop, nome: c.nome || p.crop, letto: letto, dove: dove,
              finestra: [abs(s, w[0]), abs(s, w[1])], certezza: certCol(c, r, kind, usa[kind]), priorita: 1, perenne: true };
            b.testo = KIND_TESTO[b.tipo] + ': ' + b.nome.toLowerCase() + ', ' + dove;
            out.push(task(b, s, r));
            fineMessa = Math.max(fineMessa === null ? -Infinity : fineMessa, b.finestra[1]);
          });
        }
        if (usa.raccolta !== undefined && n >= (p.primoRaccolto || 1)) {
          var w2 = calCol(c, r, 'raccolta')[usa.raccolta];
          if (okFin(w2)) {
            var a = abs(s, w2[0]), b2 = abs(s, w2[1]);
            if (n === 1 && fineMessa !== null) a = Math.max(a, fineMessa + 1); // nessun raccolto prima della messa a dimora
            if (a <= b2) mensile(out, { tipo: 'raccolta', origine: 'perenne', idBase: s + ':' + p.id + ':raccolta', tile: p.id, coltura: p.crop, nome: c.nome || p.crop, letto: letto, dove: dove,
              certezza: certCol(c, r, 'raccolta', usa.raccolta), priorita: 1, perenne: true, testo: 'Raccolta: ' + (c.nome || p.crop).toLowerCase() + ', ' + dove }, a, b2, s, r);
          }
        }
      });
      return out;
    }

    function gruppoAzione(a) {
      if (a.pianta) return 'alberi';
      if (a.gruppo === 'semina') return 'semina'; // semina di una pianta fuori dall'elenco delle colture (nasturzio)
      if (a.categoria === 'prevenzione' || (a.categoria === 'controllo' && a.previene && a.previene.length)) return 'prevenzione';
      return 'cure';
    }
    function senzaPosti(id) {
      return ['alberi', 'aromatiche', 'fiori'].some(function (l) {
        return (dati[l] || []).some(function (x) { return x.id === id && !(x.posti || []).length; });
      });
    }
    function stagioneAzioni(s, r, o) {
      var out = [], n = s - o.annoInizio + 1;
      (dati.azioni || []).forEach(function (a) {
        if (a.pianta && (!attiva(a.pianta, o) || senzaPosti(a.pianta))) return; // una pianta nuova dà compiti solo da piantata; senza posti nel lotto (lavanda) mai
        if (a.anni && !(n >= a.anni.da && (n - a.anni.da) % a.anni.ogni === 0)) return;
        if (a.anni && n < 1) return;
        var w = finRegione(a.finestra, r);
        if (!w) return;
        var b = { id: s + ':' + a.id, tipo: 'azione', origine: 'azione', azione: a.id, categoria: a.categoria, gruppoUI: gruppoAzione(a), finestra: [abs(s, w[0]), abs(s, w[1])],
          testo: a.testo, perche: a.perche || '', colture: a.colture || [], priorita: a.priorita === 1 ? 1 : 2, certezza: a.certezza === 'fonte' ? 'fonte' : 'indicativo' };
        if (a.pianta) b.pianta = a.pianta;
        if (a.pianta && IMPIANTO[a.pianta] === 'nuovo' && b.finestra[1] < dataImpianto(a.pianta, o)) return; // niente che sia già finito prima della messa a dimora
        if (a.previene) b.previene = a.previene.slice();
        if (a.fonte) b.fonte = a.fonte;
        if (a.prodotto) {
          b.prodotto = { sostanza: a.prodotto.sostanza, ammesso: a.prodotto.ammesso, nota: a.prodotto.nota || '' };
          b.verifica = a.prodotto.ammesso === 'si' ? '' : 'verifica prima dell\'acquisto';
          b.valuta = 'Valuta il trattamento con ' + a.prodotto.sostanza + ' (solo se serve)';
          b.avviso = AVVISO;
          if ((a.colture || []).indexOf('pomodori') >= 0) b.avvisoDeriva = AVVISO_DERIVA;
        }
        out.push(task(b, s, r));
      });
      return out;
    }

    // Compito "Pianta ...": finché una pianta nuova non è segnata come piantata, è il solo compito che ha (nella sua prima finestra di impianto).
    function stagionePianta(s, r, o) {
      var out = [];
      PIANTE_DATI.forEach(function (x) {
        if (IMPIANTO[x.id] !== 'nuovo' || attiva(x.id, o) || !(x.posti || []).length) return;
        var sc = x.scheda || {}, cal = (sc.cal && (sc.cal[r] || sc.cal.centro)) || {}, w = (cal.impianto || [])[0];
        if (!okFin(w)) return;
        var cc = sc.calCert && (sc.calCert[r] || sc.calCert.centro), A = x.arricchimento || {};
        var b = { id: s + ':pianta-' + x.id, tipo: 'impianto', origine: 'impianto', pianta: x.id, nome: x.nome || x.id, gruppoUI: 'alberi', finestra: [abs(s, w[0]), abs(s, w[1])],
          testo: 'Pianta: ' + (x.nome || x.id).toLowerCase(), perche: 'Finché non tocchi «L\'ho piantato», non compaiono potatura, prevenzione e terreno.', priorita: 2,
          certezza: cc && cc.impianto && cc.impianto[0] === 'f' ? 'fonte' : 'indicativo' };
        if (typeof A.kgImpianto === 'number') { b.kgImpianto = A.kgImpianto; b.materiali = ['compost']; }
        out.push(task(b, s, r));
      });
      return out;
    }
    function arrotonda(kg) { return Math.round(kg * 2) / 2; }
    // Lavori del terreno: compost sul letto del gruppo (ogni anno, nel suo settore), sulla striscia, o sotto gli alberi attivi.
    function stagioneTerreno(s, r, o) {
      var out = [], T = dati.terreno, n = s - o.annoInizio + 1;
      if (!T || !Array.isArray(T.lavori) || n < 1) return out;
      T.lavori.forEach(function (j) {
        var w = finRegione(j.finestra, r);
        if (!w || (j.soloAnno1 && n !== 1)) return;
        var b = { id: s + ':' + j.id, tipo: 'terreno', origine: 'terreno', lavoro: j.id, gruppoUI: 'terreno', finestra: [abs(s, w[0]), abs(s, w[1])], modo: j.modo,
          materiali: (j.materiali || []).slice(), perche: j.perche || '', priorita: 1, certezza: j.certezza === 'fonte' ? 'fonte' : 'indicativo' };
        if (j.alberi) {
          var kg = 0, ids = [];
          j.alberi.forEach(function (id) {
            var x = PIANTE_DATI.filter(function (q) { return q.id === id; })[0], A = x && x.arricchimento;
            if (!x || !A || A.tipo !== 'nuovo' || !A.anni || !attiva(id, o)) return;
            // pianta nuova: dal secondo anno dopo la messa a dimora; pianta esistente: dal piano
            if (IMPIANTO[id] === 'nuovo' ? (s - o.piantate[id].anno < 2 || (s - o.piantate[id].anno - 2) % A.anni.ogni !== 0) : (n < A.anni.da || (n - A.anni.da) % A.anni.ogni !== 0)) return;
            var posti = x.posti || [];
            kg += A.kgPianta !== undefined ? A.kgPianta * posti.length : A.kgm2 * posti.reduce(function (a, p) { return a + p.w * p.h; }, 0);
            ids.push(id);
          });
          if (!ids.length) return;
          b.piante = ids; b.kg = arrotonda(kg);
          b.dove = ids.map(function (id) { return PIANTE_DATI.filter(function (q) { return q.id === id; })[0].nome.toLowerCase(); }).join(', ');
          b.testo = 'Arricchisci il terreno sotto la chioma: ' + b.dove;
          // un solo segno per un gruppo non deve nascondere una pianta aggiunta dopo: l'id nomina le piante
          if (ids.some(function (id) { return IMPIANTO[id] === 'nuovo'; })) b.id += ':' + ids.slice().sort().join('+');
        } else if (j.letti) {
          var ar = 0, ok = j.letti.filter(function (l) { return lettoPer[l]; });
          if (!ok.length) return;
          ok.forEach(function (l) { ar += lettoPer[l].w * lettoPer[l].h; });
          b.letti = ok.slice(); b.kg = arrotonda(j.kgm2 * ar); b.dove = 'striscia nord, ' + ok.join(', ');
          b.testo = 'Arricchisci il terreno: ' + b.dove;
        } else {
          var settore = settoreDi(j.gruppo, s, o), lt = settore && lettoPer[settore + j.riga];
          if (!lt) return;
          b.gruppo = j.gruppo; b.settore = settore; b.letto = lt.id; b.kg = arrotonda(j.kgm2 * lt.w * lt.h); b.dove = 'aiuola ' + lt.id;
          if (j.colture) b.colture = j.colture.slice();
          b.testo = 'Arricchisci il terreno: ' + b.dove + (j.modo === 'buche' ? ', nelle buche' : '');
        }
        out.push(task(b, s, r));
      });
      return out;
    }

    function stagione(s, r, opz) {
      var o = opzioni(opz), k = [s, r, o.annoInizio, Object.keys(o.piante).sort().map(function (q) { return q + (o.piante[q] ? '+' : '-'); }).join(','),
        Object.keys(o.piantate).sort().map(function (q) { return q + o.piantate[q].anno + '/' + o.piantate[q].q; }).join(',')].join('|');
      if (cache[k]) return cache[k];
      var inizio = abs(o.annoInizio, 1), out = [];
      if (s >= o.annoInizio) out = out.concat(stagioneTile(s, r, o), stagionePerenni(s, r, o), stagioneAzioni(s, r, o), stagioneTerreno(s, r, o), stagionePianta(s, r, o));
      // vite e fico esistono già: la loro cura invernale (stagione prima) arriva a gennaio-febbraio dell'anno d'inizio
      else if (s === o.annoInizio - 1) out = stagioneAzioni(s, r, o).concat(stagionePianta(s, r, o)).filter(function (t) { return t.pianta; });
      out = out.filter(function (t) {
        if (t.finestra[1] < inizio) return false;
        if (t.finestra[0] < inizio) t.finestra[0] = inizio;
        t.da = hm(t.finestra[0]); t.a = hm(t.finestra[1]);
        t.anticipo = hm(t.finestra[0]).anno < s;
        if (t.anticipo && t.origine === 'tile' && t.tipo !== 'raccolta') t.nota = NOTA_ANTICIPO;
        t.mesi = mesiIn(t.finestra[0], t.finestra[1]);
        t.gruppoUI = t.gruppoUI || (t.tipo === 'raccolta' ? 'raccolta' : t.tipo === 'sgombero' ? 'cure' : 'semina');
        return true;
      });
      out.sort(function (x, y) { return x.finestra[0] - y.finestra[0] || (x.id < y.id ? -1 : x.id > y.id ? 1 : 0); });
      cache[k] = out;
      return out;
    }

    function compiti(annoSolare, mese, regione, opz) {
      if (!Number.isInteger(annoSolare) || !Number.isInteger(mese) || mese < 1 || mese > 12) return [];
      var r = reg(regione), mz = mezziDelMese(annoSolare, mese), out = [], seen = {};
      [annoSolare - 1, annoSolare, annoSolare + 1].forEach(function (s) {
        stagione(s, r, opz).forEach(function (t) {
          if (t.finestra[1] < mz[0] || t.finestra[0] > mz[1] || seen[t.id]) return;
          seen[t.id] = 1; out.push(clona(t));
        });
      });
      return out;
    }

    /* ---- quello che c'è nel terreno ---- */
    function nelTerreno(annoSolare, mese, regione, mezzo, opz) {
      var r = reg(regione), o = opzioni(opz), ts = [];
      if (mezzo === undefined || mezzo === null) ts = [mese * 2 - 1, mese * 2]; else ts = [mese * 2 - (mezzo === 1 ? 1 : 0)];
      var out = [], vis = {};
      [annoSolare - 1, annoSolare, annoSolare + 1].forEach(function (s) {
        if (s < o.annoInizio) return;
        var anno1 = s === o.annoInizio;
        dati.tiles.forEach(function (t) {
          var per = periodo(t, r), from = per.from, to = per.to;
          if (anno1 && t.usaAnno1) { // primo anno: semina a fine inverno, non in autunno
            var kk = Object.keys(t.usaAnno1)[0], c0 = colturaDi(t.crop, t.extra), w0 = calCol(c0, r, kk)[t.usaAnno1[kk]];
            if (from < 1 && okFin(w0)) from = w0[0];
          }
          var dentro = ts.some(function (h) { var x = abs(annoSolare, h); return x >= abs(s, from) && x <= abs(s, to); });
          if (!dentro || vis[s + t.id]) return;
          vis[s + t.id] = 1;
          var settore = settoreDi(t.group, s, o), lt = lettoPer[settore + t.row], c = colturaDi(t.crop, t.extra);
          out.push({ id: t.id, stagione: s, coltura: t.crop, nome: c.nome || t.crop, gruppo: t.group, riga: t.row, settore: settore, letto: lt.id,
            extra: !!t.extra, piante: t.plants, anniScorsi: s < annoSolare, perAnnoProssimo: s > annoSolare,
            rect: { x: lt.x + t.x, y: lt.y + t.y, w: t.w, h: t.h }, locale: { x: t.x, y: t.y, w: t.w, h: t.h },
            da: from, a: to });
        });
      });
      return out;
    }
    function perenni(annoSolare, regione, opz) {
      var o = opzioni(opz);
      return (dati.perennials || []).filter(function (p) { return etaPerenne(p, annoSolare, o) >= 1; }).map(function (p) {
        var n = etaPerenne(p, annoSolare, o), lt = lettoPer[p.id.split('-')[0]];
        return { id: p.id, coltura: p.crop, nome: (colturaDi(p.crop, false).nome) || p.crop, letto: lt.id, rect: { x: lt.x, y: lt.y, w: lt.w, h: lt.h },
          eta: n, primoRaccolto: p.primoRaccolto, inProduzione: n >= (p.primoRaccolto || 1) };
      });
    }

    /* ---- finestre di calendario per coltura, con certezza ---- */
    function finestreColtura(id, regione) {
      var c = colturaDi(id, false), r = reg(regione), out = {};
      if (!c) return null;
      ['semProt', 'semCampo', 'trapianto', 'raccolta'].forEach(function (kind) {
        out[kind] = calCol(c, r, kind).filter(okFin).map(function (w, i) {
          return { da: w[0], a: w[1], certezza: certCol(c, r, kind, i), mesi: mesiIn(abs(2001, w[0]), abs(2001, w[1])).map(function (m) { return (m.anno - 2001) * 12 + m.mese; }) };
        });
      });
      return out;
    }
    // coltura -> attività con finestre che toccano (anno, mese[, mezzo])
    function calendario(annoSolare, mese, regione, mezzo, opz) {
      var r = reg(regione), o = opzioni(opz);
      var ts = mezzo ? [abs(annoSolare, mese * 2 - (mezzo === 1 ? 1 : 0))] : mezziDelMese(annoSolare, mese);
      var ids = Object.keys(dati.crops).concat(Object.keys(dati.extras || {})), out = [];
      ids.forEach(function (id) {
        var c = colturaDi(id, false), pr = perDi[Object.keys(perDi).filter(function (k) { return perDi[k].crop === id; })[0]], att = [];
        ['semProt', 'semCampo', 'trapianto', 'raccolta'].forEach(function (kind) {
          if (kind === 'raccolta' && pr && etaPerenne(pr, annoSolare, o) < (pr.primoRaccolto || 1)) return;
          calCol(c, r, kind).forEach(function (w, i) {
            if (!okFin(w)) return;
            var hit = [0, -24, 24].some(function (sh) { return ts.some(function (h) { var x = mod(h, 24) + 1 + sh; return x >= w[0] && x <= w[1]; }); });
            if (hit) att.push({ tipo: kind === 'raccolta' ? 'raccolta' : KIND_TIPO[kind], da: w[0], a: w[1], certezza: certCol(c, r, kind, i) });
          });
        });
        if (att.length) out.push({ coltura: id, nome: c.nome || id, attivita: att });
      });
      return out;
    }

    /* ---- da fare: gruppi, ritardi, fatte ---- */
    function daFare(annoSolare, mese, regione, fatti, opz) {
      fatti = fatti || {};
      var tutti = compiti(annoSolare, mese, regione, opz), g = {}, fatte = 0;
      GRUPPI_ORDINE.forEach(function (k) { g[k] = []; });
      var meseCorrente = annoSolare * 12 + mese - 1;
      tutti.forEach(function (t) {
        var d = fatti[t.id];
        if (d) {
          var p = isoValido(d);
          if (p && p.anno * 12 + p.mese - 1 === meseCorrente) { t.fatto = d; g.fatte.push(t); fatte++; }
          return; // spuntato in un altro mese: sparisce da questo
        }
        g[t.gruppoUI].push(t);
      });
      var pm = mese === 1 ? [annoSolare - 1, 12] : [annoSolare, mese - 1];
      compiti(pm[0], pm[1], regione, opz).forEach(function (t) {
        if (t.mensile) return;
        if (meseDi(t.finestra[1]) !== pm[0] * 12 + pm[1] - 1) return; // chiusa proprio il mese scorso
        if (fatti[t.id]) { // recuperato in ritardo: resta tra le fatte del mese della spunta
          var q = isoValido(fatti[t.id]);
          if (q && q.anno * 12 + q.mese - 1 === meseCorrente) { t.fatto = fatti[t.id]; g.fatte.push(t); fatte++; }
          return;
        }
        g.ritardo.push(t);
      });
      var n = 0; GRUPPI_ORDINE.forEach(function (k) { if (k !== 'ritardo') n += g[k].length; });
      return { gruppi: g, nomi: GRUPPI_NOMI, ordine: GRUPPI_ORDINE.slice(), conteggio: { fatte: fatte, totale: n } };
    }

    function avvio(oggiISO, opz) {
      var o = opzioni(opz), p = isoValido(oggiISO);
      if (!p) return { anno: o.annoInizio, mese: 1, prima: true, messaggio: 'L\'orto parte a gennaio ' + o.annoInizio };
      if (p.anno < o.annoInizio) return { anno: o.annoInizio, mese: 1, prima: true, messaggio: 'L\'orto parte a gennaio ' + o.annoInizio };
      return { anno: p.anno, mese: p.mese, prima: false, messaggio: '' };
    }

    /* ---- data di raccolto ---- */
    function dataRaccolto(id, iso, regione) {
      var c = colturaDi(id, false), r = reg(regione), p = isoValido(iso);
      if (!c) return { errore: 'coltura sconosciuta' };
      if (!p) return { errore: 'data non valida' };
      var gi = c.giorni || {}, pr = (dati.perennials || []).filter(function (x) { return x.crop === id; })[0];
      var h = (p.mese - 1) * 2 + (p.giorno > 15 ? 2 : 1);
      var kinds = gi.da === 'trapianto' ? ['trapianto'] : (gi.da === 'semina' ? ['semProt', 'semCampo'] : ['trapianto', 'semCampo', 'semProt']);
      var inFin = kinds.some(function (k) { return calCol(c, r, k).some(function (w) { return okFin(w) && [0, 24, -24].some(function (sh) { return h + sh >= w[0] && h + sh <= w[1]; }); }); });
      var res = { coltura: id, partenza: gi.da === 'trapianto' ? 'Data di trapianto' : 'Data di semina', fuoriFinestra: !inFin,
        avviso: inFin ? '' : 'Data fuori dal periodo consigliato: il raccolto può cambiare molto.', certezza: gi.certezza === 'fonte' ? 'fonte' : 'indicativo' };
      if (pr) {
        // messa a dimora quando il raccolto dell'anno e' all'ultimo mese o gia' finito (o, se scavalca l'anno, gia' iniziato): si raccoglie l'anno dopo
        var rac = calCol(c, r, 'raccolta').filter(okFin);
        var tardi = (pr.primoRaccolto || 1) === 1 && rac.length > 0 && rac.every(function (w) { return w[1] > 24 ? h >= w[0] : h > w[1] - 2; });
        res.annoPrimoRaccolto = p.anno + (pr.primoRaccolto || 1) - 1 + (tardi ? 1 : 0);
        res.partenza = 'Data di messa a dimora';
        res.etichetta = 'Primo raccolto: ' + res.annoPrimoRaccolto + (res.certezza === 'fonte' ? '' : ' (indicativo)');
        return res;
      }
      if (gi.sverna || !isFinite(gi.min) || !isFinite(gi.max)) {
        var rc = calCol(c, r, 'raccolta').filter(okFin).map(function (w) { return mezzoTesto(w[0]) + ' - ' + mezzoTesto(w[1]); }).join('; ');
        res.senzaConteggio = true;
        res.etichetta = 'Raccolta di solito: ' + rc + ' (la crescita si ferma d\'inverno, nessun conteggio dei giorni)';
        return res;
      }
      res.da = sommaGiorni(iso, gi.min); res.a = sommaGiorni(iso, gi.max);
      res.etichetta = 'Raccolto previsto: ' + intervallo(res.da, res.a) + ' (' + (res.certezza === 'fonte' ? 'da fonte' : 'indicativo') + ')';
      return res;
    }
    function intervallo(a, b) {
      var x = isoValido(a), y = isoValido(b);
      if (x.anno === y.anno && x.mese === y.mese) return x.giorno + '–' + y.giorno + ' ' + MESI[x.mese - 1];
      if (x.anno === y.anno) return x.giorno + ' ' + MESI[x.mese - 1] + ' – ' + y.giorno + ' ' + MESI[y.mese - 1];
      return x.giorno + ' ' + MESI[x.mese - 1] + ' ' + x.anno + ' – ' + y.giorno + ' ' + MESI[y.mese - 1] + ' ' + y.anno;
    }

    /* ---- salvataggio ---- */
    function statoVuoto() { return { annoInizio: imp.annoInizio, regione: REGIONE_NUOVO, vista: '', piante: {}, piantate: {}, fatti: {}, ui: {} }; }
    // preferenze di vista della pagina (anno del piano, mese, tema...): solo valori ammessi, il resto si scarta
    function pulisciUi(u) {
      var o = {};
      if (!u || typeof u !== 'object' || Array.isArray(u)) return o;
      if (Number.isInteger(u.anno) && u.anno >= 1 && u.anno <= CICLO) o.anno = u.anno;
      if (Number.isInteger(u.mese) && u.mese >= 1 && u.mese <= 12) o.mese = u.mese;
      if (typeof u.tutto === 'boolean') o.tutto = u.tutto;
      if (u.cal === 'mese' || u.cal === 'anno') o.cal = u.cal;
      if (u.tema === 'chiaro' || u.tema === 'scuro') o.tema = u.tema;
      return o;
    }
    function pulisci(x) {
      var s = statoVuoto();
      if (!x || typeof x !== 'object' || Array.isArray(x)) return s;
      if (Number.isInteger(x.annoInizio) && x.annoInizio >= 2000 && x.annoInizio <= 2100) s.annoInizio = x.annoInizio;
      if (REGIONI.indexOf(x.regione) >= 0) s.regione = x.regione;
      if (typeof x.vista === 'string' && x.vista.length <= 40) s.vista = x.vista;
      s.ui = pulisciUi(x.ui);
      s.piante = pulisciPiante(x.piante);
      s.piantate = pulisciPiantate(x.piantate);
      if (x.fatti && typeof x.fatti === 'object' && !Array.isArray(x.fatti)) {
        // oltre il limite restano i segni più recenti (gli ultimi inseriti)
        Object.keys(x.fatti).filter(function (k) { return k.length <= 200 && typeof x.fatti[k] === 'string' && isoValido(x.fatti[k]); })
          .slice(-MAX_FATTI).forEach(function (k) { s.fatti[k] = x.fatti[k]; });
      }
      return s;
    }
    // vecchi segni di orto50:v1 ("stag:id:azione[:mese]" -> 1). Si tengono solo quelli che corrispondono a un id attuale.
    function migraV1(fatto) {
      var out = {};
      if (!fatto || typeof fatto !== 'object') return out;
      Object.keys(fatto).slice(0, MAX_FATTI).forEach(function (k) {
        var m = /^(\d{4}):([A-Za-z0-9-]{1,40}):(semina-riparo|semina|trapianto|raccolta)(?::(\d{1,2}))?$/.exec(k);
        if (!m || !fatto[k] || (!tileDi[m[2]] && !perDi[m[2]])) return;
        var s = +m[1], mm = m[4] ? +m[4] : 0, nid = k;
        if (m[3] === 'raccolta') {
          if (!mm || mm < 1 || mm > 12) return;
          // il mese vecchio non porta l'anno: prova l'anno della stagione, poi il successivo
          var cand = [s, s + 1].map(function (y) { return s + ':' + m[2] + ':raccolta:' + y + '-' + (mm < 10 ? '0' : '') + mm; });
          var tt = stagione(s, 'centro').filter(function (t) { return cand.indexOf(t.id) >= 0; })[0];
          if (!tt) return;
          nid = tt.id;
        } else if (mm) return;
        var t = stagione(s, 'centro').filter(function (x) { return x.id === nid; })[0];
        if (!t) return;
        var d = hm(t.finestra[0]);
        out[nid] = d.anno + '-' + (d.mese < 10 ? '0' : '') + d.mese + '-01';
      });
      return out;
    }

    function deposito(storage) {
      var ok = true, corrotto = false, migrato = false;
      function leggi(chiave) {
        try {
          var r = storage.getItem(chiave);
          if (r === null || r === undefined) return null;
          if (typeof r !== 'string' || r.length > MAX_RAW) { corrotto = true; return null; }
          return JSON.parse(r);
        } catch (e) { if (e instanceof SyntaxError) corrotto = true; else ok = false; return null; }
      }
      function scrivi(s) {
        try { storage.setItem(CHIAVE, JSON.stringify(s)); return true; } catch (e) { ok = false; return false; }
      }
      function carica() {
        if (!storage) { ok = false; return statoVuoto(); }
        var raw = leggi(CHIAVE), s;
        // un valore che non è un oggetto (numero, testo, lista) non è uno stato: lo si tratta come corrotto, con copia
        if (raw !== null && (typeof raw !== 'object' || Array.isArray(raw))) { corrotto = true; raw = 0; }
        if (raw) s = pulisci(raw);
        else {
          s = statoVuoto();
          if (corrotto) { try { var c = storage.getItem(CHIAVE); if (c) storage.setItem(CHIAVE + '.corrotto', String(c).slice(0, MAX_RAW)); } catch (e) { /* storage bloccato */ } }
          else if (raw === null) {
            var v1 = leggi(CHIAVE_V1);
            if (v1 && typeof v1 === 'object') {
              var m = migraV1(v1.fatto); if (Object.keys(m).length) { s.fatti = m; migrato = true; }
              s.regione = REGIONI.indexOf(v1.regione) >= 0 ? v1.regione : 'centro'; // v1 senza regione mostrava il Centro
              if (typeof v1.vista === 'string' && v1.vista.length <= 40) s.vista = v1.vista;
              s.ui = pulisciUi(v1);
            }
          }
        }
        if (s.annoInizio !== imp.annoInizio) imposta({ annoInizio: s.annoInizio });
        imp.piante = {}; imp.piantate = {}; // lo stato salvato decide da solo, senza residui di uno stato precedente
        imposta({ piante: s.piante, piantate: s.piantate });
        return s;
      }
      return {
        carica: carica,
        salva: function (s) { return storage ? scrivi(pulisci(s)) : false; },
        segna: function (s, id, dataISO) { if (typeof id !== 'string' || !id || id.length > 200 || !isoValido(dataISO)) return s; s.fatti[id] = dataISO; scrivi(pulisci(s)); return s; },
        togli: function (s, id) { delete s.fatti[id]; scrivi(pulisci(s)); return s; },
        azzera: function () { try { storage.removeItem(CHIAVE); } catch (e) { ok = false; } return statoVuoto(); },
        stato: function () { return { ok: ok, corrotto: corrotto, migrato: migrato }; }
      };
    }

    // piante da mostrare nelle impostazioni: quelle che hanno posti nel lotto
    function piante(opz) {
      var o = opzioni(opz);
      return PIANTE_DATI.filter(function (x) { return (x.posti || []).length; }).map(function (x) { return { id: x.id, nome: x.nome || x.id, impianto: IMPIANTO[x.id], attiva: attiva(x.id, o), piantata: o.piantate[x.id] ? clona(o.piantate[x.id]) : null }; });
    }

    var ORTO = {
      versione: 2, chiave: CHIAVE, dati: dati, avviso: AVVISO, avvisoDeriva: AVVISO_DERIVA, mesi: MESI, regioni: REGIONI.slice(),
      rotazione: ROTAZIONE, ciclo: CICLO, letti: letti, gruppiNomi: GRUPPI_NOMI,
      imposta: imposta, impostazioni: function () { return clona(imp); },
      annoPiano: annoPiano, gruppoDi: gruppoDi, settoreDi: settoreDi,
      compiti: compiti, daFare: daFare, stagione: stagione, piante: piante, attiva: function (id, opz) { return attiva(id, opzioni(opz)); },
      nelTerreno: nelTerreno, perenni: perenni, finestreColtura: finestreColtura, calendario: calendario,
      dataRaccolto: dataRaccolto, avvio: avvio, deposito: deposito, hm: hm, abs: abs
    };
    return ORTO;
  }

  var api = { crea: crea, AVVISO: AVVISO };
  if (typeof window !== 'undefined') {
    window.ORTOMOTORE = api;
    if (window.ORTO_DATI) { window.ORTO = crea(window.ORTO_DATI); window.compiti = window.ORTO.compiti; }
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
