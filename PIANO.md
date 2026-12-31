# Piano di miglioramento (proposta)

In ordine di priorità. Ogni passo lascia una versione utilizzabile.

## Da fare (TODO)
- [ ] Chiedere posizione (metri dal lato nord e dal lato est) e larghezza della chioma delle piante già presenti: 2 fichi, 3 capperi, 2 melograni, 3 olivi. Fino ad allora sulla mappa sono "da confermare".
- [ ] Misurare il tetto: dove sta sul lotto (metri dal lato nord e dal lato est) e quanti m² misura. Oggi non è nei dati (`progetto.acqua.tetto`). Controllare che stia fuori dai 400 m²: se sta dentro, una zona va ridotta.
- [ ] Dire se il 10×40 m include lo spessore dei muri. Se sì, le aiuole A, D e G perdono larghezza sul lato ovest e i dati vanno aggiornati.
- [ ] Trovare i fori di scolo nel muro a sud (`lati.sud.fori`). Non fare fori nel muro senza un tecnico: può trattenere terra.
- [ ] Se un giorno si fa il pozzo: far analizzare l'acqua (sale e boro) prima di usarla.

## 1. Usarla bene sul telefono
- Provarla su un telefono vero: finora le prove sono state fatte a misura di telefono, ma simulate.
- Icona sulla schermata iniziale e uso senza internet.
- Salvare le spunte in un file e ricaricarle su un altro dispositivo.
- **Fatto quando:** si apre dall'icona senza rete e le spunte passano dal computer al telefono.

## 2. Date più affidabili
- Molti valori sono "indicativo" (il controllo `npm run prova:dati` stampa quanti hanno una fonte e quanti no): cercare fonti, partendo da semine e raccolti delle colture più usate.
- Aggiungere le date dell'ultima e della prima gelata della zona.
- **Fatto quando:** semina e raccolta delle 10 colture principali hanno una fonte.

## 3. Diario dell'orto
- Segnare la data vera di semina e ricalcolare il raccolto previsto.
- Annotare quantità raccolte, malattie viste e trattamenti fatti.
- Confrontare un anno con l'altro.
- **Fatto quando:** a fine stagione si vede cosa ha reso e cosa no.

## 4. Pianta modificabile
- Spostare, togliere o sostituire le colture sulla mappa.
- Avvisi se si rompe la rotazione o se due colture vicine non vanno d'accordo.
- **Fatto quando:** si può cambiare un'aiuola senza toccare il codice.

## 5. Promemoria e meteo
- Esportare i lavori del mese nel calendario del telefono.
- Avvisi su gelo e pioggia, facoltativi perché richiedono internet.
- **Fatto quando:** i lavori della settimana arrivano senza aprire la pagina.

## Piccole rifiniture
- Controllo completo di accessibilità.
- Segnale di scorrimento anche nei piccoli calendari delle schede.
