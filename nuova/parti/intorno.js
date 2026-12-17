/* QUELLO CHE C'È INTORNO — Yourbea, rifatta il 15/10/2026
   ============================================================
   Questo file parla con il mondo fuori: la mappa di OpenStreetMap, Wikipedia,
   il calcolatore di percorsi, il servizio che dice in che strada sei.
   Una porta per ogni fonte. Nessuna voce, nessuno schermo, nessun GPS.

   LE REGOLE, e il difetto che le ha dettate:
   1. OGNI CHIAMATA HA UN TEMPO MASSIMO. Una richiesta che non torna non deve
      mai lasciare l'app in attesa: scaduto il tempo, si risponde «niente».
   2. UNA PER VOLTA, E SI RICORDA. Si chiede una volta per zona, non a ogni
      passo: sono servizi gratuiti di altri (Wikipedia, OSM, Valhalla).
   3. NIENTE ECCEZIONI VERSO FUORI. Qualunque guasto diventa un risultato
      vuoto: chi chiama non deve mai mettere un try attorno.
   4. LE VOCI AMMINISTRATIVE NON SONO LUOGHI. «Latina è un comune italiano di
      127 379 abitanti» non è un monumento: si riconosce dal TESTO, non dal
      nome, e si tiene da parte come presentazione del paese.
      (A Latina l'app la annunciava come fosse una chiesa a settanta metri.)
   5. L'ARRIVO LO ANNUNCIA L'APP, NON VALHALLA. E le manovre doppie si
      scartano: Valhalla spezza la stessa svolta in due.
   6. LE COSE GRANDI SONO AREE, NON PUNTI. Un parco, una villa comunale, una
      prefettura in OpenStreetMap sono linee chiuse: di un'area conta il
      punto più vicino, non il centro.
      (A Latina l'app non le leggeva per niente.)
*/

'use strict';

function Intorno(opzioni) {
  var o = opzioni || {};
  var prendi = o.prendi;                       // (url, opzioni) -> Promise(testo)
  var ora = o.ora || function () { return Date.now(); };
  var diario = o.diario || function () {};
  var TEMPO = o.tempo || 8000;
  var leggiXML = o.leggiXML || null;           // (testo) -> documento, per OSM

  var memoria = { strada: {}, servizi: {}, luoghi: {}, percorso: {} };
  var cittaScheda = null;

  function chiave(lat, lon, quanto) {
    var q = quanto || 3;
    return lat.toFixed(q) + ',' + lon.toFixed(q);
  }
  function conTempo(p) {
    return new Promise(function (ok) {
      var chiuso = false;
      var t = setTimeout(function () { if (!chiuso) { chiuso = true; diario('SCADUTA una richiesta'); ok(null); } }, TEMPO);
      p.then(function (r) { if (!chiuso) { chiuso = true; clearTimeout(t); ok(r); } },
             function () { if (!chiuso) { chiuso = true; clearTimeout(t); ok(null); } });
    });
  }
  function json(url) {
    return conTempo(prendi(url).then(function (t) { try { return JSON.parse(t); } catch (e) { return null; } }));
  }

  /* ---------- 1. IN CHE STRADA SEI ---------- */
  function strada(lat, lon) {
    var k = chiave(lat, lon, 4);
    if (memoria.strada[k] && ora() - memoria.strada[k].quando < 60000) {
      return Promise.resolve(memoria.strada[k].valore);
    }
    return json('https://photon.komoot.io/reverse?lat=' + lat + '&lon=' + lon + '&limit=1')
      .then(function (d) {
        var p = (d && d.features && d.features[0] && d.features[0].properties) || null;
        /* IL NOME DI UNA STRADA, NON QUELLO DI UN NEGOZIO.
           Photon, chiesto un punto, torna la cosa più vicina: se è un
           indirizzo ha «street», e va bene; ma se la cosa più vicina è un
           bar senza indirizzo, «street» è vuoto e «name» è «Bar Roma».
           Prendendo «name» alla cieca, in mezzo a un viale l'app diceva
           «Sei entrato in Bar Roma» e subito dopo «Sei entrato in viale
           Marconi»: l'annuncio della strada ripartiva da capo, col nome
           sbagliato, proprio il difetto che avevamo chiuso guardando il
           nome invece del civico (Vince, 16/10: «se faccio un viale mi
           dice sempre che lo sto imboccando?»).
           Il nome si accetta solo se quella cosa È una strada: in Photon
           lo dicono osm_key «highway» o il tipo «street». Se non lo è, la
           via resta vuota — e chi chiama non dice niente. Meglio tacere
           che dire il nome di un bar al posto della strada. */
        /* «highway» NON VUOL DIRE STRADA. In OpenStreetMap sono highway
           anche le fermate dell'autobus, gli attraversamenti e i lampioni:
           a Vietri l'app ha detto «sei in Fermata circolare» perche' la
           cosa piu' vicina era una fermata, osm_key highway. Si tengono
           solo i valori che sono davvero una via da percorrere. */
        var NON_SONO_STRADE = { bus_stop: 1, crossing: 1, traffic_signals: 1,
                                street_lamp: 1, stop: 1, give_way: 1, turning_circle: 1,
                                elevator: 1, platform: 1, milestone: 1, speed_camera: 1 };
        var eUnaStrada = p && ((p.osm_key === 'highway' && !NON_SONO_STRADE[p.osm_value]) ||
                               p.type === 'street');
        var v = p ? {
          via: p.street || (eUnaStrada ? (p.name || '') : ''),
          civico: p.housenumber || '',
          citta: p.city || p.county || p.district || ''
        } : null;
        memoria.strada[k] = { quando: ora(), valore: v };
        return v;
      });
  }

  /* ---------- 2. I SERVIZI E LE COSE GRANDI, DALLA MAPPA ---------- */
  var PUNTI = o.punti || {
    pharmacy: 'farmacia', hospital: 'ospedale', police: 'commissariato',
    post_office: 'ufficio postale', bank: 'banca', atm: 'bancomat',
    cafe: 'bar', bar: 'bar', restaurant: 'ristorante', ice_cream: 'gelateria',
    fuel: 'distributore', toilets: 'bagno pubblico', drinking_water: 'fontanella',
    bench: 'panchina', parking: 'parcheggio', townhall: 'municipio',
    place_of_worship: 'chiesa', theatre: 'teatro', library: 'biblioteca',
    'shop:supermarket': 'supermercato', 'shop:bakery': 'panificio',
    'shop:butcher': 'macelleria', 'shop:newsagent': 'edicola',
    'shop:tobacco': 'tabaccheria', 'shop:pastry': 'pasticceria',
    'shop:greengrocer': 'frutta e verdura', 'shop:hairdresser': 'parrucchiere',
    /* allargata il 16/10, dopo la camminata di Vince: «mi puoi descrivere
       cosa c'è, se c'è un parco sulla destra, il benzinaio sulla sinistra».
       Quello che si incontra davvero camminando in un quartiere — e che a
       chi non vede serve per sapere dov'è arrivato. */
    fast_food: 'tavola calda', pub: 'pub', doctors: 'ambulatorio',
    dentist: 'dentista', veterinary: 'veterinario', school: 'scuola',
    kindergarten: 'asilo', cinema: 'cinema', fountain: 'fontana',
    bureau_de_change: 'cambio', car_wash: 'autolavaggio', bus_station: 'stazione dei bus',
    'shop:convenience': 'alimentari', 'shop:doityourself': 'ferramenta',
    'shop:hardware': 'ferramenta', 'shop:florist': 'fioraio',
    'shop:optician': 'ottico', 'shop:shoes': 'negozio di scarpe',
    'shop:clothes': 'negozio di vestiti', 'shop:laundry': 'lavanderia',
    'shop:mobile_phone': 'negozio di telefonia', 'shop:bicycle': 'negozio di biciclette',
    'shop:books': 'libreria', 'shop:toys': 'negozio di giocattoli',
    'shop:electronics': 'negozio di elettronica', 'shop:furniture': 'negozio di mobili',
    'shop:car_repair': 'officina', 'shop:beauty': 'centro estetico',
    'shop:wine': 'enoteca', 'shop:deli': 'gastronomia', 'shop:pet': 'negozio di animali'
  };
  var AREE = o.aree || {
    'leisure:park': 'parco', 'leisure:garden': 'giardino',
    'amenity:place_of_worship': 'chiesa', 'amenity:school': 'scuola',
    'amenity:hospital': 'ospedale', 'amenity:townhall': 'municipio',
    'amenity:marketplace': 'mercato', 'tourism:museum': 'museo',
    'historic:monument': 'monumento', 'place:square': 'piazza',
    'office:government': 'ufficio pubblico', 'railway:station': 'stazione',
    'leisure:playground': 'parco giochi', 'leisure:pitch': 'campo sportivo',
    'leisure:sports_centre': 'centro sportivo', 'leisure:stadium': 'stadio',
    'amenity:university': 'università', 'amenity:parking': 'parcheggio',
    'amenity:theatre': 'teatro', 'amenity:library': 'biblioteca',
    'amenity:police': 'commissariato', 'amenity:fire_station': 'caserma dei pompieri',
    'tourism:attraction': 'luogo da vedere', 'tourism:gallery': 'galleria d\'arte',
    'historic:ruins': 'rovine', 'historic:archaeological_site': 'area archeologica',
    'historic:castle': 'castello', 'historic:church': 'chiesa',
    'place:neighbourhood': 'quartiere',
    /* ---------- L'ACQUA E IL VERDE ---------- 01/11/2026
       «In modalita' utilita' non ha descritto ambiente circostante — ero
       al laghetto dell'Eur, c'erano i ciliegi» (Vince). Il laghetto non
       e' che lo tacevamo: NON C'ERA NEI DATI. Qui si guardavano solo i
       canali leisure, amenity, tourism, historic, place, office,
       railway — e un lago in OpenStreetMap e' `natural:water`. Mancavano
       anche il fiume, il bosco, il prato: tutto quello che fa il
       paesaggio, che per chi non vede e' meta' di dov'e'. */
    'natural:water': 'lago', 'natural:wood': 'bosco', 'natural:scrub': 'macchia',
    'natural:beach': 'spiaggia', 'natural:wetland': 'zona umida',
    /* ---------- NIENTE PRATO ---------- 10/12/2026
       «hai rotto il cazzo, niente prato, non voglio ascoltare nulla»
       (Vince, provandola). Nei diari del suo telefono il prato era
       detto 63 volte, 39 ridette entro cinque minuti: ma il punto non
       e' quante volte. Un prato non e' un posto e non ti orienta — e'
       un pezzo di erba che in OpenStreetMap sta attaccato a mezza
       citta' (landuse:grass sono anche le aiuole degli spartitraffico).
       Quindi non entra piu' nei dati: non nel paesaggio, non in «cosa
       c'e' intorno», non in Turismo. Il bosco, il lago, il fiume e la
       spiaggia restano: quelli sono posti. */
    'landuse:forest': 'bosco',
    'waterway:riverbank': 'fiume', 'leisure:nature_reserve': 'riserva naturale'
  };
  var SENZA_NOME_VA_BENE = { parco: 1, piazza: 1, chiesa: 1, stazione: 1, mercato: 1, monumento: 1, museo: 1,
                             lago: 1, bosco: 1, spiaggia: 1, fiume: 1, 'riserva naturale': 1 };

  function servizi(lat, lon) {
    var k = chiave(lat, lon, 3);
    if (memoria.servizi[k] && ora() - memoria.servizi[k].quando < 120000) {
      return Promise.resolve(memoria.servizi[k].valore);
    }
    var dla = 0.0011, dlo = 0.0014 / Math.cos(lat * Math.PI / 180);
    var bb = (lon - dlo) + ',' + (lat - dla) + ',' + (lon + dlo) + ',' + (lat + dla);
    return conTempo(prendi('https://api.openstreetmap.org/api/0.6/map?bbox=' + bb)).then(function (xml) {
      var fuori = { punti: [], aree: [], alberi: [], vie: [], civici: [] };
      if (!xml || !leggiXML) { memoria.servizi[k] = { quando: ora(), valore: fuori }; return fuori; }
      var doc;
      try { doc = leggiXML(xml); } catch (e) { return fuori; }
      var dove = {};
      var nodi = doc.getElementsByTagName('node');
      for (var i = 0; i < nodi.length; i++) {
        var n = nodi[i], t = {};
        var tg = n.getElementsByTagName('tag');
        for (var j = 0; j < tg.length; j++) t[tg[j].getAttribute('k')] = tg[j].getAttribute('v');
        var la = parseFloat(n.getAttribute('lat')), lo = parseFloat(n.getAttribute('lon'));
        dove[n.getAttribute('id')] = [la, lo];
        if (t.natural === 'tree') {
          /* ---------- «C'ERANO I CILIEGI» ---------- 01/11/2026
             Gli alberi si tenevano come due numeri e basta. In
             OpenStreetMap molti hanno la specie: alla Passeggiata del
             Giappone sono ciliegi, ed e' la cosa che uno racconta. Il
             nome italiano, quando lo sappiamo; se no restano «alberi». */
          var spec = (t['species:it'] || t.species || t.genus || '').toLowerCase();
          var che = '';
          if (/prunus|cerasus|serrulata|cilieg/.test(spec)) che = 'ciliegi';
          else if (/pinus|pino/.test(spec)) che = 'pini';
          else if (/quercus|querc/.test(spec)) che = 'querce';
          else if (/platanus|platano/.test(spec)) che = 'platani';
          else if (/tilia|tiglio/.test(spec)) che = 'tigli';
          else if (/olea|ulivo|olivo/.test(spec)) che = 'ulivi';
          else if (/citrus|arancio|limone/.test(spec)) che = 'agrumi';
          else if (/palma|phoenix|washingtonia/.test(spec)) che = 'palme';
          else if (/cupressus|cipress/.test(spec)) che = 'cipressi';
          var albero = [la, lo];
          if (che) albero.che = che;
          fuori.alberi.push(albero);
          continue;
        }
        if (t.highway === 'crossing') {
          var sem = (t.crossing === 'traffic_signals' || t['crossing:signals'] === 'yes');
          /* IL SEMAFORO ACUSTICO. È la cosa più importante che la mappa
             sappia di un attraversamento, e la buttavamo via: per chi non
             vede, un semaforo che suona è la differenza fra attraversare da
             solo e aspettare qualcuno. */
          var suona = (t['traffic_signals:sound'] === 'yes' || t['traffic_signals:sound'] === 'walk' ||
                       t['crossing:signals:sound'] === 'yes' || t.acoustic === 'yes');
          fuori.punti.push({ cosa: 'attraversamento', semaforo: sem, suona: suona,
            strisce: (t.crossing === 'marked' || t.crossing === 'zebra'),
            tattile: t.tactile_paving === 'yes', lat: la, lon: lo });
          continue;
        }
        /* IL NUMERO CIVICO. Camminando, i numeri dicono quanto manca meglio
           di qualunque distanza: «stai passando il 47» vale più di «fra
           ottanta metri». Sono nodi come gli altri e non li leggeva
           nessuno. */
        if (t['addr:housenumber']) {
          fuori.civici.push({ n: t['addr:housenumber'], via: t['addr:street'] || '', lat: la, lon: lo });
          if (!PUNTI[t.amenity] && !PUNTI['shop:' + t.shop]) continue;
        }
        /* LE COSE CHE SI PRENDONO ADDOSSO, e quelle che aiutano.
           Stavano nella mappa da sempre e non le leggeva nessuno: per chi
           cammina senza vedere un palo in mezzo al marciapiede conta più di
           un monumento, e uno scivolo al posto del gradino cambia la
           strada che sceglie. Aggiunte il 16/10, quando Vince ha chiesto
           «maggiori dettagli» su quello che si passa. */
        if (t.barrier === 'bollard' || t.barrier === 'block') {
          fuori.punti.push({ cosa: 'paletto', servizio: 'paletto', nome: '', lat: la, lon: lo });
          continue;
        }
        if (t.highway === 'street_lamp') {
          fuori.punti.push({ cosa: 'lampione', servizio: 'lampione', nome: '', lat: la, lon: lo });
          continue;
        }
        if (t.highway === 'elevator') {
          fuori.punti.push({ cosa: 'ascensore', servizio: 'ascensore', nome: t.name || '', lat: la, lon: lo });
          continue;
        }
        if (t.kerb === 'lowered' || t.barrier === 'kerb' && t.kerb === 'lowered') {
          fuori.punti.push({ cosa: 'scivolo del marciapiede', servizio: 'scivolo del marciapiede',
                             nome: '', tattile: t.tactile_paving === 'yes', lat: la, lon: lo });
          continue;
        }
        if (t.amenity === 'post_box') {
          fuori.punti.push({ cosa: 'cassetta postale', servizio: 'cassetta postale', nome: '', lat: la, lon: lo });
          continue;
        }
        if (t.entrance === 'main' && t.name) {
          fuori.punti.push({ cosa: 'ingresso', servizio: 'ingresso', nome: t.name, lat: la, lon: lo });
          continue;
        }
        /* I MEZZI PUBBLICI. «È importante per i non vedenti: fermate
           autobus, treni, metro» (Vince, 16/10). Per chi non vede la
           fermata non è un dettaglio del paesaggio: è il modo di andarsene
           da lì. E l'ingresso della metropolitana, che un vedente trova
           dalla scalinata, senza occhi non si trova affatto. */
        if (t.railway === 'subway_entrance' || t.entrance === 'subway') {
          fuori.punti.push({ cosa: 'ingresso della metropolitana', servizio: 'ingresso della metropolitana',
                             nome: t.name || '', lat: la, lon: lo });
          continue;
        }
        if (t.railway === 'tram_stop') {
          fuori.punti.push({ cosa: 'fermata del tram', servizio: 'fermata del tram',
                             nome: t.name || '', linee: t.route_ref || '', lat: la, lon: lo });
          continue;
        }
        if (t.railway === 'station' || t.railway === 'halt') {
          fuori.punti.push({ cosa: 'stazione', servizio: 'stazione', nome: t.name || '', lat: la, lon: lo });
          continue;
        }
        if (t.highway === 'bus_stop' || t.public_transport === 'platform') {
          fuori.punti.push({ cosa: 'fermata dell\'autobus', servizio: 'fermata dell\'autobus',
                             nome: t.name || '', linee: t.route_ref || '', lat: la, lon: lo });
          continue;
        }
        var tipo = PUNTI[t.amenity] || PUNTI['shop:' + t.shop] || PUNTI[t.leisure] || null;
        /* gli orari: «la farmacia è aperta» cambia se ci vai o no */
        if (tipo) fuori.punti.push({ cosa: tipo, servizio: tipo, nome: t.name || '',
                                     orari: t.opening_hours || '', lat: la, lon: lo });
      }
      var vie = doc.getElementsByTagName('way');
      for (var w = 0; w < vie.length; w++) {
        var tw = {}, tg2 = vie[w].getElementsByTagName('tag');
        for (var z = 0; z < tg2.length; z++) tw[tg2[z].getAttribute('k')] = tg2[z].getAttribute('v');
        var nd = vie[w].getElementsByTagName('nd');
        /* LE STRADE CON IL NOME. «Superavo gli incroci e non mi dicevi quali
           strade superavo» (Vince, 16/10): per chi non vede un incrocio con
           il nome è il punto fermo che dice dove sei arrivato, più di
           qualunque monumento. Erano già in questa risposta e non le
           leggeva nessuno. */
        if (tw.highway && tw.name &&
            ['motorway', 'trunk', 'motorway_link', 'trunk_link', 'raceway'].indexOf(tw.highway) < 0) {
          var linea = [];
          for (var q = 0; q < nd.length; q++) {
            var cc = dove[nd[q].getAttribute('ref')];
            if (cc) linea.push(cc);
          }
          if (linea.length > 1) fuori.vie.push({ nome: tw.name, punti: linea });
        }
        /* le scale sono una via, non un punto: si prende il primo gradino */
        if (tw.highway === 'steps') {
          var pr = dove[nd[0] && nd[0].getAttribute('ref')];
          if (pr) {
            fuori.punti.push({ cosa: 'scalini', servizio: 'scalini',
                               nome: tw.name || '', quanti: parseInt(tw.step_count || '0', 10) || 0,
                               corrimano: tw.handrail === 'yes', lat: pr[0], lon: pr[1] });
          }
          continue;
        }
        if (tw.natural === 'tree_row') {
          for (var y = 0; y < nd.length; y++) { var c = dove[nd[y].getAttribute('ref')]; if (c) fuori.alberi.push(c); }
          continue;
        }
        var tipoA = null;
        ['leisure', 'amenity', 'tourism', 'historic', 'place', 'office', 'railway',
         'natural', 'landuse', 'waterway'].forEach(function (ch) {
          if (!tipoA && tw[ch] && AREE[ch + ':' + tw[ch]]) tipoA = AREE[ch + ':' + tw[ch]];
        });
        if (!tipoA) continue;
        var nome = tw.name || '';
        // REGOLA: un'area senza nome si dice solo se il tipo da solo orienta
        if (!nome && !SENZA_NOME_VA_BENE[tipoA]) continue;
        var punti = [];
        for (var y2 = 0; y2 < nd.length && punti.length < 60; y2++) {
          var c2 = dove[nd[y2].getAttribute('ref')]; if (c2) punti.push(c2);
        }
        if (punti.length) fuori.aree.push({ cosa: tipoA, nome: nome, punti: punti, servizio: tipoA, grande: true });
      }
      memoria.servizi[k] = { quando: ora(), valore: fuori };
      diario('MAPPA: ' + fuori.punti.length + ' punti, ' + fuori.aree.length + ' aree, ' +
             fuori.alberi.length + ' alberi, ' + fuori.vie.length + ' strade, ' +
             fuori.civici.length + ' civici');
      return fuori;
    });
  }

  /* ---------- 3. I LUOGHI DA WIKIPEDIA ---------- */
  function amministrativa(t) {
    var testa = String(t || '').slice(0, 320);
    if (/(?:^|[\s,;:])(?:è|e'|era|fu)\s+(?:un|una|il|la|uno)?\s*(?:ex\s+)?(?:comune|città|citta|provincia|regione|capoluogo)/i.test(testa)) return true;
    /* Il 15/10 a Roma l'app ha raccontato: «Villaggio Giuliano è la zona
       urbanistica 12B del Municipio Roma X». Non è un posto da visitare, è
       una riga di un registro: a chi cammina non dice niente. I rioni e i
       quartieri veri — Trastevere, il Vomero — restano, perché quelli un
       senso ce l'hanno: si tolgono solo le suddivisioni per numero. */
    if (/zona urbanistica|circoscrizione|suddivisione amministrativa|municipio roma|\bmunicipio\s+(?:[IVXLC]+|\d+)\b/i.test(testa)) return true;
    return /(?:^|[\s,;:])(?:circondario|mandamento|distretto|comunità montana|unione dei comuni|comune italiano|regione storica)\b/i.test(testa);
  }
  function pulisci(t) {
    var x = String(t || '')
      .replace(/\([^)]{0,90}(?:dialett|pronunc|AFI|IPA|in latino|in greco|in tedesco|in francese)[^)]{0,90}\)/gi, ' ')
      .replace(/\([^)]{0,3}\)/g, ' ')
      .replace(/\[\d+\]/g, '')
      .replace(/\s+/g, ' ').trim();
    if (x.length <= 460) return x;
    var taglio = x.slice(0, 460), punto = taglio.lastIndexOf('. ');
    return punto > 200 ? taglio.slice(0, punto + 1) : taglio + '...';
  }
  function luoghi(lat, lon) {
    var k = chiave(lat, lon, 2);
    if (memoria.luoghi[k]) return Promise.resolve(memoria.luoghi[k]);
    memoria.luoghi[k] = [];                    // una volta per zona, anche se vuota
    var u = 'https://it.wikipedia.org/w/api.php?action=query&list=geosearch&gscoord=' +
            lat + '%7C' + lon + '&gsradius=1500&gslimit=30&format=json&origin=*';
    return json(u).then(function (d) {
      var elenco = (d && d.query && d.query.geosearch) || [];
      elenco = elenco.filter(function (x) {
        return !/^(Stazione meteorologica|Elenco|Lista|Provincia di|Comune di|Regione |Diocesi di|Arcidiocesi|Area metropolitana|Agro )/i.test(x.title);
      });
      if (!elenco.length) return [];
      var titoli = elenco.slice(0, 20).map(function (x) { return x.title; });
      // i testi tutti insieme: una richiesta, non venti
      var ut = 'https://it.wikipedia.org/w/api.php?action=query&prop=extracts&exintro=1&explaintext=1' +
               '&redirects=1&format=json&origin=*&titles=' + encodeURIComponent(titoli.join('|'));
      return json(ut).then(function (dd) {
        var testi = {};
        try {
          var pg = (dd && dd.query && dd.query.pages) || {};
          Object.keys(pg).forEach(function (kk) { if (pg[kk].title) testi[pg[kk].title] = pulisci(pg[kk].extract || ''); });
        } catch (e) {}
        var fuori = [];
        elenco.forEach(function (x) {
          var t = testi[x.title] || '';
          if (t && amministrativa(t)) {
            // REGOLA 4: la scheda del paese non si butta, si tiene da parte
            if (!cittaScheda) cittaScheda = { n: x.title, d: t };
            return;
          }
          fuori.push({ n: x.title, lat: x.lat, lon: x.lon, k: 1, d: t, i: '', a: '', w: 1 });
        });
        memoria.luoghi[k] = fuori;
        diario('WIKIPEDIA: ' + fuori.length + ' luoghi' + (cittaScheda ? ', e la scheda di ' + cittaScheda.n : ''));
        return fuori;
      });
    });
  }

  /* ---------- 4. IL PERCORSO A PIEDI ---------- */
  /* ---------- UNA SVOLTA SI MISURA, NON SI CREDE ---------- 19/11/2026
     Vince, dopo Latina: «mi diceva tra 80 passi gira a destra» su una
     strada dritta, e «walhalla non e' precisissima — per un cieco».
     Ha ragione, e il rimedio non e' fidarsi meno a parole: e' guardare
     il TRACCIATO. Valhalla manda anche la linea del percorso, punto per
     punto. Allora, in ogni manovra, si confronta la direzione dei venti
     metri PRIMA con quella dei venti metri DOPO: se cambia di meno di
     venticinque gradi, non e' una svolta, e' una curva della strada.
     A chi vede non cambia niente — guarda e tira dritto. A chi non vede
     «gira a destra» e' un ordine: gira, e finisce in una traversa o
     contro un muro. Venticinque gradi sono larghi apposta: una svolta
     vera in citta' e' sessanta gradi o piu'. */
  /* i metri fra due punti: qui dentro non c'era un misuratore, e per
     questa regola serve. E' la stessa formula del resto dell'app. */
  function metriFra(a, b) {
    var R = 6371000, r = Math.PI / 180;
    var x = Math.sin((b.lat - a.lat) * r / 2) * Math.sin((b.lat - a.lat) * r / 2) +
            Math.cos(a.lat * r) * Math.cos(b.lat * r) *
            Math.sin((b.lon - a.lon) * r / 2) * Math.sin((b.lon - a.lon) * r / 2);
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(x)));
  }
  function versoFra(a, b) {
    var r = Math.PI / 180;
    var dl = (b.lon - a.lon) * r;
    var la1 = a.lat * r, la2 = b.lat * r;
    var y = Math.sin(dl) * Math.cos(la2);
    var x = Math.cos(la1) * Math.sin(la2) - Math.sin(la1) * Math.cos(la2) * Math.cos(dl);
    return (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
  }
  function quantoGira(pts, i, quanti) {
    if (!pts || i <= 0 || i >= pts.length - 1) return null;
    var metri = quanti || 20;
    var a = i, b = i;
    var fatti = 0;
    while (a > 0 && fatti < metri) { fatti += metriFra(pts[a - 1], pts[a]); a--; }
    fatti = 0;
    while (b < pts.length - 1 && fatti < metri) { fatti += metriFra(pts[b], pts[b + 1]); b++; }
    if (a === i || b === i) return null;
    var prima = versoFra(pts[a], pts[i]);
    var dopo = versoFra(pts[i], pts[b]);
    var d = Math.abs(((dopo - prima + 540) % 360) - 180);
    return d;
  }

  function decodi(s) {
    var pts = [], i = 0, lat = 0, lon = 0, b, sh, res;
    while (i < s.length) {
      sh = 0; res = 0;
      do { b = s.charCodeAt(i++) - 63; res |= (b & 31) << sh; sh += 5; } while (b >= 32);
      lat += (res & 1) ? ~(res >> 1) : (res >> 1);
      sh = 0; res = 0;
      do { b = s.charCodeAt(i++) - 63; res |= (b & 31) << sh; sh += 5; } while (b >= 32);
      lon += (res & 1) ? ~(res >> 1) : (res >> 1);
      pts.push([lat / 1e6, lon / 1e6]);
    }
    return pts;
  }
  /* inItaliano(): QUELLO CHE VALHALLA NON TRADUCE.
     Nelle istruzioni italiane restano pezzi d'inglese, e la voce li
     legge: «Svolta a sinistra su the crosswalk», «Take the stairs».
     A chi non vede «take the stairs» non dice che ci sono dei gradini.
     E «la passerella» e' la parola di Valhalla per un pezzo di strada
     pedonale senza nome: detta cosi' sembra un ponte sospeso. */
  var INGLESE = [
    [/\bTake the stairs\b/gi, 'Ci sono dei gradini'],
    [/\bTake the escalator\b/gi, 'C\'è una scala mobile'],
    [/\bTake the elevator\b/gi, 'C\'è un ascensore'],
    [/\bthe crosswalk\b/gi, 'l\'attraversamento'],
    [/\bthe stairs\b/gi, 'i gradini'],
    [/\bthe sidewalk\b/gi, 'il marciapiede'],
    [/\bthe footpath\b/gi, 'il sentiero'],
    [/\bthe path\b/gi, 'il sentiero'],
    [/\bthe walkway\b/gi, 'il passaggio'],
    [/\bthe alley\b/gi, 'il vicolo'],
    [/\bthe parking aisle\b/gi, 'il parcheggio'],
    /* «sulla passerella» e' la traduzione di Valhalla per footway: a
       piedi, in citta', quello e' il marciapiede. */
    [/\bsulla passerella\b/gi, 'sul marciapiede'],
    /* ---------- «MANTIENI LA DRITTO» ---------- 19/11/2026
       Latina, alle 16:25:22 e alle 16:25:32:
         «Adesso: mantieni la dritto per imboccare Piazzale Giulio Douhet»
       Quattro volte in una camminata. Non e' un difetto nostro: e'
       l'italiano di Valhalla, che per «keep straight» scrive «mantieni
       la dritto» tenendosi l'articolo di «mantieni la destra». Scritto
       fa ridere; detto a chi non vede, in mezzo a un incrocio, fa
       dubitare dell'indicazione — e un attimo di dubbio su un
       attraversamento e' esattamente quello che non ci si puo'
       permettere. Si dice come lo direbbe una persona. */
    [/\bmantieni la dritto\b/gi, 'continua dritto'],
    [/\bmantenere la dritto\b/gi, 'continuare dritto'],
    [/\btieni la dritto\b/gi, 'continua dritto'],
    [/\bla passerella\b/gi, 'il marciapiede'],
    [/\bsu the\b/gi, 'su'],
    /* «su l'attraversamento» non si dice: l'articolo davanti a vocale
       si lega alla preposizione. Scritto si legge, detto a voce no. */
    [/\bsu l'/gi, "sull'"],
    [/\bsu il\b/gi, 'sul'],
    [/\bsu la\b/gi, 'sulla'],
    [/\bsu i\b/gi, 'sui']
  ];
  function inItaliano(t) {
    for (var i = 0; i < INGLESE.length; i++) t = t.replace(INGLESE[i][0], INGLESE[i][1]);
    return t;
  }

  /* ---------- DUE NAVIGATORI, E SI TIENE IL MIGLIORE ---------- 20/11/2026
     Misurato su venti percorsi veri in giro per l'Italia: per gli
     stessi tragitti Valhalla annuncia 157 svolte dove Apple ne annuncia
     96, e quarantanove manovre sotto i quindici metri dove Apple ne fa
     sei. A Latina, dalla piazza al PalaBianchini: Apple 794 metri in
     SEI passi, Valhalla 952 metri in DICIANNOVE manovre, fra cui
     «svolta a destra sulla passerella» per tredici metri e «continua su
     Piazza del Popolo» per cinque. A chi non vede quelle sono tredici
     ordini in piu' da eseguire.
     Ma fuori citta' Apple sbaglia di grosso: da Latina Scalo al centro
     manda per dieci chilometri di strade di campagna (Strada Acque
     Alte, Strada della Cava, Strada del Gionco) al posto di quattro,
     perche' evita le strade senza marciapiede.
     Quindi non si sostituisce niente: si chiedono tutt'e due, e si
     tiene Apple SOLO se non e' molto piu' lungo. Il quaderno scrive
     sempre chi ha vinto e di quanto, cosi' si conta invece di
     discuterne. Nel browser Apple non c'e' e si usa Valhalla: e' la
     stessa app, due mondi diversi. */
  /* ---------- PRIMA SI GUARDA, POI SI CAMBIA ---------- 20/11/2026
     Vince: «se Valhalla e' piu' precisa teniamo Valhalla — non vorrei
     che facessimo, come sempre, dei passi indietro».
     Ha ragione, e il mio metro era debole: stavo scegliendo il piu'
     CORTO, che non vuol dire il piu' giusto. I venti percorsi misurati
     dicono che Apple e' molto meno chiacchierone, ma nessuno dei due
     e' stato camminato.
     Quindi adesso l'app chiede tutt'e due e USA VALHALLA, quella di
     sempre: non si puo' tornare indietro da dove si e'. Di Apple
     scrive solo i numeri nel quaderno, a ogni percorso vero:

       PERCORSO: Valhalla 952 m in 19 passi — Apple avrebbe detto
       794 m in 6 (non lo uso ancora, guardo e basta)

     Dopo una camminata o due si leggono i numeri sui percorsi SUOI, e
     allora si decide con qualcosa di misurato. Per accenderlo si
     cambia una riga: APPLE_COMANDA = true. */
  var APPLE_COMANDA = false;
  var QUANTO_PIU_LUNGO = 1.4;
  function percorsoDiApple(da, a) {
    if (typeof window === 'undefined' || !window.urbeaSaIlPercorso || !window.urbeaPercorso) {
      return Promise.resolve(null);
    }
    try {
      return Promise.resolve(window.urbeaPercorso(da, a)).then(function (r) {
        if (!r || !r.passi || !r.passi.length) return null;
        var pts = (r.linea || []).map(function (c) { return { lat: c[0], lon: c[1] }; });
        /* DOVE STA OGNI MANOVRA SULLA LINEA. Apple non manda l'indice
           del punto, manda i metri di ogni passo: si cammina sulla
           linea sommando i metri, e dove finisce il passo prima comincia
           la manovra dopo. Senza questo le svolte avrebbero coordinate
           zero, cioe' in mezzo al golfo di Guinea, e il motore
           dell'avanzamento direbbe qualunque cosa. */
        var lungo = [0];
        for (var q = 1; q < pts.length; q++) lungo.push(lungo[q - 1] + metriFra(pts[q - 1], pts[q]));
        function puntoA(m) {
          if (!pts.length) return { lat: 0, lon: 0 };
          for (var q = 0; q < lungo.length; q++) if (lungo[q] >= m) return pts[q];
          return pts[pts.length - 1];
        }
        var svolte = [];
        var fatti = 0;
        r.passi.forEach(function (p, k) {
          var testo = String(p.testo || '').trim();
          var dove = puntoA(fatti);
          fatti += (p.metri || 0);
          if (!testo) return;
          if (/^(destinazione raggiunta|sei arrivat)/i.test(testo)) return;
          if (k && (p.metri || 0) < 15 && !/gradin|scalin|scala/i.test(testo)) return;
          svolte.push({ testo: testo, metri: Math.round(p.metri || 0),
                        lat: dove.lat, lon: dove.lon });
        });
        if (!svolte.length) return null;
        return { svolte: svolte, metri: Math.round(r.metri || 0), linea: pts, chi: 'Apple' };
      }, function () { return null; });
    } catch (e) { return Promise.resolve(null); }
  }

  function percorso(da, a) {
    return Promise.all([percorsoDiValhalla(da, a), percorsoDiApple(da, a)])
      .then(function (due) {
        var v = due[0], ap = due[1];
        if (!ap) { if (v) diario('PERCORSO: solo Valhalla, ' + v.metri + ' m'); return v; }
        if (!v) { diario('PERCORSO: solo Apple, ' + ap.metri + ' m'); return ap; }
        if (!APPLE_COMANDA) {
          diario('PERCORSO: Valhalla ' + v.metri + ' m in ' + v.svolte.length +
                 ' passi — Apple avrebbe detto ' + ap.metri + ' m in ' + ap.svolte.length +
                 ' (non lo uso ancora, guardo e basta)');
          return v;
        }
        if (ap.metri > v.metri * QUANTO_PIU_LUNGO) {
          diario('PERCORSO: Apple ' + ap.metri + ' m contro Valhalla ' + v.metri +
                 ' m: troppo lungo, tengo Valhalla');
          return v;
        }
        diario('PERCORSO: Apple ' + ap.metri + ' m in ' + ap.svolte.length +
               ' passi, Valhalla ' + v.metri + ' m in ' + v.svolte.length +
               ': tengo Apple');
        return ap;
      });
  }

  function percorsoDiValhalla(da, a) {
    var corpo = {
      locations: [{ lat: da.lat, lon: da.lon }, { lat: a.lat, lon: a.lon }],
      costing: 'pedestrian',
      directions_options: { language: 'it-IT', units: 'kilometers' }
    };
    return conTempo(prendi('https://valhalla1.openstreetmap.de/route', {
      metodo: 'POST', corpo: JSON.stringify(corpo)
    }).then(function (t) { try { return JSON.parse(t); } catch (e) { return null; } })).then(function (d) {
      var leg = d && d.trip && d.trip.legs && d.trip.legs[0];
      if (!leg || !leg.maneuvers) return null;
      var pts = decodi(leg.shape || '');
      var svolte = [];
      leg.maneuvers.forEach(function (m, k) {
        var pt = pts[m.begin_shape_index || 0]; if (!pt) return;
        var testo = String(m.verbal_pre_transition_instruction || m.instruction || '').replace(/\s+poi\s+.*$/i, '');
        /* VIA I PUNTI CARDINALI. Valhalla apre sempre con «Cammina verso
           sud-est su corso della Repubblica»: a chi cammina, e soprattutto a
           chi non vede, il sud-est non dice niente. Resta «Cammina su corso
           della Repubblica», che è l'unica parte che si può eseguire. */
        testo = testo.replace(/\s+verso\s+(?:nord|sud|est|ovest)(?:[- ](?:est|ovest))?/gi, '');
        if (!testo) return;
        testo = inItaliano(testo);
        var metri = Math.round((m.length || 0) * 1000);
        if (m.type === 4 || m.type === 5 || m.type === 6) return;      // l'arrivo lo dice l'app
        if (k && metri < 20 && /rimanere su|mantieni/i.test(testo)) return;
        /* LE SVOLTE DI OTTO METRI NON SONO SVOLTE.
           Provato il percorso che ha fatto Vince a Trastevere il 23/10:
           «Svolta a destra sulla passerella» per OTTO metri, e subito
           dopo a sinistra. Non e' una svolta: e' lo scivolo del
           marciapiede, o le due meta' di un attraversamento, che in
           OpenStreetMap sono pezzi di strada a se'. Lui ha sentito
           «gira a destra» e doveva andare dritto.
           Sotto i quindici metri una svolta su un pezzo senza nome si
           butta: la direzione vera e' quella del pezzo dopo. I gradini
           no — quelli si dicono sempre, perche' chi non vede ci
           inciampa. */
        var senzaNome = /\b(?:passerella|marciapiede|attraversamento|sentiero|il percorso)\b/i.test(testo);
        var gradini = /gradin|scalin|scala/i.test(testo);
        /* ---------- NOVE METRI DI VIA NON SONO UNA SVOLTA ---------- 31/10/2026
           «Mentre eravamo in via dei Corazzieri mi ha detto di girare in
           via dei Guastatori, che stava alla nostra sinistra non a
           destra, ma non dovevo girare: dovevo andare diritto» (Vince).
           Rifatto stamattina il suo percorso vero (41.824512,12.491393 →
           casa) e contato: la manovra n. 9 era «Svolta a destra su Via
           dei Guastatori» per NOVE METRI, e la n. 10 subito dopo «Svolta
           a sinistra su Via dei Corazzieri». Quei nove metri sono la
           larghezza dell'incrocio: tu attraversi e tiri dritto, e la
           svolta vera e' quella dopo.
           Il filtro c'era dal 23/10 ma buttava solo i pezzi SENZA nome —
           passerella, marciapiede. Bastava che l'incrocio avesse un nome
           di via per rientrare dalla finestra. Da oggi il metro conta
           piu' del nome: sotto i quindici metri non e' una svolta,
           qualunque cosa ci sia scritto. I gradini restano sempre. */
        if (k && metri < 15 && !gradini) return;
        /* e qui si misura: una «svolta» che sul tracciato non gira non
           si dice (vedi «UNA SVOLTA SI MISURA, NON SI CREDE»). */
        if (k && /\b(?:svolta|svoltare|gira|girare)\b/i.test(testo) && !gradini) {
          var gradi = quantoGira(pts, m.begin_shape_index || 0);
          if (gradi !== null && gradi < 25) {
            diario('PERCORSO: «' + testo.slice(0, 40) + '» gira di ' + Math.round(gradi) +
                   ' gradi: non e una svolta, la salto');
            return;
          }
        }
        if (svolte.length && svolte[svolte.length - 1].testo === testo) return;  // Valhalla la spezza in due
        /* ---------- LA STESSA VIA NON SI SVOLTA DUE VOLTE ---------- 31/10/2026
           Dallo stesso percorso: n. 3 «Svolta a sinistra su Via Fratelli
           Laurana», e 17 metri dopo la n. 4 «Mantieni la destra per
           imboccare Via dei Fratelli Laurana». Poi la n. 5 «Svolta a
           destra su Viale Luca Gaurico» e la n. 6 «Mantieni la sinistra
           per rimanere su Viale Luca Gaurico». Sono quattro annunci per
           due svolte, e il secondo di ogni coppia dice un lato opposto al
           primo: stamattina Vince le ha sentite tutte e quattro, a dieci
           secondi l'una dall'altra.
           Quando due manovri di fila nominano la stessa via, la svolta e'
           una: vale la prima, quella che dice di girare. La seconda e'
           la corsia da tenere dopo — informazione per chi guida, non per
           chi cammina. */
        /* il nome della via dentro la frase, scritto sempre allo stesso
           modo: Valhalla dice «Via Fratelli Laurana» nella svolta e «Via
           dei Fratelli Laurana» nella corsia dopo, ed e' la stessa via —
           quindi gli articoli si levano prima di confrontare. Si cerca il
           nome da solo, senza la preposizione davanti: «per imboccare Via
           dei Fratelli Laurana» non ha nessun «su». */
        var viaDi = function (t) {
          /* 01/11/2026: mancava «passeggiata», e al laghetto dell'EUR il
             percorso andava tutto su Passeggiata del Giappone: cinque
             coppie di annunci identici su quindici («Adesso: mantieni la
             destra per rimanere su Passeggiata del Giappone» alle
             08:45:00 e di nuovo alle 08:45:15), perche' per questo filtro
             quelle due manovre non erano nemmeno nella stessa via.
             Qui dentro vanno TUTTI i modi in cui in Italia si chiama una
             strada, non solo «via» e «piazza». */
          var m2 = /\b((?:via|viale|corso|piazza|piazzale|largo|vicolo|vicoletto|lungotevere|lungomare|lungolago|lungarno|salita|discesa|strada|stradone|circonvallazione|passeggiata|passaggio|ponte|galleria|traversa|rampa|scalinata|sentiero|borgo|clivo|viottolo|calle|contrada|rotonda)\b[^,.;]*)/i.exec(t || '');
          return m2 ? m2[1].toLowerCase()
                        .replace(/\b(?:dei|degli|delle|del|della|dello|di|la|il|lo|le|l)\b/g, '')
                        .replace(/[^a-z\u00e0-\u00ff ]/g, '')
                        .replace(/\s+/g, ' ').trim() : '';
        };
        if (svolte.length) {
          var viaPrima = viaDi(svolte[svolte.length - 1].testo);
          var viaOra = viaDi(testo);
          if (viaPrima && viaOra && viaPrima === viaOra) {
            diario('PERCORSO: «' + testo.slice(0, 45) + '» e la stessa via di prima, la salto');
            return;
          }
        }
        svolte.push({ lat: pt[0], lon: pt[1], testo: testo, metri: metri, avviso: gradini });
      });
      if (!svolte.length) return null;
      diario('PERCORSO: ' + svolte.length + ' svolte, ' + Math.round((leg.summary && leg.summary.length || 0) * 1000) + ' m');
      /* `linea` serve solo alla mappa, per disegnare la strada: la guida
         parlata non la guarda nemmeno. */
      return { svolte: svolte, metri: Math.round((leg.summary && leg.summary.length || 0) * 1000),
               linea: pts };
    });
  }

  /* ---------- 5. CERCARE UN INDIRIZZO, O UN SERVIZIO ----------
     Restituisce CANDIDATI, non una risposta: la scelta la fa parti/guida.js,
     che sa la regola del comune. Chiedere «via Vincenzo Gioberti, Latina» e
     prendere il primo risultato portava a Cisterna di Latina. */
  function cercaIndirizzo(testo, qui) {
    var u = 'https://photon.komoot.io/api/?q=' + encodeURIComponent(testo) +
            '&lat=' + qui.lat + '&lon=' + qui.lon + '&limit=8';
    return json(u).then(function (d) {
      var f = (d && d.features) || [];
      return f.filter(function (x) { return x.geometry && x.geometry.coordinates; }).map(function (x) {
        var p = x.properties || {};
        return {
          nome: [p.name, p.street, p.city].filter(Boolean).slice(0, 2).join(', ') || testo,
          citta: p.city || '', frazione: p.locality || p.district || '',
          provincia: p.county || '', regione: p.state || '',
          /* CHE COSA E' QUESTO CANDIDATO: una strada o un negozio.
             Photon lo dice (type «street», osm_key «highway») e lo
             buttavamo via: chiedendo «portami in via Argiro», fra gli
             otto candidati c'erano Via Argiro e quattro negozi di via
             Argiro, e la scelta finiva sul Bistrot. Chi chiede una VIA
             vuole la via. Lo usa parti/guida.js. */
          /* e la fermata dell'autobus NON e' la strada: «lungomare
             Nazario Sauro» finiva su «N.Sauro (Provincia)», una fermata
             a 1386 metri. Photon la marca type «house», come i negozi;
             la strada vera e' type «street». */
          strada: (p.type === 'street' || (p.osm_key === 'highway' && p.type !== 'house')),
          lat: x.geometry.coordinates[1], lon: x.geometry.coordinates[0]
        };
      });
    }).then(function (lista) {
      if (lista && lista.length) return lista;
      /* ---------- IL RIPIEGO CERCAVA IN TUTTA ITALIA ---------- 08/12/2026
         «SOPRATTUTTO DEVE RICONOSCERE GLI INDIRIZZI CHE UN CIECO GLI DA
         E LO DEVE GUIDARE» (Vince).
         Provato a Taranto, in Viale Virgilio, con l'app vera in linea.
         Photon oggi risponde in 27 secondi: il limite e' 8, quindi scade
         sempre e risponde solo questo ripiego. E il ripiego chiedeva il
         nome nudo, senza dire da dove: per cinque vie vere di Taranto
         tornava il primo omonimo d'Italia —
           via di palma        -> Casandrino (Napoli)   256 km
           via dante           -> Milano                858 km
           corso umberto primo -> Montesilvano          340 km
           viale virgilio      -> Napoli, Posillipo     259 km
           via lago trasimeno  -> Mira (Venezia)        690 km
         Nessuno entro 30 km, e giustamente parti/guida.js li buttava
         tutti: «Questo indirizzo non l'ho trovato». Il commento qui
         diceva «senza riquadro se e' stata detta un'altra citta'», ma il
         riquadro non c'era mai stato.
         Adesso si chiede DUE volte: prima qui attorno (riquadro di circa
         trenta chilometri, bounded=1), e solo se qui attorno non c'e'
         niente si chiede all'Italia intera — che e' il caso di «via
         Gioberti, Latina» detto da Taranto. La regola del comune resta
         dov'era, in parti/guida.js. */
      var BORDO = 0.35;                       // gradi: ~39 km in alto, ~30 di lato
      /* addressdetails=1: il comune, la provincia e la regione in chiaro.
         Senza, i pezzi del display_name si contavano a posizione —
         «Taranto Di Palma, Via Federico Di Palma, Tre Carrare, Borgo
         Umbertino, Taranto, Puglia» metteva LA VIA al posto del comune,
         e parti/guida.js si trovava un candidato che «abita» in «Via
         Federico Di Palma». Da li' «SCELTA: nessun candidato in
         «palma»», e l'indirizzo dato per non trovato. */
      var base = 'https://nominatim.openstreetmap.org/search?format=json&limit=8' +
                 '&addressdetails=1&accept-language=it&q=';
      var riquadro = '&viewbox=' + (qui.lon - BORDO) + ',' + (qui.lat - BORDO) +
                     ',' + (qui.lon + BORDO) + ',' + (qui.lat + BORDO) + '&bounded=1';
      return json(base + encodeURIComponent(testo) + riquadro).then(function (vicino) {
        if (vicino && vicino.length) {
          diario('INDIRIZZO: ' + vicino.length + ' qui attorno (Nominatim col riquadro)');
          return vicino;
        }
        diario('INDIRIZZO: niente qui attorno, cerco in tutta Italia');
        return json(base + encodeURIComponent(testo));
      }).then(function (j) {
        var TIPI_DI_STRADA = ['residential', 'pedestrian', 'living_street', 'unclassified',
                              'tertiary', 'secondary', 'primary', 'trunk', 'footway',
                              'path', 'track', 'service', 'street'];
        var lista = (j || []).map(function (r) {
          var a = r.address || {};
          var eStrada = (a.road && r.name === a.road) ||
                        (r.class === 'highway' && TIPI_DI_STRADA.indexOf(r.type) >= 0);
          var pezzi = String(r.display_name || '').split(',').map(function (x) { return x.trim(); });
          return {
            nome: r.name || pezzi[0] || '',
            citta: a.city || a.town || a.village || a.municipality || '',
            frazione: a.suburb || a.quarter || a.city_district || a.neighbourhood || a.hamlet || '',
            provincia: a.county || '', regione: a.state || '',
            strada: !!eStrada,
            lat: parseFloat(r.lat), lon: parseFloat(r.lon)
          };
        });
        /* ---------- LA VIA C'E', MA NON FRA I RISULTATI ---------- 08/12/2026
           Chiesto «via di palma» da Viale Virgilio, Nominatim torna TRE
           cose e nessuna e' una strada: la fermata «Taranto Di Palma», il
           bar «Palma D'oro» e l'autosalone «Palma Auto» di Ostuni. La via
           vera si chiama «Via Federico Di Palma», e chi parla non dice il
           nome di battesimo. Ma il `road` dei primi due E' «Via Federico
           Di Palma», e il loro punto sta su quella via.
           Allora da ogni risultato che NON e' una strada si tira fuori
           anche la sua strada, una volta per nome. Chi ha chiesto una via
           la ottiene, e soloLeStrade() in parti/guida.js preferisce quelle
           ai negozi — che era la correzione del 3/12. */
        var viste = {};
        lista.forEach(function (c) { if (c.strada) viste[(c.nome || '').toLowerCase()] = 1; });
        (j || []).forEach(function (r) {
          var a = r.address || {};
          if (!a.road) return;
          var k = a.road.toLowerCase();
          if (viste[k]) return;
          viste[k] = 1;
          lista.push({
            nome: a.road,
            citta: a.city || a.town || a.village || a.municipality || '',
            frazione: a.suburb || a.quarter || a.city_district || a.neighbourhood || a.hamlet || '',
            provincia: a.county || '', regione: a.state || '',
            strada: true, daUnPosto: true,
            lat: parseFloat(r.lat), lon: parseFloat(r.lon)
          });
        });
        diario('INDIRIZZO: ' + lista.length + ' candidati (' +
               lista.filter(function (c) { return c.strada; }).length + ' strade)');
        return lista;
      });
    });
  }

  /* cercaServizio(): la farmacia, il commissariato, il bagno — prima fra
     quello che la mappa ci ha già dato, poi chiedendo per etichetta.
     Si cerca PER ETICHETTA e non per parola: cercando «farmacia» a Milano
     rispondeva a 6,6 km avendone una a 212 metri. */
  var ETICHETTE = {
    farmacia: 'amenity=pharmacy', commissariato: 'amenity=police',
    'pronto soccorso': 'amenity=hospital', fermata: 'highway=bus_stop',
    supermercato: 'shop=supermarket', bagno: 'amenity=toilets',
    bancomat: 'amenity=atm', 'ufficio postale': 'amenity=post_office',
    bar: 'amenity=cafe', ristorante: 'amenity=restaurant',
    /* LA METRO E LA STAZIONE — 05/11/2026. app.js le riconosceva dal 21/10
       («portami alla metro»), ma qui non c'erano: la ricerca tornava vuota
       e l'app diceva «non l'ho trovato». Per la metro si cerca l'INGRESSO,
       che e' dove si entra davvero; provato a Roma, Colosseo: Colosseo,
       Porta Metronia, Vittorio Emanuele, Repubblica, Barberini. */
    metropolitana: 'railway=subway_entrance', stazione: 'railway=station'
  };
  function cercaServizio(tipo, qui) {
    var e = ETICHETTE[tipo];
    if (!e) return Promise.resolve([]);
    var d = 0.014;
    var box = (qui.lon - d) + ',' + (qui.lat + d) + ',' + (qui.lon + d) + ',' + (qui.lat - d);
    var u = 'https://nominatim.openstreetmap.org/search?format=json&limit=10&accept-language=it' +
            '&q=' + encodeURIComponent('[' + e + ']') + '&viewbox=' + box + '&bounded=1';
    return json(u).then(function (j) {
      return (j || []).map(function (r) {
        var pezzi = String(r.display_name || '').split(',').map(function (x) { return x.trim(); });
        return { nome: pezzi[0] || tipo, citta: pezzi[2] || '', frazione: '', provincia: '', regione: '',
                 lat: parseFloat(r.lat), lon: parseFloat(r.lon) };
      });
    });
  }

  /* ---------- I CIVICI DI UNA VIA ---------- 17/12/2026
     Vince: «il 5 non c'e', posso portarti al 7 o al 12?».
     Photon il civico non ce l'ha: chiesto «via vincenzo gioberti
     latina» torna quattro strade (Latina, Cisterna, Aprilia, Fondi) e
     zero numeri. I numeri stanno in OpenStreetMap, sui nodi
     `addr:housenumber` con `addr:street`. Questa li raccoglie per UNA
     via, intorno al punto che il cercatore ha dato.
     Se la via non ne ha nessuno torna [] — ed e' il caso di Via
     Vincenzo Gioberti a Latina, dove infatti l'app dice gia' «la mappa
     non ha i numeri civici, ti porto a meta' strada». */
  function civiciDellaVia(nomeVia, lat, lon) {
    var pulito = pulisci(nomeVia).split(',')[0];
    var k = 'civici|' + pulito + '|' + chiave(lat, lon, 3);
    memoria.civici = memoria.civici || {};
    if (memoria.civici[k] && ora() - memoria.civici[k].quando < 600000) {
      return Promise.resolve(memoria.civici[k].valore);
    }
    /* un riquadro piu' largo di quello dei servizi: una via e' lunga */
    var dla = 0.0045, dlo = 0.0060 / Math.cos(lat * Math.PI / 180);
    var bb = (lon - dlo) + ',' + (lat - dla) + ',' + (lon + dlo) + ',' + (lat + dla);
    return conTempo(prendi('https://api.openstreetmap.org/api/0.6/map?bbox=' + bb))
      .then(function (xml) {
        var fuori = [];
        if (!xml || !leggiXML) return fuori;
        var doc;
        try { doc = leggiXML(xml); } catch (e) { return fuori; }
        var nodi = doc.getElementsByTagName('node');
        for (var i = 0; i < nodi.length; i++) {
          var nd = nodi[i], t = {};
          var tg = nd.getElementsByTagName('tag');
          for (var j = 0; j < tg.length; j++) t[tg[j].getAttribute('k')] = tg[j].getAttribute('v');
          if (!t['addr:housenumber'] || !t['addr:street']) continue;
          if (pulisci(t['addr:street']) !== pulito) continue;
          var num = parseInt(String(t['addr:housenumber']).replace(/[^0-9].*$/, ''), 10);
          if (!(num > 0)) continue;
          fuori.push({ n: num, scritto: t['addr:housenumber'],
                       lat: parseFloat(nd.getAttribute('lat')),
                       lon: parseFloat(nd.getAttribute('lon')) });
        }
        fuori.sort(function (a, b) { return a.n - b.n; });
        memoria.civici[k] = { quando: ora(), valore: fuori };
        return fuori;
      })
      .catch(function () { return []; });
  }

  return {
    strada: strada, servizi: servizi, luoghi: luoghi, percorso: percorso,
    cercaIndirizzo: cercaIndirizzo, cercaServizio: cercaServizio,
    civiciDellaVia: civiciDellaVia,
    schedaDelPaese: function () { return cittaScheda; },
    // per le prove
    amministrativa: amministrativa, pulisci: pulisci, decodi: decodi
  };
}

if (typeof module !== 'undefined' && module.exports) module.exports = Intorno;
if (typeof window !== 'undefined') window.Intorno = Intorno;
