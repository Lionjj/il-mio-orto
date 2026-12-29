# Il mio orto

Pagina interattiva per gestire un orto di circa 50 m² con 30 colture. È un unico file, funziona senza internet su computer e telefono.

**Per usarla:** scarica `index.html` e aprilo con il browser.

- **Da fare:** i lavori di ogni mese, con caselle da spuntare
- **Pianta:** mappa delle aiuole, consociazioni e rotazione di tre anni
- **Calendario:** semine e raccolti, mese per mese
- **Colture:** varietà, giorni di maturazione, consigli per raccogliere più volte l'anno
- **Difesa:** malattie e prevenzione, anche per vite e fico

## Limiti
- Le date segnate "indicativo" sono stime senza una fonte precisa: adattale alla tua zona.
- La pagina non riporta dosi. Per ogni trattamento segui l'etichetta del prodotto.
- Le spunte restano nel browser in cui le fai.

## Modificarla
1. Cambia i dati in `sorgenti/orto-dati.json` o i calcoli in `sorgenti/orto-motore.js`. I testi e la grafica stanno in `index.html`.
2. `npm run unisci` riporta dati e calcoli dentro `index.html`.
3. `npm install`, `npx playwright install chromium` (solo la prima volta), poi `npm test`.

I testi sui raccolti ripetuti stanno anche in `sorgenti/continuita-v2.json`: cambiali in entrambi i file.

`maturazione-orto.md` e `piano-orto.md` sono gli appunti di ricerca e di progetto: servono anche alle prove.

I prossimi passi sono in [PIANO.md](PIANO.md).
