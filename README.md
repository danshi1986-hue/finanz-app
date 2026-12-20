# Chantis Finanzen

Einfaches, ruhiges Haushaltsbuch als installierbare Web-App (PWA) – nur Deutsch, ohne Konto, ohne Server. Alle Daten bleiben lokal im Browser des Geräts.

## Bereiche (feste untere Navigation)

1. **Übersicht** – aktueller Monat: Einnahmen, Ausgaben, Übrig und „Wird noch abgebucht“ (Summe der Fixkosten, die im Rest des Monats noch fällig werden); darunter der Kontostand (Startwert + alle Buchungen) und die Fixkosten dieses Monats.
2. **Buchungen** – alle Einnahmen/Ausgaben je Monat, mit Monats-Navigation. „+ Buchung“ mit festem Formular: Art → Betrag → Kategorie (Antipp-Knöpfe) → Datum → Notiz.
3. **Fixkosten** – wiederkehrende Buchungen (z. B. Miete, Handyvertrag). Oben lässt sich die Liste fest nach „Alle“, „Ausgaben“ oder „Einnahmen“ filtern (die Auswahl wird gespeichert; die Monatssummen folgen dem Filter). Sie werden automatisch als Buchung eingetragen, sobald ihr Tag im Monat erreicht ist, und sind mit „Fix“ markiert. Bis dahin stehen sie in der Übersicht nur als Termin („kommt noch“ bzw. „Wird noch abgebucht“) und zählen noch nicht in Ausgaben und Kontostand mit. Eine Fix-Buchung für einen Monat löschen geht: Sie entsteht dann nicht erneut. Bei einer Ratenzahlung kann eine abweichende **Schlussrate** eingetragen werden (braucht einen letzten Monat): Im letzten Monat wird automatisch die Schlussrate gebucht, erkennbar am Vermerk „Schlussrate“.
4. **Auswertung** – Summen je Kategorie (Monat oder Jahr) als Liste mit Balken und exakten Euro-Beträgen, dazu Monatsvergleich der letzten 12 Monate.
5. **Einstellungen** – Start-Kontostand und Startdatum, Sparziel, Design hell/dunkel (Standard: dunkel), Kategorien verwalten, Daten sichern/laden (JSON), alle Daten löschen.

## Kategorien (fest und grob)

- Ausgaben: Einkauf, Wohnen, Auto & Verkehr, Handy & Internet, Abos & Verträge, Gesundheit, Freizeit, Kleidung, Geschenke, Sonstiges
- Einnahmen: Arbeit, Plasmaspende, Verkauf, Sonstiges

Alle Einkäufe laufen unter „Einkauf“ – keine feine Aufschlüsselung. Kategorien lassen sich in den Einstellungen umbenennen und erweitern.

## Technik

- Reine statische Dateien (HTML/CSS/JavaScript), Beträge werden in Cent gerechnet (keine Rundungsfehler), deutsches Zahlenformat.
- Daten in `localStorage` (Schlüssel `chantis-finanzen-v1`). Kein Login, keine Bank-Anbindung, keine Übertragung an Server.
- Sicherung über Export/Import (JSON) in den Einstellungen.
- Tests: `node tests/test-logik.js` sowie `NODE_PATH=<pfad-zu-jsdom> node tests/test-dom.js` und `node tests/test-design.js`.
