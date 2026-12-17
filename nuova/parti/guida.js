/* PORTAMI A — Yourbea, rifatta il 15/10/2026
   ============================================================
   Questo file porta qualcuno da qualche parte: sceglie la meta, chiede il
   percorso a piedi, e dice le svolte al momento giusto. Non parla e non
   scarica: riceve le fonti da fuori e restituisce frasi.

   LE REGOLE, e il difetto che le ha dettate:
   1. SE DICI LA CITTÀ, SI RISPETTA LA CITTÀ. «Portami a via Vincenzo
      Gioberti, Latina» portava a Cisterna di Latina, venti chilometri più in
      là: in Italia le vie si chiamano tutte uguali. Si confronta il COMUNE
      per intero — «Latina» non è «Cisterna di Latina» — e solo dopo la
      provincia.
   2. LE SVOLTE SI DICONO QUANDO CI SEI QUASI SOPRA. Venticinque metri. Una
      svolta annunciata a cento metri, chi non vede non la può usare.
   3. PRIMA DI TUTTO, DOVE SEI E QUANTO MANCA. «Sei in via Fabio Filzi. Per
      arrivare a via Gioberti, 250 metri a piedi. Cammina verso sud-est.»
   4. L'ARRIVO LO DICE L'APP, UNA VOLTA SOLA. Valhalla aggiunge un suo «sei
      arrivato a destinazione» e spezza la stessa svolta in due manovre
      uguali: entrambe le cose si scartano dove si legge il percorso.
   5. SE IL PERCORSO NON ARRIVA, RESTA LA BUSSOLA. Direzione e distanza in
      linea d'aria: poco, ma meglio di niente.
   6. NIENTE IMPERATIVI SUGLI ATTRAVERSAMENTI. Non si dice mai dove mettere i
      piedi: il GPS a piedi sbaglia dai dieci ai trenta metri.
*/

'use strict';

function Guida(opzioni) {
  var o = opzioni || {};
  var dist = o.dist;                           // (lat,lon,lat,lon) -> metri
  var verso = o.verso;                         // (lat,lon,lat,lon) -> gradi
  var diario = o.diario || function () {};
  var VICINO_SVOLTA = o.vicinoSvolta || 25;
  /* quanto bisogna essersi avvicinati perche' allontanarsi voglia dire
     «l'ho passata», e di quanto bisogna allontanarsi */
  var SONO_STATO_VICINO = o.sonoStatoVicino || 60;
  var MI_STO_ALLONTANANDO = o.miStoAllontanando || 25;
  var SALTA_AVANTI = o.saltaAvanti || 50;
  var VICINO_COL_MOTORE = o.vicinoColMotore || 12;
  /* quanto lontano puo' stare una meta di cui NON e' stata detta la citta'
     (5/11/2026, il PalaBianchini finito a Terni) */
  var LONTANO_SENZA_CITTA = o.lontanoSenzaCitta || 30000;
  var piuVicinoMai = null, quandoMisurata = -1;
  /* ============================================================
     L'ATTRAVERSAMENTO SI DICE SEMPRE CON L'AVVERTENZA
     «Ci deve essere sempre annuncio che la guida indica non e' precisa
     negli attraversamenti — per non avere problemi» (Vince, 24/10).
     Il percorso dice «attraversa la strada» con la precisione di
     Valhalla, ma dove sei lo sa il GPS, che a piedi sbaglia dai dieci ai
     trenta metri: l'attraversamento puo' essere qualche metro piu'
     avanti o piu' indietro, e chi non vede esegue quello che sente.
     La regola di prima era non dare imperativi; questa la dice.
     «Secondo me non bisogna dire "non e' preciso"» — e poi: «bisogna dire
     nell'arco di 20/30 metri prestare attenzione» (Vince, 24/10, dopo
     aver letto il campione). La prima versione diceva «ma la posizione
     non e' precisa»: ripetuta a ogni attraversamento spaventa e non dice
     cosa fare. Questa da' la stessa informazione — l'attraversamento e'
     da cercare in un tratto di strada, non in un punto — e dice la cosa
     utile: fai attenzione.
     ============================================================ */
  /* il valore vero lo passa app.js (var ARCO): questo e' solo la rete
     di sicurezza, e deve dire la stessa cosa — il 26/11 non la diceva,
     e Vince si e' sentito «20 o 30» quando ormai erano 10 o 20. */
  var NON_PRECISO = o.nonPreciso || ', nell\'arco di 10 o 20 metri: presta attenzione, o chiedi a qualcuno dov\u2019\u00e8';
  function conAvvertenza(t) {
    var s = String(t || '');
    if (!/attravers/i.test(s)) return s;
    if (/non e' precisa|non è precisa/.test(s)) return s;
    return s.replace(/[.\s]*$/, '') + NON_PRECISO + '.';
  }
  var PREAVVISO = o.preavviso || 70;        // «fra settanta metri, gira a destra»
  /* ---------- «NON CONOSCO IL NOME DELLA STRADA» ---------- 01/11/2026
     Vince, stamattina, dopo un'ora verso casa: «per un non vedente non
     guida a casa», e alla domanda su cosa dire a una svolta: «non conosco
     il nome della strada». Nel quaderno: DODICI annunci «Verso casa tua»
     e ZERO che dicessero dove girare — «fra 90 metri svolta a destra»,
     a destra di che cosa? Su quel percorso (passeggiate e marciapiedi)
     Valhalla non aveva nomi da dare, e anche quando li ha un nome non
     serve a chi non legge le targhe.
     Serve una cosa che si SENTE: il semaforo che suona, la fermata, il
     bar all'angolo. `riferimento(lat, lon)` la cerca nei dati, nel punto
     esatto della svolta: la passa la pagina, che e' l'unica a avere i
     luoghi. Se non trova niente, la frase resta com'era. */
  var ilRiferimento = o.riferimento || null;
  function riferimentoDellaSvolta(sv) {
    if (!ilRiferimento || !sv || typeof sv.lat !== 'number') return '';
    try { return ilRiferimento(sv.lat, sv.lon) || ''; } catch (e) { return ''; }
  }
  var ARRIVATO = o.arrivato || 22;
  /* ---------- VICINO ALLA META LE SVOLTE SI SPENGONO ---------- 19/11/2026
     Latina, davanti alla Farmacia Corsetti. Quindici secondi prima di
     dire che era arrivato:

       16:29:31  Continua così per 25 passi, 20 metri. Poi puoi svoltare a destra
       16:29:37  Adesso, alla fermata Aeronautica/Montagne Rocciose: svolta a destra
       16:29:52  Sei arrivato: Farmacia Corsetti, Viale dell'Aeronautica

     Vince: «un cieco avrebbe girato a destra, io no». La farmacia era a
     una ventina di metri, sulla stessa strada, e la svolta era quella
     DOPO la farmacia: il percorso di Valhalla non finisce alla porta,
     continua lungo la via. Chi vede l'insegna si ferma; chi non vede
     esegue, e gira dentro una traversa.
     Dentro gli ultimi quaranta metri, quindi, la meta viene prima di
     qualunque manovra: non si dice piu' nessuna svolta, si dice solo
     quanto manca — e poi «sei arrivato». */
  var QUASI = o.quasi || 40;
  var FILO = o.filo || 20000;        // non si tace mai piu' di venti secondi
  var FUORI = o.fuori || 45;                // quanto ci si può scostare dal tracciato
  var FUORI_DA = o.fuoriDa || 15000;        // e per quanto, prima di dirlo

  var meta = null;                 // { n, lat, lon }
  var svolte = [];
  var prossima = 0;
  var preavvisata = -1;            // quale svolta è già stata annunciata da lontano
  var linea = [];                  // il tracciato, per accorgersi se si esce
  var fuoriDa = 0;                 // da quando si è fuori strada
  var quantoManca = 0;
  var ultimoAvviso = 0;

  function normalizza(t) {
    return String(t || '').toLowerCase()
      .replace(/[àá]/g, 'a').replace(/[èé]/g, 'e').replace(/[ìí]/g, 'i')
      .replace(/[òó]/g, 'o').replace(/[ùú]/g, 'u')
      .replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
  }

  /* cittaNelTesto(): le parole che possono essere il nome del comune. Chi
     parla non mette le virgole, quindi si guardano le ultime parole. */
  /* ---------- I NUMERI DETTI A PAROLE ---------- 16/12/2026
     Latina, 15:42:41: «portami in via Vincenzo Gioberti CINQUE». Il
     riconoscitore scrive i numeri piccoli a parole, e «cinque» finiva
     fra le parole del comune: «SCELTA: nessun candidato in "cinque"»,
     e la risposta era «questo indirizzo non l'ho trovato». Un numero
     non e' mai una citta': e' il civico. */
  var NUMERI_A_PAROLE = (function () {
    var u = ['', 'uno', 'due', 'tre', 'quattro', 'cinque', 'sei', 'sette', 'otto', 'nove'];
    var d = ['', 'dieci', 'venti', 'trenta', 'quaranta', 'cinquanta',
             'sessanta', 'settanta', 'ottanta', 'novanta'];
    var dieci = ['dieci', 'undici', 'dodici', 'tredici', 'quattordici', 'quindici',
                 'sedici', 'diciassette', 'diciotto', 'diciannove'];
    var m = { cento: 100 };
    for (var i = 1; i <= 9; i++) m[u[i]] = i;
    for (var k = 0; k <= 9; k++) m[dieci[k]] = 10 + k;
    for (var t = 2; t <= 9; t++) {
      m[d[t]] = t * 10;
      for (var j = 1; j <= 9; j++) {
        /* ventuno e ventotto si mangiano la vocale, gli altri no:
           ventidue, ventitre (l'accento lo toglie normalizza). */
        var parola = (j === 1 || j === 8) ? d[t].slice(0, -1) + u[j] : d[t] + u[j];
        m[parola] = t * 10 + j;
      }
    }
    return m;
  }());
  function numeroDaParola(w) {
    var n = NUMERI_A_PAROLE[normalizza(w)];
    return (typeof n === 'number') ? n : null;
  }

  /* le parole che non sono mai il nome di un comune: i verbi con cui si
     chiede di essere portati da qualche parte, e il nome dell'app. Prima
     c'erano solo le parole di strada, e «portami» passava per citta'. */
  var MAI_CITTA = ['via', 'viale', 'piazza', 'corso', 'largo', 'vicolo', 'strada', 'numero',
                   'civico', 'il', 'lo', 'la', 'di', 'del', 'della', 'dei', 'a', 'al', 'in',
                   'su', 'per', 'portami', 'portarmi', 'riportami', 'accompagnami',
                   'andiamo', 'voglio', 'andare', 'devo', 'cerco', 'trovami', 'arrivo',
                   'urbe', 'urbea', 'yourbea', 'europea', 'erbe', 'orbe'];

  function cittaNelTesto(testo) {
    var pezzi = String(testo).split(',');
    var coda = pezzi.length > 1 ? normalizza(pezzi[pezzi.length - 1]) : '';
    if (!coda) {
      var p = normalizza(testo).split(' ');
      coda = p.slice(-2).join(' ');
    }
    /* ---------- LA CITTA' DETTA PRIMA DELLA VIA ---------- 16/12/2026
       Latina, 15:43:05: «portami a LATINA via Vincenzo Gioberti». Qui si
       guardavano solo le ultime due parole, che erano «vincenzo
       gioberti» — cioe' il nome della via — e di citta' non ne restava
       nessuna: senza citta' vince il candidato piu' vicino entro trenta
       chilometri, e l'app ha offerto Via Vincenzo Gioberti ad APRILIA,
       22.443 metri. Adesso si guarda anche quello che sta PRIMA della
       parola di strada: li' sta la citta' quando uno la dice per prima.
       Le parole che non sono citta' le butta MAI_CITTA, e quelle che
       sono il nome del posto le toglie scegli() guardando i candidati
       veri, come fa dal 13/11. */
    var tutto = normalizza(testo);
    var prima = '';
    var ms = tutto.match(PAROLA_DI_STRADA);
    if (ms && ms.index > 0) prima = tutto.slice(0, ms.index);
    return (prima + ' ' + coda).split(' ').filter(function (w) {
      return w.length > 3 && MAI_CITTA.indexOf(w) < 0 && !/^\d+$/.test(w) &&
             numeroDaParola(w) === null;
    }).filter(function (w, i, a) { return a.indexOf(w) === i; });
  }

  /* cittaCombacia(): OGNI parola del comune deve essere fra quelle dette.
     «Latina» passa, «Cisterna di Latina» no. */
  function cittaCombacia(dove, parole) {
    var d = normalizza(dove);
    if (!d || !parole.length) return false;
    var minori = ['di', 'del', 'della', 'dei', 'degli', 'in', 'sul', 'sui', 'a', 'al', 'la', 'il', 'lo', 'd'];
    var sue = d.split(' ').filter(function (w) { return w && minori.indexOf(w) < 0; });
    if (!sue.length) return false;
    for (var i = 0; i < sue.length; i++) if (parole.indexOf(sue[i]) < 0) return false;
    return true;
  }

  /* unaLettera(a, b): vero se da a si arriva a b cambiando, togliendo o
     aggiungendo UNA lettera sola (Levenshtein 1). Serve per il
     riconoscitore che si mangia una lettera: «nesti» per «onesti». */
  function unaLettera(a, b) {
    if (a === b) return true;
    if (Math.abs(a.length - b.length) > 1) return false;
    var i = 0, j = 0, sbagli = 0;
    while (i < a.length && j < b.length) {
      if (a[i] === b[j]) { i++; j++; continue; }
      if (++sbagli > 1) return false;
      if (a.length === b.length) { i++; j++; }
      else if (a.length > b.length) i++;
      else j++;
    }
    if (i < a.length || j < b.length) sbagli++;
    return sbagli <= 1;
  }

  /* parolePiene(): le parole che contano in una richiesta — via, piazza,
     numero e gli articoli non distinguono niente. */
  function parolePiene(testo) {
    /* ---------- «PALA» NON DISTINGUE NIENTE ---------- 5/11/2026
       «Pala bianchini» da Latina: il cercatore risponde Palazzo Rosci a
       Terni (123 km), Palazzo Bianchini ad Agrigento, e il filtro li
       faceva passare tutti perche' «palAZZO» contiene «pala». Poi vinceva
       il piu' vicino: Terni. Queste parole dicono solo CHE COS'E' il
       posto, non QUALE: a distinguerlo e' il nome che viene dopo. */
    var fuori = ['via', 'viale', 'piazza', 'corso', 'largo', 'vicolo', 'strada', 'numero',
                 'civico', 'del', 'dei', 'della', 'degli', 'delle', 'portami', 'casa',
                 'pala', 'palla', 'palo', 'pallo', 'palazzo', 'palazzetto', 'sport'];
    return normalizza(testo).split(' ').filter(function (w) {
      return w.length >= 4 && fuori.indexOf(w) < 0 && !/^\d+$/.test(w);
    });
  }

  /* scegli(): fra i candidati di un cercatore di indirizzi, quello giusto.
     Il 16/10 «portami a casa», con casa scritta «Via dei Corazzieri n. 47»,
     ha portato Vince a UNDICI CHILOMETRI, da un posto che si chiama «Non si
     mangia», in via degli Equi. Il cercatore, confuso dal «n. 47», aveva
     risposto con quello; e noi lo abbiamo preso senza guardare se c'entrava
     qualcosa. Adesso un candidato che non ha NESSUNA parola in comune con
     quello che è stato chiesto si scarta: se restano solo quelli, si dice
     che non si è trovato, invece di incamminarsi. */
  /* ============================================================
     CHI CHIEDE UNA VIA VUOLE LA VIA — 03/12/2026
     «Devo poter mettere un indirizzo e lei mi porta in quella via»
     (Vince, prima di Bari). Provate dodici strade di Bari con la catena
     vera: in QUATTRO casi su dodici la scelta finiva su un negozio di
     quella strada invece che sulla strada.
         «via Argiro»              -> Bistrot Argiro 52
         «via Sparano»             -> Hana | Poke Aperisushi
         «via Calefati»            -> Baxter Gallery
         «lungomare Nazario Sauro» -> Sede della Citta' Metropolitana
     Il candidato giusto c'era, ed era il PRIMO che arrivava: Via Argiro
     e' il primo degli otto, e gli altri quattro sono negozi che hanno
     «Via Argiro» come indirizzo, quindi il nome chiesto ce l'hanno
     dentro uguale. La scala della citta' e del nome non li distingue.
     E' lo stesso difetto del 16/10 («via dei Corazzieri n. 47» che
     tirava fuori un ristorante a undici chilometri), visto da vicino.
     La cura: se nel comando c'e' la parola «via», «corso», «piazza»,
     «viale», «largo», «lungomare», «vico», «strada», «salita» o
     «traversa», e fra i candidati c'e' almeno una STRADA, si guarda solo
     fra le strade. Se strade non ce ne sono — «portami in via Veneto»
     dove quella via non esiste ma c'e' un bar che si chiama cosi' —
     resta tutto come prima e non si perde niente.
     ============================================================ */
  var PAROLA_DI_STRADA = /\b(?:via|viale|corso|piazza|piazzale|largo|lungomare|vico|vicolo|strada|salita|traversa|circonvallazione)\b/i;

  function soloLeStrade(candidati, testo) {
    if (!testo || !PAROLA_DI_STRADA.test(String(testo))) return candidati;
    var strade = candidati.filter(function (c) { return c && c.strada; });
    return strade.length ? strade : candidati;
  }

  function scegli(candidati, parole, qui, testo) {
    if (!candidati || !candidati.length) return null;
    candidati = soloLeStrade(candidati, testo);

    /* ============================================================
       «LARGO GIULIO ONESTI» NON E' UNA CITTA' — 8/11/2026
       Acqua Acetosa, 12:23:34. «Urbe portami in Largo Giulio Nesti»:
       il comando era capito (PORTAMI A: largo giulio nesti) e la
       risposta e' stata «questo indirizzo non l'ho trovato».
       Il perche' non era la lettera mangiata (Onesti -> Nesti): provato
       col nome GIUSTO, «largo giulio onesti», scegli() torna null
       uguale. cittaNelTesto() prende le ULTIME DUE PAROLE e le chiama
       citta' — «giulio onesti» — e poi la scala delle citta' butta ogni
       candidato che non abiti in un comune che si chiama cosi'. Cioe'
       **qualunque posto di due parole chiesto senza citta' veniva
       buttato**: Largo Giulio Onesti, Villa Borghese, Ponte Milvio.
       E' lo stesso difetto del 6/11, quando «farmacia» veniva preso per
       il nome di una citta'.
       La cura: una parola e' una citta' solo se QUALCHE CANDIDATO ci
       abita davvero (comune, frazione, provincia o regione). Se nessuno
       ci abita, non era una citta': era il nome del posto, e si lascia
       lavorare il filtro del nome qui sotto. «Latina» resta una citta'
       (i candidati ce l'hanno), quindi la protezione del 20/10 sui tre
       «Via dei Corazzieri» a Roma non si tocca.
       ============================================================ */
    if (parole && parole.length) {
      /* ATTENZIONE, QUI SI SBAGLIA FACILE (e ci sono cascato al primo
         giro): «non e' la citta' di nessun candidato» NON basta per
         buttare la parola. «Via dei Corazzieri Latina», coi tre
         Corazzieri che stanno tutti a ROMA: «latina» non e' la citta' di
         nessuno, ma e' una citta' chiesta per davvero, e buttarla
         riportava il difetto del 20/10 — una via giusta nella citta'
         sbagliata.
         La differenza e' che «giulio» e «onesti» stanno nel NOME dei
         candidati, «latina» non sta in nessun nome. Quindi si butta solo
         la parola che si ritrova nel nome di qualcuno: quella non era
         una citta', era il posto. */
      var tolte = [];
      var restano = parole.filter(function (w) {
        var n = normalizza(w);
        var ciAbita = candidati.some(function (c) {
          return normalizza([c.citta, c.frazione, c.provincia, c.regione].join(' '))
                   .split(' ').indexOf(n) >= 0;
        });
        if (ciAbita) return true;
        /* e qui serve il perdono di una lettera, se no non si arriva
           nemmeno a usarlo: «via onesta» per «Via Onesti» ha UNA SOLA
           parola piena, quindi se la prendiamo per una citta' il filtro
           del nome non gira nemmeno, e la scala delle citta' butta tutto.
           Una parola che e' a una lettera dal nome di un candidato non e'
           una citta': e' quel nome, sentito male. */
        var nelNome = candidati.some(function (c) {
          var suo = normalizza(c.nome || '');
          if (suo.indexOf(n) >= 0) return true;
          if (n.length < 5) return false;
          return suo.split(' ').some(function (x) {
            return x.length >= 5 && unaLettera(n, x);
          });
        });
        if (nelNome) { tolte.push(w); return false; }
        return true;      // non e' ne' citta' di qualcuno ne' nome: resta, e la scala decide
      });
      if (tolte.length) {
        diario('SCELTA: «' + tolte.join(' ') + '» non e\' una citta\': e\' il nome del posto');
        parole = restano;
      }
    }

    /* ============================================================
       IL NOME DELLA VIA DEVE COMBACIARE, NON UNA PAROLA QUALSIASI
       Provato il 20/10 col suo indirizzo vero, chiedendolo a Photon:
         «Via dei Corazzieri 47 Latina» → Via dei MARRUCINI 47, a due
             chilometri: il cercatore ha preso il numero civico e ha
             buttato via il nome della strada;
         «Via dei Corazzieri Latina»   → tre Via dei Corazzieri a ROMA.
       Il controllo che c'era passava tutti e due. Chiedeva che UNA delle
       parole piene comparisse da qualche parte nel candidato — e «latina»
       e' una parola piena, quindi «Via dei Marrucini, Latina» passava.
       Una via sbagliata nella citta' giusta e' sbagliata uguale: a chi non
       vede fai fare due chilometri a vuoto.
       Adesso: la parola che distingue la STRADA deve stare nel NOME del
       candidato, e la citta' si guarda a parte. */
    var dellaCitta = {};
    (parole || []).forEach(function (w) { dellaCitta[normalizza(w)] = 1; });

    if (testo) {
      var piene = parolePiene(testo);
      var dellaVia = piene.filter(function (w) { return !dellaCitta[w]; });
      if (dellaVia.length) {
        var pertinenti = candidati.filter(function (c) {
          /* SOLO il nome, non la citta': se no «Latina» fa passare
             qualunque via di Latina */
          var suo = normalizza(c.nome || '');
          return dellaVia.some(function (w) { return suo.indexOf(w) >= 0; });
        });
        /* ---------- UNA LETTERA MANGIATA ---------- 8/11/2026
           Il riconoscitore ha sentito «Nesti» al posto di «Onesti»: una
           lettera, e il posto era a quindici metri. Se NIENTE combacia
           alla lettera si riprova perdonando un errore solo (una lettera
           in piu', in meno o cambiata) sulle parole lunghe — cinque
           lettere almeno, se no «rosa» e «rose» diventano la stessa cosa.
           Si perdona solo per TROVARE, non per scegliere: se con il
           perdono resta piu' di un posto, si lascia perdere e si dice
           «non l'ho trovato», perche' portare un cieco al posto sbagliato
           e' peggio che non portarlo. */
        if (!pertinenti.length) {
          var lunghe = dellaVia.filter(function (w) { return w.length >= 5; });
          var quasi = !lunghe.length ? [] : candidati.filter(function (c) {
            var sue = normalizza(c.nome || '').split(' ');
            return lunghe.some(function (w) {
              return sue.some(function (x) { return x.length >= 5 && unaLettera(w, x); });
            });
          });
          var nomi = {};
          quasi.forEach(function (c) { nomi[normalizza(c.nome || '')] = 1; });
          if (quasi.length && Object.keys(nomi).length === 1) {
            diario('SCELTA: «' + lunghe.join(' ') + '» non c\'e\', ma «' +
                   normalizza(quasi[0].nome || '') + '» e\' a una lettera: lo prendo');
            pertinenti = quasi;
          } else if (quasi.length) {
            diario('SCELTA: a una lettera da «' + lunghe.join(' ') + '» ce ne sono ' +
                   Object.keys(nomi).length + ': non indovino');
          }
        }
        if (!pertinenti.length) {
          diario('SCELTA: nessun candidato ha «' + dellaVia.join(' ') + '» nel nome');
          return null;
        }
        candidati = pertinenti;
      }
    }

    /* LA CITTA' SBAGLIATA SI BUTTA, non si mette in fondo. Se uno ha detto
       «Latina», tre Via dei Corazzieri a Roma non sono «meno buone»: sono
       un'altra cosa. Se pero' nessun candidato e' nella citta' chiesta, si
       restituisce niente — meglio «non l'ho trovato» che portarlo a Roma. */
    if (parole.length) {
      /* LA SCALA, che c'era e che avevo buttato via rifacendo questa
         funzione: prima il comune esatto, poi la frazione o il nome, poi
         la provincia. Senza, fra tre «Via Vincenzo Gioberti» tutte in
         provincia di Latina sceglieva la piu' vicina a chi cerca — e cioe'
         Aprilia invece di Latina. La prova vecchia l'ha preso al volo.
         La novita' e' solo che chi non sta in NESSUNO di quei gradini
         adesso si butta, invece di finire in fondo alla lista: tre Via dei
         Corazzieri a Roma, per chi ha detto «Latina», non sono una
         scelta peggiore — sono un'altra cosa. */
      var gradini = [
        function (c) { return cittaCombacia(c.citta, parole); },
        function (c) { return cittaCombacia(c.frazione, parole) || cittaCombacia(c.nome, parole); },
        function (c) { return parole.some(function (p) { return normalizza([c.provincia, c.regione].join(' ')).indexOf(p) >= 0; }); }
      ];
      var trovati = null;
      for (var g = 0; g < gradini.length && !trovati; g++) {
        var q = candidati.filter(gradini[g]);
        if (q.length) trovati = q;
      }
      if (!trovati) {
        diario('SCELTA: nessun candidato in «' + parole.join(' ') + '»');
        return null;
      }
      candidati = trovati;
    }

    /* ============================================================
       SENZA UNA CITTA' DETTA, NON SI VA A CENTO CHILOMETRI — 5/11/2026
       Qui sotto vince il candidato piu' vicino a chi cammina, e non c'era
       nessun tetto: da Latina, «pala bianchini» finiva a Terni, 123 km,
       e l'app si metteva a guidarci A PIEDI. Chi dice una meta senza
       nominare la citta' la intende QUI: se il cercatore non ha niente
       qui intorno, e' meglio dire «non l'ho trovato» — che poi fa
       riprovare con le altre scritture del nome — che portare uno a
       centoventi chilometri. Chi vuole andare lontano la citta' la dice,
       e allora questo tetto non si applica. */
    if (!parole.length && qui && typeof qui.lat === 'number') {
      var qui_vicini = candidati.filter(function (c) {
        return dist(qui.lat, qui.lon, c.lat, c.lon) <= LONTANO_SENZA_CITTA;
      });
      if (!qui_vicini.length) {
        diario('SCELTA: nessun candidato entro ' + Math.round(LONTANO_SENZA_CITTA / 1000) +
               ' km, e la citta\' non l\'ha detta');
        return null;
      }
      if (qui_vicini.length !== candidati.length) {
        diario('SCELTA: scartati ' + (candidati.length - qui_vicini.length) +
               ' candidati oltre i ' + Math.round(LONTANO_SENZA_CITTA / 1000) + ' km');
      }
      candidati = qui_vicini;
    }

    /* ============================================================
       UNA VIA LUNGA ARRIVA A PEZZI: SI PRENDE IL MEZZO, NON L'IMBOCCO
       Provato il 20/10 con l'indirizzo vero di Vince, «Via dei Corazzieri
       47, Roma»: Photon risponde con TRE pezzi della stessa via, distanti
       513 metri fra loro, e il numero civico lo ignora del tutto —
       verificato anche con Nominatim: il 47 in OpenStreetMap non c'e'.
       Noi prendevamo il piu' vicino a chi cerca, cioe' l'imbocco: e
       arrivando all'imbocco l'app diceva «sei arrivato» mentre casa sua
       stava quattrocento metri piu' avanti. Parole sue, il 20/10: «quando
       sono arrivato a casa mi diceva torna indietro di 400 metri».
       Se i candidati sono pezzi della STESSA via, si prende il punto di
       mezzo: l'errore peggiore si dimezza, e soprattutto non e' piu'
       sistematicamente dalla parte sbagliata. E si segna `aPezzi`, perche'
       chi chiama lo possa DIRE invece di far finta di niente. */
    /* STESSA VIA vuol dire: stesso nome, STESSA CITTA', e vicine fra loro.
       Senza le ultime due, «Via Roma» di Milano e «Via Roma» di Latina
       hanno lo stesso nome e il punto di mezzo cade in Toscana, a
       duecentosettanta chilometri da tutte e due. L'ha preso la prova
       vecchia, e aveva ragione lei. Due chilometri e' la lunghezza di una
       via lunga: oltre, sono due vie diverse che si chiamano uguale. */
    /* e dev'essere una VIA. Due farmacie che si chiamano tutte e due
       «Farmacia», a settecento metri, sono due farmacie: mediarle vuol dire
       mandare uno in mezzo alla strada fra le due. Una via la si riconosce
       da come comincia. */
    var PAROLE_DI_STRADA = /^(via|viale|piazza|piazzale|corso|largo|vicolo|strada|lungo|circonvallazione|salita|discesa|borgo|contrada|traversa)\b/i;
    var stessaVia = candidati.length > 1 &&
      PAROLE_DI_STRADA.test(String(candidati[0].nome || '').trim()) &&
      candidati.every(function (c) {
      return normalizza(c.nome || '') === normalizza(candidati[0].nome || '') &&
             normalizza(c.citta || '') === normalizza(candidati[0].citta || '') &&
             dist(candidati[0].lat, candidati[0].lon, c.lat, c.lon) < 2000;
    });
    if (stessaVia) {
      var la = 0, lo = 0;
      candidati.forEach(function (c) { la += c.lat; lo += c.lon; });
      var mezzo = { nome: candidati[0].nome, citta: candidati[0].citta,
                    frazione: candidati[0].frazione, provincia: candidati[0].provincia,
                    regione: candidati[0].regione,
                    lat: la / candidati.length, lon: lo / candidati.length,
                    aPezzi: candidati.length };
      var piuLontano = 0;
      candidati.forEach(function (c) {
        var q = dist(mezzo.lat, mezzo.lon, c.lat, c.lon);
        if (q > piuLontano) piuLontano = q;
      });
      mezzo.incerto = Math.round(piuLontano);
      diario('SCELTA: ' + candidati.length + ' pezzi della stessa via, prendo il mezzo (±' + mezzo.incerto + ' m)');
      return mezzo;
    }

    var mig = candidati[0], dm = Infinity;
    candidati.forEach(function (c) {
      var d = dist(qui.lat, qui.lon, c.lat, c.lon);
      if (d < dm) { dm = d; mig = c; }
    });
    return mig;
  }


  /* leStrade(): i nomi delle vie che si percorreranno, in ordine.
     «Invece di dirmi, per andare in via dei Corazzieri, quali strade
     dovevo percorrere… poi mi diceva i numeri civici» (Vince, 16/10,
     provandola in scooter). Prima di partire uno vuole il disegno del
     percorso in testa: tre nomi bastano a farselo. Le istruzioni del
     percorso i nomi ce li hanno già dentro — «svolta a destra su via
     Ettore Rolli» — e non li stavamo usando. */
  function leStrade(svolte) {
    var nomi = [];
    (svolte || []).forEach(function (sv) {
      var m = String(sv.testo || '').match(/\b(?:su|in|lungo)\s+((?:via|viale|piazza|piazzale|corso|largo|vicolo|strada|lungotevere|ponte|salita|discesa|borgo|contrada)\b[^,.;]*)/i);
      if (!m) return;
      var n2 = m[1].trim().replace(/\s+/g, ' ');
      if (!nomi.length || nomi[nomi.length - 1].toLowerCase() !== n2.toLowerCase()) nomi.push(n2);
    });
    return nomi;
  }

  function elencoStrade(nomi) {
    if (!nomi.length) return '';
    /* tre, non dieci: un elenco lungo non si tiene a mente camminando, e
       le svolte le ridirà una per una al momento giusto. */
    var tre = nomi.slice(0, 3);
    var coda = nomi.length > 3 ? ', e poi ancora' : '';
    if (tre.length === 1) return tre[0] + coda;
    return tre.slice(0, -1).join(', ') + ' e ' + tre[tre.length - 1] + coda;
  }

  /* verso(): la meta è fissata. Restituisce la frase d'apertura.
     `rifatto` true quando il percorso si ricalcola a strada in corso
     (fuori strada, o un salto in metro): allora NON si rilegge
     l'intestazione. Latina, 30/10: sei ricalcoli in 94 secondi, e ogni
     volta «Per arrivare a casa tua: a 58,4 chilometri a piedi, 58
     svolte. Si passa per...» sopra tutto il resto — Vince: «parecchie
     volte discorso smorzato». Chi è già per strada sa dove sta andando:
     gli serve la prossima mossa, non il totale da capo. */
  function vaiA(m, qui, dove, percorso, rifatto) {
    meta = m; svolte = []; prossima = 0; piuVicinoMai = null; quandoMisurata = -1; ultimoAvviso = 0; preavvisata = -1; fuoriDa = 0;
    linea = (percorso && percorso.linea && percorso.linea.length > 1) ? percorso.linea : [];
    quantoManca = dist(qui.lat, qui.lon, m.lat, m.lon);
    var dovesei = dove && dove.via ? ('Sei in ' + dove.via + (dove.civico ? ' ' + dove.civico : '') + '. ') : '';
    if (avanzamento) {
      avanzamento.dimentica();
      if (linea.length > 1) {
        avanzamento.conPercorso(linea);
        if (percorso && percorso.svolte) avanzamento.conSvolte(percorso.svolte);
        avanzamento.dove(qui.lat, qui.lon);
      }
    }
    if (percorso && percorso.svolte && percorso.svolte.length) {
      svolte = percorso.svolte;
      prossima = 1;                             // la prima si dice adesso
      diario('GUIDA: ' + svolte.length + ' svolte per ' + m.n + (rifatto ? ' (rifatto)' : ''));
      if (rifatto) {
        return { tipo: 'parto', livello: 'guida',
                 testo: capo(minuscolaPrima(svolte[0].testo)) };
      }
      var strade = elencoStrade(leStrade(svolte));
      return { tipo: 'parto', livello: 'guida',
               testo: 'Per arrivare a ' + m.n + ': ' + metri(percorso.metri) + ' a piedi' +
                      (svolte.length > 1 ? ', ' + (svolte.length - 1) + (svolte.length === 2 ? ' svolta' : ' svolte') : '') + '. ' +
                      (strade ? 'Si passa per ' + strade + '. ' : '') +
                      minuscolaPrima(svolte[0].testo) };
    }
    // REGOLA 5: senza percorso, resta la bussola
    diario('GUIDA: senza percorso, uso la bussola');
    return { tipo: 'parto', livello: 'guida',
             testo: dovesei + 'Ti porto a ' + m.n + ', ' + metri(quantoManca) + '. ' +
                    capo(versoDove(qui, m)) + '. Non ho la strada passo passo: ti dico da che parte mano a mano.' };
  }

  /* passi(): la stessa misura in passi, come in parti/scena.js. Un passo
     e' settantacinque centimetri. */
  /* LA DISTANZA LA DICE UNA PARTE SOLA: parti/distanza.js (7 prove).
     «Dovrebbe essere più precisa con le distanze» (la sorella di Vince,
     21/10): ce n'erano quattro, con arrotondamenti diversi, e questa
     diceva i METRI mentre il resto dell'app diceva i passi. */
  /* si PASSA, come dist e verso: in questa cartella le parti non si
     cercano fra loro, se le fa dare. Senza, resta il modo vecchio — piu'
     grezzo, ma nessuno resta muto. */
  var laMisura = o.distanza || null;
  /* L'AVANZAMENTO SUL PERCORSO — parti/avanzamento.js, 7 prove.
     E' il motore che usano tutti i navigatori: invece di guardare
     quanto sei lontano dal PUNTO della prossima svolta, si proietta la
     posizione sulla LINEA del percorso e si contano i metri fatti. Da
     quel numero escono senza casi particolari la prossima svolta,
     quanto manca, e il fuori strada.
     Si passa da fuori come dist e verso: se chi costruisce la guida non
     lo da', resta il conto vecchio — che funziona, ma inciampa sulle
     svolte passate di lato (il ponte Marconi, 23/10). */
  var avanzamento = o.avanzamento || null;
  function passi(m) {
    return laMisura ? laMisura.nudi(m) : (Math.round(m / 0.75) + ' passi');
  }

  /* puoi(): «gira a destra in via Rossi» diventa «puoi svoltare a destra in
     via Rossi». E' la differenza fra un ordine e un avviso: nel preavviso
     non devi fare niente adesso, devi solo saperlo. Parole di Vince:
     «poi puoi svoltare a destra». */
  /* puoi(): «poi PUOI svoltare a destra». Dopo «puoi» ci va l'infinito,
     e l'elenco dei verbi era corto: le istruzioni vere ne usano molti
     altri, e quelli che mancavano uscivano cosi' com'erano — «poi puoi
     attraversa il ponte», «poi puoi mantieni la destra». Scritto fa
     ridere; detto da una voce sintetica a chi non vede fa dubitare di
     tutta la frase. */
  var INFINITO = [
    [/^gira a /, 'svoltare a '], [/^svolta a /, 'svoltare a '],
    [/^svolta /, 'svoltare '], [/^gira /, 'girare '],
    [/^continua /, 'continuare '], [/^prendi /, 'prendere '],
    [/^cammina /, 'camminare '], [/^attraversa /, 'attraversare '],
    [/^mantieni /, 'mantenere '], [/^tieni /, 'tenere '],
    [/^imbocca /, 'imboccare '], [/^entra /, 'entrare '],
    [/^esci /, 'uscire '], [/^sali /, 'salire '], [/^scendi /, 'scendere '],
    [/^segui /, 'seguire '], [/^percorri /, 'percorrere '],
    [/^resta /, 'restare '], [/^rimani /, 'rimanere '],
    [/^torna /, 'tornare '], [/^fai /, 'fare '], [/^passa /, 'passare '],
    [/^vai /, 'andare '], [/^procedi /, 'procedere '],
    [/^svolta leggermente a /, 'svoltare leggermente a ']
  ];
  /* ---------- «PUOI CI SONO DEI GRADINI» ---------- 01/11/2026
     Detta DICIASSETTE volte stamattina, andando verso casa: «Verso casa
     tua: fra 90 metri, 120 passi, puoi ci sono dei gradini». Il «puoi»
     si attaccava a qualunque cosa, e una manovra di Valhalla non e'
     sempre un ordine da coniugare — «ci sono dei gradini» e' una notizia.
     Se non c'e' un verbo da mettere all'infinito, la notizia si dice
     cosi' com'e': «fra 90 metri, 120 passi, ci sono dei gradini». */
  function puoi(testo) {
    var t = minuscola(String(testo || ''));
    var coniugata = false;
    for (var i = 0; i < INFINITO.length; i++) {
      if (INFINITO[i][0].test(t)) {
        t = t.replace(INFINITO[i][0], INFINITO[i][1]);
        coniugata = true;
        break;
      }
    }
    t = t.replace(/[.\s]+$/, '');          // il punto lo mette chi compone la frase
    if (/^puoi /.test(t)) return t;
    return coniugata ? ('puoi ' + t) : t;
  }

  /* ---------- «TRA 30 METRI DEVI GIRARE A DESTRA» ---------- 26/11/2026
     Parole di Vince, dopo la camminata di oggi: «deve guidare, non
     dirlo dopo» — «tra 30 metri devi girare a destra».
     Il preavviso diceva «Mancano 70 metri, 90 passi, al semaforo. Poi
     puoi svoltare a destra»: tre numeri e un «puoi» che e' un
     permesso, non una guida. Il «poi puoi» era giusto quando il
     preavviso serviva solo a sapere; adesso serve a prepararsi, e chi
     non vede ha bisogno di un ordine chiaro e di UN numero solo.
     I passi spariscono da qui: la distanza alla svolta e' in metri,
     come la dice un navigatore. */
  function devi(testo) {
    var t = minuscola(String(testo || ''));
    for (var i = 0; i < INFINITO.length; i++) {
      if (INFINITO[i][0].test(t)) { t = t.replace(INFINITO[i][0], INFINITO[i][1]); break; }
    }
    t = t.replace(/[.\s]+$/, '');
    if (/^devi /.test(t)) return t;
    return 'devi ' + t;
  }

  /* passo(): si chiama a ogni posizione nuova mentre si va verso la meta. */
  /* ---------- «SEI ARRIVATO ALLA FARMACIA CORSETTI» ---------- 19/11/2026
     Parole di Vince, dopo la camminata: «sarebbe opportuno dire sei
     arrivato alla farmacia corsetti». Prima diceva «Sei arrivato:
     Farmacia Corsetti, Viale dell'Aeronautica» — coi due punti, che
     detti da una voce sintetica non si sentono, e col nome buttato li'
     come un'etichetta.
     La preposizione si mette solo quando si sa che parola e': farmacia
     e' femminile, bar e' maschile, ospedale vuole «all'». Se il nome
     non comincia con una di queste parole non si indovina — meglio il
     due punti di «sei arrivato al Cavour». */
  var FEMMINILI = 'farmacia|fermata|stazione|chiesa|basilica|banca|scuola|biblioteca|posta|questura|caserma|clinica|cattedrale|galleria|torre|villa|pasticceria|gelateria|tabaccheria|edicola|palestra|piscina|libreria|macelleria|panetteria|salumeria|pizzeria|trattoria|osteria|birreria|cartoleria|profumeria|gioielleria|lavanderia|parrucchieria';
  var MASCHILI = 'bar|ristorante|supermercato|mercato|museo|teatro|cinema|parco|giardino|stadio|palazzetto|palazzo|ponte|porto|comune|municipio|commissariato|distributore|bancomat|negozio|forno|bagno|parcheggio|campo|centro';
  var VOCALE = 'ospedale|ufficio|aeroporto|istituto|albergo|asilo|archivio|ambulatorio';
  function allaMeta(nome) {
    var t = String(nome || '').trim();
    var prima = t.split(/[\s,]+/)[0] || '';
    var sbassa = prima.toLowerCase()
      .replace(/[\u00e0\u00e1]/g, 'a').replace(/[\u00e8\u00e9]/g, 'e');
    var resto = t.slice(prima.length);
    if (new RegExp('^(?:' + FEMMINILI + ')$').test(sbassa)) return 'alla ' + sbassa + resto;
    if (new RegExp('^(?:' + MASCHILI + ')$').test(sbassa)) return 'al ' + sbassa + resto;
    if (new RegExp('^(?:' + VOCALE + ')$').test(sbassa)) return 'all\'' + sbassa + resto;
    /* una via e una piazza non si «raggiungono»: ci si arriva DENTRO */
    if (/^(?:via|viale|piazza|piazzale|corso|largo|vicolo|strada|lungotevere)$/.test(sbassa)) {
      return 'in ' + sbassa + resto;
    }
    return ': ' + t;
  }

  /* «Sei arrivato: X» non vuole lo spazio davanti ai due punti */
  function conUnoSpazio(t) { return /^:/.test(t) ? t : ' ' + t; }

  function passo(qui, adesso, s) {
    if (!meta) return null;
    var d = dist(qui.lat, qui.lon, meta.lat, meta.lon);
    if (d < ARRIVATO) {
      var n = meta.n;
      /* ARRIVARE NON BASTA: BISOGNA SAPERE DOVE VOLTARSI. Un navigatore
         per chi guida dice «sei arrivato» e ha finito, perché poi uno
         guarda. A piedi, e senza vedere, il numero giusto non serve a
         niente se non sai da che parte è la porta. Si dice da che lato
         rispetto a come stai camminando, e cosa ha accanto — una
         tabaccheria, un bar — che è il modo in cui si riconoscono i posti
         davvero. L'accanto lo passa chi chiama, dai dati dei negozi. */
      var lato = direzione(qui, meta);
      var dove = lato === 'continua così' ? 'proprio davanti a te'
               : lato === 'gira a destra' ? 'sulla destra'
               : lato === 'gira a sinistra' ? 'sulla sinistra'
               : lato ? 'dietro di te' : '';
      var accanto = s && s.accanto ? ' Accanto c\'è ' + s.accanto + '.' : '';
      meta = null; svolte = []; prossima = 0; preavvisata = -1; linea = [];
      return { tipo: 'arrivato', livello: 'emergenza',
               testo: 'Sei arrivato' + conUnoSpazio(allaMeta(n)) + (dove ? ', ' + dove : '') + '.' + accanto };
    }
    /* GLI ULTIMI QUARANTA METRI SONO DELLA META, non delle manovre.
       (vedi «VICINO ALLA META LE SVOLTE SI SPENGONO», 19/11/2026) */
    if (d < QUASI) {
      if (adesso - ultimoAvviso < FILO) return null;   // non piu' di una ogni venti secondi
      ultimoAvviso = adesso;
      /* QUANTO MANCA SI CONTA SULLA STRADA, non in linea d'aria — e' la
         differenza fra un navigatore e una bussola. Dietro l'angolo i
         due numeri non c'entrano niente l'uno con l'altro: trenta metri
         in linea d'aria possono essere novanta di marciapiede. */
      var resta = d;
      if (avanzamento && avanzamento.quantoELungo() > 0) {
        avanzamento.dove(qui.lat, qui.lon);
        var sullaStrada = avanzamento.quantoManca();
        if (sullaStrada > 0 && sullaStrada < d * 3) resta = sullaStrada;
      }
      return { tipo: 'manca', livello: 'guida',
               testo: 'Ci sei quasi: ' + meta.n + ', ' + passi(resta) + '.' };
    }
    /* COL MOTORE DELL'AVANZAMENTO non serve indovinare niente: la
       prossima svolta e' la prima che sta piu' avanti di dove sei, e
       una passata di lato resta passata perche' il numero e' cresciuto. */
    if (avanzamento && avanzamento.quantoELungo() > 0) {
      avanzamento.dove(qui.lat, qui.lon);
      var pr = avanzamento.prossima();
      prossima = pr ? pr.quale : svolte.length;
      if (pr) {
        /* COL MOTORE SI PUO' ASPETTARE DI ESSERCI DAVVERO.
           I venticinque metri servivano al conto vecchio: il cerchio
           doveva essere largo o non lo toccavi mai, e «Adesso: gira a
           destra» poteva arrivare trenta metri prima dell'angolo — a
           chi non vede vuol dire girare contro un muro.
           Con la proiezione sulla linea, se superi la svolta se ne
           accorge da solo: quindi il cerchio si puo' stringere, e
           «adesso» vuol dire adesso. */
        if (pr.manca < VICINO_COL_MOTORE) {
          ultimoAvviso = adesso;
          avanzamento.dove(qui.lat, qui.lon);
          /* si segna come detta spostando l'indice: la prossima volta
             prossima() dara' quella dopo, perche' i metri sono cresciuti.
             Qui si tiene il conto di quelle gia' annunciate. */
          if (preavvisata !== pr.quale + 1000) {
            preavvisata = pr.quale + 1000;
            var rif1 = riferimentoDellaSvolta(pr.svolta);
            /* DOVE STA LA SVOLTA, cosi' chi parla puo' buttarla se nel
               frattempo l'hai passata (vedi app.js, «una svolta passata
               non si dice piu'», 26/11/2026). */
            return { tipo: 'svolta', livello: 'guida',
                     dove: { lat: pr.svolta.lat, lon: pr.svolta.lon },
                     testo: conAvvertenza(rif1
                       ? ('Adesso, ' + rif1 + ': ' + minuscola(pr.svolta.testo))
                       : ('Adesso: ' + minuscola(pr.svolta.testo))) };
          }
        } else if (pr.manca < PREAVVISO && preavvisata !== pr.quale) {
          preavvisata = pr.quale;
          ultimoAvviso = adesso;
          var rif3 = riferimentoDellaSvolta(pr.svolta);
          return { tipo: 'preavviso', livello: 'guida',
                   dove: { lat: pr.svolta.lat, lon: pr.svolta.lon },
                   testo: conAvvertenza('Tra ' + (Math.round(pr.manca / 10) * 10) + ' metri' +
                          (rif3 ? ', ' + rif3 + ',' : '') + ' ' + devi(pr.svolta.testo) + '.') };
        }
      }
    }

    /* ============================================================
       UNA SVOLTA SI PASSA ANCHE SENZA PASSARCI SOPRA
       «Avevo superato il ponte Marconi e mi diceva che a 200 metri
       dovevo superare il ponte Marconi» (Vince, 23/10).
       Era questa riga: una svolta si considerava fatta SOLO entrando
       nei venticinque metri dal suo punto. Se ci passi di lato — un
       marciapiede largo, un ponte preso dall'altra corsia, il GPS che
       sbaglia di trenta metri fra i palazzi — quel cerchio non lo
       tocchi mai. E l'app resta ferma su quella svolta per sempre,
       ripetendola mentre la distanza CRESCE: duecento metri, trecento.
       Chi non vede torna indietro a cercare un ponte che ha gia'
       attraversato.
       Due modi di accorgersene, tutt'e due necessari:
       1. ti sei avvicinato e poi ti stai allontanando: l'hai passata;
       2. una svolta PIU' AVANTI nell'elenco e' molto piu' vicina di
          questa: sei gia' oltre, e si salta li'.
       ============================================================ */
    if (!avanzamento && svolte.length && prossima < svolte.length) {
      var q0 = dist(qui.lat, qui.lon, svolte[prossima].lat, svolte[prossima].lon);
      if (piuVicinoMai === null || prossima !== quandoMisurata) {
        piuVicinoMai = q0; quandoMisurata = prossima;
      } else if (q0 < piuVicinoMai) {
        piuVicinoMai = q0;
      } else if (piuVicinoMai < SONO_STATO_VICINO && q0 - piuVicinoMai > MI_STO_ALLONTANANDO) {
        diario('SVOLTA PASSATA: ero a ' + Math.round(piuVicinoMai) +
               ' m, adesso a ' + Math.round(q0) + ' — vado alla prossima');
        prossima++;
        piuVicinoMai = null;
      }
      /* e se una piu' avanti e' molto piu' vicina, sei gia' oltre */
      for (var sa = prossima + 1; sa < svolte.length; sa++) {
        var qa = dist(qui.lat, qui.lon, svolte[sa].lat, svolte[sa].lon);
        if (qa + SALTA_AVANTI < q0) {
          diario('SVOLTE SALTATE: la ' + sa + ' e a ' + Math.round(qa) +
                 ' m, la ' + prossima + ' a ' + Math.round(q0));
          prossima = sa; piuVicinoMai = null;
          break;
        }
      }
    }
    // REGOLA 2: la svolta quando ci sei quasi sopra (senza avanzamento)
    if (!avanzamento && svolte.length && prossima < svolte.length) {
      var s = svolte[prossima];
      var quanto = dist(qui.lat, qui.lon, s.lat, s.lon);
      if (quanto < VICINO_SVOLTA) {
        prossima++;
        piuVicinoMai = null;
        ultimoAvviso = adesso;
        var rif2 = riferimentoDellaSvolta(s);
        return { tipo: 'svolta', livello: 'guida',
                 dove: { lat: s.lat, lon: s.lon },
                 testo: rif2 ? ('Adesso, ' + rif2 + ': ' + minuscola(s.testo))
                             : ('Adesso: ' + minuscola(s.testo)) };
      }
      /* IL PREAVVISO. «Penso debba avere quasi la funzione di navigatore
         camminando» (Vince, 16/10). Un navigatore dice la svolta DUE volte:
         una da lontano, per prepararti, e una quando ci sei. A piedi i
         settanta metri sono una ventina di secondi: il tempo di spostarsi
         sul lato giusto del marciapiede, che per chi non vede è tutto. */
      if (quanto < PREAVVISO && preavvisata !== prossima) {
        preavvisata = prossima;
        ultimoAvviso = adesso;
        /* LE PAROLE SUE, 20/10: «mancano 50 metri all'incrocio, poi puoi
           svoltare a destra». Due cose in una frase: quanto manca, e cosa
           farai dopo. «Fra 70 metri gira a destra» e' un ordine da
           eseguire adesso che pero' si eseguira' fra venti secondi; cosi'
           invece uno sa che deve solo continuare, e cosa lo aspetta. */
        var rif4 = riferimentoDellaSvolta(s);
        return { tipo: 'preavviso', livello: 'guida',
                 testo: 'Mancano ' + (Math.round(quanto / 10) * 10) + ' metri, ' +
                        passi(quanto) + (rif4 ? ', ' + rif4 : '') +
                        '. Poi ' + puoi(s.testo) + '.' };
      }
    }
    /* FUORI STRADA. Un navigatore se ne accorge e lo dice, invece di
       continuare a dare svolte che non c'entrano più niente. */
    if (linea.length > 1) {
      var scarto = dalTracciato(qui);
      if (scarto > FUORI) {
        if (!fuoriDa) fuoriDa = adesso;
        if (adesso - fuoriDa > FUORI_DA) {
          fuoriDa = 0;
          return { tipo: 'fuori', livello: 'guida', metri: Math.round(scarto),
                   testo: 'Ti sei allontanato dal percorso di ' + Math.round(scarto) +
                          ' metri. Aspetta che te ne cerco un altro.' };
        }
      } else { fuoriDa = 0; }
    }
    /* ============================================================
       IL FILO: «CONTINUA COSÌ PER 200 PASSI»
       «In pratica non guida nessuno: ti dice solo in che strada sei e
       qualche volta qual è l'incrocio» (Vince, 20/10, dopo «portami a
       casa»). E poi la frase che spiega tutto: «lungo una strada avrei
       bisogno d'indicazioni tipo continua così per 200 passi, oppure 50
       metri; poi puoi svoltare a destra».
       Un navigatore per chi vede TACE fra una svolta e l'altra, perché chi
       guida guarda la strada e sa di essere sulla strada giusta. Chi non
       vede non lo sa: ogni secondo di silenzio è un dubbio, e dopo venti
       secondi di dubbio uno si ferma. Il filo non dà un ordine nuovo: dice
       che quello di prima vale ancora, e per quanto.
       In passi E in metri, perché i passi si camminano e i metri si
       controllano. */
    if (adesso - ultimoAvviso > FILO) {
      ultimoAvviso = adesso;
      quantoManca = d;
      var manca = d;
      var poi = '';
      if (svolte.length && prossima < svolte.length) {
        manca = dist(qui.lat, qui.lon, svolte[prossima].lat, svolte[prossima].lon);
        poi = ' Poi ' + puoi(svolte[prossima].testo) + '.';
      }
      return { tipo: 'filo', livello: 'cenno',
               testo: 'Continua così per ' + passi(manca) + ', ' +
                      (Math.round(manca / 10) * 10) + ' metri.' + poi };
    }
    return null;
  }

  /* direzione(): da che parte, detto a chi CAMMINA.
     «Ma io non so nord sud est dove sono… forse dovresti dirmi continua
     così» — Vince, 16/10, in strada. Ed è esatto: il nord non ce l'ha
     nessuno in testa mentre cammina, e a chi non vede non serve a niente.
     Quello che si può sapere è da che parte stai andando, perché lo dice lo
     spostamento fra due posizioni; e allora si parla rispetto a TE.
     Se non si sa ancora come sei girato non si inventa un punto cardinale:
     si chiede di fare due passi, e dopo si sa. */
  /* dalTracciato(): quanto sei lontano dalla strada che ti avevo dato. */
  /* ---------- IL PERCORSO E' UNA LINEA, NON UNA FILA DI PUNTINI ----------
     29/11/2026, Roma EUR. Due volte, mentre camminava ESATTAMENTE sul
     percorso:
         10:14:15  Ti sei allontanato dal percorso di 66 metri.
         10:17:38  Ti sei allontanato dal percorso di 73 metri.
     e ogni volta l'app rifaceva il percorso da capo. La seconda e'
     quella che smaschera il difetto: subito dopo il percorso rifatto
     era lungo 72 METRI IN TUTTO — non puoi essere a 73 metri da una
     strada lunga 72.
     La causa: qui si misurava la distanza dai PUNTI del tracciato, non
     dalla linea. Valhalla su una strada dritta manda due punti e
     basta, uno all'inizio e uno in fondo: camminando in mezzo, il
     punto piu' vicino sta a settanta metri anche se dalla linea non ti
     sei mosso di un passo.
     Adesso si misura dai SEGMENTI, cioe' dalla strada vera. La stessa
     cosa la fa gia' parti/avanzamento.js per sapere a che metro sei. */
  function dalSegmento(la, lo, a, b) {
    /* in metri, sul piano: a queste distanze la curvatura non conta */
    var mLat = 111320, mLon = 111320 * Math.cos(la * Math.PI / 180);
    var px = (lo - a[1]) * mLon, py = (la - a[0]) * mLat;
    var vx = (b[1] - a[1]) * mLon, vy = (b[0] - a[0]) * mLat;
    var lung = vx * vx + vy * vy;
    if (!lung) return Math.sqrt(px * px + py * py);
    var t = (px * vx + py * vy) / lung;
    if (t < 0) t = 0; else if (t > 1) t = 1;
    var dx = px - t * vx, dy = py - t * vy;
    return Math.sqrt(dx * dx + dy * dy);
  }
  function dalTracciato(qui) {
    if (linea.length === 1) return dist(qui.lat, qui.lon, linea[0][0], linea[0][1]);
    var d = Infinity;
    for (var i = 0; i < linea.length - 1; i++) {
      var q = dalSegmento(qui.lat, qui.lon, linea[i], linea[i + 1]);
      if (q < d) d = q;
    }
    return d;
  }
  function minuscola(t) {
    var s2 = String(t || '');
    return s2.charAt(0).toLowerCase() + s2.slice(1);
  }

  function direzione(qui, m) {
    var g = verso(qui.lat, qui.lon, m.lat, m.lon);
    if (!qui || typeof qui.direzione !== 'number' || qui.direzioneBuona === false) return null;
    var r = ((g - qui.direzione + 540) % 360) - 180;
    if (Math.abs(r) <= 30) return 'continua così';
    if (r > 30 && r <= 110) return 'gira a destra';
    if (r < -30 && r >= -110) return 'gira a sinistra';
    return 'torna indietro';
  }
  function versoDove(qui, m) {
    var d = direzione(qui, m);
    return d || 'fai qualche passo e ti dico da che parte';
  }
  function capo(t) { return String(t).charAt(0).toUpperCase() + String(t).slice(1); }
  function minuscolaPrima(t) { return capo(String(t || '')); }
  function metri(m) {
    if (m < 25) return 'a pochi passi';
    if (m < 1000) return 'a ' + (Math.round(m / 10) * 10) + ' metri';
    return 'a ' + (Math.round(m / 100) / 10) + ' chilometri';
  }

  function lascia() {
    if (!meta) return null;
    meta = null; svolte = []; prossima = 0; preavvisata = -1; linea = [];
    return { tipo: 'lascio', livello: 'guida', testo: 'Va bene, lascio perdere.' };
  }

  /* dalComando(): «portami a ...» → il testo della meta, o null.
     ------------------------------------------------------------------
     08/12/2026 — «SOPRATTUTTO DEVE RICONOSCERE GLI INDIRIZZI CHE UN
     CIECO GLI DA E LO DEVE GUIDARE» (Vince).
     Provate quattordici frasi d'indirizzo: TRE non venivano riconosciute.
     Due per un buco fra due file: la porta dei comandi (turno.js, PORTAMI)
     accetta «portarmi», «riportarmi», «accompagnarmi», «portarti» — qui
     c'erano solo «portami» e «accompagnami». Quindi «portarmi in via
     Argiro» veniva sentito come comando, e poi non portava da nessuna
     parte: silenzio.
     La terza e' il parlato vero: «portami VIA Lago Trasimeno», senza
     «in» davanti. Chi parla non mette la preposizione se la strada
     comincia con «via». Allora, se dopo il verbo c'e' subito una parola
     di strada, quella e' la meta.
     «portami via di qui» resta fuori: e' «andiamocene», non un indirizzo. */
  var VERBI_META = '(?:portami|portarmi|portarti|riportami|riportarmi|'
                 + 'riaccompagnami|riaccompagnarmi|accompagnami|accompagnarmi|'
                 + 'mi\\s+port(?:i|a)|voglio andare|devo andare|andare)';
  function dalComando(testo) {
    var t = normalizza(testo);
    var m = t.match(new RegExp(VERBI_META + '\\s+(?:in|a|al|alla|allo|ai|alle|verso)\\s+(.{3,})'));
    if (m) return m[1];
    /* senza preposizione, ma solo davanti a una parola di strada */
    m = t.match(new RegExp(VERBI_META + '\\s+(' + PAROLA_DI_STRADA.source + '\\s+.{3,})', 'i'));
    if (m && !/^via\s+(?:di|da)\s+(?:qui|qua)\b/.test(m[1])) return m[1];
    return null;
  }

  return {
    vaiA: vaiA, passo: passo, lascia: lascia, dalComando: dalComando,
    scegli: scegli, soloLeStrade: soloLeStrade, cittaNelTesto: cittaNelTesto, cittaCombacia: cittaCombacia,
    leStrade: leStrade, elencoStrade: elencoStrade,
    parolePiene: parolePiene, unaLettera: unaLettera, numeroDaParola: numeroDaParola,
    /* esportata perche' il banco possa provarla: «poi puoi attraversa
       il ponte» non si vede finche' non si guarda la frase intera. */
    puoi: puoi,
    meta: function () { return meta; },
    /* ---------- DOVE DEVO ANDARE, ADESSO ---------- 31/10/2026
       «Ed effettivamente non mi ha guidato fino a casa» (Vince). Il
       quaderno di stamattina: percorso per casa chiesto alle 08:17:03,
       detto «Adesso: cammina su Via Vincenzo Cerulli», e poi per DODICI
       MINUTI nemmeno una svolta. Non era rotto: passo() si chiama a ogni
       posizione nuova, e in quei dodici minuti il telefono ne ha date
       DUE (08:19:27 e 08:26:05, lo stesso punto, 0 km/h). Vince era
       fermo, e l'app da fermo e' muta per costruzione — iOS consegna una
       posizione solo quando ti sei spostato di cinque metri.
       Per uno che vede non cambia niente: guarda lo schermo. Per uno che
       non vede, un percorso che tace e' un percorso che non c'e': resta
       li' e non sa piu' se la guida e' accesa ne' da che parte andare.
       Questa dice la mossa di adesso senza toccare niente, e la chiama
       il battito dell'app quando da un minuto non si e' detto nulla. */
    /* ---------- IL PERCORSO MI FA ATTRAVERSARE? ---------- 29/11/2026
       «Ad un cieco potrebbe essere utile dire: ci sono attraversamenti
       pedonali ma puoi restare sul tuo lato del marciapiede, non devi
       attraversare» (Vince).
       Torna la prossima manovra nuda, senza parole di contorno: chi
       avvisa degli attraversamenti la guarda e, se non c'e' da
       attraversare, lo dice. Null quando non c'e' nessun percorso
       acceso: li' non si sa dove sta andando, e non si inventa. */
    prossimaMossa: function () {
      if (!meta) return null;
      if (avanzamento && avanzamento.quantoELungo() > 0) {
        var pr = avanzamento.prossima();
        if (pr && pr.svolta && pr.svolta.testo) return { testo: pr.svolta.testo, manca: pr.manca };
      }
      if (svolte.length && prossima < svolte.length && svolte[prossima].testo) {
        return { testo: svolte[prossima].testo, manca: null };
      }
      return null;
    },
    dovaiAdesso: function () {
      if (!meta) return null;
      if (avanzamento && avanzamento.quantoELungo() > 0) {
        var pr = avanzamento.prossima();
        if (pr && pr.svolta && pr.svolta.testo) {
          /* ---------- «ADESSO» VUOL DIRE ADESSO ---------- 29/11/2026
             Roma EUR, 10:14:32: «Tra 70 metri, al semaforo, devi
             svoltare a destra». Quattordici secondi dopo, 10:14:46:
             «Adesso: svolta a destra su Via Laurentina» — ed era la
             riga «GUIDA MUTA da un minuto: ridico la mossa». Poi, a
             10:14:53, «Continua così per 50 metri. Poi puoi svoltare a
             destra»: l'app si contraddiceva da sola in ventun secondi.
             Vince: «mi ha detto di svoltare a destra ma ancora dovevo
             arrivare alla svolta».
             Il difetto: qui «Adesso» usciva per tutto il preavviso,
             cioe' fino a SETTANTA metri. Ma questa frase serve solo a
             dire «ci sono ancora» quando la guida tace da un minuto: se
             la svolta non e' sotto il naso, si ripete la distanza, con
             le stesse parole dell'avviso vero — e «adesso» resta per i
             dodici metri in cui si gira davvero. */
          return { tipo: 'prossima', livello: 'guida',
                   dove: { lat: pr.svolta.lat, lon: pr.svolta.lon },
                   testo: pr.manca < VICINO_COL_MOTORE
                     ? conAvvertenza('Adesso: ' + minuscola(pr.svolta.testo))
                     : conAvvertenza('Tra ' + (Math.round(pr.manca / 10) * 10) +
                         ' metri ' + devi(pr.svolta.testo) + '.') };
        }
      }
      if (svolte.length && prossima < svolte.length && svolte[prossima].testo) {
        return { tipo: 'prossima', livello: 'guida',
                 testo: conAvvertenza('Verso ' + meta.n + ': ' + minuscola(svolte[prossima].testo)) };
      }
      return { tipo: 'prossima', livello: 'guida',
               testo: 'Stai andando verso ' + meta.n + '.' };
    },
    /* il tracciato, perche' la posizione ci si possa posare sopra:
       quando la guida e' accesa, sapere su quale linea stai andando vale
       piu' di tutte le vie intorno (parti/aggancio.js, regola 5). */
    laLinea: function () { return linea; },
    svolteRimaste: function () { return Math.max(0, svolte.length - prossima); }
  };
}

if (typeof module !== 'undefined' && module.exports) module.exports = Guida;
if (typeof window !== 'undefined') window.Guida = Guida;
