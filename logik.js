/* Chantis Finanzen – Rechen-Logik (ohne Oberfläche, auch in Node testbar).
   Alle Beträge werden in Cent (ganze Zahlen) gerechnet – keine Rundungsfehler. */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; }
  root.FinanzLogik = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var KATEGORIEN_STANDARD = {
    ausgabe: [
      { id: 'einkauf', name: 'Einkauf' },
      { id: 'wohnen', name: 'Wohnen' },
      { id: 'auto', name: 'Auto & Verkehr' },
      { id: 'handy', name: 'Handy & Internet' },
      { id: 'abos', name: 'Abos & Verträge' },
      { id: 'gesundheit', name: 'Gesundheit' },
      { id: 'freizeit', name: 'Freizeit' },
      { id: 'kleidung', name: 'Kleidung' },
      { id: 'geschenke', name: 'Geschenke' },
      { id: 'sonstiges-ausgabe', name: 'Sonstiges' }
    ],
    einnahme: [
      { id: 'arbeit', name: 'Arbeit' },
      { id: 'plasmaspende', name: 'Plasmaspende' },
      { id: 'verkauf', name: 'Verkauf' },
      { id: 'sonstiges-einnahme', name: 'Sonstiges' }
    ]
  };

  var zaehler = 0;
  function idNeu(prefix) {
    zaehler += 1;
    return prefix + '-' + Date.now().toString(36) + '-' + zaehler + '-' + Math.floor(Math.random() * 1e6).toString(36);
  }

  function zwei(n) { return (n < 10 ? '0' : '') + n; }

  function datumStr(jahr, monat, tag) { return jahr + '-' + zwei(monat) + '-' + zwei(tag); }

  function heuteStr() {
    var d = new Date();
    return datumStr(d.getFullYear(), d.getMonth() + 1, d.getDate());
  }

  function monatVonDatum(datum) { return String(datum).slice(0, 7); }

  function aktuellesMonat() { return monatVonDatum(heuteStr()); }

  function tageImMonat(jahr, monat) { return new Date(jahr, monat, 0).getDate(); }

  /* 'YYYY-MM' um n Monate verschieben */
  function monatAdd(monat, n) {
    var teile = monat.split('-');
    var j = parseInt(teile[0], 10), m = parseInt(teile[1], 10) - 1 + n;
    j += Math.floor(m / 12);
    m = ((m % 12) + 12) % 12;
    return j + '-' + zwei(m + 1);
  }

  function monatVergleich(a, b) { return a < b ? -1 : (a > b ? 1 : 0); }

  /* Datum + n Tage, Rückgabe 'YYYY-MM-DD' */
  function datumAdd(datum, n) {
    var t = datum.split('-');
    var d = new Date(parseInt(t[0], 10), parseInt(t[1], 10) - 1, parseInt(t[2], 10) + n);
    return datumStr(d.getFullYear(), d.getMonth() + 1, d.getDate());
  }

  function datumAnzeigen(datum) {
    var t = String(datum).split('-');
    return t[2] + '.' + t[1] + '.' + t[0];
  }

  var MONATSNAMEN = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli',
    'August', 'September', 'Oktober', 'November', 'Dezember'];

  function monatAnzeigen(monat) {
    var t = monat.split('-');
    return MONATSNAMEN[parseInt(t[1], 10) - 1] + ' ' + t[0];
  }

  /* Eingabe wie "12,50", "12.50", "1.234,56", "7" -> Cent (int) oder null */
  function betragZuCent(text) {
    if (typeof text !== 'string') { text = String(text == null ? '' : text); }
    text = text.replace(/\s/g, '').replace(/€/g, '');
    if (!text) { return null; }
    var negativ = false;
    if (text.charAt(0) === '-') { negativ = true; text = text.slice(1); }
    if (text.indexOf(',') >= 0) {
      text = text.replace(/\./g, '').replace(',', '.');
    }
    if (!/^\d+(\.\d+)?$/.test(text)) { return null; }
    var cent = Math.round(parseFloat(text) * 100);
    if (!isFinite(cent)) { return null; }
    return negativ ? -cent : cent;
  }

  /* Cent -> "1.234,56 €" (deutsches Format, manuell, überall gleich) */
  function centZuText(cent, ohneEuro) {
    var negativ = cent < 0;
    var abs = Math.abs(Math.round(cent));
    var euro = Math.floor(abs / 100);
    var rest = abs % 100;
    var euroText = String(euro).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    return (negativ ? '−' : '') + euroText + ',' + zwei(rest) + (ohneEuro ? '' : ' €');
  }

  /* Cent -> Eingabefeld-Text "1234,56" */
  function centZuEingabe(cent) {
    var negativ = cent < 0;
    var abs = Math.abs(Math.round(cent));
    return (negativ ? '-' : '') + Math.floor(abs / 100) + ',' + zwei(abs % 100);
  }

  function kopie(obj) { return JSON.parse(JSON.stringify(obj)); }

  function neuerStand() {
    return {
      version: 1,
      startSaldoCent: 0,
      startDatum: heuteStr(),
      buchungen: [],
      fixkosten: [],
      uebersprungen: [], /* Einträge "fixId|YYYY-MM": in diesem Monat gelöschte Fix-Buchung */
      kategorien: kopie(KATEGORIEN_STANDARD),
      sparziel: null,
      design: 'dunkel',
      designDunkelMigration: true, /* neuer Stand startet dunkel, keine Migration nötig */
      fixZukunftBereinigung: true, /* neuer Stand hat keine zukünftigen Fix-Buchungen, keine Bereinigung nötig */
      uebersprungenReparaturV11: true, /* neuer Stand braucht die v11-Reparatur der Übersprungen-Liste nicht */
      fixFilter: 'alle' /* Ansicht der Fixkosten: 'alle' | 'ausgabe' | 'einnahme' */
    };
  }

  function kategorieName(stand, art, id) {
    var liste = (stand.kategorien && stand.kategorien[art]) || [];
    for (var i = 0; i < liste.length; i++) {
      if (liste[i].id === id) { return liste[i].name; }
    }
    return 'Sonstiges';
  }

  function kategorieInBenutzung(stand, art, id) {
    var i;
    for (i = 0; i < stand.buchungen.length; i++) {
      if (stand.buchungen[i].art === art && stand.buchungen[i].kategorieId === id) { return true; }
    }
    for (i = 0; i < stand.fixkosten.length; i++) {
      if (stand.fixkosten[i].art === art && stand.fixkosten[i].kategorieId === id) { return true; }
    }
    return false;
  }

  /* Summen eines Monats ('YYYY-MM') in Cent */
  function summeMonat(stand, monat) {
    var ein = 0, aus = 0;
    stand.buchungen.forEach(function (b) {
      if (monatVonDatum(b.datum) !== monat) { return; }
      if (b.art === 'einnahme') { ein += b.betragCent; } else { aus += b.betragCent; }
    });
    return { einnahmen: ein, ausgaben: aus, saldo: ein - aus };
  }

  /* Summen eines Jahres ('YYYY') in Cent */
  function summeJahr(stand, jahr) {
    var ein = 0, aus = 0;
    stand.buchungen.forEach(function (b) {
      if (String(b.datum).slice(0, 4) !== String(jahr)) { return; }
      if (b.art === 'einnahme') { ein += b.betragCent; } else { aus += b.betragCent; }
    });
    return { einnahmen: ein, ausgaben: aus, saldo: ein - aus };
  }

  /* Kontostand = Startwert + alle Buchungen */
  function kontostand(stand) {
    var summe = stand.startSaldoCent || 0;
    stand.buchungen.forEach(function (b) {
      summe += (b.art === 'einnahme' ? b.betragCent : -b.betragCent);
    });
    return summe;
  }

  /* Buchungen eines Monats, neueste zuerst */
  function buchungenImMonat(stand, monat) {
    return stand.buchungen
      .filter(function (b) { return monatVonDatum(b.datum) === monat; })
      .sort(function (a, b) {
        if (a.datum !== b.datum) { return a.datum < b.datum ? 1 : -1; }
        return String(b.id) < String(a.id) ? -1 : 1;
      });
  }

  /* Kategorie-Summen für Monat ('YYYY-MM') oder Jahr ('YYYY'), je Art, größte zuerst */
  function kategorienSummen(stand, zeitraum, art) {
    var treffer = {};
    stand.buchungen.forEach(function (b) {
      if (b.art !== art) { return; }
      var passt = zeitraum.length === 4
        ? String(b.datum).slice(0, 4) === zeitraum
        : monatVonDatum(b.datum) === zeitraum;
      if (!passt) { return; }
      treffer[b.kategorieId] = (treffer[b.kategorieId] || 0) + b.betragCent;
    });
    return Object.keys(treffer)
      .map(function (id) { return { id: id, name: kategorieName(stand, art, id), cent: treffer[id] }; })
      .filter(function (e) { return e.cent > 0; })
      .sort(function (a, b) { return b.cent - a.cent; });
  }

  /* Monatsvergleich: anzahl Monate bis einschl. endMonat, älteste zuerst */
  function monatsVergleich(stand, anzahl, endMonat) {
    var ergebnis = [];
    for (var i = anzahl - 1; i >= 0; i--) {
      var m = monatAdd(endMonat, -i);
      var s = summeMonat(stand, m);
      ergebnis.push({ monat: m, einnahmen: s.einnahmen, ausgaben: s.ausgaben, saldo: s.saldo });
    }
    return ergebnis;
  }

  /* Datum einer Fixkosten-Buchung in einem Monat (Tag wird auf Monatslänge begrenzt) */
  function fixDatumImMonat(fix, monat) {
    var t = monat.split('-');
    var tag = Math.min(fix.tag, tageImMonat(parseInt(t[0], 10), parseInt(t[1], 10)));
    return monat + '-' + zwei(tag);
  }

  /* Schlussrate in Cent, wenn sie für diesen Monat gilt – sonst null.
     Die Schlussrate gilt nur im letzten Monat (endeMonat) der Laufzeit. */
  function schlussrateImMonat(fix, monat) {
    if (fix.endeMonat && monatVergleich(monat, fix.endeMonat) === 0 &&
        typeof fix.schlussrateCent === 'number' && fix.schlussrateCent > 0) {
      return fix.schlussrateCent;
    }
    return null;
  }

  /* Buchungs-Notiz einer Fixkosten-Buchung; Schlussraten tragen den Vermerk „Schlussrate“ */
  function fixNotiz(fix, istSchlussrate) {
    var notiz = fix.notiz || '';
    if (!istSchlussrate) { return notiz; }
    return notiz ? notiz + ' · Schlussrate' : 'Schlussrate';
  }

  /* Erzeugt fehlende Fixkosten-Buchungen bis einschl. bisMonat – aber nur für
     Termine, die schon fällig sind (Buchungsdatum <= heute). Zukünftige Termine
     bleiben Termine (Übersicht: „kommt noch“ / „Noch abgebucht“) und werden erst
     an ihrem Fälligkeitstag gebucht, wenn die App dann startet.
     „heute“ ist optional (Testbarkeit); Standard ist der echte heutige Tag.
     Gibt die Anzahl neuer Buchungen zurück. */
  function stelleFixkostenSicher(stand, bisMonat, heute) {
    heute = heute || heuteStr();
    var neu = 0;
    stand.fixkosten.forEach(function (fix) {
      if (!fix.aktiv) { return; }
      var ende = fix.endeMonat && monatVergleich(fix.endeMonat, bisMonat) < 0 ? fix.endeMonat : bisMonat;
      var m = fix.startMonat;
      var schutz = 0;
      while (monatVergleich(m, ende) <= 0 && schutz < 1200) {
        schutz += 1;
        var schluessel = fix.id + '|' + m;
        var vorhanden = stand.buchungen.some(function (b) { return b.fixId === fix.id && monatVonDatum(b.datum) === m; });
        var datum = fixDatumImMonat(fix, m);
        if (!vorhanden && stand.uebersprungen.indexOf(schluessel) < 0 && datum <= heute) {
          var schlussrate = schlussrateImMonat(fix, m);
          stand.buchungen.push({
            id: idNeu('b'),
            art: fix.art,
            betragCent: schlussrate !== null ? schlussrate : fix.betragCent,
            kategorieId: fix.kategorieId,
            datum: datum,
            notiz: fixNotiz(fix, schlussrate !== null),
            fixId: fix.id
          });
          neu += 1;
        }
        m = monatAdd(m, 1);
      }
    });
    return neu;
  }

  /* Einmalige Bereinigung (Umstellung 20.12.2026): Entfernt automatisch erzeugte
     Fix-Buchungen, deren Datum noch in der Zukunft liegt (sie wurden früher schon
     beim Anlegen der Fixkosten gebucht, obwohl das Geld noch nicht abgegangen ist).
     Manuelle Buchungen (ohne fixId) und fällige/vergangene Fix-Buchungen bleiben.
     Die Übersprungen-Liste wird NICHT angefasst: Gelöschte Termine bleiben
     gelöscht, und entfernte Zukunfts-Termine werden an ihrem Fälligkeitstag
     ganz normal neu gebucht. Gibt die Anzahl entfernter Buchungen zurück. */
  function bereinigeZukuenftigeFixBuchungen(stand, heute) {
    heute = heute || heuteStr();
    var vorher = stand.buchungen.length;
    stand.buchungen = stand.buchungen.filter(function (b) {
      return !(b.fixId && b.datum > heute);
    });
    return vorher - stand.buchungen.length;
  }

  /* Einmalige Reparatur (v11, 20.12.2026): Entfernt aus der Übersprungen-
     Liste alle Einträge, deren Monat der laufende Monat oder ein zukünftiger
     Monat ist. Diese Einträge stammen aus der Zeit vor v7, als zukünftige
     Fix-Termine schon beim Anlegen als Buchung erzeugt wurden; das Löschen
     dieser vorzeitigen Buchungen war kein bewusstes Aussetzen – der Termin
     verschwand dadurch aber für den ganzen Monat aus der Übersicht, obwohl
     die Fixkosten selbst unverändert in der Liste stand (belegter Fall:
     Einnahme „Grundsicherung", jeden Monat am 31., fehlte in der Übersicht).
     Übersprungene Einträge aus VERGANGENEN Monaten bleiben unverändert
     bestehen – dort war das Löschen einer fälligen Buchung ein bewusstes
     Aussetzen. Einträge ohne erkennbaren Monat bleiben ebenfalls bestehen.
     Gibt die Anzahl entfernter Einträge zurück. */
  function repariereUebersprungen(stand, heute) {
    heute = heute || heuteStr();
    var laufendesMonat = monatVonDatum(heute);
    var vorher = stand.uebersprungen.length;
    stand.uebersprungen = stand.uebersprungen.filter(function (eintrag) {
      var monat = String(eintrag).split('|')[1];
      return !(monat && monatVergleich(monat, laufendesMonat) >= 0);
    });
    return vorher - stand.uebersprungen.length;
  }

  /* Buchung löschen. Fällige Fix-Buchungen (Datum <= heute) werden als
     "übersprungen" gemerkt, damit sie in diesem Monat nicht neu entstehen –
     das ist ein bewusstes Aussetzen für diesen Monat.
     Zukünftige Fix-Buchungen (Datum > heute) werden NICHT gemerkt: Der
     Termin ist noch gar nicht fällig. Nach dem Löschen steht er wieder als
     „kommt noch" in der Übersicht und wird am Fälligkeitstag normal gebucht.
     (Vor v7 wurden zukünftige Termine schon beim Anlegen als Buchung
     erzeugt; wer so eine Buchung löschte – „die gehört da noch nicht hin" –,
     entfernte damit unwissentlich den Termin für den ganzen Monat aus der
     Übersicht, obwohl die Fixkosten selbst unverändert in der Liste stand.)
     „heute" ist optional (Testbarkeit); Standard ist der echte heutige Tag. */
  function loescheBuchung(stand, id, heute) {
    heute = heute || heuteStr();
    var index = -1;
    stand.buchungen.forEach(function (b, i) { if (b.id === id) { index = i; } });
    if (index < 0) { return false; }
    var b = stand.buchungen[index];
    if (b.fixId && b.datum <= heute) {
      var schluessel = b.fixId + '|' + monatVonDatum(b.datum);
      if (stand.uebersprungen.indexOf(schluessel) < 0) { stand.uebersprungen.push(schluessel); }
    }
    stand.buchungen.splice(index, 1);
    return true;
  }

  /* Kommende Fixkosten-Termine ab einem Datum (ohne Buchungen zu erzeugen), Zeitraum in Tagen */
  function naechsteFixkosten(stand, abDatum, tage) {
    var bisDatum = datumAdd(abDatum, tage);
    var treffer = [];
    stand.fixkosten.forEach(function (fix) {
      if (!fix.aktiv) { return; }
      var m = monatVonDatum(abDatum);
      for (var i = 0; i < 3; i++) {
        var mm = monatAdd(m, i);
        if (monatVergleich(mm, fix.startMonat) < 0) { continue; }
        if (fix.endeMonat && monatVergleich(mm, fix.endeMonat) > 0) { continue; }
        /* In diesem Monat gelöschte Fix-Buchung: Termin ist abgehakt und kommt nicht mehr */
        if (stand.uebersprungen.indexOf(fix.id + '|' + mm) >= 0) { continue; }
        var d = fixDatumImMonat(fix, mm);
        if (d >= abDatum && d <= bisDatum) {
          var schlussrate = schlussrateImMonat(fix, mm);
          treffer.push({
            fixId: fix.id, datum: d, art: fix.art,
            betragCent: schlussrate !== null ? schlussrate : fix.betragCent,
            kategorieId: fix.kategorieId, notiz: fixNotiz(fix, schlussrate !== null)
          });
        }
      }
    });
    return treffer.sort(function (a, b) { return a.datum < b.datum ? -1 : 1; });
  }

  /* Kommende Fixkosten-Termine im laufenden Monat (nach heute, noch nicht fällig) –
     exakt die „Kommt noch“-Liste der Übersicht, damit Anzeige und Summe nie auseinanderlaufen. */
  function kommendeFixkostenImMonat(stand, monat, heute) {
    return naechsteFixkosten(stand, heute, 62).filter(function (f) {
      return monatVonDatum(f.datum) === monat && f.datum > heute;
    });
  }

  /* Summe der Ausgaben aus kommendeFixkostenImMonat: was im Rest des Monats noch fix abgezogen wird.
     Eine fällige Schlussrate zählt mit ihrem Schlussbetrag (steckt schon in den Terminen). */
  function fixkostenNochAbgebuchtCent(stand, monat, heute) {
    var summe = 0;
    kommendeFixkostenImMonat(stand, monat, heute).forEach(function (f) {
      if (f.art === 'ausgabe') { summe += f.betragCent; }
    });
    return summe;
  }

  /* Monatssummen der aktiven Fixkosten */
  function fixkostenMonatssummen(stand) {
    var ein = 0, aus = 0;
    stand.fixkosten.forEach(function (fix) {
      if (!fix.aktiv) { return; }
      if (fix.art === 'einnahme') { ein += fix.betragCent; } else { aus += fix.betragCent; }
    });
    return { einnahmen: ein, ausgaben: aus };
  }

  /* Sparziel-Fortschritt: gespart = Kontostand über dem Startwert (nie unter 0) */
  function sparzielFortschritt(stand) {
    if (!stand.sparziel) { return null; }
    var gespart = Math.max(0, kontostand(stand) - (stand.startSaldoCent || 0));
    var ziel = stand.sparziel.zielCent || 0;
    return {
      name: stand.sparziel.name,
      gespartCent: gespart,
      zielCent: ziel,
      prozent: ziel > 0 ? Math.min(100, Math.round(gespart / ziel * 100)) : 0
    };
  }

  function exportJSON(stand) {
    return JSON.stringify(stand, null, 2);
  }

  function importJSON(text) {
    var daten;
    try { daten = JSON.parse(text); } catch (e) { throw new Error('Die Datei ist kein gültiges JSON.'); }
    if (!daten || typeof daten !== 'object' || !Array.isArray(daten.buchungen) || !Array.isArray(daten.fixkosten)) {
      throw new Error('Die Datei enthält keine gültigen Finanz-Daten.');
    }
    var stand = neuerStand();
    stand.startSaldoCent = parseInt(daten.startSaldoCent, 10) || 0;
    stand.startDatum = typeof daten.startDatum === 'string' ? daten.startDatum : stand.startDatum;
    stand.buchungen = daten.buchungen.filter(function (b) {
      return b && (b.art === 'ausgabe' || b.art === 'einnahme') &&
        typeof b.betragCent === 'number' && typeof b.datum === 'string';
    }).map(function (b) {
      return {
        id: String(b.id || idNeu('b')), art: b.art, betragCent: Math.round(b.betragCent),
        kategorieId: String(b.kategorieId || ''), datum: b.datum,
        notiz: String(b.notiz || ''), fixId: b.fixId ? String(b.fixId) : null
      };
    });
    stand.fixkosten = (daten.fixkosten || []).filter(function (f) {
      return f && (f.art === 'ausgabe' || f.art === 'einnahme') &&
        typeof f.betragCent === 'number' && typeof f.startMonat === 'string';
    }).map(function (f) {
      return {
        id: String(f.id || idNeu('f')), art: f.art, betragCent: Math.round(f.betragCent),
        kategorieId: String(f.kategorieId || ''), tag: Math.min(31, Math.max(1, parseInt(f.tag, 10) || 1)),
        startMonat: f.startMonat, endeMonat: f.endeMonat ? String(f.endeMonat) : null,
        schlussrateCent: (typeof f.schlussrateCent === 'number' && f.schlussrateCent > 0) ? Math.round(f.schlussrateCent) : null,
        notiz: String(f.notiz || ''), aktiv: f.aktiv !== false
      };
    });
    if (daten.kategorien && Array.isArray(daten.kategorien.ausgabe) && Array.isArray(daten.kategorien.einnahme)) {
      stand.kategorien = {
        ausgabe: daten.kategorien.ausgabe.map(function (k) { return { id: String(k.id), name: String(k.name) }; }),
        einnahme: daten.kategorien.einnahme.map(function (k) { return { id: String(k.id), name: String(k.name) }; })
      };
    }
    if (Array.isArray(daten.uebersprungen)) {
      stand.uebersprungen = daten.uebersprungen.map(String);
    }
    if (daten.sparziel && typeof daten.sparziel.zielCent === 'number') {
      stand.sparziel = { name: String(daten.sparziel.name || 'Sparziel'), zielCent: Math.round(daten.sparziel.zielCent) };
    }
    stand.design = daten.design === 'dunkel' ? 'dunkel' : 'hell';
    /* Merker der einmaligen Dunkel-Umstellung: fehlt er (alte Daten), ist die Migration noch offen. */
    stand.designDunkelMigration = daten.designDunkelMigration === true;
    /* Merker der einmaligen Bereinigung zukünftiger Fix-Buchungen: fehlt er
       (alte Daten), ist die Bereinigung beim nächsten Start noch offen. */
    stand.fixZukunftBereinigung = daten.fixZukunftBereinigung === true;
    /* Merker der einmaligen v11-Reparatur der Übersprungen-Liste: fehlt er
       (alte Daten), ist die Reparatur beim nächsten Start noch offen. */
    stand.uebersprungenReparaturV11 = daten.uebersprungenReparaturV11 === true;
    stand.fixFilter = (daten.fixFilter === 'ausgabe' || daten.fixFilter === 'einnahme') ? daten.fixFilter : 'alle';
    return stand;
  }

  return {
    KATEGORIEN_STANDARD: KATEGORIEN_STANDARD,
    MONATSNAMEN: MONATSNAMEN,
    idNeu: idNeu,
    heuteStr: heuteStr,
    aktuellesMonat: aktuellesMonat,
    monatVonDatum: monatVonDatum,
    tageImMonat: tageImMonat,
    monatAdd: monatAdd,
    monatVergleich: monatVergleich,
    datumAdd: datumAdd,
    datumAnzeigen: datumAnzeigen,
    monatAnzeigen: monatAnzeigen,
    betragZuCent: betragZuCent,
    centZuText: centZuText,
    centZuEingabe: centZuEingabe,
    neuerStand: neuerStand,
    kategorieName: kategorieName,
    kategorieInBenutzung: kategorieInBenutzung,
    summeMonat: summeMonat,
    summeJahr: summeJahr,
    kontostand: kontostand,
    buchungenImMonat: buchungenImMonat,
    kategorienSummen: kategorienSummen,
    monatsVergleich: monatsVergleich,
    fixDatumImMonat: fixDatumImMonat,
    schlussrateImMonat: schlussrateImMonat,
    stelleFixkostenSicher: stelleFixkostenSicher,
    bereinigeZukuenftigeFixBuchungen: bereinigeZukuenftigeFixBuchungen,
    repariereUebersprungen: repariereUebersprungen,
    loescheBuchung: loescheBuchung,
    naechsteFixkosten: naechsteFixkosten,
    kommendeFixkostenImMonat: kommendeFixkostenImMonat,
    fixkostenNochAbgebuchtCent: fixkostenNochAbgebuchtCent,
    fixkostenMonatssummen: fixkostenMonatssummen,
    sparzielFortschritt: sparzielFortschritt,
    exportJSON: exportJSON,
    importJSON: importJSON
  };
});
