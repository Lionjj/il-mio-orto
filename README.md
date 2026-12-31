# Il mio orto

Pagina interattiva per gestire un orto di 400 m² (10 × 40 m) con 42 colture e 29 schede tra alberi, aromatiche e fiori. È un unico file, funziona senza internet su computer e telefono.

**Per usarla:** scarica `index.html` e aprilo con il browser.

- **Da fare:** i lavori di ogni mese, con caselle da spuntare. Le aiuole che ne hanno bisogno hanno il loro lavoro di compost o letame.
- **Pianta:** mappa del lotto, otto settori di aiuole (A–H) e rotazione di quattro anni (2027–2030)
- **Calendario:** semine e raccolti, mese per mese
- **Colture:** le 42 colture, con varietà, giorni di maturazione e consigli per raccogliere più volte l'anno
- **Alberi da frutto:** una scheda per albero: dove sta, potatura, malattie, concime
- **Fiori:** una scheda per ogni fiore, con la sua posizione
- **Difesa:** malattie e prevenzione, anche per vite e fico

Per ogni pianta nuova premi **"L'ho piantato"** e indica anno, mese e metà del mese: solo allora compaiono i suoi lavori. Per tornare indietro c'è **"Annulla: non l'ho piantato"**. Fichi, olivi, melograni e capperi sono già attivi. La vite e le piante nuove partono spente. La lavanda è solo una scheda, senza posti e senza lavori.

La pagina parte con le date del Sud. Per Nord o Centro cambia la zona nelle impostazioni: la scelta resta salvata.

## Su un PC Windows, sempre aggiornato
1. Scarica lo [ZIP del progetto](https://github.com/Lionjj/il-mio-orto/archive/refs/heads/main.zip) ed estrailo (tasto destro, "Estrai tutto").
2. Apri la cartella `windows` e fai doppio clic su `installa.cmd`. Se manca Git lo installa. Non serve un account GitHub.
3. Usa l'icona "Il mio orto" sul desktop.

A ogni accesso a Windows scarica la versione più recente, se c'è. Senza internet resta quella già presente. Se hai modificato sul PC gli stessi file della nuova versione, si ferma e avvisa senza sovrascriverli.

- Su un PC già installato l'icona nuova del desktop compare solo rieseguendo `installa.cmd` (una volta).
- Il progetto sta in `%USERPROFILE%\il-mio-orto`: non spostarlo, o le spunte potrebbero non comparire più.
- Il registro è `%LOCALAPPDATA%\IlMioOrto\registro.txt`.
- Per togliere l'automazione: `Win+R`, `shell:startup`, elimina "Il mio orto - aggiorna".

## Limiti
- Le date e le dosi segnate "indicativo" sono stime senza una fonte precisa: adattale alla tua zona. Il compost va da 1 a 5 kg per m² all'anno.
- La pagina non riporta dosi di trattamenti. Per ogni trattamento segui l'etichetta del prodotto.
- Tetto e fori del muro sud non sono ancora misurati: vedi [PIANO.md](PIANO.md).
- Le spunte restano nel browser in cui le fai.
- Puoi tenere aperta la pagina in due schede dello stesso browser. Evita solo di salvare in entrambe nello stesso istante: una modifica potrebbe perdersi. Dopo un aggiornamento chiudi le schede vecchie.
- Se cambi la data di impianto di un albero, il lavoro di compost del suo gruppo può ricomparire come da fare, anche se l'avevi già spuntato.

## Modificarla
1. Cambia i dati in `sorgenti/orto-dati.json` o i calcoli in `sorgenti/orto-motore.js`. I testi e la grafica stanno in `index.html`.
2. `npm run unisci` riporta dati e calcoli dentro `index.html`.
3. `npm install`, `npx playwright install chromium` (solo la prima volta), poi `npm test`.

Per i soli controlli su dati e calcoli usa `npm run prova:dati`: impiega più di due minuti.

## Correggere e aggiornare i dati
Tutto sta in `sorgenti/orto-dati.json`. Dopo ogni modifica: `npm run unisci`, poi `npm run prova:dati`.

Coordinate in metri, origine nell'angolo nord-ovest, x verso est, y verso sud. Ogni posto è una riga nell'elenco `posti` della pianta:
- alberi (tranne le spalliere): `{"x":…,"y":…,"diametro":…}`
- aromatiche e spalliere: `{"x":…,"y":…,"w":…,"h":…}`

- **Spostare una pianta:** cambia i numeri della sua riga. Il controllo segnala se tocca un'altra pianta o esce dalla sua zona.
- **Segnare una posizione come misurata:** nel record della pianta cambia `"posizione":"presunta"` in `"posizione":"misurata"`. Quando sono tutte misurate, togli `"piante-esistenti"` dalla riga `"daConfermare"` del blocco `progetto`.
- **Ripristinare la lavanda:**
  1. Nel record `origano` togli la riga `{"x":7,"y":37.6,"w":3,"h":0.9}` e la virgola della riga prima.
  2. Nel record `lavanda` sostituisci `"posti":[],` con `"posti":[{"x":7,"y":37.6,"w":3,"h":0.9}],`.
  3. Cambia `"stato": "da-non-comprare"` con uno dei valori dell'elenco `XYL` in `sorgenti/valida-orto.mjs` (diverso da `da-non-comprare`), e riscrivi `"testo"` della Xylella: oggi dice di non comprarla.
- **Cambiare la dose di compost:**
  - aiuola: nel lavoro (per esempio `te-s1`) il campo `"kgm2"`, in chili per m², da 1 a 5.
  - albero: `"kgPianta"` nel suo `arricchimento` (per esempio `olivo`, 12 kg). Se cambi la dose del primo anno di olivi o melograni, cambia anche il totale 52 kg nel controllo di `sorgenti/valida-orto.mjs`.

I testi sui raccolti ripetuti stanno anche in `sorgenti/continuita-v2.json`: cambiali in entrambi i file.

`maturazione-orto.md` e `piano-orto.md` sono gli appunti di ricerca e di progetto: servono anche alle prove.

I prossimi passi sono in [PIANO.md](PIANO.md).
