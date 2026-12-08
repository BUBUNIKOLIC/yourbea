/* QUELLO CHE PASSI, MENTRE LO PASSI — Yourbea, 16/10/2026
   ============================================================
   «Serve uno strumento per avere dati su quello che c'è intorno MAN MANO
   CHE AVANZIAMO su una strada» (Vince, 16/10).

   La scena (parti/scena.js) fa il riassunto del posto: dove sei, com'è
   fatto, cosa c'è nei dintorni. Questo file fa un'altra cosa, e per chi
   non vede è quella che conta di più: dice le cose UNA PER UNA, nel
   momento in cui ci passi davanti. È la differenza fra una cartina letta
   ad alta voce e qualcuno che cammina con te.

   Non costa niente: sono gli stessi dati della mappa che già scarichiamo.

   LE REGOLE, e perché:

   1. SI DICE QUANDO CI SEI AL TRAVERSO, non quando è davanti. Una vetrina
      annunciata a quaranta metri non si trova: annunciata quando ce l'hai
      di fianco, la tocchi. Quindici metri.

   2. SOLO QUELLO CHE HA UN NOME O SERVE. «Negozio» non dice niente;
      «Farmacia Pirani» sì, e «panchina» pure, perché ci si siede.

   3. UNA COSA ALLA VOLTA, E MAI DUE VOLTE. Passando si incontra di tutto:
      si dice la più vicina, e quella cosa lì non si ripete più finché non
      si cambia strada.

   4. NON PIÙ DI UNA OGNI OTTO SECONDI. In un corso pieno di negozi
      sarebbe una filastrocca, e sopra ci deve passare la guida.

   5. DA CHE PARTE SEI GIRATO, O NIENTE. Mai i punti cardinali: a chi
      cammina non dicono niente.
*/

'use strict';

/* statoDi(): «il bar, chiuso adesso», non «il bar, chiusa adesso».
   Sentito il 21/10 nel banco di prova: «Romolo — bar, chiusa adesso».
   L'aggettivo era femminile fisso, e meta' dei posti sono maschili. */
function statoDi(tipo, aperto) {
  if (aperto !== true && aperto !== false) return '';
  var w = String(tipo || '').toLowerCase().split(' ')[0];
  var FEMMINE_IN_E = { stazione: 1, pensione: 1 };
  var f = !!FEMMINE_IN_E[w] ||
          /(zione|sione|gione|ione|tà|tù|trice|ice)$/.test(w) || /a$/.test(w);
  if (aperto) return f ? ', aperta' : ', aperto';
  return f ? ', chiusa adesso' : ', chiuso adesso';
}

function Passaggi(opzioni) {
  var o = opzioni || {};
  var dist = o.dist;
  var verso = o.verso;
  var ora = o.ora || function () { return Date.now(); };
  var TRAVERSO = o.traverso || 15;
  var OGNI = o.ogni || 8000;
  /* il diario, se chi mi costruisce me lo passa. Senza la riga di sotto
     una sola chiamata a diario() farebbe morire l'app al primo passaggio:
     e' lo stesso sbaglio del 4/11 in racconto.js, e qui non si rifa'. */
  var diario = o.diario || function () {};

  var detti = {};
  /* ---------- QUANTO LONTANO SI DIMENTICA UNA COSA ---------- 2/12/2026
     Finche' la cosa e' ancora a tiro, detta e' detta: non si ridice perche'
     il GPS ha cambiato idea sul nome della strada. */
  var OBLIO = o.oblio || 80;            // metri
  var doveEro = null;                   // l'ultimo posto che abbiamo visto
  var ultimaVolta = 0;

  /* COSE CHE SI DICONO ANCHE SENZA NOME: sono utili per sé. */
  var UTILI_DA_SOLE = { panchina: 1, fontanella: 1, 'bagno pubblico': 1, 'fermata': 1,
                        "fermata dell'autobus": 1, 'fermata del tram': 1, stazione: 1,
                        'ingresso della metropolitana': 1,
                        parcheggio: 1, 'cassetta postale': 1, bancomat: 1,
                        /* quelle che si prendono addosso, o che aiutano a
                           scegliere la strada: valgono anche senza nome */
                        paletto: 1, scalini: 1, 'scivolo del marciapiede': 1, ascensore: 1 };

  /* GLI AVVISI. «Importanti sono gli avvisi» (Vince, 19/10, prima di
     andare a Napoli). Scalini, paletti, scivoli, ascensori e
     attraversamenti non sono descrizione: sono quello su cui uno inciampa,
     o quello che gli fa scegliere da che parte passare. Un avviso non
     aspetta il suo turno e non si spegne col filtro «solo monumenti»: chi
     chiede meno chiacchiere non sta chiedendo meno sicurezza. */
  var DA_MACCHINA = { distributore: 1, 'pompa di benzina': 1, benzinaio: 1,
    officina: 1, autofficina: 1, autolavaggio: 1, gommista: 1, carrozzeria: 1,
    concessionario: 1, autonoleggio: 1, 'noleggio auto': 1, autoscuola: 1,
    'ricambi auto': 1, 'stazione di servizio': 1 };

  var AVVISI = { paletto: 1, scalini: 1, 'scivolo del marciapiede': 1,
                 ascensore: 1, attraversamento: 1, 'scala mobile': 1,
                 cordolo: 1, dissuasore: 1 };
  function eUnAvviso(cosa) { return !!AVVISI[cosa]; }

  function chiave(p) {
    return (p.nome || p.cosa || '?') + '@' + Math.round((p.lat || 0) * 100000) + ',' + Math.round((p.lon || 0) * 100000);
  }

  /* ---------- UN LATO CHE IL GPS NON PUO' SAPERE NON SI DICE ----------
     5/11/2026, Latina. Vince, ascoltando la camminata: «mi diceva
     panchina a sinistra e invece era a destra — TUTTO COSI'».
     Quaderno: «16:32:13 In questo momento stai passando Panchina, sulla
     sinistra», col GPS a ±4 metri.
     NON ERA IL VERSO: confrontato il verso dichiarato col verso vero fra
     posizioni consecutive, 101 confronti nella camminata, scarto mediano
     7 gradi e solo 2 sopra 90. Il verso e' buono.
     E' LA GEOMETRIA. Un passaggio si dice quando la cosa e' entro
     TRAVERSO = 15 metri, e il lato si calcola da dove credi di stare: un
     errore di 4 metri trasversali, su una cosa a 4 metri, sposta l'angolo
     di NOVANTA gradi. Il lato non e' impreciso: e' sorteggiato.
     Contate tutte le frasi «stai passando … sulla destra/sinistra» dei
     venti quaderni del telefono: 120, e in 36 l'errore del GPS da solo
     copriva il cono dei trenta gradi. Una su tre.
     E a chi non vede un lato sbagliato non e' un'imprecisione: e' un
     ordine, e lo esegue (→ la regola del 21/10 sulla precisione).
     Quindi: si calcola l'incertezza vera — l'angolo che l'errore del GPS
     sottende a quella distanza — e se arriva a coprire il cono, il lato
     NON si dice. La frase resta: «Stai passando Panchina.» Meglio senza
     lato che col lato sbagliato. */
  function daCheParte(qui, p, direzione, buona, quantoLontano) {
    if (typeof direzione !== 'number' || buona === false) return null;   // REGOLA 5
    var d = typeof quantoLontano === 'number' ? quantoLontano
          : dist(qui.lat, qui.lon, p.lat, p.lon);
    var prec = typeof qui.prec === 'number' ? qui.prec : 0;
    if (prec > 0 && d > 0) {
      var incerto = Math.asin(Math.min(1, prec / d)) * 180 / Math.PI;
      if (incerto >= 30) { diario('LATO: non lo dico, il GPS a ±' + Math.round(prec) +
                                  'm su ' + Math.round(d) + 'm sbaglia fino a ' +
                                  Math.round(incerto) + ' gradi'); return null; }
    }
    var g = verso(qui.lat, qui.lon, p.lat, p.lon);
    var r = ((g - direzione + 540) % 360) - 180;
    if (Math.abs(r) <= 30) return 'davanti a te';
    if (r > 30) return 'sulla destra';
    return 'sulla sinistra';
  }

  /* ============================================================
     SE NON SO DA CHE PARTE, LO DICO — 12/11/2026
     Vince, tornato dalla prova in Utilita': «il paletto che mi dicevi
     che c'era era sulla sinistra, ma il non vedente non poteva saperlo».
     Il lato c'era gia' (daCheParte), ma quella funzione torna NULL in
     due casi buoni: quando non si sa da che parte guardi, e quando il
     GPS e' troppo incerto per la distanza (sopra i trenta gradi di
     incertezza). In quei casi la frase usciva senza parte — «Fra venti
     passi, un paletto» — e chi non vede non ha modo di saperlo.
     Tacere il lato e' giusto (un lato sorteggiato manda una persona
     dall'altra parte); tacere CHE NON LO SAPPIAMO non lo e'. E' la
     stessa regola del 21/10 sulle vie senza nome: al posto del silenzio
     si dicono i lati.
     ============================================================ */
  var NON_SO_LA_PARTE = o.nonSoLaParte || ', da che parte non lo so';

  function conLaParte(parte) {
    return parte ? ' ' + parte : NON_SO_LA_PARTE;
  }

  function vaDetto(p) {
    if (!p || !p.servizio) return false;
    if (p.cosa === 'attraversamento') return false;      // li dice la scena, riassunti
    /* NIENTE ROBA DA MACCHINA. «Dà indicazioni di autofficine, pompe di
       benzina, che per un non vedente sono un ossimoro» (Vince, 20/10).
       Non servono nemmeno al turista a piedi: un distributore non e' un
       punto di riferimento per chi cammina. Se uno lo chiede, si trova
       lo stesso — questo filtro vale solo per quello che l'app dice da
       sola. */
    if (DA_MACCHINA[String(p.cosa || '').toLowerCase()]) return false;
    return !!p.nome || !!UTILI_DA_SOLE[p.cosa];          // REGOLA 2
  }

  /* ============================================================
     GLI AVVISI ARRIVANO PRIMA, IN PASSI
     «È importante che in Utilità guidi il non vedente, non dica "sei
     qui"… dica dove deve andare o descriva, non dica dove è» (Vince,
     21/10). È la frase che regge tutto, e condanna anche gli avvisi com'erano:
     «stai passando lo scivolo del marciapiede» arriva quando ci sei
     sopra — è ancora «sei qui», e non serve a nessuno. Un attraversamento
     si dice PRIMA, con quanti passi mancano, se no non è un avviso: è una
     cronaca.
     Qui si guarda davanti — un cono stretto, quaranta gradi — fino a
     trentacinque metri, e si dice in passi. Il nome resta per dopo:
     quello che serve subito è quanto manca e cos'è. */
  /* QUANTO PRIMA SI DICE UN ATTRAVERSAMENTO.
     Erano 35 metri, cioe' quasi cinquanta passi, e il 22/10 Vince l'ha
     sentito in strada: «non dire a quaranta passi trovi attraversamento
     pedonale». Quaranta passi sono mezzo minuto: li conti, ti distrai, e
     quando ci arrivi non te ne ricordi piu'. E nel frattempo il marciapiede
     puo' girare.
     Ma toglierlo no: «dovrebbe esserci, sennò un non vedente attraversa e
     viene investito». Quindi si dice piu' tardi, non meno: quindici metri
     sono venti passi, un quarto di minuto a passo d'uomo — il tempo di
     rallentare e cercare il bordo, senza perdere il conto. E quando ci sei
     sopra lo ridice `prossimo()`, che e' l'avviso che conta. */
  var DAVANTI = o.davanti || 15;        // metri: prima e' troppo presto
  /* ---------- QUARANTA GRADI NON SONO «DAVANTI» ---------- 01/11/2026
     Vince, stamattina: «continuava a dirmi dei gradini... ma erano a
     sinistra non sulla mia direzione». A quindici metri, quaranta gradi
     di lato sono dieci metri fuori dal cammino: una scala che non
     incontrerai mai. Venticinque gradi sono cinque metri a quella
     distanza, cioe' la larghezza di un marciapiede e della strada che
     stai per attraversare. */
  var CONO = o.cono || 25;              // gradi: dev'essere davvero davanti
  var PASSO = 0.75;

  function inPassi(m) {
    var p = Math.round(m / PASSO / 5) * 5;
    if (p <= 5) return 'pochi passi';
    return p + ' passi';
  }

  /* ============================================================
     L'ATTRAVERSAMENTO SI DICE SEMPRE CON L'AVVERTENZA
     «Ci deve essere sempre annuncio che la guida indica non e' precisa
     negli attraversamenti — per non avere problemi» (Vince, 24/10).
     Il GPS a piedi sbaglia dai dieci ai trenta metri: dire «a venti
     passi l'attraversamento» a chi non vede e' un ordine che esegue, e
     l'attraversamento puo' essere qualche metro piu' avanti o piu'
     indietro. Finora la regola era non dare imperativi; adesso l'app lo
     DICE, ogni volta che nomina un attraversamento.
     «Secondo me non bisogna dire "non e' preciso"» — e poi: «bisogna dire
     nell'arco di 20/30 metri prestare attenzione» (Vince, 24/10, dopo
     aver letto il campione). La prima versione diceva «ma la posizione
     non e' precisa»: ripetuta a ogni attraversamento spaventa e non dice
     cosa fare. Questa da' la stessa informazione — l'attraversamento e'
     da cercare in un tratto di strada, non in un punto — e dice la cosa
     utile: fai attenzione.
     ============================================================ */
  /* ---------- 19/11/2026, DOPO LA CAMMINATA DI LATINA ----------
     «a breve incontrerai un attraversamento pedonale nell'arco di 10/20
     metri... chiedi» — «oppure gli scivoli» (Vince).
     Due cose cambiano. Il tratto si stringe da 20-30 a 10-20 metri: oggi
     il telefono dava ±6 metri di media su 194 letture (due sole sopra i
     20), e un tratto piu' stretto e' piu' utile se e' vero. E l'attacco
     non e' piu' un'etichetta ma un verbo: «a breve incontrerai».
     I PASSI CI SONO ANCORA. Avevo tolto anche quelli, pensando che
     «fra 20 passi» e un tratto di dieci-venti metri si
     contraddicessero; Vince: «i passi puoi farli». E ha ragione: i
     passi dicono quando cominciare a cercare, il tratto dice quanto e'
     largo il punto in cui cercarlo. Sono due cose diverse. */
  var NON_PRECISO = o.nonPreciso || ', nell\'arco di 10 o 20 metri: presta attenzione, o chiedi a qualcuno dov\u2019\u00e8';

  /* comeSiChiama(): di un avviso conta cos'e' e cosa ha, non il nome. */
  /* `senzaArco` serve a inArrivo: il lato va detto subito dopo la cosa,
     se no si sente «o chiedi a qualcuno dov'e' davanti a te», che
     sembra una frase sola e non si capisce piu' niente. */
  function dettagli(p, senzaArco) {
    var ARCO = senzaArco ? '' : NON_PRECISO;
    if (p.cosa === 'attraversamento') {
      var pezzi = [];
      if (p.suona) pezzi.push('col semaforo acustico');
      else if (p.semaforo) pezzi.push('col semaforo');
      else pezzi.push('senza semaforo');
      if (p.tattile) pezzi.push('col percorso tattile');
      return 'un attraversamento ' + pezzi.join(', ') + ARCO;
    }
    if (p.cosa === 'scalini') {
      return (p.quanti ? p.quanti + ' scalini' : 'degli scalini') +
             (p.corrimano ? ', col corrimano' : '');
    }
    if (p.cosa === 'scivolo del marciapiede') {
      /* «oppure gli scivoli» (Vince, 19/11): lo scivolo si cerca coi
         piedi come l'attraversamento, e il punto sulla mappa vale
         quanto quello — cioe' un tratto, non un punto. */
      return 'lo scivolo del marciapiede' + (p.tattile ? ', col percorso tattile' : '') + ARCO;
    }
    if (p.cosa === 'paletto' || p.cosa === 'dissuasore') return 'un paletto';
    if (p.cosa === 'ascensore') return 'un ascensore';
    if (p.cosa === 'scala mobile') return 'una scala mobile';
    return p.nome || p.cosa;
  }

  /* per quali cose il tratto va detto: quelle che si cercano coi piedi
     e che il punto sulla mappa non azzecca al metro. */
  function arcoSeServe(p) {
    return (p.cosa === 'attraversamento' || p.cosa === 'scivolo del marciapiede') ? NON_PRECISO : '';
  }

  /* inArrivo(): quello che hai davanti e che devi sapere PRIMA. */
  function inArrivo(s) {
    var qui = s.qui, punti = s.punti || [];
    if (qui) doveEro = qui;
    if (!qui || typeof s.direzione !== 'number' || s.direzioneBuona === false) return null;
    if (ora() - ultimaVolta < OGNI) return null;

    /* ---------- E ANCHE I POSTI COL NOME, PRIMA ---------- 08/12/2026
       «Non dire cosa sta attraversando ma quello che deve attraversare o
       che incontra a breve» (Vince). Qui dentro passavano solo gli
       avvisi; il bar e la farmacia li diceva `prossimo` quando ci eri
       davanti. Adesso entrano anche loro, con gli stessi occhi: davanti,
       nel cono, entro quindici metri.
       L'AVVISO VIENE PRIMA. Se nello stesso momento ci sono uno scalino e
       un bar, si dice lo scalino: quello e' dove metti i piedi. */
    var mig = null, dmin = Infinity, migAvviso = false;
    punti.forEach(function (p) {
      if (!p) return;
      var eAvviso = eUnAvviso(p.cosa);
      if (!eAvviso && !vaDetto(p)) return;
      var k = 'avanti:' + chiave(p);
      if (detti[k]) return;
      if (detti[chiave(p)]) return;         // gia' detto da `prossimo`
      var d = dist(qui.lat, qui.lon, p.lat, p.lon);
      if (d > DAVANTI) return;
      var rel = ((verso(qui.lat, qui.lon, p.lat, p.lon) - s.direzione + 540) % 360) - 180;
      if (Math.abs(rel) > CONO) return;
      if (migAvviso && !eAvviso) return;    // l'avviso non si perde per un bar
      if (eAvviso && !migAvviso) { dmin = d; mig = p; migAvviso = true; return; }
      if (d < dmin) { dmin = d; mig = p; migAvviso = eAvviso; }
    });
    if (!mig) return null;
    detti['avanti:' + chiave(mig)] = { q: ora(), lat: mig.lat, lon: mig.lon };
    unSoloAvvisoPerPosto(mig, punti);
    ultimaVolta = ora();
    /* E SI DICE DA CHE PARTE. Questo avviso era il solo a non dirlo (lo
       dice `prossimo` da sempre): «Fra 20 passi, degli scalini» e poi
       quelli stavano a sinistra. Chi non vede deve sapere se la cosa gli
       viene incontro o se gli resta di fianco. */
    var parteSua = daCheParte(qui, mig, s.direzione, s.direzioneBuona);
    if (!migAvviso) {
      /* un posto col nome: «Fra 20 passi sulla destra, Seaside — bar, aperto.» */
      var come = comeLoChiamo(mig, s.quando);
      return { tipo: 'passaggio', livello: 'guida', avviso: false, cosa: mig,
               testo: 'Fra ' + inPassi(dmin) + conLaParte(parteSua) + ', ' +
                      come.nome + come.coda + '.' };
    }
    return {
    tipo: 'passaggio', livello: 'guida', avviso: true, cosa: mig,
             testo: 'Fra ' + inPassi(dmin) + ' incontrerai ' + dettagli(mig, true) +
                    conLaParte(parteSua) + arcoSeServe(mig) + '.' };
  }

  /* ============================================================
     UN INCROCIO E' UN POSTO, NON QUATTRO NODI — 03/12/2026
     «Parla solo che nell'arco di 10 metri c'e' un attraversamento
     pedonale» (Vince, dopo Taranto). Contati i dati di quel pezzo di
     citta': OpenStreetMap ha 294 attraversamenti, ma fondendo i nodi che
     stanno a meno di venti metri fra loro i POSTI dove attraversare sono
     144 — e 77 di quei 144 sono mappati con piu' di un nodo, uno fino a
     otto. Sono le due meta' della carreggiata, i due bordi, il ramo
     dell'incrocio: per chi cammina e' UN posto da attraversare, e si
     sentiva due, tre, quattro volte di fila a pochi passi di distanza.
     Qui non si toglie nessun avviso: resta un avviso per ogni posto dove
     devi attraversare — «dovrebbe esserci, sennò un non vedente
     attraversa e viene investito» (Vince, 22/10). Si togliono i doppioni
     dello stesso posto.
     ============================================================ */
  var GRAPPOLO = o.grappolo || 20;      // metri: lo stesso posto da attraversare

  function unSoloAvvisoPerPosto(mig, punti) {
    if (!mig || mig.cosa !== 'attraversamento' || !dist) return;
    (punti || []).forEach(function (p) {
      if (!p || p === mig || p.cosa !== 'attraversamento') return;
      if (dist(mig.lat, mig.lon, p.lat, p.lon) > GRAPPOLO) return;
      var k = 'avanti:' + chiave(p);
      if (!detti[k]) detti[k] = { q: ora(), lat: p.lat, lon: p.lon };
    });
  }

  /* ============================================================
     NON QUELLO CHE STAI PASSANDO: QUELLO CHE INCONTRI — 08/12/2026
     Vince, oggi, a lettere maiuscole: «NON DIRE COSA STA ATTRAVERSANDO
     MA QUELLO CHE DEVE ATTRAVERSARE O CHE INCONTRA A BREVE. LA
     DIFFERENZA E' QUELLA.»
     E' la regola del 21/10 («dica dove deve andare o descriva, non dica
     dove e'») detta sul caso che restava fuori. Rifatta oggi la sua
     camminata di Taranto dentro l'app in linea, in Utilita': delle 25
     frasi, DIECI erano «sei qui» — «Stai passando Seaside — bar», «Stai
     passando Pizza Da Pazzi», «Sei sempre in Viale Virgilio» cinque
     volte, «Stai percorrendo Viale Virgilio».
     Gli attraversamenti erano gia' a posto (tutti e cinque detti prima,
     «fra 10 passi incontrerai»); erano i POSTI COL NOME a essere detti
     quando ci sei sopra. Adesso li dice `inArrivo`, prima, col lato e
     coi passi — e `prossimo` non ripete quello che e' gia' stato
     annunciato.
     ============================================================ */
  function comeLoChiamo(mig, quando) {
    var nome = mig.nome || capo(mig.cosa), coda = '';
    /* di una scala la cosa che conta sono i gradini e il corrimano; di uno
       scivolo, se c'è il percorso tattile. Il resto è contorno. */
    if (mig.cosa === 'scalini') {
      nome = 'Scalini' + (mig.quanti ? ', ' + mig.quanti : '') + (mig.corrimano ? ', col corrimano' : '');
      return { nome: nome, coda: '' };
    }
    if (mig.cosa === 'scivolo del marciapiede' && mig.tattile) {
      return { nome: 'Scivolo col percorso tattile', coda: '' };
    }
    /* di una fermata la cosa che serve sono le LINEE: senza, sapere che
       c'è una fermata non ti porta da nessuna parte. */
    if (/fermata|stazione|metropolitana/.test(mig.cosa)) {
      nome = (mig.nome ? capo(mig.cosa) + ' ' + mig.nome : capo(mig.cosa));
      if (mig.linee) nome += ', ' + (String(mig.linee).indexOf(';') >= 0 ? 'linee ' : 'linea ') +
                              String(mig.linee).replace(/;/g, ', ');
      return { nome: nome, coda: '' };
    }
    /* se il nome non dice che cosa è, si aggiunge il tipo: «Da Mario» da
       solo non fa capire che è un bar */
    var tipo = (mig.nome && mig.cosa && mig.nome.toLowerCase().indexOf(mig.cosa.toLowerCase()) < 0)
      ? (' — ' + mig.cosa) : '';
    /* se la mappa sa gli orari e sono semplici, si dice se è aperto
       adesso: andare fino a una farmacia chiusa è una camminata buttata. */
    var aperto = apertoAdesso(mig.orari, quando);
    return { nome: nome, coda: tipo + statoDi(mig.cosa || '', aperto) };
  }

  /* prossimo(): la cosa che stai passando adesso, o null. */
  function prossimo(s) {
    var qui = s.qui, punti = s.punti || [];
    if (qui) doveEro = qui;
    if (ora() - ultimaVolta < OGNI) return null;         // REGOLA 4

    var mig = null, dmin = Infinity;
    punti.forEach(function (p) {
      if (!vaDetto(p)) return;
      var k = chiave(p);
      if (detti[k]) return;                              // REGOLA 3
      /* e NON si dice «stai passando» di una cosa che e' stata annunciata
         prima: quella l'hai gia' sentita, coi passi e col lato (8/12). */
      if (detti['avanti:' + k]) return;
      var d = dist(qui.lat, qui.lon, p.lat, p.lon);
      if (d > TRAVERSO) return;                          // REGOLA 1
      if (d < dmin) { dmin = d; mig = p; }
    });
    if (!mig) return null;

    detti[chiave(mig)] = { q: ora(), lat: mig.lat, lon: mig.lon };
    ultimaVolta = ora();
    var parte = daCheParte(qui, mig, s.direzione, s.direzioneBuona, dmin);
    var come = comeLoChiamo(mig, s.quando);
    if (/fermata|stazione|metropolitana/.test(mig.cosa)) {
      return { tipo: 'passaggio', livello: 'guida', cosa: mig,
               avviso: eUnAvviso(mig.cosa),
               testo: come.nome + (parte ? ', ' + parte : NON_SO_LA_PARTE) + '.' };
    }
    return { tipo: 'passaggio', livello: eUnAvviso(mig.cosa) ? 'guida' : 'cenno', cosa: mig,
             avviso: eUnAvviso(mig.cosa),
             testo: 'Stai passando ' + come.nome + come.coda +
                    (parte ? ', ' + parte : NON_SO_LA_PARTE) + '.' };
  }

  function capo(t) { return String(t || '').charAt(0).toUpperCase() + String(t || '').slice(1); }

  /* apertoAdesso(): true, false, o null quando non si capisce.
     Si leggono solo le forme semplici — «Mo-Fr 08:00-20:00», «Mo-Sa
     09:00-13:00,16:00-19:30», «24/7». Tutto il resto (festivi, eccezioni,
     «sunrise-sunset») torna null: meglio tacere che mandare qualcuno
     davanti a una serranda. */
  function apertoAdesso(orari, quando) {
    if (!orari) return null;
    var o = String(orari).trim();
    if (/24\/7/.test(o)) return true;
    if (/PH|SH|sunrise|sunset|week|easter|off/i.test(o)) return null;
    var d = quando ? new Date(quando) : new Date(ora());
    var giorni = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
    var oggi = giorni[d.getDay()];
    var adesso = d.getHours() * 60 + d.getMinutes();
    var pezzi = o.split(';');
    var visto = false;
    for (var i = 0; i < pezzi.length; i++) {
      var m = pezzi[i].trim().match(/^([A-Za-z,\-]+)\s+(.+)$/);
      if (!m) return null;
      if (!giorniCompresi(m[1], oggi, giorni)) continue;
      visto = true;
      var fasce = m[2].split(',');
      for (var j = 0; j < fasce.length; j++) {
        var f = fasce[j].trim().match(/^(\d{1,2}):(\d{2})\s*-\s*(\d{1,2}):(\d{2})$/);
        if (!f) return null;
        var da = parseInt(f[1], 10) * 60 + parseInt(f[2], 10);
        var a = parseInt(f[3], 10) * 60 + parseInt(f[4], 10);
        if (adesso >= da && adesso <= a) return true;
      }
    }
    return visto ? false : null;
  }
  function giorniCompresi(spec, oggi, giorni) {
    var dentro = false;
    spec.split(',').forEach(function (p) {
      var r = p.trim().match(/^([A-Za-z]{2})\s*-\s*([A-Za-z]{2})$/);
      if (r) {
        var a = giorni.indexOf(capo2(r[1])), b = giorni.indexOf(capo2(r[2])), q = giorni.indexOf(oggi);
        if (a < 0 || b < 0) return;
        if (a <= b ? (q >= a && q <= b) : (q >= a || q <= b)) dentro = true;
      } else if (capo2(p.trim()) === oggi) dentro = true;
    });
    return dentro;
  }
  function capo2(t) { return String(t).charAt(0).toUpperCase() + String(t).slice(1, 2).toLowerCase(); }

  /* ---------- LA STRADA CAMBIA NOME VENTINOVE VOLTE ---------- 2/12/2026
     Taranto, un'ora e cinque minuti. Vince: «parla solo che nell'arco di
     10 metri c'e' un attraversamento pedonale». Contate: 32 frasi su 110
     erano quell'avviso, e tornava ogni otto-quindici secondi —

         16:03:11 STRADA: «Viale Magna Grecia» vista una volta…
         16:03:25 Adesso fra 20 passi incontrerai un attraversamento…
         16:03:35 Fra 20 passi incontrerai un attraversamento…
         16:03:38 STRADA: «Via Lago di Scanno» vista una volta…
         16:03:43 Fra 10 passi incontrerai un attraversamento…

     La guardia c'era (REGOLA 3: detto una volta, non si ridice) e la
     buttava via proprio questa funzione: camminando su un viale, il GPS
     si agganciava alle traverse che passava, e la strada e' cambiata
     VENTINOVE volte in 65 minuti. Ogni cambio azzerava la memoria, e
     l'attraversamento di dieci secondi prima tornava nuovo.
     Adesso una cosa si dimentica quando e' LONTANA, non quando il GPS
     cambia idea sul nome della strada: entro OBLIO metri, detta e'
     detta. Ripassandoci dopo si ridice, perche' nel frattempo ci si e'
     allontanati. */
  /* ============================================================
     QUELLO CHE NON E' STATO DETTO NON E' DETTO — 03/12/2026
     Taranto, 2/12. Nei sessantacinque minuti Vince e' passato a due,
     nove, dieci e undici metri da quattro posti col nome (Seaside,
     Pizza Da Pazzi, Osaka, Old Fashion) e «Stai passando» non e' uscito
     NEMMENO UNA VOLTA. Nel frattempo ha sentito ventitre' frasi di
     attraversamento: in quel pezzo di citta' OpenStreetMap ha 335 punti
     e 294 sono attraversamenti, l'88%. Gli attraversamenti sono avvisi e
     passano sempre; il negozio accanto a cui passi no — se lei sta
     parlando, l'app lo BUTTA («RESPIRO: sta gia parlando, lascio perdere
     passaggio», alle 16:01:00 per Osaka e alle 16:02:03 per Old
     Fashion).
     Buttare la frase era giusto — «una cosa ambientale non si mette mai
     in coda» (20/10) — ma qui si buttava anche il RICORDO: `prossimo()`
     segnava il posto come detto nel momento in cui lo restituiva, non
     quando usciva dalla bocca. Due secondi dopo lei taceva, lui era
     ancora accanto al bar, e quel bar era gia' «detto» per sempre.
     Adesso chi scarta la frase lo dice qui, e il posto torna libero: se
     ci sei ancora accanto, al giro dopo si dice.
     ============================================================ */
  function scordati(d) {
    if (!d || !d.cosa) return;
    delete detti[chiave(d.cosa)];
    delete detti['avanti:' + chiave(d.cosa)];
  }

  function stradaNuova() {
    if (!doveEro || !dist) { detti = {}; return; }
    var tenuti = {};
    Object.keys(detti).forEach(function (k) {
      var v = detti[k];
      if (!v || typeof v !== 'object' || typeof v.lat !== 'number') return;
      if (dist(doveEro.lat, doveEro.lon, v.lat, v.lon) <= OBLIO) tenuti[k] = v;
    });
    detti = tenuti;
  }

  return { eUnAvviso: eUnAvviso, inArrivo: inArrivo, prossimo: prossimo, stradaNuova: stradaNuova, scordati: scordati, vaDetto: vaDetto, apertoAdesso: apertoAdesso, statoDi: statoDi };
}

if (typeof module !== 'undefined' && module.exports) module.exports = Passaggi;
if (typeof window !== 'undefined') window.Passaggi = Passaggi;
