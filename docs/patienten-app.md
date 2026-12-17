# Patienten-App im lokalen Labor

Die Patienten-App bündelt [Terminanfragen](terminportal.md) und [freigegebene Übungspläne](uebungen.md). Die Probe verwendet ausschließlich erfundene Angaben. Jede Praxis betreibt ihren eigenen Server. Es gibt weder ein gemeinsames Konto noch einen zentralen Dienst zum Wechseln der Praxis.

## Nach der Entlassung

Unter **Meine Unterlagen → Nach der Entlassung · Deutsch / English**
die [persönliche Übersicht](notfalluebersicht.md) herunterladen. Die
Übungsdatei `.ohsicht` separat von der [Testklinik](entlassung.md)
erhalten und offline mit dem vereinbarten Kennwort öffnen. Bei Änderungen
eine neue Ausgabe anfordern. Die Patienten-App vermittelt keine Klinikdaten.

## Abholung und Geräte

Unter **Meine Unterlagen** den Offline-Leser speichern. **Abholung und Testgeräte** aufklappen, um die beiden zusätzlichen HTML-Dateien für die [Haushaltsprobe](haushalt.md) herunterzuladen. Die [Begleitung](begleitung.md) kann ihren eigenen Leser ohne Praxiszugang verwenden. Die Testanzeige öffnet nur Signalpläne.

Unter **Meine Termine** einen freiwillig ausgewählten Zeitraum laden oder den Stand einer Buchung mit dem persönlichen Beleg abrufen. Den [Termin für Home speichern](terminabgleich.md), mit dem Tagesplan vergleichen und im Offline-Leser bestätigen. Ein Vorschlag lässt den bestätigten Termin bis zum verbindlichen Abschluss bestehen.

## Eine Terminfrage übermitteln

In [OpenHealth Home](home.md) mit einer Einladung und dem getrennten Termincode eine Frage vorbereiten. Nur die entstandene Datei `Terminfrage.json` in **Terminfrage übermitteln** auswählen. Praxis und Kennung vergleichen, den Vorgang bestätigen und `Beleg.json` in der zugehörigen Mappe unter **Gespräch → Meine Terminfragen** öffnen. Nach Abbruch oder zum Abholen der Antwort dieselbe Frage-Datei erneut vorlegen. Den Code und die persönliche Mappe bei sich behalten. [Fristen, Widerruf und persönliche Übergabe](praxisfragen.md) mit der Behandlung besprechen.

## Eine Kopie offline behalten

Unter **Meine Unterlagen** lässt sich der [Offline-Leser](unterlagenmappe.md)
als eigenständige HTML-Datei herunterladen. Die Praxis übergibt die
[signierten Textkopien](mappen-ausgabe.md) nach einer gesonderten Prüfung.
Der Leser kann auch bei abgeschaltetem Portal eine eigene verschlüsselte
Datei öffnen. Die Rücknahme eines Portalzugangs wirkt nur auf weitere
Online-Abrufe. Ausgehändigte Kopien und Ausdrucke bleiben bei den Empfängern.

## Zwei Praxen einrichten

1. Zwei unabhängige Testinstallationen mit getrennten Datenbanken und eigenen Adressen verwenden. In den Einstellungen unterschiedliche Praxisnamen wählen, etwa „Nord“ und „Süd“. Zwei Standorte derselben Praxis am selben Server bilden diese Trennung nicht ab.
2. Auf jeder Installation als Empfang ein Zeitfenster anbieten. Für dieselbe Testperson je Praxis eine Physiotherapie-Serie mit eigenem Plan anlegen. Unter **Planfreigabe und Rückfragen** die Fassung prüfen und zusätzlich im Übungsportal freigeben. Den persönlichen Code der richtigen Praxis zuordnen und vertraulich aushändigen.
3. In einem Browserprofil ohne Praxisanmeldung an die jeweilige Adresse `/patienten-app/` anhängen. Vor Eingaben immer den angezeigten Praxisnamen und die Serveradresse prüfen. Beide Seiten lassen sich in demselben privaten Profil getrennt öffnen. Ein Wechsel erfolgt über die zweite Adresse oder das eigene Startsymbol der anderen Praxis.
4. Über **App installieren** oder die Installationsfunktion des Browsermenüs je Praxis einrichten. Soweit möglich die Symbole beim Anlegen mit dem jeweiligen Praxisnamen beschriften. Ein geeigneter Browser und eine als sicher erkannte Adresse sind erforderlich, etwa HTTPS im Testnetz oder localhost auf dem Testrechner. Der normale Browserzugang bleibt möglich.

**Meine Termine** zeigt nur die veröffentlichten Zeitfenster. Eine Anfrage absenden, den 48-stelligen Abrufbeleg sicher aufbewahren und über **Anfrage abrufen** erneut öffnen. Der Beleg gehört ausschließlich zu diesem Vorgang. Die Praxis bestätigt den Termin oder schlägt eine Alternative vor. Telefonische Abstimmung bleibt möglich.

**Mein Übungsplan** zeigt die mit dem persönlichen Code freigegebene Fassung und ihren Portalnachrichtenverlauf. Fragen und Antworten bleiben bei der jeweiligen Fassung. Die Praxis kann einen aktuell freigegebenen Plan weiterhin als Papierausdruck aushändigen.

Nach einem [Wiederanlauf](it-wechsel.md) sind frühere Abrufbelege, persönliche Plancodes und Weitergaben für neue Abrufe gesperrt. Den Termin beim Empfang abgleichen und den Plan vor einer neuen Freigabe mit der Behandlung prüfen. Die Praxis kann Inhalte im bisherigen Verlauf weiterhin lesen.

## Eine Fassung weitergeben

1. Bei Nord den eigenen Plan öffnen. **Freigabe verwalten** wählen. Nur für neue Portalzugänge, die bei eingeschalteter Patienten-App ausgestellt wurden, ist die Weitergabe verfügbar. Bei älteren Zugängen entscheidet die Praxis über Rücknahme und erneute Freigabe.
2. 15 Minuten, eine Stunde oder 24 Stunden wählen. Nach Durchsicht bestätigen und **Nur diese Fassung freigeben** wählen. Die Frist endet spätestens um Mitternacht nach dem letzten Freigabetag in Deutschland.
3. Der Bezugsperson persönlich die Adresse der Praxis Nord und den einmal angezeigten Freigabecode mit `BP-` mitteilen. Den persönlichen Code und die Terminbelege geheim halten. Bei unklarer Übertragung zuerst **Freigabe verwalten** erneut öffnen. Es kann nur eine aktive Weitergabe pro Fassung geben.
4. Die Bezugsperson öffnet **Als Bezugsperson öffnen**. Sie erhält ausschließlich Fassung, Datum, Übungen und gegebenenfalls Häufigkeit des Plans sowie die Frist. Die Eingabefelder für Übungen und Häufigkeit können Freitext enthalten. Vor der Weitergabe auch diesen Inhalt prüfen.
5. Mit dem persönlichen Code bei Nord **Freigabe verwalten → Freigabe zurücknehmen** wählen. Der nächste Abruf über **Erneut prüfen** scheitert. Der eigene Zugriff und die Angaben bei Süd bleiben unverändert. Bei Verlust des persönlichen Codes die Praxis um Rücknahme der ursprünglichen Planfreigabe bitten.

## Grenzen und Betrieb

- Wer einen Code kennt, kann die zugehörigen Funktionen nutzen. Der Code bestätigt keine Identität. Bereits gelesene Inhalte, Ausdrucke und Kopien lassen sich nicht zurückholen. Ein geöffneter Plan der Bezugsperson bleibt bis zum erneuten Abruf, Schließen oder automatischen Ausblenden sichtbar. Die Ansicht schließt spätestens nach fünf Minuten oder mit Ablauf der Frist.
- Jeder weitere Abruf prüft serverseitig die Freigabe, die Fassung, die Frist, das aktive Modul und die Zugriffsrechte der ausstellenden Fachkraft. Rücknahme, neue freigegebene Fassung oder ein Nachtrag sperren den bisherigen Freigabecode. Die Weitergabe übernimmt nie eine Folgefassung.
- Das Protokoll weist Erteilung, Rücknahme, Abruf und abgewiesene Abrufe bekannter Freigabecodes der ausstellenden Fachkraft zu. Die jeweilige Aktion kennzeichnet den externen Zugang. Unbekannte Codes werden nicht protokolliert.
- Die öffentliche Startansicht nennt den Praxisnamen und die verfügbaren Bereiche. Die App verwendet nur die jeweils aufgerufene Serveradresse. Codes werden im Anfragekörper übertragen. Die App speichert weder Codes noch Patienteninhalte in Webspeichern oder im Service Worker. Die Installation richtet den Worker nur für `/patienten-app/` ein. Ohne Verbindung zeigt er beim Neustart eine statische Hinweisseite. Der weitere Abruf setzt eine Verbindung zur lokalen Praxis voraus.
- Über `OPENHEALTH_DISABLED_FEATURES` sperrt `patientApp` die App und den Zugriff für Bezugspersonen. Die bestehenden Einzelportale können separat über `portal` und `exercises` abgeschaltet werden. Eine Abschaltung ersetzt keine Rücknahme. Laufende und pausierte Pilotphasen sperren die öffentlichen Zugänge.
- Die Laborprobe deckt weder eine öffentliche Internetfreigabe noch die Einrichtung auf konkreten privaten Geräten ab. Übergabe, Rückfragen, Gerätewechsel und die Prüfung auf den vorgesehenen Zielgeräten stehen mit einer Praxis noch aus.

## Automatisierte Probe

Mit separatem PostgreSQL-Testserver über `TEST_DATABASE_URL`, gebautem Client und lokalem Playwright ausführen.

```sh
node --import tsx --test server/patient-app.test.ts
node --import tsx --test scripts/patient-app-browser.mjs
```

Der Browsertest verwendet zwei lokale Server in einem Browserprofil und ein weiteres Profil für die Bezugsperson. Er prüft die getrennten Installationsbereiche, Manifest und Symbole, die Installierbarkeit in Chromium, Terminweg, beide Pläne, Rücknahme, leere Webspeicher und den Offline-Neustart. Die API-Tests prüfen zusätzlich Fristablauf, parallele Änderungen, frühere Zugänge und Sperren.
