/* Chantis Finanzen – Oberfläche. Alle Daten lokal (localStorage), kein Konto. */
(function () {
  'use strict';
  var L = window.FinanzLogik;
  var SCHLUESSEL = 'chantis-finanzen-v1';

  /* App-Version: einzige Pflegestelle für die Versionsnummer. Muss zur
     Cache-Version in sw.js passen (chantis-finanzen-v12 ↔ Anzeige
     „App-Version: 12“ in den Einstellungen, Element #ein-version). */
  var APP_VERSION = 12;

  var stand = laden();

  /* Einmalige Umstellung (20.12.2026): Dunkelmodus wird Standard.
     Eine bereits gespeicherte Design-Einstellung wird genau einmal auf
     „dunkel" gesetzt (Merker im Stand). Danach bleibt die Auswahl in den
     Einstellungen frei veränderbar. */
  if (stand.designDunkelMigration !== true) {
    stand.design = 'dunkel';
    stand.designDunkelMigration = true;
  }

  /* Einmalige Bereinigung (20.12.2026): Früher wurden Fixkosten-Buchungen schon
     beim Anlegen gebucht, auch wenn ihr Tag im Monat noch in der Zukunft lag.
     Solche noch nicht fälligen Auto-Buchungen werden einmalig entfernt – der
     Termin bleibt als „kommt noch“ bestehen und wird erst am Fälligkeitstag
     gebucht. Manuelle Buchungen und die Übersprungen-Liste bleiben unberührt. */
  if (stand.fixZukunftBereinigung !== true) {
    L.bereinigeZukuenftigeFixBuchungen(stand);
    stand.fixZukunftBereinigung = true;
  }

  /* Einmalige Reparatur (v11, 20.12.2026): Übersprungen-Einträge für den
     laufenden und zukünftige Monate werden entfernt. Sie stammen aus der
     Zeit vor v7, als zukünftige Fix-Termine vorab als Buchung erzeugt
     wurden – wer so eine noch nicht fällige Buchung löschte, entfernte
     damit unwissentlich den Termin für den ganzen Monat aus der Übersicht
     (belegter Fall: „Grundsicherung" der Freundin fehlte trotz Eintrag in
     der Fixkosten-Liste). Einträge vergangener Monate bleiben bestehen. */
  if (stand.uebersprungenReparaturV11 !== true) {
    L.repariereUebersprungen(stand);
    stand.uebersprungenReparaturV11 = true;
  }

  var ui = {
    ansicht: 'uebersicht',
    buchungenMonat: L.aktuellesMonat(),
    auswertungModus: 'monat',
    auswertungMonat: L.aktuellesMonat(),
    auswertungJahr: String(new Date().getFullYear())
  };
  var formular = { buchungId: null, art: 'ausgabe', kategorieId: null };
  var fixFormular = { fixId: null, art: 'ausgabe', kategorieId: null };
  var katFormular = { art: 'ausgabe', id: null };
  var frageAktion = null;

  function laden() {
    try {
      var roh = localStorage.getItem(SCHLUESSEL);
      if (roh) {
        var daten = L.importJSON(roh);
        return daten;
      }
    } catch (e) { /* defekte Daten -> Neustart mit leerem Stand */ }
    return L.neuerStand();
  }

  function speichern() {
    localStorage.setItem(SCHLUESSEL, L.exportJSON(stand));
  }

  function el(id) { return document.getElementById(id); }

  /* Null-sicher: Fehlt ein Element in einer veralteten App-Hülle (gemischter
     Stand aus dem Zwischenspeicher, z. B. index.html vor v4 ohne die vierte
     Anzeige „Noch abgebucht“), darf das Setzen eines Werts nichts abbrechen –
     sonst lief z. B. die ganze Übersichts-Karte leer (Fehlerfall v8). */
  function text(id, wert) {
    var e = el(id);
    if (e) { e.textContent = wert; }
  }

  function betragMitVorzeichen(b) {
    return (b.art === 'einnahme' ? '+' : '−') + ' ' + L.centZuText(b.betragCent);
  }

  /* ---------- Navigation ---------- */
  var ANSICHTEN = ['uebersicht', 'buchungen', 'fixkosten', 'auswertung', 'einstellungen'];

  function zeigeAnsicht(name) {
    ui.ansicht = name;
    ANSICHTEN.forEach(function (a) {
      el('ansicht-' + a).classList.toggle('versteckt', a !== name);
    });
    document.querySelectorAll('.fussnav-knopf').forEach(function (k) {
      k.classList.toggle('aktiv', k.getAttribute('data-ansicht') === name);
    });
    zeichne();
    window.scrollTo(0, 0);
  }

  document.querySelectorAll('.fussnav-knopf').forEach(function (k) {
    k.addEventListener('click', function () { zeigeAnsicht(k.getAttribute('data-ansicht')); });
  });

  function zeichne() {
    if (ui.ansicht === 'uebersicht') { zeichneUebersicht(); }
    if (ui.ansicht === 'buchungen') { zeichneBuchungen(); }
    if (ui.ansicht === 'fixkosten') { zeichneFixkosten(); }
    if (ui.ansicht === 'auswertung') { zeichneAuswertung(); }
    if (ui.ansicht === 'einstellungen') { zeichneEinstellungen(); }
  }

  /* ---------- Übersicht ---------- */
  function zeichneUebersicht() {
    var monat = L.aktuellesMonat();
    var s = L.summeMonat(stand, monat);
    text('ue-monat', L.monatAnzeigen(monat));
    text('ue-einnahmen', L.centZuText(s.einnahmen));
    text('ue-ausgaben', L.centZuText(s.ausgaben));
    var saldoEl = el('ue-saldo');
    if (saldoEl) {
      saldoEl.textContent = L.centZuText(s.saldo);
      saldoEl.className = 'zahl-wert ' + (s.saldo >= 0 ? 'einnahme' : 'ausgabe');
    }
    text('ue-kontostand', L.centZuText(L.kontostand(stand)));

    var ziel = L.sparzielFortschritt(stand);
    var zielKarte = el('ue-sparziel-karte');
    if (zielKarte) {
      zielKarte.classList.toggle('versteckt', !ziel);
      if (ziel) {
        text('ue-sparziel-name', ziel.name);
        var zielBalken = el('ue-sparziel-balken');
        if (zielBalken) { zielBalken.style.width = ziel.prozent + '%'; }
        text('ue-sparziel-text', L.centZuText(ziel.gespartCent) + ' von ' + L.centZuText(ziel.zielCent) + ' (' + ziel.prozent + ' %)');
      }
    }

    var liste = el('ue-fix-liste');
    liste.innerHTML = '';
    var heute = L.heuteStr();
    var kommend = L.kommendeFixkostenImMonat(stand, monat, heute);
    /* Zukünftige Termine stehen nur einmal in der Liste – als „kommt noch“,
       auch wenn ihre Buchung schon angelegt ist. */
    var kommendSchluessel = {};
    kommend.forEach(function (f) { kommendSchluessel[f.fixId + '|' + f.datum] = true; });
    var gebucht = stand.buchungen.filter(function (b) {
      return b.fixId && L.monatVonDatum(b.datum) === monat && !kommendSchluessel[b.fixId + '|' + b.datum];
    }).sort(function (a, b) { return a.datum < b.datum ? -1 : 1; });
    text('ue-noch-fix', L.centZuText(L.fixkostenNochAbgebuchtCent(stand, monat, heute)));
    if (!gebucht.length && !kommend.length) {
      liste.innerHTML = '<p class="hinweis">Keine Fixkosten eingetragen. Fixkosten legst du im Bereich „Fixkosten“ an.</p>';
      return;
    }
    gebucht.forEach(function (b) {
      liste.appendChild(fixZeile(
        L.datumAnzeigen(b.datum) + ' · ' + L.kategorieName(stand, b.art, b.kategorieId) + (b.notiz ? ' · ' + b.notiz : ''),
        betragMitVorzeichen(b), b.art, 'gebucht'));
    });
    kommend.forEach(function (f) {
      liste.appendChild(fixZeile(
        L.datumAnzeigen(f.datum) + ' · ' + L.kategorieName(stand, f.art, f.kategorieId) + (f.notiz ? ' · ' + f.notiz : ''),
        (f.art === 'einnahme' ? '+' : '−') + ' ' + L.centZuText(f.betragCent), f.art, 'kommt noch'));
    });
  }

  function fixZeile(beschriftung, betrag, art, status) {
    var zeile = document.createElement('div');
    zeile.className = 'listen-zeile';
    var links = document.createElement('span');
    links.className = 'listen-text';
    links.textContent = beschriftung;
    var statusEl = document.createElement('span');
    statusEl.className = 'listen-status';
    statusEl.textContent = status;
    links.appendChild(document.createElement('br'));
    links.appendChild(statusEl);
    var rechts = document.createElement('span');
    rechts.className = 'listen-betrag ' + art;
    rechts.textContent = betrag;
    zeile.appendChild(links);
    zeile.appendChild(rechts);
    return zeile;
  }

  /* ---------- Buchungen ---------- */
  function zeichneBuchungen() {
    text('bu-monat', L.monatAnzeigen(ui.buchungenMonat));
    var s = L.summeMonat(stand, ui.buchungenMonat);
    text('bu-summen', 'Einnahmen: ' + L.centZuText(s.einnahmen) + ' · Ausgaben: ' + L.centZuText(s.ausgaben) + ' · Übrig: ' + L.centZuText(s.saldo));
    el('bu-zukunft').classList.toggle('versteckt', L.monatVergleich(ui.buchungenMonat, L.aktuellesMonat()) <= 0);
    var liste = el('bu-liste');
    liste.innerHTML = '';
    var buchungen = L.buchungenImMonat(stand, ui.buchungenMonat);
    if (!buchungen.length) {
      liste.innerHTML = '<p class="hinweis">Keine Buchungen in diesem Monat. Mit „+ Buchung“ trägst du die erste ein.</p>';
      return;
    }
    buchungen.forEach(function (b) {
      var knopf = document.createElement('button');
      knopf.type = 'button';
      knopf.className = 'listen-zeile listen-knopf';
      var links = document.createElement('span');
      links.className = 'listen-text';
      var titel = document.createElement('span');
      titel.textContent = L.kategorieName(stand, b.art, b.kategorieId) + (b.fixId ? ' · Fix' : '');
      var unter = document.createElement('span');
      unter.className = 'listen-status';
      unter.textContent = L.datumAnzeigen(b.datum) + (b.notiz ? ' · ' + b.notiz : '');
      links.appendChild(titel);
      links.appendChild(document.createElement('br'));
      links.appendChild(unter);
      var rechts = document.createElement('span');
      rechts.className = 'listen-betrag ' + b.art;
      rechts.textContent = betragMitVorzeichen(b);
      knopf.appendChild(links);
      knopf.appendChild(rechts);
      knopf.addEventListener('click', function () { oeffneBuchung(b.id); });
      liste.appendChild(knopf);
    });
  }

  el('bu-zurueck').addEventListener('click', function () { ui.buchungenMonat = L.monatAdd(ui.buchungenMonat, -1); zeichneBuchungen(); });
  el('bu-vor').addEventListener('click', function () { ui.buchungenMonat = L.monatAdd(ui.buchungenMonat, 1); zeichneBuchungen(); });
  el('bu-heute').addEventListener('click', function () { ui.buchungenMonat = L.aktuellesMonat(); zeichneBuchungen(); });
  el('bu-neu').addEventListener('click', function () { oeffneBuchung(null); });

  /* ---------- Buchungs-Formular ---------- */
  function katRaster(containerId, art, gewaehlt, beiWahl) {
    var raster = el(containerId);
    raster.innerHTML = '';
    stand.kategorien[art].forEach(function (k) {
      var knopf = document.createElement('button');
      knopf.type = 'button';
      knopf.className = 'kat-knopf' + (k.id === gewaehlt ? ' aktiv' : '');
      knopf.textContent = k.name;
      knopf.setAttribute('data-kat', k.id);
      knopf.addEventListener('click', function () { beiWahl(k.id); });
      raster.appendChild(knopf);
    });
  }

  function setzeArt(art) {
    formular.art = art;
    el('b-art-ausgabe').classList.toggle('aktiv', art === 'ausgabe');
    el('b-art-einnahme').classList.toggle('aktiv', art === 'einnahme');
    var liste = stand.kategorien[art];
    if (!liste.some(function (k) { return k.id === formular.kategorieId; })) {
      formular.kategorieId = liste.length ? liste[0].id : null;
    }
    var malen = function () {
      katRaster('b-kategorien', formular.art, formular.kategorieId, function (id) {
        formular.kategorieId = id;
        malen();
      });
    };
    malen();
  }

  function oeffneBuchung(id) {
    formular.buchungId = id;
    el('b-fehler').classList.add('versteckt');
    var b = null;
    if (id) {
      b = stand.buchungen.filter(function (x) { return x.id === id; })[0] || null;
    }
    text('buchung-titel', b ? 'Buchung bearbeiten' : 'Neue Buchung');
    el('b-loeschen').classList.toggle('versteckt', !b);
    formular.kategorieId = b ? b.kategorieId : null;
    setzeArt(b ? b.art : 'ausgabe');
    el('b-betrag').value = b ? L.centZuEingabe(b.betragCent) : '';
    el('b-datum').value = b ? b.datum : L.heuteStr();
    el('b-notiz').value = b ? (b.notiz || '') : '';
    el('blatt-buchung').classList.remove('versteckt');
  }

  el('b-art-ausgabe').addEventListener('click', function () { setzeArt('ausgabe'); });
  el('b-art-einnahme').addEventListener('click', function () { setzeArt('einnahme'); });
  el('b-abbrechen').addEventListener('click', function () { el('blatt-buchung').classList.add('versteckt'); });

  el('b-speichern').addEventListener('click', function () {
    var cent = L.betragZuCent(el('b-betrag').value);
    var datum = el('b-datum').value;
    var fehler = el('b-fehler');
    if (cent === null || cent <= 0) {
      fehler.textContent = 'Bitte einen Betrag über 0 € eingeben.';
      fehler.classList.remove('versteckt');
      return;
    }
    if (!formular.kategorieId) {
      fehler.textContent = 'Bitte eine Kategorie antippen.';
      fehler.classList.remove('versteckt');
      return;
    }
    if (!datum) {
      fehler.textContent = 'Bitte ein Datum wählen.';
      fehler.classList.remove('versteckt');
      return;
    }
    if (formular.buchungId) {
      stand.buchungen.forEach(function (b) {
        if (b.id === formular.buchungId) {
          b.art = formular.art; b.betragCent = cent; b.kategorieId = formular.kategorieId;
          b.datum = datum; b.notiz = el('b-notiz').value.trim();
        }
      });
    } else {
      stand.buchungen.push({
        id: L.idNeu('b'), art: formular.art, betragCent: cent,
        kategorieId: formular.kategorieId, datum: datum,
        notiz: el('b-notiz').value.trim(), fixId: null
      });
    }
    ui.buchungenMonat = L.monatVonDatum(datum);
    speichern();
    el('blatt-buchung').classList.add('versteckt');
    zeichne();
  });

  el('b-loeschen').addEventListener('click', function () {
    var id = formular.buchungId;
    el('blatt-buchung').classList.add('versteckt');
    frage('Buchung wirklich löschen?', 'Die Buchung wird endgültig entfernt.', function () {
      L.loescheBuchung(stand, id);
      speichern();
      zeichne();
    });
  });

  /* ---------- Fixkosten ---------- */
  var FIX_FILTER_WERTE = ['alle', 'ausgabe', 'einnahme'];

  /* Die Filter-Knöpfe gibt es erst seit v5. Fehlen sie in einer veralteten
     App-Hülle (gemischter Stand aus dem Zwischenspeicher: alte index.html,
     neues app.js), darf das die Ansicht nicht lahmlegen: Knopf-Zugriffe
     laufen deshalb über diese sicheren Helfer, und die Liste wird dann
     einfach mit dem Filter „Alle“ gezeichnet. */
  function filterKnopfMarkieren(id, aktiv) {
    var knopf = el(id);
    if (knopf) { knopf.classList.toggle('aktiv', aktiv); }
  }
  function filterKnopfKlick(id, wert) {
    var knopf = el(id);
    if (knopf) { knopf.addEventListener('click', function () { setzeFixFilter(wert); }); }
  }

  function aktuellerFixFilter() {
    return FIX_FILTER_WERTE.indexOf(stand.fixFilter) >= 0 ? stand.fixFilter : 'alle';
  }

  function fixAnzeigeName(fix) {
    return fix.notiz ? fix.notiz : L.kategorieName(stand, fix.art, fix.kategorieId);
  }

  function zeichneFixkosten() {
    var filter = aktuellerFixFilter();
    /* Ohne Filter-Knöpfe (veraltete Hülle) gibt es kein Umschalten –
       dann immer alle Einträge zeigen statt einer gefilterten Auswahl. */
    if (!el('fix-filter-alle')) { filter = 'alle'; }
    filterKnopfMarkieren('fix-filter-alle', filter === 'alle');
    filterKnopfMarkieren('fix-filter-ausgaben', filter === 'ausgabe');
    filterKnopfMarkieren('fix-filter-einnahmen', filter === 'einnahme');
    var summen = L.fixkostenMonatssummen({
      fixkosten: stand.fixkosten.filter(function (fix) { return filter === 'alle' || fix.art === filter; })
    });
    if (filter === 'ausgabe') {
      text('fix-summen', 'Pro Monat: Ausgaben ' + L.centZuText(summen.ausgaben));
    } else if (filter === 'einnahme') {
      text('fix-summen', 'Pro Monat: Einnahmen ' + L.centZuText(summen.einnahmen));
    } else {
      text('fix-summen', 'Pro Monat: Ausgaben ' + L.centZuText(summen.ausgaben) + ' · Einnahmen ' + L.centZuText(summen.einnahmen));
    }
    var liste = el('fix-liste');
    liste.innerHTML = '';
    if (!stand.fixkosten.length) {
      liste.innerHTML = '<p class="hinweis">Noch keine Fixkosten eingetragen. Mit „+ Fixkosten“ legst du z. B. Miete oder Handyvertrag an.</p>';
      return;
    }
    var sichtbar = stand.fixkosten.filter(function (fix) { return filter === 'alle' || fix.art === filter; });
    if (!sichtbar.length) {
      liste.innerHTML = '<p class="hinweis">' + (filter === 'ausgabe'
        ? 'Keine Ausgaben bei den Fixkosten eingetragen. Mit dem Filter „Alle“ siehst du alle Fixkosten.'
        : 'Keine Einnahmen bei den Fixkosten eingetragen. Mit dem Filter „Alle“ siehst du alle Fixkosten.') + '</p>';
      return;
    }
    /* Feste Sortierung: Tag im Monat, dann Name – in jeder Filter-Ansicht gleich */
    var sortiert = sichtbar.slice().sort(function (a, b) {
      if (a.tag !== b.tag) { return a.tag - b.tag; }
      var na = fixAnzeigeName(a), nb = fixAnzeigeName(b);
      return na < nb ? -1 : (na > nb ? 1 : 0);
    });
    sortiert.forEach(function (fix) {
      var knopf = document.createElement('button');
      knopf.type = 'button';
      knopf.className = 'listen-zeile listen-knopf';
      var links = document.createElement('span');
      links.className = 'listen-text';
      var titel = document.createElement('span');
      titel.textContent = (fix.notiz ? fix.notiz + ' · ' : '') + L.kategorieName(stand, fix.art, fix.kategorieId);
      var unter = document.createElement('span');
      unter.className = 'listen-status';
      unter.textContent = 'Jeden Monat am ' + fix.tag + '. · ab ' + L.monatAnzeigen(fix.startMonat) +
        (fix.endeMonat ? ' · bis ' + L.monatAnzeigen(fix.endeMonat) : ' · ohne Ende') +
        (fix.schlussrateCent ? ' · Schlussrate: ' + L.centZuText(fix.schlussrateCent) + ' (letzter Monat)' : '') +
        (fix.aktiv ? '' : ' · pausiert');
      links.appendChild(titel);
      links.appendChild(document.createElement('br'));
      links.appendChild(unter);
      var rechts = document.createElement('span');
      rechts.className = 'listen-betrag ' + fix.art;
      rechts.textContent = (fix.art === 'einnahme' ? '+' : '−') + ' ' + L.centZuText(fix.betragCent);
      knopf.appendChild(links);
      knopf.appendChild(rechts);
      knopf.addEventListener('click', function () { oeffneFix(fix.id); });
      liste.appendChild(knopf);
    });
  }

  el('fix-neu').addEventListener('click', function () { oeffneFix(null); });

  function setzeFixFilter(wert) {
    stand.fixFilter = wert;
    speichern();
    zeichneFixkosten();
  }
  filterKnopfKlick('fix-filter-alle', 'alle');
  filterKnopfKlick('fix-filter-ausgaben', 'ausgabe');
  filterKnopfKlick('fix-filter-einnahmen', 'einnahme');

  function setzeFixArt(art) {
    fixFormular.art = art;
    el('f-art-ausgabe').classList.toggle('aktiv', art === 'ausgabe');
    el('f-art-einnahme').classList.toggle('aktiv', art === 'einnahme');
    var liste = stand.kategorien[art];
    if (!liste.some(function (k) { return k.id === fixFormular.kategorieId; })) {
      fixFormular.kategorieId = liste.length ? liste[0].id : null;
    }
    var malen = function () {
      katRaster('f-kategorien', fixFormular.art, fixFormular.kategorieId, function (id) {
        fixFormular.kategorieId = id;
        malen();
      });
    };
    malen();
  }

  function oeffneFix(id) {
    fixFormular.fixId = id;
    el('f-fehler').classList.add('versteckt');
    var fix = null;
    if (id) { fix = stand.fixkosten.filter(function (x) { return x.id === id; })[0] || null; }
    text('fix-titel', fix ? 'Fixkosten bearbeiten' : 'Neue Fixkosten');
    el('f-loeschen').classList.toggle('versteckt', !fix);
    fixFormular.kategorieId = fix ? fix.kategorieId : null;
    setzeFixArt(fix ? fix.art : 'ausgabe');
    el('f-betrag').value = fix ? L.centZuEingabe(fix.betragCent) : '';
    el('f-schlussrate').value = fix && fix.schlussrateCent ? L.centZuEingabe(fix.schlussrateCent) : '';
    el('f-tag').value = fix ? fix.tag : 1;
    el('f-start').value = fix ? fix.startMonat : L.aktuellesMonat();
    el('f-ende').value = fix && fix.endeMonat ? fix.endeMonat : '';
    el('f-notiz').value = fix ? (fix.notiz || '') : '';
    el('f-aktiv').checked = fix ? fix.aktiv : true;
    el('blatt-fix').classList.remove('versteckt');
  }

  el('f-art-ausgabe').addEventListener('click', function () { setzeFixArt('ausgabe'); });
  el('f-art-einnahme').addEventListener('click', function () { setzeFixArt('einnahme'); });
  el('f-abbrechen').addEventListener('click', function () { el('blatt-fix').classList.add('versteckt'); });

  el('f-speichern').addEventListener('click', function () {
    var cent = L.betragZuCent(el('f-betrag').value);
    var schlussrateText = el('f-schlussrate').value.trim();
    var schlussrate = schlussrateText ? L.betragZuCent(schlussrateText) : null;
    var tag = parseInt(el('f-tag').value, 10);
    var start = el('f-start').value;
    var ende = el('f-ende').value || null;
    var fehler = el('f-fehler');
    var meldung = null;
    if (cent === null || cent <= 0) { meldung = 'Bitte einen Betrag über 0 € eingeben.'; }
    else if (schlussrateText && (schlussrate === null || schlussrate <= 0)) { meldung = 'Bitte eine gültige Schlussrate über 0 € eingeben oder das Feld leer lassen.'; }
    else if (schlussrate !== null && !ende) { meldung = 'Die Schlussrate gilt für den letzten Monat – bitte auch den letzten Monat (Feld 7) eintragen.'; }
    else if (!fixFormular.kategorieId) { meldung = 'Bitte eine Kategorie antippen.'; }
    else if (!(tag >= 1 && tag <= 31)) { meldung = 'Bitte einen Tag zwischen 1 und 31 eingeben.'; }
    else if (!start) { meldung = 'Bitte den ersten Monat wählen.'; }
    else if (ende && L.monatVergleich(ende, start) < 0) { meldung = 'Der letzte Monat darf nicht vor dem ersten Monat liegen.'; }
    if (meldung) {
      fehler.textContent = meldung;
      fehler.classList.remove('versteckt');
      return;
    }
    var daten = {
      art: fixFormular.art, betragCent: cent, kategorieId: fixFormular.kategorieId,
      tag: tag, startMonat: start, endeMonat: ende, schlussrateCent: schlussrate,
      notiz: el('f-notiz').value.trim(), aktiv: el('f-aktiv').checked
    };
    if (fixFormular.fixId) {
      stand.fixkosten.forEach(function (f) {
        if (f.id === fixFormular.fixId) { Object.assign(f, daten); }
      });
    } else {
      daten.id = L.idNeu('f');
      stand.fixkosten.push(daten);
    }
    L.stelleFixkostenSicher(stand, L.aktuellesMonat());
    speichern();
    el('blatt-fix').classList.add('versteckt');
    zeichne();
  });

  el('f-loeschen').addEventListener('click', function () {
    var id = fixFormular.fixId;
    el('blatt-fix').classList.add('versteckt');
    frage('Fixkosten wirklich löschen?', 'Bereits eingetragene Buchungen bleiben bestehen. Es entstehen nur keine neuen mehr.', function () {
      stand.fixkosten = stand.fixkosten.filter(function (f) { return f.id !== id; });
      speichern();
      zeichne();
    });
  });

  /* ---------- Auswertung ---------- */
  function katBalken(containerId, eintraege, art) {
    var container = el(containerId);
    container.innerHTML = '';
    if (!eintraege.length) {
      container.innerHTML = '<p class="hinweis">Keine Buchungen in diesem Zeitraum.</p>';
      return;
    }
    var max = eintraege[0].cent;
    eintraege.forEach(function (e) {
      var zeile = document.createElement('div');
      zeile.className = 'kat-zeile';
      var kopf = document.createElement('div');
      kopf.className = 'kat-kopf';
      var name = document.createElement('span');
      name.textContent = e.name;
      var betrag = document.createElement('span');
      betrag.className = 'listen-betrag ' + art;
      betrag.textContent = L.centZuText(e.cent);
      kopf.appendChild(name);
      kopf.appendChild(betrag);
      var aussen = document.createElement('div');
      aussen.className = 'balken-aussen';
      var innen = document.createElement('div');
      innen.className = 'balken-innen ' + art;
      innen.style.width = Math.max(2, Math.round(e.cent / max * 100)) + '%';
      aussen.appendChild(innen);
      zeile.appendChild(kopf);
      zeile.appendChild(aussen);
      container.appendChild(zeile);
    });
  }

  function zeichneAuswertung() {
    var monatModus = ui.auswertungModus === 'monat';
    el('aw-modus-monat').classList.toggle('aktiv', monatModus);
    el('aw-modus-jahr').classList.toggle('aktiv', !monatModus);
    var zeitraum = monatModus ? ui.auswertungMonat : ui.auswertungJahr;
    text('aw-zeitraum', monatModus ? L.monatAnzeigen(zeitraum) : zeitraum);
    var s = monatModus ? L.summeMonat(stand, zeitraum) : L.summeJahr(stand, zeitraum);
    text('aw-summen', 'Einnahmen: ' + L.centZuText(s.einnahmen) + ' · Ausgaben: ' + L.centZuText(s.ausgaben) + ' · Übrig: ' + L.centZuText(s.saldo));
    katBalken('aw-kat-ausgaben', L.kategorienSummen(stand, zeitraum, 'ausgabe'), 'ausgabe');
    katBalken('aw-kat-einnahmen', L.kategorienSummen(stand, zeitraum, 'einnahme'), 'einnahme');

    var vergleich = L.monatsVergleich(stand, 12, L.aktuellesMonat());
    var container = el('aw-vergleich');
    container.innerHTML = '';
    var max = 0;
    vergleich.forEach(function (m) { max = Math.max(max, m.einnahmen, m.ausgaben); });
    vergleich.forEach(function (m) {
      var zeile = document.createElement('div');
      zeile.className = 'vergleich-zeile';
      var name = document.createElement('span');
      name.className = 'vergleich-name';
      var t = m.monat.split('-');
      name.textContent = t[1] + '/' + t[0].slice(2);
      zeile.appendChild(name);
      ['einnahmen', 'ausgaben'].forEach(function (schluessel) {
        var spur = document.createElement('div');
        spur.className = 'vergleich-spur';
        var balken = document.createElement('div');
        balken.className = 'vergleich-balken ' + (schluessel === 'einnahmen' ? 'einnahme' : 'ausgabe');
        balken.style.width = max > 0 ? Math.round(m[schluessel] / max * 100) + '%' : '0%';
        spur.appendChild(balken);
        var wert = document.createElement('span');
        wert.className = 'vergleich-wert';
        wert.textContent = m[schluessel] > 0 ? L.centZuText(m[schluessel], true) : '';
        spur.appendChild(wert);
        zeile.appendChild(spur);
      });
      container.appendChild(zeile);
    });
  }

  el('aw-modus-monat').addEventListener('click', function () { ui.auswertungModus = 'monat'; zeichneAuswertung(); });
  el('aw-modus-jahr').addEventListener('click', function () { ui.auswertungModus = 'jahr'; zeichneAuswertung(); });
  el('aw-zurueck').addEventListener('click', function () {
    if (ui.auswertungModus === 'monat') { ui.auswertungMonat = L.monatAdd(ui.auswertungMonat, -1); }
    else { ui.auswertungJahr = String(parseInt(ui.auswertungJahr, 10) - 1); }
    zeichneAuswertung();
  });
  el('aw-vor').addEventListener('click', function () {
    if (ui.auswertungModus === 'monat') { ui.auswertungMonat = L.monatAdd(ui.auswertungMonat, 1); }
    else { ui.auswertungJahr = String(parseInt(ui.auswertungJahr, 10) + 1); }
    zeichneAuswertung();
  });

  /* ---------- Einstellungen ---------- */
  function zeichneEinstellungen() {
    text('ein-version', String(APP_VERSION));
    el('ein-start-saldo').value = L.centZuEingabe(stand.startSaldoCent);
    el('ein-start-datum').value = stand.startDatum;
    el('ein-ziel-name').value = stand.sparziel ? stand.sparziel.name : '';
    el('ein-ziel-betrag').value = stand.sparziel ? L.centZuEingabe(stand.sparziel.zielCent) : '';
    el('ein-design-hell').classList.toggle('aktiv', stand.design !== 'dunkel');
    el('ein-design-dunkel').classList.toggle('aktiv', stand.design === 'dunkel');
    katVerwaltung('ein-kat-ausgaben', 'ausgabe');
    katVerwaltung('ein-kat-einnahmen', 'einnahme');
  }

  function katVerwaltung(containerId, art) {
    var container = el(containerId);
    container.innerHTML = '';
    stand.kategorien[art].forEach(function (k) {
      var zeile = document.createElement('div');
      zeile.className = 'listen-zeile';
      var name = document.createElement('span');
      name.className = 'listen-text';
      name.textContent = k.name;
      zeile.appendChild(name);
      var umbenennen = document.createElement('button');
      umbenennen.type = 'button';
      umbenennen.className = 'klein-knopf';
      umbenennen.textContent = 'Umbenennen';
      umbenennen.addEventListener('click', function () { oeffneKategorie(art, k.id); });
      zeile.appendChild(umbenennen);
      var loeschen = document.createElement('button');
      loeschen.type = 'button';
      loeschen.className = 'klein-knopf';
      loeschen.textContent = 'Löschen';
      loeschen.disabled = L.kategorieInBenutzung(stand, art, k.id);
      loeschen.title = loeschen.disabled ? 'Wird verwendet und kann nicht gelöscht werden.' : '';
      loeschen.addEventListener('click', function () {
        frage('Kategorie „' + k.name + '“ löschen?', 'Die Kategorie wird aus der Liste entfernt.', function () {
          stand.kategorien[art] = stand.kategorien[art].filter(function (x) { return x.id !== k.id; });
          speichern();
          zeichneEinstellungen();
        });
      });
      zeile.appendChild(loeschen);
      container.appendChild(zeile);
    });
  }

  function oeffneKategorie(art, id) {
    katFormular = { art: art, id: id };
    el('k-fehler').classList.add('versteckt');
    text('kat-titel', id ? 'Kategorie umbenennen' : 'Neue Kategorie');
    el('k-name').value = id ? L.kategorieName(stand, art, id) : '';
    el('blatt-kategorie').classList.remove('versteckt');
  }

  el('ein-kat-neu-ausgabe').addEventListener('click', function () { oeffneKategorie('ausgabe', null); });
  el('ein-kat-neu-einnahme').addEventListener('click', function () { oeffneKategorie('einnahme', null); });
  el('k-abbrechen').addEventListener('click', function () { el('blatt-kategorie').classList.add('versteckt'); });
  el('k-speichern').addEventListener('click', function () {
    var name = el('k-name').value.trim();
    var fehler = el('k-fehler');
    if (!name) {
      fehler.textContent = 'Bitte einen Namen eingeben.';
      fehler.classList.remove('versteckt');
      return;
    }
    if (katFormular.id) {
      stand.kategorien[katFormular.art].forEach(function (k) {
        if (k.id === katFormular.id) { k.name = name; }
      });
    } else {
      stand.kategorien[katFormular.art].push({ id: L.idNeu('kat'), name: name });
    }
    speichern();
    el('blatt-kategorie').classList.add('versteckt');
    zeichneEinstellungen();
  });

  el('ein-start-speichern').addEventListener('click', function () {
    var cent = L.betragZuCent(el('ein-start-saldo').value);
    if (cent === null) {
      meldung('Bitte einen gültigen Start-Kontostand eingeben.');
      return;
    }
    stand.startSaldoCent = cent;
    if (el('ein-start-datum').value) { stand.startDatum = el('ein-start-datum').value; }
    speichern();
    meldung('Startwerte gespeichert.');
  });

  el('ein-ziel-speichern').addEventListener('click', function () {
    var cent = L.betragZuCent(el('ein-ziel-betrag').value);
    var name = el('ein-ziel-name').value.trim();
    if (!name || cent === null || cent <= 0) {
      meldung('Bitte Name und einen Zielbetrag über 0 € eingeben.');
      return;
    }
    stand.sparziel = { name: name, zielCent: cent };
    speichern();
    meldung('Sparziel gespeichert.');
  });

  el('ein-ziel-loeschen').addEventListener('click', function () {
    stand.sparziel = null;
    speichern();
    zeichneEinstellungen();
    meldung('Sparziel entfernt.');
  });

  function setzeDesign(design) {
    stand.design = design;
    document.documentElement.setAttribute('data-theme', design === 'dunkel' ? 'dunkel' : 'hell');
    speichern();
    zeichneEinstellungen();
  }
  el('ein-design-hell').addEventListener('click', function () { setzeDesign('hell'); });
  el('ein-design-dunkel').addEventListener('click', function () { setzeDesign('dunkel'); });

  function meldung(textWert) { text('ein-meldung', textWert); }

  el('ein-export').addEventListener('click', function () {
    var blob = new Blob([L.exportJSON(stand)], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'chantis-finanzen-' + L.heuteStr() + '.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    meldung('Datei wurde heruntergeladen.');
  });

  el('ein-import-datei').addEventListener('change', function (ereignis) {
    var datei = ereignis.target.files && ereignis.target.files[0];
    if (!datei) { return; }
    var leser = new FileReader();
    leser.onload = function () {
      try {
        stand = L.importJSON(String(leser.result));
        if (stand.fixZukunftBereinigung !== true) {
          L.bereinigeZukuenftigeFixBuchungen(stand);
          stand.fixZukunftBereinigung = true;
        }
        if (stand.uebersprungenReparaturV11 !== true) {
          L.repariereUebersprungen(stand);
          stand.uebersprungenReparaturV11 = true;
        }
        L.stelleFixkostenSicher(stand, L.aktuellesMonat());
        document.documentElement.setAttribute('data-theme', stand.design === 'dunkel' ? 'dunkel' : 'hell');
        speichern();
        ui.buchungenMonat = L.aktuellesMonat();
        zeichne();
        meldung('Daten wurden geladen.');
      } catch (fehler) {
        meldung('Import nicht möglich: ' + fehler.message);
      }
      ereignis.target.value = '';
    };
    leser.readAsText(datei);
  });

  el('ein-alles-loeschen').addEventListener('click', function () {
    frage('Alle Daten wirklich löschen?', 'Alle Buchungen, Fixkosten und Einstellungen werden entfernt. Das kann nicht rückgängig gemacht werden.', function () {
      frage('Wirklich alles löschen?', 'Letzte Rückfrage: Danach ist die App leer wie am ersten Tag.', function () {
        stand = L.neuerStand();
        speichern();
        document.documentElement.setAttribute('data-theme', 'dunkel');
        ui.buchungenMonat = L.aktuellesMonat();
        zeigeAnsicht('uebersicht');
      });
    });
  });

  /* ---------- Rückfrage ---------- */
  function frage(titel, detail, aktion) {
    text('frage-text', titel);
    text('frage-detail', detail);
    frageAktion = aktion;
    el('blatt-frage').classList.remove('versteckt');
  }
  el('frage-nein').addEventListener('click', function () {
    frageAktion = null;
    el('blatt-frage').classList.add('versteckt');
  });
  el('frage-ja').addEventListener('click', function () {
    var aktion = frageAktion;
    frageAktion = null;
    el('blatt-frage').classList.add('versteckt');
    if (aktion) { aktion(); }
  });

  /* ---------- Start ---------- */
  document.documentElement.setAttribute('data-theme', stand.design === 'dunkel' ? 'dunkel' : 'hell');
  L.stelleFixkostenSicher(stand, L.aktuellesMonat());
  speichern();
  zeigeAnsicht('uebersicht');

  /* Tageswechsel-Nachholung (v12, 22.12.2026): Fällige Fixkosten werden sonst
     nur beim vollständigen Laden der Seite gebucht. Bleibt die App über
     Mitternacht geöffnet oder wird sie nur aus den letzten Apps zurückgeholt
     (kein Neuladen), lief dieser Schritt nicht – heute fällige Beträge standen
     dann weiter als „kommt noch“ in der Übersicht (Fehlerfall bei Chanties
     Freundin: Abbuchungen vom 22.12. blieben „kommt noch“). Deshalb bei jeder
     Rückkehr in den Vordergrund den Tag prüfen und Fälliges nachbuchen. Der
     Schritt ist idempotent und erzeugt keine doppelten Buchungen. */
  var letzterPruefTag = L.heuteStr();
  function holeFaelligeNach() {
    if (L.heuteStr() === letzterPruefTag) { return; }
    letzterPruefTag = L.heuteStr();
    if (L.stelleFixkostenSicher(stand, L.aktuellesMonat()) > 0) { speichern(); }
    zeichne();
  }
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') { holeFaelligeNach(); }
  });
  window.addEventListener('pageshow', holeFaelligeNach);
  window.addEventListener('focus', holeFaelligeNach);

  if ('serviceWorker' in navigator) {
    /* Update-Neuladen: Übernimmt ein NEUER Service Worker die Kontrolle
       (skipWaiting + clients.claim), lädt eine bereits geöffnete Seite sich
       bisher nicht selbst neu – wer die App nur aus den letzten Apps wieder
       in den Vordergrund holte, sah weiter die alte App-Hülle (Fehlerfall
       bei Chanties Freundin: Fixkosten in der Liste, aber nicht in der
       Übersicht). Deshalb: Bei controllerchange genau EINMAL automatisch
       neu laden. Der Merker in der sessionStorage verhindert eine
       Neulade-Schleife; bei der Erstinstallation (noch kein Controller)
       wird nicht neu geladen. */
    var hatteController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', function () {
      if (!hatteController) { return; }
      var schonGeladen = false;
      try { schonGeladen = sessionStorage.getItem('cf-update-neugeladen') === '1'; } catch (e) { schonGeladen = true; }
      if (schonGeladen) { return; }
      try { sessionStorage.setItem('cf-update-neugeladen', '1'); } catch (e) { return; }
      window.location.reload();
    });
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').catch(function () { /* offline-Kopie optional */ });
    });
  }
})();
