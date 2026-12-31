// Dati di prova per le prove di motore e validatore: tre blocchi, 8 settori, 4 anni (O1 con striscia, O2 e O3 senza).
// Gruppi N, U, K, Z, Y non hanno tile: servono solo a provare geometria e rotazione.
export function treBlocchi(base) {
  const d = structuredClone(base), o1 = d.blocchi[0];
  const piano = { A: 'LSRN', B: 'SRNL', C: 'RNLS', D: 'NLSR', E: 'UKZY', F: 'KZYU', G: 'ZYUK', H: 'YUKZ' };
  const rot = (zz) => Object.fromEntries(zz.map((z) => [z, [...piano[z]]]));
  o1.settori = { A: 0, B: 3.5, C: 7 };
  o1.rotazione = rot(['A', 'B', 'C']);
  const blocco = (id, dy, zz) => ({ id, dx: 0, dy, settori: Object.fromEntries(zz.map((z, i) => [z, i * 3.5])), righe: { 1: 0, 2: 1.3, 3: 2.6 }, letto: { w: 3, h: 0.9 }, rotazione: rot(zz), striscia: [] });
  d.blocchi = [o1, blocco('O2', 6, ['D', 'E', 'F']), blocco('O3', 10, ['G', 'H'])];
  return d;
}
