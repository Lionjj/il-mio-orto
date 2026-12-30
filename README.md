# Il mio orto

Pagina interattiva per gestire un orto di circa 50 m² con 30 colture. È un unico file, funziona senza internet su computer e telefono.

**Per usarla:** scarica `index.html` e aprilo con il browser.

- **Da fare:** i lavori di ogni mese, con caselle da spuntare
- **Pianta:** mappa delle aiuole, consociazioni e rotazione di tre anni
- **Calendario:** semine e raccolti, mese per mese
- **Colture:** varietà, giorni di maturazione, consigli per raccogliere più volte l'anno
- **Difesa:** malattie e prevenzione, anche per vite e fico

## Su un PC Windows, sempre aggiornato
1. Scarica lo [ZIP del progetto](https://github.com/Lionjj/il-mio-orto/archive/refs/heads/main.zip) ed estrailo (tasto destro, "Estrai tutto").
2. Apri la cartella `windows` e fai doppio clic su `installa.cmd`. Se manca Git lo installa. Non serve un account GitHub.
3. Usa l'icona "Il mio orto" sul desktop.

A ogni accesso a Windows scarica la versione più recente, se c'è. Senza internet resta quella già presente. Se hai modificato sul PC gli stessi file della nuova versione, si ferma e avvisa senza sovrascriverli.

- Il progetto sta in `%USERPROFILE%\il-mio-orto`: non spostarlo, o le spunte potrebbero non comparire più.
- Il registro è `%LOCALAPPDATA%\IlMioOrto\registro.txt`.
- Per togliere l'automazione: `Win+R`, `shell:startup`, elimina "Il mio orto - aggiorna".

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
