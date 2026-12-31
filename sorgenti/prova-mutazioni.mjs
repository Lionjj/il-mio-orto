// Rompe una regola alla volta in una copia e verifica che valida-orto.mjs fallisca con il messaggio atteso.
import fs from 'fs';import {spawnSync} from 'child_process';import path from 'path';import {fileURLToPath} from 'url';
const dir=path.dirname(fileURLToPath(import.meta.url));
const base=JSON.parse(fs.readFileSync(path.join(dir,'orto-dati.json'),'utf8'));
const tre=base; // i dati reali hanno già tre blocchi, 8 settori, 4 anni
const tmp=fs.mkdtempSync(path.join(dir,'mut-'));
const M=[
['finestra fuori limiti',d=>{d.crops.fave.cal.centro.raccolta[0]=[25,26]},/finestra non valida/],
['finestra b troppo lunga',d=>{d.crops.fave.cal.centro.raccolta[0]=[3,30]},/finestra non valida/],
['indice usa non risolto',d=>{d.tiles.find(t=>t.id==='L1-fave').usa.semCampo=5},/non si risolve/],
['tile sovrapposto nel tempo',d=>{d.tiles.find(t=>t.id==='S3-patate').to=18},/sovrapposizione: /],
['staffetta tolta',d=>{delete d.tiles.find(t=>t.id==='L1-zucche').staffetta;},/sovrapposizione: /],
['fonte senza URL',d=>{delete d.crops.fave.fonte},/senza URL/],
['id duplicato',d=>{d.azioni[1].id=d.azioni[0].id},/id duplicato/],
['giorni mancanti',d=>{delete d.crops.aglio.giorni},/giorni mancante/],
['continuita mancante',d=>{delete d.crops.aglio.continuita},/continuita mancante/],
['dosaggio nel prodotto',d=>{d.azioni.find(a=>a.prodotto).prodotto.nota='usa 5 g/l'},/dosaggio/],
['previene inesistente',d=>{d.azioni.find(a=>a.previene).previene.push('m-non-esiste')},/inesistente/],
['coltura senza prevenzione',d=>{for(const m of d.malattie)m.colture=m.colture.filter(c=>c!=='basilico');for(const a of d.azioni)if(a.colture)a.colture=a.colture.filter(c=>c!=='basilico')},/basilico: nessuna/],
['vite senza prevenzione primaverile',d=>{d.azioni=d.azioni.filter(a=>!(a.pianta==='vite'&&a.categoria==='prevenzione'))},/vite: serve/],
['coltura mancante (41)',d=>{delete d.crops.menta},/attese 42/],
['malattia senza azione',d=>{d.azioni.forEach(a=>{if(a.previene)a.previene=a.previene.filter(x=>x!=='m-afidi')})},/m-afidi: nessuna azione/],
['azione con "Tratta"',d=>{d.azioni[0].testo='Tratta le piante.'},/Tratta/],
['semina in azione manuale',d=>{d.azioni[0].testo='Semina le carote.'},/semina, trapianto/],
['rame oltre la regola (dose)',d=>{d.azioni.find(a=>a.prodotto).prodotto.nota='Usa 30 kg/ha'},/dosaggio/],
['rotazione di un settore più corta',d=>{d.blocchi[0].rotazione.B=['S','R']},/rotazione B lunga 2, attesi 4/],
['gruppo in due settori nello stesso anno',d=>{d.blocchi[0].rotazione.B=['L','R','N','S']},/stesso gruppo in due settori/],
['gruppo ripetuto nel ciclo',d=>{d.blocchi[0].rotazione.A=['L','L','R','N']},/ripete un gruppo/],
['ritorno anticipato della famiglia dopo due anni',d=>{d.blocchi[0].rotazione.A=['L','S','L','N']},/ripete un gruppo/],
['ritorno anticipato in un altro blocco',d=>{d.blocchi[1].rotazione.D=['N','L','N','R']},/ripete un gruppo/],
['gruppo del tile fuori rotazione',d=>{d.tiles.find(t=>t.id==='L1-fave').group='W'},/id incoerente con group\/row/],
['tile più largo del letto',d=>{d.blocchi[0].letto.w=2.5},/esce dal letto/],
['blocco mancante',d=>{delete d.blocchi},/serve almeno un blocco/],
['dx non numerico',d=>{d.blocchi[0].dx='0'},/dx\/dy non numerici/],
['settore senza x',d=>{delete d.blocchi[0].settori.C},/settore C senza x/],
['perenne fuori dalla striscia',d=>{d.blocchi[0].striscia.pop()},/perenne P5-.*id non valido/]
];
// i dati reali con ciclo di 4 anni: il validatore deve accettarli
const quattro=structuredClone(base);
// tre blocchi (O1 con striscia, O2 e O3 senza), 8 settori, 4 anni: il validatore accetta i dati e rifiuta ognuna di queste rotture
const T=[
['tre blocchi: gruppo ripetuto in due blocchi nello stesso anno',d=>{d.blocchi[2].rotazione.G=['N','Y','U','K']},/anno 1 ha lo stesso gruppo in due settori/],
['tre blocchi: ciclo di lunghezza diversa',d=>{for(const z in d.blocchi[1].rotazione)d.blocchi[1].rotazione[z]=d.blocchi[1].rotazione[z].slice(0,3)},/rotazione D lunga 3, attesi 4/],
['tre blocchi: settore doppio',d=>{d.blocchi[2].settori.D=0;d.blocchi[2].rotazione.D=['W','V','X','T']},/settore D in due blocchi/],
['tre blocchi: settore P come le strisce',d=>{d.blocchi[2].settori.P=0;d.blocchi[2].rotazione.P=['Y','U','K','Z']},/settore "P" non valido/],
['tre blocchi: striscia doppia',d=>{d.blocchi[1].striscia=[{id:'P1',x:0,y:0,w:1,h:1}]},/striscia P1 duplicata/],
['tre blocchi: id blocco doppio',d=>{d.blocchi[2].id='O2'},/id blocco duplicato/],
['tre blocchi: blocchi sovrapposti',d=>{d.blocchi[1].dy=26},/O1 e O2 si sovrappongono/],
['tre blocchi: blocchi sovrapposti in larghezza',d=>{d.blocchi[2].dy=32;d.blocchi[2].dx=2},/O2 e O3 si sovrappongono/],
['tre blocchi: righe diverse',d=>{d.blocchi[2].righe={1:0,2:1.3}},/righe diverse dagli altri blocchi/],
['tre blocchi: striscia non è una lista',d=>{delete d.blocchi[1].striscia},/striscia deve essere una lista/],
['tre blocchi: letto più stretto del tile',d=>{d.blocchi[2].letto.w=2.5},/esce dal letto/],
['tre blocchi: nessuna striscia per i perenni',d=>{d.blocchi[0].striscia=[]},/perenne P1-.*id non valido/],
['perenne: anno di impianto non valido',d=>{d.perennials[0].annoImpianto='2028'},/annoImpianto non valido/],
['perenne: impianto sconosciuto',d=>{d.perennials[0].impianto='forse'},/impianto deve essere/],
['perenne esistente con anno di impianto',d=>{d.perennials[0].impianto='esistente';d.perennials[0].annoImpianto=2028},/non ha anno di impianto/]
];
// pianta del lotto 10 x 40 m: una rottura per regola
const al=(d,id)=>[...d.alberi,...d.aromatiche,...d.fiori].find(r=>r.id===id);
const P=[
['lotto: area delle zone diversa da 400',d=>{d.progetto.zone.find(z=>z.id==='fascia-sud').h=1},/coprono 399\.\d+ m², attesi 400\.00/],
['lotto: lotto non 10 x 40',d=>{d.progetto.h=41},/il lotto è 10 x 40 m/],
['lotto: zona fuori dal lotto',d=>{d.progetto.zone.find(z=>z.id==='viale-est').w=1.5},/fuori dal lotto/],
['lotto: zone sovrapposte',d=>{d.progetto.zone.find(z=>z.id==='viale-est').x=8.5},/le zone frutteto e viale-est si sovrappongono/],
['lotto: id di zona doppio',d=>{d.progetto.zone[1].id='frutteto'},/id mancante o duplicato/],
['lotto: blocco fuori dalla sua zona',d=>{d.blocchi[0].dy=26},/blocco O1: esce dalla zona orto1/],
['lotto: zona orto con blocco inesistente',d=>{d.progetto.zone.find(z=>z.id==='orto3').blocco='O9'},/blocco "O9" inesistente/],
['lotto: lato est chiuso',d=>{d.progetto.lati.est.tipo='muro';d.progetto.lati.est.altezza=1},/lato est resta aperto/],
['lotto: muro senza altezza',d=>{delete d.progetto.lati.ovest.altezza},/muro senza altezza/],
['lotto: pendenza non valida',d=>{d.progetto.pendenza.dislivello=[4,3]},/progetto\.pendenza/],
['lotto: cisterne fuori dal frutteto',d=>{d.progetto.acqua.cisterne.x=7.5},/cisterne: fuori dal frutteto/],
['lotto: tetto sconosciuto non segnalato',d=>{d.progetto.daConfermare=d.progetto.daConfermare.filter(x=>x!=='tetto')},/tetto senza posizione/],
['lotto: fori del muro non segnalati',d=>{d.progetto.daConfermare=d.progetto.daConfermare.filter(x=>x!=='fori-muro-sud')},/muro sud con fori sconosciuti/],
['alberi: tronco troppo vicino al confine (gelso)',d=>{al(d,'gelso').posti[0].x=2.5},/tronco a 2\.50 m dal confine, ne servono 3/],
['alberi: tronco troppo vicino al confine (altro albero)',d=>{al(d,'limone').posti[0].y=22.5;al(d,'limone').posti[0].x=1.2},/tronco a 1\.20 m dal confine, ne servono 1\.5/],
['alberi: chiome troppo vicine',d=>{al(d,'mandorlo').posti[0].x=6.2},/chiome: /],
['alberi: chioma fuori dalla zona',d=>{al(d,'mandarino').posti[0].y=22.4},/deve stare per intero in una zona frutteto/],
['alberi: albero fuori dal lotto',d=>{al(d,'gelso').posti[0].y=-1},/fuori dal lotto/],
['alberi: chioma troppo vicina alle cisterne',d=>{al(d,'alloro').posti[0].x=5.9},/dalle cisterne/],
['alberi: posto senza diametro',d=>{delete al(d,'gelso').posti[0].diametro},/serve \{x,y,diametro\}/],
['alberi: classe mancante',d=>{delete al(d,'gelso').classe},/classe deve essere/],
['alberi: forma sconosciuta',d=>{al(d,'gelso').forma='cespuglio'},/forma deve essere/],
['alberi: spalliere sovrapposte',d=>{al(d,'pero').posti[0].w=2.9},/pero.*melo.*si sovrappongono|melo.*pero.*si sovrappongono/],
['alberi: spalliera fuori dalla zona spalliere',d=>{al(d,'vite').posti[0].y=24.9},/deve stare per intero in una zona spalliere/],
['alberi: cappero sopra una striscia o un letto',d=>{al(d,'cappero').posti[0].y=38.2},/zona fascia-sud/],
['alberi: id doppio fra liste',d=>{al(d,'salvia').id='gelso'},/id duplicato "posto:gelso"/],
['esistenti: un olivo in meno',d=>{al(d,'olivo').posti.pop()},/olivo deve avere 3 posti/],
['esistenti: un albero nuovo dichiarato esistente',d=>{const g=al(d,'gelso');g.impianto='esistente';g.posizione='presunta'},/gelso non è fra le piante già presenti/],
['esistenti: posizione mancante',d=>{delete al(d,'fico').posizione},/senza posizione presunta\|misurata/],
['esistenti: pianta nuova con posizione',d=>{al(d,'pero').posizione='presunta'},/non ha "posizione"/],
['esistenti: presunta senza segnalazione',d=>{d.progetto.daConfermare=d.progetto.daConfermare.filter(x=>x!=='piante-esistenti')},/presunta" senza "piante-esistenti/],
['aromatiche: sovrapposte',d=>{al(d,'salvia').posti[0].w=2},/salvia.*origano.*si sovrappongono|origano.*salvia.*si sovrappongono/],
['aromatiche: fuori dalla zona',d=>{al(d,'rosmarino').posti[0].x=6.5},/zona aromatiche/],
['aromatiche: sopra un letto',d=>{al(d,'origano').posti[1].x=6},/si sovrappongono|zona aromatiche/],
['fiori: cerchio fuori dalla chioma',d=>{al(d,'nasturzio').posti[1].x=6.5},/non sta dentro la chioma di ciliegio/],
['fiori: cerchio che tocca un altro albero',d=>{al(d,'calendula').posti[2].x=6.9;al(d,'calendula').posti[2].y=14.8},/non sta dentro|tocca la chioma/],
['fiori: sotto un id che non è un albero',d=>{al(d,'nasturzio').posti[1].sotto='rosa'},/non è un albero/],
['fiori: rosa sovrapposta',d=>{al(d,'rosa').posti[1].w=1.2},/si sovrappongono/],
['lavanda: senza posti e senza stato',d=>{delete al(d,'lavanda').xylella},/senza posti solo con xylella\.stato/],
['lavanda: stato non ammesso',d=>{al(d,'lavanda').xylella.stato='permessa'},/xylella\.stato deve essere/],
['lavanda: posti ma ancora da non comprare',d=>{al(d,'lavanda').posti=[al(d,'origano').posti.pop()]},/ha posti ma è "da-non-comprare"/],
['lavanda: sostituto senza posti',d=>{al(d,'lavanda').xylella.sostituto='lavanda'},/sostituto "lavanda" senza posti/],
['lavanda: parola "permessa" nel testo',d=>{al(d,'lavanda').xylella.nota='La coltivazione è permessa'},/non "permessa"/],
// passo 4b: schede, Xylella, arricchimento, compito di primavera, luoghi
['schede: manca la scheda di un albero',d=>{delete al(d,'melo').scheda},/melo: scheda mancante/],
['schede: manca il girasole (29 record)',d=>{d.fiori=d.fiori.filter(r=>r.id!=='girasoli')},/attesi 29 record/],
['schede: finestra non valida',d=>{al(d,'pero').scheda.cal.centro.potatura=[[9,3]]},/pero\.scheda\.cal|pero.*potatura/],
['schede: calCert di lunghezza diversa',d=>{al(d,'pero').scheda.calCert.sud.raccolta=[]},/calCert di lunghezza diversa/],
['schede: f fuori dal Centro',d=>{al(d,'pero').scheda.calCert.nord.potatura=['f']},/solo il Centro può avere f/],
['schede: finestra vuota senza motivo in assenti',d=>{al(d,'pero').scheda.cal.centro.fioritura=[];al(d,'pero').scheda.calCert.centro.fioritura=[]},/nessuna finestra e nessun motivo/],
['schede: motivo in assenti ma finestre presenti',d=>{al(d,'pero').scheda.assenti={impianto:'non si fa'}},/è in "assenti" ma ha finestre/],
['schede: "Da confermare" senza daConfermare',d=>{al(d,'pero').scheda.taglia='Da confermare: dato mancante.'},/non coincidono/],
['schede: testo vuoto',d=>{al(d,'pero').scheda.difesa=' '},/difesa: testo mancante/],
['schede: certezza fonte con finestre indicative',d=>{al(d,'pero').scheda.certezza='fonte'},/"fonte" senza URL o con finestre indicative/],
['schede: parola vietata',d=>{al(d,'pero').scheda.taglia='Potatura consentita ogni anno.'},/parola vietata/],
['schede: dose in un testo',d=>{al(d,'pero').scheda.difesa='Usa 5 ml per litro.'},/dose|ml|dosi/i],
['xylella: testo senza zona delimitata',d=>{al(d,'melo').xylella.testo='Il melo non è in elenco.'},/zona delimitata/],
['xylella: parola vietata',d=>{al(d,'melo').xylella.testo="Se l'orto è in una zona delimitata, il melo è ammesso."},/parola vietata/],
['xylella: certezza fonte',d=>{al(d,'melo').xylella.certezza='fonte'},/xylella\.certezza/],
['xylella: con una fonte',d=>{al(d,'melo').xylella.fonte=['https://example.org/x']},/nessuna fonte/],
['xylella: manca nel record',d=>{delete al(d,'melo').xylella},/melo\.xylella|melo.*xylella/],
['arricchimento: manca',d=>{delete al(d,'melo').arricchimento},/melo: arricchimento mancante/],
['arricchimento: tipo non valido',d=>{al(d,'melo').arricchimento.tipo='forse'},/arricchimento\.tipo/],
['arricchimento: kg per pianta e per m2 insieme',d=>{al(d,'melo').arricchimento.kgm2=2},/serve kgPianta oppure kgm2/],
['arricchimento: kg per pianta troppo alti',d=>{al(d,'melo').arricchimento.kgPianta=40},/kgPianta fuori/],
['arricchimento: anni non validi',d=>{al(d,'melo').arricchimento.anni.ogni=0},/anni non valido/],
['arricchimento: nessuno con kg',d=>{al(d,'fico').arricchimento.kgPianta=5},/solo per il tipo nuovo/],
['arricchimento: totale 2027 diverso da 52',d=>{al(d,'olivo').arricchimento.kgPianta=11},/attesi 52/],
['azioni: albero con posti senza azione',d=>{d.azioni=d.azioni.filter(a=>a.pianta!=='olivo')},/nessuna azione con pianta "olivo"/],
['azioni: girasoli senza prevenzione',d=>{d.azioni=d.azioni.filter(a=>!(a.extras||[]).includes('girasoli'))},/nessuna azione di prevenzione per l'extra girasoli/],
['azioni: previene una malattia che non nomina la pianta',d=>{d.malattie.find(m=>m.id==='m-mosca-olivo').piante=['melo']},/non nomina la pianta olivo/],
['azioni: testo sulla Xylella senza zona delimitata',d=>{d.azioni.find(a=>a.id==='az-xylella-primavera').testo='Controlla la schiuma sull\'erba.'},/zona delimitata/],
['xylella primavera: finestra cambiata',d=>{d.azioni.find(a=>a.id==='az-xylella-primavera').finestra.centro=[7,8]},/az-xylella-primavera: pianta olivo e finestra/],
['xylella primavera: date tolte dal testo',d=>{const a=d.azioni.find(a=>a.id==='az-xylella-primavera');a.testo=a.testo.replace('25 marzo','1 marzo')},/manca "25 marzo"/],
['xylella primavera: manca',d=>{d.azioni=d.azioni.filter(a=>a.id!=='az-xylella-primavera')},/az-xylella-primavera mancante/],
['girasoli: con posti e negliOrti',d=>{al(d,'girasoli').posti=[al(d,'origano').posti[0]]},/negliOrti non ha posti|non ha posti/],
['girasoli: extra inesistente',d=>{al(d,'girasoli').negliOrti.extra='non-esiste'},/negliOrti deve nominare un extra esistente/],
['luoghi: un comune nel testo',d=>{al(d,'melo').scheda.taglia='Adatto al comune di Valleverde.'},/compare "comune di"/],
['luoghi: la provincia nel testo',d=>{al(d,'melo').scheda.taglia='Adatto in provincia di Valleverde.'},/compare "provincia di"/],
['luoghi: la distanza dal mare',d=>{al(d,'melo').scheda.freddo='A 5 km dal mare.'},/compare "dal mare"/],
['luoghi: un indirizzo regionale',d=>{al(d,'melo').scheda.freddo='Vedi sito.regione.valleverde.it'},/compare "regione\./],
['luoghi: l\'altitudine',d=>{al(d,'melo').scheda.freddo='Altitudine 80 m.'},/compare "Altitudine"/]
];
// passo 4c: terreno (lavori, righe, alberi) e piante nuove
const lav=(d,id)=>d.terreno.lavori.find(j=>j.id===id);
const T4=[
['terreno: manca la sezione',d=>{delete d.terreno},/terreno/],
['terreno: intervallo senza fonte',d=>{d.terreno.regole.intervallo.fonte=[]},/terreno\.regole\.intervallo/],
['terreno: id lavoro doppio',d=>{lav(d,'te-s3').id='te-s1'},/id duplicato/],
['terreno: lavoro con letto e alberi insieme',d=>{lav(d,'te-s1').alberi=['olivo']},/una sola tra gruppo\+riga, letti e alberi/],
['terreno: modo non valido',d=>{lav(d,'te-s1').modo='a caso'},/modo/],
['terreno: manca il perché',d=>{delete lav(d,'te-s1').perche},/perche/],
['terreno: materiale mancante',d=>{lav(d,'te-s1').materiali=[]},/materiali/],
['terreno: kg per m2 fuori intervallo',d=>{lav(d,'te-s1').kgm2=9},/kgm2 fuori da 1-5/],
['terreno: letto occupato da una coltura',d=>{lav(d,'te-s1').finestra.centro=[1,6]},/occupato/],
['terreno: meno di due mezzi mesi prima della semina',d=>{lav(d,'te-s1').finestra.centro=[1,3]},/meno di 2 mezzi mesi/],
['terreno: due lavori sullo stesso letto',d=>{const j=structuredClone(lav(d,'te-s1'));j.id='te-s1-bis';d.terreno.lavori.push(j)},/più di un lavoro sul letto/],
['terreno: letame su un letto di ortaggi',d=>{lav(d,'te-s1').materiali=['letame']},/letame/],
['terreno: soloAnno1 senza riga anno-prima',d=>{d.terreno.righe=d.terreno.righe.filter(r=>!(r.gruppo==='R'))},/soloAnno1 richiede/],
['terreno: riga non coperta',d=>{d.terreno.righe.find(r=>r.gruppo==='K').righe=[]},/non coperta/],
['terreno: riga e lavoro insieme',d=>{d.terreno.righe.push({gruppo:'S',righe:[1],tipo:'anno-prima',testo:'x'})},/un lavoro e una riga insieme/],
['terreno: striscia con un letto sconosciuto',d=>{lav(d,'te-striscia').letti=['P2','P9']},/striscia/],
['terreno: striscia dopo l\'impianto del carciofo',d=>{lav(d,'te-striscia').finestra.centro=[1,12]},/finisce dopo l'inizio dell'impianto/],
['terreno: due lavori sulla striscia',d=>{const j=structuredClone(lav(d,'te-striscia'));j.id='te-striscia-bis';d.terreno.lavori.push(j)},/più di un lavoro sulla striscia/],
['terreno: albero senza arricchimento nuovo',d=>{lav(d,'te-olivi').alberi=['fico']},/non ha arricchimento di tipo nuovo/],
['terreno: finestra degli alberi diversa dal gemello',d=>{lav(d,'te-alberi').finestra.centro=[5,6]},/la finestra deve essere uguale/],
['terreno: lavoro del record sbagliato',d=>{al(d,'olivo').arricchimento.lavoro='te-alberi'},/lavoro/],
['terreno: record nuovo senza lavoro',d=>{delete al(d,'ciliegio').arricchimento.lavoro},/lavoro/],
['terreno: coltura con tipo diverso dai lavori',d=>{d.crops.pomodori.arricchimento.tipo='nessuno'},/diverso dai lavori/],
['terreno: lavoro di un\'altra coltura',d=>{d.crops.pomodori.arricchimento.lavoro='te-s3-nonesiste'},/non è un lavoro di questa coltura/],
['impianto: kgImpianto negativo',d=>{al(d,'fico').arricchimento.kgImpianto=-1},/kgImpianto non valido/],
['impianto: kgImpianto su una pianta con tipo nuovo ma già esistente',d=>{al(d,'olivo').arricchimento.kgImpianto=5},/kgImpianto non valido/],
['prodotti: pesco con il rame senza blocco prodotto',d=>{const x=d.azioni.find(a=>a.id==='az-pesco-prev');x.testo+=' Rame solo se serve.'},/az-pesco-prev: il testo nomina un prodotto \(Rame\) senza blocco "prodotto"/],
['prodotti: blocco prodotto tolto dal gelso',d=>{delete d.azioni.find(a=>a.id==='az-gelso-prev').prodotto},/az-gelso-prev: il testo nomina un prodotto/],
['prodotti: blocco prodotto tolto dall\'equiseto',d=>{delete d.azioni.find(a=>a.id==='az-rosmarino-prev').prodotto},/az-rosmarino-prev: il testo nomina un prodotto \(infuso\)/],
['prodotti: blocco prodotto tolto dal rame del pesco',d=>{delete d.azioni.find(a=>a.id==='az-pesco-rame').prodotto},/az-pesco-rame: il testo nomina un prodotto \(rame\)/],
['xylella: "ammesse" fuori dalla frase che manda a chiedere',d=>{al(d,'pesco').xylella.testo+=' Le varietà Springcrest sono ammesse.'},/pesco\.xylella\.testo: parola vietata/],
['xylella: varietà "ammesse" nella scheda',d=>{al(d,'olivo').scheda.varieta='Leccino e FS17 sono ammesse.'},/olivo\.scheda: parola vietata/],
['xylella: rosmarino stato non valido',d=>{al(d,'rosmarino').xylella.stato='ok-piantare'},/rosmarino: xylella\.stato deve essere/],
['impianto: lavoro su un record non nuovo',d=>{al(d,'fico').arricchimento.lavoro='te-alberi'},/lavoro/]
];
// spostare una pianta (una riga) e ripristinare la lavanda (una riga e lo stato) devono essere accettati
const OK=[
['spostare un fico: cambia solo la riga del posto',d=>{al(d,'fico').posti[0].x=1.9;al(d,'fico').posizione='misurata'}],
['ripristinare la lavanda: una riga passa da origano a lavanda e lo stato cambia',d=>{const l=al(d,'lavanda');l.posti=[al(d,'origano').posti.pop()];l.xylella.stato='autorizzata-fuori-fascia'}]
];
let bad=0;
for(const [nome,f,re] of P){
 const d=structuredClone(base);f(d);const p=path.join(tmp,'p.json');fs.writeFileSync(p,JSON.stringify(d));
 const r=spawnSync('node',[path.join(dir,'valida-orto.mjs'),p],{encoding:'utf8'});
 const ok=r.status===1&&re.test(r.stdout);if(!ok){bad++;console.log(r.stdout.slice(0,300))}
 console.log((ok?'CATTURATA ':'NON CATTURATA ')+nome);
}
for(const [nome,f] of OK){
 const d=structuredClone(base);f(d);const p=path.join(tmp,'o.json');fs.writeFileSync(p,JSON.stringify(d));
 const r=spawnSync('node',[path.join(dir,'valida-orto.mjs'),p],{encoding:'utf8'});
 const ok=r.status===0&&/^OK:/m.test(r.stdout);if(!ok){bad++;console.log(r.stdout.slice(0,300))}
 console.log((ok?'ACCETTATO ':'RIFIUTATO A TORTO ')+nome);
}
for(const [nome,f,re] of M){
 const d=structuredClone(base);f(d);const p=path.join(tmp,'m.json');fs.writeFileSync(p,JSON.stringify(d));
 const r=spawnSync('node',[path.join(dir,'valida-orto.mjs'),p],{encoding:'utf8'});
 const ok=r.status===1&&re.test(r.stdout);if(!ok)bad++;
 console.log((ok?'CATTURATA ':'NON CATTURATA ')+nome);
}
for(const [nome,f,re] of T){
 const d=structuredClone(tre);f(d);const p=path.join(tmp,'t.json');fs.writeFileSync(p,JSON.stringify(d));
 const r=spawnSync('node',[path.join(dir,'valida-orto.mjs'),p],{encoding:'utf8'});
 const ok=r.status===1&&re.test(r.stdout);if(!ok){bad++;console.log(r.stdout.slice(0,400))}
 console.log((ok?'CATTURATA ':'NON CATTURATA ')+nome);
}
for(const [nome,f,re] of T4){
 const d=structuredClone(base);f(d);const p=path.join(tmp,'q.json');fs.writeFileSync(p,JSON.stringify(d));
 const r=spawnSync('node',[path.join(dir,'valida-orto.mjs'),p],{encoding:'utf8'});
 const ok=r.status===1&&re.test(r.stdout);if(!ok){bad++;console.log(r.stdout.slice(0,300))}
 console.log((ok?'CATTURATA ':'NON CATTURATA ')+nome);
}
{
 const p=path.join(tmp,'t.json');fs.writeFileSync(p,JSON.stringify(tre));
 const r=spawnSync('node',[path.join(dir,'valida-orto.mjs'),p],{encoding:'utf8'});
 const ok=r.status===0&&/^OK:/m.test(r.stdout);if(!ok){bad++;console.log(r.stdout)}
 console.log((ok?'ACCETTATO ':'RIFIUTATO A TORTO ')+'tre blocchi, 8 settori, 4 anni, strisce vuote');
}
{
 const p=path.join(tmp,'q.json');fs.writeFileSync(p,JSON.stringify(quattro));
 const r=spawnSync('node',[path.join(dir,'valida-orto.mjs'),p],{encoding:'utf8'});
 const ok=r.status===0&&/^OK:/m.test(r.stdout);if(!ok){bad++;console.log(r.stdout)}
 console.log((ok?'ACCETTATO ':'RIFIUTATO A TORTO ')+'ciclo di 4 anni');
 // e con un anno di troppo in un solo settore deve fallire
 quattro.blocchi[1].rotazione.D=['N','L','S'];fs.writeFileSync(p,JSON.stringify(quattro));
 const r2=spawnSync('node',[path.join(dir,'valida-orto.mjs'),p],{encoding:'utf8'});
 const ok2=r2.status===1&&/rotazione D lunga 3, attesi 4/.test(r2.stdout);if(!ok2)bad++;
 console.log((ok2?'CATTURATA ':'NON CATTURATA ')+'ciclo di 4 anni con un settore da 3');
}
fs.rmSync(tmp,{recursive:true});
console.log(bad?`${bad} mutazioni sfuggite`:`tutte ${M.length+T.length+P.length} le mutazioni catturate`);process.exit(bad?1:0);
