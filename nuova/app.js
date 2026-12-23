/* YOURBEA — il montaggio, 15/10/2026
   ============================================================
   Questo file non contiene regole: tiene insieme i pezzi. Le regole stanno
   nei pezzi, ognuno con le sue prove:
     parti/voce.js       come escono le parole        (11 prove)
     parti/racconto.js   cosa dire e quando           (12 prove)
     parti/posizione.js  dove sei, fermo o cammini    (10 prove)
     parti/intorno.js    mappa, Wikipedia, percorsi   (8 prove)

   Qui si fa solo: leggere i dati, accendere la posizione, chiedere al
   racconto cosa dire, passarlo alla voce, aggiornare lo schermo, e ascoltare
   i comandi. Se qualcosa non va, il diario lo scrive.
*/

'use strict';
(function () {

  var el = function (id) { return document.getElementById(id); };
  var LUOGHI = [];
  var modo = 'servizi';              // 'servizi' = Utilità | 'cultura' = Turismo
  var acceso = false;
  var DIARIO = [];

  /* ---------- QUALE VERSIONE STA GIRANDO, E PERCHE' STA QUI IN CIMA ----
     Il numero serve a ogni indirizzo che l'app chiede («?v=188»), cosi'
     il telefono non tiene i file di ieri. Stava in fondo al file, e
     all'avvio valeva `undefined`: chi aveva scelto una lingua si
     ritrovava la richiesta «dati/testi/de.jsonundefined», un 404, e una
     lingua con ZERO frasi. Nel diario del 28/10 si vede tre volte —
     «LINGUA: nl, 0 frasi, 0 comandi», «LINGUA: it, 0 frasi» — e l'ho
     trovato solo facendo girare l'app vera nel browser.
     Qui in cima e' definita prima che chiunque la usi. */
  var VER = ((document.querySelector('script[src^="app.js"]') || {}).src || '').replace(/^.*(\?v=\d+).*$/, '$1');

  /* ---------- COME SI LEGGE UN NOME, E PERCHE' STA QUI IN CIMA ----------
     Queste tre righe stavano a metà file, e la ripulitura del nome
     («Sono Vincenzo» → «Vincenzo») sta all'avvio, mille righe prima:
     `var` si dichiara in cima da sé ma il VALORE arriva dove e' scritto,
     quindi TESTE_DEL_NOME era `undefined` e l'app moriva sul primo
     `.test()`. Il 29/10 Vince ha aperto l'app e non e' partita proprio:
     nel diario del telefono trentun minuti di posizioni e passometro
     senza una riga di VERSIONE, di PORTA, di ENTRATO — il guscio vivo e
     la pagina ferma al primo errore. L'avevo provata nel browser con un
     nome pulito, che non passa da qui: il caso suo era l'unico che
     scoppiava. Chi legge un nome lo legge da qui, e qui sta prima di
     tutti. */
  function maiuscolaNome(t) { return String(t).charAt(0).toUpperCase() + String(t).slice(1); }

  /* ---------- «SONO VINCENZO» NON E' UN NOME ----------
     Il 28/10, in giro per Roma, l'app ha detto diciotto volte «Buongiorno
     Sono Vincenzo. Come stai?». Alla domanda «come ti chiami» Vince aveva
     risposto «sono Vincenzo», e la regola di prima prendeva per nome due
     parole qualunque: il nome salvato era «Sono Vincenzo», e da li' ogni
     saluto sembrava che l'app si chiamasse lei Vincenzo.
     Nessuno risponde col nome nudo: si risponde come si risponde a una
     persona. La testa della frase si toglie, e quello che resta e' il
     nome. Se togliendola non resta niente — ha detto solo «sono» — non si
     e' capito, e si richiede. */
  function nomeDallaFrase(t) {
    /* LA REGOLA STA DENTRO, NON FUORI. Era una `var` qui accanto, e una
       `var` vale `undefined` finche' non si arriva alla sua riga: il
       29/10 l'app non e' partita proprio perche' questa funzione girava
       all'avvio, mille righe prima. Dentro la funzione si costruisce
       quando serve, e l'ordine delle righe non conta piu'. */
    var TESTE = /^(?:(?:ciao|salve|ehi|allora|beh|guarda|senti|si)[\s,]+)*(?:io\s+)?(?:mi\s+chiamo|mi\s+chiamano|mi\s+puoi\s+chiamare|chiamami|il\s+mio\s+nome\s+(?:e|è)|sono|piacere|eccomi)[\s,]*/i;
    var s = String(t || '').trim().replace(/[.!?]+$/, '');
    if (TESTE.test(s)) {
      var resto = s.replace(TESTE, '').trim();
      if (!resto) return null;          // «sono» e nient'altro
      s = resto;
    }
    var m = s.match(/^([a-zà-ÿ']{2,})(?:\s+([a-zà-ÿ']{2,}))?$/i);
    if (!m) return null;
    return maiuscolaNome(m[1]) + (m[2] ? ' ' + maiuscolaNome(m[2]) : '');
  }
  if (VER.indexOf('?v=') !== 0) VER = '';

  /* ---------- il diario: resta nel telefono, si può mandare ---------- */
  /* IL DIARIO TIENE TUTTA LA GIORNATA — 07/11/2026. «Prima teneva tutto
     il diario» (Vince): 300 righe, ma riempite da righe uguali — la
     posizione aggiustata ogni 3 secondi, 55 «silenzio acceso» nello stesso
     secondo — e il diario mandato copriva sette minuti. Adesso le righe
     uguali (a meno dei numeri) di fila diventano una riga sola con «×N», e
     se ne tengono 3000. */
  /* Solo le righe di servizio che arrivano a raffica si riassumono anche
     se cambia un numero (revisione del 7/11: «fra 50 metri gira» e «fra 10
     metri gira» sono due cose diverse, e non vanno fuse). Tutte le altre
     si riassumono solo se sono identiche. Si tiene l'ora della prima e
     dell'ultima. */
  var DIARIO_MAX = 3000, ultimaUguale = '', quanteUguali = 0, primaOra = '';
  var A_RAFFICA = /^(?:AGGANCIO|POSIZIONE|SVEGLIA|MUSICA|PASSOMETRO|AL BUIO|DAGLI ALTRI|MAPPA|FERMO|CONTRIBUTI|NOSTRI|MISURE|MONUMENTI|ZITTO|REGOLA|RADIO|TURNO: non e)/;
  function diario(t) {
    var d = new Date();
    var hh = ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2) + ':' + ('0' + d.getSeconds()).slice(-2);
    var testo = String(t);
    var chiave = A_RAFFICA.test(testo) ? testo.replace(/[0-9.,]+/g, '#') : testo;
    if (chiave === ultimaUguale && DIARIO.length) {
      quanteUguali++;
      DIARIO[DIARIO.length - 1] = primaOra + '–' + hh + ' ' + testo + '  ×' + quanteUguali;
    } else {
      ultimaUguale = chiave; quanteUguali = 1; primaOra = hh;
      DIARIO.push(hh + ' ' + testo);
      if (DIARIO.length > DIARIO_MAX) DIARIO.shift();
    }
    if (window.urbeaDiario) try { window.urbeaDiario(t); } catch (e) {}
  }
  try {
    var vecchio = localStorage.getItem('yourbea2-diario');
    if (vecchio) { DIARIO = vecchio.split('\n').slice(-2000); DIARIO.push('— sessione precedente, sopra —'); }
    setInterval(function () { try { localStorage.setItem('yourbea2-diario', DIARIO.slice(-2000).join('\n')); } catch (e) {} }, 15000);
  } catch (e) {}
  window.YB = { diario: function () { return DIARIO.join('\n'); } };

  /* ============================================================
     LA TRACCIA — perche' una camminata sbagliata si possa rifare
     «Voglio che trovi il modo di risolvere una volta per tutte»
     (Vince, 23/10, dopo l'ennesima prova andata male).
     Il modo c'e' ed e' uno solo: smettere di indovinare. Il diario
     racconta cosa l'app ha DECISO; la traccia registra cosa l'app ha
     VISTO — ogni punto del GPS, i passi, il modo — e cosa ha DETTO.
     Con questi due, una camminata storta si rifa' identica sul
     computer: si vede la frase, si vede il perche', si corregge, e
     quella camminata resta nel banco per sempre.
     Pesa poco: un punto ogni secondo per un'ora sono 3.600 righe da
     una quarantina di caratteri. Si tengono le ultime 5.000.
     ============================================================ */
  var TRACCIA = [];
  var TRACCIA_MAX = 5000;
  function segna(riga) {
    TRACCIA.push(riga);
    if (TRACCIA.length > TRACCIA_MAX) TRACCIA.shift();
  }
  function segnaPunto(s) {
    if (!s || !s.pronto) return;
    segna('P ' + Date.now() + ' ' + s.lat.toFixed(6) + ' ' + s.lon.toFixed(6) +
          ' ' + Math.round(s.prec || 0) +
          ' ' + (typeof s.direzione === 'number' ? Math.round(s.direzione) : '-') +
          ' ' + (s.direzioneBuona ? 1 : 0) +
          ' ' + (s.aPiedi === false ? 0 : 1) +
          ' ' + (s.fermo ? 1 : 0) +
          ' ' + (passiOra || 0));
  }
  function segnaDetto(tipo, testo) {
    segna('D ' + Date.now() + ' ' + (tipo || '?') + ' ' +
          String(testo || '').replace(/[\r\n]+/g, ' ').slice(0, 200));
  }
  window.YB.traccia = function () {
    return 'Yourbea traccia v1\nmodo ' + modo + '\n' + TRACCIA.join('\n');
  };

  /* ---------- la voce ---------- */
  /* la pronuncia: gli accenti scritti, che la voce rispetta. Sta qui,
     all'ultimo momento, perché il testo che si vede sullo schermo resti
     scritto come si scrive. */
  var pronuncia = Pronuncia();
  /* ---------- IL CRONOMETRO DEL «DIMMI» ---------- 02/11/2026
     il guscio ci passa quanti millesimi sono passati da quando il sensore
     ha sentito il telefono vicino alla bocca; qui si aggiunge il pezzo
     della pagina e si scrive il tempo intero, quello che Vince sente. */
  var dimmiDalTocco = 0, dimmiChiesto = 0;
  var sintesi = {
    /* parla(testo, quandoFinisce): il secondo pezzo e' la cosa importante.
       Prima il motore NON sapeva quando la voce di sistema aveva finito: la
       indovinava dalla lunghezza, 55 millesimi per lettera, e allo scadere
       faceva partire la frase dopo. Vince, 17/10: «mentre spiegava la
       Basilica di Massenzio ne iniziava un'altra sopra, e non si capiva
       nulla». La scheda e' lunga settecento lettere: la stima da' quaranta
       secondi, la voce ce ne mette quarantatre. Negli ultimi tre parte
       l'altra — e se quella usa le clip incise, la prima continua sotto,
       perche' una clip non spegne la voce di sistema.
       L'utterance sa quando ha finito: basta chiederglielo. */
    /* ---------- «DILLO A VOLUME BASSISSIMO» ---------- 10/12/2026
       Vince, dopo «non voglio ascoltare le frasi»: i cenni (la scena, il
       ripasso, i racconti) devono restare sotto, non in faccia. Chi
       chiama passa il volume; senza volume si parla come prima. Le
       svolte, gli avvisi e l'emergenza non passano mai da qui bassi:
       quelli devono sentirsi. */
    parla: function (t, quandoFinisce, volume) {
      try {
        if (!window.speechSynthesis) { if (quandoFinisce) quandoFinisce(); return; }
        t = pronuncia.sistema(t);
        window.speechSynthesis.cancel();
        var u = new SpeechSynthesisUtterance(t);
        u.lang = 'it-IT'; u.rate = 0.98;
        if (typeof volume === 'number') u.volume = Math.max(0, Math.min(1, volume));
        var voci = window.speechSynthesis.getVoices().filter(function (v) { return /^it/i.test(v.lang.replace('_', '-')); });
        // la stessa voce delle clip, se c'è: due voci diverse si sentono
        for (var i = 0; i < voci.length; i++) if (/alice/i.test(voci[i].name || '')) { u.voice = voci[i]; break; }
        if (!u.voice && voci.length) u.voice = voci[0];
        /* onend arriva anche quando la frase viene annullata da un'altra
           che comincia: chi riceve la chiamata controlla il turno, e di
           quella vecchia non fa niente. */
        if (quandoFinisce) { u.onend = quandoFinisce; u.onerror = quandoFinisce; }
        /* QUANDO LA VOCE PARTE DAVVERO, non quando l'abbiamo chiesta: fra
           le due c'e' il motore della sintesi, ed e' proprio il pezzo che
           non sapevamo misurare. Si scrive solo per il «Dimmi» del gesto:
           su ogni frase sarebbe una riga di quaderno in piu' per niente. */
        u.onstart = function () {
          if (!dimmiChiesto) return;
          diario('DIMMI: la voce parte ' + (dimmiDalTocco + (Date.now() - dimmiChiesto)) +
                 ' ms dopo il tocco del sensore');
          dimmiChiesto = 0;
        };
        window.speechSynthesis.speak(u);
      } catch (e) { if (quandoFinisce) quandoFinisce(); }
    },
    taci: function () { try { if (window.speechSynthesis) window.speechSynthesis.cancel(); } catch (e) {} }
  };
  var microfono = {
    chiudi: function () { chiudiAscolto(); },
    /* ANCHE ALLA PORTA, e non solo quando l'app e' accesa. «Utilita' non
       l'ha presa» (Vince, 25/10, col telefono in mano): il guscio apriva
       il microfono una volta, l'app diceva «Dimmi: utilita', oppure
       turismo», per parlare chiudeva il microfono — giusto, per non
       sentire se stessa — e quando aveva finito NON lo riapriva, perche'
       qui c'era scritto solo `if (acceso)` e alla porta `acceso` e'
       false. Cioe' restava sorda **proprio sulla domanda a cui si deve
       rispondere a voce**: nel quaderno del telefono, due minuti interi
       senza una sola riga «DETTO:». Chi non vede non ha un'altra strada
       che la voce. */
    apri: function () {
      if (acceso || !el('porta').hidden) apriAscolto();
    }
  };
  /* LE LINGUE DEI TURISTI — 28/10/2026
     La traduzione si fa nell'ultimo momento, dentro voce.parla: le frasi
     restano in italiano nel codice e qui si cerca la loro traduzione.
     Se manca, si dice l'italiano. I testi stanno in dati/testi/<lingua>.json
     e si chiedono una volta sola, quando serve. */
  var LINGUE = ['de', 'en', 'fr', 'nl', 'pl', 'es', 'cs', 'zh', 'ro', 'pt',
                'da', 'hu', 'sv', 'ja', 'ru', 'ko', 'nb', 'fi', 'el', 'ar'];
  var lingua = Lingua({
    diario: diario,
    chiedi: function (codice) {
      /* le frasi e i comandi di quella lingua. I comandi possono
         mancare: allora si capiscono solo quelli italiani, che e' come
         stava prima e non rompe niente. */
      /* le frasi possono mancare — oggi sono tradotte solo alcune lingue —
         e i comandi no: chi ha i comandi della sua lingua deve poterla
         comandare anche se l'app gli parla ancora in italiano. Se qui si
         buttasse tutto, un francese non sarebbe capito. */
      return Promise.all([
        fetch('dati/testi/' + codice + '.json' + VER)
          .then(function (r) { return r.ok ? r.json() : {}; })
          .catch(function () { return {}; }),
        fetch('dati/testi/comandi-' + codice + '.json' + VER)
          .then(function (r) { return r.ok ? r.json() : {}; })
          .catch(function () { return {}; })
      ]).then(function (due) { return { frasi: due[0], comandi: due[1] }; });
    }
  });

  /* ---------- COME LA SCRIVE DAVVERO IL RICONOSCITORE ---------- 19/11/2026
     Latina. Due segnalazioni perse perche' il nome era arrivato cosi':
       16:23:17  SENTITO: Per beh fermata Laurentina Lorenzoni
       16:23:53  SENTITO: Erbe a numero civico 580 più numero 55
     «rube» c'era (e infatti «Rubeis qui c'e'…» e' passata), «erbe» e
     «per beh» no. Non si indovinano: si aggiungono quelle che il
     quaderno ha scritto davvero. Stanno in fondo perche' sono parole
     italiane vere — valgono solo in testa alla frase (NOME_RE) o in
     coda (NOME_DIETRO), mai in mezzo (NOME_IN_MEZZO non le ha). */
  var NOMI = 'yourbea|yourbe|your bea|urbea|urbe|eubea|europea|curve|curbe|jurbea|iurbea|rube|rubeis|ormea|urmea|ruben|u bea|your me|yourme|bea|erbe|per beh|perbea|urbe\u00e0';
  /* IL VIGILE DEL TURNO — Yourbea 2.0 (parti/turno.js). Decide lui chi
     parla e quando il microfono ascolta: le 9 regole approvate da Vince
     il 7/11. La voce gli chiede il permesso; ogni frase sentita, da
     qualunque strada arrivi, passa da lui. */
  var turno = Turno({ diario: diario, nomi: NOMI,
                      eco: function () { return !!window.urbeaNonSenteSeStessa; },
                      /* l'attesa di una risposta la sa l'app, non il vigile:
                         gliela si chiede invece di tenerne due (3/12/2026) */
                      aspetta: function () { return staAspettando(); } });
  var voce = MotoreVoce({ sintesi: sintesi, diario: diario, microfono: microfono,
                          cartellaClip: '../voce/clip/it/', vigile: turno });

  /* ---------- il racconto, la posizione, le fonti ---------- */
  /* LA REGOLA, in un posto solo: parti/aChiServe.js (10 prove). «Non
     m'interessa ciò che è dentro, voglio ci sia la regola» (Vince, 19/10).
     Chi vuole dire qualcosa passa di lì. */
  /* UNA MISURA SOLA PER TUTTI: parti/distanza.js (7 prove). «Dovrebbe
     essere più precisa con le distanze» (la sorella di Vince, 21/10):
     c'erano quattro arrotondamenti diversi e due unità, e il cenno
     diceva i metri mentre il resto diceva i passi. */
  var laDistanza = Distanza({});
  var aChiServe = AChiServe();
  /* ---------- PRIMA COS'HAI DAVANTI, POI LA STORIA ----------
     parti/descrizione.js (15 prove). La scheda che si sentiva fermandosi
     era l'incipit di Wikipedia — «fu fatta costruire da Massenzio agli
     inizi del IV secolo» — e a chi non vede non dice niente di quello che
     ha davanti. Adesso il primo gradino e' com'e' fatta: quanto e'
     grande, di che e' fatta, che forma ha. La storia e' il gradino dopo.
     L'articolo lo mette racconto.conArticolo, che ha gia' pagato tutte le
     trappole: si passa quello invece di riscriverlo. Qui `racconto` non
     esiste ancora, ma la funzione viene CHIAMATA dopo, quando c'e'. */
  var descrizione = Descrizione({ distanza: laDistanza, conArticolo: function (p) { return racconto.conArticolo(p); } });
  var racconto = Racconto({ descrizione: descrizione, distanza: laDistanza, diario: diario });
  /* IL PAESAGGIO: parti/paesaggio.js (10 prove). «Il non vedente vuole che
     sia descritta la realtà circostante: di fronte, davanti a te hai il
     golfo, Raito, i Due Fratelli… sennò numeri civici» (Vince, 18/10). */
  /* LE FERMATE QUANDO SEI SU UN MEZZO: parti/fermate.js (8 prove).
     «Potrebbe dire: stai per entrare in stazione Colosseo, appena esci
     eccetera. A Cavour puoi…» (Vince, 21/10, tornando in metro). */
  /* I PERCORSI CHE SI FA LUI: parti/percorsiMiei.js (10 prove).
     «Penso sia la migliore idea che ho avuto per ovviare al problema»
     (Vince, 21/10) — e il problema era: se diciamo che c'è un
     attraversamento e non c'è? Un percorso registrato da lui, coi suoi
     segni, è l'unico dato che non abbiamo preso da una mappa. */
  /* IL FARO ACUSTICO: parti/faro.js (7 prove). L'idea e i numeri vengono
     da Microsoft Soundscape (licenza MIT) — trenta gradi in rotta, dieci
     metri per «ci sei», cinquanta fra un annuncio e l'altro. */
  var faro = Faro({ dist: function (a, b, c, d) { return posizione.dist(a, b, c, d); },
                    verso: function (a, b, c, d) { return posizione.verso(a, b, c, d); } });

  /* ============================================================
     IL SUONO DEL FARO
     Due toni in anello — uno chiaro quando ce l'hai davanti, uno sordo
     quando sei fuori rotta — messi nello spazio con l'audio del browser,
     così lo senti arrivare dalla sua parte. È il modo di Soundscape, e
     funziona anche su Android perché il browser ce l'ha già.
     Non si usano i loro file audio: i toni si fanno qui, con un
     oscillatore, così non c'è niente da scaricare e niente da pesare. */
  var ilSuono = null;
  function accendiIlSuono() {
    if (ilSuono) return ilSuono;
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      var ctx = new AC();
      var panner = ctx.createPanner();
      panner.panningModel = 'HRTF';          // due orecchie, non due casse
      panner.distanceModel = 'inverse';
      panner.refDistance = 1;
      panner.maxDistance = 20;
      panner.connect(ctx.destination);

      /* il tono: un battito, non un fischio continuo — un fischio in
         mezzo al traffico si confonde e stanca */
      var osc = ctx.createOscillator();
      osc.type = 'sine';
      var porta = ctx.createGain();
      porta.gain.value = 0;
      osc.connect(porta); porta.connect(panner);
      osc.start();
      ilSuono = { ctx: ctx, panner: panner, osc: osc, porta: porta, ultimo: 0 };
      return ilSuono;
    } catch (e) { return null; }
  }

  function spegniIlSuono() {
    if (!ilSuono) return;
    try { ilSuono.porta.gain.value = 0; } catch (e) {}
  }

  /* suonaIlFaro(): un battito, messo da quella parte. Più sei in rotta,
     più il battito è chiaro e fitto: è il modo in cui si capisce di
     essere girati bene senza che nessuno lo dica. */
  /* ============================================================
     LA BACCHETTA: QUANDO SEI GIRATO BENE, LA MANO LO SENTE
     Il faro suona da sempre, e piu' sei in rotta piu' batte fitto. Ma
     per strada il suono lo copre un autobus, e chi non vede tiene
     l'orecchio occupato dal traffico: e' l'organo che gli serve per non
     farsi male, e noi ci parliamo sopra. La mano invece e' libera.
     Microsoft Soundscape lo fa cosi' (`Haptics/HapticWandBeacon`): il
     telefono diventa una bacchetta, e vibra quando lo punti verso la
     meta. Non dice niente, non ruba l'udito: o vibra o non vibra.
     Qui si vibra SOLO in rotta — dentro i trenta gradi — perche' il
     senso e' tutto li': giri su te stesso e la mano ti dice quando
     fermarti. Una vibrazione continua non direbbe niente.
     Su iPhone dentro la WKWebView `navigator.vibrate` non esiste: la fa
     il guscio (window.urbeaVibra). Su Android la fa la pagina. Dove non
     c'e' ne' l'uno ne' l'altro non succede niente e il suono resta. */
  function vibra(forza) {
    try {
      if (window.urbeaVibra) { window.urbeaVibra(String(forza || 'piano')); return; }
      if (navigator.vibrate) {
        navigator.vibrate(forza === 'arrivato' ? [60, 70, 60] : (forza === 'forte' ? 45 : 18));
      }
    } catch (e) {}
  }

  function suonaIlFaro(d) {
    var a = accendiIlSuono();
    if (!a) return;
    try { if (a.ctx.state === 'suspended') a.ctx.resume(); } catch (e) {}
    var adesso = a.ctx.currentTime;
    var ogni = d.inRotta ? 0.45 : 1.1;        // in rotta batte più spesso
    if (adesso - a.ultimo < ogni) return;
    a.ultimo = adesso;
    /* e la mano, insieme al suono: solo quando sei girato bene */
    if (d.inRotta) vibra(d.ciSei ? 'forte' : 'piano');

    /* dove sta, rispetto a chi ascolta: a sinistra x negativo, davanti z
       negativo. Il panner fa il resto. */
    var rad = d.rel * Math.PI / 180;
    var x = Math.sin(rad), z = -Math.cos(rad);
    try {
      if (a.panner.positionX) {
        a.panner.positionX.setValueAtTime(x, adesso);
        a.panner.positionY.setValueAtTime(0, adesso);
        a.panner.positionZ.setValueAtTime(z, adesso);
      } else { a.panner.setPosition(x, 0, z); }
    } catch (e) {}
    a.osc.frequency.setValueAtTime(d.inRotta ? 880 : 420, adesso);
    a.porta.gain.cancelScheduledValues(adesso);
    a.porta.gain.setValueAtTime(0, adesso);
    a.porta.gain.linearRampToValueAtTime(d.inRotta ? 0.22 : 0.12, adesso + 0.02);
    a.porta.gain.exponentialRampToValueAtTime(0.0001, adesso + (d.inRotta ? 0.18 : 0.3));
  }

  var miei = PercorsiMiei({ distanza: laDistanza,  dist: function (a, b, c, d) { return posizione.dist(a, b, c, d); } });
  try { miei.carica(JSON.parse(localStorage.getItem('yourbea2-percorsi-miei') || '[]')); } catch (e) {}
  /* mandaIlPercorso(): il percorso diventa un link e parte col pannello di
     condivisione del telefono — WhatsApp, posta, quello che uno usa. */
  var percorsoDaMandare = null;         // quello in attesa di un destinatario
  function mandaIlPercorso(percorso, aChi) {
    var dati = miei.perMandare(percorso);
    var chiave = '';
    try { chiave = btoa(unescape(encodeURIComponent(dati))); } catch (e) { chiave = ''; }
    if (!chiave) {
      voce.parla('Non sono riuscito a preparare il percorso.', { livello: voce.GUIDA, ancheSeUguale: true });
      return;
    }
    var link = location.origin + location.pathname + '?p=' + encodeURIComponent(chiave);
    /* «per medico» non si dice: l'articolo lo mette aPosto(), che e'
       provato — «dal medico», «alla edicola» no, «all'edicola» si'. */
    var comeSiDice = percorso.nome ? miei.aPosto(percorso.nome) : '';
    var frase = 'Il percorso' + (comeSiDice ? ' per andare ' + comeSiDice : '') +
                ', da Yourbea. Apri questo link e ce l\'hai anche tu:';
    diario('MANDO IL PERCORSO: ' + (percorso.nome || '?') + ', ' + link.length + ' caratteri' +
           (aChi ? ', a ' + aChi : ', a nessuno ancora'));

    /* A CHI, DETTO A VOCE. «Tutto vocalmente» (Vince, 21/10): il pannello
       di condivisione del telefono e' una griglia di icone, e chi non vede
       la deve attraversare col lettore di schermo per mandare una cosa che
       aveva gia' detto a parole. Se il nome l'ha detto, si va diritti al
       messaggio: una schermata, un tasto, invia. */
    if (aChi) {
      var suo = contatto && somigliano(contatto.nome, aChi) ? contatto : null;
      if (suo && suo.telefono) {
        voce.parla('Mando a ' + suo.nome + ' il percorso' +
                   (comeSiDice ? ' per andare ' + comeSiDice : '') +
                   '. Apro WhatsApp col messaggio già scritto: premi invia.',
                   { livello: voce.GUIDA, ancheSeUguale: true });
        esegui([{ cosa: 'messaggio', numero: suo.telefono, testo: frase + ' ' + link }]);
        return;
      }
      /* il numero lo ha il telefono: si guarda in rubrica prima di chiederlo */
      percorsoDaMandare = percorso;
      if (chiediAllaRubrica(aChi, 'percorso')) return;
      percorsoDaMandare = null;
      voce.parla('Il numero di ' + maiuscolaNome(aChi) + ' non ce l\'ho. Scrivilo nel cassetto, oppure dimmi «Yourbea manda il percorso» e lo scelgo dal telefono.',
                 { livello: voce.GUIDA, ancheSeUguale: true });
      return;
    }

    if (navigator.share) {
      navigator.share({ title: 'Percorso Yourbea', text: frase, url: link }).catch(function () {});
      voce.parla('Scegli a chi mandarlo.', { livello: voce.GUIDA, ancheSeUguale: true });
      return;
    }
    if (navigator.clipboard) {
      navigator.clipboard.writeText(frase + ' ' + link).then(function () {
        voce.parla('Il percorso è negli appunti: incollalo dove vuoi.', { livello: voce.GUIDA, ancheSeUguale: true });
      });
      return;
    }
    voce.parla('Questo telefono non sa condividere.', { livello: voce.GUIDA, ancheSeUguale: true });
  }

  /* ============================================================
     IL PERCORSO COME FILE, PER CHI NON HA YOURBEA
     «Mano a mano che i non vedenti mettono i propri riferimenti sara'
     possibile arricchire la mappa generale» (Vince, 21/10). Il link
     che si manda su WhatsApp e' la via facile e resta quella; ma si
     apre solo con Yourbea, e un percorso camminato — con scritto dove
     sta il gradino e dove l'attraversamento — e' un dato che vale
     anche fuori di qui. Il GPX lo legge chiunque: OpenStreetMap, il
     comune, un'altra app. Esce come file, e non serve nessun server.
     Si dice «salva il percorso come file». */
  function percorsoComeFile(percorso) {
    var testo = miei.comeGpx(percorso);
    if (!testo) {
      voce.parla('Questo percorso è troppo corto per salvarlo.', { livello: voce.GUIDA, ancheSeUguale: true });
      return;
    }
    var comeSiChiama = (percorso.nome || 'percorso').replace(/[^\w\sàèéìòù-]/gi, '').trim() || 'percorso';
    var file = comeSiChiama.replace(/\s+/g, '-').toLowerCase() + '.gpx';
    try {
      var b = new Blob([testo], { type: 'application/gpx+xml' });
      /* se il telefono sa condividere un file, si condivide: su iPhone
         finisce in «Salva su File» o dentro un messaggio, e la griglia
         qui ci sta — e' una cosa che si fa una volta, non camminando. */
      var f2 = (typeof File !== 'undefined') ? new File([b], file, { type: 'application/gpx+xml' }) : null;
      if (f2 && navigator.canShare && navigator.canShare({ files: [f2] })) {
        navigator.share({ files: [f2], title: comeSiChiama }).catch(function () {});
        voce.parla('Il percorso è un file: scegli dove metterlo.', { livello: voce.GUIDA, ancheSeUguale: true });
        return;
      }
      var a = document.createElement('a');
      a.href = URL.createObjectURL(b); a.download = file;
      document.body.appendChild(a); a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
      voce.parla('Salvato: ' + file + '. È un file GPX, lo apre qualunque mappa.',
                 { livello: voce.GUIDA, ancheSeUguale: true });
    } catch (e) {
      diario('GPX: non riesco a salvare — ' + e.message);
      voce.parla('Non sono riuscito a salvare il file.', { livello: voce.GUIDA, ancheSeUguale: true });
    }
  }

  /* e quando ne arriva uno: si chiede, non si prende di nascosto. */
  (function percorsoInArrivo() {
    var q = null;
    try { q = new URLSearchParams(location.search).get('p'); } catch (e) {}
    if (!q) return;
    var dati = null;
    try { dati = decodeURIComponent(escape(atob(q))); } catch (e) { return; }
    var arrivato = miei.daUnLink(dati);
    if (!arrivato) { diario('PERCORSO RICEVUTO: non si legge'); return; }
    diario('PERCORSO RICEVUTO: ' + (arrivato.nome || '?') + ', ' + arrivato.segni.length + ' segni');
    setTimeout(function () {
      inAttesaDi = { da: Date.now(), cosa: 'percorso-arrivato', percorso: arrivato };
      voce.parla('Ti hanno mandato un percorso' + (arrivato.nome ? ' per ' + arrivato.nome : '') +
                 ': ' + Math.round(arrivato.metri / 0.75) + ' passi, ' + arrivato.segni.length +
                 (arrivato.segni.length === 1 ? ' punto segnato' : ' punti segnati') +
                 '. Lo tengo? Dimmi sì o no.',
                 { livello: voce.GUIDA, ancheSeUguale: true });
    }, 2500);
  })();

  function salvaIMiei() {
    try { localStorage.setItem('yourbea2-percorsi-miei', JSON.stringify(miei.perSalvare())); } catch (e) {}
  }

  /* ============================================================
     I POSTI MIEI — «ogni non vedente puo' registrare i suoi riferimenti»
     Le parole e le regole stanno in parti/postiMiei.js, con 24 prove.
     Qui si attaccano alla voce, alla posizione e a WhatsApp.
     ============================================================ */
  var posti = PostiMiei({
    dist: function (a, b, c, d) { return posizione.dist(a, b, c, d); },
    aPosto: miei.aPosto, nudo: miei.soloIlNome
  });
  voce.attaccaLaLingua(lingua);
  /* la lingua del telefono, se la sappiamo parlare. Chi ha l'italiano non
     scarica niente e non cambia niente. */
  (function () {
    /* la scelta fatta a mano vince su quella del telefono: chi l'ha
       cambiata una volta non se la vede tornare indietro al riavvio. */
    var tenuta = null;
    try { tenuta = localStorage.getItem('yourbea2-lingua'); } catch (e) {}
    if (tenuta) return;
    var q = lingua.dalTelefono(LINGUE);
    if (q !== 'it') lingua.cambia(q);
  }());

  try { posti.carica(JSON.parse(localStorage.getItem('yourbea2-posti-miei') || '[]')); } catch (e) {}
  function salvaIPosti() {
    try { localStorage.setItem('yourbea2-posti-miei', JSON.stringify(posti.perSalvare())); } catch (e) {}
  }

  /* ============================================================
     QUELLO CHE AGGIUNGONO I TESTER
     «Qui c'è Elite. Qui c'è un attraversamento con semaforo» — e in
     automatico la mappa che trovano tutti si aggiorna (Vince, 25/10).
     Le regole stanno in parti/contributi.js, con 10 prove. Qui c'è solo
     l'attacco: la coda sul telefono, il codice del tester, e la rete.
     Il codice del tester si mette una volta, e finche' non c'è i
     contributi restano in coda: non si perde niente.
     ============================================================ */
  /* l'indirizzo vero del server, in linea dal 25/10 (Cloudflare Worker,
     `URBEA/server-contributi/`). Non e' su vdmdata: vive per conto suo e
     non tocca il sito. */
  var DOVE_MANDARE = 'https://contributi-yourbea.server-contributi.workers.dev/punti';
  /* all'apertura si va a vedere cosa hanno segnato gli altri: prima la
     copia sul telefono (subito), poi la rete se c'e'. */
  setTimeout(function () { dagliAltri.apri(); }, 1200);

  var contributi = Contributi({
    chi: (function () {
      try { return localStorage.getItem('yourbea2-tester') || ''; } catch (e) { return ''; }
    })(),
    leggiCoda: function () {
      try { return JSON.parse(localStorage.getItem('yourbea2-contributi') || '[]'); }
      catch (e) { return []; }
    },
    scriviCoda: function (coda) {
      try { localStorage.setItem('yourbea2-contributi', JSON.stringify(coda)); } catch (e) {}
    },
    /* La risposta si legge, non si guarda solo se e' arrivata: il server
       risponde 200 anche quando SCARTA tutto (per esempio «tester
       sconosciuto», che e' quello che capita a chi apre l'app senza il
       link col codice). Prima tornavo r.ok e la coda si svuotava: la
       camminata del 26/10 ha segnato 15 punti e sul server ce n'erano 0.
       Chi non vede ha parlato quindici volte a vuoto. */
    manda: function (coda) {
      return fetch(DOVE_MANDARE, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ v: 1, punti: coda })
      }).then(function (r) {
        if (!r.ok) return false;
        return r.json().then(function (risposta) { return risposta || true; },
                             function () { return true; });
      });
    },
    diario: diario
  });
  /* ============================================================
     IL CODICE DEL TESTER ARRIVA DA UN LINK
     «Potrei iniziare io» (Vince, 25/10). Il codice non si dice a voce —
     una sfilza di lettere e numeri detta al microfono si sbaglia — e non
     si scrive a mano su un telefono da chi non vede. Arriva in un link:
     si apre una volta, resta per sempre, e si puo' mandare su WhatsApp a
     ciascuno dei mille.
         .../nuova/?t=NOME-0000
     ============================================================ */
  (function ilCodiceDelTester() {
    var codice = null;
    try { codice = new URLSearchParams(location.search).get('t'); } catch (e) {}
    if (!codice) return;
    codice = String(codice).toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 24);
    if (codice.length < 4) return;
    try { localStorage.setItem('yourbea2-tester', codice); } catch (e) {}
    diario('TESTER: codice ' + codice);
    /* e si dice, perche' chi non vede non ha modo di sapere che e'
       andata: «sei un tester» e' anche una responsabilita'. */
    setTimeout(function () {
      voce.parla('Sei registrato come tester, codice ' + codice.split('').join(' ') +
                 '. Da adesso quello che segni arriva a tutti: dimmi «qui c\u2019\u00e8» e cosa c\u2019\u00e8.',
                 { livello: voce.GUIDA, ancheSeUguale: true });
    }, 2500);
    try {
      if (history.replaceState) {
        history.replaceState(null, '', location.pathname + location.hash);
      }
    } catch (e) {}
  })();

  /* e appena c'è rete si riprova da soli, senza che l'utente sappia
     niente: ogni due minuti, e all'avvio. */
  setTimeout(function () { contributi.provaAMandare(); }, 8000);
  setInterval(function () { contributi.provaAMandare(); }, 120000);

  /* I RIFERIMENTI CHE ARRIVANO DA UN ALTRO. Come i percorsi: si chiede,
     non si prendono di nascosto. */
  (function riferimentiInArrivo() {
    var q = null;
    try { q = new URLSearchParams(location.search).get('r'); } catch (e) {}
    if (!q) return;
    var dati = null;
    try { dati = decodeURIComponent(escape(atob(q))); } catch (e) { return; }
    var da = '';
    try { da = new URLSearchParams(location.search).get('da') || ''; } catch (e) {}
    var arrivati = posti.daUnLink(dati, da);
    if (!arrivati) { diario('RIFERIMENTI RICEVUTI: non si leggono'); return; }
    diario('RIFERIMENTI RICEVUTI: ' + arrivati.length + (da ? ' da ' + da : ''));
    setTimeout(function () {
      inAttesaDi = { da: Date.now(), cosa: 'riferimenti-arrivati', roba: arrivati };
      voce.parla('Ti hanno mandato ' + arrivati.length +
                 (arrivati.length === 1 ? ' riferimento' : ' riferimenti') +
                 (da ? ' da ' + da : '') + ': ' +
                 arrivati.slice(0, 4).map(function (x) { return x.n; }).join(', ') +
                 (arrivati.length > 4 ? ' e altri' : '') +
                 '. Li tengo? Dimmi s\u00ec o no.',
                 { livello: voce.GUIDA, ancheSeUguale: true });
    }, 3500);
  })();

  /* mandaIRiferimenti(): gli stessi binari del percorso — un link che si
     apre e basta, senza conto e senza rete. «In attesa di avere un server
     che faccia quello» (Vince, 23/10): quando il server ci sarà, questa
     resta la via che funziona anche senza. */
  function mandaIRiferimenti(aChi) {
    if (!posti.quanti()) {
      voce.parla('Non hai ancora segnato nessun riferimento.', { livello: voce.GUIDA, ancheSeUguale: true });
      return;
    }
    var dati = posti.perMandare();
    var chiave = '';
    try { chiave = btoa(unescape(encodeURIComponent(dati))); } catch (e) { chiave = ''; }
    if (!chiave) {
      voce.parla('Non sono riuscito a preparare i riferimenti.', { livello: voce.GUIDA, ancheSeUguale: true });
      return;
    }
    var link = location.origin + location.pathname + '?r=' + encodeURIComponent(chiave) +
               (ioSonoIo ? '&da=' + encodeURIComponent(ioSonoIo) : '');
    var frase = 'I miei riferimenti da Yourbea: ' + posti.quanti() +
                ' punti segnati camminando. Apri questo link e ce li hai anche tu:';
    diario('MANDO I RIFERIMENTI: ' + posti.quanti() + ', ' + link.length + ' caratteri' +
           (aChi ? ', a ' + aChi : ''));
    if (aChi) {
      var suo = contatto && somigliano(contatto.nome, aChi) ? contatto : null;
      if (suo && suo.telefono) {
        voce.parla('Mando a ' + suo.nome + ' i tuoi riferimenti. Apro WhatsApp col messaggio gi\u00e0 scritto: premi invia.',
                   { livello: voce.GUIDA, ancheSeUguale: true });
        esegui([{ cosa: 'messaggio', numero: suo.telefono, testo: frase + ' ' + link }]);
        return;
      }
    }
    if (navigator.share) {
      navigator.share({ title: 'Riferimenti Yourbea', text: frase, url: link }).catch(function () {});
      voce.parla('Scegli a chi mandarli.', { livello: voce.GUIDA, ancheSeUguale: true });
      return;
    }
    if (navigator.clipboard) {
      navigator.clipboard.writeText(frase + ' ' + link).then(function () {
        voce.parla('I riferimenti sono negli appunti: incollali dove vuoi.',
                   { livello: voce.GUIDA, ancheSeUguale: true });
      });
      return;
    }
    voce.parla('Questo telefono non sa condividere.', { livello: voce.GUIDA, ancheSeUguale: true });
  }

  var fermate = Fermate({ distanza: laDistanza, dist: function (a, b, c, d) { return posizione.dist(a, b, c, d); } });
  var paesaggio = Paesaggio({ dist: function (a, b, c, d) { return posizione.dist(a, b, c, d); },
                              verso: function (a, b, c, d) { return posizione.verso(a, b, c, d); } });
  var agganciatore = Aggancio({ dist: function (a, b, c, d) {
    var R = 6371000, P = Math.PI / 180;
    var x = (c - a) * P, y = (d - b) * P;
    var h = Math.sin(x / 2) * Math.sin(x / 2) +
            Math.cos(a * P) * Math.cos(c * P) * Math.sin(y / 2) * Math.sin(y / 2);
    return 2 * R * Math.asin(Math.sqrt(h));
  } });
  var posizione = Posizione({
    geo: navigator.geolocation || null,
    /* le vie le abbiamo gia' scaricate per gli incroci: servono anche a
       posare la lettura del GPS dove uno cammina davvero */
    aggancia: function (lat, lon, prec, aPiedi, direzione, direzioneBuona) {
      /* se «portami a» e' accesa, il tracciato: la lettura si posa su
         quella linea invece di cercarla fra tutte le vie (regola 5).
         `guida` nasce piu' sotto di qui, e a quel punto esiste. */
      var linea = (typeof guida !== 'undefined' && guida) ? guida.laLinea() : null;
      return agganciatore.aggancia({ lat: lat, lon: lon, prec: prec, aPiedi: aPiedi,
                                     direzione: direzione, direzioneBuona: direzioneBuona },
                                   SERVIZI.vie || [], linea);
    },
    /* LA FALCATA VERA, quella misurata mentre registrava un percorso:
       serve anche al motore della posizione, che coi 75 centimetri di
       tutti sbaglia di tre metri ogni venti passi su chi ha il passo
       corto. */
    falcata: function () { return laDistanza.quantoEIlPasso(); },
    /* si legge OGNI VOLTA, non una volta sola: il guscio dell'iPhone inietta
       la sua bandierina quando vuole, e leggendola al volo della partenza
       l'app credeva di essere nel browser e annunciava «non ho il permesso»
       mentre il guscio le stava passando le posizioni */
    guscio: { get haPosizione() { return !!window.urbeaHaPosizione; } },
    diario: diario
  });
  var intorno = Intorno({
    prendi: function (url, opz) {
      var o = opz || {};
      return fetch(url, o.metodo === 'POST'
        ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: o.corpo }
        : undefined).then(function (r) { return r.text(); });
    },
    leggiXML: function (t) { return new DOMParser().parseFromString(t, 'application/xml'); },
    diario: diario
  });
  // la porta che il guscio dell'iPhone chiama
  /* dal guscio arrivano anche il corso e la velocita' che calcola il
     telefono, con la loro accuratezza: i vecchi gusci mandano solo i
     primi tre numeri, e quelli restano undefined. */
  window.urbeaPosizione = function (lat, lon, prec, corso, corsoPrec, vel, velPrec) {
    posizione.dalGuscio(lat, lon, prec,
                        { corso: corso, corsoPrec: corsoPrec, vel: vel, velPrec: velPrec });
  };
  /* il passometro del telefono: fermo, cammina, corre, bici, mezzo. Vale
     piu' della velocita' del GPS, e da sottoterra arriva lo stesso. */
  window.urbeaAttivita = function (come, sicuro) { posizione.comeMiMuovo(come, sicuro); };
  /* ---------- LA BUSSOLA ---------- 9/11/2026
     Da che parte hai la faccia. Il guscio la manda ogni volta che gira
     di qualche grado; `prec` e' la precisione dichiarata da iOS
     (negativa = non lo sa). Senza questa, da fermo «davanti a te» era
     un sorteggio: 155 gradi di ballo a San Gemini. */
  window.urbeaBussola = function (gradi, prec) {
    posizione.laBussola(gradi, prec);
  };
  /* L'AUDIO E' TORNATO DOPO UNA TELEFONATA. «Ieri mi hanno chiamato e dopo
     non si e' riattaccata» (Vince, 24/10): iOS mette in pausa l'audio, la
     frase resta ferma a meta' e la coda non riparte piu'. */
  /* IL GUSCIO LO SAPEVA E NON LO DICEVA. Il 28/10 l'interruzione
     dell'audio e' arrivata (10:27:35) e la fine non e' arrivata MAI: in
     cinque ore, zero «interruzione finita». La pagina restava a credere
     di parlare. Adesso l'inizio dell'interruzione si sa subito. */
  window.urbeaAudioInterrotto = function () {
    turno.interruzioneInizia('audio preso da fuori');
    diario('AUDIO: interrotto da fuori, chiudo la frase in corso');
    voce.interrotta();
  };

  /* ---------- DOPO UN'INTERRUZIONE L'ORECCHIO VA RIFATTO ---------- 19/11/2026
     Latina, il quaderno di oggi. Fino alle 16:23 il microfono sentiva
     tutto: 36 pezzi in sei minuti, le frasi arrivate intere. Poi, alle
     16:24:02:

         — torno in primo piano —
         audio: iOS dice interruzione (non decido niente qui)
         audio: interruzione finita, riconfermo la sessione
         VOCE: l'audio e' tornato, riprendo
         MICROFONO: acceso (la pagina vuole ascoltare)

     e da li' in poi, per VENTI MINUTI, zero pezzi. Non uno vuoto: zero.
     L'orecchio veniva riconfigurato 136 volte (pezzi da 2 secondi, da 5
     secondi, avanti e indietro) e non consegnava niente. Vince: «dopo le
     prime segnalazioni e' diventata muta e sorda».

     IL PERCHE', nel guscio: alla fine dell'interruzione fa
         if vuoleAscoltare && orecchio == nil { apriMicrofono() }
     e l'orecchio NON era nil — era vivo come oggetto e morto come
     motore audio, perche' iOS gli aveva tolto l'ingresso. Cosi' non lo
     rifaceva nessuno. E la guardia della sordita' non scattava: quella
     conta i pezzi VUOTI, e di pezzi non ne arrivava nemmeno uno.
     Il silenzio totale era invisibile a tutti e due.

     QUI SI RIMEDIA DALLA PAGINA, che e' l'unica parte che si aggiorna
     da sola: chiudere e riaprire l'ascolto fa fare al guscio
     spegni()+accendi(), e accendi() si costruisce un registratore
     nuovo. Il guscio va corretto lo stesso — e' li' il difetto — ma
     quello richiede un build col telefono attaccato.
     Il freno dei trenta secondi non e' prudenza: far ripartire il
     registratore genera un'altra notifica di interruzione, ed e'
     l'anello infinito del 10/11 (98 pezzi vuoti in un'ora). */
  var quandoRifattoLOrecchio = 0, riprovePerLOrecchio = {};
  function rifaiLOrecchio(perche) {
    /* SI GUARDA micChiuso, NON ascoltoVoluto — e non e' un dettaglio.
       `ascoltoVoluto` si mette a true solo nel ramo del browser:
       apriAscolto(), dentro il guscio, esce alla riga di
       `window.urbeaAscolta` e non ci arriva mai. Sul telefono resta
       false per sempre, cioe' esattamente dove serve questa
       riparazione non sarebbe mai partita. `micChiuso` invece dice la
       stessa cosa in tutt'e due i mondi: la pagina vuole ascoltare o
       no. (Visto provandola, non leggendola.) */
    /* e se proprio adesso la pagina tiene il microfono chiuso perche'
       sta parlando, non si rinuncia: si riprova fra due secondi. Senza
       questo, un'interruzione che capita mentre lei parla lascia
       l'orecchio morto come prima (visto al banco: la prima chiamata
       cadeva proprio cosi'). */
    if (micChiuso) {
      if ((riprovePerLOrecchio[perche] || 0) >= 5) {
        diario('ORECCHIO: non lo rifaccio, il microfono resta chiuso apposta');
        return;
      }
      riprovePerLOrecchio[perche] = (riprovePerLOrecchio[perche] || 0) + 1;
      diario('ORECCHIO: sta parlando, lo rifaccio fra due secondi');
      setTimeout(function () { rifaiLOrecchio(perche); }, 2000);
      return;
    }
    riprovePerLOrecchio[perche] = 0;
    var adesso = Date.now();
    if (adesso - quandoRifattoLOrecchio < 30000) {
      diario('ORECCHIO: rifatto da poco, lascio stare (' + perche + ')');
      return;
    }
    quandoRifattoLOrecchio = adesso;
    diario('ORECCHIO RIFATTO: ' + perche);
    try { chiudiAscolto(); } catch (e) {}
    /* e si riapre comunque: chiudiAscolto() ha appena messo micChiuso a
       true, quindi riguardarlo qui vorrebbe dire non riaprire mai. */
    setTimeout(function () { try { apriAscolto(); } catch (e) {} }, 400);
  }
  /* ---------- NEL GUSCIO L'ORECCHIO LO RIFA' IL GUSCIO ---------- 11/12/2026
     La toppa qui sopra e' del 19/11, e il commento lo diceva: «il guscio
     va corretto lo stesso — e' li' il difetto». Il guscio E' stato
     corretto (adesso alla fine dell'interruzione fa sempre
     spegni()+apriMicrofono()), e da allora rimediano in DUE.
     Latina, 11/12, 15:01:19, un secondo solo:
         ORECCHIO: spento (10 pezzi buoni) / acceso   <- il guscio
         ORECCHIO RIFATTO: l'audio e' tornato         <- questa riga
         ORECCHIO: spento (10 pezzi buoni) / acceso   <- di nuovo
     Due accensioni, due catene di riprove, 447 pezzi «non parte» in
     quattro minuti e zero frasi sentite fino alla chiusura.
     Nel guscio quindi non si rifa' niente: si riprende la voce e si
     lascia fare a lui. Nel browser non c'e' nessun guscio che rimedi, e
     la toppa resta. */
  window.urbeaAudioTornato = function () {
    turno.interruzioneFinisce();     // regola 7: finita l'interruzione si riprende
    try { voce.riprendi(); } catch (e) {}
    if (window.urbeaAscolta) {
      diario('ORECCHIO: non lo rifaccio io, ci pensa il guscio');
      return;
    }
    rifaiLOrecchio('l\'audio e\' tornato dopo un\'interruzione');
  };
  /* ============================================================
     QUANTO E' LUNGO IL TUO PASSO, misurato e non supposto
     L'app conta tutto in passi, e usava 75 centimetri: la media di una
     popolazione, che non e' il passo di nessuno. Cambia con l'altezza,
     con la fretta, e chi cammina col bastone lo fa piu' corto. A sedici
     passi da una porta, fra 0,60 e 0,80 ci sono quattro metri — cioe' la
     porta sbagliata, e chi non vede ci va a sbattere.
     Non si chiede niente a nessuno: si misura mentre registra un
     percorso, cosa che fa gia'. Il GPS da' i metri, il telefono i passi,
     e la falcata e' la divisione. Si dice una volta sola, e resta. */
  var passiOra = 0, passiAllInizio = null;
  window.urbeaPassi = function (n) {
    passiOra = Number(n) || 0;
    /* e i passi dicono anche se sei FERMO: il GPS da solo non lo sa —
       camminando resta dentro il suo cerchio e l'app credeva che ti
       fossi fermato davanti a ogni monumento. */
    try { posizione.quantiPassi(passiOra); } catch (e) {}
  };
  try {
    var p0 = Number(localStorage.getItem('yourbea2-passo') || 0);
    if (p0 && laDistanza.metti(p0)) diario('IL TUO PASSO: ' + p0 + ' m (misurato prima d\'ora)');
  } catch (e) {}
  function cominciaAMisurareIlPasso() {
    passiAllInizio = passiOra;
  }
  function finisciDiMisurareIlPasso(metri) {
    if (passiAllInizio === null) return;
    var fatti = passiOra - passiAllInizio;
    passiAllInizio = null;
    if (laDistanza.eMisurato()) return;        // si misura una volta sola
    var l = laDistanza.regola(metri, fatti);
    if (!l) { diario('IL TUO PASSO: non misurabile (' + Math.round(metri) + ' m, ' + fatti + ' passi)'); return; }
    try { localStorage.setItem('yourbea2-passo', String(l)); } catch (e) {}
    diario('IL TUO PASSO: ' + l + ' m (' + Math.round(metri) + ' m in ' + fatti + ' passi)');
    voce.parla('E ho misurato il tuo passo: ' + Math.round(l * 100) +
               ' centimetri. Da adesso quando ti dico «a venti passi» sono i tuoi.',
               { livello: voce.GUIDA, ancheSeUguale: true });
  }

  /* ============================================================
     COM'E' MESSO IL TELEFONO: VOICEOVER E IL TESTO GRANDE
     Il guscio lo sa e adesso lo dice (Guscio.swift, mandaAccessibilita).
     Verificato sul telefono di Vince il 20/10:
       «accessibilita: VoiceOver spento, testo UICTContentSizeCategoryXL».
     Serve a due cose, e nessuna delle due si puo' chiedere a parole:
     1. IL TESTO. Se uno ha messo il testo grande nelle impostazioni del
        telefono, lo vuole grande dappertutto — non deve venire qui a
        premere «Testo più grande» per la terza volta nella sua vita. Si
        parte come l'ha messo lui; se poi lo cambia nell'app, la sua scelta
        vince e non la si tocca piu'.
     2. VOICEOVER. Chi lo tiene acceso non vede: e' il modo onesto di
        saperlo senza chiederglielo, e vale per il prezzo (Turismo gratis
        con VoiceOver) e per non parlargli sopra. */
  var voiceOver = false;
  window.urbeaAccessibilita = function (vo, testoGrande, taglia) {
    voiceOver = !!vo;
    document.body.dataset.voiceover = voiceOver ? 'si' : 'no';
    diario('ACCESSIBILITA: VoiceOver ' + (voiceOver ? 'acceso' : 'spento') + ', testo ' + (taglia || '?'));
    var scelto = null;
    try { scelto = localStorage.getItem('yourbea2-testo'); } catch (e) {}
    if (scelto) return;                     // la sua scelta vince
    var t = String(taglia || '');
    var grande = testoGrande || /XXL|XXXL|Accessibility/i.test(t);
    var medio = /\bXL\b/.test(t) || /_XL$/.test(t);
    if (grande) document.body.dataset.testo = 'enorme';
    else if (medio) document.body.dataset.testo = 'grande';
  };
  window.conVoiceOver = function () { return voiceOver; };

  /* ============================================================
     L'ABBONAMENTO
     «Ora abbonamento settimanale per i turisti», «App Store iPhone»
     (Vince, 21/10). Il pagamento lo fa Apple dentro il guscio
     (guscio-ios/Yourbea/Acquisti.swift); qui si sa soltanto com'è messo, e
     lo si può dire e chiedere a voce.
     23/12/2026 — QUI SONO CAMBIATE DUE REGOLE SU TRE, e vanno
     scritte perché erano scelte, non dimenticanze:
     - «Utilità è gratis per sempre» e «con VoiceOver acceso anche
       Turismo è gratis»: TOLTE. Vince, 23/12: «l'app costa 4.99 alla
       settimana. Punto», e per chi non vede «ci mandano una mail e noi
       la distribuiamo gratis». Non la riconosce più l'app da sola: la
       apriamo noi, con una chiave (vedi LA CHIAVE, più sotto).
     - Dove non si può pagare non si chiude: RESTA. Sul web il negozio
       non c'è, e mettere un muro davanti a una porta che non si apre è
       peggio che lasciarla aperta. */
  var abbonamento = { attivo: false, scadenza: null, prezzo: null };
  /* IL NEGOZIO HA RISPOSTO? Non è la stessa cosa di «c'è un prezzo».
     Il guscio chiama urbeaAbbonamento appena la pagina è in piedi, e
     se il prodotto non si trova manda prezzo null. Distinguere i due
     casi è tutto il punto del muro: «non ha ancora risposto» non
     autorizza a chiudere niente. */
  var negozioHaRisposto = false;
  window.urbeaAbbonamento = function (attivo, scadenza, prezzo) {
    negozioHaRisposto = true;
    abbonamento = { attivo: !!attivo, scadenza: scadenza || null, prezzo: prezzo || null };
    diario('ABBONAMENTO: ' + (abbonamento.attivo ? 'attivo' : 'no') +
           (abbonamento.prezzo ? ', ' + abbonamento.prezzo : ''));
    if (abbonamento.attivo) apriSePuoi();
  };
  window.urbeaEsitoAcquisto = function (frase) {
    voce.parla(String(frase || ''), { livello: voce.GUIDA, ancheSeUguale: true });
  };

  /* QUANDO IL PASS FINISCE, LO DICE. Una volta sola.
     «Si deve rinnovare o no?» — no, e per una ragione sola: un turista sta
     in città tre o quattro giorni, e un abbonamento che si rinnova lo
     addebiterebbe proprio quando l'app è diventata inutile. Quello non è
     un cliente, è un rimborso con una stella attaccata.
     Ma il silenzio non va bene lo stesso: se il pass finisce e l'app
     smette di raccontare senza spiegare, uno pensa che si sia rotta. Lo
     dice una volta, e decide lui. È il rinnovo onesto.
     Si segna la scadenza di cui si è già parlato, così non lo ripete a
     ogni avvio: ogni pass ha la sua data, e vale come firma. */
  var scadenzaDetta = 0;
  try { scadenzaDetta = Number(localStorage.getItem('yourbea2-pass-detto') || 0); } catch (e) {}
  setInterval(function () {
    if (!acceso || !abbonamento.scadenza) return;
    if (abbonamento.attivo) return;
    if (abbonamento.scadenza > Date.now()) return;
    if (scadenzaDetta === abbonamento.scadenza) return;
    scadenzaDetta = abbonamento.scadenza;
    try { localStorage.setItem('yourbea2-pass-detto', String(scadenzaDetta)); } catch (e) {}
    diario('PASS finito: lo dico una volta');
    voce.parla('Il pass di sette giorni è finito. Se vuoi continuare a sentire i racconti, dimmi «Yourbea compra» e ne prendo un altro. Per il resto — le strade, i negozi, «portami a» — l\'app resta come prima, e non si paga.',
               { livello: voce.GUIDA, ancheSeUguale: true });
  }, 60000);

  /* turismoPagato() stava qui e non la chiamava nessuno: apriva il
     racconto a chi aveva VoiceOver. Dal 23/12 la porta è una sola,
     puoUsare(), e vale per tutta l'app. Una funzione morta che sembra
     viva è peggio di nessuna funzione: si legge e si crede che l'app
     faccia una cosa che non fa più. */

  function diciAbbonamento() {
    if (voiceOver) {
      voce.parla('Con VoiceOver acceso Turismo è gratis: non c\'è niente da pagare.',
                 { livello: voce.GUIDA, ancheSeUguale: true });
      return;
    }
    if (!window.urbeaSaComprare) {
      voce.parla('Da qui non si può ancora comprare: l\'abbonamento si prende dall\'app dell\'iPhone.',
                 { livello: voce.GUIDA, ancheSeUguale: true });
      return;
    }
    if (abbonamento.attivo) {
      var q = '';
      if (abbonamento.scadenza) {
        var g = Math.max(0, Math.round((abbonamento.scadenza - Date.now()) / 86400000));
        q = g <= 1 ? ' Si rinnova domani.' : (' Si rinnova fra ' + g + ' giorni.');
      }
      voce.parla('Yourbea è aperta.' + q + ' Se non la vuoi più, si ferma dalle Impostazioni dell\'iPhone.',
                 { livello: voce.GUIDA, ancheSeUguale: true });
      return;
    }
    /* 23/12/2026: il pass di sette giorni che non si rinnovava e'
       diventato un abbonamento settimanale vero, e si rinnova. Dirlo
       prima, chiaro, e dire anche dove si ferma: a chi non vede non
       si puo' chiedere di cercare la riga giusta in Impostazioni
       dopo che gli e' arrivato l'addebito. */
    voce.parla('Yourbea costa' +
               (abbonamento.prezzo ? ' ' + abbonamento.prezzo : ' 4 euro e 99') +
               ' a settimana, e si rinnova da solo finché non lo fermi dalle Impostazioni dell\'iPhone. ' +
               'Dimmi «compra» per prenderlo, «ripristina» se l\'hai già pagato, ' +
               'oppure «ho una chiave» se te ne abbiamo data una.',
               { livello: voce.GUIDA, ancheSeUguale: true });
  }

  /* ============================================================
     LA CHIAVE — 23/12/2026
     «I non vedenti ci mandano una mail e noi la distribuiamo gratis»,
     «per i segnalatori noi avremo un elenco che gliela rinnova ogni
     mese» (Vince).

     L'app si paga 4,99 a settimana dall'App Store. La chiave e'
     l'altra porta, quella che apriamo noi a mano: «vista» per chi non
     vede (gratis, non scade), «segnala» per chi mette punti sulla
     mappa (un mese, e si allunga da sola a ogni punto mandato).

     COME ARRIVA. Non si detta: il riconoscimento del parlato sbaglia
     le lettere, e dodici lettere sbagliate sono dodici occasioni di
     far sentire stupido uno che non vede. Nella mail ci va il LINK:
         https://yourbea.it/nuova/?chiave=ACDE-FHJK-MNPQ
     lui lo tocca, l'app si apre e la chiave e' gia' dentro. Niente da
     scrivere, niente da ripetere. Chi vede puo' anche scriverla nel
     campo dei comandi, e va bene come viene: minuscole, spazi.

     SI RICONTROLLA, MA NON SI CHIUDE PER UN SEMAFORO ROSSO. La
     chiave vive nel deposito del telefono con la sua scadenza. A ogni
     avvio si richiede al server se e' ancora buona; se il server non
     risponde — metro, galleria, campagna — si tiene quella che
     c'e' fino alla sua scadenza. Un'app che smette di parlare a uno
     che non vede perche' manca la linea e' peggio di un'app che
     regala una settimana.
     ============================================================ */
  var CHIAVE_DOVE = 'https://contributi-yourbea.server-contributi.workers.dev/chiave';
  var chiave = null;            // { codice, tipo, fino }
  try {
    var salvata = JSON.parse(localStorage.getItem('yourbea2-chiave') || 'null');
    if (salvata && salvata.codice) chiave = salvata;
  } catch (e) {}

  function chiaveBuona() {
    if (!chiave || !chiave.codice) return false;
    if (chiave.fino && chiave.fino < Date.now()) return false;
    return true;
  }

  function scriviLaChiave(c) {
    chiave = c;
    try {
      if (c) localStorage.setItem('yourbea2-chiave', JSON.stringify(c));
      else localStorage.removeItem('yourbea2-chiave');
    } catch (e) {}
  }

  /* provaLaChiave(): la manda al server e torna la frase da dire.
     `zitto` serve all'avvio: si ricontrolla senza parlare addosso a
     nessuno, e si parla solo se la risposta cambia qualcosa. */
  function provaLaChiave(codice, zitto) {
    var c = String(codice || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (c.length !== 12) {
      if (!zitto) voce.parla('Quella non è una chiave: sono dodici lettere e numeri, in tre gruppi.',
                             { livello: voce.GUIDA, ancheSeUguale: true });
      return Promise.resolve(false);
    }
    var scritta = c.slice(0, 4) + '-' + c.slice(4, 8) + '-' + c.slice(8, 12);
    return fetch(CHIAVE_DOVE + '?c=' + encodeURIComponent(scritta))
      .then(function (r) { return r.json(); })
      .then(function (d) {
        if (d && d.buona) {
          scriviLaChiave({ codice: scritta, tipo: d.tipo, fino: d.fino || null });
          diario('CHIAVE: buona, ' + d.tipo + (d.fino ? ', fino al ' + new Date(d.fino).toLocaleDateString('it-IT') : ', non scade'));
          setTimeout(apriSePuoi, 2500);   // dopo la frase, non sopra
          if (!zitto) {
            voce.parla(d.tipo === 'segnala'
              ? 'Chiave riconosciuta. Yourbea è tua per un mese, e si allunga ogni volta che segnali qualcosa.'
              : 'Chiave riconosciuta. Yourbea è tua, e non scade.',
              { livello: voce.GUIDA, ancheSeUguale: true });
          }
          return true;
        }
        /* il server dice di no: si butta solo se dice che NON LA
           CONOSCE o che l'abbiamo tolta. «Scaduta» la lascia dov'è,
           perché una chiave «segnala» scaduta torna buona da sola il
           giorno che quella persona manda un punto. */
        var p = (d && d.perche) || 'non lo so';
        diario('CHIAVE: no (' + p + ')');
        if (p === 'non la conosco' || p === 'tolta') scriviLaChiave(null);
        if (!zitto) {
          voce.parla(p === 'scaduta'
            ? 'Quella chiave è scaduta. Se segnali qualcosa torna buona da sola.'
            : 'Questa chiave non la conosco. Controlla di averla copiata tutta.',
            { livello: voce.GUIDA, ancheSeUguale: true });
        }
        return false;
      })
      .catch(function () {
        /* niente linea: non si tocca niente e non si spaventa nessuno */
        diario('CHIAVE: il server non risponde, tengo quella che ho');
        if (!zitto) voce.parla('Non riesco a controllare la chiave adesso: manca la linea. Riprova fra poco.',
                               { livello: voce.GUIDA, ancheSeUguale: true });
        return chiaveBuona();
      });
  }

  /* LA CHIAVE DAL LINK. Arriva per mail, lui la tocca, e qui dentro
     c'è già. Si toglie subito dall'indirizzo: una chiave che resta
     scritta nella barra finisce nella cronologia e nelle schermate che
     uno manda per chiedere aiuto. */
  (function dallIndirizzo() {
    var m = /[?&]chiave=([A-Za-z0-9\-]{12,20})/.exec(location.search || '');
    if (!m) return;
    var c = m[1];
    try {
      var pulito = location.pathname + (location.search || '').replace(/([?&])chiave=[^&]*&?/, '$1').replace(/[?&]$/, '');
      history.replaceState(null, '', pulito + (location.hash || ''));
    } catch (e) {}
    setTimeout(function () { provaLaChiave(c, false); }, 1200);
  }());

  /* a ogni avvio si richiede al server: una «segnala» può essersi
     allungata (ha mandato punti) o essere scaduta. In silenzio. */
  if (chiave && chiave.codice) setTimeout(function () { provaLaChiave(chiave.codice, true); }, 4000);

  /* diciLaChiave(): «Yourbea, ho una chiave» */
  function diciLaChiave() {
    if (chiaveBuona()) {
      var q = '';
      if (chiave.fino) {
        var g = Math.max(0, Math.round((chiave.fino - Date.now()) / 86400000));
        q = g <= 1 ? ' Finisce domani, e basta un punto segnato per allungarla.'
                   : (' Vale ancora ' + g + ' giorni, e ogni punto che segnali la allunga.');
      } else {
        q = ' Non scade.';
      }
      voce.parla('La chiave ce l\'hai già.' + q, { livello: voce.GUIDA, ancheSeUguale: true });
      return;
    }
    voce.parla('La chiave te la mandiamo noi per mail, e dentro c\'è un collegamento: toccalo e si mette da sola. ' +
               'Se invece ce l\'hai scritta, dettamela pure lettera per lettera, oppure scrivila qui.',
               { livello: voce.GUIDA, ancheSeUguale: true });
    try {
      var campo = document.getElementById('scrivi');
      if (campo && campo.offsetParent !== null) { campo.value = ''; campo.focus(); }
    } catch (e) {}
  }

  /* puoUsare(): la porta dell'app. Dentro ci sono le sole tre cose che
     la tengono aperta, e sono in quest'ordine apposta:
       - la chiave nostra, che vale più di tutto;
       - l'abbonamento pagato ad Apple;
       - un posto dove comprare non c'è (il web): lì non si chiude,
         perché un muro davanti a una porta che non si apre è solo un
         muro. */
  /* IL MURO SI APRE DA SOLO. Chi ha appena pagato, o ha appena messo
     la chiave, non deve cercare un tasto: entra e basta, nel modo in
     cui stava prima (o Utilità, che è quello di chi non vede). */
  function apriSePuoi() {
    if (!fermoAlMuro || !puoUsare()) return;
    var prima = 'utilita';
    try { prima = localStorage.getItem('yourbea2-modo') || 'utilita'; } catch (e) {}
    diario('MURO: si apre');
    entra(prima);
  }

  function puoUsare() {
    if (chiaveBuona()) return true;
    if (abbonamento.attivo) return true;
    if (!window.urbeaSaComprare) return true;
    /* ---------- IL NEGOZIO CHIUSO ---------- 23/12/2026
       Il guscio dice di saper comprare, ma il prodotto non c'è: il
       prezzo torna vuoto. Succede davvero, e a gente vera:
         - l'apk scaricato da yourbea.it, che sta fuori dal Play Store
           e quindi non ha nessun negozio a cui chiedere;
         - le build di TestFlight finché l'abbonamento non è approvato;
         - un telefono dove gli acquisti sono bloccati dai genitori.
       In tutti e tre i casi chiudere l'app vorrebbe dire: paga da una
       porta che non esiste. È la stessa regola del browser, e vale
       anche qui. Si aspetta che il negozio abbia risposto: prima di
       allora non si sa niente, e nel dubbio si lascia aperto. */
    if (negozioHaRisposto && !abbonamento.prezzo) return true;
    if (!negozioHaRisposto) return true;
    return false;
  }
  window.YBpuoUsare = puoUsare;          // per le prove

  /* la pagina (index.html) ha bisogno di far dire una frase: il tasto
     «come si mette sulla Home» su iPhone, che spiega i due tocchi. */
  /* il guscio la chiama quando avvicini il telefono alla faccia: chi fa
     quel gesto vuole parlare adesso, non aspettare la fine della frase. */
  window.YBzitta = function () { voce.ferma('il telefono alla bocca'); };

  /* ============================================================
     DOPO IL GESTO, BASTA DIRE LA COSA — 01/11/2026
     «Rendere agevole e immediata la segnalazione» (Vince). Stamattina,
     47 frasi sentite e 9 segnalazioni riuscite: «Palazzo dell'Eni»,
     «Gelateria crema molato», «Condominio e alberi», «sono i gradini
     sono sulla sinistra» — tutte cose che voleva mettere sulla mappa, e
     nessuna e' arrivata, perche' senza «qui c'e'» davanti non sono
     segnalazioni.
     Aggiungere «qui c'e'» a ogni frase e' il contrario di immediato.
     Ma c'e' un momento in cui l'app SA che le stai parlando: quando le
     porti il telefono alla bocca e lei risponde «Dimmi». In quei dieci
     secondi una frase che non e' un comando non e' una chiacchiera: e'
     la cosa che volevi segnare. */
  var alLaBoccaFino = 0;
  var zittaFinoA = 0;
  var gestoDa = 0;            // quando e' arrivato l'ultimo gesto del sensore
  var sentitoDopoIlGesto = false;   // dopo il gesto e' arrivata una frase?
  window.YBalLaBocca = function () {
    turno.gesto();
    alLaBoccaFino = Date.now() + 10000;
    /* ---------- IL GESTO LA FA TACERE ---------- 10/11/2026
       «Quando metto il telefono alla bocca capisce che sto per fare una
       segnalazione e smette di parlare» (Vince). Prima si fermava la
       frase in corso ma la coda ripartiva subito, e si parlava sopra a
       chi detta. Adesso per dieci secondi il turno e' TUO: lei tace,
       tranne un pericolo immediato. */
    /* se il «Dimmi» del gesto e' appena partito (YBdillo, qui sopra, ha
       gia' troncato tutto), non si tronca di nuovo: si taglierebbe la
       ricevuta che stiamo dando. */
    if (Date.now() - gestoDa > 1500) voce.ferma('il telefono alla bocca');
    turno.tuInizi();
    zittaFinoA = Date.now() + 10000;
    sentitoDopoIlGesto = false;
    diario('ALLA BOCCA: taccio, e per dieci secondi quello che dici lo segno');
    setTimeout(function () {
      if (Date.now() < zittaFinoA) return;        // un altro gesto ha riaperto i dieci secondi
      turno.tuFinisci();
      diario('ALLA BOCCA: finita');
      /* ---------- SE NON HO SENTITO, LO DICO ---------- 2/12/2026
         «se non so eseguire un comando deve rispondere» (Vince).
         A Taranto il gesto e' stato fatto 8 volte e il riconoscitore non
         ha consegnato NIENTE 5 volte (15:43:23, 15:44:07, 15:47:20,
         15:47:46, 15:51:18): l'audio c'era — alle 15:43:24 un pezzo da
         13,8 secondi e 64 KB — e il testo no. Lui parlava e l'app
         restava muta: non sapeva nemmeno se l'aveva sentito.
         Il silenzio non e' una risposta. Se nei dieci secondi non arriva
         niente, lo si dice. */
      if (!sentitoDopoIlGesto) {
        diario('ALLA BOCCA: non ho sentito niente, lo dico');
        voce.parla('Non ho sentito. Riprova.', { livello: voce.GUIDA, ancheSeUguale: true });
      }
    }, 10100);
  };

  /* ============================================================
     IL GUSCIO DICE QUANDO PARLI TU — 7/11/2026, regole 2 e 4
     Il riconoscitore del telefono sa due cose che la pagina da sola non
     puo' sapere: quando hai COMINCIATO a parlare (il primo pezzo di
     frase) e quando hai FINITO (la frase consegnata). Senza queste due il
     vigile del turno non puo' farla tacere sopra di te (regola 2) ne'
     tenere fermo il microfono mentre parli (regola 4).
     Il guscio chiama queste, e non deve sapere nient'altro.
     ============================================================ */
  window.YBtuInizi = function () { turno.tuInizi(); };
  window.YBtuFinisci = function () { turno.tuFinisci(); };
  /* e il guscio chiede se puo' riavviare il microfono: se stai parlando,
     no — e' la regola 4, «nessuna frase persa». */
  window.YBpossoRiavviare = function () { return turno.puoRiavviareIlMicrofono(); };

  /* SE UN'ALTRA APP STA SUONANDO, YOURBEA TACE — scelta di Vince, 21/10,
     dopo aver scoperto che l'app si addormentava proprio quando apriva
     Radio 24. Tace, ma resta viva e continua a seguire la strada: appena
     la radio finisce riprende. Se nel frattempo qualcuno chiede qualcosa,
     gli si risponde — una domanda non si lascia cadere. */
  var altraRadio = false;
  var ultimoSegnoDiVita = 0;
  window.YBaltraRadio = function (acceso) {
    altraRadio = !!acceso;
    diario('ALTRA APP CON L\'AUDIO: ' + (altraRadio ? 'taccio' : 'posso riparlare'));
    if (altraRadio) voce.ferma('un\'altra app ha preso l\'audio');
  };

  window.YBdillo = function (t, dalTocco) {
    /* il guscio passa i millesimi dal tocco del sensore: da qui in poi il
       tempo lo conta la pagina, e chi fa partire la voce scrive la somma. */
    if (dalTocco) {
      dimmiDalTocco = Number(dalTocco) || 0;
      dimmiChiesto = Date.now();
      /* ---------- IL «DIMMI» DEL GESTO SI DICE SEMPRE ---------- 2/12/2026
         «quando porto il tele alla bocca sto per fare una segnalazione —
         questa e' la regola» (Vince).
         A Taranto il «Dimmi» non e' uscito 4 volte su 8: 15:43:23,
         15:47:46, 15:53:11, 15:53:20, tutte con «TURNO: non e' il mio
         turno (parliTu), non dico: Dimmi». Il «parliTu» l'avevano aperto
         i pezzi di frase del microfono PRIMA del gesto, e il gesto e'
         proprio quello che lo annulla.
         Qui si fa tutto in quest'ordine, perche' l'ordine conta: prima
         si tronca quello che sta dicendo (altrimenti il «Dimmi» finisce
         in coda e arriva mezzo minuto dopo), poi si chiude il «parliTu»
         vecchio, e solo allora si parla. La chiamata del guscio a
         YBalLaBocca arriva subito dopo e non deve troncare questo
         «Dimmi»: per quello si segna il momento del gesto. */
      gestoDa = Date.now();
      voce.ferma('il telefono alla bocca');
      turno.gesto();
    }
    if (!voce.parla(t, { livello: voce.GUIDA, ancheSeUguale: true }) && dalTocco) {
      /* IL CRONOMETRO SI DISARMA. Restando armato su un «Dimmi» mai detto
         si attaccava alla prima frase che partiva dopo, e il quaderno di
         Taranto ha scritto quattro numeri falsi: «la voce parte 31278 /
         74831 / 26854 / 27853 ms dopo il tocco». I veri erano 1330 e
         5090. Un numero sbagliato e' peggio di nessun numero. */
      diario('DIMMI: non detto');
      dimmiChiesto = 0;
    }
  };

  /* ---------- lo schermo ---------- */
  function mostra(cosa) {
    /* la riga di sopra vuota resta VUOTA: col trattino al posto suo, sullo
       schermo restava un segno che non voleva dire niente. */
    if (cosa.dove !== undefined) el('dove').textContent = cosa.dove || '';
    if (cosa.titolo !== undefined) el('cosa').textContent = cosa.titolo;
    if (cosa.testo !== undefined) {
      el('corpo').textContent = cosa.testo;
      el('corpo').className = 'corpo' + (cosa.attesa ? ' attesa' : '');
    }
    if (cosa.gradino !== undefined) el('gradino').textContent = cosa.gradino;
  }
  function stato(t, male) {
    el('stato').innerHTML = t;
    el('stato').className = 'stato' + (male ? ' male' : '');
  }
  /* IL RIQUADRO PER IL LETTORE DI SCHERMO, e perché quasi sempre deve
     restare vuoto.
     «Mia sorella ha sentito tre voci», e lei ha ANDROID — quindi TalkBack,
     che è il lettore di schermo di Android come VoiceOver lo è di iPhone.
     Chi non vede lo tiene acceso sempre: è il modo in cui usa il telefono.
     Questo riquadro è aria-live, cioè il lettore di schermo legge ad alta
     voce tutto quello che ci finisce dentro. E noi ci scrivevamo LA STESSA
     FRASE che la nostra voce stava dicendo: ogni cosa detta due volte, la
     nostra voce e il lettore sopra. Il commento nella pagina diceva già la
     regola giusta — «qui va quello che l'app NON dice» — ma il codice
     faceva il contrario.
     Adesso ci va solo quando la voce non c'è: telefono senza sintesi, o
     audio negato. Allora il lettore di schermo è l'unica uscita e serve. */
  function alLettore(t, laVoceLoDice) {
    try {
      if (laVoceLoDice && window.speechSynthesis) { el('muto').textContent = ''; return; }
      el('muto').textContent = t;
    } catch (e) {}
  }

  /* ---------- quello che c'è intorno, pronto per il racconto ---------- */
  var SERVIZI = { punti: [], aree: [], alberi: [] };

  /* ============================================================
     QUELLO CHE HANNO SEGNATO GLI ALTRI — 01/11/2026
     «Una mappa online sul sito che si aggiorna in tempo reale dai vari
     tester, e tutte le volte che si apre la app si fa riferimento a
     quella mappa» — «un sistema misto?» (Vince). I contributi salivano
     dal 25/10 e non tornavano giu': 28 punti sul server, e le
     segnalazioni di stamattina non le sentiva nessuno, nemmeno lui.
     Le regole stanno in parti/dagliAltri.js. Qui ci sono solo i tubi:
     come si chiede al server, e dove si tiene la copia sul telefono. */
  var dagliAltri = DagliAltri({
    dist: posizione.dist,
    diario: diario,
    prendi: function () {
      /* lo stesso indirizzo a cui si mandano (DOVE_MANDARE, riga 511):
         un server solo, una strada sola. */
      return fetch(DOVE_MANDARE, { cache: 'no-store' })
        .then(function (r) {
          if (!r.ok) throw new Error('il server dice ' + r.status);
          return r.json();
        });
    },
    leggiSalvati: function () {
      try { return JSON.parse(localStorage.getItem('yourbea2-dagli-altri') || 'null'); }
      catch (e) { return null; }
    },
    salva: function (roba) {
      try { localStorage.setItem('yourbea2-dagli-altri', JSON.stringify(roba)); } catch (e) {}
    }
  });
  /* cosaHoIntorno(): com'è fatto il posto dove sei, in tre cose.
     «Per i non vedenti la descrizione del luogo in cui si è» — «è
     inutile mettere il meccanico, l'autosalone e queste cose: meglio
     mettere negozi di utilità. Commissariato. Polizia. Tabaccaio. Poste.
     Bar. Ristoranti» (Vince, 23/10).
     Si pesca da tutt'e due le parti — i monumenti, che orientano e si
     vedono da lontano, e i negozi, che sono quelli di cui si dice il
     nome al telefono — e si ordina per quanto serve a chi cammina,
     non per distanza: una farmacia a ottanta metri vale più di un
     concessionario a dieci. Le cose da macchina non entrano. */
  function conCosaE(p) {
    var n = String(p.nome || '').trim();
    var c = String(p.cosa || '').trim();
    if (!n) return c;
    if (!c) return n;
    return n.toLowerCase().indexOf(c.toLowerCase()) >= 0 ? n : (n + ', ' + c);
  }

  function cosaHoIntorno(quanti) {
    var s = posizione.leggi();
    if (!s.pronto) return [];
    var qui = { lat: s.lat, lon: s.lon };
    var roba = [];
    vicini().forEach(function (o) {
      if (!o.p || !o.p.n) return;
      if (aChiServe.daMacchina(o.p.t)) return;
      roba.push({ nome: o.p.n, m: o.m, rel: o.rel,
                  peso: Math.max(2, aChiServe.utileAPiedi(o.p.t)) });
    });
    (SERVIZI.punti || []).forEach(function (p) {
      if (!p.servizio || p.cosa === 'attraversamento') return;
      var peso = aChiServe.utileAPiedi(p.cosa);
      if (!peso || aChiServe.daMacchina(p.cosa)) return;
      var m = posizione.dist(qui.lat, qui.lon, p.lat, p.lon);
      if (m > 220) return;
      /* IL NOME NON BASTA, SERVE COSA È. A Fontana di Trevi la prova ha
         detto «Ruggeri Massimo sulla destra, a 130 metri»: a un operatore
         del 112 quel nome non dice niente, e a chi non vede nemmeno. Si
         dice tutt'e due — «Ruggeri Massimo, tabaccheria» — tranne quando
         il nome già lo contiene («Farmacia Pesci»). */
      roba.push({ nome: conCosaE(p), m: m, peso: peso, cosa: String(p.cosa || '').toLowerCase(),
                  rel: ((posizione.verso(qui.lat, qui.lon, p.lat, p.lon) - s.direzione + 540) % 360) - 180 });
    });
    /* QUANTO SERVE, MENO QUANTO E' LONTANO. Solo per peso, alla prova a
       Fontana di Trevi, usciva l'alimentari a 130 metri prima del bar a
       20: per descrivere un posto conta anche averci davanti la cosa.
       Cento metri valgono un gradino di utilità. */
    roba.forEach(function (x) { x.punti = x.peso - x.m / 100; });
    roba.sort(function (a, b) { return b.punti - a.punti; });
    /* UNO PER TIPO. Alla prova a Fontana di Trevi sono usciti due
       alimentari di fila: due negozi uguali dicono meno di un negozio e
       un bar, perché descrivere un posto vuol dire dire com'è fatto. */
    var visti = {}, tipi = {}, fuori = [];
    for (var i = 0; i < roba.length && fuori.length < (quanti || 3); i++) {
      var k = String(roba[i].nome).toLowerCase();
      if (visti[k]) continue;
      if (roba[i].cosa && tipi[roba[i].cosa]) continue;
      visti[k] = 1;
      if (roba[i].cosa) tipi[roba[i].cosa] = 1;
      /* «bar, sulla destra» comincia la frase in minuscolo: i punti senza
         nome proprio portano solo il tipo, ed è un nome comune. */
      fuori.push(roba[i].nome.charAt(0).toUpperCase() + roba[i].nome.slice(1) + ', ' +
                 (s.direzioneBuona ? versoParole(roba[i]) : ('a ' + Math.round(roba[i].m / 10) * 10 + ' metri')));
    }
    return fuori;
  }

  function vicini() {
    var s = posizione.leggi();
    if (!s.pronto) return [];
    var lista = [];
    /* QUANTO LONTANO SI GUARDA DIPENDE DA QUANTO VAI FORTE. Camminando,
       mezzo chilometro e' gia' dieci minuti. In macchina mezzo chilometro
       sono venti secondi: un luogo entra nell'elenco e ne sei gia' fuori
       prima che l'app apra bocca — ed era questo, insieme alla regola del
       cenno, a far tacere il Turismo da Termini a casa. In movimento si
       guarda un chilometro e mezzo, che e' il raggio per sei di
       parti/racconto (la regola di Soundscape): se qui si tagliasse a
       cinquecento metri, quel raggio non servirebbe a niente. */
    /* fin dove lo decide parti/racconto: e' la stessa regola del raggio,
       e deve restare una copia sola. La scatola e' solo un prefiltro
       veloce: larga abbastanza da non tagliare niente nemmeno in cima
       all'Italia, dove un grado di longitudine e' piu' corto. */
    var FIN_DOVE = racconto.finDove(s.aPiedi);
    var SCATOLA = FIN_DOVE / 70000;
    LUOGHI.forEach(function (p) {
      if (Math.abs(p.lat - s.lat) > SCATOLA || Math.abs(p.lon - s.lon) > SCATOLA) return;
      var m = posizione.dist(s.lat, s.lon, p.lat, p.lon);
      if (m > FIN_DOVE) return;
      var rel = ((posizione.verso(s.lat, s.lon, p.lat, p.lon) - s.direzione + 540) % 360) - 180;
      lista.push({ p: p, m: m, rel: rel });
    });
    lista.sort(function (a, b) { return a.m - b.m; });
    return lista;
  }

  /* ---------- la mappa ----------
     Serve a chi sta ACCANTO a chi non vede: guarda lo schermo e capisce in
     un secondo quello che l'app sta dicendo. Per questo il riquadro è fuori
     dal giro del lettore di schermo (aria-hidden nella pagina): quello che
     conta lo dice la voce, e due racconti insieme non si seguono.
     Le regole di cosa disegnare stanno in parti/mappa.js e si provano senza
     schermo; qui c'è solo Leaflet. */
  var mappa = Mappa({ dist: posizione.dist });
  var PERCORSO = null;
  var LE = null, alone = null, ioSono = null, laMeta = null, laLinea = null;
  var segni = [], segniDi = '', ultimoDisegno = 0;

  var aspettoIlRiquadro = false;
  function apriMappa(s) {
    if (LE || typeof L === 'undefined') return;
    /* il riquadro si scopre PRIMA di fare la mappa: Leaflet misura il
       contenitore quando nasce, e dentro un display:none misura zero —
       veniva fuori una sola tessera in alto a sinistra. */
    el('mappa').classList.remove('vuota');
    /* ---------- E SE E' ANCORA ALTA ZERO, NON SI FA ---------- 01/11/2026
       Togliere la classe non basta: in Utilita' il riquadro resta
       display:none per il CSS (`body[data-modo="utilita"] #mappa`), e una
       mappa nata li' dentro resta rotta per sempre — provato: dopo il
       passaggio in Turismo il riquadro era alto 353 pixel, quattro
       `invalidateSize()` erano partiti, e la tessera era ancora UNA.
       Leaflet si rimette a posto solo se nasce gia' misurabile. Quindi:
       se adesso misura zero, non si fa niente e si aspetta il momento in
       cui il riquadro c'e' davvero. */
    var riquadro = el('mappa');
    if (!riquadro || riquadro.offsetHeight === 0 || riquadro.offsetWidth === 0) {
      if (!aspettoIlRiquadro) {
        aspettoIlRiquadro = true;
        diario('MAPPA: il riquadro e\' ancora alto zero, aspetto che si veda');
        var guarda = function () {
          if (LE) return;
          var r = el('mappa');
          if (r && r.offsetHeight > 0 && r.offsetWidth > 0) {
            aspettoIlRiquadro = false;
            var p = posizione.leggi();
            if (p && p.pronto) apriMappa(p);
            return;
          }
          setTimeout(guarda, 500);
        };
        setTimeout(guarda, 500);
      }
      return;
    }
    LE = L.map('mappa', { zoomControl: true, attributionControl: true, tap: true });
    LE.setView([s.lat, s.lon], 17);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',
                { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(LE);
    alone = L.circleMarker([s.lat, s.lon], { radius: 16, color: '#5BE3FF', weight: 1, opacity: .45,
      fillColor: '#5BE3FF', fillOpacity: .12, interactive: false }).addTo(LE);
    ioSono = L.circleMarker([s.lat, s.lon], { radius: 7, color: '#fff', weight: 2,
      fillColor: '#5BE3FF', fillOpacity: 1, interactive: false }).addTo(LE);
    /* chi trascina o allarga se la tiene: niente ricentrate in faccia */
    LE.on('dragstart zoomstart', function () { mappa.laTocca(); });
    /* ---------- LA MAPPA NERA ---------- 01/11/2026
       «La mappa sul telefono non si apriva del tutto, solo angolo
       sinistro sopra, il resto era nero» (Vince). E' il difetto classico
       di Leaflet — nasce dentro un contenitore di altezza zero e disegna
       una tessera sola — ma qui la causa non era l'attesa di 300
       millisecondi: e' il CSS. `body[data-modo="utilita"] #mappa` la
       tiene a display:none, quindi in Utilita' la mappa esiste e misura
       ZERO. Stamattina alle 08:47 Vince e' passato in Turismo: il
       display:none e' caduto, il riquadro ha preso la sua altezza vera,
       e nessuno l'ha piu' rimisurata — i trecento millisecondi erano
       passati da un pezzo.
       Adesso si rimisura ogni volta che il riquadro CAMBIA MISURA, che e'
       il momento giusto e non una scommessa sul tempo. Piu' due reti: al
       ritorno in primo piano (iOS sospende e riprende) e qualche
       rimisura nei primi secondi, per i telefoni senza ResizeObserver. */
    function rimisura(perche) {
      if (!LE) return;
      try {
        LE.invalidateSize();
        diario('MAPPA rimisurata (' + perche + ')');
      } catch (e) {}
    }
    [120, 400, 1200, 3000].forEach(function (ms) {
      setTimeout(function () { rimisura(ms + ' ms'); }, ms);
    });
    try {
      if (typeof ResizeObserver === 'function') {
        new ResizeObserver(function (voci) {
          for (var i = 0; i < voci.length; i++) {
            var r = voci[i].contentRect;
            if (r && r.width > 0 && r.height > 0) { rimisura('il riquadro e\' cambiato'); return; }
          }
        }).observe(el('mappa'));
      }
    } catch (e) {}
    try {
      document.addEventListener('visibilitychange', function () {
        if (!document.hidden) setTimeout(function () { rimisura('torno in primo piano'); }, 250);
      });
    } catch (e) {}
    diario('MAPPA aperta');
  }

  var COLORI = { oro: '#E7C65A', neon: '#5BE3FF', spento: '#8F98A3' };
  /* il verde e' dei tester: quello che ha segnato una persona, non una
     mappa. «Anche qui la mappa puo' prendere riferimento dal server»
     (Vince, 01/11). */
  var VERDE_TESTER = '#7CE3A5';
  var segniTester = [], segniTesterDi = '';

  /* i punti delle persone, sopra la mappa: si rifanno solo se cambiano. */
  function disegnaITester(s) {
    if (!LE || typeof dagliAltri === 'undefined') return;
    var loro = dagliAltri.qui(s.lat, s.lon, 800);
    var firma = loro.map(function (p) { return p.nome + p.lat; }).join('|');
    if (firma === segniTesterDi) return;
    segniTesterDi = firma;
    segniTester.forEach(function (m) { try { LE.removeLayer(m); } catch (e) {} });
    segniTester = loro.map(function (p) {
      var m = L.circleMarker([p.lat, p.lon], {
        radius: 6, color: '#fff', weight: 1.5,
        fillColor: VERDE_TESTER, fillOpacity: .9
      }).addTo(LE);
      var come = p.nome || p.cosa || 'segnalato';
      m.bindPopup('<b>' + come + '</b><br><small>segnalato da un tester</small>');
      return m;
    });
    if (loro.length) diario('MAPPA: ' + loro.length + ' punti dei tester disegnati');
  }

  function disegnaMappa(s, lista) {
    if (!s || !s.pronto) return;
    apriMappa(s);
    if (!LE) return;
    ioSono.setLatLng([s.lat, s.lon]); alone.setLatLng([s.lat, s.lon]);
    /* il disegno dei puntini è la cosa più cara che facciamo: si rifà al
       massimo ogni tre secondi, e intanto il puntino blu si muove lo
       stesso — quello costa niente. */
    if (Date.now() - ultimoDisegno < 3000 && segniDi) return;
    if (mappa.vaCentrata(s)) { LE.panTo([s.lat, s.lon]); mappa.centrata(s); }

    /* i puntini si rifanno solo se sono cambiati: ridisegnarli a ogni passo
       farebbe lampeggiare la mappa sotto gli occhi di chi la guarda. */
    var inCorso = passeggiata.tappa() || racconto.inCorso();
    var punti = mappa.puntini(lista, modo, inCorso ? inCorso.n : null);
    var firma = punti.map(function (x) { return x.n + x.raggio; }).join('|');
    if (firma !== segniDi || Date.now() - ultimoDisegno > 30000) {
      segniDi = firma; ultimoDisegno = Date.now();
      segni.forEach(function (m) { LE.removeLayer(m); });
      segni = punti.map(function (x) {
        var m = L.circleMarker([x.lat, x.lon], {
          radius: x.raggio, color: x.parla ? '#fff' : COLORI[x.colore], weight: x.parla ? 2 : 1,
          fillColor: COLORI[x.colore], fillOpacity: x.parla ? .95 : .55
        }).addTo(LE);
        /* toccare un puntino lo fa raccontare: è per il turista che vede, e
           per chi accompagna e vuole sapere cos'è quella cosa lì. */
        m.on('click', function () {
          dillo({ tipo: 'scheda', luogo: x.p, testo: x.p.d || x.p.n, livello: 'guida' });
        });
        return m;
      });
    }

    disegnaITester(s);

    if (laLinea) { LE.removeLayer(laLinea); laLinea = null; }
    if (laMeta) { LE.removeLayer(laMeta); laMeta = null; }
    var m = guida.meta();
    if (m) {
      laMeta = L.circleMarker([m.lat, m.lon], { radius: 9, color: '#4FD38A', weight: 2,
        fillColor: '#4FD38A', fillOpacity: .8 }).addTo(LE);
      var linea = mappa.tracciato(PERCORSO);
      if (linea) laLinea = L.polyline(linea, { color: '#4FD38A', weight: 4, opacity: .6 }).addTo(LE);
    }
    /* la passeggiata: il giro in oro, e la tappa di adesso segnata. È per
       chi accompagna — guarda lo schermo e sa dove si sta andando. */
    if (!m && passeggiata.inCorso()) {
      var giro = passeggiata.linea();
      if (giro && giro.length > 1) laLinea = L.polyline(giro, { color: COLORI.oro, weight: 4, opacity: .5 }).addTo(LE);
      var t = passeggiata.tappa();
      if (t) laMeta = L.circleMarker([t.lat, t.lon], { radius: 10, color: '#fff', weight: 2,
        fillColor: COLORI.oro, fillOpacity: .9 }).addTo(LE);
    }
  }

  /* la scena intorno: la mappa la scaricavamo e non la diceva nessuno */
  /* ---------- L'AVVERTENZA DELL'ATTRAVERSAMENTO, UNA SOLA ---------- 26/11/2026
     La stessa frase stava scritta a mano in TRE file — passaggi.js,
     scena.js, guida.js. Il 19/11 l'ho stretta da «20 o 30 metri» a «10
     o 20» in uno solo, e il 26 Vince si e' sentito dire ancora «nell'arco
     di 20 o 30 metri»: le altre due copie erano rimaste indietro. E' la
     terza volta che una copia a mano invecchia in silenzio (i nomi nel
     turno, i nomi nel banco, e adesso questa). Si scrive QUI, una
     volta, e si passa a tutti e tre. */
  var ARCO = ', nell\'arco di 10 o 20 metri: presta attenzione, o chiedi a qualcuno dov\u2019\u00e8';
  var scena = Scena({ distanza: laDistanza,  dist: posizione.dist, verso: posizione.verso,
                      nonPreciso: ARCO });
  /* gli incroci: «superavo gli incroci e non mi dicevi quali strade
     superavo». È roba di Utilità: in Turismo si parla d'arte. */
  var incroci = Incroci({ dist: posizione.dist, verso: posizione.verso });
  /* quello che passi, mentre lo passi — e in TUTTE E DUE le modalità:
     «lo stesso sia per utilità che per turismo» (Vince, 16/10). Una
     fermata o uno scalino servono anche a chi sta guardando una chiesa. */
  var passaggi = Passaggi({ dist: posizione.dist, verso: posizione.verso, diario: diario,
                            nonPreciso: ARCO });

  /* ---------- i negozi della nostra mappa ----------
     Scaricati una volta da Overture, filtrati a quello che si incontra
     camminando, tradotti e tagliati a quadretti da un chilometro. Qui si
     prendono solo i quadretti dove sei, e si uniscono a quello che la
     mappa viva dice adesso — senza ripetere le stesse cose. */
  var negozi = Negozi({ dist: posizione.dist });
  var QUADRETTI = {};            // quelli già scaricati, o che non esistono
  var NOSTRI = [];               // i luoghi dei quadretti intorno
  var CONTRIBUTI = {};           // e i punti messi dai tester, per quadretto

  var CULTURA = {};              // i monumenti, quadretto per quadretto

  function prendiPerIlGiro(tappe) {
    var voluti = {};
    (tappe || []).forEach(function (t) {
      if (t && t.lat) negozi.quadretti(t.lat, t.lon).forEach(function (q) { voluti[q] = true; });
    });
    var elenco = Object.keys(voluti);
    if (!elenco.length) return;
    diario('GIRO: mi porto avanti con ' + elenco.length + ' quadretti');
    elenco.forEach(function (q) {
      ['negozi', 'cultura', 'pedoni'].forEach(function (dove) {
        fetch('dati/' + dove + '/' + q + '.json' + VER).catch(function () {});
      });
    });
  }
  function prendiQuadretti(s) {
    var voluti = negozi.quadretti(s.lat, s.lon);
    var mancano = voluti.filter(function (q) { return QUADRETTI[q] === undefined; });
    mancano.forEach(function (q) {
      QUADRETTI[q] = null;                            // segnato: non si richiede
      fetch('dati/negozi/' + q + '.json' + VER).then(function (r) {
        return r.ok ? r.json() : [];
      }).then(function (roba) {
        QUADRETTI[q] = roba || [];
        if (roba && roba.length) diario('NOSTRI: ' + roba.length + ' luoghi nel quadretto ' + q);
        rifaiNostri(voluti);
      }).catch(function () { QUADRETTI[q] = []; });
    });
    rifaiNostri(voluti);

    /* ============================================================
       I CONTRIBUTI DEI TESTER: STESSI QUADRETTI, ALTRA CARTELLA
       «Nella notte il server aggiorna la mappa e il giorno dopo c'e'
       nelle mappe di tutti quelli che hanno Yourbea» (Vince, 25/10).
       Un semaforo acustico segnato ieri da chi ci cammina non sta in
       nessun'altra mappa del mondo: qui entra fra i punti della zona e
       da quel momento l'app lo dice come dice gli altri.
       ============================================================ */
    voluti.filter(function (q) { return PEDONI[q] === undefined; }).forEach(function (q) {
      PEDONI[q] = null;
      fetch('dati/pedoni/' + q + '.json' + VER).then(function (r) {
        return r.ok ? r.json() : [];
      }).then(function (roba) {
        PEDONI[q] = roba || [];
        if (roba && roba.length) diario('PEDONI: ' + roba.length + ' punti nel quadretto ' + q);
        rifaiNostri(voluti);
      }).catch(function () { PEDONI[q] = []; });
    });
    voluti.filter(function (q) { return CONTRIBUTI[q] === undefined; }).forEach(function (q) {
      CONTRIBUTI[q] = null;
      fetch('dati/contributi/' + q + '.json' + VER).then(function (r) {
        return r.ok ? r.json() : [];
      }).then(function (roba) {
        CONTRIBUTI[q] = roba || [];
        if (roba && roba.length) {
          diario('CONTRIBUTI: ' + roba.length + ' punti dei tester nel quadretto ' + q);
        }
        rifaiNostri(voluti);
      }).catch(function () { CONTRIBUTI[q] = []; });
    });

    /* i monumenti: stessi quadretti, altra cartella. Entrano fra i luoghi
       da raccontare, non fra i servizi. */
    voluti.filter(function (q) { return CULTURA[q] === undefined; }).forEach(function (q) {
      CULTURA[q] = null;
      Promise.all([
        fetch('dati/cultura/' + q + '.json' + VER).then(function (r) {
          return r.ok ? r.json() : [];
        }),
        leMisureDiOsm()
      ]).then(function (due) {
        var roba = due[0], misure = due[1];
        /* le misure stavano dentro le schede; adesso arrivano da un file
           loro e si rimettono qui. Se quel file non c'e' o non arriva,
           l'app racconta lo stesso: perde «larga venti metri», non la
           strada. */
        if (roba && roba.length && misure) {
          var rimesse = 0;
          for (var i = 0; i < roba.length; i++) {
            var m = misure[laChiaveDelleMisure(roba[i])];
            if (!m) continue;
            rimesse++;
            for (var k in m) if (roba[i][k] === undefined) roba[i][k] = m[k];
          }
          /* scritto nel quaderno: se un giorno la chiave cambia da una
             parte sola, qui si legge «0 edifici» e si capisce subito,
             invece di accorgersene dal fatto che l'app non dice piu'
             quanto e' grande una chiesa. */
          if (rimesse) diario('MISURE rimesse: ' + rimesse + ' edifici nel quadretto ' + q);
        }
        CULTURA[q] = roba || [];
        if (!roba || !roba.length) return;
        var nuovi = negozi.perIlRacconto(roba, LUOGHI);
        if (nuovi.length) {
          LUOGHI = LUOGHI.concat(nuovi);
          diario('MONUMENTI: ' + nuovi.length + ' nuovi dal quadretto ' + q + ' (totali ' + LUOGHI.length + ')');
          stato('pronta · <b>' + LUOGHI.length + '</b> luoghi');
        }
      }).catch(function () { CULTURA[q] = []; });
    });
  }
  /* ============================================================
     LE MISURE DI OPENSTREETMAP ARRIVANO A PARTE — 26/10/2026
     Quanto e' grande un edificio, di che materiale e', quanti piani ha,
     di che anno e': queste cinque cose vengono da OpenStreetMap, che le
     da' con la licenza ODbL — la quale chiede che un database derivato
     resti aperto. Finche' stavano dentro le nostre schede, tutto
     l'archivio era discutibile. Adesso stanno in un file loro, con la
     licenza scritta dentro, e l'app le rimette insieme al volo.
     E' un file solo per tutta l'Italia, 218 KB, chiesto una volta e
     poi tenuto: non aggiunge una richiesta per ogni quadretto.
     Lo scrive strumenti/separa-i-dati.py.
     ============================================================ */
  var MISURE = null;
  function leMisureDiOsm() {
    if (!MISURE) {
      MISURE = fetch('dati/osm/misure.json' + VER).then(function (r) {
        return r.ok ? r.json() : null;
      }).then(function (roba) {
        var quante = roba && roba.misure ? Object.keys(roba.misure).length : 0;
        diario('MISURE da OpenStreetMap: ' + quante + ' edifici');
        return roba ? roba.misure : null;
      }).catch(function () { return null; });
    }
    return MISURE;
  }
  /* la stessa chiave di separa-i-dati.py: il punto a cinque decimali
     (poco piu' di un metro) e il nome. */
  function laChiaveDelleMisure(p) {
    return (p.lat || 0).toFixed(5) + ',' + (p.lon || 0).toFixed(5) + '|' + (p.n || '');
  }

  /* ---------- GLI ATTRAVERSAMENTI SUL TELEFONO ---------- 20/11/2026
     Fino a oggi attraversamenti, scivoli e percorso tattile si
     chiedevano a OpenStreetMap in diretta, un quadretto alla volta:
     senza rete non esistevano, e sono la cosa che serve di piu' a chi
     non vede. Scaricata l'Italia intera (2,1 GB) e tenuto solo quello
     che serve: 841.442 punti in 41.388 quadretti, 34,8 MB — meno dei
     negozi, che ne pesano 44.
       attraversamenti 711.821   scivoli 72.658   semafori 32.887
       dossi 16.199              percorso tattile 7.877
     Le chiavi sono corte perche' vanno moltiplicate per 841 mila:
       t 1 attraversamento, 2 scivolo, 3 tattile, 4 semaforo, 5 dosso
       s col semaforo   u che suona   z con le strisce
       p col percorso tattile         b lo scivolo si passa
     Quello che arriva dalla rete NON si butta: si tiene pure, perche'
     la mappa viva e' piu' fresca di questa. Due volte lo stesso
     attraversamento non si dicono: ci pensa gia' chi li racconta, che
     tiene il piu' vicino. */
  var PEDONI = {};
  function pedoneInPunto(x) {
    var p = { lat: x.lat, lon: x.lon, dalTelefono: true };
    if (x.t === 1) {
      p.cosa = 'attraversamento';
      if (x.s) p.semaforo = true;
      if (x.u) { p.semaforo = true; p.suona = true; }
      if (x.z) p.strisce = true;
      if (x.p) p.tattile = true;
    } else if (x.t === 2) {
      p.cosa = 'scivolo del marciapiede';
      if (x.p) p.tattile = true;
      p.servizio = p.cosa;
    } else if (x.t === 3) {
      p.cosa = 'percorso tattile'; p.servizio = p.cosa;
    } else if (x.t === 4) {
      /* un semaforo da solo non e' un attraversamento: si dice solo se
         suona, che a chi non vede e' l'unica cosa che cambia qualcosa */
      if (!x.u) return null;
      p.cosa = 'attraversamento'; p.semaforo = true; p.suona = true;
    } else {
      return null;                       // i dossi non servono a chi cammina
    }
    return p;
  }

  function rifaiNostri(voluti) {
    var tutti = [];
    voluti.forEach(function (q) {
      if (QUADRETTI[q] && QUADRETTI[q].length) tutti = tutti.concat(QUADRETTI[q]);
      /* e i contributi dei tester, messi in forma di punto come gli altri:
         `t` e' il tipo, e per gli attraversamenti il semaforo e il tattile
         sono quelli che contano. */
      if (PEDONI[q] && PEDONI[q].length) {
        PEDONI[q].forEach(function (x) {
          var p = pedoneInPunto(x);
          if (p) tutti.push(p);
        });
      }
      if (CONTRIBUTI[q] && CONTRIBUTI[q].length) {
        CONTRIBUTI[q].forEach(function (c) {
          var p = { lat: c.lat, lon: c.lon, cosa: COME_SI_CHIAMA[c.t] || c.t,
                    nome: c.n || '', daUnTester: c.da || '', quanti: c.quanti || 1 };
          if (c.t === 'attraversamento' || c.t === 'semaforo') {
            p.cosa = 'attraversamento';
            if (c.sem) p.semaforo = true;
            if (c.ac) { p.semaforo = true; p.suona = true; }
            if (c.tat) p.tattile = true;
          } else if (c.t === 'tattile') {
            p.cosa = 'percorso tattile';
          } else if (c.t === 'fermata') {
            p.cosa = 'fermata dell\u2019autobus';
            p.servizio = p.cosa;
            if (c.lin && c.lin.length) p.linee = c.lin.join(', ');
          } else if (c.t === 'posto') {
            /* un posto col nome e' un servizio come gli altri: lo si dice
               passandoci davanti. */
            p.servizio = c.n || 'posto';
          } else {
            p.servizio = p.cosa;
          }
          tutti.push(p);
        });
      }
    });
    NOSTRI = tutti;
  }
  /* come si chiama a voce quello che segnano i tester */
  var COME_SI_CHIAMA = {
    attraversamento: 'attraversamento', scalini: 'scalini',
    scivolo: 'scivolo del marciapiede', fermata: 'fermata dell\u2019autobus',
    metro: 'ingresso della metropolitana', ostacolo: 'ostacolo',
    semaforo: 'attraversamento', tattile: 'percorso tattile',
    albero: 'albero', panchina: 'panchina', fontanella: 'fontanella',
    bagno: 'bagno pubblico'
  };
  function raccontaScena() {
    var s = posizione.leggi();
    if (!s.pronto || !acceso) return;
    /* LA SCENA E' DI UTILITA'. Piazze, alberi, attraversamenti e negozi
       servono a orientarsi e a sbrigare le cose. In Turismo no: li si parla
       di arte, architettura e storia, e basta. Parole di Vince, il 15/10:
       «aspetta, questa e' utilita'; turismo informazioni artistiche,
       architettoniche e storiche». */
    if (modo !== 'servizi') return;
    if (s.aPiedi === false) return;      // la scena si misura in passi: vale se cammini
    if (s.prec > 50) return;             // e vale solo se sappiamo dove siamo
    /* I NUMERI CIVICI MAI. «Poi mi diceva i numeri civici» (Vince, 16/10)
       e di nuovo il 18/10, piu' secco: «numeri civici mai». Qui passavo
       `ultimaStrada`, che e' via PIU' numero — e la scena apriva con «Sei
       in Via Osvaldo Costabile 18», poi 6, poi 22, poi 57: quattro volte
       la stessa via in cento secondi, che e' poi il «dice sempre le stesse
       cose». Il numero resta in `ultimaStrada` per chi lo CHIEDE («che
       numero siamo»), e non esce mai da solo. */
    var d = scena.descrivi({ qui: { lat: s.lat, lon: s.lon }, direzione: s.direzione,
                             direzioneBuona: s.direzioneBuona, strada: ultimaVia, mappa: SERVIZI,
                             modo: modo });
    if (d) { dillo(d); return; }
    /* se non dice niente deve restare scritto PERCHÉ: «all'andata non c'era
       una descrizione della realtà» (Vince, 16/10) e dal di fuori una
       scena muta e una scena che non ha niente da dire sono identiche. */
    diario('SCENA: niente da dire — ' + (SERVIZI.punti || []).length + ' punti, ' +
           (SERVIZI.aree || []).length + ' aree, ' + (SERVIZI.alberi || []).length + ' alberi, strada «' +
           (ultimaStrada || '?') + '»');
  }

  /* LA SCENA SI PROVA A DIRE OGNI VENTI SECONDI, non una volta al minuto.
     Prima poteva parlare solo nell'istante in cui arrivava la risposta
     della mappa — cioè al massimo una volta al minuto, e solo se quella
     richiesta partiva: camminando, in mezzo, c'era il silenzio. Qui si
     prova spesso; a non ripetersi ci pensa parti/scena.js, che la stessa
     scena non la dice due volte. */
  setInterval(function () { if (acceso && modo === 'servizi' && !guida.meta()) raccontaScena(); }, 20000);

  var clip = Clip();

  /* ---------- l'emergenza e la guida ---------- */
  var contatto = null;
  try { contatto = JSON.parse(localStorage.getItem('yourbea2-contatto') || 'null'); } catch (e) {}
  var casa = '';
  try { casa = localStorage.getItem('yourbea2-casa') || ''; } catch (e) {}
  var ioSonoIo = '';
  try { ioSonoIo = localStorage.getItem('yourbea2-io') || ''; } catch (e) {}
  /* e chi ce l'ha già sbagliato in memoria non deve risentirselo per
     sempre: «Sono Vincenzo» salvato ieri si ripulisce qui, una volta. */
  if (ioSonoIo && /^(?:sono|io sono|mi chiamo|piacere|eccomi)\b/i.test(ioSonoIo)) {
    var rifatto = nomeDallaFrase(ioSonoIo);
    diario('NOME: in memoria c\'era «' + ioSonoIo + '» — adesso «' + (rifatto || 'nessuno') + '»');
    ioSonoIo = rifatto || '';
    try {
      if (ioSonoIo) localStorage.setItem('yourbea2-io', ioSonoIo);
      else localStorage.removeItem('yourbea2-io');
    } catch (e) {}
  }
  /* chi ha detto «lascia perdere» non se lo sente richiedere mai più:
     sta in una chiave sua, perché nel posto del nome diventerebbe la voce
     che dice «Ciao meno». */
  var nienteNome = false;
  try { nienteNome = localStorage.getItem('yourbea2-niente-nome') === 'si'; } catch (e) {}
  var dettatura = Dettatura();

  /* LEGGERE QUELLO CHE LA FOTOCAMERA HA DAVANTI. Lo scatto e il
     riconoscimento del testo li fa il guscio con Vision, dentro iOS: gratis,
     senza rete e senza chiavi di nessuno. Cosa dire di quelle righe — quale
     viene prima, quali sono rumore, quante per volta — sta in
     parti/lettura.js, con le sue prove. */
  var lettura = Lettura({});

  /* ---------- UNA SOLA APP CHE PARLA ----------
     La sorella di Vince, provandola in centro: «sentivo tre voci», «e si
     bloccava». Non erano tre voci: era Yourbea aperta in tre posti —
     l'icona sulla schermata Home, una scheda del browser, magari la
     vecchia. Ognuna col suo GPS, la sua voce e i suoi scaricamenti, tutte
     e tre sullo stesso telefono: ecco anche il blocco.
     Adesso si parlano fra loro: chi apre per ultimo prende la parola, gli
     altri si zittiscono e lo dicono invece di sovrapporsi. */
  var SONO_IO = String(Date.now()) + '-' + Math.random().toString(36).slice(2, 7);
  var hoLaParola = true;
  function zittisciti(chi) {
    if (!hoLaParola) return;
    hoLaParola = false;
    try { voce.ferma(); } catch (e) {}
    diario('ZITTA: Yourbea è aperta anche altrove (' + chi + ')');
    mostra({ titolo: 'Aperta un\'altra volta', dove: '', gradino: '', attesa: true,
             testo: 'Yourbea è aperta in un\'altra finestra, e parla quella. Chiudi questa, oppure ricaricala per riprendere la parola.' });
  }
  var canale = null;
  try { canale = new BroadcastChannel('yourbea'); } catch (e) {}
  if (canale) {
    canale.onmessage = function (e) {
      if (!e.data || e.data.chi === SONO_IO) return;
      if (e.data.cosa === 'sono-qui') zittisciti('altra finestra');
    };
    try { canale.postMessage({ cosa: 'sono-qui', chi: SONO_IO }); } catch (e) {}
  }
  /* la memoria condivisa arriva anche dove il canale non c'è */
  try {
    localStorage.setItem('yourbea2-chi-parla', SONO_IO);
    window.addEventListener('storage', function (e) {
      if (e.key === 'yourbea2-chi-parla' && e.newValue && e.newValue !== SONO_IO) zittisciti('altra scheda');
    });
  } catch (e) {}

  /* ---------- la vecchia Yourbea si butta da sé ----------
     «Fai in modo che chi scarica la nuova butti in automatico la vecchia».
     Chi aveva la vecchia si porta dietro il suo service worker — che se
     resta vivo continua a servire i file di prima — decine di megabyte di
     casseforti, e le sue chiavi. Prima però si travasa quello che dentro
     c'è di suo: casa e il numero di chi avvisare. Farli riscrivere a un non
     vedente perché abbiamo cambiato programma sarebbe una mancanza di
     rispetto. Le regole stanno in parti/pulizia.js e si provano. */
  var casaPunto = null;
  try { casaPunto = JSON.parse(localStorage.getItem('yourbea2-casa-punto') || 'null'); } catch (e) {}
  (function buttaLaVecchia() {
    var pul = Pulizia();
    var vecchie = {};
    try {
      vecchie.casa = JSON.parse(localStorage.getItem('urbea-casa') || 'null');
      vecchie.soccorso = JSON.parse(localStorage.getItem('urbea-soccorso') || 'null');
      vecchie.testo = localStorage.getItem('urbea-testo') || '';
    } catch (e) {}
    var nuove = {};
    try {
      nuove.contatto = JSON.parse(localStorage.getItem('yourbea2-contatto') || 'null');
      nuove.casa = localStorage.getItem('yourbea2-casa') || '';
      nuove.casaPunto = casaPunto;
      nuove.testo = localStorage.getItem('yourbea2-testo') || '';
    } catch (e) {}

    var salvo = pul.travaso(vecchie, nuove);
    try {
      if (salvo.contatto) localStorage.setItem('yourbea2-contatto', JSON.stringify(salvo.contatto));
      if (salvo.casaPunto) { localStorage.setItem('yourbea2-casa-punto', JSON.stringify(salvo.casaPunto)); casaPunto = salvo.casaPunto; }
      if (salvo.testo) localStorage.setItem('yourbea2-testo', salvo.testo);
    } catch (e) {}
    if (salvo.contatto || salvo.casaPunto || salvo.testo) diario('DALLA VECCHIA: travasato quello che c\'era');

    var chiavi = [];
    try { for (var i = 0; i < localStorage.length; i++) chiavi.push(localStorage.key(i)); } catch (e) {}
    var via = pul.chiaviDaButtare(chiavi);
    via.forEach(function (k) { try { localStorage.removeItem(k); } catch (e) {} });
    if (via.length) diario('DALLA VECCHIA: buttate ' + via.length + ' chiavi');

    if (window.caches && caches.keys) {
      caches.keys().then(function (nomi) {
        var fuori = pul.casseforti(nomi);
        if (fuori.length) diario('DALLA VECCHIA: butto ' + fuori.length + ' casseforti');
        return Promise.all(fuori.map(function (n2) { return caches.delete(n2); }));
      }).catch(function () {});
    }
    if (navigator.serviceWorker && navigator.serviceWorker.getRegistrations) {
      navigator.serviceWorker.getRegistrations().then(function (regs) {
        regs.forEach(function (r) {
          if (pul.spegnereIlWorker(r.scope)) { diario('DALLA VECCHIA: spengo il worker ' + r.scope); r.unregister(); }
        });
      }).catch(function () {});
    }
  })();
  var inAttesaDi = null;       // { cosa:'numero', nome } | { cosa:'conferma', nome, numero }
  var emergenza = Emergenza({ contatto: contatto, io: ioSonoIo });
  /* COME si dicono le cose: parti/modi.js (9 prove). Cambia la parolina
     davanti ai cenni, alle scene e ai passaggi — mai ai fatti, mai alle
     frasi che servono a girare. «Più parole, un linguaggio più articolato,
     potrebbe fare più compagnia» (Vince, 16/10). */
  var modi = Modi({ nome: ioSonoIo });
  /* IL MOTORE CHE USANO TUTTI I NAVIGATORI. «Devi riprendere il motore
     di qualsiasi navigatore open source» (Vince, 23/10): non e' il
     calcolo della strada — quello ce l'abbiamo da Valhalla — e' il
     conto di DOVE SEI SULLA STRADA. Si proietta la posizione sulla
     linea e si contano i metri fatti: da li' escono la prossima
     svolta, quanto manca e il fuori strada, senza casi particolari.
     parti/avanzamento.js, 7 prove. */
  var avanzamento = Avanzamento({ dist: function (a, b, c, d) { return posizione.dist(a, b, c, d); } });
  /* ============================================================
     L'ULTIMO TRATTO: I CIVICI COME CONTO ALLA ROVESCIA — 01/11/2026
     «Bisogna migliorare anche la capacita' di guidare il non vedente a
     casa... i numeri civici ecc...» (Vince). Stamattina i civici li ha
     detti ed erano precisi — «sui numeri civici e' precisa» — ma li
     diceva mentre camminava, uno ogni quaranta secondi, slegati dalla
     meta. Negli ultimi cento metri servono per un'altra cosa: sapere
     quanti portoni mancano. Chi vede guarda i numeri e rallenta; chi non
     vede ha bisogno che glieli dica qualcuno.
     Quindi: sotto i cento metri da casa, ogni quindici secondi, il
     civico che hai addosso e quanto manca, col lato. Fuori da questo
     tratto non cambia niente — la regola dei quaranta secondi resta. */
  var ultimoContoCivici = 0;
  var ultimoCivicoDetto = '';
  function ilContoDeiCivici(s) {
    if (!acceso || modo !== 'servizi') return;
    var m = guida.meta();
    if (!m) return;
    if (voce.staParlando() || voce.inCoda().length || staAspettando()) return;
    var quanto = posizione.dist(s.lat, s.lon, m.lat, m.lon);
    if (quanto > 100 || quanto < 12) return;      // sotto i 12 parla l'arrivo
    if (Date.now() - ultimoContoCivici < 15000) return;
    var vicino = null, dMin = 25;
    (SERVIZI.civici || []).forEach(function (c) {
      if (!c.n) return;
      var dd = posizione.dist(s.lat, s.lon, c.lat, c.lon);
      if (dd < dMin) { dMin = dd; vicino = c; }
    });
    if (!vicino) return;
    if (String(vicino.n) === ultimoCivicoDetto) return;   // non due volte lo stesso
    ultimoCivicoDetto = String(vicino.n);
    ultimoContoCivici = Date.now();
    var lato = '';
    try {
      var rel = ((posizione.verso(s.lat, s.lon, m.lat, m.lon) - s.direzione + 540) % 360) - 180;
      if (s.direzioneBuona !== false && typeof s.direzione === 'number') {
        lato = Math.abs(rel) < 35 ? 'davanti a te'
             : rel > 0 ? 'sulla destra' : 'sulla sinistra';
      }
    } catch (e) {}
    var frase = 'Sei al ' + vicino.n + (vicino.via ? ' di ' + vicino.via : '') +
                '. ' + m.n + ' fra ' + (Math.round(quanto / 10) * 10) + ' metri' +
                (lato ? ', ' + lato : '') + '.';
    diario('CONTO CIVICI: ' + Math.round(quanto) + ' m dalla meta, sono al ' + vicino.n);
    dillo({ tipo: 'manca', livello: 'guida', testo: frase });
  }

  /* ---------- IL RIFERIMENTO DELLA SVOLTA ---------- 01/11/2026
     «Non conosco il nome della strada» (Vince). A una svolta serve una
     cosa che si sente: il semaforo che suona, la fermata, il bar
     all'angolo. Qui si cerca nei dati, a venticinque metri dal punto
     esatto della svolta, e si prende la cosa piu' riconoscibile — in
     quest'ordine, perche' un semaforo acustico lo senti da solo e un
     negozio bisogna che qualcuno te lo dica. Niente civici: «numeri
     civici mai» (18/10), e comunque non ti dicono dove girare. */
  function riferimentoDiSvolta(lat, lon) {
    var punti = (SERVIZI && SERVIZI.punti) || [];
    var vicini = [];
    for (var i = 0; i < punti.length; i++) {
      var p = punti[i];
      if (!p || typeof p.lat !== 'number') continue;
      var d = posizione.dist(lat, lon, p.lat, p.lon);
      if (d <= 25) vicini.push({ p: p, d: d });
    }
    if (!vicini.length) return '';
    vicini.sort(function (a, b) { return a.d - b.d; });
    function primo(prova) {
      for (var k = 0; k < vicini.length; k++) if (prova(vicini[k].p)) return vicini[k].p;
      return null;
    }
    var q = primo(function (p) { return p.cosa === 'attraversamento' && p.suona; });
    if (q) return 'al semaforo che suona';
    q = primo(function (p) { return p.cosa === 'attraversamento' && p.semaforo; });
    if (q) return 'al semaforo';
    q = primo(function (p) { return /fermata/.test(p.cosa || ''); });
    if (q) return q.nome ? ('alla fermata ' + q.nome) : 'alla fermata dell\'autobus';
    q = primo(function (p) { return p.cosa === 'attraversamento'; });
    if (q) return 'all\'attraversamento';
    q = primo(function (p) { return p.cosa === 'scalini'; });
    if (q) return 'agli scalini';
    q = primo(function (p) { return p.nome && p.servizio && p.cosa !== 'lampione'; });
    if (q) return 'all\'altezza di ' + q.nome;
    return '';
  }

  var guida = Guida({ distanza: laDistanza,  nonPreciso: ARCO,
                      dist: function (a, b, c, d) { return posizione.dist(a, b, c, d); },
                      verso: function (a, b, c, d) { return posizione.verso(a, b, c, d); },
                      avanzamento: avanzamento,
                      riferimento: riferimentoDiSvolta,
                      diario: diario });

  /* la musica sotto il racconto: solo in Turismo e piano, con le regole in
     parti/musica.js (8 prove). Qui c'è solo l'elemento audio. */
  var musica = Musica({});
  /* ============================================================
     LA MUSICA E' TOLTA — Vince, 16/11/2026: «togli la musica allora».
     Era gia' scritto nella regola 7 di parti/musica.js, col numero: a
     Latina il 5/11, in ventisette minuti col tappeto acceso l'orecchio
     ha consegnato 49 frasi e la pagina ne ha capite ZERO, contro 12 su
     12 nei due minuti prima. Stanotte a Vienna e' andata peggio: dal
     quaderno del suo telefono, la musica parte alle 23:51:45 e da li'
     in poi l'orecchio non consegna piu' NIENTE — zero pezzi d'ascolto
     per quattro minuti e quarantotto secondi, mentre lui provava a
     chiuderla dicendo «yourbea fermati».
     La ragione sta sotto, nel telefono: la sessione audio e' una sola e
     la condividono chi suona e chi ascolta. Quando il nostro tappeto
     parte, iOS annuncia un'interruzione — nel quaderno e' la riga un
     secondo dopo — e il registratore muore. Il guscio a quella notifica
     non reagisce apposta (10/11: reagendo, l'app si spegneva da sola
     ogni dodici secondi), quindi non lo riaccende nessuno.
     Il tappeto restava un gusto; sentire quello che gli si dice no.
     COME SI TORNA INDIETRO: il tasto «Musica» c'e' ancora e funziona,
     e questa riga e' una sola. Chi la rivuole la accende a mano.
     E LA CHIAVE CAMBIA NOME («musica2»): sul telefono di Vince quella
     vecchia puo' valere «si» da prima, e la musica tornerebbe da sola
     senza che nessuno l'abbia riaccesa. */
  try { musica.accendi(localStorage.getItem('yourbea2-musica2') === 'si'); } catch (e) {}

  /* ============================================================
     IL SILENZIO CHE LA TIENE SVEGLIA — 5/11/2026
     Col telefono in tasca il sistema spegne una pagina che non fa
     rumore: il diario di MARIA-0002 segna cinquanta secondi di niente e
     poi un avvio da capo. Un'app che suona invece vive. Quindi, quando
     nessuno la guarda, si fa girare trenta secondi di silenzio in
     cerchio: nessuno lo sente, e al telefono basta.
     Le regole stanno in parti/sveglia.js (si provano senza altoparlanti);
     qui c'e' solo l'elemento audio, come per la musica. */
  var sveglia = Sveglia({});
  var silenzio = null, silenzioDetto = false;

  function suonaIlSilenzio(d) {
    if (!d.suona) {
      if (silenzio && !silenzio.paused) {
        try { silenzio.pause(); } catch (e) {}
        diario('SVEGLIA: spengo il silenzio (' + d.perche + ')');
      }
      return;
    }
    if (silenzio && !silenzio.paused) return;       /* gia' va */
    if (!silenzio) {
      try { silenzio = new Audio('musica/silenzio.m4a' + VER); } catch (e) {
        diario('SVEGLIA: non riesco a preparare il silenzio'); return;
      }
      silenzio.loop = true;
      silenzio.volume = 1;   /* e' silenzio inciso: il volume non si sente,
                                ma a zero il telefono non lo conta come
                                qualcosa che suona, ed e' tutto il punto */
      silenzio.onerror = function () { diario('SVEGLIA: il file del silenzio non si carica'); };
    }
    /* UNA PARTENZA ALLA VOLTA — 07/11/2026. In tasca iOS lascia la
       richiesta di play() in sospeso e l'elemento resta «paused»: ogni giro
       ne chiedeva un'altra, e al ritorno in mano partivano tutte insieme
       (55 «silenzio acceso» nello stesso secondo, diario delle 10:10). Se
       una partenza e' gia' in volo, si aspetta lei. */
    if (silenzioInVolo && Date.now() - silenzioInVolo < 15000) return;
    var p;
    try { p = silenzio.play(); } catch (e) { diario('SVEGLIA: non parte'); return; }
    silenzioInVolo = Date.now();
    /* il telefono mostra una notifica di «sta suonando»: che almeno dica
       Yourbea, e che i tasti del volume non comandino il vuoto */
    try {
      if (navigator.mediaSession) {
        if (!silenzioDetto && window.MediaMetadata) {
          navigator.mediaSession.metadata = new MediaMetadata({ title: 'Yourbea', artist: 'ti racconta quello che hai intorno' });
          silenzioDetto = true;
        }
        navigator.mediaSession.playbackState = 'playing';
      }
    } catch (e) {}
    if (p && p.then) {
      p.then(function () { silenzioInVolo = 0; diario('SVEGLIA: silenzio acceso, resto viva in tasca'); })
       .catch(function (e) { silenzioInVolo = 0; diario('SVEGLIA: il silenzio non parte — ' + ((e && e.name) || 'motivo ignoto')); });
    } else {
      silenzioInVolo = 0;
      diario('SVEGLIA: silenzio acceso');
    }
  }
  var tappeto = null, tappetoQuale = '';
  var ultimoAvvioMusica = 0, musicaInVolo = 0, silenzioInVolo = 0;
  /* ============================================================
     LA MUSICA NON PARTE MENTRE L'APP PARLA
     «All'inizio balbettava come ieri, poi è andata» (Vince, 22/10, in
     scooter). Il quaderno di quella corsa lo conta: 49 interruzioni
     dell'audio in una giornata, e **34 su 49 entro due secondi da un
     "MUSICA: suona". Non era una telefonata, non era un'altra app: era
     la nostra musica di sottofondo.
     Il meccanismo, riga per riga, alle 15:10:38 — l'app dice «Ciao
     Vincenzo, ti racconto quello che hai intorno», due secondi dopo
     parte il tappeto, e nello stesso secondo arriva «audio interrotto»:
     la frase muore a meta'. Poi il microfono si apre, l'elemento audio
     viene messo in pausa dal sistema, noi vediamo `paused` e chiamiamo
     `play()`, che riconfigura di nuovo la sessione e interrompe di
     nuovo. Un cerchio: interruzione → pausa → play → interruzione.
     DUE REGOLE, e sono le stesse che si userebbero con una persona:
     1. NON SI ATTACCA A PARLARE MENTRE PARLA UN ALTRO. Se la voce sta
        dicendo qualcosa, la musica aspetta: il volume lo si puo'
        cambiare (non tocca la sessione), ma `play()` no.
     2. E NON SI RIPROVA A RAFFICA. Dopo un avvio, tre secondi di
        respiro: se il sistema l'ha messa in pausa per una ragione sua,
        riprovarci dopo mezzo secondo riapre il cerchio.
     La musica e' un di piu'; la voce e' l'app. Nel dubbio, tace lei. */
  function suonaMusica(d) {
    if (!d.suona) {
      if (tappeto && !tappeto.paused) { try { tappeto.pause(); } catch (e) {} }
      return;
    }
    if (!tappeto || tappetoQuale !== d.brano) {
      if (tappeto) { try { tappeto.pause(); } catch (e) {} }
      try { tappeto = new Audio('musica/' + d.brano + '.m4a' + VER); } catch (e) { diario('MUSICA: non riesco a prepararla'); return; }
      tappeto.loop = true;              // sono cuciti per girare senza stacco
      /* SE NON SUONA, DEVE RESTARE SCRITTO. Prima l'errore veniva inghiottito
         in silenzio: dal di fuori la musica che non parte e la musica
         spenta erano identiche, e nel browser l'audio è negato, quindi la
         prova vera si può fare solo sul telefono. Adesso lo dice il
         quaderno della camminata. */
      tappeto.onerror = function () { diario('MUSICA: il file non si carica (' + tappetoQuale + ')'); };
      tappetoQuale = d.brano;
    }
    /* il volume si puo' cambiare sempre: non tocca la sessione audio */
    tappeto.volume = d.volume;
    if (tappeto.paused) {
      /* ma riattaccare no, non mentre l'app parla o sta per parlare */
      if (voce.staParlando()) { diario('MUSICA: aspetto, sta parlando'); return; }
      if (Date.now() - ultimoAvvioMusica < 3000) return;
      /* una partenza alla volta (vedi la sveglia qui sopra): 25 «suona» di
         fila alle 10:16:45 erano 25 play() rimasti in sospeso in tasca */
      if (musicaInVolo && Date.now() - musicaInVolo < 15000) return;
      ultimoAvvioMusica = Date.now();
      var p = tappeto.play();
      musicaInVolo = Date.now();
      if (p && p.then) {
        p.then(function () { musicaInVolo = 0; diario('MUSICA: suona ' + tappetoQuale + ', volume ' + d.volume); })
         .catch(function (e) { musicaInVolo = 0; diario('MUSICA: non parte — ' + ((e && e.name) || 'motivo ignoto')); });
      } else {
        musicaInVolo = 0;
        diario('MUSICA: avviata ' + tappetoQuale);
      }
    }
  }
  /* STAI PERCORRENDO VIA MARCONI. «Il prossimo incrocio, se continui
     dritto trovi…» (Vince, 16/10): su un viale lungo, ripetere «sei
     entrato in via Marconi» è inutile — ci sei già — ma il silenzio è
     peggio. Ogni minuto e mezzo, camminando sulla stessa strada, si dice
     dove sei, cosa incroci più avanti e cosa trovi continuando dritto.
     È la differenza fra essere avvisati ed essere guidati. */
  var ultimoRiepilogo = 0;
  var ultimoGiro = '';        // di che cosa ho parlato l'ultima volta
  var ultimoCivico = 0;       // «qualche numero civico», non a raffica
  function aPiediOra() { return posizione.leggi().aPiedi !== false; }

  /* ============================================================
     IL NUMERO CIVICO CHE HAI ADDOSSO
     Era scritto dentro il giro di parole; adesso sta qui perche' lo
     usano in due (il giro, e l'annuncio da solo qui sotto).
     Il numero puo' venire da due posti:
     - la scritta dell'indirizzo che arriva dalla rete, se finisce con un
       numero E se la via di quella scritta e' la via dove sei: la
       scritta resta in memoria finche' non ne arriva un'altra, e
       intanto l'aggancio locale puo' averti portato in una via nuova.
       Dire quel numero vorrebbe dire mandarti al civico di un'altra
       strada;
     - i civici della mappa, che sono i nostri: il piu' vicino entro
       venti metri e della via dove sei. Se il civico non porta scritta
       la via, si tiene solo se ce l'hai addosso (dodici metri).
     ============================================================ */
  var civiciDetti = {};       // ogni numero una volta sola
  var civiciQuanto = {};      // e quanto distava l'ultima volta che l'ho guardato
  /* ---------- UNA SOLA FRASE PER IL CIVICO ---------- 03/12/2026
     Il numero lo dicono in DUE posti (il giro di parole e l'annuncio da
     solo ogni cinque secondi) e la frase stava scritta a mano in tutti
     e due. Allargando la ricerca a sessanta metri, quello da solo ha
     continuato a dire «Siamo a Viale Virgilio 43» per un numero che
     stava a cinquantacinque metri: la cosa che volevo evitare. Adesso la
     frase la fa questa, e la distanza c'e' sempre dove serve. */
  function frasiDelCivico(civ) {
    if (!civ) return '';
    if (!civ.m || civ.m <= 15) {
      return civ.via ? ('Siamo a ' + civ.via + ' ' + civ.n + '.')
                     : ('Siamo al numero ' + civ.n + '.');
    }
    return civ.via ? ('Il ' + civ.n + ' di ' + civ.via + ', ' + scena.passi(civ.m) + '.')
                   : ('Il numero ' + civ.n + ', ' + scena.passi(civ.m) + '.');
  }
  function ilCivicoQui(qui) {
    if (!qui) return null;
    var daSegnare = '';
    var trovato = ultimaStrada ? /(?:^|[\s,])(\d{1,4}[a-zA-Z]?)\s*$/.exec(ultimaStrada.trim()) : null;
    var numero = trovato ? trovato[1] : '';
    var viaDellaScritta = ultimaStrada
      ? (ultimaStrada.replace(/(?:^|[\s,])\d{1,4}[a-zA-Z]?\s*$/, '')).trim() : '';
    if (numero && ultimaVia && viaDellaScritta && !uguali(ultimaVia, viaDellaScritta)) {
      numero = '';
    }
    /* ============================================================
       VENTI METRI A TARANTO ERANO QUATTRO VOLTE SU CENTO — 03/12/2026
       «Dice qualche numero civico» (Vince, prima di Bari). Contato sulla
       camminata di Taranto del 2/12: in tutto il rettangolo che ha
       percorso OpenStreetMap ha 73 numeri civici, e nei 77 momenti in cui
       poteva dirne uno ce n'era uno entro VENTI metri soltanto 3 volte —
       il 4%. Ne ha detto uno in sessantacinque minuti, ed era giusto
       cosi': il numero non c'era.
       A sessanta metri i momenti diventano 30 su 77, il 39%. Ma un
       numero a sessanta metri non e' il numero che hai addosso, e dirlo
       secco — «siamo a Viale Virgilio 406» — manderebbe fuori strada chi
       non vede. Quindi: fino a quindici metri si dice come prima, perche'
       ce l'hai davvero addosso; oltre, si dice QUANTO MANCA, come l'app
       fa per tutto il resto. La via resta obbligatoria: un numero senza
       la via non orienta nessuno (25/10).
       ============================================================ */
    /* ---------- E OGNI NUMERO UNA VOLTA SOLA ---------- 03/12/2026
       Allargando a sessanta metri, nella camminata di Taranto uscivano 24
       numeri, ma erano otto numeri ripetuti: «Il 43 di Viale Virgilio, a
       45 passi» quattro volte di fila mentre ci si avvicinava. E' la
       raffica del 18/10 («numeri civici mai») in un'altra forma, e suona
       rotta. Un numero detto non si ridice: restano gli otto, uno ogni
       otto minuti. */
    var quanto = 0;
    if (!numero) {
      var vicinoCiv = null, dCiv = 60;
      (SERVIZI.civici || []).forEach(function (c) {
        if (!c.n) return;
        var kc = String(c.n) + '@' + (c.via || '');
        if (civiciDetti[kc]) return;
        var dd = posizione.dist(qui.lat, qui.lon, c.lat, c.lon);
        if (dd >= 60) { delete civiciQuanto[kc]; return; }
        /* ---------- UN NUMERO CHE SI AVVICINA SI ASPETTA ---------- 03/12
           Il primo giro lo prendeva a cinquanta metri e poi era «detto»:
           nella camminata di Taranto uscivano tutti a 30-55 metri, e
           «Siamo a Viale Virgilio 43» — il numero che hai davvero addosso,
           quello che orienta — non usciva mai.
           Quindi: se ti sta venendo incontro, si aspetta. Si dice quando
           ce l'hai addosso (quindici metri), o quando ha smesso di
           avvicinarsi perche' l'hai passato o hai girato: allora e'
           l'ultima occasione, e si dice con quanto manca. */
        var prima = civiciQuanto[kc];
        civiciQuanto[kc] = dd;
        if (dd > 15 && (prima === undefined || dd < prima - 2)) return;
        if (dd >= dCiv) return;
        /* senza la via scritta accanto si tiene solo quello che hai
           addosso: a sessanta metri potrebbe essere di un'altra strada. */
        if (c.via) { if (!ultimaVia || !uguali(ultimaVia, c.via)) return; }
        else if (dd > 12) return;
        dCiv = dd; vicinoCiv = c;
      });
      if (vicinoCiv) {
        numero = vicinoCiv.n;
        viaDellaScritta = vicinoCiv.via || viaDellaScritta;
        quanto = Math.round(dCiv);
        daSegnare = String(vicinoCiv.n) + '@' + (vicinoCiv.via || '');
      }
    }
    if (!numero) return null;
    return { n: numero, via: ultimaVia || viaDellaScritta || '', m: quanto, segna: daSegnare };
  }
  /* ============================================================
     IL GIRO DI PAROLE — ogni minuto e mezzo, e mai la stessa cosa
     «Dice sempre le stesse cose: stai percorrendo questa strada, incrocio,
     numeri civici… non e' una compagnia per il non vedente» (Vince, 18/10,
     tornando da Vietri). E poi la frase che fa da modello: «di fronte,
     davanti a te hai il golfo, Raito».

     Prima qui usciva sempre la stessa formula — strada, prossimo incrocio,
     cosa trovi dritto — ogni novanta secondi, con dentro anche il numero
     civico. Tre famiglie di frasi che dicono tutte DOVE SEI, a uno che lo
     sa gia' perche' ci sta camminando.

     Adesso si gira: a ogni turno si dice UNA cosa, la prima della lista che
     ha qualcosa da dire e che non e' quella di prima. In ordine di quanto
     tiene compagnia:
       1. COSA HAI DAVANTI, per nome. E' la frase di Vince.
       2. L'INCROCIO che arriva, che serve a camminare.
       3. LA STRADA, e solo se non l'ho gia' detta da poco.
     I numeri civici non ci sono piu' in nessuna delle tre: si dicono solo
     a chi li chiede.                                                      */
  function stradaERiepilogo() {
    var s = posizione.leggi();
    if (!acceso || !s.pronto || s.fermo || guida.meta()) return;
    if (!ultimaVia || !s.direzioneBuona) return;
    if (Date.now() - ultimoRiepilogo < 90000) return;

    var qui = { lat: s.lat, lon: s.lon };
    var fatte = [];

    /* 0. IL PAESAGGIO, e viene prima di tutto. Il golfo, i paesi sulla
       costa, gli scogli davanti: è quello che chi vede ha alzando gli
       occhi, e chi non vede ha solo se glielo si racconta. Le sue regole
       stanno in parti/paesaggio.js: lontano, senza passi, due cose per
       volta, e lo stesso golfo non si ridice ogni minuto. */
    var pae = paesaggio.intorno({ qui: qui, direzione: s.direzione,
                                  direzioneBuona: s.direzioneBuona,
                                  aPiedi: s.aPiedi,
                                  luoghi: LUOGHI });
    if (pae) fatte.push({ che: 'paesaggio', testo: pae.testo });

    /* 1. QUELLO CHE HAI DAVANTI. Si guarda prima fra i luoghi che hanno una
       storia — e' quello che tiene compagnia — e solo se non ce n'e'
       nessuno si ripiega sui servizi. Il cono e' stretto, quaranta gradi:
       «davanti a te» dev'essere davvero davanti. */
    var avanti = null, da = 1e9;
    /* CHE COSA CONTA, E PER CHI. «La differenza la farà la qualità delle
       informazioni e la suddivisione di esse in funzione dell'utente»
       (Vince, 19/10). In UTILITA' vengono prima i punti che ORIENTANO — il
       municipio, lo stadio, l'ospedale, la stazione, il mercato: quelli che
       uno userebbe per dire «ci vediamo davanti a». E le fermate, che a chi
       deve muoversi servono piu' di tutto. In TURISMO vengono prima quelli
       che hanno una storia scritta. */
    var perUtilita = (modo === 'servizi');

    /* 0-bis. I NUMERI CIVICI, saliti di posto tre volte in tre giorni.
       18/10: «numeri civici mai», perche' li diceva a raffica — «sei in Via
       Osvaldo Costabile 18», poi 6, poi 22, poi 57 in cento secondi.
       19/10: «qualche numero civico». 20/10, dopo «portami a casa»:
       «aumenta la frequenza dei numeri civici».
       Non e' un cambio d'idea: camminando, i numeri sono il contachilometri
       di chi non vede — dicono a che punto della via sei, e nient'altro lo
       dice. Il guaio era la raffica, non il numero. Qui il civico sta nel
       giro, quindi non puo' uscire due volte di fila per costruzione; e
       adesso e' fra i primi, e aspetta un minuto invece di quattro. */
    /* ============================================================
       «SIAMO AL NUMERO ZATORI» — 25/10, dalla camminata vera di Vince
       Il civico si ricavava TAGLIANDO dalla scritta completa la
       lunghezza del nome della via: `ultimaStrada.slice(ultimaVia.length)`.
       Ma `ultimaVia` e' la via di PRIMA, e in via dei Sommozzatori,
       arrivando da via Laurentina (quattordici lettere), il taglio
       lasciava «zatori». Vince: «ha detto 13 e 14... ma non c'era una
       logica». Non c'era: erano pezzi di nomi di strada.
       Adesso il numero si CERCA, e deve essere un numero: se non c'e',
       non si dice niente. E si dice con la via, perche' «numero 13» da
       solo non orienta nessuno.
       ============================================================ */
    /* ============================================================
       E ANCHE IL CIVICO DELLA MAPPA, NON SOLO QUELLO DELLA SCRITTA
       «I numeri civici devi citarli piu' spesso» — «ne ha detto uno ed
       era preciso» (Vince, 30/10, tornato dalla camminata).
       Preciso lo era, ma in ventitre' minuti ne ha detti DUE. Il motivo
       sta nel quaderno: il numero si cercava solo in fondo alla scritta
       che arriva dalla rete, e in sedici righe di strada quella scritta
       non aveva un numero nemmeno una volta; cinque volte la strada e'
       arrivata «senza rete», dall'aggancio locale, che il numero non ce
       l'ha per niente.
       I civici invece ci sono, e sono i nostri: nei quadretti della
       mappa ce n'erano fino a 68. Hanno la via scritta accanto e le
       coordinate, quindi si prende quello che ti sta addosso — venti
       metri — e solo se e' della via dove sei. Lo stesso dato con cui
       portiamo qualcuno a un indirizzo.
       L'attesa scende da un minuto a quaranta secondi: la raffica del
       18/10 («numeri civici mai») era un numero diverso ogni venti
       secondi, e il civico sta dentro il giro delle cose da dire,
       quindi due di fila non ne escono per costruzione.
       ============================================================ */
    if (perUtilita && aPiediOra() && ultimaStrada &&
        Date.now() - ultimoCivico > 40000) {
      var civ = ilCivicoQui(qui);
      if (civ) {
        if (civ.segna) civiciDetti[civ.segna] = 1;
        fatte.push({ che: 'civico', testo: frasiDelCivico(civ) });
      }
    }


    /* quanti monumenti ci sono qui intorno: sopra dieci il centro e'
       «fitto» e il raggio si stringe. Lo stesso conto di racconto.js. */
    var volteQui = racconto.volteSeFitto(vicini().filter(function (x) {
      return x.p && x.p.n && racconto.daRaccontare(x.p, modo);
    }).length);
    var laSuaScheda = null;

    function guarda(lat, lon, nome, quanto) {
      var d = posizione.dist(qui.lat, qui.lon, lat, lon);
      /* ---------- «A 475 PASSI» NON E' DAVANTI A TE ---------- 11/11/2026
         San Gemini, 13:50:56: «Davanti a te hai Chiesa di San Gemine, a
         475 passi» — trecentocinquantasei metri. Per chi non vede non
         e' «davanti»: e' in fondo al paese.
         In UTILITA' si dice solo quello che puoi raggiungere in un
         minuto di cammino (sessanta metri, come il resto della scena);
         in TURISMO resta com'era, perche' li' «davanti a te c'e' il
         Duomo a trecento metri» e' una notizia buona. */
      /* ---------- E ANCHE A VENTICINQUE METRI ---------- 11/11/2026
         Vince: «davanti a te anche a 25 metri». Sotto i trenta metri non
         diceva niente — era il resto della scena a doverlo coprire, ma la
         scena si fermava a dieci (le cose intorno, chieste stamattina).
         Fra dieci e trenta metri non parlava nessuno: proprio la distanza
         di un portone sul marciapiede di fronte. */
      /* ---------- IN TURISMO IL RAGGIO LO DECIDE IL MONUMENTO ----------
         12/11/2026. Vince: «quattrocento metri in turismo dipende» —
         «se è il colosseo» — «il pantheon si» — «ma per arrivare a
         questi monumenti la città è piena di monumenti».
         Il 400 era uguale per tutti: una cappella a trecentocinquanta
         metri valeva come il Colosseo. La regola giusta era gia' dentro
         racconto.js e la usa tutto il resto del Turismo — OTTO VOLTE la
         grandezza, TRE dove i monumenti sono attaccati uno all'altro,
         che e' la risposta alla sua seconda frase: in un centro pieno
         si parla di quello che hai addosso.
         Qui si chiama la stessa funzione, non se ne scrive un'altra.
         Il Colosseo (48 m di altezza nei dati) arriva a 500; una
         cappella a 96; in centro fitto 216 e 36. */
      /* ---------- IN CENTRO STORICO, CINQUE O DIECI METRI ----------
         12/11/2026. Vince: «nei centri storici tutto va ridotto
         nell'arco di 5/10 metri». E ha ragione per una ragione che si
         vede dai numeri: entro cinquecento metri da piazza Venezia ci
         sono VENTISEI monumenti da raccontare, diciassette attorno al
         Pantheon — e zero alla Laurentina. Dove sono venticinque,
         nominare quello a duecento metri e' rumore.
         «Fitto» non e' un giudizio: e' il conto dei candidati di questo
         giro, sopra dieci. Li' il raggio diventa il BORDO della cosa
         piu' dieci metri: una statua 12, una fontana 13, una chiesa 25.
         E quello che in centro non si nomina piu' non si perde: i
         monumenti grandi tornano come RIFERIMENTO, con «vuoi che ti ci
         porto?» (vedi ilRiferimento, qui sotto). */
      var finDove;
      if (perUtilita) finDove = 60;
      else if (!laSuaScheda) finDove = 400;
      else if (volteQui < 8) finDove = racconto.finoAlBordo(laSuaScheda);
      else finDove = racconto.raggio(laSuaScheda, modo, s.aPiedi, volteQui);
      if (d < 25 || d > finDove) return;
      var rel = ((posizione.verso(qui.lat, qui.lon, lat, lon) - s.direzione + 540) % 360) - 180;
      if (Math.abs(rel) > 40) return;
      var peso = d / Math.max(1, quanto);
      if (peso >= da) return;
      da = peso; avanti = { nome: nome, metri: d };
    }
    vicini().forEach(function (x) {
      if (!x.p.n || !racconto.daRaccontare(x.p, modo)) return;
      var quanto = aChiServe.quantoConta(x.p, modo);
      laSuaScheda = x.p;
      guarda(x.p.lat, x.p.lon, racconto.conArticolo(x.p), quanto);
      laSuaScheda = null;
    });
    (SERVIZI.punti || []).forEach(function (p) {
      if (!p.nome || !p.servizio) return;
      var quanto = perUtilita && /fermata|stazione|metropolitana/.test(p.servizio || '') ? 3 : 1;
      guarda(p.lat, p.lon, p.nome, quanto);
    });
    if (avanti) fatte.push({ che: 'avanti',
      testo: 'Davanti a te hai ' + avanti.nome + ', ' + scena.passi(avanti.metri) + '.' });

    /* 2. L'INCROCIO CHE ARRIVA — ma solo a piedi: in macchina un incrocio
       pedonale e' gia' passato quando lo dici. */
    var inc = !aPiediOra() ? null : incroci.ilProssimo({ qui: qui, vie: SERVIZI.vie || [], strada: ultimaVia,
                                   direzione: s.direzione, direzioneBuona: true });
    if (inc) fatte.push({ che: 'incrocio',
      testo: 'Il prossimo incrocio è ' + inc.nome + ', ' + scena.passi(inc.metri) + '.' });

    /* 3. LA STRADA, se non l'ho gia' detta da poco.
       MA NON IN UTILITA' — 08/12/2026. Vince: «non dire cosa sta
       attraversando ma quello che deve attraversare o che incontra a
       breve». «Stai percorrendo Viale Virgilio» e' l'altro modo di dire
       «sei qui» a uno che ci sta camminando dentro: in Utilita' esce
       dal giro. La strada che CAMBIA si dice ancora («Sei entrato in
       via…»): quella e' una cosa che incontri, non dove sei. */
    if (!perUtilita && Date.now() - (stradeDette[senzaAccenti(ultimaVia)] || 0) > 240000) {
      fatte.push({ che: 'strada', testo: 'Stai percorrendo ' + ultimaVia + '.' });
    }

    if (!fatte.length) return;
    /* la prima che non e' quella di prima; se c'e' solo quella, si aspetta
       il giro dopo invece di ripeterla */
    var scelta = null;
    for (var i = 0; i < fatte.length; i++) {
      if (fatte[i].che !== ultimoGiro) { scelta = fatte[i]; break; }
    }
    if (!scelta) { diario('GIRO: ho solo «' + fatte[0].che + '», gia detto: taccio'); return; }
    ultimoGiro = scelta.che;
    ultimoRiepilogo = Date.now();
    if (scelta.che === 'strada') stradeDette[senzaAccenti(ultimaVia)] = Date.now();
    if (scelta.che === 'civico') ultimoCivico = Date.now();
    dillo({ tipo: 'strada', livello: 'cenno', testo: scelta.testo });
  }

  setInterval(stradaERiepilogo, 20000);

  /* ============================================================
     I MONUMENTI CHE SONO UN RIFERIMENTO — 12/11/2026
     Vince: «per monumenti come il colosseo od il pantheon o altare
     della patria ci può essere un riferimento e dire Vuoi che ti ci
     porto?» — e poi gli altri suoi esempi: «la gran madre a torino»,
     «la mole antonelliana», «cappella san severo a napoli e cristo
     velato». «Poi può agganciarsi ad un percorso culturale gia
     presente.»

     CHI E' UN RIFERIMENTO, e non l'ho deciso io: l'ho cercato nei suoi
     sei esempi. Non e' la grandezza — la Mole e' altissima e la
     cappella Sansevero e' minuscola. Guardati nei dati, tutti e sei
     hanno DUE cose insieme: la scheda piena (settecento caratteri, cioe'
     un articolo lungo) e la scheda del turista (`i`). I vicini
     ordinari no: Santa Maria della Neve al Colosseo ha 141 caratteri,
     San Tommaso al Pantheon 157, la Pieta' al Colosseo 130.
       Colosseo          700, i   |  Vittoriano        700, i
       Pantheon          700, i   |  cappella Sansevero 700, i
       Gran Madre di Dio 700, i   |  Mole Antonelliana  700, i
     In tutta Italia sono 844 luoghi su 25.325: il 3,3%. Entro
     cinquecento metri sono 26 a piazza Venezia, 17 al Pantheon, 4 al
     Colosseo, ZERO alla Laurentina — quindi se ne offre UNO, il piu'
     importante, e non se ne riparla per dieci minuti.

     IL PERCORSO CULTURALE: le passeggiate ce l'hanno gia' dentro —
     «Roma antica — Campidoglio, Fori, Colosseo» ha il Colosseo a otto
     metri dalla tappa, «Roma barocca — Trevi, Pantheon, Navona» il
     Pantheon a nove, «Torino — da piazza San Carlo al Po» la Mole a
     sei. Se c'e', lo si dice dopo il «si»: una domanda per volta.
     ============================================================ */
  var RIFERIMENTO_FIN_DOVE = 500;
  var RIFERIMENTO_OGNI = 600000;          // dieci minuti fra un'offerta e l'altra
  var offertoQuando = 0;
  var riferimentiOfferti = {};
  var percorsiAnnunciati = false;   // la riga dei percorsi si dice una volta
  var raccontiDetti = 0;            // quante volte ha gia' raccontato un posto

  /* chi e' un riferimento e quanto vale: la regola sta in
     parti/racconto.js, dove la prova puo' misurarla sui dati veri. */
  /* la passeggiata che ci passa, se c'e' */
  function laPasseggiataDi(p) {
    try {
      var vic = passeggiata.vicine({ lat: p.lat, lon: p.lon }, 12) || [];
      for (var i = 0; i < vic.length; i++) {
        var pa = vic[i].pa;
        var tappe = (pa && pa.tappe) || [];
        for (var j = 0; j < tappe.length; j++) {
          if (posizione.dist(p.lat, p.lon, tappe[j].lat, tappe[j].lon) <= 60) return pa;
        }
      }
    } catch (e) {}
    return null;
  }

  setInterval(function () {
    if (!acceso || modo !== 'cultura') return;
    if (guida.meta() || staAspettando()) return;
    if (passeggiata.inCorso && passeggiata.inCorso()) return;
    var s = posizione.leggi();
    if (!s.pronto || !aPiediOra()) return;
    if (Date.now() - offertoQuando < RIFERIMENTO_OGNI) return;
    if (voce.staParlando() || voce.inCoda().length) return;
    var meglio = null, valeDi = -1;
    vicini().forEach(function (x) {
      var p = x.p;
      if (!racconto.eUnRiferimento(p)) return;
      if (riferimentiOfferti[p.n]) return;
      var d = posizione.dist(s.lat, s.lon, p.lat, p.lon);
      /* sotto il bordo non e' un riferimento: ce l'hai addosso, e di
         quello parla il racconto. */
      if (d < racconto.finoAlBordo(p) || d > RIFERIMENTO_FIN_DOVE) return;
      var v = racconto.quantoValeRiferimento(p);
      if (v > valeDi) { valeDi = v; meglio = { p: p, m: d }; }
    });
    if (!meglio) return;
    var p = meglio.p;
    riferimentiOfferti[p.n] = Date.now();
    offertoQuando = Date.now();
    /* IL LATO SOLO SE SI SA DA CHE PARTE GUARDI: senza direzione buona
       un «sulla destra» sorteggiato manda una persona dall'altra parte.
       Le stesse soglie del racconto: 25 gradi e' davanti, oltre 145 e'
       dietro. */
    var lato = '';
    if (s.direzioneBuona) {
      var rel = ((posizione.verso(s.lat, s.lon, p.lat, p.lon) - s.direzione + 540) % 360) - 180;
      lato = Math.abs(rel) <= 25 ? ', davanti a te'
           : Math.abs(rel) > 145 ? ', dietro di te'
           : (rel > 0 ? ', sulla destra' : ', sulla sinistra');
    }
    inAttesaDi = { da: Date.now(), cosa: 'ti-ci-porto',
                   meta: { n: p.n, lat: p.lat, lon: p.lon } };
    diario('RIFERIMENTO offerto: ' + p.n + ' a ' + Math.round(meglio.m) + ' m');
    voce.parla(racconto.conArticolo(p) + ' è ' + scena.passi(meglio.m) + lato +
               '. Vuoi che ti ci porto?',
               { livello: voce.GUIDA, ancheSeUguale: true });
  }, 30000);

  /* ============================================================
     QUALCHE NUMERO CIVICO IN PIU' — 11/11/2026
     Vince, tornato da San Gemini: «e forse serve qualche numero civico
     in piu'». Contato sul quaderno di oggi, e il conto spiega tutto:
       - letture della posizione: 114
       - letture con un civico DICIBILE addosso (entro venti metri e
         della via dove stava): 41, e 28 numeri diversi
       - numeri che ha sentito: QUATTRO, e due diversi.
     Il dato c'era. Lo fermava il giro di parole: il giro parla una
     volta ogni novanta secondi, dice UNA cosa sola fra cinque, e
     soprattutto non parte affatto se la direzione non e' buona
     (`!s.direzioneBuona` → return). In un'ora ha girato dieci volte, e
     il civico ha vinto il turno due volte.
     Ma un numero civico non ha bisogno di sapere da che parte guardi:
     e' sotto il portone, non «davanti a te». Quindi esce da solo, senza
     aspettare il turno e senza chiedere la direzione.
     E NON TORNA LA RAFFICA DEL 18/10 («numeri civici mai»: un numero
     diverso ogni venti secondi), perche':
       - QUARANTACINQUE secondi fra uno e l'altro, contati sullo stesso
         orologio del giro, cosi' i due non si sommano. Erano sessanta: il
         12/11 Vince l'ha chiesto una seconda volta, «qualche numero
         civico in più come riferimento», e un civico e' proprio questo —
         un riferimento fermo, l'unico che non si muove.
         Uno ogni tre quarti di minuto di cammino:
         sul cammino di oggi fanno quattro numeri invece di uno nei sei
         minuti in cui si e' mosso davvero. La raffica era un numero ogni
         VENTI secondi, e non e' questa;
       - lo stesso numero non si ridice;
       - mentre «portami a» e' acceso tace, che li' c'e' gia' il conto
         dei civici degli ultimi cento metri.
     ============================================================ */
  var civicoDettoDaSolo = '';
  var perchePocoCivico = '';
  /* ---------- UNO SOLO IN VENTISETTE MINUTI ---------- 19/11/2026
     Latina: «devi mettere qualche numero civico in più» — ed e' la terza
     volta che lo chiede (11/11, 12/11, oggi). Nel quaderno di oggi c'e'
     UNA riga «CIVICO da solo» in ventisette minuti, e intorno la mappa
     ne aveva fino a trenta.
     Il conto dei quarantacinque secondi non c'entra: in ventisette
     minuti ci stanno trentasei occasioni. A fermarlo e' il battito —
     uno sguardo ogni VENTI secondi — che cade quasi sempre mentre lei
     sta parlando (oggi ha parlato 125 volte), e allora si perde il
     giro intero. Adesso guarda ogni cinque secondi: il pavimento dei
     quarantacinque resta, ma appena c'e' un silenzio il numero esce.
     E quando non esce, il quaderno dice perche' — cosi' la prossima
     volta non si indovina. */
  setInterval(function () {
    if (!acceso || modo !== 'servizi') return;
    var fermato = '';
    if (guida.meta()) fermato = 'ti sto portando da qualche parte';
    var s = posizione.leggi();
    if (!fermato && !s.pronto) fermato = 'non so ancora dove sei';
    if (!fermato && s.fermo) fermato = 'sei fermo';
    if (!fermato && !aPiediOra()) fermato = 'non sei a piedi';
    if (!fermato && Date.now() - ultimoCivico < 45000) fermato = 'ne ho detto uno da poco';
    if (!fermato && (voce.staParlando() || staAspettando())) fermato = 'sto parlando';
    if (fermato) {
      /* si scrive solo quando cambia, se no sono dodici righe al minuto */
      if (fermato !== perchePocoCivico) { perchePocoCivico = fermato; diario('CIVICO: niente — ' + fermato); }
      return;
    }
    var civ = ilCivicoQui({ lat: s.lat, lon: s.lon });
    if (!civ) {
      if (perchePocoCivico !== 'qui non ne conosco') { perchePocoCivico = 'qui non ne conosco'; diario('CIVICO: niente — qui non ne conosco'); }
      return;
    }
    perchePocoCivico = '';
    if (String(civ.n) === civicoDettoDaSolo) return;
    civicoDettoDaSolo = String(civ.n);
    if (civ.segna) civiciDetti[civ.segna] = 1;
    ultimoCivico = Date.now();
    diario('CIVICO da solo: ' + civ.via + ' ' + civ.n + ' (a ' + (civ.m || 0) + ' m)');
    dillo({ tipo: 'strada', livello: 'cenno', testo: frasiDelCivico(civ) });
  }, 5000);

  /* IL SEGNO DI VITA. Chi non vede non può dare un'occhiata allo schermo
     per sapere se l'app sta ancora lavorando: se tace per minuti, non sa
     se è spenta, se si è persa, o se davvero non c'è niente da dire. Ogni
     due minuti di silenzio, mentre cammina, dice dove si trova — una frase
     breve e vera, non un «sono qui» che non serve a niente. Fermo in casa
     non parla: lì il silenzio non preoccupa nessuno. */
  var ultimaParola = Date.now();
  setInterval(function () {
    if (!acceso || voce.staParlando()) { ultimaParola = Date.now(); return; }
    if (Date.now() - ultimaParola < 120000) return;
    var s = posizione.leggi();
    if (!s.pronto || s.fermo) { ultimaParola = Date.now(); return; }
    ultimaParola = Date.now();
    diario('SEGNO DI VITA');
    dillo({ tipo: 'strada', livello: 'cenno',
            testo: ultimaVia ? ('Sei sempre in ' + ultimaVia + '. Ti sto seguendo.')
                                : 'Ti sto seguendo: qui intorno non ho niente di segnato.' });
  }, 20000);

  /* ---------- UN PERCORSO ACCESO NON STA ZITTO ---------- 31/10/2026
     Il battito che chiude il buco di stamattina (vedi dovaiAdesso() in
     parti/guida.js): finche' c'e' una meta, se da un minuto non si e'
     detta una cosa della guida, si ridice dove deve andare. Da fermo
     serve esattamente a questo — il «SEGNO DI VITA» qui sopra salta
     proprio quando sei fermo, ed e' per questo che alle 08:17 Vince non
     ha sentito piu' niente.
     Un minuto perche' le svolte vere arrivano piu' spesso di cosi': a
     percorso in movimento questo non parla mai. */
  /* ---------- IL BATTITO DEL SILENZIO ---------- 31/10/2026
     I due buchi del quaderno dell'una: 200 secondi (12:54:59 → 12:58:19)
     e 121 (13:01:45 → 13:03:46), piu' buchi da 54, 46, 40 e 36. In
     Utilita', in una via dove sei appena passato, i tempi di riposo
     coprono tutto e l'app tace. Dopo TRENTA secondi di silenzio si parla
     comunque: un ripasso vale piu' del niente, per chi non vede.
     Trenta e' il numero di Vince, 31/10: «anche 30 secondi». Perche' non
     diventi un apparecchio che ripete, il ripasso GIRA fra le cose
     vicine (vedi comunqueQualcosa in parti/scena.js). */
  var quandoHoParlato = Date.now();
  var SILENZIO_MAX = 30000;
  setInterval(function () {
    if (!acceso || modo !== 'servizi') return;
    if (guida.meta()) return;                  // in viaggio comanda la guida
    if (voce.staParlando() || voce.inCoda().length || staAspettando()) return;
    if (Date.now() - quandoHoParlato < SILENZIO_MAX) return;
    var s = posizione.leggi();
    if (!s || s.prec > 50) return;
    var rip = scena.comunqueQualcosa({ qui: { lat: s.lat, lon: s.lon }, direzione: s.direzione,
                                       direzioneBuona: s.direzioneBuona, strada: ultimaVia,
                                       mappa: SERVIZI });
    if (!rip) return;
    diario('SILENZIO da ' + Math.round((Date.now() - quandoHoParlato) / 1000) +
           ' s: dico comunque qualcosa');
    dillo(rip);
  }, 10000);

  var quandoHoGuidato = 0;
  setInterval(function () {
    if (!acceso || !guida.meta()) return;
    if (voce.staParlando() || staAspettando()) return;
    if (Date.now() - quandoHoGuidato < 60000) return;
    var mossa = guida.dovaiAdesso();
    if (!mossa) return;
    quandoHoGuidato = Date.now();
    diario('GUIDA MUTA da un minuto: ridico la mossa');
    dillo(mossa);
  }, 10000);

  /* il giro della musica: una volta ogni mezzo secondo, così l'abbassata
     sotto la voce si sente morbida e non a scatti. */
  setInterval(function () {
    if (!acceso) { suonaMusica({ suona: false }); suonaIlSilenzio({ suona: false, perche: 'spenta' }); return; }
    suonaMusica(musica.decide({ modo: modo, staParlando: voce.staParlando(),
                                parliTu: toccaEParla.staAscoltando() || Date.now() < alLaBoccaFino,
                                livello: voce.livello() === voce.EMERGENZA ? 'emergenza' : 'guida' }));
    /* e nello stesso giro: la teniamo sveglia se e' in tasca */
    suonaIlSilenzio(sveglia.decidi({
      accesa: acceso,
      nascosta: (typeof document !== 'undefined' && document.hidden),
      staParlando: voce.staParlando(),
      emergenza: voce.livello() === voce.EMERGENZA,
      giaSuona: !!(silenzio && !silenzio.paused)
    }));
  }, 500);

  /* le passeggiate: i giri a tappe della vecchia app. Le regole stanno in
     parti/passeggiata.js, con 21 prove; qui si attaccano soltanto alla voce,
     alla posizione e alla mappa. */
  var passeggiata = Passeggiata({ dist: function (a, b, c, d) { return posizione.dist(a, b, c, d); },
                                  verso: function (a, b, c, d) { return posizione.verso(a, b, c, d); } });

  /* esegui(): le mosse che l'emergenza chiede — chiamare, mandare un
     messaggio. Si fanno QUI, dopo che la frase e' stata detta: se no la
     chiamata parte mentre l'app sta ancora parlando e non si sente niente. */
  /* le mosse in attesa si possono fermare: finché la chiamata non è
     partita, «messaggio» o «ferma» la annullano. Senza questo la doppia
     strada sarebbe finta. */
  var mosseInAttesa = [];
  function fermaLeMosse() {
    mosseInAttesa.forEach(function (id) { clearTimeout(id); });
    if (mosseInAttesa.length) diario('MOSSE annullate');
    mosseInAttesa = [];
  }
  function esegui(mosse) {
    if (!mosse) return;
    mosse.forEach(function (m) {
      mosseInAttesa.push(setTimeout(function () {
        try {
          if (m.cosa === 'chiama') location.href = 'tel:' + m.numero;
          else if (m.cosa === 'messaggio') location.href = suWhatsApp(m.numero, m.testo);
        } catch (e) { diario('MOSSA non riuscita: ' + m.cosa); }
      }, m.fraMillisecondi || 1500));
    });
  }
  /* suWhatsApp(): il messaggio si manda da WhatsApp, non con gli SMS —
     e' quello che la gente ha aperto davvero. wa.me vuole il numero in
     cifre, col prefisso del paese e senza il piu'. Se il numero e' stato
     scritto all'italiana — 333... — si mette il 39 davanti: non si
     indovina un paese, si completa il nostro. */
  function suWhatsApp(numero, testo) {
    return 'https://wa.me/' + emergenza.numeroWhatsApp(numero) + '?text=' + encodeURIComponent(testo);
  }

  /* avvisaOra(): il tasto. Se il contatto non c'e' non si inventa niente:
     lo dice e apre il posto dove scriverlo. */
  function avvisaOra(come) {
    if (!contatto || !contatto.telefono) {
      voce.parla('Non ho ancora nessuno da avvisare. Scrivi qui il nome e il numero, col prefisso, e poi basta un tasto.',
                 { livello: voce.GUIDA, ancheSeUguale: true });
      apriCassetto(true);
      el('riga-contatto').hidden = false;
      el('contatto-nome').focus();
      return;
    }
    var s = posizione.leggi();
    var dove = { via: ultimaStrada || '', lat: s.lat, lon: s.lon };
    fermaLeMosse();
    dilloSubito(come === 'messaggio' ? emergenza.avvisaContatto(dove) : emergenza.chiamaContatto(dove));
  }

  function scriviTastoAvvisa() {
    var n = contatto && contatto.nome;
    /* solo la parola, non il tasto: l'icona è disegnata nella pagina e
       riscrivendo tutto il contenuto sparirebbe */
    el('avvisa-contatto').querySelector('span').textContent = n ? ('Chiama ' + n) : 'Chiama il mio contatto';
    el('messaggio-contatto').querySelector('span').textContent = n ? ('Messaggio a ' + n) : 'Mandagli un messaggio';
  }

  /* ---------- le frasi che impostano le cose ----------
     «Un non vedente deve fare tutto a voce»: niente dev'essere raggiungibile
     solo col dito. Qui si risponde alle frasi capite da parti/dettatura.js. */
  function dalDettato(t, grezzo) {
    /* `grezzo` e' il testo come l'ha detto: serve dove si tengono le sue
       parole o un nome con la maiuscola. `t` e' sbassato, e serve a
       riconoscere. */
    grezzo = String(grezzo == null ? t : grezzo);
    var r = dettatura.capisci(t);

    /* STO ASPETTANDO IL NOME (prima volta che si apre).
       Tre modi di rispondere, e tutti e tre vanno bene:
       - «Vince», secco: una o due parole e nient'altro;
       - «mi chiamo Vince»: lo capisce già parti/dettatura.js, e passa dal
         ramo r.cosa === 'io' qui sotto;
       - «lascia perdere»: si va avanti senza nome, e non si richiede più.
       Se invece arriva un comando vero — «portami a casa», «dove sono» —
       vince il comando: chi chiede una cosa non vuole rispondere a una
       domanda. L'emergenza non passa nemmeno da qui: è più in alto. */
    /* HO CHIESTO COME STA, E HA RISPOSTO. Due parole e si va al lavoro:
       non è una conversazione. Se invece di rispondere chiede una cosa,
       vince la cosa — l'attesa cade e il comando passa. */
    /* LE HO CHIESTO IO SE DEVO CHIUDERE, dopo un «fermati» (23/12/2026).
       Un «si» chiude davvero; un «no» lo dice e resta accesa. Qualunque
       altra cosa era un comando, e vince il comando: chi chiede una cosa
       non sta rispondendo a una domanda. Se non risponde niente, l'attesa
       muore da sola dopo ATTESA_VIVE e non chiude nessuno. */
    if (inAttesaDi && inAttesaDi.cosa === 'chiudo-o-no') {
      var rChiudo = normalizza(t);
      if (/^(?:si|si grazie|si chiudi|si dai|chiudi|chiudila|chiuditi|spegni|spegniti|va bene|ok|certo|esatto)$/.test(rChiudo)) {
        inAttesaDi = null;
        diario('FERMATI: mi ha detto di si, chiudo');
        chiudiTutto();
        return true;
      }
      if (/^(?:no|no grazie|no no|niente|continua|vai avanti|resta|rimani|non chiudere|aspetta)$/.test(rChiudo)) {
        inAttesaDi = null;
        diario('FERMATI: mi ha detto di no, resto accesa');
        voce.parla('Va bene, resto qui.', { livello: voce.GUIDA, ancheSeUguale: true });
        return true;
      }
      inAttesaDi = null;            // era un comando: vince lui
    }

    /* HO CHIESTO «UN PERCORSO O CAMMINARE LIBERO?» (l'apertura di Utilita).
       Tre risposte, e tutte e tre portano da qualche parte:
       - «un percorso» → si chiede dove, e la frase dopo e' la meta;
       - «libero», «cammino» → non si fa niente: l'app accompagna com'e';
       - qualunque altra cosa → era un comando, e vince il comando. */
    if (inAttesaDi && inAttesaDi.cosa === 'percorso-o-libero') {
      var r0 = normalizza(t);
      /* «PORTAMI A CASA» NON E' «UN PERCORSO, DOVE?» — 7/11, 12:42. Alla
         domanda «percorso o libero?» Vince ha risposto «portami a casa», e
         l'app ha richiesto «Dimmi dove devi andare»: la meta l'aveva gia'
         detta. Se nella risposta c'e' gia' dove andare, si lascia la frase
         ai comandi, che sanno portare a casa e ai posti. */
      if (/\b(?:portami|riportami|accompagnami|andiamo|voglio andare|devo andare)\b\s+\S/.test(r0) &&
          !/^(?:(?:fammi |fai )?(?:un |il )?percorso|portami)$/.test(r0)) {
        inAttesaDi = null;
        return false;
      }
      if (/\b(?:percorso|un percorso|il percorso|percorsi|guidami|portami)\b/.test(r0)) {
        inAttesaDi = { da: Date.now(), cosa: 'dove-vado' };
        voce.parla('Dimmi dove devi andare.', { livello: voce.GUIDA, ancheSeUguale: true });
        return true;
      }
      if (/\b(?:libero|liberamente|cammin\w*|a piedi|niente|nessuno|giro|passeggi\w*)\b/.test(r0)) {
        inAttesaDi = null;
        voce.parla('Va bene. Cammina, e ti dico quello che passi.',
                   { livello: voce.GUIDA, ancheSeUguale: true });
        return true;
      }
      inAttesaDi = null;            // era un comando: vince lui
    }

    /* E DOVE DEVE ANDARE: la frase intera e' la meta. */
    if (inAttesaDi && inAttesaDi.cosa === 'dove-vado') {
      var inAtt0 = inAttesaDi;
      inAttesaDi = null;
      /* CASA NON E' UN INDIRIZZO DA CERCARE. 02/11, 14:44:26: alla domanda
         «Dimmi dove devi andare» lui ha risposto «Portami a casa», la
         frase intera e' finita nel cercatore di indirizzi e la risposta e'
         stata «Questo indirizzo non l'ho trovato» — mentre il punto di
         casa era segnato e due minuti dopo ci ha portato benissimo.
         Casa e' il punto che ha segnato lui, e aCasa() lo sa.
         La forma e' chiusa ai due estremi perche' «portami alla Casa del
         Jazz» e' un posto vero e deve restare una ricerca. */
      if (/^(?:portami |riportami |accompagnami |andiamo |torniamo |torna |vai |voglio tornare )?(?:a |in |alla )?casa(?: mia)?$/
            .test(normalizza(t))) {
        aCasa(); return true;
      }
      /* L'ATTESA NON DURA PER SEMPRE, e un comando vince comunque. Senza
         questi due, l'attesa aperta dal «ripetimelo con la città» farebbe
         diventare una meta la prima cosa detta dopo — anche «dove sono»,
         mezz'ora più tardi. Trenta secondi è lo stesso numero di
         ATTESA_VIVE, già usato per zittire l'ambiente mentre si aspetta
         una risposta. */
      var scaduta = !!(inAtt0 && inAtt0.da && Date.now() - inAtt0.da > ATTESA_VIVE);
      if (/^(?:lascia perdere|niente|annulla|non importa)$/.test(normalizza(t))) {
        voce.parla('Va bene. Quando vuoi dimmi dove andare.',
                   { livello: voce.GUIDA, ancheSeUguale: true });
        return true;
      }
      /* LA RISPOSTA A «RIPETIMELO CON LA CITTA'» (06/11/2026). «Roma» da
         sola e' la citta' della ricerca di prima, non una meta: si
         rimettono insieme. «Siamo in via ...» dice dove sei, non dove
         vuoi andare. */
      var rispostaN = normalizza(t);
      /* IL SUO NOME NON E' UNA META — 7/11, 12:38. Alla domanda «dimmi dove
         devi andare» sono arrivati «un percorso», «corso urbe», «urbe»,
         «europea»: lui la chiamava, e l'app ha cercato «un percorso, corso
         urbe, urbe, urbe, europea». Il nome da solo (o il nome e
         «percorso») vuol dire «sto per dirtelo»: si aspetta ancora. */
      var senzaNome = rispostaN.replace(new RegExp('\\b(?:' + NOMI + ')\\b', 'g'), ' ')
                               .replace(/\b(?:un|il|corso|percorso|ok|ehi|allora|dunque)\b/g, ' ').trim();
      if (!scaduta && !senzaNome) {
        diario('DOVE VADO: «' + rispostaN.slice(0, 30) + '» non e\' una meta, aspetto ancora');
        inAttesaDi = { da: Date.now(), cosa: 'dove-vado' };
        return true;
      }
      if (!scaduta && /^(?:siamo|sono|sto|stiamo)\b/.test(rispostaN)) {
        diario('DOVE VADO: «' + rispostaN.slice(0, 30) + '» dice dove sei, non e\' una meta');
        voce.parla('Ho capito. Dimmi il posto e la città, per esempio: via Roma 10, Latina.',
                   { livello: voce.GUIDA, ancheSeUguale: true });
        inAttesaDi = { da: Date.now(), cosa: 'dove-vado' };
        return true;
      }
      if (!scaduta && ultimaCercata && rispostaN.split(' ').length <= 2 && !unComando(t)) {
        diario('DOVE VADO: «' + rispostaN + '» e\' la citta\' di «' + ultimaCercata + '»');
        portamiA(ultimaCercata + ', ' + (grezzo || t));
        return true;
      }
      if (!scaduta && !unComando(t)) {
        /* ---------- E NON SI CERCA LA FRASE INTERA ---------- 16/12/2026
           Latina, 15:43:05. L'app aspettava l'indirizzo e lui ha
           ripetuto tutto: «Urbe portami a Latina via Vincenzo
           Gioberti». Qui dentro la risposta si prendeva cruda, e nel
           cercatore e' finita «urbe portami a latina via vincenzo
           gioberti» — con dentro il nome dell'app e il verbo. Se la
           risposta e' un comando intero, si tiene solo la meta. */
        var sola = guida.dalComando(grezzo || t);
        if (sola) diario('DOVE VADO: tolgo il nome e il verbo, resta «' + sola + '»');
        portamiA(sola || senzaIlNomeDavanti(grezzo || t));
        return true;
      }
      /* era un comando, o ha aspettato troppo: cade l'attesa e il comando
         continua la sua strada qui sotto, come negli altri rami. */
    }

    /* HO CHIESTO SE LO PORTO A CASA (il tasto toccato mentre una guida era
       accesa, vedi il tasto «vai a casa»). «Sì» e si va; qualunque altra
       cosa è un no e il percorso di prima resta. */
    /* ---------- LA RISPOSTA ALLA DOMANDA DELLA CITTA' ---------- 17/12/2026 */
    /* ---------- LA RISPOSTA SU QUALE CIVICO ---------- 17/12/2026 */
    if (inAttesaDi && inAttesaDi.cosa === 'quale-civico') {
      var att8 = inAttesaDi;
      inAttesaDi = null;
      var n8 = normalizza(t);
      if (/^(?:lascia perdere|niente|annulla|non importa|no|no grazie)$/.test(n8)) {
        voce.parla('Va bene.', { livello: voce.GUIDA, ancheSeUguale: true });
        return true;
      }
      /* «il sette», «sette», «7», «il primo», «va bene» */
      var chiesto8 = null;
      var cifra8 = n8.match(/\b(\d{1,4})\b/);
      var aParole8 = n8.split(' ').map(function (w) { return guida.numeroDaParola(w); })
                       .filter(function (x) { return x !== null; })[0];
      var vale8 = cifra8 ? parseInt(cifra8[1], 10) : (typeof aParole8 === 'number' ? aParole8 : null);
      if (vale8 !== null) chiesto8 = (att8.due || []).filter(function (c) { return c.n === vale8; })[0] || null;
      if (!chiesto8 && /^(?:si|va bene|ok|il primo|quello|il piu vicino)$/.test(n8)) chiesto8 = (att8.due || [])[0];
      if (chiesto8) {
        var s8 = posizione.leggi();
        diario('QUALE CIVICO: ' + chiesto8.scritto);
        partiVerso({ n: att8.via + ' ' + chiesto8.scritto + (att8.citta ? ', ' + att8.citta : ''),
                     lat: chiesto8.lat, lon: chiesto8.lon },
                   { lat: s8.lat, lon: s8.lon, direzione: s8.direzione, direzioneBuona: s8.direzioneBuona });
        return true;
      }
    }
    if (inAttesaDi && inAttesaDi.cosa === 'quale-citta') {
      var att9 = inAttesaDi;
      inAttesaDi = null;
      if (/^(?:lascia perdere|niente|annulla|non importa|nessuna)$/.test(normalizza(t))) {
        voce.parla('Va bene.', { livello: voce.GUIDA, ancheSeUguale: true });
        return true;
      }
      var dette9 = guida.cittaNelTesto(senzaIlNomeDavanti(grezzo || t));
      if (!dette9.length) dette9 = normalizza(t).split(' ').filter(function (w) { return w.length > 3; });
      var suo9 = (att9.elenco || []).filter(function (c) {
        return guida.cittaCombacia(c.citta, dette9) ||
               guida.cittaCombacia(c.frazione, dette9);
      });
      if (suo9.length) {
        var s9 = posizione.leggi();
        var vicino9 = suo9[0], dd9 = Infinity;
        if (s9.pronto) {
          suo9.forEach(function (c) {
            var d = posizione.dist(s9.lat, s9.lon, c.lat, c.lon);
            if (d < dd9) { dd9 = d; vicino9 = c; }
          });
        }
        var nome9 = vicino9.nome;
        if (vicino9.citta && nome9.toLowerCase().indexOf(vicino9.citta.toLowerCase()) < 0) {
          nome9 += ', ' + vicino9.citta;
        }
        diario('QUALE CITTA: ha detto «' + dette9.join(' ') + '» → ' + nome9);
        partiVerso({ n: nome9, lat: vicino9.lat, lon: vicino9.lon }, { lat: s9.lat, lon: s9.lon, direzione: s9.direzione, direzioneBuona: s9.direzioneBuona });
        return true;
      }
      /* un'altra citta': si rifa' la ricerca con quello che ha detto */
      if (dette9.length) {
        diario('QUALE CITTA: «' + dette9.join(' ') + '» non e\' fra quelle, ricerco');
        portamiA(att9.cerca + ', ' + dette9.join(' '));
        return true;
      }
    }
    if (inAttesaDi && inAttesaDi.cosa === 'conferma-casa') {
      inAttesaDi = null;
      if (/^(si|si grazie|va bene|certo|esatto|ok|portami a casa|a casa)$/.test(normalizza(t))) {
        aCasa(); return true;
      }
      /* non era un sì: non si butta niente, e il comando continua la sua
         strada qui sotto come se la domanda non ci fosse stata. */
    }
    /* HO CHIESTO «VUOI CHE TE NE PARLI?» — 02/11/2026, solo in Utilita'.
       «Si» e si racconta, con la stessa strada di «ancora». Un no non si
       interpreta: qualunque altra cosa continua la sua strada qui sotto,
       come per conferma-casa — se invece di rispondere chiede «dove
       sono», vince la domanda. */
    if (inAttesaDi && inAttesaDi.cosa === 'te-ne-parlo') {
      inAttesaDi = null;
      if (/^(si|si grazie|si dimmi|va bene|certo|ok|dimmi|parlamene|raccontami|raccontamelo|volentieri)$/.test(normalizza(t))) {
        dillo(racconto.approfondisci({ qui: posizione.leggi(), intorno: vicini(), modo: modo }));
        return true;
      }
      if (/^(no|no grazie|lascia perdere|niente|dopo|non adesso|no no)$/.test(normalizza(t))) {
        voce.parla('Va bene.', { livello: voce.GUIDA, ancheSeUguale: true });
        return true;
      }
    }
    if (inAttesaDi && inAttesaDi.cosa === 'ti-ci-porto') {
      var dove = inAttesaDi.meta;
      inAttesaDi = null;
      if (/^(si|si grazie|si dai|va bene|certo|ok|portami|portamici|andiamo|volentieri)$/.test(normalizza(t))) {
        var s2 = posizione.leggi();
        /* e qui si attacca al percorso culturale, se ce n'e' uno che ci
           passa: non si fa partire la passeggiata al posto suo — gli si
           dice che c'e', e la comincia lui quando arriva. Una cosa per
           volta. */
        var pa = laPasseggiataDi(dove);
        if (pa && pa.n) {
          voce.parla('Ti ci porto. Da lì passa anche la passeggiata «' + pa.n +
                     '»: quando arrivi, dimmi «comincia la passeggiata».',
                     { livello: voce.GUIDA, ancheSeUguale: true });
          diario('RIFERIMENTO: si, e c\'e la passeggiata «' + pa.n + '»');
        } else {
          diario('RIFERIMENTO: si, lo porto a ' + dove.n);
        }
        partiVerso(dove, { lat: s2.lat, lon: s2.lon }, false);
        return true;
      }
      if (/^(no|no grazie|lascia perdere|niente|dopo|non adesso|no no)$/.test(normalizza(t))) {
        voce.parla('Va bene.', { livello: voce.GUIDA, ancheSeUguale: true });
        return true;
      }
    }
    if (inAttesaDi && inAttesaDi.cosa === 'percorso-arrivato') {
      var ilSuo = inAttesaDi.percorso;
      inAttesaDi = null;
      if (/^(si|si grazie|va bene|certo|tienilo|lo tengo|ok)$/.test(normalizza(t))) {
        if (miei.aggiungi(ilSuo)) {
          salvaIMiei();
          voce.parla('Tenuto. Quando vuoi dimmi «portami ' + miei.aPosto(ilSuo.nome || 'lì') + '».',
                     { livello: voce.GUIDA, ancheSeUguale: true });
        } else {
          voce.parla('Questo percorso non si può tenere.', { livello: voce.GUIDA, ancheSeUguale: true });
        }
        return true;
      }
      voce.parla('Va bene, non lo tengo.', { livello: voce.GUIDA, ancheSeUguale: true });
      return true;
    }

    /* E LO STESSO PER I RIFERIMENTI CHE TI HANNO MANDATO. */
    if (inAttesaDi && inAttesaDi.cosa === 'riferimenti-arrivati') {
      var roba = inAttesaDi.roba;
      inAttesaDi = null;
      if (/^(si|si grazie|va bene|certo|tienili|li tengo|ok)$/.test(normalizza(t))) {
        var esito = posti.unisci(roba);
        salvaIPosti();
        voce.parla('Tenuti' + (esito.messi.length ? ': ' + esito.messi.length : '') +
                   (esito.gia ? ', e ' + esito.gia + ' li avevi gi\u00e0' : '') +
                   '. Dimmi «che posti ho» per sentirli.',
                   { livello: voce.GUIDA, ancheSeUguale: true });
        return true;
      }
      voce.parla('Va bene, non li tengo.', { livello: voce.GUIDA, ancheSeUguale: true });
      return true;
    }

    /* HO CHIESTO COME SI CHIAMA IL PERCORSO, e lui risponde. Due parole:
       «il medico», «da mia sorella». Se invece di rispondere chiede una
       cosa, vince la cosa — il percorso resta senza nome e si puo'
       nominare dopo. */
    if (inAttesaDi && inAttesaDi.cosa === 'nome-percorso') {
      var ilP = inAttesaDi.percorso;
      if (/^(?:lascia perdere|niente|non importa|senza nome|no)$/.test(normalizza(t))) {
        inAttesaDi = null;
        voce.parla('Va bene, resta senza nome.', { livello: voce.GUIDA, ancheSeUguale: true });
        return true;
      }
      /* VIA L'ARTICOLO DAL NOME. «Il medico» tenuto cosi' com'e' faceva
         dire «portami all'il medico»: il nome si tiene nudo — «medico» —
         e l'articolo lo mette aPosto() quando serve. */
      var comeSiChiama = miei.soloIlNome(String(grezzo || '').replace(/[?!.]+$/, ''));
      if (comeSiChiama && comeSiChiama.split(/\s+/).length <= 5 && !miei.dallaVoce(comeSiChiama)) {
        inAttesaDi = null;
        if (ilP) { ilP.nome = comeSiChiama; salvaIMiei(); }
        voce.parla('Segnato. Quando vuoi dimmi «portami ' + miei.aPosto(comeSiChiama) +
                   '». E per darlo a qualcuno: «manda il percorso», e ti chiedo a chi.',
                   { livello: voce.GUIDA, ancheSeUguale: true });
        return true;
      }
      inAttesaDi = null;            // era un comando: vince lui
    }

    /* HO CHIESTO A CHI MANDARLO. Il nome e basta: «a Lucia», «mia
       sorella», «Lucia». */
    if (inAttesaDi && inAttesaDi.cosa === 'a-chi-percorso') {
      var daMand = inAttesaDi.percorso;
      if (/^(?:lascia perdere|niente|non importa|a nessuno|no)$/.test(normalizza(t))) {
        inAttesaDi = null;
        voce.parla('Va bene, non lo mando.', { livello: voce.GUIDA, ancheSeUguale: true });
        return true;
      }
      var chi0 = String(grezzo || '').trim().replace(/[?!.]+$/, '')
                   .replace(/^(?:a|ad|al|alla|allo|con|mandalo a|lo mando a|mandalo)\s+/i, '').trim();
      if (chi0 && chi0.split(/\s+/).length <= 4 && !miei.dallaVoce(chi0)) {
        inAttesaDi = null;
        mandaIlPercorso(daMand, chi0);
        return true;
      }
      inAttesaDi = null;            // era un comando: vince lui
    }

    if (inAttesaDi && inAttesaDi.cosa === 'come-stai') {
      var tono = null;
      if (/\b(bene|benissimo|tutto bene|ottimamente|alla grande|tutto ok|tutto a posto)\b/.test(t)) tono = 'bene';
      else if (/\b(male|malissimo|non bene|un disastro|sto male)\b/.test(t)) tono = 'male';
      else if (/\b(insomma|cosi cosi|così così|potrebbe andare meglio|non c'e male|non c'è male)\b/.test(t)) tono = 'insomma';
      inAttesaDi = null;
      if (tono) {
        voce.parla(modi.comeSta(tono), { livello: voce.GUIDA, ancheSeUguale: true });
        return true;
      }
      /* non era una risposta: era un comando. Si prosegue senza dire niente. */
    }
    /* IL COMANDO VINCE SULLA DOMANDA. Non basta non prenderlo per un
       nome: va lasciato PASSARE. Al banco, dopo la prima correzione,
       «crea percorso» non diventava più un nome ma si sentiva «non ho
       capito il nome» e il percorso non partiva: la domanda si mangiava
       il comando invece di cedergli il posto. E nemmeno si rilegge il
       menu a chi ha già chiesto una cosa precisa — è il «troppo
       frenetico» di Dario. */
    if (inAttesaDi && inAttesaDi.cosa === 'nome' && unComando(t)) {
      inAttesaDi = null;
      diario('NOME: arriva un comando, vince lui');
    }
    if (inAttesaDi && inAttesaDi.cosa === 'nome' && (!r || r.cosa === 'io')) {
      var poi = inAttesaDi.poi;
      if (/^(?:lascia perdere|niente|non importa|preferisco no|non voglio|no)$/.test(t)) {
        inAttesaDi = null;
        nienteNome = true;
        try { localStorage.setItem('yourbea2-niente-nome', 'si'); } catch (e) {}
        ioSonoIo = '';
        voce.parla('Va bene, niente nome. Se cambi idea dimmi: io sono, e il tuo nome.',
                   { livello: voce.GUIDA, ancheSeUguale: true });
        apertura(poi);
        return true;
      }
      var secco = (r && r.cosa === 'io') ? r.nome : null;
      if (!secco && !unComando(t)) secco = nomeDallaFrase(t);
      if (secco) {
        inAttesaDi = null;
        ioSonoIo = secco;
        try { localStorage.setItem('yourbea2-io', ioSonoIo); } catch (e) {}
        emergenza.chiSono(ioSonoIo);
        modi.conNome(ioSonoIo);
        voce.parla('Piacere, ' + ioSonoIo + '.', { livello: voce.GUIDA, ancheSeUguale: true });
        apertura(poi);
        return true;
      }
      /* non ho capito: si richiede una volta, e poi si va avanti comunque —
         nessuno resta chiuso fuori dall'app per un nome */
      if (inAttesaDi.giaChiesto) {
        inAttesaDi = null;
        apertura(poi);
        return true;
      }
      inAttesaDi = { da: Date.now(), cosa: 'nome', poi: poi, giaChiesto: true };
      voce.parla('Non ho capito il nome. Dimmelo di nuovo, da solo, oppure dì: lascia perdere.',
                 { livello: voce.GUIDA, ancheSeUguale: true });
      return true;
    }
    if (inAttesaDi && inAttesaDi.cosa === 'nome') inAttesaDi = null;   // è arrivato un comando: vince lui

    // sto aspettando il numero, o un sì
    if (inAttesaDi && r && r.cosa === 'numero' && inAttesaDi.cosa === 'numero') {
      inAttesaDi = { da: Date.now(), cosa: 'conferma', nome: inAttesaDi.nome, numero: r.numero };
      voce.parla('Ho sentito: ' + dettatura.leggiCifre(r.numero) + '. È giusto? Dì sì, oppure ripeti il numero.',
                 { livello: voce.GUIDA, ancheSeUguale: true });
      return true;
    }
    if (inAttesaDi && inAttesaDi.cosa === 'conferma' && r && (r.cosa === 'si' || r.cosa === 'no' || r.cosa === 'numero')) {
      if (r.cosa === 'numero') {
        inAttesaDi = { da: Date.now(), cosa: 'conferma', nome: inAttesaDi.nome, numero: r.numero };
        voce.parla('Allora: ' + dettatura.leggiCifre(r.numero) + '. È giusto?', { livello: voce.GUIDA, ancheSeUguale: true });
        return true;
      }
      if (r.cosa === 'no') {
        inAttesaDi = { da: Date.now(), cosa: 'numero', nome: inAttesaDi.nome };
        voce.parla('Va bene, dimmi di nuovo il numero, una cifra per volta.', { livello: voce.GUIDA, ancheSeUguale: true });
        return true;
      }
      salvaContatto(inAttesaDi.nome, inAttesaDi.numero);
      inAttesaDi = null;
      return true;
    }
    if (!r) return false;

    if (r.cosa === 'casa') {
      casa = r.indirizzo;
      try { localStorage.setItem('yourbea2-casa', casa); } catch (e) {}
      el('casa-indirizzo').value = casa;
      voce.parla('Casa tua è ' + casa + '. Quando vuoi, dimmi «portami a casa».', { livello: voce.GUIDA, ancheSeUguale: true });
      return true;
    }
    if (r.cosa === 'io') {
      ioSonoIo = r.nome;
      try { localStorage.setItem('yourbea2-io', ioSonoIo); } catch (e) {}
      emergenza.chiSono(ioSonoIo);
      modi.conNome(ioSonoIo);
      voce.parla('Ciao ' + ioSonoIo + '. Nel messaggio d\'aiuto dirò che sei tu.', { livello: voce.GUIDA, ancheSeUguale: true });
      return true;
    }
    if (r.cosa === 'contatto') {
      inAttesaDi = { da: Date.now(), cosa: 'conferma', nome: r.nome, numero: r.numero };
      voce.parla(r.nome + ', numero: ' + dettatura.leggiCifre(r.numero) + '. È giusto? Dì sì, oppure ripeti il numero.',
                 { livello: voce.GUIDA, ancheSeUguale: true });
      return true;
    }
    if (r.cosa === 'contatto-senza-numero') {
      if (chiediAllaRubrica(r.nome, 'niente')) return true;
      inAttesaDi = { da: Date.now(), cosa: 'numero', nome: r.nome };
      voce.parla(r.nome + '. Adesso dimmi il suo numero, col prefisso, una cifra per volta.',
                 { livello: voce.GUIDA, ancheSeUguale: true });
      return true;
    }
    return false;
  }

  /* ---------- la rubrica del telefono ----------
     «E bisogna digitare. Un non vedente come fa?» (Vince, stasera). Non fa:
     per questo il numero non si chiede più se il telefono ce l'ha già. Si
     dice «avvisa Mariolina», il guscio cerca in rubrica e la chiama. Il
     numero dettato resta come seconda strada: nel browser, o se la rubrica
     non si può guardare. */
  var cercatoInRubrica = null;      // { nome, poi: 'chiamata' | 'messaggio' | 'percorso' | 'niente' }

  function chiediAllaRubrica(nome, poi) {
    if (!window.urbeaRubrica) return false;
    var bello = maiuscolaNome(nome);
    cercatoInRubrica = { nome: bello, poi: poi || 'chiamata' };
    diario('RUBRICA: cerco ' + bello);
    voce.parla('Cerco ' + bello + ' nella tua rubrica.', { livello: voce.GUIDA, ancheSeUguale: true });
    try { window.urbeaRubrica(nome); } catch (e) { return false; }
    return true;
  }

  window.urbeaDallaRubrica = function (nome, numero, guaio) {
    var chiesto = cercatoInRubrica; cercatoInRubrica = null;
    diario('RUBRICA: ' + nome + ' → ' + (guaio || numero));
    /* UN PERCORSO MANDATO A QUALCUNO NON CAMBIA CHI SI AVVISA. Senza
       questo salto, «manda il percorso a Lucia» faceva di Lucia il
       contatto d'emergenza: la prossima volta che uno dice «aiuto»,
       chiamerebbe lei invece di chi aveva scelto. */
    if (chiesto && chiesto.poi === 'percorso') {
      var pm = percorsoDaMandare; percorsoDaMandare = null;
      if (numero && pm) { mandaIlPercorso(pm, nome || chiesto.nome); return; }
      voce.parla(numero
        ? 'Ho perso il percorso per strada. Ridimmi: Yourbea manda il percorso.'
        : 'In rubrica ' + (chiesto.nome || nome) + ' non lo trovo. Dimmi «manda il percorso» e lo scelgo dal telefono.',
        { livello: voce.GUIDA, ancheSeUguale: true });
      return;
    }
    if (numero) {
      salvaContatto(nome, numero, chiesto && chiesto.poi !== 'niente');
      if (!chiesto || chiesto.poi === 'niente') return;   // registrato e basta
      var s = posizione.leggi();
      var dove = { via: ultimaStrada || '', lat: s.lat, lon: s.lon };
      dilloSubito(chiesto.poi === 'messaggio'
        ? emergenza.avvisaContatto(dove) : emergenza.chiamaContatto(dove));
      return;
    }
    /* niente numero: si dice perché, e si offre la strada che resta —
       dettarlo. Mai lasciare in sospeso chi ha chiesto aiuto. */
    var chi = (chiesto && chiesto.nome) || nome;
    inAttesaDi = { da: Date.now(), cosa: 'numero', nome: maiuscolaNome(chi) };
    voce.parla(guaio === 'niente-permesso'
      ? 'Non posso guardare la tua rubrica: se vuoi, dallo nelle impostazioni. Intanto dimmi il numero di ' + chi + ', una cifra per volta.'
      : 'In rubrica ' + chi + ' non lo trovo. Dimmi il suo numero, una cifra per volta.',
      { livello: voce.GUIDA, ancheSeUguale: true });
  };


  /* somigliano(): il nome detto a voce contro quello in rubrica. «Mia
     sorella» deve trovare «Sorella», e «lucia» deve trovare «Lucia». */
  function somigliano(a, b) {
    var x = senzaAccenti(String(a || '').toLowerCase()).replace(/\b(?:mio|mia|il|la|lo)\b/g, ' ').replace(/\s+/g, ' ').trim();
    var y = senzaAccenti(String(b || '').toLowerCase()).replace(/\b(?:mio|mia|il|la|lo)\b/g, ' ').replace(/\s+/g, ' ').trim();
    if (!x || !y) return false;
    return x === y || x.indexOf(y) >= 0 || y.indexOf(x) >= 0;
  }

  function salvaContatto(nome, numero, dallaRubrica) {
    contatto = { nome: nome, telefono: numero };
    try { localStorage.setItem('yourbea2-contatto', JSON.stringify(contatto)); } catch (e) {}
    emergenza.conContatto(contatto);
    scriviTastoAvvisa();
    el('contatto-nome').value = nome; el('contatto-tel').value = numero;
    if (dallaRubrica) return;       // qui la frase la dice chi ha chiamato
    voce.parla('Registrato. ' + nome + ' è chi avviso: basta dire «avvisa ' + nome + '» e la chiamo.',
               { livello: voce.GUIDA, ancheSeUguale: true });
  }

  /* laStradaVienePrima(): quando l'app dice dove si gira, o nomina un
     attraversamento, la musica tace per qualche secondo. Anche in Turismo
     chi ascolta può essere una persona che non vede. */
  function laStradaVienePrima(d) {
    if (!d) return;
    if (d.livello === 'emergenza' || d.tipo === 'svolta' || d.tipo === 'parto' ||
        d.tipo === 'manca' || d.tipo === 'arrivato' || /attraversament/i.test(d.testo || '')) {
      musica.taciPerLaStrada();
    }
  }

  /* ---------- IL NUMERO INVECCHIA MENTRE LO DICI ----------
     «Correggi la precisione nelle distanze a piedi» (Vince, 21/10).
     A piedi si fa un passo e mezzo al secondo, e fra il momento in cui
     decidiamo «a 40 passi» e quello in cui lui lo SENTE passano secondi:
     la frase aspetta in coda dietro a un'altra, e la voce ci mette il
     suo. Quando senti «40» sei a 33 — e l'errore va sempre nella stessa
     direzione, quindi non si compensa: si accumula.
     Qui si attacca alla frase il modo di rifarsi: parti/voce.js la
     ricalcola nel momento esatto in cui apre bocca. In macchina non
     serve (il cenno lì non si dice nemmeno), a piedi sì. */
  function rifaiLaDistanza(d, testo) {
    if (!d || !d.luogo || !(d.luogo.lat > 0) || !testo) return null;
    if (!/\d+ passi|pochi passi/.test(testo)) return null;
    return function () {
      var s = posizione.leggi();
      if (!s.pronto) return null;                  // non si sa: resta quella di prima
      var m = posizione.dist(s.lat, s.lon, d.luogo.lat, d.luogo.lon);
      return testo.replace(/\d+ passi|pochi passi/, laDistanza.nudi(m));
    };
  }

  function dilloSubito(d) {
    if (!d) return;
    if (!hoLaParola) return;
    segnaDetto(d.tipo, d.testo);
    laStradaVienePrima(d);
    var liv = d.livello === 'emergenza' ? voce.EMERGENZA : (d.livello === 'guida' ? voce.GUIDA : voce.CENNO);
    voce.parla(d.testo, { livello: liv, ancheSeUguale: true, avviso: !!d.avviso,
                          rifai: rifaiLaDistanza(d, d.testo) });
    mostra({ titolo: titoloDi(d), testo: d.testo, gradino: '' });
    alLettore(d.testo, true);        // la voce la sta gia dicendo
    esegui(d.mosse);
  }
  function titoloDi(d) {
    if (d.tipo === 'furto' || d.tipo === 'scelte' || d.tipo === 'chiama') return 'Aiuto';
    if (d.tipo === 'parto' || d.tipo === 'svolta' || d.tipo === 'manca') return guida.meta() ? ('→ ' + guida.meta().n) : 'In cammino';
    if (d.tipo === 'arrivato') return 'Arrivato';
    /* una frase che non parla di un monumento non si tiene il titolo del
       monumento di prima: sullo schermo si leggeva «Basilica della
       Steccata» sopra un testo che parlava di panchine. */
    if (d.tipo === 'scena' || d.tipo === 'intorno' || d.tipo === 'lati') return 'Qui intorno';
    if (String(d.tipo).indexOf('lettura') === 0) return 'Quello che c\'è scritto';
    if (d.tipo === 'strada' || d.tipo === 'dove') return 'Dove sei';
    if (d.tipo === 'chiama-contatto' || d.tipo === 'avvisa' || d.tipo === 'chi-e') return 'Aiuto';
    if (d.tipo === 'lascio' || d.tipo === 'avanti' || d.tipo === 'niente') return 'Yourbea';
    if (d.tipo === 'percorso-qui') return 'Un percorso, qui';
    return el('cosa').textContent;
  }

  /* aCasa(): il tasto e la voce finiscono tutti e due qui.
     Se non sa dove abiti non si inventa niente e non lascia in silenzio:
     lo dice, e apre il posto dove scriverlo. */
  /* segnaCasaQui(): «e quando sono arrivato a casa mi diceva torna
     indietro di 400 metri» (Vince, 20/10). Quattrocento metri non sono un
     errore del GPS: sono l'errore di chi cerca l'indirizzo. Photon, di una
     via col numero civico, spesso restituisce il CENTRO DELLA VIA — e in
     una via lunga il centro sta a quattrocento metri dal tuo portone.
     Per chi non vede non c'e' modo di accorgersene e correggere: arriva, e
     l'app gli dice di tornare indietro.
     La soluzione non e' un geocodificatore migliore: e' stare sulla porta
     di casa e dire «casa è qui». Un punto preso dove sei vale piu' di
     qualunque indirizzo, e da quel momento l'arrivo e' esatto. */
  function segnaCasaQui() {
    var s2 = posizione.leggi();
    if (!s2.pronto) {
      voce.parla('Prima devo sapere dove sei. Aspetta che trovo la posizione, poi dimmelo di nuovo.',
                 { livello: voce.GUIDA, ancheSeUguale: true });
      return;
    }
    casaPunto = { lat: s2.lat, lon: s2.lon };
    try { localStorage.setItem('yourbea2-casa-punto', JSON.stringify(casaPunto)); } catch (e) {}
    diario('CASA segnata qui: ' + s2.lat.toFixed(5) + ',' + s2.lon.toFixed(5) + ' ±' + Math.round(s2.prec || 0) + 'm');
    var preciso = (s2.prec || 999) <= 25;
    voce.parla(preciso
      ? 'Fatto: casa tua è questo punto. Da adesso «portami a casa» ti porta esattamente qui.'
      : 'Ho segnato casa qui, ma il telefono non è sicuro della posizione: se puoi, dimmelo di nuovo quando sei fuori dal portone.',
      { livello: voce.GUIDA, ancheSeUguale: true });
  }

  function aCasa() {
    /* IL PUNTO BATTE L'INDIRIZZO, sempre: l'ha segnato lui stando li', e
       non c'e' geocodificatore che possa fare meglio. */
    if (casaPunto) {
      var s0 = posizione.leggi();
      if (!s0.pronto) { voce.parla('Prima devo sapere dove sei.', { livello: voce.GUIDA, ancheSeUguale: true }); return; }
      var qui0 = { lat: s0.lat, lon: s0.lon, direzione: s0.direzione, direzioneBuona: s0.direzioneBuona };
      var meta0 = { n: 'casa tua', lat: casaPunto.lat, lon: casaPunto.lon };
      diario('A CASA: il punto segnato nella vecchia');
      Promise.all([intorno.strada(qui0.lat, qui0.lon), intorno.percorso(qui0, meta0)]).then(function (r) {
        PERCORSO = r[1];
        riparlo('parte un percorso nuovo');
        dilloSubito(guida.vaiA(meta0, qui0, r[0], r[1]));
      });
      return;
    }
    if (!casa) {
      /* a voce prima di tutto: chi non vede non scrive nel cassetto (7/11) */
      voce.parla('Non so ancora dove abiti. Quando sei sulla porta di casa, dimmi: Yourbea, casa è qui. Me lo segno, e da allora ti ci porto. Se vuoi, la via la puoi anche scrivere nel cassetto.',
                 { livello: voce.GUIDA, ancheSeUguale: true });
      apriCassetto(true);
      var r = el('riga-casa'); r.hidden = false; el('casa-indirizzo').focus();
      return;
    }
    diario('A CASA: ' + casa);
    portamiA(casa, true);
  }

  /* ilPercorsoFra(): «fai il percorso casa medico».
     NON E' «portami a»: qui non si parte da dove sei. Uno lo chiede la
     sera prima, seduto, per sapere quanto è lunga e quante svolte ha; e
     per poterla mandare a un altro. Valhalla sa fare la strada fra due
     punti qualunque, quindi non serve essere lì.
     Il risultato diventa un percorso suo, con un nome: così si può
     seguire quando ci sarà, e mandare su WhatsApp con quello che c'è
     già. */
  function ilPercorsoFra(da, a) {
    voce.parla('Calcolo la strada da ' + da.n + ' a ' + a.n + ', un momento.',
               { livello: voce.GUIDA, ancheSeUguale: true });
    intorno.percorso({ lat: da.lat, lon: da.lon }, { lat: a.lat, lon: a.lon }).then(function (p) {
      if (!p || !p.svolte || !p.svolte.length) {
        voce.parla('Questa strada non sono riuscito a calcolarla. Riprova fra poco.',
                   { livello: voce.GUIDA, ancheSeUguale: true });
        return;
      }
      var nome = da.n + ' – ' + a.n;
      var suo = { nome: nome, punti: p.linea || [], metri: p.metri, quando: Date.now(),
                  segni: p.svolte.map(function (sv) {
                    return { lat: sv.lat, lon: sv.lon, da: 0, n: sv.testo };
                  }) };
      if (miei.aggiungi(suo)) salvaIMiei();
      diario('PERCORSO FRA: ' + nome + ', ' + p.metri + ' m, ' + p.svolte.length + ' svolte');
      /* i passi, non i metri: è la regola 6 della guida, e questi sono i
         passi suoi se ha misurato il passo. */
      voce.parla('Da ' + da.n + ' a ' + a.n + ': ' + laDistanza.passi(p.metri) + ', ' +
                 p.svolte.length + (p.svolte.length === 1 ? ' svolta' : ' svolte') +
                 '. L\'ho tenuta col nome «' + nome + '»: dimmi «segui ' + nome +
                 '» quando sei alla partenza, oppure «manda il percorso» per darla a qualcuno.',
                 { livello: voce.GUIDA, ancheSeUguale: true });
      percorsoDaMandare = suo;
    });
  }

  /* portamiA(): trova la meta e chiede il percorso. Prima fra i luoghi
     nostri, poi fra i servizi, poi fra gli indirizzi — e la citta' detta
     dall'utente vince sempre (il difetto che portava a Cisterna di Latina). */
  /* ---------- I PALAZZETTI ---------- 30/10/2026
     «Devo andare a palla Bianchini» (Latina, 16:07:41): capita, ma la
     ricerca è tornata vuota — «nessun candidato in "palla bianchini"».
     Il posto si chiama PalaBianchini, attaccato, e la dettatura lo
     spezza: «pala», «palla», «la bianchini». È un genere intero di
     posti italiani — Palalottomatica, Paladozza, Palaverde — e un
     geocodificatore non li trova scritti in due parole.
     altriModi() dà le altre scritture da riprovare, una volta sola,
     prima di dire «non l'ho trovato». */
  function altriModi(pulita) {
    var p = String(pulita).toLowerCase().trim();
    var altri = [];
    var m = p.match(/^(?:il |lo |la |al |allo |alla )?(pala|palla|palo|pallo|pali)\s+(.+)$/);
    if (m) {
      altri.push('pala' + m[2].replace(/\s+/g, ''));
      altri.push('palazzetto dello sport ' + m[2]);
      altri.push('palazzetto ' + m[2]);
    }
    /* e il contrario: «palabianchini» detto attaccato dove la mappa lo
       scrive diviso. */
    var a = p.match(/^pala([a-z]{4,})$/);
    if (a) { altri.push('pala ' + a[1]); altri.push('palazzetto ' + a[1]); }
    return altri;
  }

  /* provaInFila(): le altre scritture, una dopo l'altra. La prima che la
     mappa conosce vince; se non la conosce nessuna, si dice la via
     d'uscita una volta sola (non una per tentativo). */
  function provaInFila(elenco, qui, eCasa) {
    if (!elenco.length) { diCheNonLhoTrovato(eCasa); return; }
    var questo = elenco[0];
    intorno.cercaIndirizzo(questo, qui).then(function (cand) {
      var scelto = guida.scegli(cand, guida.cittaNelTesto(questo), qui, questo);
      if (scelto) {
        diario('TROVATO cosi: ' + questo + ' → ' + scelto.nome);
        partiVerso({ n: scelto.nome, lat: scelto.lat, lon: scelto.lon }, qui, eCasa);
        return;
      }
      provaInFila(elenco.slice(1), qui, eCasa);
    }, function () { provaInFila(elenco.slice(1), qui, eCasa); });
  }

  var ultimaCercata = '';
  function diCheNonLhoTrovato(eCasa, tipo) {
    /* UNA FARMACIA NON SI RIPETE «CON LA CITTA'» (06/11/2026): la
       richiesta era chiara, e chiedere la citta' ha fatto prendere come
       meta «siamo in via de Corazzieri» e poi «roma» — e via verso la
       stazione Ostiense, a 6,6 km. Per un tipo di posto si dice solo che
       qui vicino non c'e', e non si apre nessuna attesa. */
    if (tipo && !eCasa) {
      voce.parla('Non trovo ' + (/^[aeiou]/.test(tipo) ? 'un ' : (tipo === 'stazione' || tipo === 'farmacia' || tipo === 'fermata' || tipo === 'metropolitana' ? 'una ' : 'un ')) +
                 tipo + ' qui vicino, entro un chilometro e mezzo.',
                 { livello: voce.GUIDA, ancheSeUguale: true });
      return;
    }
    /* E QUANDO NON LO TROVA, SI DICE LA VIA D'USCITA.
       Provato il 20/10 con l'indirizzo vero di Vince: Photon, a «Via
       dei Corazzieri 47 Latina», risponde «Via dei Marrucini 47» —
       un'altra strada a due chilometri. Adesso quella risposta la
       buttiamo, ed e' giusto; ma «non l'ho trovato» da solo lascia a
       piedi chi non vede. La via d'uscita c'e' e non la sa nessuno:
       mettersi sulla porta e dire «casa è qui». */
    voce.parla(eCasa
      ? 'Questo indirizzo non lo trovo sulla mappa. Facciamo così: quando sei a casa, fermati sulla porta e dimmi «casa è qui». Me lo segno esatto, e da quel momento ti ci porto sempre.'
      /* ---------- E SI DICE CHE SI PUO' CHIEDERE ALTRO ---------- 20/11/2026
         «se chiedo una strada e yourbea risponde che non ha capito,
         potrebbe essere utile: chiedimi qualche altra cosa» —
         «camminata libera, indirizzo vicino, passare a turismo»
         (Vince). Oggi, dopo due indirizzi non trovati, e' rimasta ad
         aspettare una ripetizione: chi non vede non sa che puo'
         cambiare discorso, perche' nessuno glielo dice. Le tre vie
         d'uscita si dicono, cosi' nessuno resta chiuso in una domanda. */
      : "Questo indirizzo non l'ho trovato. Se puoi, ripetimelo con la città. Oppure chiedimi un'altra cosa: camminata libera, un posto qui vicino, i numeri civici e le fermate, o passiamo al turismo.",
      { livello: voce.GUIDA, ancheSeUguale: true });
    /* E SE CHIEDO DI RIPETERLO, DEVO ASCOLTARE LA RISPOSTA. 02/11,
       14:44:39: subito dopo questa frase lui ha detto «Via dei Corazzieri
       47 Roma» (sentito «Via decorazioni 47 Roma») e non e' successo
       NIENTE — nemmeno un «non ho capito». La frase arrivava al comando
       normale, dove un indirizzo senza «portami a» davanti non e' niente,
       e veniva buttata in silenzio. Adesso la domanda lascia l'attesa
       aperta, come «Dimmi dove devi andare»: la frase dopo e' la meta. */
    if (!eCasa) { inAttesaDi = { da: Date.now(), cosa: 'dove-vado' }; }
  }

  var metaInDubbio = null;
  /* quando si è rifatto il percorso l'ultima volta, e di quanto si era
     fuori: servono al ramo del fuori strada, che senza questi rifaceva la
     strada ogni venti secondi (Latina, 30/10). */
  var ultimoRicalcolo = 0, ultimoFuoriMetri = 0;
  /* le parole di un nome dopo il tipo: «la farmacia Corsetti» → [corsetti],
     «la farmacia più vicina» → [] */
  var NON_NOMI = { la:1, il:1, lo:1, le:1, i:1, gli:1, l:1, al:1, alla:1, allo:1, ai:1, alle:1, del:1, della:1,
    dello:1, di:1, da:1, a:1, in:1, piu:1, 'più':1, vicina:1, vicino:1, vicini:1, vicine:1, qui:1, qua:1,
    una:1, un:1, uno:1, lla:1, llo:1, lle:1, dei:1, degli:1, delle:1, dell:1, dal:1, dalla:1, per:1,
    autobus:1, bus:1, tram:1, treno:1, treni:1, ferroviaria:1, ferrovia:1, linea:1, numero:1,
    portami:1, accompagnami:1, metro:1, fermata:1, stazione:1, dove:1, 'c\'è':1, ce:1, e:1, 'è':1 };
  /* le parole che dicono il tipo, non il nome */
  var TIPI_DETTI = { farmacia:1, farmacie:1, polizia:1, carabinieri:1, questura:1, commissariato:1, caserma:1,
    ospedale:1, pronto:1, soccorso:1, yourbea:1, urbea:1, europea:1, ehi:1, okay:1, voglio:1, andare:1,
    devo:1, andiamo:1, cerco:1, trovami:1, subito:1, aiuto:1, primo:1,
    dov:1, dove:1, aperta:1, aperto:1, aperte:1, turno:1, notturna:1, chiama:1, chiamare:1, serve:1,
    bisogno:1, vai:1, vado:1, cerca:1, trova:1, mostrami:1, qualche:1, quale:1, mia:1, mio:1, sto:1,
    male:1, nostra:1, solita:1, solito:1, adesso:1, ora:1, presto:1 };
  /* ---------- IL SUO NOME NON E' IL NOME DELLA FARMACIA ---------- 19/11/2026
     Latina, il quaderno delle 16:20 e delle 16:21:

         SENTITO: Urbe farmacia Perroni
         CERCO farmacia col nome «urbe perroni»: 0 su 15
         PARLA: Non trovo la farmacia urbe perroni qui vicino.

         SENTITO: Urbe portami farmacia corsetti
         CERCO farmacia col nome «urbe corsetti»: 0 su 16
         GUIDA: 2 svolte per Farmacia Perroni      <- quella sbagliata

     Chiamandola per nome — «Urbe», come si fa — il nome restava dentro
     la richiesta e diventava parte di quello che cercava. La seconda
     volta non e' solo un «non trovo»: ha chiesto Corsetti e l'app l'ha
     portato da Perroni.
     Si toglie SOLO se sta davanti: e' li' che uno la chiama. Dentro la
     frase no, perche' nella lista dei nomi ci sono parole vere —
     «europea», «curve», «bea» — e «portami alla farmacia Europea» deve
     restare la farmacia Europea. */
  var NOME_DAVANTI = new RegExp('^\\s*(?:' + NOMI + ')\\b[\\s,.’\']*', 'i');
  function senzaIlNomeDavanti(testo) {
    return String(testo || '').replace(NOME_DAVANTI, '');
  }
  function ilNomeOltreIlTipo(cerca, tipo) {
    return senzaIlNomeDavanti(cerca).toLowerCase().replace(tipo, ' ').split(/[\s,.'’]+/)
      .filter(function (w) { return w.length >= 3 && !NON_NOMI[w] && !TIPI_DETTI[w]; });
  }
  /* ---------- QUANDO NON E' CHIARO, SI CHIEDE ---------- 17/12/2026
     Vince: «rendila piu' elastica possibile: quando un comando non e'
     chiaro lei chiede — ho capito via Vincenzo Gioberti 5? Latina,
     Aprilia od altro».
     Il 16/12 a Latina, senza citta' detta, l'app sceglieva da sola il
     candidato piu' vicino entro trenta chilometri e offriva APRILIA,
     22.443 metri. Le tre Via Vincenzo Gioberti della provincia le
     aveva tutte e tre in mano: non c'era niente da indovinare, c'era
     da chiedere.
     Questa torna le citta' dei candidati che hanno davvero quel nome
     di strada — se sono due o piu', si chiede invece di scegliere. */
  function leCittaPossibili(candidati, testo) {
    var piene = guida.parolePiene(testo);
    var dentro = (candidati || []).filter(function (c) {
      var n = String((c && c.nome) || '').toLowerCase();
      return piene.length ? piene.some(function (w) { return n.indexOf(w) >= 0; }) : false;
    });
    var citta = [];
    dentro.forEach(function (c) {
      var k = String((c && c.citta) || '').trim();
      if (k && citta.indexOf(k) < 0) citta.push(k);
    });
    return { candidati: dentro, citta: citta };
  }

  function portamiA(cosa, eCasa, giaRiprovato) {
    metaInDubbio = null;
    /* CHIEDERE UN POSTO DALLA PORTA E' SCEGLIERE UTILITA' (06/11/2026).
       Alle 08:55:21 «portami alla farmacia più vicina» detto alla porta ha
       fatto partire la ricerca con la porta ancora aperta: poi i tocchi su
       Utilità venivano ignorati perche' l'app stava parlando. Si entra. */
    try {
      if (!el('porta').hidden) {
        diario('PORTA: chiede un posto, entro in Utilità');
        entra('servizi', false, true);
      }
    } catch (e) {}
    var s = posizione.leggi();
    if (!s.pronto) { voce.parla('Prima devo sapere dove sei.', { livello: voce.GUIDA, ancheSeUguale: true }); return; }
    /* alla guida serve anche come sei girato: senza, non può dire
       «continua così» e finirebbe a dire il nord, che a chi cammina non
       dice niente. */
    var qui = { lat: s.lat, lon: s.lon, direzione: s.direzione, direzioneBuona: s.direzioneBuona };
    var parole = guida.cittaNelTesto(cosa);
    /* «n. 47», «numero 47», «civico 47» mandano in confusione il cercatore
       di indirizzi: il 16/10 «via dei Corazzieri n. 47» ha tirato fuori un
       ristorante a undici chilometri. Il numero si tiene, la parola no. */
    var pulita = String(cosa).replace(/\b(?:n\.?|numero|civico)\s*(\d+)/gi, '$1')
                             .replace(/\s+/g, ' ').trim();
    /* ---------- IL CIVICO DETTO A PAROLE ---------- 16/12/2026
       Latina, 15:42:41: «portami in via Vincenzo Gioberti cinque». Il
       riconoscitore i numeri piccoli li scrive a parole, e al cercatore
       di indirizzi «cinque» non dice niente: diventa 5. Si tocca solo
       l'ULTIMA parola, e solo se prima c'e' una parola di strada —
       «via Trenta Aprile» o «piazza Quattro Novembre» restano come
       sono, perche' li' il numero e' il nome. */
    (function () {
      var pz = pulita.split(' ');
      if (pz.length < 3) return;
      if (!/\b(?:via|viale|corso|piazza|piazzale|largo|lungomare|vico|vicolo|strada|salita|traversa)\b/i.test(pulita)) return;
      var n = guida.numeroDaParola(pz[pz.length - 1]);
      if (n === null) return;
      pz[pz.length - 1] = String(n);
      pulita = pz.join(' ');
      diario('CIVICO A PAROLE: ' + n);
    }());
    var cerca = pulita.toLowerCase();
    diario('PORTAMI A: ' + cerca);
    ultimaCercata = pulita;
    voce.parla("Cerco l'indirizzo, un momento.", { livello: voce.GUIDA, ancheSeUguale: true });

    /* 0. UN POSTO SUO. Viene prima di tutto: l'ha segnato lui stando
       davanti alla porta, e non c'è geocodificatore che possa fare
       meglio — è la lezione dei 400 metri del 20/10. */
    var suo0 = posti.trova(cerca);
    if (suo0) {
      diario('PORTAMI A: è un posto suo, ' + suo0.n);
      partiVerso({ n: suo0.n, lat: suo0.lat, lon: suo0.lon }, qui, true);
      return;
    }
    /* 0-bis. QUELLO CHE HA SEGNALATO LUI, O UN ALTRO TESTER.
       17/11/2026, Riga: alle 10:42:51 Vince ha detto «qui c'e' il
       palazzetto dello sport» e l'app ha risposto «Segnato». Poi:
       «portami al palazzo dello sport» — e non lo trovava. I punti dei
       tester entravano nella ricerca solo quando il nome conteneva uno
       dei tredici TIPI («farmacia», «stazione»...): un palazzetto dello
       sport non e' un tipo, e quindi non esisteva.
       Non ha senso: un punto segnato da chi era li' a piedi e' il
       riferimento piu' preciso che abbiamo — e' la lezione dei 400
       metri (20/10). Vale entro tre chilometri, come i luoghi nostri:
       un nome che somiglia a dieci chilometri non e' quello che serve. */
    try {
      /* MA NON PER UN TIPO DI POSTO — controllo del 18/11, prima che la
         usasse in Italia. «Portami alla farmacia» non e' un nome: se un
         tester ha segnato «farmacia Corsetti» a 2,5 km, questo passo la
         sceglierebbe e si fermerebbe qui, davanti alla farmacia vera a
         centocinquanta metri. E' l'errore del 6/11 («la farmacia piu'
         vicina era a 107 km»), rientrato da un'altra porta.
         Per un TIPO ci pensa gia' il cercatore qui sotto, che mette
         insieme i nostri, i punti dei tester col tipo nel nome e quelli
         della mappa, e sceglie il piu' vicino di tutti. Qui si resta ai
         NOMI: «il palazzetto dello sport», «il bar di Mario». */
      var UN_TIPO = /\b(farmaci\w*|commissariat\w*|pronto soccorso|metropolitan\w*|metro|stazion\w*|fermat\w*|supermercat\w*|bagn[oi]|bancomat|ufficio postale|bar|ristorant\w*)\b/i;
      var VICINO_TESTER = 3000;
      var loro0 = null, dLoro = Infinity;
      (UN_TIPO.test(cerca) ? [] : dagliAltri.qui(qui.lat, qui.lon, VICINO_TESTER)).forEach(function (x) {
        var n = String((x && (x.n || x.nome)) || '');
        if (!n || !x.lat || /\bnon\b/i.test(n)) return;
        if (n.toLowerCase().indexOf(cerca) < 0 && !posti.somiglia(n, cerca)) return;
        var d = posizione.dist(qui.lat, qui.lon, x.lat, x.lon);
        if (d < dLoro) { dLoro = d; loro0 = { n: n, lat: x.lat, lon: x.lon }; }
      });
      if (loro0) {
        diario('PORTAMI A: l\'ha segnalato un tester, ' + loro0.n +
               ' a ' + Math.round(dLoro) + ' m');
        partiVerso(loro0, qui, true);
        return;
      }
    } catch (e) {}

    // 1. un luogo nostro col nome che somiglia — ma VICINO
    /* 06/11/2026, via dei Corazzieri: «la farmacia più vicina» era a 107
       km. Fra i nostri 950 luoghi c'e' qualcosa che si chiama «Farmacia...»
       lontano, e il nome bastava: la farmacia di via Laurentina, a 300
       metri, non veniva nemmeno cercata. Un luogo nostro vale solo entro
       tre chilometri; oltre si cerca sulla mappa intorno a te. */
    var VICINO_NOSTRO = 3000;
    var mio = null, dmin = Infinity;
    LUOGHI.forEach(function (p) {
      if (p.n.toLowerCase().indexOf(cerca) < 0) return;
      var d = posizione.dist(qui.lat, qui.lon, p.lat, p.lon);
      if (d < dmin) { dmin = d; mio = p; }
    });
    if (mio && dmin > VICINO_NOSTRO) {
      diario('PORTAMI A: «' + mio.n + '» è nostro ma a ' + Math.round(dmin / 1000) + ' km, cerco qui intorno');
      mio = null;
    }
    if (mio) { partiVerso({ n: mio.n, lat: mio.lat, lon: mio.lon }, qui); return; }

    // 2. un servizio (farmacia, commissariato, fermata...)
    /* LA METRO E LE STAZIONI mancavano, e sono la cosa che si chiede di
       piu' in citta'. Vince, 21/10: «ho detto sia portami alla stazione
       Laurentina sia portami alla stazione metro piu' vicina», e l'app non
       ha fatto niente. */
    var tipo = ['farmacia', 'commissariato', 'pronto soccorso', 'metropolitana', 'metro',
                'stazione', 'fermata', 'supermercato', 'bagno', 'bancomat',
                'ufficio postale', 'bar', 'ristorante']
      .find(function (x) { return cerca.indexOf(x) >= 0; });
    var detto = tipo;
    /* «metro» e «metropolitana» sono la stessa cosa per il cercatore */
    if (tipo === 'metro') tipo = 'metropolitana';
    var cercatore = tipo ? intorno.cercaServizio(tipo, qui) : intorno.cercaIndirizzo(pulita, qui);
    cercatore.then(function (candidati) {
      /* E QUELLI CHE SAPPIAMO GIA' (06/11/2026). La mappa pubblica non ha
         tutte le farmacie: quella che Vince ha all'angolo con via
         Laurentina non c'e'. Per un tipo di posto si aggiungono i nostri
         negozi del quadretto e i posti segnati dai tester col tipo nel
         nome: vince comunque il piu' vicino. */
      if (tipo) {
        var giaNostri = [];
        try {
          (NOSTRI || []).forEach(function (x) {
            if (x && x.t === tipo && x.lat) giaNostri.push({ nome: x.n, citta: '', frazione: '', provincia: '', regione: '', lat: x.lat, lon: x.lon });
          });
          dagliAltri.qui(qui.lat, qui.lon, 1500).forEach(function (x) {
            var n = String((x && (x.n || x.nome)) || '');
            if (x && x.lat && n.toLowerCase().indexOf(tipo) >= 0 && !/\bnon\b/i.test(n)) {
              giaNostri.push({ nome: n, citta: '', frazione: '', provincia: '', regione: '', lat: x.lat, lon: x.lon });
            }
          });
        } catch (e) {}
        if (giaNostri.length) diario('CERCO ' + tipo + ': anche ' + giaNostri.length + ' dei nostri');
        candidati = (candidati || []).concat(giaNostri);
      }
      /* «FARMACIA» NON E' UNA CITTA' — 06/11/2026, via dei Corazzieri.
         cittaNelTesto() prende le ultime parole della frase come comune:
         per «farmacia» il comune diventava «farmacia», e le tre farmacie
         trovate (Corsetti a 600 m, Fonte Ostiense, Ghetaldi) si buttavano
         tutte perche' «non erano nella citta' Farmacia». Lo stesso per
         metro e stazione. Quando si cerca un TIPO di posto, la citta' non
         si guarda: il cercatore cerca gia' solo intorno a te. */
      /* «FARMACIA CORSETTI» NON E' «LA FARMACIA PIU' VICINA» — 06/11/2026,
         17:02. Vince ha chiesto la Corsetti e l'app l'ha portato alla
         Perrone: del nome si guardava solo il tipo. Se oltre al tipo c'e'
         un nome, si tengono solo i posti che lo hanno; se nessuno ce l'ha,
         lo si dice e si propone il piu' vicino di quel tipo. */
      var nomeDato = tipo ? ilNomeOltreIlTipo(cerca, detto || tipo) : [];
      if (nomeDato.length) {
        var col = (candidati || []).filter(function (x) {
          var n = String(x && x.nome || '').toLowerCase();
          return nomeDato.every(function (w) { return n.indexOf(w) >= 0; });
        });
        diario('CERCO ' + tipo + ' col nome «' + nomeDato.join(' ') + '»: ' + col.length + ' su ' + (candidati || []).length);
        if (col.length) candidati = col;
        else voce.parla(/^(?:farmacia|stazione|fermata|metropolitana)$/.test(tipo)
                          ? 'Non trovo la ' + tipo + ' ' + nomeDato.join(' ') + ' qui vicino. Ti porto alla ' + tipo + ' più vicina.'
                          : 'Non trovo ' + nomeDato.join(' ') + ' qui vicino. Ti porto al ' + tipo + ' più vicino.',
                        { livello: voce.GUIDA, ancheSeUguale: true });
      }
      /* PRIMA DI SCEGLIERE DA SOLA: se la citta' non l'ha detta e la
         stessa via sta in piu' comuni, si chiede quale. Vedi
         leCittaPossibili() qui sopra. */
      if (!tipo && !parole.length && !eCasa) {
        var amb = leCittaPossibili(candidati, pulita);
        if (amb.citta.length >= 2) {
          var elenco = amb.citta.slice(0, 3).join(', ');
          diario('QUALE CITTA: ' + amb.citta.join(' / '));
          inAttesaDi = { da: Date.now(), cosa: 'quale-citta', cerca: pulita, elenco: amb.candidati };
          voce.parla('Ho capito ' + pulita + '. È a ' + elenco + ', o in un\'altra città?',
                     { livello: voce.GUIDA, ancheSeUguale: true });
          return;
        }
      }
      var scelto = guida.scegli(candidati, tipo ? [] : parole, qui, tipo ? '' : pulita);
      if (!scelto && !giaRiprovato && !tipo) {
        /* un'altra scrittura dello stesso posto, prima di arrendersi
           (vedi altriModi(): i palazzetti). */
        var ancora = altriModi(pulita);
        if (ancora.length) {
          diario('RIPROVO: ' + ancora.join(' / '));
          provaInFila(ancora, qui, eCasa);
          return;
        }
      }
      if (!scelto) { diCheNonLhoTrovato(eCasa, tipo); return; }
      /* SI DICE CHE E' APPROSSIMATO, invece di far finta di niente.
         «Via dei Corazzieri 47, Roma»: il civico 47 in OpenStreetMap non
         c'e' — verificato con Photon e con Nominatim — e la via arriva a
         tre pezzi distanti mezzo chilometro. Adesso puntiamo al mezzo, ma
         l'errore resta: tacerlo vuol dire far camminare uno che non vede
         fino a un punto sbagliato e poi dirgli di tornare indietro. Lo si
         dice prima, e si dice come risolverlo per sempre. */
      /* ---------- IL CIVICO CHE NON C'E' ---------- 17/12/2026
         Vince: «il 5 non c'e', posso portarti al 7 o al 12?».
         Se ha detto un numero e il candidato e' la STRADA, si guarda in
         OpenStreetMap quali numeri ha davvero quella via:
          - c'e' il suo        → si va esatti li', non a meta' strada;
          - ce ne sono altri   → si chiede, coi due piu' vicini al suo;
          - non ce n'e' manco  → resta la frase di prima (meta' strada).
         I numeri li prende parti/intorno.js: civiciDellaVia(). */
      var nChiesto = (function () {
        var m = String(pulita).match(/\b(\d{1,4})\s*$/);
        return m ? parseInt(m[1], 10) : 0;
      }());
      if (nChiesto && scelto.strada && !eCasa && !giaRiprovato) {
        var viaSola = String(scelto.nome).split(',')[0];
        intorno.civiciDellaVia(viaSola, scelto.lat, scelto.lon).then(function (civici) {
          diario('CIVICI DI ' + viaSola + ': ' + civici.length);
          var suo = civici.filter(function (c) { return c.n === nChiesto; })[0];
          if (suo) {
            diario('CIVICO ' + nChiesto + ': c\'e, ci vado esatto');
            partiVerso({ n: viaSola + ' ' + suo.scritto + (scelto.citta ? ', ' + scelto.citta : ''),
                         lat: suo.lat, lon: suo.lon }, qui, eCasa);
            return;
          }
          if (civici.length) {
            /* i due piu' vicini al numero chiesto, uno sotto e uno sopra
               quando ci sono: «posso portarti al 7 o al 12». */
            var sotto = null, sopra = null;
            civici.forEach(function (c) {
              if (c.n < nChiesto && (!sotto || c.n > sotto.n)) sotto = c;
              if (c.n > nChiesto && (!sopra || c.n < sopra.n)) sopra = c;
            });
            var due = [sotto, sopra].filter(Boolean);
            if (!due.length) due = civici.slice(0, 2);
            diario('CIVICO ' + nChiesto + ': non c\'e, offro ' + due.map(function (c) { return c.n; }).join(' / '));
            inAttesaDi = { da: Date.now(), cosa: 'quale-civico', via: viaSola,
                           citta: scelto.citta || '', due: due };
            voce.parla('Il numero ' + nChiesto + ' in ' + viaSola + ' la mappa non ce l\'ha. ' +
                       (due.length > 1
                         ? 'Posso portarti al ' + due[0].scritto + ' o al ' + due[1].scritto + ': quale?'
                         : 'Posso portarti al ' + due[0].scritto + ': ti va bene?'),
                       { livello: voce.GUIDA, ancheSeUguale: true });
            return;
          }
          /* nessun civico in tutta la via: come prima */
          alMezzoDellaVia(scelto, eCasa, qui, parole);
        });
        return;
      }
      /* il seguito sta in alMezzoDellaVia(), qui sotto: lo chiama anche
         il ramo dei civici quando la via non ne ha nessuno. */
      alMezzoDellaVia(scelto, eCasa, qui, parole);
    });

    function alMezzoDellaVia(scelto, eCasa, qui, parole) {
      if (scelto.aPezzi && scelto.incerto > 120) {
          var comeRisolvere = eCasa
            ? ' Quando ci sei, fermati sulla porta e dimmi «casa è qui»: me lo segno esatto e non succede più.'
            : '';
          /* ---------- NIENTE «POSSO SBAGLIARE DI CENTO METRI» ---------- 10/12/2026
             Vince: «ma non può dire che può sbagliare di 100 metri».
             Il numero non serve a chi non vede: non può correggerlo con
             un'occhiata, e sentirselo dire prima di partire toglie
             fiducia senza dargli niente in mano. Quello che gli serve lo
             dice la frase da sé — la mappa non ha i civici, ti porto a
             metà strada — e, per casa, come farlo smettere per sempre.
             Il mezzo della via resta (è la correzione dei 400 metri del
             20/10): cambia solo quello che si dice. */
          voce.parla('Attento: di questa via la mappa non ha i numeri civici, quindi ti porto a metà strada.' + comeRisolvere,
                     { livello: voce.GUIDA, ancheSeUguale: true });
        }
        /* il nome che arriva dal cercatore spesso contiene gia' la citta'
           («Via Vincenzo Gioberti, Latina»): aggiungerla di nuovo faceva dire
           «Latina, Latina» */
        var nome = scelto.nome;
        if (scelto.citta && parole.length && nome.toLowerCase().indexOf(scelto.citta.toLowerCase()) < 0) {
          nome += ', ' + scelto.citta;
        }
        /* IL PARACADUTE. Se l'unico posto trovato è lontanissimo e nessuno ha
           nominato un'altra città, quasi sempre è l'indirizzo sbagliato: si
           chiede, non ci si incammina per undici chilometri a piedi. */
        var quanto = posizione.dist(qui.lat, qui.lon, scelto.lat, scelto.lon);
        /* per CASA TUA non si chiede: l'indirizzo l'hai dato tu, e che sia
           lontano è normale — il 16/10, da Trastevere, l'app ha chiesto
           conferma per via dei Corazzieri a 5,6 chilometri, che era
           esattamente casa sua. */
        if (quanto > 3000 && !parole.length && !eCasa) {
          diario('LONTANO: ' + nome + ' a ' + Math.round(quanto) + ' m, chiedo');
          metaInDubbio = { n: nome, lat: scelto.lat, lon: scelto.lon };
          voce.parla('Il più vicino che trovo è ' + nome + ', a ' + (Math.round(quanto / 100) / 10) +
                     ' chilometri. Se è quello, dimmi: sì. Se no, ripeti l\'indirizzo con la città.',
                     { livello: voce.GUIDA, ancheSeUguale: true });
          return;
        }
        partiVerso({ n: nome, lat: scelto.lat, lon: scelto.lon }, qui, eCasa);
    }
  }
  /* NESSUNO CAMMINA CENTOVENTI CHILOMETRI. Latina, 30/10, 16:05:44:
     l'app ha annunciato «Per arrivare a Farmacia Del Prete: a 122,9
     chilometri a piedi, 110 svolte» con la voce di sempre, come fosse
     dietro l'angolo, e si è messa a guidarlo. Il paracadute che c'era
     guarda la distanza IN LINEA D'ARIA del posto scelto: la farmacia era
     vicina in linea d'aria e il percorso a piedi girava per 122 km.
     Qui si guarda il percorso VERO, quello che dovrebbe camminare.
     Oltre venti chilometri non si parte: si dice quanto è e si chiede.
     Per casa tua non si chiede — casa è dove sta, lontana o no (dal
     centro di Latina sono 58 km, ed è giusto così). */
  var LONTANO_A_PIEDI = 20000;
  function partiVerso(m, qui, eCasa) {
    Promise.all([intorno.strada(qui.lat, qui.lon), intorno.percorso(qui, m)]).then(function (r) {
      var p = r[1];
      if (!eCasa && p && p.metri > LONTANO_A_PIEDI) {
        diario('TROPPO LONTANO A PIEDI: ' + m.n + ', ' + p.metri + ' m, chiedo');
        metaInDubbio = { n: m.n, lat: m.lat, lon: m.lon };
        voce.parla('Il più vicino che trovo è ' + m.n + ', ma a piedi sono ' +
                   Math.round(p.metri / 1000) + ' chilometri. Se è davvero quello, dimmi: sì. ' +
                   'Se no, ripetimelo con la città, o dimmi un altro posto.',
                   { livello: voce.GUIDA, ancheSeUguale: true });
        return;
      }
      PERCORSO = p;                          // la mappa ci disegna la strada
      /* percorso nuovo: il conto dei ricalcoli riparte da zero */
      ultimoRicalcolo = 0; ultimoFuoriMetri = 0;
      riparlo('parte un percorso nuovo');
      dilloSubito(guida.vaiA(m, qui, r[0], p));
    });
  }

  function clipDi(d) {
    // i nomi dei file incisi con Alice; se una manca o è lenta, il motore
    // passa alla voce di sistema da sé — senza silenzio
    try { return clip.per(d); } catch (e) { return null; }
  }

  /* staAspettando(): l'app ha fatto una domanda e aspetta.
     Dario, provandola a Napoli: «mi chiede il nome, ma non mi dà il tempo di
     darlo: comincia subito a parlare di quello che c'è intorno a me».
     Il difetto l'ho fatto io stamattina mettendo la domanda del nome: la
     domanda parte, e insieme partono la posizione e tutto quello che ne
     segue — i passaggi, la scena, i cenni — che si mettono in fila dietro e
     arrivano addosso a chi sta rispondendo.
     La regola che mancava: QUANDO L'APP CHIEDE UNA COSA, ASPETTA. Niente di
     ambientale si dice finché non ha una risposta — tranne l'emergenza, che
     passa sempre. E l'attesa ha una vita: se nessuno risponde entro mezzo
     minuto l'app non resta muta per sempre, riprende a raccontare. */
  /* CHIUDERE A VOCE, e solo quando lo si intende davvero. La frase deve
     ESSERE il comando: «chiudi», «chiudi l'app», «esci», «buonanotte».
     «Chiudi il microfono» e «chiudi la finestra» non chiudono niente. */
  /* ============================================================
     COME SI CHIUDE, DETTO COME LO DICE UNA PERSONA
     «Quando sono arrivato a casa ho detto: Yourbea basta, siamo arrivati
     a casa — e non sono riuscito a chiuderla. Mi ha detto: non ho
     capito» (Vince, 25/10).
     La regola era che la frase dovesse ESSERE il comando, parola per
     parola, e nasceva da un motivo giusto: «chiudi il microfono» e
     «chiudi la finestra» non devono spegnere l'app. Ma nessuno parla
     cosi' arrivando a casa.
     Adesso: la frase puo' avere il nome dell'app e una coda («siamo
     arrivati a casa»), e valgono anche i modi veri di dire che hai
     finito. Quello che NON chiude resta fuori: il microfono, la
     finestra, la musica, la voce.
     ============================================================ */
  var NON_CHIUDE = /\b(microfono|finestra|musica|radio|voce|tappeto|schermo|mappa|cassetto|porta|sportello|occhi)\b/;
  /* IL NOME COME LO SENTE IL TELEFONO. Il 26/10 Vince ha provato due
     volte a chiudere e il riconoscitore ha scritto «Ok Urbe fermati» e
     «Curve affermati»: il nome non arriva quasi mai intero, e davanti
     c'e' un «ok» che la regola non prevedeva. Due tentativi, zero
     chiusure — e la terza volta che succede. */
  /* IL NOME IN UN POSTO SOLO — 4/11/2026. Era scritto due volte, qui e
     nel filtro «non era per me» piu' sotto: due elenchi che devono
     restare uguali si scollano al primo ritocco, ed e' gia' successo coi
     gradini. Adesso c'e' NOMI, e si allunga in un punto.
     «EUROPEA» E' LA STORPIATURA DI OGGI. 4/11, in macchina: «Europea
     stop» (13:54:09), «Europea» (13:54:20), «Europea fermati»
     (13:54:25). Tre tentativi su quattro, e nessuno ha chiuso l'app:
     il nome non era in lista. Contate tutte le storpiature nei quaderni
     fino a oggi: bea 4, urbe 3, europea 3, rube 2, eubea 2, curve 1. */
  /* NOMI: la lista sta piu' in alto, accanto al vigile del turno */
  /* E DAVANTI AL NOME CI PUO' STARE UNA PAROLINA. Il quarto tentativo
     di oggi era «Di Urbe fermati» (13:54:04): il nome c'era, buono, ma
     la regola lo voleva all'inizio della frase e quel «di» — che e'
     l'apostrofo di «d'Yourbea» sentito dal riconoscitore — la faceva
     cadere. */
  var SI_RIVOLGE_A_ME = '(?:(?:ok|okay|ehi|hey|ei|senti|scusa|ciao|di)[, ]+)?' +
  /* «BEA» E' IL MODO IN CUI IL NOME ARRIVA PIU' SPESSO.
     30/10, 10:21:29: Vince ha detto «Yourbea, fermati» e la dettatura
     ha scritto «Bea fermati» — mangiata la prima meta' del nome. Non ha
     spento, e lui ha dovuto chiuderla a mano 49 secondi dopo.
     Contate tutte le volte che il nome e' arrivato storpiato nei diari
     di questi giorni: 6, e QUATTRO sono «Bea». «Urbe» e «Curve», che il
     26/10 avevamo messo in lista, una ciascuna. Quello che capita piu'
     spesso era l'unico che mancava. */
  /* E AL 30/10 SERA SE NE AGGIUNGONO DUE, dal quaderno di Latina:
     «Eubea fermati» (16:12:38) e «Rube qui c'è una pompa di benzina»
     (16:02:57). Il primo non ha chiuso l'app; la segnalazione del secondo
     è andata perduta — Vince l'ha dovuta ripetere 29 secondi dopo, senza
     chiamarla per nome. Contati tutti i modi nei quaderni: bea 4, urbe 2,
     rube 2, eubea 1, curve 1. Sono SETTE scritture per un nome. */
                        '(?:(?:' + NOMI + ')[, ]+)?';
  var CHIUDI_TUTTO = new RegExp(
    '^(?:' +
    /* il nome, davanti o dietro: «yourbea basta», «basta yourbea» */
    SI_RIVOLGE_A_ME +
    '(?:' +
      /* «affermati» e' «fermati» con la a attaccata dal riconoscitore */
      /* «stop» c'e' dal 4/11: «Europea stop». Da sola resta esclusa
         (l'elenco SOLE piu' sotto), col nome davanti chiude. */
      /* ---------- «FERMATI» NON CHIUDE PIU' ---------- 17/12/2026
         Latina, 16/12, 15:56:04: «Bea fermati» → «Chiudo. A presto.» e
         spegneva tutto. Vince voleva dirle di stare zitta, e si e'
         ritrovato l'app chiusa in mezzo alla strada: e' il «si e'
         spenta» del suo racconto.
         Il 28/10 «fermati» l'avevo messo QUI apposta, perche' allora
         diceva «non mi ha fatto chiudere l'app vocalmente»: ma per
         chiudere restano chiudi, spegniti, esci, arrivederci, ho
         finito, siamo arrivati, e «basta yourbea». «Fermati» torna a
         voler dire quello che vuol dire — smetti di parlare — e lascia
         il percorso dicendolo (il ramo del silenzio, piu' sotto). */
      '(?:chiudi|chiudete|chiudiamo|chiuditi|spegni|spegniti|spegnila|ferma tutto|smetti|basta|stop|finito|ho finito|abbiamo finito)' +
      '(?:\\s+(?:l[ae]?\\s*|il\\s+|la\\s+)?(?:app|applicazione|yourbea|tutto|adesso|cosi|qui))?' +
    '|esci|arrivederci|buonanotte|buona notte|ciao yourbea|addio|ti saluto|a domani|a dopo' +
    '|(?:siamo|sono)\\s+(?:arrivat[oi]|a casa|tornat[oi])' +
    ')' +
    /* e una coda qualunque, purche' non nomini una cosa che non si chiude:
       «basta, siamo arrivati a casa», «chiudi che sono arrivato» */
    '(?:[,.!]?\\s+.{0,40})?' +
    '[,.!]?)$');
  var ATTESA_VIVE = 30000;
  /* SI OBBEDISCE SOLO A CHI CHIAMA «YOURBEA» — 05/11/2026, decisione di
     Vince dopo «devi andare a firmare in questura» diventato un percorso.
     Le regole e le prove stanno in parti/ilNome.js: qui solo da dove si
     sa se sei alla porta, se lei aspetta una risposta, se hai toccato. */
  var ilNome = IlNome({ nomi: NOMI, diario: diario });
  /* YOURBEA 2.0: ogni frase sentita, da qualunque strada (guscio, browser,
     Tocca e parla), passa dal vigile del turno — una sola regola per
     l'eco e per il nome (regole 3 e 5, approvate il 7/11). */
  function perIlTurno(testo) {
    var allaPorta = false;
    try { allaPorta = !el('porta').hidden; } catch (e) {}
    if (Date.now() < alLaBoccaFino) turno.boccaVicina();
    if (typeof toccaEParla !== 'undefined' && toccaEParla && toccaEParla.staAscoltando()) turno.tocco();
    var r = turno.consegna(testo, { allaPorta: allaPorta, aspetta: staAspettando() });
    /* la domanda della porta ripetuta lunga resta un'eco anche per ilNome */
    if (r !== null && allaPorta) r = ilNome.filtra(r, statoDelNome());
    return r;
  }
  function statoDelNome() {
    var allaPorta = false;
    try { allaPorta = !el('porta').hidden; } catch (e) {}
    return {
      allaPorta: allaPorta,
      aspetta: staAspettando(),
      toccato: Date.now() < alLaBoccaFino ||
               !!(typeof toccaEParla !== 'undefined' && toccaEParla && toccaEParla.staAscoltando())
    };
  }

  /* ============================================================
     CHE COSA VUOI SENTIRE
     Dario, provandola a Napoli: «Turismo mi dà comunque troppe informazioni:
     mi dà i ristoranti, mi dà i monumenti, mi dà le vie, mi dice se c'è il
     semaforo. È troppo. Deve esserci un comando per selezionare io cosa
     voglio: deve essere facilmente accessibile, che io dico solo monumenti».
     Ha ragione, e non e' in contrasto con l'altra richiesta — «un non
     vedente non deve sentirsi solo»: sono due persone diverse con due
     bisogni diversi, e la differenza la decide chi ascolta, non noi.
     Si dice a voce («solo monumenti», «dimmi tutto») o col tasto nel
     cassetto. Quello che serve a camminare — svolte, arrivi, emergenza —
     non si spegne mai: quello non e' informazione in piu', e' la strada. */
  var soloMonumenti = false;
  try { soloMonumenti = localStorage.getItem('yourbea2-solo-monumenti') === 'si'; } catch (e) {}

  /* ---------- ARRIVATO VUOL DIRE FINITO ---------- 31/10/2026
     «Continua a non chiudersi», e alla domanda se fosse la voce che va
     avanti dopo essere arrivato: «sì, quello». Il quaderno di stamattina
     gli dà ragione: alle 08:32:01 «Sei arrivato: casa tua, proprio
     davanti a te», e poi l'app ha parlato altre SEI volte, fino alle
     08:38:26 — la fermata Corazzieri, un attraversamento, «stai
     percorrendo Via dei Corazzieri», i supermercati. Era a casa, con la
     macchina parcheggiata, e lei continuava a descrivergli la strada.
     La regola che aveva dettato il 30/10 e' questa: «se c'è un percorso
     deve guidare verso l'obiettivo, se invece è una passeggiata allora
     descrive». Finito il percorso, l'app non si rimette a passeggiare da
     sola: tace. Restano solo le due cose che non sono informazione —
     quello che chiede lui, e dove mette i piedi. Si risveglia al primo
     comando, o quando parte un altro percorso. */
  var arrivatoETaccio = false;
  function riparlo(perche) {
    if (!arrivatoETaccio) return;
    arrivatoETaccio = false;
    diario('RIPARLO dopo l\'arrivo: ' + perche);
  }

  var SEMPRE = { svolta: 1, preavviso: 1, prossima: 1, arrivato: 1, fuori: 1, parto: 1,
                 manca: 1, tappa: 1, finita: 1, lascio: 1, elenco: 1, avvisa: 1,
                 chiama: 1, 'chiama-contatto': 1, furto: 1, scelte: 1, 'chi-e': 1,
                 'niente-contatto': 1, 'non-capito': 1, niente: 1, dove: 1, strada: 1 };

  function daDire(d) {
    if (!soloMonumenti) return true;
    /* GLI AVVISI NON SI SPENGONO MAI. «Importanti sono gli avvisi» (Vince,
       19/10). Chi dice «solo monumenti» chiede meno chiacchiere, non meno
       sicurezza: scalini, paletti e attraversamenti passano comunque. */
    if (d.avviso) return true;
    if (d.livello === 'emergenza' || SEMPRE[d.tipo]) return true;
    /* un monumento e' un luogo (k da 1 in su), non un servizio: la regola e'
       la stessa di parti/racconto.js, e non cambia qui */
    if (d.luogo && (d.luogo.k === undefined || d.luogo.k >= 1)) return true;
    if (d.tipo === 'scheda' || d.tipo === 'cosa-vedere' || d.tipo === 'approfondimento') return true;
    return false;
  }

  /* IL RESPIRO: «è troppo frenetico» (Dario). Quello che si dice per
     raccontare il posto — passaggi, scena, lati, cenni — aspetta qualche
     secondo dall'ultima volta. Non vale per la strada e per l'emergenza. */
  var RESPIRO = 8000;
  var ultimoAmbiente = 0;
  var AMBIENTE = { passaggio: 1, scena: 1, lati: 1, cenno: 1, superato: 1, incrocio: 1 };
  function staAspettando() {
    return !!(inAttesaDi && inAttesaDi.da && Date.now() - inAttesaDi.da < ATTESA_VIVE);
  }

  function dillo(d) {
    if (!d) return;
    if (!hoLaParola) return;
    /* ============================================================
       MENTRE LA RADIO PARLA: POCO, MA NON NIENTE
       «Se la radio parla l'app sta in silenzio… oppure può dire
       un'informazione utile, ma poco, per far capire che è ancora lì»
       (Vince, 21/10). La seconda frase è la più importante, e nasce da
       quello che gli è successo: l'app è ammutolita e lui ha pensato che
       fosse uscita — infatti era sospesa davvero.
       Il silenzio totale, a chi non vede, non dice «sto rispettando la
       tua radio»: dice «non ci sono più». Quindi:
       - GLI AVVISI passano sempre. Un attraversamento o uno scalino non
         sono informazione, sono dove metti i piedi: la radio non li
         rimanda.
       - UNA COSA OGNI TRE MINUTI passa lo stesso — la strada in cui sei
         entrato, la fermata che arriva — e basta quella per sapere che
         c'è ancora.
       - IL RESTO tace, e tornerà quando la radio finisce. */
    if (altraRadio && d.livello !== 'emergenza' && !d.chiesto) {
      var SEGNO_DI_VITA = 180000;
      var vale = d.avviso || d.tipo === 'strada' || d.tipo === 'fermata' ||
                 d.tipo === 'svolta' || d.tipo === 'preavviso' || d.tipo === 'arrivato';
      if (!vale) { diario('RADIO: taccio ' + d.tipo); return; }
      if (!d.avviso && Date.now() - ultimoSegnoDiVita < SEGNO_DI_VITA) {
        diario('RADIO: taccio ' + d.tipo + ' (già detto qualcosa da poco)');
        return;
      }
      if (!d.avviso) ultimoSegnoDiVita = Date.now();
    }
    /* REGOLA 6 di Yourbea 2.0 (Vince, 7/11): mentre aspetta una risposta,
       le cose urgenti del percorso si dicono lo stesso — uno scalino, un
       attraversamento, la svolta. Prima taceva tutto per trenta secondi. */
    var urgente = d.livello === 'emergenza' || d.avviso ||
                  d.tipo === 'svolta' || d.tipo === 'preavviso' || d.tipo === 'arrivato' ||
                  d.tipo === 'parto' || d.tipo === 'manca';
    if (staAspettando() && !urgente) {
      diario('ZITTO: sto aspettando una risposta (' + inAttesaDi.cosa + ')');
      return;
    }
    if (arrivatoETaccio && d.livello !== 'emergenza' && !d.chiesto && !d.avviso) {
      diario('ARRIVATO: taccio ' + d.tipo);
      return;
    }
    /* LA REGOLA: a chi serve questa cosa, e regge il movimento?
       Una cosa CHIESTA non si filtra mai: il confine serve a non riempire
       di roba chi non l'ha chiesta, non a negargliela se la chiede. */
    var qui0 = posizione.leggi();
    /* LA PRECISIONE, e perché è una regola e non una cautela.
       «Se dico così a un non vedente, lui non continua dritto: va a
       destra» (Vince, 21/10, alla Laurentina, col telefono che dava ±653
       metri mentre l'app diceva «a destra, a 130 metri, la stazione»).
       A chi vede una parte sbagliata è un'imprecisione da correggere con
       un'occhiata. A chi non vede è un ORDINE, e lo esegue. */
    var preciso = !(qui0.prec > 50);
    /* e un «passaggio» va guardato per quello che e': l'avviso dove
       metti i piedi, la fermata, o il negozio accanto a cui passi. */
    var cheCosa = d.avviso ? 'avviso' : d.tipo;
    if (cheCosa === 'passaggio') {
      var cosEra = (d.cosa && d.cosa.cosa) ? String(d.cosa.cosa) : '';
      if (!/fermata|stazione|metropolitana/i.test(cosEra)) cheCosa = 'passante';
    }
    if (!aChiServe.serve(cheCosa, modo,
                         { aPiedi: qui0.aPiedi !== false, preciso: preciso, chiesto: !!d.chiesto })) {
      diario('REGOLA: ' + cheCosa + ' non va in ' + modo +
             (qui0.aPiedi === false ? ' (non a piedi)' : '') +
             (!preciso ? ' (±' + Math.round(qui0.prec) + ' m)' : ''));
      return;
    }
    if (!daDire(d)) { diario('solo monumenti: salto ' + d.tipo); return; }
    /* IL RESPIRO SI MISURA SUL PARLATO, non sulle decisioni.
       Provando il Turismo a piazza Navona (20/10): il respiro scattava
       regolarmente — il quaderno è pieno di «RESPIRO: cenno aspetta» — e
       nonostante questo uscivano «Fontana dei Quattro Fiumi», «Palazzo
       Giustiniani» e «Basilica di Sant'Agostino» in sette secondi. Perché
       il respiro distanziava il momento in cui una frase veniva ACCETTATA,
       e quelle accettate si mettevano in coda dietro a una frase lunga,
       per poi uscire tutte attaccate quando quella finiva.
       Chi ascolta non sente le decisioni, sente le voci. Quindi: una cosa
       ambientale non si mette MAI in coda dietro a qualcos'altro. O c'è
       posto adesso, o si lascia perdere — tanto camminando se ne
       presenta un'altra fra poco. */
    if (AMBIENTE[d.tipo] && !d.avviso && d.livello !== 'emergenza') {
      /* ---------- E IL POSTO TORNA LIBERO ---------- 03/12/2026
         Taranto: quattro posti col nome passati a 2-11 metri, «Stai
         passando» mai uscito, e ventitre' frasi di attraversamento al
         loro posto. Due delle quattro sono finite proprio qui sotto.
         La frase si butta ancora — in coda non ci va — ma il posto non
         si segna piu' come detto: se fra due secondi lei tace e tu ci
         sei ancora accanto, si dice. Vale solo per `passaggio`: gli
         altri ambientali (la scena, i cenni) hanno memorie loro. */
      if (Date.now() - ultimoAmbiente < RESPIRO) {
        diario('RESPIRO: ' + d.tipo + ' aspetta');
        if (d.tipo === 'passaggio') passaggi.scordati(d);
        return;
      }
      if (voce.staParlando()) {
        diario('RESPIRO: sta già parlando, lascio perdere ' + d.tipo);
        if (d.tipo === 'passaggio') passaggi.scordati(d);
        return;
      }
    }
    if (AMBIENTE[d.tipo]) ultimoAmbiente = Date.now();
    ultimaParola = Date.now();
    laStradaVienePrima(d);
    var liv = d.livello === 'guida' ? voce.GUIDA : (d.livello === 'emergenza' ? voce.EMERGENZA : voce.CENNO);
    /* LE PAROLE INTORNO. Solo cenni, scene e passaggi: modi.veste() lascia
       perdere da sé tutto il resto. I fatti e il loro ordine non cambiano,
       quindi le clip incise restano allineate — e la clip, se c'è, la dice
       per intero lei: l'attacco va solo sul testo della voce di sistema. */
    segnaDetto(d.tipo, d.testo);
    var detto = modi.veste(d.tipo, d.testo);
    /* ---------- LE INDICAZIONI NON SI ACCUMULANO ---------- 30/10/2026
       Di una guida serve l'ULTIMA cosa vera. Quelle che stanno ancora
       aspettando in coda parlano di una svolta che hai gia' passato: al
       Palabianchini, 14 frasi su 19 sono uscite con cinque secondi o
       piu' di ritardo, la peggiore con ventisei. Vedi parti/voce.js,
       «una guida dice l'ultima cosa vera».
       Gli AVVISI non entrano qui: uno scalino o un attraversamento non
       si sostituiscono mai, sono dove metti i piedi. */
    var genere = (!d.avviso && (d.tipo === 'passo' || d.tipo === 'svolta' ||
                                d.tipo === 'preavviso' || d.tipo === 'parto' ||
                                d.tipo === 'prossima' ||
                                d.tipo === 'fuori')) ? 'guida' : null;
    if (genere === 'guida' || d.tipo === 'arrivato' || d.tipo === 'manca') quandoHoGuidato = Date.now();
    /* ---------- UNA FERMATA PASSATA NON SI ANNUNCIA ---------- 17/11/2026
       Riga, in filobus su Brivibas iela: cinque frasi sono uscite dalla
       coda fino a DIECI secondi dopo essere state decise (la fermata
       Baznicas messa in coda alle 10:34:50 e detta alle 10:34:57, la
       Gertrudes alle 10:34:53 e detta alle 10:35:03). A 46 all'ora —
       tredici metri al secondo, misurati: media 22,8 km/h su 102
       letture — dieci secondi sono centotrenta metri: «stai per
       arrivare» arriva quando la fermata e' alle spalle, e a chi non
       vede dice di prepararsi a scendere da una porta che non c'e' piu'.
       La coda sapeva gia' buttare una frase diventata falsa (`valida`,
       parti/voce.js): mancava chi gliela desse per le fermate. Il metro
       e' in metri, non in secondi: vale finche' non ti sei allontanato
       di piu' di sessanta metri da quando l'ho decisa. */
    /* ---------- UNA SVOLTA PASSATA NON SI DICE PIU' ---------- 26/11/2026
       Roma EUR, andando alla Farmacia Corsetti. Il quaderno:
         12:59:51  IN CODA: Adesso, al semaforo: svolta a destra su…
         13:00:15  PARLA:   Adesso, al semaforo: svolta a destra su Via Laurentina.
       Ventiquattro secondi in coda. Vince: «me lo ha detto 5 metri dopo
       che avevo girato». A chi non vede «svolta a destra» detto dopo la
       svolta e' un ordine da eseguire DI NUOVO: gira una seconda volta,
       e si trova dentro una traversa.
       E' la stessa cura delle fermate (17/11): la frase porta con se'
       il punto della manovra, e se quando tocca a lei quel punto e'
       alle spalle, non si dice. Venti metri di tolleranza, che e'
       l'errore del GPS in citta'. */
    var valeAncora = null;
    if ((d.tipo === 'svolta' || d.tipo === 'preavviso') && d.dove &&
        typeof d.dove.lat === 'number' && d.dove.lat) {
      var svLat = d.dove.lat, svLon = d.dove.lon;
      var eraA2 = posizione.dist(qui0.lat, qui0.lon, svLat, svLon);
      valeAncora = function () {
        var adesso = posizione.leggi();
        if (!adesso || !adesso.pronto) return true;
        var oraA = posizione.dist(adesso.lat, adesso.lon, svLat, svLon);
        if (oraA <= eraA2 + 20) return true;
        diario('SVOLTA: l\'ho passata di ' + Math.round(oraA - eraA2) + ' m, non la dico piu');
        return false;
      };
    }
    if (d.tipo === 'fermata' && d.fermata && typeof d.fermata.lat === 'number') {
      var feLat = d.fermata.lat, feLon = d.fermata.lon;
      var eraA = posizione.dist(qui0.lat, qui0.lon, feLat, feLon);
      valeAncora = function () {
        var adesso = posizione.leggi();
        if (!adesso || !adesso.pronto) return true;
        var oraA = posizione.dist(adesso.lat, adesso.lon, feLat, feLon);
        if (oraA <= eraA + 60) return true;
        diario('FERMATA: l\'ho passata di ' + Math.round(oraA - eraA) + ' m, non la dico piu');
        return false;
      };
    }
    /* ---------- «PUOI RESTARE SUL TUO LATO DEL MARCIAPIEDE» ---------- 29/11/2026
       Parole di Vince: «ci sono attraversamenti pedonali ma puoi
       restare sul tuo lato del marciapiede, non devi attraversare».
       Un attraversamento annunciato, a chi non vede, suona come una
       cosa da fare. Se il percorso non ti ci manda, sapere che puoi
       tirare dritto vale quanto l'avviso.
       Si dice SOLO quando c'e' un percorso acceso e la prossima
       manovra non e' un attraversamento: a camminata libera non si sa
       dove sta andando, e non si inventa. */
    if (d.avviso && d.cosa && d.cosa.cosa === 'attraversamento') {
      try {
        var mossa = guida.prossimaMossa();
        if (mossa && !/attravers/i.test(mossa.testo)) {
          detto += ' Puoi restare sul tuo lato del marciapiede.';
          diario('ATTRAVERSAMENTO: il percorso non ci passa, glielo dico');
        }
      } catch (e) {}
    }
    /* una manovra passa davanti a quello che aspetta: vedi «la manovra
       non fa la fila» in parti/voce.js (26/11/2026). */
    var eUnaManovra = (d.tipo === 'svolta' || d.tipo === 'preavviso' || d.tipo === 'arrivato');
    var preso = voce.parla(detto, { clip: clipDi(d), livello: liv, uguale: d.testo,
                                    sostituisce: genere, valida: valeAncora,
                                    manovra: eUnaManovra, avviso: !!d.avviso,
                                    rifai: rifaiLaDistanza(d, detto) });
    if (!preso) { diario('non detta: ' + String(detto).slice(0, 40)); return; }
    quandoHoParlato = Date.now();   /* il battito del silenzio parte da qui */
    /* ---------- IN UTILITA' LO CHIEDE A VOCE ---------- 02/11/2026
       «La chiesa in Utilita' adesso puo' funzionare in questo modo:
       Yourbea chiede "vuoi che te ne parli?". Invece in Turismo basta
       sostare» (Vince, dopo la camminata del pomeriggio).
       In Utilita', fermo davanti alla chiesa di San Marco evangelista in
       Agro Laurentino, `racconto.prossimo()` da' tipo «aCosaServe»:
       «Qui c'e' la chiesa di San Marco evangelista in Agro Laurentino.»
       e si fermava li'. L'invito a sentire il resto c'era — ma SCRITTO
       sullo schermo, «Dimmi "ancora" se vuoi che te lo racconti», e chi
       non vede non legge lo schermo: alle 17:10:02 lui ha indovinato la
       parola giusta, e il quaderno ha risposto quattro volte «REGOLA:
       scheda non va in servizi».
       In Turismo non si chiede niente: da fermo lo stesso luogo esce
       gia' come «scheda», cioe' la storia parte da sola.
       Si chiede solo per i luoghi che hanno davvero qualcosa in piu':
       una domanda a ogni portone sarebbe peggio del silenzio. */
    if (modo === 'servizi' && d.tipo === 'aCosaServe' && d.luogo &&
        (d.luogo.d || d.luogo.a || d.luogo.i || d.luogo.cf) && !staAspettando()) {
      /* ---------- SE TI FERMI, TE LO RACCONTA ---------- 11/11/2026
         «Se mi fermo lo racconta, o glielo chiedo» (Vince). Fermarsi
         davanti a una cosa E' la domanda: nessuno si ferma davanti a una
         chiesa per sentirsi chiedere se gli interessa. Camminando invece
         si chiede, perche' interrompere chi cammina con una storia lunga
         e' un'altra cosa. */
      var fermoAdesso = !!(posizione.leggi() || {}).fermo;
      if (fermoAdesso) {
        diario('FERMO DAVANTI: lo racconto \u2014 ' + (d.luogo.n || ''));
        dillo(racconto.approfondisci({ qui: posizione.leggi(), intorno: vicini(), modo: modo }));
      } else {
        inAttesaDi = { da: Date.now(), cosa: 'te-ne-parlo' };
        voce.parla('Vuoi che te ne parli?', { livello: voce.GUIDA, ancheSeUguale: true });
        diario('OFFERTO a voce: vuoi che te ne parli? \u2014 ' + (d.luogo.n || ''));
      }
    }
    /* DOPO IL RACCONTO, DOVE SEI. «Quando ha finito il racconto ti dice:
       ora ti trovi qui» (Vince, 16/10). Dopo mezzo minuto di storia uno ha
       perso il filo di dove si trova — e chi non vede non può recuperarlo
       con un'occhiata. Si dice solo dopo le schede lunghe, non dopo i
       cenni, e solo se nel frattempo non è arrivato niente di più
       importante: se l'app sta già dicendo una svolta, questa si butta. */
    /* UNA SVOLTA SI SENTE ANCHE CON LA MANO. La voce dice «fra venti
       passi gira a destra»; se un camion la copre, la vibrazione no. */
    if (d.tipo === 'svolta' || d.tipo === 'arrivato' || d.tipo === 'percorso-arrivato') {
      vibra(d.tipo === 'svolta' ? 'forte' : 'arrivato');
    }
    /* e qui il percorso e' finito: da adesso tace (vedi arrivatoETaccio) */
    if (d.tipo === 'arrivato' || d.tipo === 'percorso-arrivato') {
      arrivatoETaccio = true;
      diario('ARRIVATO: da qui in poi taccio, finche\' non mi chiedi qualcosa');
    }
    if (d.tipo === 'scheda' || d.tipo === 'cosa-vedere' || d.tipo === 'approfondimento') {
      var viaOra = ultimaVia;        // il nome, non il numero
      /* MA NON CINQUE VOLTE LA STESSA VIA — 28/10/2026.
         Girando attorno al blocco fra via del Corso e via del Tritone,
         «Adesso sei in Via di Santa Maria in Via» e' uscita CINQUE volte
         in dodici minuti (15:16, 15:23, 15:26, 15:27, 15:28), e le
         ultime due a quarantasette secondi l'una dall'altra: qui non si
         guardava mai quando l'avevamo detta. La frase serve a
         riorientare dopo un racconto lungo, e la seconda volta nello
         stesso quarto d'ora non riorienta nessuno. */
      var chiaveVia = viaOra ? senzaAccenti(viaOra) : '';
      /* E NON DUE VOLTE NELLO STESSO SECONDO. 29/10, 15:11:07: «Sei in
         Via dei Corazzieri.» e, nello stesso istante, in coda «Adesso
         sei in Via dei Corazzieri.» — due sorgenti diverse per la stessa
         notizia, e la seconda ha tagliato la prima a meta'. Se la strada
         e' stata appena annunciata, qui si tace. */
      var appenaDetta = Date.now() - ultimoAnnuncioStrada < 30000;
      if (viaOra && !appenaDetta && Date.now() - (riorientato[chiaveVia] || 0) > 300000) {
        riorientato[chiaveVia] = Date.now();
        voce.parla('Adesso sei in ' + viaOra + '.', {
          livello: voce.CENNO, ancheSeUguale: true,
          valida: function () { return !guida.meta(); }
        });
      } else if (viaOra) {
        diario('STRADA: non ridico «' + viaOra + '», l\'ho appena detta');
      }
    }
    if (d.luogo) {
      mostra({ dove: d.tipo === 'cenno' ? d.testo.split(',').slice(0, 2).join(',') : '',
               titolo: d.luogo.n, testo: d.tipo === 'cenno' ? (d.luogo.t || '') : d.testo,
               gradino: gradinoScritto(d) });
    } else {
      mostra({ titolo: titoloDi(d), testo: d.testo, dove: '', gradino: '' });
    }
    alLettore(d.testo, true);        // la voce la sta gia dicendo
  }
  function gradinoScritto(d) {
    /* lo schermo dice le stesse parole che la voce ha chiesto (02/11):
       chi accompagna legge la domanda a cui l'altro sta rispondendo. */
    if (d.tipo === 'aCosaServe') return modo === 'servizi'
      ? 'Vuoi che te ne parli? Dimmi «sì».'
      : 'Dimmi «ancora» se vuoi che te lo racconti.';
    if (d.tipo === 'percorso-qui') return 'Dimmi «sì» per seguirlo, «continuo» per tirare dritto.';
    if (d.tipo === 'cenno') return modo === 'servizi'
      ? 'Dimmi «ancora» se vuoi sapere cos\u2019\u00e8.'
      : 'Fermati cinque secondi e te lo racconto. Oppure dimmi «ancora».';
    /* NON SI PROMETTE QUELLO CHE NON C'E'. La riga scritta diceva sempre
       «Dimmi "ancora" per sapere cosa guardare», e poi «ancora» rispondeva
       «Di questo ti ho detto tutto»: nei dati veri il campo «cosa vedere»
       non ce l'ha NESSUNO dei 20.836 luoghi d'Italia, e l'approfondimento
       nemmeno. Una promessa che l'app non puo' mantenere, scritta
       ventimila volte. Adesso la riga guarda cosa c'e' davvero. */
    if (d.tipo === 'scheda' || d.tipo === 'cosa-vedere') {
      var l = d.luogo || {};
      if (d.tipo === 'scheda' && l.i) return 'Dimmi «ancora» per sapere cosa guardare.';
      if (l.a) return 'Dimmi «ancora» per l\'approfondimento.';
      return 'Di questo ti ho detto tutto.';
    }
    if (d.tipo === 'approfondimento') return 'Di questo ti ho detto tutto.';
    /* la passeggiata: a che punto siamo, e i tre comandi, scritti perché chi
       accompagna li possa leggere invece di indovinarli */
    var punto = d.quale !== undefined && d.quante ? ('Tappa ' + (d.quale + 1) + ' di ' + d.quante + '. ') : '';
    if (d.tipo === 'parto' || d.tipo === 'prossima') return punto + 'Dimmi «ancora», «avanti», oppure «ferma».';
    if (d.tipo === 'tappa') return punto + 'Dimmi «ancora» per saperne di più, «avanti» per la prossima.';
    if (d.tipo === 'finita') return 'Passeggiata finita.';
    return '';
  }

  /* IL RIQUADRO RESPIRA MENTRE PARLA. Chi accompagna capisce a colpo
     d'occhio se l'app sta dicendo qualcosa o se e' muta: prima, da fuori,
     erano identiche. Per chi non vede non cambia niente. */
  setInterval(function () {
    var ora = voce.staParlando() ? 'si' : 'no';
    if (document.body.dataset.parla !== ora) document.body.dataset.parla = ora;
  }, 300);

  /* ---------- il giro: a ogni posizione nuova ---------- */
  var ultimaStrada = '', ultimaVia = '', ultimaStradaQuando = 0, ultimaStradaDove = null;
  /* la via che dice l'aggancio, e quante letture di fila la confermano */
  var agganciataInProva = '', agganciataConferme = 0;
  var stradeDette = {};        // quale via, e quando l'ho annunciata
  var riorientato = {};        // e quando l'ho ridetta dopo una scheda
  var viaInProva = '';         // vista una volta: aspetto che si confermi

  /* uguali(): «Via Álvaro del Portillo» e «Via Alvaro del Portillo» sono la
     STESSA VIA. Dal quaderno del 20/10: dette tutte e due, a ottanta
     secondi di distanza, perché il confronto guardava le lettere com'erano
     scritte e l'accento le rendeva diverse. Il cercatore scrive lo stesso
     nome in due modi a seconda del pezzo di strada. */
  function senzaAccenti(t) {
    return String(t || '').toLowerCase()
      .replace(/[àáâä]/g, 'a').replace(/[èéêë]/g, 'e').replace(/[ìíîï]/g, 'i')
      .replace(/[òóôö]/g, 'o').replace(/[ùúûü]/g, 'u').replace(/ç/g, 'c')
      .replace(/[^a-z0-9]+/g, ' ').trim();
  }
  function uguali(a, b) { return senzaAccenti(a) === senzaAccenti(b); }
  var ultimoAnnuncioStrada = 0;   // quando ho annunciato una strada, qualunque
  /* QUANTO SI ASPETTA PRIMA DI RIDIRE LA STESSA VIA. Erano tre minuti, e
     il 28/10 non sono bastati: girando attorno a un blocco si rientra
     nella stessa via ogni tre minuti e mezzo, e «Sei entrato in Via di
     Santa Maria in Via» e' uscita cinque volte. Sei minuti: nel suo giro
     diventano due annunci invece di cinque. */
  var STESSA_VIA = 360000;
  var ultimoAvvisoPrecisione = 0;
  posizione.quando(function (cosa, s) {
    if (cosa === 'posizione') segnaPunto(s);
    if (cosa === 'problema') {
      var dice = s.comeVa === 'negata'
        ? 'Non ho il permesso di sapere dove sei: dallo nelle impostazioni del telefono, se no non posso accompagnarti.'
        : 'Questo telefono non mi dà la posizione.';
      stato('posizione <b>' + s.comeVa + '</b>', true);
      mostra({ titolo: 'Non so dove sei', testo: dice, attesa: true, dove: '—', gradino: '' });
      /* se intanto la posizione arriva — dal guscio, o perché l'utente ha
         appena dato il permesso — questa frase non si dice più. */
      /* e nemmeno questa si dice sopra una domanda: «valida» la tiene buona
         finche' l'app sta aspettando una risposta, e la butta se intanto la
         posizione e' arrivata. Cosi' chi sta rispondendo al nome non si
         sente interrompere. */
      voce.parla(dice, { livello: voce.GUIDA,
                         valida: function () { return !staAspettando() && !posizione.leggi().pronto; } });
      return;
    }
    if (!s.pronto) { stato('cerco la posizione…'); return; }

    /* IL SALTO — la metro, il treno, l'autobus sotto un cavalcavia.
       «Ho preso la metro e non si è accorto» (Vince, 20/10): sottoterra il
       GPS sparisce, e quando torna uno e' tre chilometri piu' in la'.
       L'app proseguiva con la strada di prima. Adesso se ne accorge, lo
       dice, e se stava accompagnando qualcuno rifa il percorso da dove si
       trova davvero — che e' l'unica cosa utile da fare. */
    if (s.saltato) {
      var quantoLa = ultimaStradaDove
        ? posizione.dist(ultimaStradaDove.lat, ultimaStradaDove.lon, s.lat, s.lon) : 0;
      diario('SALTO: ripartenza da capo');
      ultimaVia = ''; ultimaStrada = ''; stradeDette = {};
      scena.dimenticaTutto(); passaggi.stradaNuova(); paesaggio.dimentica();
      if (guida.meta()) {
        var m5 = guida.meta();
        var qui5 = { lat: s.lat, lon: s.lon, direzione: s.direzione, direzioneBuona: s.direzioneBuona };
        voce.parla('Ti sei spostato di ' + (Math.round(quantoLa / 100) / 10) +
                   ' chilometri. Rifaccio la strada da qui.',
                   { livello: voce.GUIDA, ancheSeUguale: true });
        intorno.percorso(qui5, m5).then(function (nuovo) {
          PERCORSO = nuovo;
          dilloSubito(guida.vaiA(m5, qui5, { via: '' }, nuovo, true));
        });
      } else {
        voce.parla('Ti sei spostato. Guardo dove siamo adesso.',
                   { livello: voce.GUIDA, ancheSeUguale: true });
      }
    }

    /* LA POSIZIONE IMPRECISA, detta invece che nascosta.
       «La posizione non era precisa» (Vince, 20/10), e nel quaderno del
       17/10, a Termini: precisione ±1414 metri, e l'app diceva lo stesso
       «a 230 metri, la basilica». Per chi vede e' una stranezza; per chi
       non vede e' un'istruzione sbagliata data con sicurezza, e si fida.
       Sopra i cinquanta metri d'errore tutto quello che si misura in passi
       diventa finzione: si tace, e si dice perche'. */
    var preciso = !(s.prec > 50);
    if (!preciso && Date.now() - ultimoAvvisoPrecisione > 120000) {
      ultimoAvvisoPrecisione = Date.now();
      diario('PRECISIONE: ±' + Math.round(s.prec) + ' m, taccio le distanze');
      voce.parla('Il telefono non è sicuro di dove siamo: posso sbagliare di ' +
                 (Math.round(s.prec / 10) * 10) + ' metri. Ti dico solo le cose grandi finché non migliora.',
                 { livello: voce.GUIDA, ancheSeUguale: true });
    }
    stato('posizione attiva · <b>' + Math.round(s.prec || 0) + ' m</b>' + (s.fermo ? ' · fermo' : ''));
    if (!acceso) return;

    var lista = vicini();
    disegnaMappa(s, lista);
    /* l'incrocio si guarda a ogni passo: venticinque metri si attraversano
       in dieci secondi, e dirlo dopo non serve a niente */
    /* MENTRE TI PORTA DA QUALCHE PARTE, SOLO LA STRADA. «Poi però ho detto
       di portarmi a casa e mi diceva le strade e gli incroci» (Vince,
       16/10, provandola in scooter). Quando c'è una meta, i nomi degli
       incroci e i negozi che passi diventano rumore sopra le svolte: le
       svolte li dicono già, i nomi delle strade. Qui si tace tutto il
       resto, e parla solo la guida. */
    /* LA REGOLA GENERALE: QUELLO CHE SI DICE DIPENDE DA COME TI MUOVI.
       «Eravamo in autostrada e dava gli incroci» (Vince, 19/10). A ottanta
       all'ora gli attraversamenti, i paletti, gli scivoli del marciapiede e
       i nomi degli incroci non sono informazione: sono rumore, e per di
       piu' arrivano quando sei gia' un chilometro piu' avanti. Tutto
       quello che si misura in passi vale solo se i passi li stai facendo.
       Quello che resta, e che anzi conta di piu', e' il paesaggio: «a
       sinistra il Vesuvio, a destra il golfo con le isole». */
    var aPiedi = s.aPiedi !== false;
    /* IL FARO: un battito da quella parte, a ogni passo. Non dice niente:
       si sente, e basta. */
    if (faro.acceso()) {
      var df = faro.dove({ lat: s.lat, lon: s.lon }, s.direzione, s.direzioneBuona);
      if (df) suonaIlFaro(df);
      var pf = faro.passo({ lat: s.lat, lon: s.lon }, s.direzione, s.direzioneBuona);
      if (pf) {
        if (pf.tipo === 'faro-arrivato') { spegniIlSuono(); vibra('arrivato'); }
        dillo(pf);
      }
    }

    /* I PERCORSI SUOI: si registra camminando, o si segue quello che ha
       gia' camminato. Viene prima di tutto il resto, perche' e' l'unico
       dato di cui siamo sicuri. */
    if (miei.staRegistrando()) miei.passo({ lat: s.lat, lon: s.lon });
    if (miei.sto()) {
      var pm = miei.passoSuPercorso({ lat: s.lat, lon: s.lon }, Date.now());
      if (pm) {
        dilloSubito(pm);
        if (pm.tipo === 'percorso-arrivato') miei.smetti();
      }
    }

    /* SU UN MEZZO, LE FERMATE. A piedi le dice parti/passaggi.js; qui
       servono per sapere quando scendere, che in metro e' l'unica cosa
       che conta — e per chi non vede e' la parte piu' difficile di un
       viaggio in citta'. */
    if (!aPiedi) {
      /* LA STRADA DOVE SEI, perche' su un raccordo la fermata si dice in
         un altro modo: non «stai per arrivare» ma «la piu' vicina e'»
         (13/11, il bus sul GRA e le 29 fermate in nove minuti). */
      var fe = fermate.prossima({ qui: { lat: s.lat, lon: s.lon },
                                  punti: SERVIZI.punti || [], luoghi: LUOGHI,
                                  via: s.viaAgganciata || ultimaVia || '',
                                  aPiedi: false, preciso: !(s.prec > 50) });
      if (fe) dillo(fe);
    }
    /* senza precisione, le cose che si misurano in passi tacciono: e' la
       stessa regola del movimento, per un altro motivo */
    var inViaggio = !!guida.meta() || !aPiedi || !preciso;
    /* PRIMA QUELLO CHE ARRIVA, POI QUELLO CHE PASSI. «È importante che in
       Utilità guidi il non vedente, non dica "sei qui"… dica dove deve
       andare o descriva, non dica dove è» (Vince, 21/10). Un
       attraversamento detto quando ci sei sopra è una cronaca; detto
       trenta passi prima è una guida. Questo viene prima di tutto il
       resto, e vale anche mentre ti accompagna da qualche parte: gli
       avvisi non si spengono mai. */
    if (aPiedi && !(s.prec > 50)) {
      var arriva = passaggi.inArrivo({ qui: { lat: s.lat, lon: s.lon },
                                       punti: SERVIZI.punti || [],
                                       direzione: s.direzione,
                                       direzioneBuona: s.direzioneBuona });
      if (arriva) dillo(arriva);
    }
    /* ============================================================
       CHI E' FERMO NON STA PASSANDO NIENTE
       «Mentre ero nel supermercato Elite mi ha detto che stavo superando
       Magico Sorriso» (Vince, 25/10). «Stai passando» e «stai superando»
       sono frasi di chi cammina: dentro un negozio, da fermo, il GPS
       balla di qualche metro e l'app leggeva quel ballo come un
       passaggio. I passi lo sanno: se non ne fai, non passi niente.
       Gli AVVISI restano accesi (un attraversamento, uno scalino: quelli
       valgono anche da fermi, e li gestisce `inArrivo` qui sopra).
       ============================================================ */
    var pass = (inViaggio || s.fermo) ? null
             /* la PRECISIONE va passata: senza, parti/passaggi.js non puo'
                sapere se il lato che calcola e' vero o sorteggiato — la
                panchina «a sinistra» che era a destra (Vince, 5/11). */
             : passaggi.prossimo({ qui: { lat: s.lat, lon: s.lon, prec: s.prec },
                                   punti: SERVIZI.punti || [],
                                   direzione: s.direzione, direzioneBuona: s.direzioneBuona,
                                   quando: Date.now() });
    if (pass) dillo(pass);
    if (!inViaggio && modo === 'servizi' && SERVIZI.vie && SERVIZI.vie.length) {
      var inc = incroci.quale({ qui: { lat: s.lat, lon: s.lon }, vie: SERVIZI.vie,
                                strada: ultimaVia, direzione: s.direzione,
                                direzioneBuona: s.direzioneBuona });
      if (inc) dillo(inc);
    }
    /* ============================================================
       LA VIA LA SA GIA' L'AGGANCIO: NON SI ASPETTA LA RETE
       «Mi ha detto che ero in via dei Sommozzatori a meta'» — e al
       ritorno la stessa cosa in via dei Corazzieri (Vince, 25/10).
       Misurato sulla sua traccia: l'annuncio e' arrivato a **79 metri**
       dall'imbocco, su una via di 258. Il perche': il nome della via lo
       chiedevamo alla rete (Photon) dopo quaranta metri di cammino, e
       poi serviva la CONFERMA alla risposta successiva — altri quaranta
       metri. Ottanta metri di ritardo, per costruzione.
       Ma il nome della via ce l'abbiamo in casa: le vie di OpenStreetMap
       le scarichiamo per gli incroci, e l'aggancio ci posa sopra la
       posizione a ogni lettura (`viaAgganciata`). Quello non costa rete
       e non ha ritardo: due letture di conferma sono due secondi.
       La rete resta, per quando le vie non ci sono.
       ============================================================ */
    if (!inViaggio && s.viaAgganciata) {
      if (s.viaAgganciata === agganciataInProva) {
        agganciataConferme++;
      } else {
        agganciataInProva = s.viaAgganciata;
        agganciataConferme = 1;
      }
      /* GLI INCROCI LI DICE GIA' parti/incroci.js, dal 16/10, con le sue
         cinque regole — venticinque metri, da che parte sei girato, mai
         due volte, solo in Utilita'. Il 30/10 qui ne avevo aggiunto un
         altro, piu' povero, senza guardare che ci fosse gia': tolto.
         Quello che mancava davvero non era DIRLO, era non far diventare
         la trasversale la tua via, e sta nella regola 7 di
         parti/aggancio.js. */
      if (agganciataConferme === 2 && !uguali(s.viaAgganciata, ultimaVia)) {
        var AD = Date.now();
        var aspetta = aPiediOra() ? 25000 : 120000;
        var dettaQuando = stradeDette[senzaAccenti(s.viaAgganciata)] || 0;
        if (AD - ultimoAnnuncioStrada >= aspetta && AD - dettaQuando >= STESSA_VIA) {
          var primaEra = ultimaVia;
          ultimaVia = s.viaAgganciata;
          /* ATTENZIONE: QUI NON SI SCRIVE IL CIVICO, E NON SI INVENTA.
             `ultimaStrada` e' la scritta INTERA che arriva dalla rete —
             via PIU' numero — ed e' l'unico posto da cui si ricava il
             civico da dire. L'aggancio locale conosce solo il NOME della
             via: mettendolo qui (fatto il 25/10 per annunciare la strada
             senza aspettare la rete) il numero spariva, e il 26/10, su
             1.808 metri di camminata vera in Utilita', **l'app non ha
             detto un solo civico**. Qui si svuota: nessun numero e'
             meglio del numero di un'altra via, e appena la rete risponde
             per questa via i civici ricominciano. */
          ultimaStrada = '';
          stradeDette[senzaAccenti(s.viaAgganciata)] = AD;
          ultimoAnnuncioStrada = AD;
          diario('STRADA dall aggancio (senza rete): ' + s.viaAgganciata);
          dillo({ tipo: 'strada', livello: 'guida',
                  testo: (primaEra ? 'Sei entrato in ' : 'Sei in ') + s.viaAgganciata + '.' });
          scena.dimentica();
          passaggi.stradaNuova();
        } else {
          ultimaVia = s.viaAgganciata;
          stradeDette[senzaAccenti(s.viaAgganciata)] = AD;
        }
      }
    }

    // la strada, una volta al minuto
    /* LA STRADA SI CHIEDE QUANDO TI SEI MOSSO, non all'ora.
       «Ho girato da via Laurentina a via dei Corazzieri e non mi ha detto
       nulla; solo dopo, a casa, mi ha detto sei in via dei Corazzieri»
       (Vince, 16/10). Chiedendola una volta al minuto, la svolta si scopre
       quando ormai non serve più. Adesso si chiede dopo quaranta metri —
       una curva sta tutta lì dentro — o comunque ogni quaranta secondi se
       si sta fermi. */
    var mossoDi = ultimaStradaDove
      ? posizione.dist(ultimaStradaDove.lat, ultimaStradaDove.lon, s.lat, s.lon) : 9999;
    if (mossoDi > 40 || Date.now() - ultimaStradaQuando > 40000) {
      ultimaStradaQuando = Date.now();
      ultimaStradaDove = { lat: s.lat, lon: s.lon };
      intorno.strada(s.lat, s.lon).then(function (v) {
        /* LA VIA NON SI SA: SI DESCRIVE QUELLO CHE HAI AI LATI.
           «Cioè basta dire: a destra trovi il ristorante, a sinistra
           questo; così copri il buco e descrivi» (Vince, 16/10).
           Photon in mezzo a un viale può non dare la strada, e da quando
           il nome di un negozio non passa più per nome di via (il difetto
           del «Sei entrato in Bar Roma») qui resterebbe silenzio. Per chi
           non vede il silenzio è la cosa peggiore: al suo posto va una
           descrizione, che è poi il mestiere dell'app. */
        if (!v || !v.via) {
          var lati = scena.aiLati({ qui: { lat: s.lat, lon: s.lon },
                                    direzione: s.direzione,
                                    direzioneBuona: s.direzioneBuona,
                                    punti: SERVIZI.punti || [] });
          if (lati) { diario('VIA SCONOSCIUTA: descrivo i lati'); dillo(lati); }
          return;
        }
        var dove = v.via + (v.civico ? ' ' + v.civico : '');
        /* SI ANNUNCIA LA STRADA, NON IL CIVICO. «Ero in via Guglielmo
           Marconi e mi continuava a dire: hai imboccato via Marconi, ma
           ero già a metà» (Vince, 16/10, in scooter). Il confronto era
           sull'intera scritta — via PIÙ numero — e in un viale lungo il
           numero cambia ogni venti metri: ogni volta sembrava una strada
           nuova. Adesso si guarda solo il nome; il civico si porta dietro
           per chi lo chiede, ma non fa parlare nessuno. */
        var viaOra = (v.via || '').trim();
        /* IN MACCHINA VALE LA STRADA AGGANCIATA, NON QUELLA PIU' VICINA
           (13/11) «ora stai percorrendo via Cassia» — «no siamo ancora
           sul gra». Il cercatore risponde con la strada piu' vicina al
           punto, e sul cavalcavia la piu' vicina e' quella di sotto.
           L'aggancio invece adesso in macchina sceglie la strada che va
           nella tua direzione (aggancio.js, regola 4-bis): quando c'e',
           quella e' la buona. */
        if (!aPiediOra() && s.viaAgganciata) viaOra = s.viaAgganciata;
        ultimaStrada = dove;
        if (!viaOra || uguali(viaOra, ultimaVia)) { viaInProva = ''; return; }

        /* ============================================================
           UNA VIA SI ANNUNCIA SOLO SE LA VEDO DUE VOLTE DI FILA
           «L'errore che fa è quando passi un incrocio: dice "stai
           imboccando questa strada" ma invece stiamo percorrendo la
           stessa strada» (Vince, 20/10, dopo un giro in macchina).
           La diagnosi è sua ed è giusta: attraversando un incrocio, il
           punto sulla mappa per un attimo cade sulla via TRASVERSALE —
           il cercatore risponde con quella — e subito dopo torna sulla
           nostra. Una sbandata di due secondi diventava un annuncio.
           Il riposo di venticinque secondi non basta, perché la via
           trasversale è un nome nuovo e passa.
           La conferma invece la coglie: una via nuova si segna e si tace;
           se alla risposta dopo c'è ancora, allora ci siamo entrati
           davvero e lo si dice. Se è sparita, era l'incrocio. */
        if (viaInProva !== viaOra.toLowerCase()) {
          viaInProva = viaOra.toLowerCase();
          diario('STRADA: «' + viaOra + '» vista una volta, aspetto conferma');
          return;
        }
        viaInProva = '';
        /* UNA STRADA GIA' ANNUNCIATA NON SI RIANNUNCIA SUBITO.
           Dal quaderno del 18/10, a Vietri: «Sei entrato in Via Osvaldo
           Costabile» alle 29:44 e di nuovo alle 30:09; Via Giuseppe
           Pellegrino alle 31:42 e alle 33:19. Non aveva girato: il punto
           sulla mappa balla fra due vie vicine, e ogni ballo sembrava una
           strada nuova. Chi cammina lo sente come «dice sempre le stesse
           cose». Una via detta da meno di tre minuti si registra ma si
           tace. */
        var ADESSO = Date.now();
        /* E NON PIU' DI UNA STRADA PER VOLTA. Provando a Vietri nel
           browser: «Sei entrato in Via Roma» alle 20:08, «Strada Statale
           Amalfitana» alle 20:16, «Via Osvaldo Costabile» alle 20:40 —
           tre strade in mezzo minuto, senza aver girato. Il riposo per
           NOME non basta: il punto balla fra vie DIVERSE, e ogni ballo
           era un annuncio nuovo. Fra un annuncio di strada e il prossimo
           passano almeno venticinque secondi, chiunque sia la via: se nel
           frattempo si e' girato davvero, lo si dice un attimo dopo. */
        /* IN MACCHINA LE STRADE SI DICONO DI RADO. Dal quaderno del
           20/10: sul Grande Raccordo Anulare, a cinquanta all'ora, ha
           annunciato venticinque vie una dietro l'altra — «sei entrato in
           Via Bruno de Finetti», «Strada provinciale 95/b»... A quella
           velocità una via dura trenta secondi e non e' informazione: e'
           un elenco. A piedi venticinque secondi vanno bene, in macchina
           ce ne vogliono due minuti. */
        var quantoAspettare = aPiediOra() ? 25000 : 120000;
        if (ADESSO - ultimoAnnuncioStrada < quantoAspettare) {
          diario('STRADA: ' + viaOra + ' troppo presto dopo l altra, taccio');
          ultimaVia = viaOra;
          stradeDette[senzaAccenti(viaOra)] = ADESSO;
          return;
        }
        var quandoDetta = stradeDette[senzaAccenti(viaOra)] || 0;
        var prima = ultimaVia;
        ultimaVia = viaOra;
        stradeDette[senzaAccenti(viaOra)] = ADESSO;
        if (ADESSO - quandoDetta < STESSA_VIA) {
          diario('STRADA: ' + viaOra + ' gia detta da ' + Math.round((ADESSO - quandoDetta) / 1000) + 's, taccio');
          scena.dimentica();
          passaggi.stradaNuova();
          return;
        }
        ultimoAnnuncioStrada = ADESSO;
        dillo({ tipo: 'strada', livello: 'guida',
                testo: (prima ? 'Sei entrato in ' : 'Sei in ') + viaOra + '.' });
        scena.dimentica();          // strada nuova, scena nuova: si può ridire
        passaggi.stradaNuova();
      });
      prendiQuadretti(s);
      intorno.servizi(s.lat, s.lon).then(function (v) {
        /* ---------- SENZA RETE NON SI RESTA MUTI ---------- 20/11/2026
           Da oggi attraversamenti, scivoli e percorso tattile stanno sul
           telefono (841.442 punti, dati/pedoni). Ma qui si entrava solo
           quando la mappa viva rispondeva: senza linea la promessa
           falliva, SERVIZI restava quello di prima e quei punti non
           arrivavano a nessuno — cioe' proprio nel caso per cui li
           abbiamo scaricati.
           Adesso, se la rete non c'e', si fa lo stesso con quello che
           abbiamo in tasca: i quadretti e i punti dei tester. */
        if (!v) v = { punti: [], aree: [], alberi: [], soloDalTelefono: true };
        /* SOLO QUELLI INTORNO. Dario, provandola a Napoli: «non è al
           massimo fluida». Una causa certa era qui: i quadretti portano
           novecento luoghi e la mappa viva centosessanta punti, e si
           confrontavano tutti con tutti a ogni giro — centoquarantamila
           conti di distanza al minuto, su un telefono che intanto deve
           parlare. Dei novecento, camminando, ne contano trenta: quelli a
           meno di trecento metri. */
        var vicini300 = NOSTRI.filter(function (x) {
          return Math.abs(x.lat - s.lat) < 0.0035 && Math.abs(x.lon - s.lon) < 0.0045;
        });
        v.punti = negozi.unisci(v.punti || [], vicini300);
        /* e quello che hanno segnato gli altri tester: sta sul telefono,
           quindi non costa rete e c'e' anche in galleria. */
        var deiTester = dagliAltri.qui(s.lat, s.lon, 300);
        if (deiTester.length) {
          v.punti = negozi.unisci(v.punti || [], deiTester);
          diario('DAGLI ALTRI: ' + deiTester.length + ' punti dei tester qui intorno');
        }
        if (v.soloDalTelefono) {
          diario('MAPPA: niente rete — vado con quello che ho in tasca, ' +
                 (v.punti || []).length + ' punti');
        }
        SERVIZI = v;
        /* appena si sa cosa c'è intorno, lo si dice: è la cosa che a chi non
           vede serve più di tutte, e al turista racconta dov'è capitato. */
        raccontaScena();
      });
      intorno.luoghi(s.lat, s.lon).then(function (nuovi) {
        if (!nuovi || !nuovi.length) return;
        /* Wikipedia risponde anche su luoghi che abbiamo già scritti a mano,
           e le nostre schede sono migliori: se c'è qualcosa di nostro entro
           sessanta metri, o col nome che somiglia, il doppione si scarta.
           Provando la nuova app il Battistero di Parma compariva due volte. */
        var aggiunti = 0;
        nuovi.forEach(function (x) {
          var doppio = LUOGHI.some(function (p) {
            if (posizione.dist(p.lat, p.lon, x.lat, x.lon) < 60) return true;
            var a = p.n.toLowerCase(), b = x.n.toLowerCase();
            return a.indexOf(b) >= 0 || b.indexOf(a) >= 0;
          });
          if (doppio) return;
          LUOGHI.push(x); aggiunti++;
        });
        if (aggiunti) diario('da Wikipedia: ' + aggiunti + ' luoghi nuovi (totali ' + LUOGHI.length + ')');
      });
    }
    // se ti sto portando da qualche parte, parla la guida e basta
    if (guida.meta()) {
      /* cosa c'è accanto alla meta: serve per riconoscerla arrivando */
      var m4 = guida.meta();
      var accanto = '';
      if (m4) {
        var piuVicino = null, dpiu = 30;
        (SERVIZI.punti || []).forEach(function (p) {
          if (!p.nome) return;
          var dd = posizione.dist(m4.lat, m4.lon, p.lat, p.lon);
          if (dd < dpiu) { dpiu = dd; piuVicino = p; }
        });
        if (piuVicino) accanto = piuVicino.nome;
      }
      var g = guida.passo({ lat: s.lat, lon: s.lon, direzione: s.direzione,
                            direzioneBuona: s.direzioneBuona }, Date.now(), { accanto: accanto });
      if (g) dilloSubito(g);
      ilContoDeiCivici(s);
      /* FUORI STRADA: un navigatore non si limita a dirlo, ne cerca un
         altro. Il percorso si richiede da dove sei adesso, verso la stessa
         meta: se la rete non risponde resta la bussola, e si sente. */
      if (g && g.tipo === 'fuori') {
        /* NON SI RIFA' IL PERCORSO OGNI VENTI SECONDI. Latina, 30/10,
           16:10:12 → 16:11:51: sei ricalcoli in 94 secondi, uno ogni
           venti, perche' Vince camminava nella direzione opposta a casa e
           quindi era sempre «fuori strada». Ogni ricalcolo riannunciava
           tutto da capo e la coda non si svuotava piu': alle 16:10:36
           parlava ancora degli 84 metri di 16:10:12, quando era a 171.
           Mentre ti allontani, un percorso nuovo non serve: parte comunque
           da dietro di te. Quindi uno ogni quarantacinque secondi, e si
           rifa' solo se ti sei allontanato PIU' dell'ultima volta. */
        var adesso3 = Date.now();
        var lontano3 = (g.metri || 0);
        if (adesso3 - ultimoRicalcolo < 45000 && lontano3 < ultimoFuoriMetri + 150) {
          diario('FUORI STRADA: non rifaccio, l ultimo e di ' +
                 Math.round((adesso3 - ultimoRicalcolo) / 1000) + ' s');
          return;
        }
        ultimoRicalcolo = adesso3; ultimoFuoriMetri = lontano3;
        var m3 = guida.meta();
        var qui3 = { lat: s.lat, lon: s.lon, direzione: s.direzione, direzioneBuona: s.direzioneBuona };
        diario('FUORI STRADA: rifaccio il percorso');
        intorno.percorso(qui3, m3).then(function (nuovo) {
          PERCORSO = nuovo;
          if (!nuovo) { diario('FUORI STRADA: percorso non arrivato, resta la bussola'); }
          dilloSubito(guida.vaiA(m3, qui3, { via: ultimaStrada }, nuovo, true));
        });
      }
      return;
    }
    /* I RIFERIMENTI SUOI, PRIMA DI TUTTO IL RESTO.
       «Durante il percorso è possibile registrare scivolo, percorso
       tattile, ostacolo, panchina, ritrovo, bar» (Vince, 23/10). Un
       ostacolo che uno si è segnato lui vale più di qualunque cosa
       abbiamo nei dati: l'ha messo lì perché ci ha sbattuto. Quindi
       passa prima della passeggiata e prima del racconto, e se è un
       pericolo esce come avviso — che vuol dire anche che non lo ferma
       il respiro né il «solo monumenti».
       Solo a piedi e solo con la posizione buona: le regole stanno in
       parti/aChiServe.js come per tutto il resto. */
    /* LA REGOLA SI GUARDA PRIMA DI CHIEDERE, non dopo. quiVicino() si
       segna che l'ha detto, e se poi la regola lo butta (non a piedi,
       posizione incerta) quel riferimento resta zitto per due minuti
       senza che nessuno l'abbia sentito. Provandolo nell'app: «REGOLA:
       mio-posto non va in servizi (non a piedi)», e la panchina non si
       è più fatta sentire. */
    if (aPiedi && preciso && hoLaParola && !staAspettando()) {
      var rif = posti.quiVicino({ lat: s.lat, lon: s.lon }, Date.now());
      /* il tuo posto si dice una volta: «casa, qui» quattro volte, seduto
         a casa (7/11). Si ridice solo dopo che te ne sei allontanato. */
      if (rif) {
        var giaQui = mioDettoDove[rif.posto.n];
        if (giaQui && posizione.dist(giaQui.lat, giaQui.lon, s.lat, s.lon) < 30) rif = null;
        else mioDettoDove[rif.posto.n] = { lat: s.lat, lon: s.lon };
      }
      if (rif) diario('MIO: ' + rif.posto.n + ' a ' + Math.round(rif.metri) + ' m');
      /* SEMPRE dilloSubito, anche per la panchina. quiVicino() si segna
         che l'ha detto e poi tace due minuti su quel riferimento: se
         intanto dillo() lo butta — il respiro, «solo monumenti», una
         domanda in sospeso — quel riferimento resta muto senza che
         nessuno l'abbia sentito. Provandolo nell'app è successo due
         volte: «REGOLA: mio-posto non va in servizi» e «ZITTO: sto
         aspettando una risposta», e lo scivolo non si è mai fatto
         sentire. E poi il respiro serve a limitare le NOSTRE chiacchiere:
         questi punti li ha messi lui, uno per uno, apposta. */
      if (rif) { dilloSubito(rif); return; }
    }

    /* SE SI STA FACENDO UNA PASSEGGIATA, PARLA LA PASSEGGIATA. Una tappa per
       volta: se intanto parlasse anche il racconto, al Battistero si
       sentirebbero due voci dire due cose diverse sullo stesso luogo. La
       strada, la scena e l'emergenza restano, perché quelle servono sempre. */
    if (passeggiata.inCorso()) {
      var dove = { lat: s.lat, lon: s.lon, direzione: s.direzione, direzioneBuona: s.direzioneBuona };
      var pp = passeggiata.passo(dove);
      if (pp) { dillo(pp); return; }
      /* e fra una tappa e l'altra, il filo che le lega: esce come cenno,
         quindi una svolta o un'emergenza gli passano sopra. */
      var f = passeggiata.filo(dove, Date.now());
      if (f) dillo(f);
      return;
    }
    /* QUI C'È UN PERCORSO. «Quando camminando mi avvicino a un percorso
       potremmo dire: qui c'è il percorso Bernini o Borromini», e «secondo
       me i percorsi devono essere legati alla posizione» (Vince, 23/10).
       Solo in Turismo e solo a piedi: le regole di quando si offre e di
       quante volte stanno in parti/passeggiata.js. Esce come cenno, quindi
       una svolta o un'emergenza gli passano sopra. */
    /* ============================================================
       IL TURISTA NON SA CHE I PERCORSI ESISTONO — 14/11/2026
       Vince: «immagina sei un turista che gira per roma e ha il suo
       telefono con le cuffie e vuole conoscere roma», e «trovare il
       modo per rendere agevole per un turista trovarli e seguirli».
       A Roma di percorsi ce ne sono 31 e si chiedono dicendo
       «percorsi» — ma la domanda «vuoi fare un percorso?» si fa solo
       in Utilita' (in Turismo non si chiede niente, si racconta), e
       «qui c'e' il percorso» parte solo se hai una tappa entro 150
       metri. Un turista appena sceso in piazza Venezia non lo sapeva.
       Allora una riga sola, la prima volta, e NON una domanda: quanti
       ce n'e' qui intorno e come si chiedono. Poi tace: chi vuole,
       chiede. */
    /* E PRIMA SI PARLA DEL POSTO DOVE SEI. Vince: «ma davanti alla
       fontana di trevi descrive la fontana di trevi o parla dei
       percorsi?». Davanti a Trevi la prima cosa e' Trevi: la riga dei
       percorsi aspetta che l'app abbia gia' raccontato qualcosa. */
    if (modo === 'cultura' && !percorsiAnnunciati && raccontiDetti > 0 &&
        s.aPiedi !== false) {
      percorsiAnnunciati = true;
      try {
        var qui2 = (passeggiata.vicine({ lat: s.lat, lon: s.lon }) || [])
                     .filter(function (x) { return x.m <= 2000; });
        if (qui2.length) {
          voce.parla('Qui ci sono ' +
                     (qui2.length === 1 ? 'un percorso d\'arte'
                                        : qui2.length + ' percorsi d\'arte') +
                     ', il più vicino è «' + qui2[0].pa.n +
                     '». Quando vuoi, dimmi: percorsi.',
                     { livello: voce.GUIDA });
          diario('PERCORSI: ' + qui2.length + ' entro due chilometri, annunciati una volta');
        }
      } catch (e) {}
    }
    if (modo === 'cultura' && s.aPiedi !== false) {
      var off = passeggiata.quiCeIlPercorso({ lat: s.lat, lon: s.lon }, Date.now());
      if (off) { dillo(off); return; }
    }
    // e il racconto
    /* COME TI MUOVI DECIDE COSA SENTI: senza questo il racconto credeva
       di avere sempre davanti uno che cammina, e in macchina produceva
       cenni a ottanta passi che la regola poi buttava via in silenzio. */
    var d = racconto.prossimo({ qui: { lat: s.lat, lon: s.lon }, intorno: lista, modo: modo,
                                direzioneBuona: s.direzioneBuona,
                                aPiedi: s.aPiedi,
                                /* fermo lo decide il contapassi, non il GPS */
                                fermo: s.fermo,
                                cardinale: null });
    if (d) {
      dillo(d);
      if (modo === 'cultura') raccontiDetti++;
      fermoDetto = s.fermo ? Date.now() : fermoDetto;
    } else if (s.fermo) rispondiAlFermo(s);
  });

  /* ============================================================
     SE TI FERMI, QUALCOSA SI DICE — E NON LA STESSA COSA NEI DUE MODI
     «E se mi fermo cinque secondi inizia la descrizione» — «ma non può
     stare zitta» — «inoltre una cosa è utilità, un'altra turismo»
     (Vince, 28/10).
     Il contapassi dice «fermo» dopo cinque secondi (FERMO_PER, ed era
     cinque anche prima: erano le FRASI a dire «fermati dieci secondi»).
     Quando il racconto non ha niente, fin qui scendeva il silenzio:
     in Turismo perche' intorno non c'era un monumento da raccontare, in
     Utilita' perche' la scena voleva almeno due pezzi nuovi.
     Adesso:
       UTILITA' — la scena, com'e' il posto: la forma della piazza, la
         strada, gli alberi, gli attraversamenti, i servizi. Basta un
         pezzo.
       TURISMO — quello che hai DAVANTI, com'e' fatto: alto come un
         palazzo di quattro piani, di travertino, con il portico. E' la
         descrizione orientativa, che in Turismo e' ammessa e non e'
         storia dell'arte: e' cosa ti sta davanti.
     E non si ripete: una volta per sosta, e non piu' di una ogni mezzo
     minuto. ============================================================ */
  var fermoDetto = 0;
  var FERMO_RIPOSO = 30000;
  /* DA FERMO SI DICE UNA VOLTA, POI SI TACE — Vince, 7/11: alla domanda
     «quante volte deve descriverti quello che hai intorno, da fermo?» ha
     scelto «una volta, poi tace». Il diario delle 12:39–12:46: seduto a
     casa, «sei sempre in via dei Corazzieri» QUINDICI volte in sette
     minuti. Riparla quando ti sei spostato di 25 metri, o se glielo
     chiedi. */
  var fermoDettoDove = null, mioDettoDove = {};
  var FERMO_SPOSTATO = 25;
  /* «QUI INTORNO NON HO NIENTE DA RACCONTARE» SI DICE UNA VOLTA.
     29/10, Laurentina: su 34 frasi, QUINDICI erano questa, una ogni
     trenta secondi. «Non può stare zitta» voleva dire che fermandosi
     deve dire quello che c'è, non che deve ripetere di non avere niente
     da dire: alla seconda volta è peggio del silenzio.
     Si dice la prima volta, e poi non più finché non ti sei spostato di
     centocinquanta metri — cioè finché non sei in un altro posto. */
  var NIENTE_DA_DIRE_DA = 150;
  var nienteDaDireDove = null;
  /* ---------- LO STESSO PALAZZO NON SI DESCRIVE DUE VOLTE ---------- 05/11/2026
     Latina, 17:08:39 → 17:33:45: «La chiesa dell'Immacolata Concezione:
     bassa, meno di due piani» detta QUARANTASEI volte su 59 frasi, una
     ogni 33 secondi per venticinque minuti. E il 4/11, in Utilita', una
     frase ripetuta 119 volte: il difetto non era nuovo, ripeteva roba di
     servizio e non si notava.
     Il riposo di mezzo minuto c'era e funzionava; quello che mancava era
     la memoria di COSA si e' già descritto. Qui sotto si scorrevano i
     cinque vicini e si prendeva il primo con le misure: a ogni sosta,
     sempre lui.
     Adesso i luoghi già descritti si segnano e si salta al prossimo.
     L'elenco si svuota quando ti sei spostato di centocinquanta metri,
     come per il «niente da raccontare»: in un altro posto e' un'altra
     cosa, e tornando domani te la racconta di nuovo. */
  var giaDescritti = {};
  var giaDescrittiDove = null;
  function nomeDelLuogo(p) { return String((p && (p.id || p.n)) || ''); }
  function scordaIDescritti(s) {
    if (giaDescrittiDove &&
        posizione.dist(giaDescrittiDove.lat, giaDescrittiDove.lon, s.lat, s.lon) < NIENTE_DA_DIRE_DA) return;
    giaDescrittiDove = { lat: s.lat, lon: s.lon };
    giaDescritti = {};
  }
  function rispondiAlFermo(s) {
    if (!acceso || !hoLaParola || staAspettando()) return;
    if (guida.meta()) return;                 // in viaggio comanda la guida
    if (voce.staParlando() || voce.inCoda().length) return;
    if (Date.now() - fermoDetto < FERMO_RIPOSO) return;
    if (s.prec > 50) return;                  // senza sapere dove sei, non si descrive
    if (modo === 'servizi') {
      if (fermoDettoDove && posizione.dist(fermoDettoDove.lat, fermoDettoDove.lon, s.lat, s.lon) < FERMO_SPOSTATO) return;
      fermoDetto = Date.now();
      var sc = scena.descrivi({ qui: { lat: s.lat, lon: s.lon }, direzione: s.direzione,
                                direzioneBuona: s.direzioneBuona, strada: ultimaVia,
                                mappa: SERVIZI, fermo: true, modo: modo });
      if (sc) { fermoDettoDove = { lat: s.lat, lon: s.lon }; dillo(sc); return; }
      /* ---------- NON SI STA ZITTI ---------- 31/10/2026
         «Una app che descrive, che non parla» (Vince). Qui finiva: 13
         volte in quindici minuti, con 110 punti intorno. Adesso, se la
         descrizione non ha niente di nuovo, si fa un ripasso: la via
         sotto i piedi e la cosa piu' vicina. */
      var rip = scena.comunqueQualcosa({ qui: { lat: s.lat, lon: s.lon }, direzione: s.direzione,
                                         direzioneBuona: s.direzioneBuona, strada: ultimaVia,
                                         mappa: SERVIZI });
      if (rip) {
        fermoDettoDove = { lat: s.lat, lon: s.lon };
        diario('FERMO: niente di nuovo, faccio un ripasso (una volta sola, finche\' non ti sposti)');
        dillo(rip); return;
      }
      diario('FERMO: in Utilita non c\'era niente da descrivere');
      return;
    }
    /* ============================================================
       PIU' STAI FERMO, PIU' TI RACCONTA — 14-15/11/2026
       Vince: «ma più sto fermo davanti ad un monumento più in
       automatico continua a parlare», «si ma deve descrivere il
       monumento», «e non deve accavallarsi con quello che c'è intorno».
       Davanti al Colosseo uno sta venti minuti, e dover dire «ancora»
       ogni volta non e' una visita: e' un'interrogazione.
       E VIENE PRIMA DI TUTTO IL RESTO: finche' il monumento che stai
       guardando ha qualcosa da dire, l'app continua QUELLO. Le altre
       cose intorno aspettano: accavallare la chiesa di fianco mentre
       racconti la facciata e' il modo di non far capire niente.
       L'ordine dentro il monumento e' arte e architettura prima, storia
       dopo: lo decide parti/racconto.js. */
    if (racconto.inCorso()) {
      var piu = null;
      try {
        piu = racconto.approfondisci({ qui: { lat: s.lat, lon: s.lon },
                                       intorno: vicini(), modo: modo });
      } catch (e) { piu = null; }
      if (piu && piu.testo && piu.tipo !== 'finito' && piu.tipo !== 'niente') {
        diario('FERMO: stai fermo davanti a ' +
               ((piu.luogo && piu.luogo.n) || 'un monumento') + ', continuo con quello');
        dillo(piu);
        return;
      }
    }
    /* TURISMO: com'e' fatto quello che hai davanti. */
    var vicini0 = vicini();
    scordaIDescritti(s);
    for (var i = 0; i < vicini0.length && i < 5; i++) {
      var p = vicini0[i].p;
      /* i dati di com'e' fatto: altezza, piani, larghezza, materiali,
         forme. Senza quelli non c'e' una descrizione da dare. */
      if (!(p.h || p.pi || p.l || (p.mat && p.mat.length) || (p.frm && p.frm.length))) continue;
      if (giaDescritti[nomeDelLuogo(p)]) continue;   // già descritto in questa sosta
      var f = descrizione.frase({ n: p.n, t: p.t, dove: '', metri: 0,
                                  altezza: p.h, piani: p.pi, larghezza: p.l,
                                  materiali: p.mat, forme: p.frm,
                                  catalogo: p.cf, pianta: p.pl });
      if (f && f.testo) {
        fermoDetto = Date.now();
        giaDescritti[nomeDelLuogo(p)] = true;
        diario('FERMO: descrivo ' + p.n + ' (già descritti qui: ' +
               Object.keys(giaDescritti).length + ')');
        dillo({ tipo: 'scheda-orientativa', luogo: p, livello: 'guida', testo: f.testo });
        return;
      }
    }
    fermoDetto = Date.now();
    if (nienteDaDireDove &&
        posizione.dist(nienteDaDireDove.lat, nienteDaDireDove.lon, s.lat, s.lon) < NIENTE_DA_DIRE_DA) {
      diario('FERMO: niente da raccontare, e l\'ho già detto qui');
      return;
    }
    nienteDaDireDove = { lat: s.lat, lon: s.lon };
    diario('FERMO: in Turismo niente da raccontare qui');
    voce.parla('Qui intorno non ho niente da raccontare.', { livello: voce.GUIDA });
  }

  // la vigilanza: se la posizione non arriva, si parla
  posizione.vigila(function (comeVa) {
    if (comeVa === 'cerco') {
      voce.parla('Sto ancora cercando la tua posizione. Se sei al chiuso, prova a uscire.', { livello: voce.GUIDA });
    }
  }, 12000);

  /* ---------- i comandi ---------- */
  var PAROLE = {
    ancora: ['ancora', 'approfondisci', 'di piu', 'raccontami', 'dimmi di piu', 'continua'],
    avanti: ['avanti', 'vai oltre', 'prossimo', 'salta'],
    ferma: ['ferma', 'basta', 'silenzio', 'zitto', 'stop'],
    dove: ['dove sono', 'dove mi trovo', 'in che strada sono'],
    /* LE PAROLE, NON LE FRASI. Il 16/10 Vince ha chiesto tre volte, a voce:
       «mi puoi descrivere che c'è intorno», «mi puoi dire i numeri civici
       cosa c'è intorno», «oltre agli attraversamenti mi puoi descrivere…» —
       e l'app è rimasta zitta tutte e tre, perché cercava la frase esatta.
       Chi parla non ripete una formula: si riconosce la parola che conta. */
    intorno: ['intorno', 'descriv', 'cosa c e', 'che c e', 'elenco', 'cosa vedi'],
    civico: ['civic', 'che numero', 'numero sono', 'numero siamo'],
    negozi: ['negozi', 'un negozio', 'negozio', 'che negozi', 'botteghe'],
    casamia: ['dove abito', 'dov e casa', 'qual e casa', 'che indirizzo ho', 'casa mia dov'],
    turismo: ['turismo', 'turista'],
    /* e i modi di dirlo: «passa in utilita'», «modalita' utilita'»,
       «mettimi in servizi». Il 29/10 Vince ci ha provato e l'app non
       cambiava: il difetto era un altro (valevano solo alla porta), ma
       le parole tanto vale tenerle larghe. */
    utilita: ['utilita', 'servizi', 'utilit'],
    /* LA LETTURA. «Scritto» da solo tiene tutte le forme in cui la gente la
       chiede — «che c'è scritto», «cosa c'è scritto qui», «leggimi quello
       che è scritto» — e «cartello» la frase più naturale di tutte. */
    leggi: ['leggi', 'scritto', 'cartello', 'targa', 'citofono'],
    aiuto: ['aiuto', 'comandi', 'che posso dire'],
    /* CHIUDERE A VOCE. «La app deve aprirsi e chiudersi facilmente,
       vocalmente ed agevolmente» (Vince, 23/10, regola 3). Il 22/10 la
       sorella di Vince l'ha disinstallata perche' non trovava il modo di
       uscirne. Aprirla a voce lo fa gia' il telefono — «Ehi Siri, apri
       Yourbea» — chiuderla no, e tocca a noi. */
    /* niente elenco di parole per questo: «chiudi» dentro una frase
       qualunque chiuderebbe l'app. Provato al banco, «chiudi il
       microfono» e «chiudi la finestra» la chiudevano. Serve che la
       frase SIA il comando, non che lo contenga: la regola sta piu'
       sotto, in CHIUDI_TUTTO. */
    /* CHE COSA VUOI SENTIRE. «Deve essere facilmente accessibile, che io
       dico solo monumenti» (Dario, 16/10). Si riconosce la parola che
       conta — «solo monumenti», «soltanto i monumenti», «niente negozi» —
       e la via di ritorno, «dimmi tutto», perche' una strada che si chiude
       e non si riapre e' una trappola. */
    solomonumenti: ['solo monument', 'soltanto monument', 'solo i monument',
                    'soltanto i monument', 'niente negozi', 'solo le cose belle'],
    dimmitutto: ['dimmi tutto', 'raccontami tutto', 'dimmi di nuovo tutto',
                 'voglio sentire tutto', 'torna a dirmi tutto']
  };
  function normalizza(t) {
    return String(t || '').toLowerCase()
      .replace(/[àá]/g, 'a').replace(/[èé]/g, 'e').replace(/[ìí]/g, 'i')
      .replace(/[òó]/g, 'o').replace(/[ùú]/g, 'u')
      .replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim();
  }
  /* LE IPOTESI SI PROVANO IN FILA, e ci si ferma alla prima capita.
     Se nessuna e' un comando, si esegue comunque la PRIMA: e' quella che
     il riconoscitore ritiene piu' probabile, ed e' lei che deve arrivare
     a chi segna un contributo a voce («qui c'e' un albero») — li' contano
     le parole sue, non la somiglianza con un comando. */
  /* ---------- NEL DIARIO NON FINISCONO LE CONVERSAZIONI ---------- 05/11/2026
     Il diario di Vince del 5/11, 19:40-19:43: il microfono sempre aperto
     ha scritto parola per parola quello che si diceva intorno — nomi,
     un appuntamento in questura — e il diario si manda su WhatsApp.
     Un comando e' corto, o comincia col nome dell'app: quello si scrive,
     perche' e' cosi' che si trovano le storpiature («Europea stop»). Una
     frase lunga senza il nome e' una conversazione: se ne scrive solo
     quante parole aveva. */
  function perIlDiario(testo) {
    var t = String(testo || '').trim();
    var parole = t.split(/\s+/).filter(Boolean).length;
    if (parole <= 5 || /\b(you|ur|eu)\s*r?bea\b|yourbea|urbea|europea/i.test(t)) return t;
    return '[una frase di ' + parole + ' parole, non per me: non la scrivo]';
  }
  function comandoFraLeIpotesi(ipotesi) {
    var lista = (ipotesi || []).filter(function (x) { return String(x || '').trim(); });
    if (!lista.length) return false;
    /* OGNI FRASE SENTITA VA NEL DIARIO — 05/11/2026. Prima si scriveva
       solo quando le ipotesi erano piu' d'una: Safari ne da' quasi
       sempre una sola, e nei diari di Maria e del tester di Latina non
       c'era MAI una riga SENTITO. Non si poteva sapere se il microfono
       era sordo o se capiva male. */
    diario((lista.length > 1 ? 'SENTITO, le ipotesi: ' : 'SENTITO: ') + lista.map(perIlDiario).join(' | '));
    /* PRIMA si cercano i comandi in TUTTE e tre — compresa la prima:
       se la prima si prendesse anche la strada del «questa non l'ho
       capita», risponderebbe li' e la fila non arriverebbe mai alla
       seconda. E' proprio il caso che vogliamo chiudere. */
    for (var i = 0; i < lista.length; i++) {
      if (comando(lista[i], true)) {
        if (i > 0) diario('COMANDO: ha funzionato l\'ipotesi numero ' + (i + 1) + ' — ' + lista[i]);
        return true;
      }
    }
    /* nessuna era un comando: vale la prima, con tutto quello che comando()
       fa anche quando non riconosce (segnare un contributo, rispondere a
       chi ci parlava). */
    return comando(lista[0]);
  }

  /* `soloComandi`: quando si sta provando la SECONDA o la TERZA ipotesi
     del riconoscitore, si accettano solo i comandi veri. Senza questo,
     un'ipotesi fantasiosa che «sembra rivolta a noi» farebbe rispondere
     «questa non l'ho capita» e la fila si fermerebbe li', proprio come
     se avesse funzionato. */
  /* ---------- «PUOI PORTARMI AL PALA BIANCHINI» ----------
     Latina, 30/10/2026, 16:00:48. La prima cosa che Vince ha chiesto, e
     la risposta è stata «Questa non l'ho capita»: tutti i riconoscitori
     cercano «portami», e lui ha detto «puoi portarmi» — che è come si
     parla a qualcuno, non a un telecomando.
     Qui la cortesia si scioglie UNA VOLTA, all'ingresso, così i cinque
     punti che cercano «portami» non vanno toccati. Si riscrivono solo
     forme che oggi non fanno NIENTE: quello che già funziona non passa
     da qui. */
  function scioglieCortesia(testo) {
    return String(testo || '')
      .replace(/\b(?:mi\s+)?(?:puoi|potresti|riesci a|vuoi)\s+(?:mi\s+)?port(?:armi|arci|are)\b/gi, 'portami')
      .replace(/\b(?:mi|ci)\s+port(?:i|erebbe|eresti)\b/gi, 'portami')
      .replace(/\bport(?:armi|arci)\b/gi, 'portami')
      .replace(/\b(?:vorrei|voglio|devo|dovrei|ho bisogno di)\s+andare\b/gi, 'devo andare')
      .replace(/\b(?:mi\s+)?(?:puoi|potresti)\s+accompagnar(?:mi|ci)\b/gi, 'accompagnami')
      .replace(/\baccompagnarmi\b/gi, 'accompagnami');
  }

  function comando(testo, soloComandi) {
    riparlo('mi hai detto qualcosa');
    testo = scioglieCortesia(testo);
    var t = normalizza(testo);
    /* IL TESTO COME L'HA DETTO, accanto a quello sbassato. normalizza()
       butta via tutto quello che non e' una lettera, apostrofi compresi:
       al banco «qui c'è un attraversamento» si era segnato «qui c e un
       attraversamento», e quelle sono le parole SUE — REGOLA 2 dei
       percorsi. Chi riconosce i comandi lavora sullo sbassato; chi tiene
       le sue parole lavora su questo. */
    var grezzo = String(testo || '').trim();
    if (!t) return false;
    if (!soloComandi) diario('COMANDO: ' + perIlDiario(t).slice(0, 60));
    /* una frase e' arrivata dentro i dieci secondi del gesto: alla fine
       non si dira' «non ho sentito» */
    if (!soloComandi && Date.now() < alLaBoccaFino) sentitoDopoIlGesto = true;
    /* ---------- IL NOME DA SOLO VUOLE UN «DIMMI» ---------- 19/11/2026
       «quando chiamo yourbea la app potrebbe dire: dimmi — per segnalare
       che l'orecchio e' pronto» (Vince).
       Chi non vede non ha modo di sapere se il microfono sta ascoltando:
       finora, chiamandola per nome e basta, non succedeva niente, e
       l'unico modo di scoprire se ti sentiva era dire tutta la frase e
       vedere se rispondeva. Oggi, dopo i venti minuti da sorda, questa
       e' anche la prova che l'orecchio e' vivo: una parola, e lei
       risponde. */
    if (!soloComandi && !senzaIlNomeDavanti(grezzo).trim()) {
      diario('CHIAMATA: mi ha chiamato per nome, dico «dimmi»');
      voce.parla(modi.dimmi ? modi.dimmi() : 'Dimmi.',
                 { livello: voce.GUIDA, ancheSeUguale: true });
      apriAscolto();
      return true;
    }
    /* ha(): o il nome di un gruppo di PAROLE, o le frasi scritte lì per lì —
       si usano tutt'e due gli stili qui sotto. Scritta che accettava solo i
       gruppi, `ha('portami a casa', ...)` cercava il gruppo «portami a casa»,
       non lo trovava e SCOPPIAVA: da lì in giù non funzionava più nessun
       comando parlato — né «ancora», né «avanti», né «dove sono». */
    function ha() {
      var quali = [].slice.call(arguments);
      return quali.some(function (k) {
        var frasi = PAROLE[k] || [k];
        if (frasi.some(function (p) { return t.indexOf(p) >= 0; })) return true;
        /* e nella lingua del turista: l'ascolto alterna italiano e la
           sua lingua, quindi qui puo' arrivare «bring mich nach Hause»
           invece di «portami a casa». L'italiano vale sempre. */
        return lingua.suoComando(k, t) || lingua.suoComando(k, grezzo);
      });
    }

    /* SCEGLIERE LA LINGUA A VOCE — 28/10/2026, Vince: «dove si sceglie?».
       Di suo l'app prende la lingua del telefono: per un cieco e' la cosa
       giusta, non deve cercare niente. Ma un telefono in inglese in mano
       a un tedesco, o una prova, hanno bisogno di un modo — e dev'essere
       a voce, come tutto il resto. Si dice nella lingua che si vuole
       («sprich deutsch», «speak english») oppure in italiano («parla
       tedesco»), perche' chi la chiede magari l'italiano non lo sa. */
    var CHIESTA = {
      it: /\b(italiano|italian|italienisch|italien)\b/, de: /\b(deutsch|tedesco|german)\b/,
      en: /\b(english|inglese|englisch|anglais)\b/, fr: /\b(francais|français|francese|french)\b/,
      es: /\b(espanol|español|spagnolo|spanish)\b/, nl: /\b(nederlands|olandese|dutch)\b/,
      pl: /\b(polski|polacco|polish)\b/, cs: /\b(cesky|čes|ceco|czech)\b/,
      zh: /(中文|cinese|chinese)/, ro: /\b(romana|română|rumeno|romanian)\b/,
      pt: /\b(portugues|português|portoghese|portuguese)\b/, da: /\b(dansk|danese|danish)\b/,
      hu: /\b(magyar|ungherese|hungarian)\b/, sv: /\b(svenska|svedese|swedish)\b/,
      ja: /(日本語|giapponese|japanese)/, ru: /(русский|russo|russian)/,
      ko: /(한국어|coreano|korean)/, nb: /\b(norsk|norvegese|norwegian)\b/,
      fi: /\b(suomi|finlandese|finnish)\b/, el: /(ελλην|greco|greek)/,
      ar: /(العربية|arabo|arabic)/
    };
    /* «MANDA IL DIARIO» A VOCE — 05/11/2026. Il tasto stava in fondo al
       cassetto, e chi non vede il cassetto non lo apre. Il browser apre
       la condivisione solo dopo un tocco: quindi si chiede quello. */
    if (/\b(manda|mandami|invia|spedisci|condividi)\b.*\bdiario\b/.test(t)) {
      mandaIlDiario(true);
      return true;
    }
    if (/\b(parla|parlare|lingua|speak|sprich|sprache|language|parle|habla|idioma)\b/.test(t)) {
      for (var qq in CHIESTA) {
        if (!Object.prototype.hasOwnProperty.call(CHIESTA, qq)) continue;
        if (!CHIESTA[qq].test(t)) continue;
        lingua.cambia(qq).then(function (fatta) {
          voce.parla(fatta === 'it' ? 'Parlo italiano.' : 'Va bene.',
                     { livello: voce.GUIDA, ancheSeUguale: true });
          diario('LINGUA: chiesta a voce → ' + fatta);
        });
        return true;
      }
    }

    /* ---------- SI CAMBIA MODO ANCHE DA DENTRO ----------
       29/10, Vince: «sono uscito dall'app e non riuscivo a passare in
       modalita' utilita'». Il diario gli da' ragione: dieci «ENTRATO in
       Turismo» e nemmeno un «ENTRATO in Utilita'», perche' questi due
       comandi stavano dentro «se la porta e' ancora aperta» — valevano
       solo prima di entrare. Una volta dentro, dire «utilita'» non
       faceva niente, e per cambiare bisognava chiudere l'app.
       Adesso valgono sempre. E se sei gia' in quel modo, lo dice invece
       di ricominciare da capo. */
    if (ha('turismo')) {
      if (modo === 'cultura' && acceso) {
        voce.parla('Sei già in Turismo.', { livello: voce.GUIDA, ancheSeUguale: true });
      } else { diario('MODO A VOCE: Turismo'); entra('cultura'); }
      return true;
    }
    if (ha('utilita')) {
      if (modo === 'servizi' && acceso) {
        voce.parla('Sei già in Utilità.', { livello: voce.GUIDA, ancheSeUguale: true });
      } else { diario('MODO A VOCE: Utilità'); entra('servizi'); }
      return true;
    }
    /* «annulla»: ferma la chiamata al 112 nei cinque secondi che ha di
       conto alla rovescia. Dario: «per poco non ho chiamato il 112». */
    if (/^(?:annulla|non chiamare|aspetta|no aspetta|ferma tutto)$/.test(t)) {
      fermaLeMosse();
      voce.parla('Va bene, non chiamo nessuno.', { livello: voce.EMERGENZA, ancheSeUguale: true });
      return true;
    }
    /* CHIUDERE VIENE PRIMA DI ZITTIRE — 28/10/2026
       «Non mi ha fatto chiudere l'app vocalmente», detto da Vince piu'
       volte. Non era il microfono e non era il riconoscitore: `ferma`
       contiene «ferma», «basta», «stop», e `ha()` cerca la parola DENTRO
       la frase. Cosi' «yourbea fermati» trovava «ferma» QUI, faceva
       silenzio, e la regola della chiusura — quattrocentocinquanta righe
       piu' in basso — non la raggiungeva mai. Misurato nel browser il
       28/10: «yourbea chiudi» e «ho finito» dicevano «Chiudo. A presto.»,
       «yourbea fermati» e «basta» non facevano niente.
       (Il 25 avevo allargato la regola della chiusura per far entrare
       «affermati»: era giusto, ma inutile, perche' li' non si arrivava.)
       UNA PAROLA SOLA NON CHIUDE. «basta», «ferma», «stop», «zitto»,
       «silenzio» dette da sole restano quello che sono sempre state —
       «adesso taci» — perche' chiudere l'app a uno che cammina al buio
       non si fa per una parola che puo' voler dire due cose. Con
       qualunque altra cosa intorno («basta yourbea», «basta, siamo
       arrivati») la frase e' una chiusura, e chiude. */
    if (!/^(?:basta|ferma|stop|zitto|zitta|silenzio)$/.test(t) &&
        CHIUDI_TUTTO.test(t) && !NON_CHIUDE.test(t)) {
      chiudiTutto();
      return true;
    }
    /* ============================================================
       «FERMATA» NON E' «FERMA»
       30/10, Via Laurentina, 10:15:09. «Portami a casa» aveva guidato
       per tre minuti e mezzo — sei svolte, l'ultima su Piazzale Giulio
       Douhet — e poi, per sette minuti e mezzo fino a casa, non ha
       detto piu' una parola: ne' una svolta, ne' «sei arrivato». A casa
       c'e' arrivato Vince e l'ha detto a lei.
       Non si era rotto niente: lui aveva detto «la fermata autobus euro
       Laurentina Africa» per sapere della fermata. ha('ferma') cerca
       «ferma» DENTRO la frase, e «fermata» la contiene: quindi questo
       ramo ha preso quella domanda per «fermati», ha chiamato
       guida.lascia() e ha buttato il percorso. Alle 10:14:51 c'era
       stato l'ultimo filo; FILO e' 20 secondi, il successivo era dovuto
       alle 10:15:11, e il comando e' arrivato due secondi prima.
       Due difetti in una riga, e si chiudono entrambi:
       1. le parole che fermano si cercano INTERE — \bferma\b non sta in
          «fermata», ne' in «fermate», «affermare», «confermo»;
       2. lasciare un percorso non si fa in silenzio. Chi non vede non
          ha modo di accorgersene: cammina e aspetta una voce che non
          arrivera' piu'. Adesso si dice.
       ============================================================ */
    /* «affermati» e' «fermati» con la a attaccata dal riconoscitore (26/10,
       «Curve affermati»): dal 17/12 non chiude piu' l'app, quindi deve
       zittire qui, se no cade nel «questa non l'ho capita». */
    if ((ha('ferma') || /\baffermati\b/.test(t)) &&
        /\b(?:ferma|fermati|affermati|basta|silenzio|zitto|zitta|stop)\b/.test(t)) {
      fermaLeMosse(); voce.ferma('mi hai detto di fermarmi');
      var mollata = guida.lascia();
      if (mollata) dilloSubito(mollata);
      /* «ferma» durante una passeggiata la lascia, e si dice: se si zittisse
         soltanto la voce, l'app resterebbe a seguire un giro che l'utente
         ha lasciato, e al primo monumento ricomincerebbe da sé.
         Ma «zitto» e «silenzio» no: quelli vogliono dire «non parlare
         adesso», e la passeggiata resta. Quali parole lasciano il giro lo
         decide la parte, dove è provato. */
      var q = passeggiata.dallaVoce(t);
      if (q && q.cosa === 'ferma') {
        var lascio = passeggiata.ferma();
        if (lascio) dilloSubito(lascio);
      }
      /* ============================================================
         «FERMATI» NON SA SE VUOI IL SILENZIO O LA FINE — 23/12/2026
         EUR, 11:29. Tre tentativi di chiuderla a voce — «Fermati»
         (11:29:28), «Gli europei fermati» (11:29:41), «Your bea fermati»
         (11:29:46) — tutti e tre sentiti e trascritti giusti, e NESSUNA
         risposta: zero parole, zero chiusura. Alle 11:29:48 Vince ha
         premuto il tasto Ferma, e il congedo del quaderno («Alla
         prossima, Vincenzo» e SPENTO) lo dice il bottone, non il
         comando.
         Il 17/12 «fermati» l'avevamo tolto dalla chiusura per il motivo
         giusto: il 16/12 a Latina (15:56:04) gli aveva chiuso l'app in
         mezzo alla strada mentre voleva solo farla tacere. Le due cose
         da una parola sola non si indovinano, quindi non si indovinano:
         si CHIEDE. Lei tace — il silenzio arriva comunque, subito — e
         poi domanda. Un «si» chiude, qualunque altra cosa no, e
         l'attesa scade da se' in trenta secondi (ATTESA_VIVE).
         SOLO per «ferma / fermati / affermati». «Zitto», «zitta»,
         «silenzio» e «basta» vogliono dire «non parlare adesso»: a chi
         chiede silenzio non si risponde con una domanda. La divisione
         fra le due famiglie era gia' in questo ramo (il percorso lo
         lasciano le prime e non le seconde), e resta la stessa. */
      if (/\b(?:ferma|fermati|affermati)\b/.test(t)) {
        inAttesaDi = { da: Date.now(), cosa: 'chiudo-o-no' };
        voce.parla('Vuoi che chiuda?', { livello: voce.GUIDA, ancheSeUguale: true });
        diario('FERMATI: taccio, e chiedo se devo chiudere');
      }
      return true;
    }
    /* «messaggio» da solo, subito dopo «avvisa»: ferma la chiamata e manda
       lo scritto. È la seconda strada della doppia opzione. */
    if (/^(?:messaggio|il messaggio|manda il messaggio|scrivi|whatsapp)$/.test(t) && contatto && contatto.telefono) {
      fermaLeMosse();
      var sm = posizione.leggi();
      dilloSubito(emergenza.avvisaContatto({ via: ultimaStrada || '', lat: sm.lat, lon: sm.lon }));
      return true;
    }
    // l'emergenza viene prima di tutto
    var s0 = posizione.leggi();
    /* SEMPRE, anche senza la via. Prima si passava `null` quando la strada
       non si sapeva, e così si buttavano via anche le coordinate: a chi
       chiama i soccorsi resta meglio dire due numeri che niente.
       E con quello che ha intorno: «per i non vedenti la descrizione del
       luogo in cui si è» (Vince, 23/10). All'operatore del 112 «davanti
       alla basilica, accanto alla fontana» dice più di un civico, e chi
       non vede non può guardarsi intorno per rispondere. */
    var dove0 = { via: ultimaStrada, lat: s0.lat, lon: s0.lon, accanto: cosaHoIntorno() };
    var em = emergenza.comando(t, dove0);
    if (em) {
      if (em.tipo === 'cerca') {
        /* «FARMACIA CORSETTI» (diario del 6/11, 17:02): la frase arriva qui,
           e qui si teneva solo il tipo — il nome si perdeva prima ancora di
           cercare. Se oltre al tipo c'e' un nome, si cerca col nome e non si
           annuncia «la piu' vicina». */
        var nomeEm = ilNomeOltreIlTipo(t, em.cosa).filter(function (w) { return !TIPI_DETTI[w]; });
        if (nomeEm.length) {
          diario('CHIESTO: ' + em.cosa + ' — «' + nomeEm.join(' ') + '»');
          portamiA(em.cosa + ' ' + nomeEm.join(' '));
          return true;
        }
        portamiA(em.cosa); dilloSubito(em); return true;
      }
      /* chiede di avvisare qualcuno di cui non ho il numero: lo dico e apro
         subito il posto dove scriverlo, se no resta una frase e basta. */
      if (em.tipo === 'chi-e') {
        /* il numero lo ha il telefono: si guarda lì prima di chiederlo */
        if (chiediAllaRubrica(em.nome, /messaggio|whatsapp|scrivi/.test(t) ? 'messaggio' : 'chiamata')) return true;
        dilloSubito(em);
        apriCassetto(true);
        var rc = el('riga-contatto'); rc.hidden = false;
        el('contatto-nome').value = maiuscolaNome(em.nome);
        el('contatto-tel').focus();
        return true;
      }
      dilloSubito(em); return true;
    }
    if (metaInDubbio && /^(?:si|si grazie|va bene|esatto|confermo|quello)$/.test(t)) {
      var m2 = metaInDubbio; metaInDubbio = null;
      /* il «true» in coda: ha già detto sì. Senza, la domanda dei venti
         chilometri (vedi partiVerso) tornerebbe a ogni conferma e non si
         partirebbe mai. */
      partiVerso(m2, { lat: posizione.leggi().lat, lon: posizione.leggi().lon,
                       direzione: posizione.leggi().direzione, direzioneBuona: posizione.leggi().direzioneBuona }, true);
      return true;
    }
    /* QUESTO VIENE PRIMA DI dalDettato E DI miei.dallaVoce, e non è
       un vezzo: provandolo nell'app vera, «registra casa» finiva nel
       giro dei contatti («Casa. Adesso dimmi il suo numero») e «fai il
       percorso casa medico» faceva partire la registrazione di un
       percorso camminato chiamato «casa medico». Chi arriva prima
       vince, e questi comandi sono più stretti degli altri due. */
    /* I POSTI MIEI. «Registra casa», «registra medico», «fai il percorso
       casa medico». Vengono PRIMA di «portami a»: «portami dal medico»
       deve trovare il punto che ha segnato lui, non un medico qualunque
       su OpenStreetMap a tre isolati. */
    /* I CONTRIBUTI alla mappa di tutti: «qui c'è un attraversamento con
       semaforo», «qui c'è Elite». Vengono prima dei posti miei perche'
       sono piu' stretti (cominciano per «qui c'è») e perche' non sono la
       stessa cosa: un posto mio lo sento solo io, un contributo lo
       sentono tutti. */
    var co0 = contributi.dallaVoce(grezzo);
    if (co0) {
      var sc0 = posizione.leggi();
      var ris0 = contributi.segna(co0, sc0.pronto
        ? { lat: sc0.lat, lon: sc0.lon, prec: sc0.prec, via: sc0.viaAgganciata || ultimaVia || '' }
        : null);
      if (ris0) {
        dilloSubito({ tipo: ris0.tipo === 'segnato' ? 'segnato' : 'niente',
                      livello: voce.GUIDA, testo: ris0.testo });
        return true;
      }
    }

    /* ---------- COL NOME DAVANTI NON CAPIVA ---------- 09/12/2026
       Vince ha chiesto che l'app insegni «Yourbea registra medico», col
       nome. Provando tutti i comandi che insegna, col nome davanti, uno
       non arriva: «yourbea che posti ho» rispondeva «Turismo o utilità?»,
       perche' le frasi dell'elenco in postiMiei sono ancorate a inizio
       riga (^che posti ho$) e il nome resta attaccato. I contributi
       invece lo tolleravano gia'.
       Si toglie il nome davanti, come si fa quando si cerca un posto. */
    var pq0 = posti.dallaVoce(senzaIlNomeDavanti(grezzo));
    if (pq0) {
      var sp0 = posizione.leggi();
      if (pq0.cosa === 'registra') {
        /* DURANTE UNA PASSEGGIATA REGISTRATA IL SEGNO VA SUL PERCORSO.
           «Durante il percorso è possibile registrare scivolo, percorso
           tattile, ostacolo, panchina» (Vince, 23/10): mentre si registra
           un percorso quei punti sono parte di quel percorso, e li tiene
           percorsiMiei. Fuori, sono riferimenti tuoi e basta. */
        if (miei.staRegistrando() && sp0.pronto) {
          var sg = miei.segna({ lat: sp0.lat, lon: sp0.lon }, pq0.nome);
          if (sg) { salvaIMiei(); dilloSubito(sg); return true; }
        }
        var d0 = posti.registra(pq0.nome, sp0.pronto
          ? { lat: sp0.lat, lon: sp0.lon, prec: sp0.prec } : null);
        if (d0.tipo === 'posto-segnato') {
          salvaIPosti();
          /* casa resta casa: «portami a casa» e il tasto grande guardano
             casaPunto, e non si spacca in due la stessa cosa. */
          if (/^casa( mia)?$/i.test(pq0.nome)) {
            casaPunto = { lat: sp0.lat, lon: sp0.lon };
            try { localStorage.setItem('yourbea2-casa-punto', JSON.stringify(casaPunto)); } catch (e) {}
          }
        }
        /* una RISPOSTA a un comando non si filtra mai: dillo() la
           passa per il respiro e per la regola di chi serve, e al
           banco nell'app vera «registra casa» restava muta. */
        dilloSubito(d0);
        return true;
      }
      if (pq0.cosa === 'elenco-posti') { dilloSubito(posti.elenco(sp0.pronto ? { lat: sp0.lat, lon: sp0.lon } : null)); return true; }
      if (pq0.cosa === 'butta') {
        var via = posti.butta(pq0.nome);
        salvaIPosti();
        voce.parla(via ? ('Tolto: ' + via.n + '.') : 'Quello non ce l\'ho.',
                   { livello: voce.GUIDA, ancheSeUguale: true });
        return true;
      }
      if (pq0.cosa === 'percorso-fra-chi') {
        voce.parla('Non so quali sono. Dimmi «Yourbea che posti ho» e te li elenco.',
                   { livello: voce.GUIDA, ancheSeUguale: true });
        return true;
      }
      if (pq0.cosa === 'percorso-fra') { ilPercorsoFra(pq0.da, pq0.a); return true; }
    }
    if (ha('manda i riferimenti', 'manda i miei riferimenti', 'manda i posti', 'manda i miei posti')) {
      mandaIRiferimenti(null);
      return true;
    }

    if (dalDettato(t, grezzo)) return true;
    /* LEGGERE: prima di «portami a» e delle passeggiate, perché «leggi il
       cartello» non è un posto dove andare; e prima di «intorno», perché
       «che c'è scritto» contiene «che c'è» e finirebbe a elencare i
       monumenti invece di leggere il cartello che hai in mano. */
    if (lettura.inCorso() && ha('ancora')) { diciLaLettura(lettura.ancora()); return true; }
    if (ha('leggi')) { leggiIlCartello(); return true; }
    /* «portami a casa» PRIMA del «portami a» generico: se no cercherebbe
       un posto che si chiama «casa», e ce ne sono a decine. */
    /* PRIMA di «portami a casa», se no «casa» da sola lo prenderebbe */
    /* ============================================================
       I PERCORSI SUOI, a voce. Tre comandi e basta: si comincia, si
       segna camminando, si finisce. Le parole sono le sue — «qui ho la
       panchina», «qui c'è un attraversamento» — non una formula da
       imparare. */
    /* TUTTO A VOCE. Le parole le riconosce la parte, dove sono provate
       (parti/percorsiMiei.js, 27 prove). Qui c'erano quattro espressioni
       scritte a mano e nessuna prova sopra: «manda il percorso del medico
       a Lucia» finiva per cercare un percorso chiamato «medico a lucia»,
       non lo trovava, e chiedeva «quale percorso?» a chi l'aveva appena
       detto. */
    var pv = miei.dallaVoce(grezzo);

    if (pv && pv.cosa === 'crea') {
      var sp0 = posizione.leggi();
      if (!sp0.pronto) {
        voce.parla('Prima devo sapere dove sei. Aspetta che trovo la posizione e ridimmelo.',
                   { livello: voce.GUIDA, ancheSeUguale: true });
        return true;
      }
      cominciaAMisurareIlPasso();
      dilloSubito(miei.comincia(pv.nome, { lat: sp0.lat, lon: sp0.lon }));
      return true;
    }

    if (pv && pv.cosa === 'segna' && miei.staRegistrando()) {
      var sp1 = posizione.leggi();
      dilloSubito(miei.segna({ lat: sp1.lat, lon: sp1.lon }, pv.nota));
      return true;
    }

    if (pv && pv.cosa === 'finito' && miei.staRegistrando()) {
      var fine = miei.finisci();
      salvaIMiei();
      dilloSubito(fine);
      if (fine && fine.percorso) finisciDiMisurareIlPasso(fine.percorso.metri || 0);
      /* IL NOME SI CHIEDE ALLA FINE, non all'inizio. «Crea percorso» e
         basta registrava un percorso senza nome: trova() non lo trovava
         piu' e l'elenco lo diceva vuoto. Chiederlo alla partenza vuol
         dire fermare uno che sta per camminare; alla fine e' fermo, e sa
         dove e' arrivato. */
      if (fine && fine.percorso && !fine.percorso.nome) {
        inAttesaDi = { da: Date.now(), cosa: 'nome-percorso', percorso: fine.percorso };
        voce.parla('Come lo chiamo? Dimmi per esempio: il medico, la farmacia, da mia sorella.',
                   { livello: voce.GUIDA, ancheSeUguale: true });
      }
      return true;
    }

    /* AGGIUNGERE E TOGLIERE RIFERIMENTI mentre cammini un percorso tuo:
       la seconda volta ti accorgi del palo, la terza che dopo la panchina
       c'e' il gradino. Il percorso impara, la mappa no. */
    if (pv && miei.sto()) {
      if (pv.cosa === 'segna') {
        var sq = posizione.leggi();
        var esito = miei.aggiungiSegno({ lat: sq.lat, lon: sq.lon }, pv.nota);
        if (esito) { salvaIMiei(); dilloSubito(esito); return true; }
      }
      if (pv.cosa === 'togli-segno') {
        var st = posizione.leggi();
        var tolto = miei.toglieSegno({ lat: st.lat, lon: st.lon });
        if (tolto) { salvaIMiei(); dilloSubito(tolto); return true; }
      }
      if (pv.cosa === 'lascia') {
        miei.smetti();
        voce.parla('Va bene, lascio il percorso.', { livello: voce.GUIDA, ancheSeUguale: true });
        return true;
      }
    }

    /* IL FARO, a voce. «Accendi il faro su casa» — oppure, senza dire
       niente, si accende da sé quando si va verso un posto segnato. */
    if (ha('accendi il faro', 'faro acceso', 'metti il faro', 'suonalo', 'fammi sentire dove')) {
      var sf = posizione.leggi();
      var metaF = faro.laMeta() || (guida.meta()) || (casaPunto ? { n: 'casa tua', lat: casaPunto.lat, lon: casaPunto.lon } : null);
      if (!metaF) {
        voce.parla('Su cosa? Dimmi prima dove vuoi andare, oppure segna casa con «Yourbea casa è qui».',
                   { livello: voce.GUIDA, ancheSeUguale: true });
        return true;
      }
      accendiIlSuono();
      dilloSubito(faro.accendi(metaF.n, metaF.lat, metaF.lon));
      return true;
    }
    if (ha('spegni il faro', 'basta il suono', 'togli il faro', 'spegni il suono')) {
      spegniIlSuono();
      var sp3 = faro.spegni();
      if (sp3) dilloSubito(sp3); else voce.parla('Il faro è già spento.', { livello: voce.GUIDA, ancheSeUguale: true });
      return true;
    }

    /* MANDARE UN PERCORSO A QUALCUNO. «Un volontario dell'UICI registra
       la strada dalla fermata alla sede e la manda ai soci»: diventa un
       link, si manda come un messaggio qualunque, e chi lo apre ce l'ha.
       Nessun server, nessun dato di nessuno su una macchina nostra. */
    /* MANDARE UN PERCORSO A QUALCUNO, dicendo il nome. «Un volontario
       dell'UICI registra la strada dalla fermata alla sede e la manda ai
       soci»: diventa un link, si manda come un messaggio qualunque, e chi
       lo apre ce l'ha. Nessun server, nessun dato di nessuno su una
       macchina nostra. */
    if (pv && pv.cosa === 'manda') {
      var daMandare = (pv.quale && miei.trova(pv.quale)) || (!pv.quale && miei.sto()) || null;
      var quanti = miei.elenco();
      if (!daMandare && !pv.quale && quanti.length === 1) daMandare = miei.trova(quanti[0].nome);
      if (!daMandare) {
        voce.parla(quanti.length
          ? ((pv.quale ? 'Un percorso per ' + pv.quale + ' non ce l\'ho. ' : 'Quale? ') +
             'Hai: ' + quanti.map(function (x) { return x.nome || 'uno senza nome'; }).join(', ') + '.')
          : 'Non hai ancora nessun percorso tuo. Dimmi «Yourbea crea percorso» e cammina: lo imparo da te.',
          { livello: voce.GUIDA, ancheSeUguale: true });
        return true;
      }
      if (!pv.a) {
        /* NON SI APRE UN PANNELLO A CHI NON VEDE: si chiede il nome. */
        inAttesaDi = { da: Date.now(), cosa: 'a-chi-percorso', percorso: daMandare };
        voce.parla('A chi lo mando?', { livello: voce.GUIDA, ancheSeUguale: true });
        return true;
      }
      mandaIlPercorso(daMandare, pv.a);
      return true;
    }

    if (pv && pv.cosa === 'elenco') {
      var lista = miei.elenco();
      voce.parla(lista.length
        ? ('Hai ' + lista.length + (lista.length === 1 ? ' percorso: ' : ' percorsi: ') +
           lista.map(function (x) { return x.nome; }).join(', ') + '.')
        : 'Non hai ancora nessun percorso tuo. Dimmi «Yourbea crea percorso» e cammina: lo imparo da te.',
        { livello: voce.GUIDA, ancheSeUguale: true });
      return true;
    }

    /* l'abbonamento, a voce: chi non vede non cerca un tasto */
    if (ha('abbonamento', 'quanto costa', 'devo pagare', 'quanto manca all abbonamento')) {
      diciAbbonamento(); return true;
    }
    /* LA CHIAVE, a voce. «ho una chiave» apre la porta; «la mia chiave»
       dice quella che c'è. E se uno la detta tutta in una frase —
       «la mia chiave è acde effe hotel...» — la si prende lo stesso:
       dodici lettere e numeri di fila sono una chiave e basta. */
    var forseChiave = /\b([a-z0-9]{4}[\s\-]*[a-z0-9]{4}[\s\-]*[a-z0-9]{4})\b/.exec(t.replace(/\s+/g, ' '));
    if (/\b(chiave|codice)\b/.test(t) && forseChiave) {
      provaLaChiave(forseChiave[1], false); return true;
    }
    if (ha('ho una chiave', 'ho un codice', 'metti la chiave', 'la mia chiave',
           'inserisci la chiave', 'chiave', 'ho il codice')) {
      diciLaChiave(); return true;
    }
    /* «salva il percorso come file»: il GPX, per portarlo fuori di qui */
    if (/^(?:salva|esporta|scarica)\b.*\b(?:file|gpx|mappa)\b/.test(t) ||
        /^(?:il percorso come file|percorso come file|esporta il percorso|esporta percorso)$/.test(t)) {
      var quali = miei.elenco();
      var quale = null;
      if (quali.length === 1) quale = miei.trova(quali[0].nome);
      else {
        var dettoDentro = miei.dallaVoce(t);
        if (dettoDentro && dettoDentro.cosa === 'manda') quale = miei.trova(dettoDentro.nome);
        if (!quale && miei.sto()) quale = miei.sto();
      }
      if (!quale) {
        voce.parla(quali.length
          ? ('Quale? Hai: ' + quali.map(function (x) { return x.nome || 'uno senza nome'; }).join(', ') + '.')
          : 'Non hai ancora nessun percorso tuo.', { livello: voce.GUIDA, ancheSeUguale: true });
        return true;
      }
      percorsoComeFile(quale);
      return true;
    }
    /* «quanto e' lungo il mio passo» — e «rimisura il mio passo», che lo
       butta e lo rifa al prossimo percorso: uno cambia scarpe, si rompe
       una gamba, o lo ha misurato una volta di corsa. */
    if (/\b(il mio passo|quanto .*(lungo|misura).*passo|la mia falcata)\b/.test(t) &&
        !/rimisura|misura di nuovo|rifai/.test(t)) {
      voce.parla(laDistanza.eMisurato()
        ? ('Il tuo passo è ' + Math.round(laDistanza.quantoEIlPasso() * 100) + ' centimetri, misurato camminando.')
        : 'Il tuo passo non l\'ho ancora misurato: uso settantacinque centimetri. Registra un percorso camminando e lo misuro da solo.',
        { livello: voce.GUIDA, ancheSeUguale: true });
      return true;
    }
    if (/\b(rimisura|misura di nuovo|rifai la misura)\b.*\bpass/.test(t) ||
        /\bmisura(mi)? il (mio )?passo\b/.test(t)) {
      try { localStorage.removeItem('yourbea2-passo'); } catch (e) {}
      laDistanza.dimentica();
      voce.parla('Va bene. Dimmi «Yourbea crea un percorso» e cammina un centinaio di metri: lo rimisuro mentre cammini.',
                 { livello: voce.GUIDA, ancheSeUguale: true });
      return true;
    }
    if (ha('compra', 'comprare', 'prendi l abbonamento', 'voglio abbonarmi')) {
      if (window.urbeaCompra) { window.urbeaCompra(); }
      else { diciAbbonamento(); }
      return true;
    }
    if (ha('ripristina', 'ho gia pagato', 'ho già pagato', 'ripristina acquisti')) {
      if (window.urbeaRipristina) { window.urbeaRipristina(); }
      else { diciAbbonamento(); }
      return true;
    }
    if (ha('casa e qui', 'casa è qui', 'questa e casa mia', 'questa è casa mia',
            'segna casa qui', 'sono a casa', 'siamo a casa', 'casa mia e qui')) {
      segnaCasaQui(); return true;
    }
    if (ha('portami a casa', 'torniamo a casa', 'riportami a casa', 'andiamo a casa', 'voglio tornare a casa')) { aCasa(); return true; }

    /* NON TUTTI DICONO «PORTAMI A». Dal quaderno del 21/10: lui ha detto
       «portami alla stazione Laurentina» e la dettatura ha capito «nella
       stazione più vicina della metro Roma» — e noi, che cercavamo le
       parole «portami a», non abbiamo fatto niente. Una persona che non
       vede non ripete la formula giusta: dice quello che le viene.
       Qui si riconosce la COSA chiesta, comunque sia stata detta. */
    /* PRIMA I SUOI PERCORSI, POI LA MAPPA. Se quella strada l'ha
       camminata lui, non c'è geocodificatore che possa fare meglio. */
    var suo = /(portami|accompagnami|andiamo|voglio andare|devo andare)/.test(normalizza(t))
      ? miei.trova(t.replace(/^.*?(portami|accompagnami|andiamo|voglio andare|devo andare)\s*/i, ''))
      : null;
    if (suo) {
      var sp2 = posizione.leggi();
      if (!sp2.pronto) { voce.parla('Prima devo sapere dove sei.', { livello: voce.GUIDA, ancheSeUguale: true }); return true; }
      diario('PERCORSO MIO: ' + suo.nome);
      dilloSubito(miei.segui(suo, { lat: sp2.lat, lon: sp2.lon }));
      return true;
    }

    var chiesto = normalizza(t);
    var cose = [
      { parole: ['metro', 'metropolitana', 'la metro'], cerca: 'metropolitana' },
      { parole: ['stazione'], cerca: 'stazione' },
      { parole: ['fermata', 'autobus', 'bus'], cerca: 'fermata' },
      { parole: ['farmacia'], cerca: 'farmacia' },
      { parole: ['bagno', 'toilette'], cerca: 'bagno' },
      { parole: ['bancomat'], cerca: 'bancomat' },
      { parole: ['supermercato'], cerca: 'supermercato' }
    ];
    var vuoleAndare = /(portami|accompagnami|andiamo|voglio andare|devo andare|come arrivo|come ci arrivo|dove sta|dov e|dove si trova|la piu vicina|il piu vicino|piu vicina|piu vicino|cerco|trovami)/.test(chiesto);
    /* «MAGICO SORRISO NON È UNA FARMACIA» non e' una richiesta di andarci
       (06/11/2026): e' una correzione. Una frase con «non» e senza un
       «portami» esplicito non fa partire nessun percorso. */
    if (vuoleAndare && /\bnon\b/.test(chiesto) && !/(portami|accompagnami|voglio andare|devo andare)/.test(chiesto)) {
      diario('NON PARTO: la frase dice «non», non e\' una richiesta di andare');
      vuoleAndare = false;
    }
    if (vuoleAndare) {
      for (var ci = 0; ci < cose.length; ci++) {
        var c = cose[ci];
        var trovata = c.parole.some(function (w) { return chiesto.indexOf(w) >= 0; });
        if (!trovata) continue;
        /* se ha detto anche un NOME — «stazione Laurentina» — si cerca
           quello, che e' piu' preciso di «la piu' vicina». */
        /* e anche qui il nome davanti si toglie: vedi «IL SUO NOME NON E'
           IL NOME DELLA FARMACIA», 19/11 */
        var conNome = senzaIlNomeDavanti(t)
          .replace(/^(.*?)(portami|accompagnami|andiamo|voglio andare|devo andare|cerco|trovami)\s+(a|al|alla|allo|ai|alle|in|verso)?\s*/i, '');
        diario('CHIESTO: ' + c.cerca + (conNome && conNome.length > c.cerca.length + 3 ? ' — «' + conNome + '»' : ' (la piu vicina)'));
        portamiA(conNome && conNome.length > c.cerca.length + 3 ? conNome : c.cerca);
        return true;
      }
    }
    var meta = guida.dalComando(t);
    if (meta) {
      if (/^(?:casa|casa mia|a casa)$/.test(meta.trim())) { aCasa(); return true; }
      portamiA(meta); return true;
    }
    if (ha('solo monument', 'soltanto monument', 'solo i monument',
            'soltanto i monument', 'niente negozi', 'solo le cose belle')) {
      cosaSentire(true); return true;
    }
    if (ha('dimmi tutto', 'raccontami tutto', 'voglio sentire tutto', 'torna a dirmi tutto')) {
      cosaSentire(false); return true;
    }
    if (ha('lascia perdere', 'annulla', 'non importa')) { dilloSubito(guida.lascia()); return true; }
    /* LE PASSEGGIATE. Viene dopo «portami a», perché «portami alla stazione»
       è una cosa e «facciamo una passeggiata» è un'altra, e prima di
       «ancora» e «avanti», che durante una passeggiata vogliono dire la
       tappa, non il luogo che ti capita accanto. */
    var pq = passeggiata.dallaVoce(t, Date.now());
    if (pq) {
      var sp = posizione.leggi();
      if (!sp.pronto) { voce.parla('Prima devo sapere dove sei.', { livello: voce.GUIDA, ancheSeUguale: true }); return true; }
      var dovesono = { lat: sp.lat, lon: sp.lon, direzione: sp.direzione, direzioneBuona: sp.direzioneBuona };
      if (pq.cosa === 'elenco') { dillo(passeggiata.elenco(dovesono)); return true; }
      /* «continuo»: ha detto di no al percorso offerto. Non si insiste e
         non si fa una predica: si conferma in tre parole e si torna a
         camminare. Il giro non verrà più offerto in questa sessione. */
      if (pq.cosa === 'continuo') {
        voce.parla('Va bene, continuiamo.', { livello: voce.CENNO, ancheSeUguale: true });
        return true;
      }
      dillo(passeggiata.comincia(pq.quale !== undefined ? pq.quale : pq.nome, dovesono));
      /* I QUADRETTI DEL GIRO, PRESI SUBITO. «O i percorsi principali»
         (Vince, 16/10): quando si comincia una passeggiata si sa già dove
         si passerà, e la rete adesso c'è — in un vicolo fra due palazzi
         magari no. Si scaricano in anticipo i quadretti di tutte le tappe:
         restano nella cassaforte dei quadretti, che tiene i 250 più usati. */
      prendiPerIlGiro(passeggiata.tappeTutte());
      return true;
    }
    if (passeggiata.inCorso()) {
      var sp2 = posizione.leggi();
      var qui2 = { lat: sp2.lat, lon: sp2.lon, direzione: sp2.direzione, direzioneBuona: sp2.direzioneBuona };
      if (ha('ancora')) { dillo(passeggiata.ancora()); return true; }
      if (ha('avanti')) { dillo(passeggiata.avanti(qui2)); return true; }
    }
    if (/\bmusica\b/.test(t)) {
      if (/spegni|togli|basta|senza|no/.test(t)) { cambiaMusica(false); return true; }
      if (/accendi|metti|voglio|si/.test(t)) { cambiaMusica(true); return true; }
      cambiaMusica(); return true;
    }
    if (ha('ancora')) { dillo(racconto.approfondisci({ qui: posizione.leggi(), intorno: vicini(), modo: modo })); return true; }
    if (ha('avanti')) { dillo(racconto.salta()); return true; }
    if (ha('dove')) { diciDove(); return true; }
    /* «dov'è casa mia»: chi non vede non può aprire le impostazioni per
       controllare cosa abbiamo salvato. Glielo si dice. */
    if (ha('casamia')) {
      if (casa) {
        voce.parla('Casa tua è ' + casa + '. Dimmi «portami a casa» e ti ci porto.',
                   { livello: voce.GUIDA, ancheSeUguale: true });
      } else if (casaPunto) {
        voce.parla('Casa tua è un punto che avevi segnato: non ne so l\'indirizzo, ma so arrivarci.',
                   { livello: voce.GUIDA, ancheSeUguale: true });
      } else {
        voce.parla('Non so ancora dove abiti. Dimmi: casa mia è, e poi la via e il numero.',
                   { livello: voce.GUIDA, ancheSeUguale: true });
      }
      return true;
    }
    if (ha('negozi')) { diciINegozi(); return true; }
    /* prima i due insieme, se no «civico» se lo prende tutto */
    if (ha('civici e le fermate', 'civici e fermate', 'numeri civici e le fermate',
            'numeri civici e fermate', 'civico e la fermata', 'civico e fermata',
            'dimmi le fermate', 'le fermate', 'fermate vicine', 'fermate qui')) {
      diciCiviciEFermate(); return true;
    }
    if (ha('civico')) { diciIlCivico(); return true; }
    if (ha('intorno')) { diciIntorno(); return true; }
    if (CHIUDI_TUTTO.test(t) && !NON_CHIUDE.test(t)) { chiudiTutto(); return true; }
    /* COSA SO FARE — e perche' sono due elenchi.
       «Poi non ho trovato il comando per creare il percorso» (Vince,
       23/10). Il comando c'era, e risponde a dieci modi di dirlo: non
       c'era nell'elenco. Una funzione che l'app non nomina non esiste
       per chi non vede lo schermo.
       Ma un elenco di trenta comandi detto tutto d'un fiato non si
       ricorda: si dicono prima quelli di tutti i giorni, e si dice
       che ce n'e' un secondo gruppo. Chi ne ha bisogno lo chiede. */
    if (ha('altri comandi', 'altro', 'cos altro sai fare', 'i percorsi')) {
      voce.parla('I tuoi posti: dì «Yourbea registra casa», oppure «Yourbea registra il medico», e me lo segno dove sei. ' +
                 'Poi «portami dal medico», e «Yourbea che posti ho» per sentirli tutti. ' +
                 'E «fai il percorso casa medico», per sapere la strada fra due dei tuoi posti. ' +
                 'I percorsi camminati: dì «Yourbea crea percorso» e cammina, e io me lo imparo; ' +
                 'quando passi in un punto che conta dimmi «segna qui» e cosa c\'è. Alla fine, «ho finito». ' +
                 'Poi «che percorsi ho», «seguimi il percorso del medico», «Yourbea manda il percorso». ' +
                 'In Turismo: «passeggiate» per i giri a tappe, e «comincia la prima». ' +
                 'E «solo monumenti», oppure «dimmi tutto».',
                 { livello: voce.GUIDA, ancheSeUguale: true });
      return true;
    }
    /* ---------- «COMANDI» E' IL MENU DI CHI NON VEDE ---------- 03/11/2026
       Vince, appena costruite le due pagine sullo schermo: «ma per un
       non vedente deve essere tutto vocale» — «una cosa e' turismo,
       un'altra e' utilita'».
       Aveva ragione, ed era un buco mio: le due pagine le avevo fatte
       sullo schermo e qui era rimasta UNA lista sola, uguale nei due
       modi, che e' esattamente il cassetto mescolato che avevamo appena
       diviso. Chi non vede sentiva ancora il menu vecchio — e con dentro
       cose che non c'entravano col modo in cui era, e senza le
       passeggiate, «che numero siamo», «solo monumenti», «crea un
       percorso».
       Adesso si legge la pagina in cui sei, **nello stesso ordine della
       pagina**: cosi' chi tocca e chi ascolta imparano la stessa cosa, e
       quando una voce cambia su una cambia anche sull'altra. Il banco
       (prove/comandi-a-voce-3-11.js) confronta le due liste coi bottoni
       veri di index.html: se qualcuno aggiunge un tasto e si scorda la
       voce, si accorge li'.
       In coda, in tutt'e due, le tre cose della riga in fondo — l'altro
       modo, aiuto, avvisa — e «ferma», che e' il modo di farla tacere.
       La musica non c'e' piu': sta nelle impostazioni, e un elenco che
       non finisce piu' non e' un menu. */
    if (ha('aiuto')) {
      voce.parla(modo === 'cultura'
        ? 'In Turismo puoi dire: cosa c\'è qui, e ti dico quello che hai davanti. ' +
          'Passeggiate, per i giri già pronti. ' +
          'Ancora, per saperne di più. ' +
          'Solo monumenti, oppure dimmi tutto. ' +
          'Dove sono. ' +
          'Leggi, e ti leggo col telefono un cartello o una targa. ' +
          'Utilità, per passare all\'altro modo. ' +
          'Chiedi aiuto, e chiamo i soccorsi dicendoti prima dove sei. ' +
          'Avvisa, e il nome del tuo contatto. ' +
          'Ferma, per farmi stare zitta. ' +
          'Per il resto, dimmi: Yourbea altri comandi.'
        : 'In Utilità puoi dire: portami a casa. ' +
          'Portami a, e un indirizzo. ' +
          'Cammina libero. ' +
          'Cosa c\'è intorno. ' +
          'Che numero siamo. ' +
          'Dove sono. ' +
          'Leggi, e ti leggo col telefono un cartello, un citofono, il numero dell\'autobus. ' +
          'Yourbea i miei posti, oppure Yourbea crea un percorso. ' +
          'Turismo, per passare all\'altro modo. ' +
          'Chiedi aiuto, e chiamo i soccorsi dicendoti prima dove sei. ' +
          'Avvisa, e il nome del tuo contatto. ' +
          'Ferma, per farmi stare zitta. ' +
          'Per il resto, dimmi: Yourbea altri comandi.',
        { livello: voce.GUIDA, ancheSeUguale: true });
      return true;
    }
    /* ---------- DOPO IL GESTO, QUELLO CHE DICI LO SEGNO ----------
       Prima di qualunque altra cosa, e PRIMA del filtro «parlava con
       noi?»: il gesto e' gia' la prova che parlava con noi. «Palazzo
       dell'Eni» detto camminando non e' una segnalazione; detto col
       telefono alla bocca, dopo che l'app ha risposto «Dimmi», lo e'. */
    if (!soloComandi && Date.now() < alLaBoccaFino &&
        String(grezzo || '').trim().split(/\s+/).length >= 2) {
      var sg = posizione.leggi();
      var rg = contributi.segna({ cosa: 'contributo', tipo: 'posto', dice: '',
                                  come: '', nome: String(grezzo).trim() },
                                sg && sg.pronto
                                  ? { lat: sg.lat, lon: sg.lon, prec: sg.prec,
                                      via: sg.viaAgganciata || ultimaVia || '' }
                                  : null);
      if (rg) {
        alLaBoccaFino = 0;
        diario('ALLA BOCCA: segnato «' + String(grezzo).slice(0, 40) + '»');
        dilloSubito({ tipo: rg.tipo === 'segnato' ? 'segnato' : 'niente',
                      livello: voce.GUIDA, testo: rg.testo });
        return true;
      }
    }

    /* non capito: si risponde a chi parlava con noi — e dopo il gesto il
       dubbio non c'e', il gesto stesso dice che parlava con noi (2/12). */
    if (!soloComandi && (sembraRivoltoANoi(t) || Date.now() < alLaBoccaFino)) {
      /* ---------- ALLA PORTA NON SI BALBETTA ---------- 31/10/2026
         «Non che inizia a balbettare sin dall'inizio» (Vince). Stamattina,
         alle 08:09:48 l'app aveva appena chiesto turismo o utilita'; lui ha
         detto «Come» e alle 08:09:57 si e' sentito «Questa non l'ho capita.
         Se vuoi, dimmi comandi e ti dico cosa so fare» — una seconda frase
         lunga sopra una domanda a cui non aveva ancora risposto.
         Davanti alla porta c'e' una domanda sola e una risposta sola: se
         non si capisce, si ridice la domanda, non si apre un discorso
         nuovo. I comandi si spiegano dopo, a chi li chiede. */
      var allaPortaAncora = false;
      try { allaPortaAncora = !!(el('porta') && !el('porta').hidden); } catch (e) {}
      if (allaPortaAncora) {
        voce.parla('Turismo o utilità?', { livello: voce.GUIDA, ancheSeUguale: true });
        diario('NON CAPITO alla porta: ridico la domanda — ' + t.slice(0, 40));
        return true;
      }
      voce.parla('Questa non l\'ho capita. Se vuoi, dimmi «Yourbea comandi» e ti dico cosa so fare.',
                 { livello: voce.GUIDA, ancheSeUguale: true });
      diario('NON CAPITO (ma era per noi): ' + t.slice(0, 40));
      return true;
    }
    return false;
  }
  /* si saluta, si spegne tutto, e poi si chiude per davvero dove si puo'.
     Su iPhone un'app non puo' terminarsi da sola: allora tace, lascia
     andare microfono e posizione, e lo dice. */
  /* IL QUADERNO DEVE DIRE DOVE SI FERMA — 16/11/2026.
     A Riga, 22:58:17, il comando e' arrivato e la frase e' uscita
     («COMANDO: your bea fermati», «PARLA: Chiudo. A presto.»), ma lo
     spegnimento non e' mai arrivato in fondo: nel quaderno manca la riga
     del guscio «chiusa a voce: spento tutto», e cinquantasette secondi
     dopo l'app era ancora alla porta. Nel browser, rifatto identico,
     urbeaChiudi() viene chiamato: quindi il pezzo che si pianta sta in
     mezzo, e senza le righe «CHIUDO:» resta una scatola chiusa.
     IL COMMENTO STA FUORI DALLA FUNZIONE APPOSTA: la prova
     «la chiusura aspetta che la voce abbia finito» (prove/laurentina-2-11.js)
     guarda i primi 1800 caratteri dopo «function chiudiTutto», e un
     commento lungo dentro al corpo spingeva voce.staParlando() oltre. */
  function chiudiTutto() {
    voce.parla('Chiudo. A presto.', { livello: voce.GUIDA, ancheSeUguale: true });
    /* L'ULTIMA FRASE LA TAGLIAVAMO NOI. 02/11, 14:49:34 → 14:49:35, la
       sola troncatura di tutta la camminata: «VOCE TRONCATA: chiudo a
       presto». Era questo timer — 1600 millesimi fissi e poi
       voce.ferma() — e «Chiudo. A presto.» non ci sta dentro. Un tempo
       piu' lungo non e' una risposta: la frase dura quanto dura (e in
       un'altra lingua dura un'altra cosa). Si aspetta che la voce abbia
       finito, col tetto di otto secondi per non restare appesi se il
       motore della voce si pianta. */
    var finisci = function () {
      diario('CHIUDO: spengo tutto');
      try { suonaMusica({ suona: false }); } catch (e) {}
      try { suonaIlSilenzio({ suona: false, perche: 'chiusa' }); } catch (e) {}
      try { faro.spegni(); spegniIlSuono(); } catch (e) {}
      try { miei.smetti(); } catch (e) {}
      try { passeggiata.ferma && passeggiata.ferma(); } catch (e) {}
      acceso = false;
      try { voce.ferma(); } catch (e) {}
      if (window.urbeaChiudi) {
        diario('CHIUDO: lo dico al guscio');
        window.urbeaChiudi();
        return;
      }
      diario('CHIUDO: il guscio non c\'e, resto ferma e muta');
      /* nel browser o dove non si puo' chiudere: resta ferma e muta */
      mostra({ titolo: 'Yourbea', testo: 'Chiusa. Premi Avvia per riaprirla.', dove: '', gradino: '' });
    };
    var scadenza = Date.now() + 8000;
    var giri = 0;
    var aspetta = function () {
      var ancora = false;
      try { ancora = !!voce.staParlando(); } catch (e) {}
      giri++;
      if (ancora && Date.now() < scadenza) {
        /* una riga ogni due secondi, non trentadue: se resta appesa si
           vede, e se va liscia il quaderno non si riempie */
        if (giri % 8 === 0) diario('CHIUDO: aspetto che finisca la frase');
        setTimeout(aspetta, 250);
        return;
      }
      if (ancora) diario('CHIUDO: otto secondi e parla ancora, spengo lo stesso');
      finisci();
    };
    setTimeout(aspetta, 250);
  }

  function diciDove() {
    var s = posizione.leggi();
    if (!s.pronto) { voce.parla('Non so ancora dove sei.', { livello: voce.GUIDA, ancheSeUguale: true }); return; }
    intorno.strada(s.lat, s.lon).then(function (v) {
      var dove = v && v.via ? ('Sei in ' + v.via + (v.civico ? ' ' + v.civico : '') + '.') : 'La strada non la so dire.';
      var lista = vicini();
      if (lista.length) dove += ' ' + lista[0].p.n + ' ' + versoParole(lista[0]) + '.';
      dillo({ tipo: 'dove', testo: dove, livello: 'guida' });
    });
  }
  function versoParole(o) {
    var r = o.rel, p;
    if (Math.abs(r) <= 20) p = 'dritto davanti';
    else if (r > 20 && r <= 110) p = 'sulla destra';
    else if (r > 110) p = 'indietro a destra';
    else if (r < -20 && r >= -110) p = 'sulla sinistra';
    else p = 'indietro a sinistra';
    return p + ', a ' + (Math.round(o.m / 10) * 10) + ' metri';
  }
  /* diciINegozi(): «ti cerco un negozio?» è una delle tre cose che l'app
     offre aprendosi, quindi deve saperlo fare: qui si dicono quelli veri,
     presi dalla mappa, con da che parte stanno e quanti passi mancano. */
  function diciINegozi() {
    var s = posizione.leggi();
    if (!s.pronto) { voce.parla('Prima devo sapere dove sei.', { livello: voce.GUIDA, ancheSeUguale: true }); return; }
    var qui = { lat: s.lat, lon: s.lon };
    var roba = (SERVIZI.punti || []).filter(function (p) {
      return p.servizio && p.cosa !== 'attraversamento' && p.cosa !== 'fermata' &&
             posizione.dist(qui.lat, qui.lon, p.lat, p.lon) < 220;
    });
    if (!roba.length) {
      voce.parla('Qui intorno non trovo negozi segnati sulla mappa. Se ne cerchi uno in particolare dimmelo: per esempio, portami alla farmacia.',
                 { livello: voce.GUIDA, ancheSeUguale: true });
      return;
    }
    roba.sort(function (x, y) {
      return posizione.dist(qui.lat, qui.lon, x.lat, x.lon) - posizione.dist(qui.lat, qui.lon, y.lat, y.lon);
    });
    var frasi = roba.slice(0, 4).map(function (p) {
      var m = posizione.dist(qui.lat, qui.lon, p.lat, p.lon);
      var o = { p: p, m: m, rel: ((posizione.verso(qui.lat, qui.lon, p.lat, p.lon) - s.direzione + 540) % 360) - 180 };
      return (p.nome || p.cosa) + ', ' + (s.direzioneBuona ? versoParole(o) : scena.passi(m));
    });
    dillo({ tipo: 'elenco', livello: 'guida',
            testo: 'Qui vicino: ' + frasi.join('. ') + '. Dimmi «portami» e il nome, e ti ci porto.' });
  }

  /* diciIlCivico(): «i numeri civici» — chiesto a voce il 16/10. */
  function diciIlCivico() {
    var s = posizione.leggi();
    if (!s.pronto) { voce.parla('Non so ancora dove sei.', { livello: voce.GUIDA, ancheSeUguale: true }); return; }
    intorno.strada(s.lat, s.lon).then(function (v) {
      if (!v || !v.via) { dillo({ tipo: 'dove', testo: 'La strada non la so dire.', livello: 'guida' }); return; }
      dillo({ tipo: 'dove', livello: 'guida',
              testo: v.civico ? ('Sei davanti al civico ' + v.civico + ' di ' + v.via + '.')
                              : ('Sei in ' + v.via + ', ma il numero civico qui non è segnato sulla mappa.') });
    });
  }

  /* ---------- I CIVICI E LE FERMATE, QUANDO LI CHIEDE ---------- 20/11/2026
     «dimmi i numeri civici e le fermate — così un cieco riesce ad
     orientarsi» (Vince). Sono le due cose che non si muovono e che
     dicono dove sei davvero: il numero sotto il portone e la fermata
     all'angolo. Un monumento puo' essere dall'altra parte della
     piazza, un negozio puo' aver chiuso; il civico e la fermata no.
     Si dicono INSIEME e su richiesta, senza riposi: una domanda non e'
     una chiacchiera dell'app. */
  function diciCiviciEFermate() {
    var s = posizione.leggi();
    if (!s.pronto) { voce.parla('Non so ancora dove sei.', { livello: voce.GUIDA, ancheSeUguale: true }); return; }
    var qui = { lat: s.lat, lon: s.lon };
    /* le fermate: le piu' vicine, con quanto distano */
    var vicine = [];
    (SERVIZI.punti || []).forEach(function (p) {
      if (!p || !p.nome || !fermate.eUnaFermata(p)) return;
      var d = posizione.dist(qui.lat, qui.lon, p.lat, p.lon);
      if (d > 400) return;
      vicine.push({ n: p.nome, m: d });
    });
    vicine.sort(function (a, b) { return a.m - b.m; });
    vicine = vicine.slice(0, 3);
    intorno.strada(qui.lat, qui.lon).then(function (v) {
      var pezzi = [];
      if (v && v.via && v.civico) pezzi.push('Sei davanti al civico ' + v.civico + ' di ' + v.via);
      else if (v && v.via) pezzi.push('Sei in ' + v.via + ', il numero civico qui non è segnato');
      if (vicine.length) {
        var f = vicine.map(function (x) {
          return x.n + ', ' + (laDistanza ? laDistanza.inMetri(x.m) : 'a ' + Math.round(x.m) + ' metri');
        });
        pezzi.push((vicine.length === 1 ? 'La fermata più vicina è ' : 'Le fermate più vicine: ') + f.join('; '));
      } else {
        pezzi.push('Qui intorno non ho fermate segnate');
      }
      diario('CIVICI E FERMATE: ' + (v && v.civico ? v.civico : 'nessun civico') + ', ' + vicine.length + ' fermate');
      dillo({ tipo: 'dove', livello: 'guida', chiesto: true, testo: pezzi.join('. ') + '.' });
    });
  }

  /* diciIntorno(): quando lo CHIEDE la persona, si dice tutto quello che
     c'è — la scena (la piazza, gli alberi, i negozi, gli attraversamenti) e
     i luoghi. E si dice ANCHE se l'abbiamo appena detto: i tempi di riposo
     servono per quando parla l'app di sua iniziativa, non per quando una
     domanda la fa qualcuno. Il 16/10 Vince ha chiesto «oltre agli
     attraversamenti mi puoi descrivere, se c'è un parco sulla destra, il
     benzinaio sulla sinistra» e si è sentito elencare solo i monumenti. */
  function diciIntorno() {
    var s = posizione.leggi();
    var pezzi = [];
    if (s.pronto) {
      scena.dimenticaTutto();
      var d = scena.descrivi({ qui: { lat: s.lat, lon: s.lon }, direzione: s.direzione,
                               direzioneBuona: s.direzioneBuona, strada: ultimaVia, mappa: SERVIZI,
                               modo: modo });
      if (d) pezzi.push(d.testo);
    }
    var lista = vicini().filter(function (o) { return o.p.k; }).slice(0, 3);
    if (lista.length) {
      pezzi.push(lista.map(function (o) { return o.p.n + ', ' + versoParole(o); }).join('. ') + '.');
    }
    if (!pezzi.length) { voce.parla('Qui intorno non ho niente da dirti.', { livello: voce.GUIDA, ancheSeUguale: true }); return; }
    dillo({ tipo: 'elenco', testo: pezzi.join(' '), livello: 'guida' });
  }

  /* ---------- leggere i cartelli ----------
     «E se si usassero degli occhiali con la fotocamera?» (Vince). Per
     leggere non servono: la fotocamera ce l'ha il telefono, e il
     riconoscimento del testo sta dentro iOS. Qui si chiede lo scatto al
     guscio e si dice quello che ha letto. Le regole stanno in
     parti/lettura.js (18 prove). */
  /* ---------- IL GUAIO SI DICE UNA VOLTA ---------- 05/11/2026
     Dal diario di Jacopo (iPhone, Safari, fuori dal guscio): UNDICI
     «LEGGO: niente porta urbeaLeggi», e alle 17:03:50-55 cinque in sei
     secondi, con cinque «GIÀ IN CODA» dietro. Nel browser la fotocamera
     non si apre mai: la risposta e' sempre la stessa, e ridirla a ogni
     tocco riempie la coda — cioe' fa arrivare in ritardo tutto il resto,
     che e' il difetto di cui si lamentava Vince il 30/10.
     La lettura VERA resta come era, e si ridice sempre anche se e' la
     stessa riga (due cartelli identici esistono): qui si frena solo il
     guaio, quello che non cambiera' al prossimo tocco. */
  var guaioLetturaQuando = 0;
  var GUAIO_LETTURA_RIPOSO = 20000;
  function leggiIlCartello() {
    if (!window.urbeaLeggi) {
      /* DUE SITUAZIONI, DUE FRASI. Nel browser la fotocamera non si apre:
         non si promette una cosa che non si può fare, e non si resta
         zitti. Ma DENTRO L'APP la stessa frase — «mi serve l'app
         installata sul telefono» — è falsa e non lascia niente da fare: è
         il caso del guscio Android, dove la lettura non c'è ancora.
         Che si sia in un guscio lo dice urbeaHaPosizione, che è l'unica
         cosa che tutt'e due i gusci mettono sempre. */
      var nelGuscio = !!window.urbeaHaPosizione;
      var daQuanto = Date.now() - guaioLetturaQuando;
      if (guaioLetturaQuando && daQuanto < GUAIO_LETTURA_RIPOSO) {
        diario('LEGGO: niente porta urbeaLeggi, ma l\'ho già detto ' +
               Math.round(daQuanto / 1000) + ' s fa: non lo ripeto');
        return;
      }
      guaioLetturaQuando = Date.now();
      diario('LEGGO: niente porta urbeaLeggi (' + (nelGuscio ? 'guscio senza lettura' : 'non siamo nel guscio') + ')');
      diciLaLettura(nelGuscio ? lettura.nonSaLeggere() : lettura.senzaGuscio());
      return;
    }
    diario('LEGGO: chiedo lo scatto');
    /* si dice subito che sta guardando: per chi non vede il silenzio e
       l'app rotta sono la stessa cosa, e lo scatto può volere un secondo. */
    voce.parla(lettura.aspetta().testo, { livello: voce.GUIDA, ancheSeUguale: true });
    mostra({ titolo: 'Leggo', dove: '', gradino: '',
             testo: 'Tieni il telefono fermo verso quello che vuoi leggere.', attesa: true });
    try { window.urbeaLeggi(); }
    catch (e) { diario('LEGGO: la porta non risponde'); diciLaLettura(lettura.senzaGuscio()); }
  }

  /* diciLaLettura(): si dice SEMPRE, anche se è la stessa frase di prima —
     l'ha chiesta la persona, e due cartelli identici esistono. */
  function diciLaLettura(d) {
    if (!d) return;
    dilloSubito(d);
    if (d.quante) {
      /* ALL'ULTIMA RIGA NON SI OFFRE LA PROSSIMA. Provandola nel browser lo
         schermo diceva «dimmi ancora per la prossima» sulla riga tre di
         tre: chi legge lo schermo — chi accompagna — ci casca. */
      var ultima = ((d.quale || 0) + 1) >= d.quante;
      mostra({ gradino: 'Riga ' + ((d.quale || 0) + 1) + ' di ' + d.quante +
                        (ultima ? '. Era l\'ultima.' : '. Dimmi «ancora» per la prossima.') });
    }
  }

  /* la porta che il guscio richiama con le righe lette. Nel quaderno resta
     cosa ha letto e quanto ci ha messo: «non ha letto» e «ha letto una cosa
     sbagliata» non devono essere la stessa riga di diario. */
  window.urbeaLetto = function (righe, ms, guaio) {
    var grezze = (righe && righe.length) || 0;
    var d = lettura.risposta(righe || [], guaio || null);
    diario('LETTO: ' + grezze + ' righe grezze in ' + (ms === undefined ? '?' : ms) + ' ms → ' +
           (guaio ? ('guaio ' + guaio) : (lettura.tutte().join(' | ') || 'niente di leggibile')));
    diciLaLettura(d);
  };

  /* ---------- l'ascolto ---------- */
  var ascolto = null, ascoltoVoluto = false, micChiuso = false;
  var ascoltoItaliano = true;
  var LINGUA_ASCOLTO = { de: 'de-DE', en: 'en-GB', fr: 'fr-FR', es: 'es-ES', nl: 'nl-NL',
                         pl: 'pl-PL', cs: 'cs-CZ', zh: 'zh-CN', ro: 'ro-RO', pt: 'pt-PT',
                         da: 'da-DK', hu: 'hu-HU', sv: 'sv-SE', ja: 'ja-JP', ru: 'ru-RU',
                         ko: 'ko-KR', nb: 'nb-NO', fi: 'fi-FI', el: 'el-GR', ar: 'ar-SA' };
  function laLinguaDellAscolto() {
    var q = lingua.quale();
    var sua = LINGUA_ASCOLTO[q];
    if (!sua) return 'it-IT';
    ascoltoItaliano = !ascoltoItaliano;
    var scelta = ascoltoItaliano ? 'it-IT' : sua;
    diario('ASCOLTO: ' + scelta);
    return scelta;
  }
  function apriAscolto() {
    micChiuso = false;
    /* al guscio si dice in che lingua ascoltare: lui ha un
       riconoscitore solo, e la lingua gliela cambiamo noi a ogni giro. */
    if (window.urbeaAscolta) { try { window.urbeaAscolta(laLinguaDellAscolto()); } catch (e) {} return; }
    var R = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!R || ascolto) return;
    try {
      ascolto = new R();
      /* SI ASCOLTA IN DUE LINGUE, A TURNO — 28/10/2026.
         Un riconoscitore ha una lingua sola, e il turista deve poter
         dire sia «portami a casa» sia «bring mich nach Hause». Ma
         l'ascolto si richiude dopo ogni frase e si riapre da se': a
         ogni riapertura si cambia lingua. Una frase su due, quindi, e
         quella giusta — e con tre ipotesi per volta ne resta fuori
         poco. In italiano non cambia niente: si resta sempre su it-IT. */
      ascolto.lang = laLinguaDellAscolto();
      ascolto.continuous = true; ascolto.interimResults = false;
      /* TRE IPOTESI, NON UNA — 28/10/2026
         Il riconoscitore ne ha sempre piu' d'una in mano, ma di suo ne
         consegna una sola: se quella e' sbagliata, il comando e' perso.
         E' il difetto della chiusura a voce, quello che Vince ha visto
         «le altre volte»: lui diceva «Yourbea, fermati» e arrivava
         «Ok Urbe fermati», oppure «Curve affermati». La seconda o la
         terza ipotesi erano quelle buone, e le buttavamo via.
         Tre e non dieci: piu' giu' le ipotesi diventano fantasiose, e
         una frase qualunque finirebbe per somigliare a un comando. */
      ascolto.maxAlternatives = 3;
      ascolto.onresult = function (e) {
        for (var i = e.resultIndex; i < e.results.length; i++) {
          if (!e.results[i].isFinal) continue;
          var ipotesi = [];
          for (var j = 0; j < e.results[i].length && j < 3; j++) {
            if (e.results[i][j] && e.results[i][j].transcript) ipotesi.push(e.results[i][j].transcript);
          }
          ipotesi = perIlTurno(ipotesi);   // parti/turno.js
          if (ipotesi) comandoFraLeIpotesi(ipotesi);
        }
      };
      ascolto.onend = function () { ascolto = null; if (ascoltoVoluto && !micChiuso) apriAscolto(); };
      /* IL MICROFONO CHE NON SI APRE SI DICE — 05/11/2026.
         Prima l'errore si buttava senza una riga: nei diari dei tester
         il microfono risultava «aperto» e poi niente, per minuti. E con
         'not-allowed' l'ascolto si spegneva per sempre: la rete di
         sicurezza del primo tocco era gia' stata spesa dal tentativo
         «da sola» della porta. Adesso si scrive perche', e il prossimo
         tocco sullo schermo riprova. */
      ascolto.onstart = function () { diario('MICROFONO: ascolta (' + ascolto.lang + ')'); };
      ascolto.onerror = function (ev) {
        var perche = (ev && ev.error) || 'errore ignoto';
        if (perche === 'no-speech' || perche === 'aborted') return;   // normali, non guasti
        diario('MICROFONO: non ascolta — ' + perche);
        if (perche === 'not-allowed' || perche === 'service-not-allowed') {
          ascoltoVoluto = false;
          ['pointerdown', 'touchstart', 'keydown'].forEach(function (q) {
            document.addEventListener(q, function () {
              if (micChiuso || ascolto) return;
              diario('MICROFONO: riprovo col tocco');
              apriAscolto();
            }, { once: true, passive: true });
          });
        }
      };
      ascoltoVoluto = true;
      ascolto.start();
    } catch (e) { ascolto = null; diario('MICROFONO: non parte — ' + ((e && (e.name || e.message)) || 'motivo ignoto')); }
  }
  /* ---------- TOCCA E PARLA ---------- 05/11/2026
     La scorta del browser: le regole e le prove stanno in parti/parla.js.
     Qui solo i fili: con cosa si ascolta, cosa si fa della frase, e come
     si sospende l'ascolto sempre aperto mentre lavora lui. */
  var eraInAscolto = false;
  var toccaEParla = Parla({
    crea: function () {
      var R = window.SpeechRecognition || window.webkitSpeechRecognition;
      return R ? new R() : null;
    },
    lingua: function () { return laLinguaDellAscolto(); },
    dice: function (t) { voce.parla(t, { livello: voce.GUIDA, ancheSeUguale: true }); },
    /* anche Tocca e parla passa dal vigile (prima non aveva filtri): il
       tocco dice che la frase e' per lei, l'eco resta un'eco */
    alSentito: function (ipotesi) { var x = perIlTurno(ipotesi); if (x) comandoFraLeIpotesi(x); },
    zittisci: function () { voce.ferma('tocca e parla'); },
    prima: function () {
      turno.tocco();
      eraInAscolto = !!ascolto || ascoltoVoluto;
      chiudiAscolto();
      try { el('tocca-parla').classList.add('ascolta'); } catch (e) {}
    },
    dopo: function () {
      try { el('tocca-parla').classList.remove('ascolta'); } catch (e) {}
      if (eraInAscolto && acceso) apriAscolto();
    },
    segnale: function () { vibra('piano'); },
    diario: diario
  });
  function chiudiAscolto() {
    micChiuso = true;
    if (window.urbeaChiudiAscolto) { try { window.urbeaChiudiAscolto(); } catch (e) {} return; }
    if (ascolto) { try { ascolto.abort ? ascolto.abort() : ascolto.stop(); } catch (e) {} ascolto = null; }
  }
  /* UN COMANDO DELL'UTENTE NON SI BUTTA MAI, nemmeno se l'app sta parlando:
     chi parla sopra la guida ha ragione, ed e' il modo naturale di usarla.
     (Nella vecchia app questo scarto faceva sembrare l'app sorda: «portami a
     via Gioberti» detto mentre diceva la via non faceva niente.)
     L'eco della propria voce non arriva qui, perche' il microfono e' chiuso
     mentre l'app parla; e se arriva, il diario lo scrive. */
  /* ---------- «UN NON VEDENTE NON DEVE SENTIRSI SOLO» ----------
     Parole di Vince, 16/10, e sono la regola che tiene insieme tutte le
     altre. Due silenzi la rompevano:

     1. PARLARE ALL'APP E NON RICEVERE NIENTE. I comandi che non si
        capiscono venivano ignorati di proposito — il microfono sta aperto
        tutto il giorno e sente conversazioni intere, e rispondere a tutto
        sarebbe peggio. Ma se uno si rivolge PROPRIO a lei e lei tace, è
        come essere lasciati a metà discorso. Allora: se la frase sembra
        rivolta all'app — la chiama per nome, o è corta e comincia con un
        verbo — si risponde che non si è capito. Altrimenti, silenzio.
     2. NON SENTIRLA PIÙ PER MINUTI. Chi non vede non può controllare lo
        schermo per sapere se funziona ancora. */
  function sembraRivoltoANoi(t) {
    if (/\b(?:urbea|yourbea|urbe|erbe|rube)\b/.test(t)) return true;
    var parole = t.split(' ');
    if (parole.length > 14) return false;                // un discorso, non una domanda
    /* PRIMA come comincia, poi quanto è lunga. Al contrario — come l'avevo
       scritta — «dimmi una cosa a caso che non esiste» veniva buttata per
       via delle otto parole, senza nemmeno guardare che cominciava con
       «dimmi»: e uno che chiede qualcosa resta senza risposta. */
    /* ---------- «PUOI SCENDERE» NON E' UNA DOMANDA PER ME ---------- 31/10/2026
       Via dei Corazzieri, 12:49 → 13:01: 13 frasi sentite, e quasi tutte
       erano Vince che parlava con la figlia — «orsetto», «togli»,
       «ciao», «piccolina», «puoi scendere», «ormai sono magro biotico».
       A «puoi scendere» l'app ha risposto a voce alta «Questa non l'ho
       capita. Se vuoi, dimmi comandi...», perche' qui bastava cominciare
       con «puoi». Bastavano anche «mi», «ti», «che», «come»: cioe' mezzo
       parlato di tutti i giorni.
       Chi parla con l'app, in pratica, la chiama per nome o le chiede
       qualcosa con un verbo: quella e' la riga. Tutto il resto non e' per
       noi, e si lascia perdere in silenzio — nel quaderno resta scritto. */
    if (/^(?:dimmi|dammi|fammi|portami|accompagnami|leggi|cerca|trova|raccontami|ripeti|descrivi|segna|registra|apri|chiudi|aiuto)\b/.test(t)) return true;
    return /^(?:dove sono|dove siamo|dov e|cosa c e|cosa vedo|cosa ci e|quanto manca|quanti passi|che strada|che numero|come arrivo|come si chiama|chi e)\b/.test(t);
  }

  /* ---------- «CREA PERCORSO» NON E' UN NOME DI PERSONA ----------
     Trovato al banco il 21/10, e non era un difetto nuovo: appena entrato
     l'app chiede «come ti chiami?», e lì accettava come nome QUALUNQUE
     cosa di una o due parole di sole lettere. Ho detto «crea percorso» e
     ho sentito «Piacere, Crea Percorso» — e da quel momento ogni comando
     finiva nella domanda sbagliata. «Dove sono», «ho finito», «portami
     casa»: tutti nomi, per lei.
     Chi non vede apre l'app e comincia a parlare: non aspetta il turno. */
  function unComando(t) {
    var n = normalizza(t);
    if (!n) return false;
    if (miei.dallaVoce(n)) return true;
    if (passeggiata.dallaVoce(n)) return true;
    for (var g in PAROLE) {
      if (!Object.prototype.hasOwnProperty.call(PAROLE, g)) continue;
      for (var i = 0; i < PAROLE[g].length; i++) if (n.indexOf(PAROLE[g][i]) >= 0) return true;
    }
    return /^(?:crea|registra|segna|impara|memorizza|manda|invia|condividi|spedisci|portami|porta|dimmi|dammi|fammi|leggi|cerca|trova|apri|chiudi|accendi|spegni|chiama|avvisa|aiuto|ferma|vai|torna|compra|ripristina|abbonamento|si|no|ok)\b/.test(n);
  }

  /* il guscio passa UNA frase (com'era prima) oppure l'elenco delle sue
     ipotesi: tutt'e due vanno bene, cosi' un'app vecchia e una nuova
     parlano con la stessa pagina. */
  window.urbeaComando = function (testo) {
    /* ---------- LA MIA VOCE NON E' UN COMANDO, NEANCHE DOPO ---------- 31/10/2026
       Via dei Corazzieri, 11:46:30 → 11:48:34. L'app ha sentito 19 frasi
       e 11 erano SUE: il riconoscitore le consegna a voce finita, cucite
       fra loro, quindi il controllo di sotto (che guarda solo la frase in
       corso, e per intero) non le prendeva. Dentro una c'era «farmacia»:
       cinque «PORTAMI A: farmacia» mai chiesti, un percorso di 102,8 km,
       e un anello — diceva «ti porto a Farmacia Marchese», si risentiva,
       ripartiva. Poi la coda si e' intasata e per il resto della
       passeggiata ha detto tre frasi sempre uguali.
       Qui si guarda tutto quello che ha detto negli ultimi due minuti, a
       pezzi di cinque parole. Un comando vero non ci cade dentro: sono
       tutti piu' corti («portami a casa», «fermati»). */
    if (typeof voce.hoDettoIo === 'function') {
      var ipotesiMie = (Array.isArray(testo) ? testo : [testo])
                         .filter(function (x) { return x; });
      var tutteMie = ipotesiMie.length > 0 && ipotesiMie.every(function (x) {
        return voce.hoDettoIo(x);
      });
      if (tutteMie) {
        /* ---------- MA LA CODA PUO' ESSERE TUA ---------- 16/11/2026
           Vienna, 00:27:43, dal quaderno di Vince:
             SENTITO: Qui intorno non ho niente da raccontare Bea fermati
             ECO: era la mia voce — Qui intorno non ho niente da raccontare...
           Il riconoscitore cuce insieme la mia frase e la sua, e qui si
           buttava tutto: dentro c'era «Bea fermati», il comando che lui
           provava a dare da due giorni. Adesso si toglie il pezzo mio e
           si guarda cosa resta: se e' un comando, vale.
           E SE NON RESTA NIENTE si butta come prima — e' il caso di via
           dei Corazzieri (31/10), dove dentro una frase mia c'era
           «farmacia» e sono partiti cinque percorsi mai chiesti. */
        var coda = '';
        if (typeof voce.senzaLaMiaVoce === 'function') {
          for (var cm = 0; cm < ipotesiMie.length && !coda; cm++) {
            var resto = voce.senzaLaMiaVoce(ipotesiMie[cm]);
            if (resto && resto.split(' ').length <= 6 && unComando(resto)) coda = resto;
          }
        }
        if (!coda) {
          diario('ECO: era la mia voce — ' + String(ipotesiMie[0]).slice(0, 60));
          return;
        }
        diario('ECO: la mia voce davanti, ma la coda e tua — ' + coda);
        testo = [coda];
      }
    }
    /* ---------- LA PROPRIA VOCE NON E' UN COMANDO ---------- 29/10/2026
       Da oggi il microfono resta aperto anche mentre l'app parla (il
       telefono ci toglie l'eco). Se un pezzo di eco passa comunque, si
       riconosce: sono le parole che stiamo dicendo in questo momento. */
    if (voce.staParlando() && typeof voce.cheStaDicendo === 'function') {
      var mia = normalizza(voce.cheStaDicendo() || '');
      var sentito = normalizza(Array.isArray(testo) ? (testo[0] || '') : (testo || ''));
      /* la soglia e' lunga per forza: «turismo» sta dentro «Dimmi:
         utilita', oppure turismo» — e scartandolo l'app non si accendeva
         piu' a voce (preso dal collaudo, voci 4 e 5, prima di
         pubblicare). Un comando e' corto; l'eco di una frase e' lunga.
         E un comando riconosciuto non si butta mai. */
      if (sentito && sentito.length >= 25 && mia && mia.indexOf(sentito) >= 0 && !unComando(sentito)) {
        diario('ECO: ho sentito me stessa, lascio perdere');
        return;
      }
    }
    /* ---------- CHI PARLA CON ALTRI NON STA PARLANDO CON ME ---------- 31/10/2026
       «Ancora troppe frasi smorzate» (Vince), per la terza mattina di
       fila. Il 30/10 avevo chiuso il doppio comando del guscio, e quello
       e' chiuso davvero; questo e' un altro. Nel quaderno di stamattina
       la riga «comando mentre parlavo: lo eseguo comunque» compare SETTE
       volte, e CINQUE stanno dentro i tre minuti di guida verso casa
       (08:29:16 → 08:31:09). Quello che l'app ha sentito, e per cui si
       e' zittita a meta' frase: «Il compleanno della principessa di»,
       «Vedi un po'», «E», «Vedi Rebecca», «US Viale Luca Cau». Vince
       stava parlando con sua figlia in macchina. Nessuna di quelle
       cinque era un comando: cinque indicazioni di strada troncate per
       niente.
       Da oggi: mentre sta parlando, una frase che nessuno riconosce non
       la interrompe. Si scrive nel quaderno e si lascia perdere. Un
       comando vero tronca come prima — chi dice «fermati» deve essere
       ubbidito a meta' parola — e per essere sicuri che non si perda
       niente passano anche il proprio nome e le segnalazioni, che hanno
       le loro regole in parti/contributi.js. Fuori da quando parla non
       cambia niente: in silenzio l'app ascolta tutto come prima. */
    /* era per me? Si obbedisce solo a chi chiama «Yourbea» (parti/ilNome.js).
       Dopo l'eco, cosi' la propria voce resta scritta come ECO. */
    testo = perIlTurno(testo);
    if (testo === null) return;
    if (voce.staParlando()) {
      /* IL RICONOSCITORE MANDA FINO A TRE IPOTESI, e il comando buono puo'
         essere la seconda: basta che UNA sia per me e passano tutte, che
         poi comandoFraLeIpotesi le prova in fila come sempre. */
      var ipotesi = (Array.isArray(testo) ? testo : [testo])
                      .map(function (x) { return normalizza(x || ''); })
                      .filter(function (x) { return x; });
      var perMe = ipotesi.some(function (u) {
        if (unComando(u)) return true;
        if (new RegExp('\\b(?:' + NOMI + ')\\b').test(u)) return true;
        if (/\b(?:portami|accompagnami|andiamo|voglio andare|devo andare|mi serve|ho bisogno|come arrivo|come ci arrivo|riportami)\b/.test(u)) return true;
        try { if (contributi.dallaVoce(u)) return true; } catch (e) {}
        return false;
      });
      if (ipotesi.length && !perMe) {
        diario('NON ERA PER ME (parlavo): ' + perIlDiario(ipotesi[0]));
        return;
      }
      diario('comando mentre parlavo: lo eseguo comunque');
    }
    if (Array.isArray(testo)) { comandoFraLeIpotesi(testo); return; }
    comando(testo || '');
  };

  /* ---------- la porta e i tasti ---------- */
  /* la posizione si avvia UNA volta: dalla schermata d'avvio, o entrando */
  var posizioneAvviata = false;
  function avviaLaPosizione() {
    if (posizioneAvviata) return;
    posizioneAvviata = true;
    diario('POSIZIONE: comincio a cercarla');
    posizione.comincia();
  }
  /* ============================================================
     IL MURO — 23/12/2026
     «L'app costa 4,99 alla settimana. Punto» (Vince).

     Chi non ha né la chiave né l'abbonamento non entra. Ma «non
     entra» qui non vuol dire una schermata muta con un tasto: chi non
     vede non lo troverebbe. Il microfono si apre lo stesso, e le due
     uniche cose che si possono fare si possono DIRE: «compra» e «ho
     una chiave».

     E si dice tutto prima, come Apple vuole e come è giusto: quanto
     costa, ogni quanto, che si rinnova da solo finché non lo fermi, e
     dove si ferma (Impostazioni dell'iPhone, non qui: non siamo noi a
     tenere i soldi).
     ============================================================ */
  var fermoAlMuro = false;
  function ilMuro() {
    fermoAlMuro = true;
    diario('MURO: non pagato e senza chiave');
    try { el('porta').hidden = false; } catch (e) {}
    var costo = abbonamento.prezzo || '4,99 €';
    /* IL RIQUADRO SOPRA LE DUE SCELTE. 23/12: la prima volta il muro
       lasciava Turismo e Utilità in vista e metteva il messaggio nel
       riquadro di sotto, dietro. Uno che vede sentiva «si paga» e
       aveva davanti due tasti che sembravano portare dentro. */
    try {
      el('muro').hidden = false;
      el('muro-costo').textContent = 'Prendi Yourbea \u2014 ' + costo + ' a settimana';
      el('muro-prezzo').textContent = costo + ' a settimana. Si rinnova da solo finché ' +
                                      'non lo fermi, dalle Impostazioni dell\u2019iPhone.';
      el('scelta-turismo').hidden = true;
      el('scelta-utilita').hidden = true;
      el('dillo-a-voce').hidden = true;   // le due parole non portano piu' da nessuna parte
    } catch (e) {}
    mostra({
      titolo: 'Yourbea si paga',
      testo: costo + ' a settimana. Si rinnova da solo finché non lo fermi, ' +
             'dalle Impostazioni dell\u2019iPhone. Hai una chiave? Dillo e la metto.',
      dove: '\u2014', gradino: ''
    });
    voce.parla('Yourbea costa ' + costo + ' a settimana, e si rinnova da solo finché non lo fermi ' +
               'dalle Impostazioni dell\u2019iPhone. Dimmi «compra» e lo prendo. ' +
               'Se hai già pagato, dimmi «ripristina». Se ti abbiamo dato una chiave, dimmi «ho una chiave».',
               { livello: voce.GUIDA, ancheSeUguale: true });
    /* il microfono si apre lo stesso: è l'unico modo che ha per
       rispondere uno che non vede lo schermo */
    avviaLaPosizione();
    apriAscolto();
  }
  /* al banco di prova serve poter bussare alla porta da fuori: senza
     questo il muro si proverebbe solo leggendo il sorgente, e una
     prova che legge il sorgente non prova niente. */
  /* I TRE TASTI DEL MURO fanno esattamente quello che fanno le tre
     frasi dette a voce: una strada sola, non due. */
  (function tastiDelMuro() {
    function attacca(id, cosa) {
      try { el(id).addEventListener('click', cosa); } catch (e) {}
    }
    attacca('muro-compra', function () {
      if (window.urbeaCompra) { window.urbeaCompra(); } else { diciAbbonamento(); }
    });
    attacca('muro-ripristina', function () {
      if (window.urbeaRipristina) { window.urbeaRipristina(); } else { diciAbbonamento(); }
    });
    attacca('muro-chiave', diciLaChiave);
  }());

  window.YBporta = { entra: function (q) { return entra(q || 'utilita'); },
                     puoUsare: puoUsare,
                     alMuro: function () { return fermoAlMuro; } };

  function entra(quale, riprendendo, senzaParlare) {
    if (!puoUsare()) { ilMuro(); return; }
    fermoAlMuro = false;
    try {
      el('muro').hidden = true;
      el('scelta-turismo').hidden = false;
      el('scelta-utilita').hidden = false;
      el('dillo-a-voce').hidden = false;
    } catch (e) {}
    modo = quale;
    document.body.dataset.modo = (quale === 'cultura' ? 'turismo' : 'utilita');
    /* e il tasto in fondo dice dove porta, non dove sei (03/11) */
    nomeDelCambioModo();
    el('porta').hidden = true;
    try {
      localStorage.setItem('yourbea2-modo', quale);
      localStorage.setItem('yourbea2-modo-quando', String(Date.now()));
    } catch (e) {}
    acceso = true;
    el('avvia').textContent = 'Ferma';
    diario('ENTRATO in ' + (quale === 'cultura' ? 'Turismo' : 'Utilità'));
    /* IL TASTO CHE NON PUO' FUNZIONARE NON SI MOSTRA — 05/11/2026.
       Fuori dall'app installata la fotocamera non si apre: nel diario
       del tester di Latina il tasto grande «Leggi» premuto cinque volte,
       e cinque volte «mi serve l'app installata». Per chi non vede e'
       il tasto piu' facile da trovare: deve fare qualcosa, o non esserci.
       Si guarda qui, all'ingresso: il guscio mette urbeaLeggi prima. */
    try { el('leggi-cartello').style.display = window.urbeaLeggi ? '' : 'none'; } catch (e) {}
    /* e al suo posto, nel browser, il tasto per parlare (parti/parla.js) */
    document.body.classList.toggle('nel-browser', !window.urbeaAscolta);
    avviaLaPosizione();
    apriAscolto();
    /* L'APERTURA È UNA DOMANDA, NON UN ELENCO DI FUNZIONI.
       Parole di Vince, 16/10: «per i non vedenti, secondo me, una voce che
       dice: ciao Vincenzo, cosa vuoi che facciamo? Devi andare da qualche
       parte? Ti illustro in modalità libera cosa c'è intorno? Ti cerco un
       negozio?… è come personalizzare, fa compagnia».
       Chi non vede non ha una schermata da guardare per sapere cosa può
       chiedere: o glielo si dice, o non esiste. E si chiama per nome, se
       ce l'ha detto — cambia tutto fra un apparecchio e qualcuno che ti
       accompagna. */
    /* IL NOME SI CHIEDE, NON SI ASPETTA. Il nome c'era già — serve al
       messaggio d'aiuto — ma si poteva darlo solo dicendo «io sono Vince»,
       e nessuno indovina una frase che non gli è stata detta. Così non lo
       aveva nessuno, e la voce diceva «Ciao.» a tutti. Lo si chiede la
       prima volta e basta: dalla seconda non si chiede più niente. */
    /* RIENTRANDO NON SI RICOMINCIA: ne' il nome, ne' il saluto, ne'
       l'elenco di cosa sa fare. Una parola per dire che c'e', e si
       riprende da dove si era. */
    if (riprendendo) {
      voce.parla('Riprendo.', { livello: voce.GUIDA, ancheSeUguale: true });
      mostra({ titolo: 'Riprendo', testo: 'Cerco la posizione\u2026', attesa: true, dove: '\u2014', gradino: '' });
      return;
    }
    /* entrati per chiedere subito un posto (vedi portamiA): niente
       domande di benvenuto sopra la ricerca */
    if (senzaParlare) {
      mostra({ titolo: 'Ci siamo', testo: 'Cerco\u2026', attesa: true, dove: '\u2014', gradino: '' });
      return;
    }
    if (!ioSonoIo && !nienteNome) { chiediIlNome(quale); return; }
    apertura(quale);
  }

  /* chiediIlNome(): una domanda sola, e si può non rispondere. */
  function chiediIlNome(quale) {
    inAttesaDi = { da: Date.now(), cosa: 'nome', poi: quale };
    /* e se non risponde? Non si resta fermi su una domanda: dopo mezzo
       minuto si tira avanti, e il nome si potra' dare quando vuole. */
    setTimeout(function () {
      if (inAttesaDi && inAttesaDi.cosa === 'nome') {
        inAttesaDi = null;
        diario('NOME: nessuna risposta, vado avanti');
        apertura(quale);
      }
    }, 26000);
    voce.parla('Ciao. Prima di cominciare: come ti chiami? Dimmi solo il tuo nome. ' +
               'Se preferisci non dirmelo, dì: lascia perdere.',
               { livello: voce.GUIDA, ancheSeUguale: true });
    mostra({ titolo: 'Come ti chiami?', testo: 'Dillo a voce, oppure dì «lascia perdere».', dove: '—', gradino: '' });
  }

  function apertura(quale) {
    /* L'ora dell'ultima apertura si tiene comunque: la usano le riprese
       («RIPRESA: c'era servizi, ma di 293 minuti fa»). */
    try { localStorage.setItem('yourbea2-ultima-apertura', String(Date.now())); } catch (e) {}
    var aperture = 0;
    try {
      aperture = Number(localStorage.getItem('yourbea2-aperture') || 0) + 1;
      localStorage.setItem('yourbea2-aperture', String(aperture));
    } catch (e) { aperture = 1; }
    /* IL SALUTO L'HA GIA' DATO LA PORTA — «Ciao Vincenzo, come posso
       esserti utile? Turismo o utilita?». Qui dentro non si ricomincia da
       capo: in Utilita' si fa la domanda che ha chiesto Vince, in Turismo
       si parte e si racconta. */
    /* ---------- «LA PRESENTAZIONE ALL'INIZIO FA SCHIFO» ----------
       Vince, Latina, 30/10. Quello che diceva, per intero: «Di nuovo qui
       Vincenzo. Cosa facciamo? Devi andare da qualche parte? Ti illustro
       cosa c'è intorno? O ti cerco un negozio?» — con il «come stai»
       davanti, due volte su tre, fanno CINQUE domande di fila e
       venticinque parole prima che uno possa aprire bocca.
       Due regole, e la seconda era già scritta in parti/modi.js:
       A. L'ELENCO SOLO LE PRIME VOLTE. Chi apre l'app per la terza volta
          sa cosa può chiedere; sentirselo ridire ogni volta è il modo
          più rapido per spegnerla.
       B. UNA DOMANDA SOLA. Se ha chiesto «come stai», quella è LA
          domanda e si sta a sentire (REGOLA C di modi.js): metterci
          dietro altre tre vuol dire che non si ascoltava nessuna. */
    /* ---------- TURISMO VA, UTILITA' CHIEDE ----------
       Vince, 30/10: «poi turismo va, e utilità chiedi se vuole fare un
       percorso o camminare libero». Sono le due cose che si fanno in
       Utilita', e chiederlo subito vale piu' di un elenco: a una domanda
       si risponde, un elenco si ascolta.
       In Turismo non si chiede niente: si parte e si racconta. */
    diario('APERTURA n. ' + aperture + ' in ' + quale);
    if (quale !== 'cultura') {
      voce.parla('Vuoi fare un percorso, o camminare libero?',
                 { livello: voce.GUIDA, ancheSeUguale: true });
      /* REGOLA C di parti/modi.js: a una domanda si sta a sentire. */
      inAttesaDi = { da: Date.now(), cosa: 'percorso-o-libero' };
    }
    mostra({ titolo: 'Ci siamo', testo: 'Cerco la posizione…', attesa: true, dove: '—', gradino: '' });
  }

  /* ---------- IL MODO NON LO SCEGLIE UN TOCCO A CASO ---------- 05/11/2026
     «NON SONO ENTRATO IN TURISMO» (Vince). Il quaderno del 5/11 gli da'
     ragione, e non era il suo telefono soltanto: TRE su tre, e tutti e
     tre volevano l'Utilita'.
         Vince      17:06:41 la porta parla → 17:06:42 ENTRATO in Turismo
         Jacopo     15:15:32 la porta parla → 15:15:42 ENTRATO in Turismo
         Mariolina  17:18:39 la porta parla → 17:18:42 ENTRATO in Turismo
     In nessuno dei tre c'e' un DETTO o un COMANDO prima: non l'ha detto
     nessuno. Resta il tocco — e un tocco ci vuole, perche' la pagina
     stessa dice «basta sfiorare lo schermo in qualunque punto» per far
     partire il microfono (vedi allaPorta, la rete di sicurezza). Chi non
     vede lo sfiora, e sotto il dito c'e' il bottone Turismo, che e' il
     primo della porta e occupa mezzo schermo.
     Un tocco arrivato prima che la domanda sia finita non e' una
     risposta alla domanda: e' il tocco che accende il microfono. Quindi
     per i primi due secondi i due bottoni non scelgono niente — e la
     riga nel quaderno dice da dove viene la scelta, che prima non si
     sapeva: era l'unica cosa che mancava per capirlo.
     Il tocco si ignora in due casi, e sono la stessa cosa detta due
     volte: nei primi due secondi, e finche' la domanda non e' finita —
     chi non l'ha sentita per intero non le sta rispondendo. Dura circa
     tre secondi: e' quello che prende anche il caso di Mariolina. */
  var PORTA_DA = Date.now();
  var TOCCO_TROPPO_PRESTO = 2000;
  function sceltoAllaPorta(quale, come) {
    var da = Date.now() - PORTA_DA;
    /* il tocco si ignora solo mentre si fa LA DOMANDA della porta, non
       per sempre: alle 08:55:57 quattro tocchi su Utilità, 53 secondi
       dopo, buttati perche' l'app intanto parlava d'altro (06/11/2026) */
    if (come === 'bottone' && (da < TOCCO_TROPPO_PRESTO || (voce.staParlando() && da < 15000))) {
      diario('PORTA: tocco su ' + (quale === 'cultura' ? 'Turismo' : 'Utilità') +
             ' ignorato, troppo presto (' + da + ' ms' +
             (voce.staParlando() ? ', la domanda non è finita' : '') +
             '): e\' il tocco che apre il microfono');
      return;
    }
    diario('PORTA: scelto ' + (quale === 'cultura' ? 'Turismo' : 'Utilità') + ' ' +
           (come === 'bottone' ? 'col bottone' : 'a voce') + ', ' + da + ' ms dopo l\'apertura');
    entra(quale);
  }
  el('scelta-utilita').addEventListener('click', function () { sceltoAllaPorta('servizi', 'bottone'); });
  el('scelta-turismo').addEventListener('click', function () { sceltoAllaPorta('cultura', 'bottone'); });
  el('avvia').addEventListener('click', function () {
    acceso = !acceso;
    this.textContent = acceso ? 'Ferma' : 'Avvia';
    if (acceso) { posizione.comincia(); apriAscolto(); }
    else {
      voce.ferma('chiudo l\'ascolto'); chiudiAscolto(); ascoltoVoluto = false;
      /* CHI NON VEDE SPEGNE L'APP E RESTA IN STRADA. Un «a dopo» dice che
         si è fermata lei, su richiesta, e non che è caduta: senza una
         parola, il silenzio dopo un tasto è indistinguibile da un guasto. */
      voce.parla(modi.congedo(), { livello: voce.GUIDA, ancheSeUguale: true });
    }
    diario(acceso ? 'ACCESO' : 'SPENTO');
  });
  el('parla').addEventListener('click', function () {
    voce.ferma('hai premuto per parlare');   // chi preme vuole parlare adesso
    apriAscolto();
    this.classList.add('ascolta');
    var b = this;
    setTimeout(function () { b.classList.remove('ascolta'); }, 6000);
  });
  /* SCRITTO O DETTO, È LO STESSO COMANDO. «In turismo si può scrivere o
     parlare» (Vince, 23/10). Passa da comando(), la stessa porta del
     microfono: se domani nasce un comando nuovo, nasce per tutt'e due —
     due elenchi separati si scollano, e quello scritto resta indietro.
     E come quando si preme il microfono, quello che l'app sta dicendo si
     ferma: chi scrive vuole una risposta adesso, non in coda. */
  if (el('scrivi')) {
    el('scrivi').addEventListener('keydown', function (e) {
      if (e.key !== 'Enter') return;
      var t = this.value.trim();
      this.value = '';
      if (!t) return;
      voce.ferma();
      /* QUELLO CHE SI SCRIVE È SEMPRE PER NOI. comando() tace quando la
         frase non sembra rivolta all'app — serve a non rispondere a chi
         parla con un amico accanto. Ma una frase scritta nel campo non
         può essere di nessun altro: se non si capisce, si dice. */
      if (!comando(t)) {
        voce.parla('Questa non l\'ho capita. Se vuoi, dimmi «Yourbea comandi» e ti dico cosa so fare.',
                   { livello: voce.GUIDA, ancheSeUguale: true });
      }
    });
  }
  el('sos').addEventListener('click', function () { dilloSubito(emergenza.scelte()); });
  function apriCassetto(aperto) {
    el('cassetto').classList.toggle('aperto', aperto !== false);
    el('altro').setAttribute('aria-expanded', aperto !== false ? 'true' : 'false');
  }
  /* e si chiude anche da dentro: col tasto «Indietro» e con Esc, che e'
     il tasto indietro di chi usa una tastiera o un lettore di schermo. */
  function chiudiIlCassetto() {
    /* chiuso vuol dire chiuso: la prossima volta si riapre sui comandi,
       non dentro le impostazioni dove l'avevi lasciato (03/11). */
    impostazioni(false);
    el('cassetto').classList.remove('aperto');
    el('altro').setAttribute('aria-expanded', 'false');
    try { el('altro').focus(); } catch (e) {}
  }
  el('chiudi-cassetto').addEventListener('click', chiudiIlCassetto);

  /* ============================================================
     LE VOCI DELLE DUE PAGINE — 03/11/2026
     Vince: «poi in base ai due menu... ora l'ingresso mi sembra quasi
     diretto». Ogni voce fa ESATTAMENTE quello che fa la frase detta a
     voce, perche' passa dalla stessa porta: comando(). Non c'e' un
     secondo elenco di comportamenti da tenere allineato a mano — e' la
     stessa scelta fatta il 23/10 per l'input «scrivi».
     Le frasi qui sotto non sono a caso: sono quelle che la tabella
     PAROLE riconosce davvero, e il banco (prove/menu-3-11.js) le prova
     una per una contro la tabella, non contro la mia memoria. */
  function vocePagina(id, frase) {
    var b = el(id);
    if (!b) return;
    b.addEventListener('click', function () {
      diario('MENU: ' + id + ' \u2192 \u00ab' + frase + '\u00bb');
      chiudiIlCassetto();
      comando(frase);
    });
  }
  /* pagina Turismo */
  vocePagina('v-cosa-vedere', 'cosa c\u2019\u00e8 qui');
  vocePagina('v-ancora', 'ancora');
  vocePagina('v-dove-t', 'dove sono');
  vocePagina('v-leggi-t', 'leggi');
  /* pagina Utilita' */
  vocePagina('v-casa', 'portami a casa');
  /* «Portami a...»: la meta' non si sa ancora, e la si chiede. E' la
     stessa domanda che fa la porta quando rispondi «un percorso». */
  vocePagina('v-portami', 'un percorso');
  vocePagina('v-libero', 'camminare libero');
  vocePagina('v-intorno', 'cosa c\u2019\u00e8 intorno');
  vocePagina('v-civico', 'che numero siamo');
  vocePagina('v-leggi-u', 'leggi');
  vocePagina('v-miei', 'che posti ho');
  /* la riga in fondo */
  vocePagina('v-aiuto', 'aiuto');
  /* «Avvisa qualcuno» non e' un comando da dire: e' il tasto che c'e'
     gia', con la sua conferma. Si tocca quello, cosi' esiste un solo
     comportamento e non due. */
  if (el('v-avvisa')) {
    el('v-avvisa').addEventListener('click', function () {
      chiudiIlCassetto();
      try { el('avvisa-contatto').click(); } catch (e) {}
    });
  }
  /* ---------- LE IMPOSTAZIONI ----------
     Si entra e si esce: una pagina per volta. Il tasto dice dove porta,
     non dove sei — «Impostazioni» per entrare, «\u2039 Torna ai comandi»
     per uscire: chi non vede ha solo questa riga per capirlo. */
  function impostazioni(aperte) {
    var c = el('cassetto');
    c.classList.toggle('impostazioni', aperte);
    el('voci-impostazioni').hidden = !aperte;
    var b = el('v-impostazioni');
    b.textContent = aperte ? '\u2039 Torna ai comandi' : 'Impostazioni';
    b.setAttribute('aria-expanded', aperte ? 'true' : 'false');
  }
  if (el('v-impostazioni')) {
    el('v-impostazioni').addEventListener('click', function () {
      impostazioni(el('voci-impostazioni').hidden);
    });
  }
  /* IL NOME DEL TASTO DICE DOVE PORTA, non in che modo sei: «Vai in
     Utilita'» mentre sei in Turismo. «Cambia modo» non diceva niente a
     chi non vede lo schermo. */
  function nomeDelCambioModo() {
    var b = el('cambia-modo');
    if (!b) return;
    b.textContent = (modo === 'cultura') ? 'Vai in Utilit\u00e0' : 'Vai in Turismo';
  }
  /* arrivati in fondo la sfumatura si toglie, se no l'ultima riga resta
     sbiadita e sembra spenta. */
  el('cassetto').addEventListener('scroll', function () {
    var c = el('cassetto');
    c.classList.toggle('in-fondo', c.scrollTop + c.clientHeight >= c.scrollHeight - 4);
  });
  el('cassetto').addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { chiudiIlCassetto(); e.preventDefault(); }
  });
  el('altro').addEventListener('click', function () {
    var aperto = el('cassetto').classList.toggle('aperto');
    this.setAttribute('aria-expanded', aperto ? 'true' : 'false');
    /* si apre sempre sulla pagina del modo in cui sei, mai sulle
       impostazioni (03/11) */
    if (aperto) { impostazioni(false); nomeDelCambioModo(); }
  });

  /* il tasto di casa, e il posto dove si scrive l'indirizzo */
  /* ---------- IL TASTO IN TASCA ---------- 30/10/2026
     Latina, 16:09:51: è partito un percorso per casa di 58,4 chilometri
     che Vince non aveva chiesto — «e voleva portarmi a casa», «mai
     chiesto». Nei 22 secondi prima, nel quaderno, non c'è nessuna frase
     sentita: l'unica altra via è questo tasto, grande quanto lo schermo e
     in fondo alla pagina, dove il pollice finisce camminando. E il tocco
     ha buttato via la strada che stava facendo.
     Perciò: se una guida è accesa, un tocco solo non la butta. Si chiede,
     e basta un secondo tocco — o un «sì» — per confermare. Senza nessuna
     guida accesa il tasto parte com'è sempre stato: un tocco a vuoto non
     fa danni a nessuno. */
  var casaChiesta = 0;
  el('vai-a-casa').addEventListener('click', function () {
    var adesso = Date.now();
    if (guida.meta() && adesso - casaChiesta > 12000) {
      casaChiesta = adesso;
      metaInDubbio = null;
      diario('TASTO CASA: guida accesa, chiedo conferma');
      voce.parla('Ti sto accompagnando da un\'altra parte. Ti porto a casa? Dimmi sì, o tocca di nuovo.',
                 { livello: voce.GUIDA, ancheSeUguale: true });
      inAttesaDi = { da: adesso, cosa: 'conferma-casa' };
      return;
    }
    casaChiesta = 0;
    aCasa();
  });
  el('leggi-cartello').addEventListener('click', leggiIlCartello);
  el('avvisa-contatto').addEventListener('click', function () { avvisaOra('chiamata'); });
  el('messaggio-contatto').addEventListener('click', function () { avvisaOra('messaggio'); });
  scriviTastoAvvisa();
  el('dove-abito').addEventListener('click', function () {
    var r = el('riga-casa');
    r.hidden = !r.hidden;
    if (!r.hidden) {
      el('casa-indirizzo').value = casa || '';
      voce.parla('Scrivi la via, il numero e la città di casa tua, poi salva.', { livello: voce.GUIDA, ancheSeUguale: true });
    }
  });
  el('casa-salva').addEventListener('click', function () {
    var v = el('casa-indirizzo').value.trim();
    if (!v) { voce.parla('Mi serve l\'indirizzo: via, numero e città.', { livello: voce.GUIDA, ancheSeUguale: true }); return; }
    casa = v;
    try { localStorage.setItem('yourbea2-casa', casa); } catch (e) {}
    el('riga-casa').hidden = true;
    voce.parla('Casa tua è ' + casa + '. Da adesso basta dire «portami a casa».', { livello: voce.GUIDA, ancheSeUguale: true });
  });
  function scriviTastoMusica() {
    try { el('musica').textContent = musica.eAccesa() ? 'Musica: accesa' : 'Musica: spenta'; } catch (e) {}
  }
  function cambiaMusica(accendere) {
    var ora = accendere === undefined ? !musica.eAccesa() : !!accendere;
    musica.accendi(ora);
    try { localStorage.setItem('yourbea2-musica2', ora ? 'si' : 'no'); } catch (e) {}
    scriviTastoMusica();
    voce.parla(ora
      ? (modo === 'cultura' ? 'Musica accesa, piano, sotto il racconto.'
                            : 'Musica accesa: si sentirà in Turismo. In Utilità resta muta.')
      : 'Musica spenta.', { livello: voce.GUIDA, ancheSeUguale: true });
  }
  el('musica').addEventListener('click', function () { cambiaMusica(); });

  /* cosaSentire(): l'interruttore fra «tutto» e «solo i monumenti». Si dice
     cosa cambia, non «fatto»: chi non vede non ha una spunta da guardare. */
  function cosaSentire(solo) {
    soloMonumenti = !!solo;
    try { localStorage.setItem('yourbea2-solo-monumenti', soloMonumenti ? 'si' : 'no'); } catch (e) {}
    scriviTastoCosaSentire();
    voce.parla(soloMonumenti
      ? 'Da adesso ti dico solo i monumenti e i luoghi. Negozi, incroci e attraversamenti li lascio stare. Le strade e gli avvisi te li dico sempre. Per tornare a sentire tutto, dimmi: dimmi tutto.'
      : 'Da adesso ti dico tutto quello che c\'è: luoghi, negozi, incroci e attraversamenti.',
      { livello: voce.GUIDA, ancheSeUguale: true });
  }
  function scriviTastoCosaSentire() {
    try {
      el('cosa-sentire').textContent = soloMonumenti ? 'Dico: solo monumenti' : 'Dico: tutto';
    } catch (e) {}
  }
  el('cosa-sentire').addEventListener('click', function () { cosaSentire(!soloMonumenti); });

  /* IL TASTO DEI PERCORSI TUOI. La voce li sapeva fare da sempre, ma
     nessuno poteva scoprirli: non erano scritti da nessuna parte.
     Il tasto fa esattamente quello che fa la voce — stessa strada, stesso
     codice provato — e cambia faccia mentre registri, cosi' si vede a
     colpo d'occhio che l'app sta imparando la strada. */
  function scriviTastoPercorso() {
    try {
      el('percorso').textContent = miei.staRegistrando() ? 'Ho finito il percorso' : 'Crea un percorso';
    } catch (e) {}
  }
  el('percorso').addEventListener('click', function () {
    comando(miei.staRegistrando() ? 'ho finito' : 'crea percorso');
    scriviTastoPercorso();
  });
  scriviTastoPercorso();

  /* IL TASTO DELLE PASSEGGIATE. «Nella modalita' turismo deve essere
     agevole sceglierli» (Vince, 23/10). I 137 giri c'erano gia' e si
     potevano avere solo sapendo la parola: «passeggiate». E' lo stesso
     difetto di «crea percorso» — una funzione che esiste solo come
     formula da sapere a memoria non esiste per chi non vede.
     Il tasto dice l'elenco e poi si sceglie a voce, «comincia la
     prima», oppure si ripreme: il secondo tocco comincia la prima,
     perche' chi ha premuto una volta ha gia' detto che vuole andare. */
  var elencoDetto = 0;
  function scriviTastoPasseggiate() {
    try {
      var t = el('passeggiate');
      if (!t) return;
      t.hidden = (modo !== 'cultura');
      t.textContent = passeggiata.inCorso() ? 'Ferma la passeggiata'
        : (Date.now() - elencoDetto < 30000 ? 'Comincia la prima' : 'Passeggiate qui');
    } catch (e) {}
  }
  if (el('passeggiate')) {
    el('passeggiate').addEventListener('click', function () {
      if (passeggiata.inCorso()) { comando('ferma'); elencoDetto = 0; }
      else if (Date.now() - elencoDetto < 30000) { comando('comincia la prima'); elencoDetto = 0; }
      else { comando('passeggiate'); elencoDetto = Date.now(); }
      scriviTastoPasseggiate();
    });
    setInterval(scriviTastoPasseggiate, 1500);
    scriviTastoPasseggiate();
  }
  setInterval(scriviTastoPercorso, 2000);
  scriviTastoCosaSentire();
  scriviTastoMusica();

  el('testo-piu').addEventListener('click', function () {
    var ora = document.body.dataset.testo;
    var prossimo = ora === 'normale' ? 'grande' : (ora === 'grande' ? 'enorme' : 'normale');
    document.body.dataset.testo = prossimo;
    try { localStorage.setItem('yourbea2-testo', prossimo); } catch (e) {}
    voce.parla('Testo ' + prossimo + '.', { livello: voce.GUIDA, ancheSeUguale: true });
  });
  /* ---------- IL TASTO IN FONDO PORTA ALL'ALTRA PAGINA ---------- 03/11/2026
     «Come si passa da una pagina all'altra: sullo schermo, il bottone in
     fondo (Vai in Turismo / Vai in Utilita')» (Vince, 31/10).
     Fin qui questo tasto si chiamava «Cambia modo» e riapriva la PORTA:
     tornavi all'inizio e dovevi scegliere da capo. Adesso cambia modo
     davvero, con la stessa strada della voce — comando('turismo') — che
     e' la sola che fa tutto quello che serve: il modo, la pagina, la
     mappa, e cosa l'app racconta. */
  el('cambia-modo').addEventListener('click', function () {
    chiudiIlCassetto();
    comando(modo === 'cultura' ? 'utilita' : 'turismo');
  });
  el('dimmi-dove').addEventListener('click', diciDove);
  el('chi-chiamare').addEventListener('click', function () {
    var r = el('riga-contatto');
    r.hidden = !r.hidden;
    if (!r.hidden && contatto) { el('contatto-nome').value = contatto.nome || ''; el('contatto-tel').value = contatto.telefono || ''; }
    if (!r.hidden) voce.parla('Scrivi il nome e il numero di chi deve venire ad aiutarti, poi salva.', { livello: voce.GUIDA, ancheSeUguale: true });
  });
  el('contatto-salva').addEventListener('click', function () {
    var nome = el('contatto-nome').value.trim(), tel = el('contatto-tel').value.trim();
    if (!nome || !tel) { voce.parla('Mi servono il nome e il numero.', { livello: voce.GUIDA, ancheSeUguale: true }); return; }
    contatto = { nome: nome, telefono: tel };
    try { localStorage.setItem('yourbea2-contatto', JSON.stringify(contatto)); } catch (e) {}
    emergenza.conContatto(contatto);
    scriviTastoAvvisa();
    el('riga-contatto').hidden = true;
    voce.parla('Ho registrato ' + nome + '. In emergenza posso avvisarlo e dirgli dove sei.', { livello: voce.GUIDA, ancheSeUguale: true });
  });
  /* la lingua dal cassetto: la scelta la tiene il telefono, cosi' chi
     riapre l'app la ritrova. Se il file dei testi non c'e', `cambia`
     torna all'italiano da se' e qui non si rompe niente. */
  (function () {
    /* i due elenchi — quello della porta e quello del cassetto — sono la
       stessa scelta: si tengono allineati, se no uno dice una cosa e
       l'altro un'altra. */
    var scelta = el('scegli-lingua');
    var allaPorta = el('lingua-porta');
    if (!scelta) return;
    try {
      var tenuta = localStorage.getItem('yourbea2-lingua');
      if (tenuta) { scelta.value = tenuta; lingua.cambia(tenuta); }
      else scelta.value = lingua.quale();
    } catch (e) {}
    if (allaPorta) { allaPorta.value = scelta.value; allaPorta.addEventListener('change', function () {
      scelta.value = allaPorta.value;
      scelta.dispatchEvent(new Event('change'));
    }); }
    scelta.addEventListener('change', function () {
      var q = scelta.value;
      try { localStorage.setItem('yourbea2-lingua', q); } catch (e) {}
      lingua.cambia(q).then(function (fatta) {
        scelta.value = fatta;
        if (allaPorta) allaPorta.value = fatta;
        /* la frase si passa in ITALIANO: a tradurla ci pensa voce.parla,
           che e' l'ultimo punto. Passandogliela gia' tradotta, lei la
           cercava nella tabella e non la trovava. */
        voce.parla(fatta === 'it' ? 'Parlo italiano.' : 'Va bene.',
                   { livello: voce.GUIDA, ancheSeUguale: true });
        diario('LINGUA: scelta dal cassetto → ' + fatta);
      });
    });
  }());

  /* mandaIlDiario(): dal tasto o dalla voce. Dalla voce manca il tocco
     che il browser vuole per aprire la condivisione: allora si chiede
     un tocco, dovunque, e la condivisione si apre con quello. */
  function mandaIlDiario(daVoce) {
    if (daVoce && !window.urbeaHaPosizione) {
      diario('DIARIO: chiesto a voce, aspetto un tocco');
      voce.parla('Per mandare il diario tocca lo schermo una volta, dove vuoi.',
                 { livello: voce.GUIDA, ancheSeUguale: true });
      document.addEventListener('click', function () { mandaIlDiario(false); },
                                { once: true, capture: true });
      return;
    }
    diario('DIARIO: lo mando');
    if (navigator.share) {
      voce.parla('Ti apro la condivisione: scegli WhatsApp e mandalo a Vince.',
                 { livello: voce.GUIDA, ancheSeUguale: true });
    }
    laCondivisione();
  }
  el('manda-diario').addEventListener('click', function () { mandaIlDiario(false); });
  el('tocca-parla').addEventListener('click', function () {
    diario('PARLA: tocco sul tasto');
    toccaEParla.tocca();
  });
  function laCondivisione() {
    var s = posizione.leggi();
    var capo = 'Yourbea nuova — diario\n' + (navigator.userAgent || '') +
               '\nmodo: ' + modo + ' | posizione: ' + (s.pronto ? s.lat.toFixed(5) + ',' + s.lon.toFixed(5) : 'no') + '\n\n';
    var testo = capo + DIARIO.join('\n') +
                '\n\n===== TRACCIA (serve a rifare la camminata) =====\n' +
                window.YB.traccia();
    if (navigator.share) { navigator.share({ title: 'Diario di Yourbea', text: testo }).catch(function () {}); return; }
    if (navigator.clipboard) navigator.clipboard.writeText(testo).then(function () {
      voce.parla('Il diario è negli appunti.', { livello: voce.GUIDA, ancheSeUguale: true });
    });
  }

  /* ---------- i dati, e si parte ---------- */
  try {
    var t = localStorage.getItem('yourbea2-testo');
    if (t) document.body.dataset.testo = t;
  } catch (e) {}
  /* il ?v= dei dati si legge dal proprio tag <script>, cosi' non c'e' un
     secondo posto dove ricordarsi di alzarlo a mano. Senza, la cassaforte
     terrebbe i luoghi di ieri mentre tutto il resto e' nuovo: lo stesso
     difetto che il 15/10 ha fatto perdere due giorni, solo sui dati. */
  /* VER sta in cima al file: qui si dice solo quale e'. */
  diario('VERSIONE: ' + (VER.replace('?v=', '') || 'sconosciuta'));
  fetch('dati/luoghi.json' + VER).then(function (r) { return r.json(); }).then(function (l) {
    LUOGHI = l;
    diario('dati: ' + LUOGHI.length + ' luoghi, ' + LUOGHI.filter(function (x) { return x.a; }).length + ' approfondimenti');
    stato('pronta · <b>' + LUOGHI.length + '</b> luoghi');
    /* le passeggiate DOPO i luoghi, non in parallelo: le tappe sono luoghi, e
       senza i luoghi ogni tappa resterebbe muta e la passeggiata si
       butterebbe da sé. Se le passeggiate non arrivano, l'app funziona
       comunque: è il racconto che porta il peso. */
    return fetch('dati/passeggiate.json' + VER).then(function (r) { return r.json(); }).then(function (pp) {
      var quante = passeggiata.conDati(pp, LUOGHI);
      diario('passeggiate: ' + quante + ' giri, ' +
             pp.reduce(function (n, x) { return n + (x.t ? x.t.length : 0); }, 0) + ' tappe');
    }).catch(function () { diario('PASSEGGIATE NON CARICATE'); });
  }).catch(function () {
    diario('DATI NON CARICATI');
    stato('dati non caricati', true);
  });

  /* ============================================================
     ENTRARE NELL'APP PARLANDO
     «Fai in modo che la app si possa attivare vocalmente» (Vince, 21/10).
     Alla porta i comandi «turismo» e «utilità» c'erano gia' — e la pagina
     li prometteva per scritto, «puoi anche dirlo» — ma il microfono alla
     porta non lo apriva nessuno: apriAscolto() veniva chiamato DOPO
     entra(), cioe' dopo che uno aveva premuto. Chi non vede non premeva
     mai, e la promessa scritta sulla pagina era muta.

     DUE COSE CHE NON POSSIAMO FARE, e vanno dette:
     - APRIRE L'APP CHIUSA non lo puo' fare una pagina. Lo fa il sistema:
       su Android, installata dal Play Store, «Ok Google, apri Yourbea»;
       su iPhone serve una scorciatoia di Siri nel guscio.
     - IL MICROFONO, la prima volta, lo apre il telefono solo dopo un
       tocco. Allora: si prova subito (se il permesso c'e' gia', come
       nell'app installata, funziona), e se non va basta sfiorare lo
       schermo in qualunque punto — non c'e' un tasto da trovare.
     ============================================================ */
  /* ---------- SI RIPRENDE, NON SI RICOMINCIA ----------
     28/10, cinque ore in giro per Roma: la pagina e' ripartita da zero
     DIECI volte, e nel diario c'e' sempre la stessa terzina —
         — in sottofondo — memoria 30 MB
         — chiusa dal sistema o dall'utente —
         — acceso —
     cioe' il telefono va in tasca, iOS scarica la pagina, e quando torna
     davanti si riparte dall'inizio: la porta, «dimmi utilita' oppure
     turismo», un altro saluto. Diciannove volte la domanda, diciotto il
     saluto, e Vince: «capirai che siamo sempre punto e a capo».
     Chi non vede il telefono lo tiene in tasca: questo e' il caso
     normale, non l'eccezione. Il modo lo salvavamo gia' dal primo giorno
     e non lo rileggeva nessuno.
     Dopo due ore invece si ricomincia davvero: allora l'app e' stata
     chiusa e riaperta, e un saluto ci vuole. */
  var RIPRENDE_ENTRO = 2 * 3600 * 1000;
  (function riprendi() {
    var quale = null, quando = 0;
    try {
      quale = localStorage.getItem('yourbea2-modo');
      quando = Number(localStorage.getItem('yourbea2-modo-quando') || 0);
    } catch (e) {}
    if (quale !== 'cultura' && quale !== 'servizi') return;
    var da = Date.now() - quando;
    if (!quando || da > RIPRENDE_ENTRO) {
      diario('RIPRESA: c\'era ' + quale +
             (quando ? (', ma di ' + Math.round(da / 60000) + ' minuti fa')
                     : ', ma non so di quando') +
             ': ricomincio dalla porta');
      return;
    }
    /* ---------- LA PORTA SI APRE SEMPRE ---------- 31/10/2026
       «Gia' dall'inizio e' entrata direttamente alla seconda pagina senza
       presentazione e senza possibilita' di scegliere» (Vince). Era
       questa ripresa: se avevi usato l'app da meno di due ore, entrava
       muta nel modo di prima. L'avevo decisa io, e nessuno l'aveva
       chiesta. Da oggi la porta, il buongiorno e la scelta ci sono ogni
       volta che l'app si apre: l'inizio non si salta. Il modo resta
       salvato per il resto (il titolo, la lingua), ma non apre niente. */
    diario('RIPRESA: c\'era ' + quale + ' di ' + Math.round(da / 1000) +
           ' s fa, ma l\'inizio non si salta: resto alla porta');
  })();

  /* e finche' si cammina l'orologio della ripresa va avanti: cinque ore
     di passeggiata non sono «chiusa due ore fa». */
  setInterval(function () {
    if (!acceso || !modo) return;
    try { localStorage.setItem('yourbea2-modo-quando', String(Date.now())); } catch (e) {}
  }, 30000);

  (function allaPorta() {
    if (el('porta').hidden) return;
    var giaFatto = false;
    function apri(perche) {
      if (giaFatto) return;
      giaFatto = true;
      finisciAvvio();
      /* PRIMA LA DOMANDA, POI IL MICROFONO — 06/11/2026. Aperto insieme
         alla voce, il microfono sentiva lei: alle 07:53:44 ha consegnato
         «buongiorno vuoi entrare in turismo» e la porta e' entrata in
         Turismo da sola. Nell'app installata si aspetta che abbia finito
         di parlare. Nel browser no: li' il microfono si apre solo dentro
         il tocco, e aspettare vorrebbe dire perderlo. */
      if (perche === 'col tocco' && !window.urbeaAscolta) {
        diario('PORTA: apro il microfono (col tocco)');
        apriAscolto();
      } else {
        (function quandoHaFinito(n) {
          if (n < 48 && voce.staParlando()) { setTimeout(function () { quandoHaFinito(n + 1); }, 250); return; }
          diario('PORTA: apro il microfono (' + perche + ', dopo la domanda)');
          apriAscolto();
        })(0);
      }
      /* la frase solo se NON c'e' un lettore di schermo: con VoiceOver o
         TalkBack acceso la pagina viene gia' letta, e due voci sopra la
         stessa cosa e' quello che Dario ha chiamato «troppo frenetico». */
      if (!voiceOver) {
        /* ---------- LA PRESENTAZIONE, PAROLA PER PAROLA DI VINCE ----------
           30/10/2026, dopo Latina: «la presentazione all'inizio fa schifo».
           Prima erano due presentazioni una dietro l'altra — «Dimmi:
           utilità, oppure turismo.» alla porta, e appena dentro «Di nuovo
           qui Vincenzo. Cosa facciamo? Devi andare da qualche parte? Ti
           illustro cosa c'è intorno? O ti cerco un negozio?»: con il «come
           stai» davanti, cinque domande e venticinque parole prima che uno
           potesse aprire bocca.
           Queste due frasi le ha dettate lui, in quest'ordine.
           E il 31/10, dopo averla usata, l'ha dettata di nuovo: «cioe'
           almeno buongiorno Vincenzo, vuoi entrare in turismo o in
           utilita'» — «non che inizia a balbettare sin dall'inizio».
           Una frase, un nome, una domanda. Niente altro, finche' non
           risponde. */
        /* 06/11/2026, di nuovo parole sue: «ciao Vincenzo vuoi utilità o turismo» */
        voce.parla('Ciao' + (ioSonoIo ? ' ' + ioSonoIo : '') +
                   ', vuoi utilità o turismo?',
                   { livello: voce.GUIDA, ancheSeUguale: true });
      }
    }
    /* cinque secondi di schermata Yourbea, poi la domanda (06/11/2026) */
    var AVVIO = (typeof window.YB_AVVIO_MS === 'number') ? window.YB_AVVIO_MS : 5000;   // le prove la accorciano
    /* «che in quei 5 secondi trova anche la posizione» (Vince, 06/11):
       si comincia a cercarla adesso, cosi' entrando e' gia' pronta. */
    avviaLaPosizione();
    function finisciAvvio() {
      var a = el('avvio');
      if (a && !a.hidden) { a.hidden = true; diario('AVVIO: finita la schermata'); }
    }
    setTimeout(function () { apri('da sola'); }, AVVIO);
    /* la rete di sicurezza: il primo tocco, dovunque sia */
    ['pointerdown', 'touchstart', 'keydown'].forEach(function (q) {
      document.addEventListener(q, function () { apri('col tocco'); }, { once: true, passive: true });
    });
  })();

  window.YB.diagnosi = function () {
    var s = posizione.leggi();
    return {
      versione: 'nuova 0.1', modo: modo, acceso: acceso,
      posizione: s.pronto ? (s.lat.toFixed(5) + ',' + s.lon.toFixed(5)) : s.comeVa,
      fermoDa: Math.round(s.fermoDa / 1000) + ' s', direzioneBuona: s.direzioneBuona,
      luoghi: LUOGHI.length, vicini: vicini().slice(0, 5).map(function (o) { return o.p.n + ' ' + Math.round(o.m) + 'm'; }),
      staParlando: voce.staParlando(), inCoda: voce.inCoda().length,
      inCorso: racconto.inCorso() ? racconto.inCorso().n : null,
      saLeggere: !!window.urbeaLeggi, lettura: lettura.aChePunto(),
      passeggiate: passeggiata.quante(),
      passeggiata: passeggiata.inCorso() ? passeggiata.inCorso().n : null,
      tappa: passeggiata.tappa() ? (passeggiata.tappa().n + ' — ' + JSON.stringify(passeggiata.aChePunto())) : null
    };
  };
})();
