# Psychotherapie · Anträge und Kontingente

**OpenHealth 1.5.0-alpha.1 · Modul 1.2.0 · API v1 · Schema 14**

**Nur für das lokale Labor mit erfundenen Daten.** Das Team erfasst
Antragsstände und Einheiten manuell. Es gibt keine automatische Beurteilung
einer Bewilligung, keine Kostenträgerprüfung und keinen Versand. Die
[Abschlussprüfung für Physiotherapie](abschlusspruefung.md) bleibt getrennt.
Eine unabhängige fachliche Abnahme der Psychotherapie steht aus.

## In der Demo ausprobieren

1. Als Praxisleitung unter **Module** nach „Psychotherapie“ suchen.
   **Installieren** und danach **Aktivieren**. Bei einer installierten
   Fassung 1.0.0 oder 1.1.0 zuerst den [Wechsel](#modulupdate-auf-120) prüfen.
2. Unter **Patienten** eine Testperson öffnen, Name und Geburtsdatum
   vergleichen und auf **Psychotherapie** wechseln.
3. Über **Antrag anlegen** ein Verfahren eintragen und „In Vorbereitung“
   mit einer Wiedervorlage für heute speichern. Unter **Kontingente** den
   fälligen Antrag suchen und wieder öffnen. Mit **Antragsstand ändern**
   die Einreichung erfassen und die Wiedervorlage neu setzen oder leeren.
   Anschließend die Bewilligung dokumentieren. Eine Ablehnung beendet
   den Antrag. Für eine erneute Antragstellung einen neuen Antrag anlegen.
4. Über **Serie starten** vier Einheiten und ein Datum für die
   **Kontingentprüfung** erfassen. Unter **Kontingent ändern**
   zwei ergänzen und den Anlass nennen. Für eine Kürzung eine negative
   ganze Zahl verwenden. Das ursprüngliche Kontingent bleibt sichtbar.
5. Über **Sitzung dokumentieren** zwei Einheiten und einen erfundenen
   Verlauf eintragen. Optional Dauer in Minuten (1 bis 480), Gesprächsform
   (Einzel-, Gruppen- oder Bezugspersonengespräch), Sitzungsziel,
   Interventionen und Vereinbarungen ergänzen. Nach dem Speichern steht
   im Verlauf eine Sitzung mit zwei von sechs genutzten Einheiten.
   Für den Verbrauch zählt die eingegebene Menge. Weder Gesprächsdauer
   noch Zwischenbericht verändern diese Zahl.
6. Unter **Bericht erstellen** einen Abschlussbericht eintragen und
   **Serie abschließen** wählen. Bericht, Zuordnung und Einheiten kontrollieren.
   Bei Restkontingent den Grund dokumentieren. Bei einem Abbruch
   **Serie abbrechen** wählen und den Grund festhalten.
7. Einen Eintrag aufklappen, einen Nachtrag verfassen und erneut lesen.
   Weitere Anträge derselben Person lassen sich oben anhand von Verfahren,
   Datum und Kurzkennung unterscheiden.

## Mit dem Laborbeispiel abgleichen

Nach Aktivierung von **Psychotherapie 1.2.0** unter **Generalprobe →
Datenumzug → Eigene JSON-Datei prüfen** die [Testquelle](examples/psychotherapie.json)
laden. In einer leeren Testinstallation enthält die Vorschau neun Zeilen
für Nora Beispielfall. Erst die Bestätigung legt die Testperson und acht
Moduleinträge an. Bei gleichnamigen Personen zuvor die Dublettenprüfung
beachten. Die gleiche Datei erneut zu prüfen darf keine weitere Neuanlage
anbieten.

Unter **Kontingente** nach „Nora“ suchen. Der bewilligte Antrag
„Beispielverfahren“ und das zugehörige Kontingent ergeben eine Zeile.
Die Bewilligung vom 10. März 2025 beendet die Wiedervorlage für den
17. März. Als Kontingentprüfung bleibt der 27. März 2025 vorgemerkt.
Nach der Erhöhung von vier auf sechs Einheiten zeigen beide Ansichten
sechs bewilligte Einheiten. Mit vollständigem klinischem Zugriff sind
zwei Sitzungen über 50 und 100 Minuten in der Akte sichtbar. Sie
verbrauchen zusammen drei Einheiten. Drei bleiben übrig. Der
Zwischenbericht vom 19. März verbraucht keine Einheit.

## Arbeitsliste und Entwürfe

Die [Arbeitsliste Kontingente](kontingentliste.md) fasst die zugänglichen
Akten zusammen. **Fällig** zeigt anstehende Prüfungen bis einschließlich
heute, **Serie anlegen** bewilligte Anträge ohne Serie. Die klinische
Ansicht zeigt mit **Wenig Rest** laufende Serien mit höchstens zwei
übrigen Einheiten. **Bericht fehlt** findet ausgeschöpfte offene Serien
ohne aktuellen Abschlussbericht. Der Prüftermin der Verwaltung bleibt
auch nach klinischem Abschluss oder Abbruch sichtbar.
Andernfalls ließe sich der vertrauliche Abschluss am Verschwinden des
Termins erkennen.

Bei **Sitzung dokumentieren** und **Bericht erstellen** sichert die
Anwendung Eingaben automatisch als [persönliche Modulentwürfe](modulentwuerfe.md).
Je Konto, Testperson, Modul und Serie gibt es einen Sitzungsentwurf und
einen Berichtsentwurf. Vor dem Schließen die Speicherbestätigung abwarten
oder **Behalten und schließen** wählen. Zum Fortsetzen dieselbe Serie
und dasselbe Formular öffnen. Erst der endgültig gespeicherte Eintrag
erscheint im Verlauf und kann den Verbrauch verändern.

Hat eine andere Person die Serie inzwischen abgeschlossen oder abgebrochen,
die Akte aktualisieren und die Serie erneut auswählen. Im Behandlungsverlauf
kann das ursprüngliche Konto mit den nötigen Rechten seinen Entwurf noch
lesen und nach Abgleich verwerfen. Ein nachträgliches Übernehmen ist
gesperrt. Die [Aktenkopie](aktenkopie.md) lässt Entwürfe aus. Der
[vollständige Offline-Ausstieg](ausstieg.md) umfasst auch private Entwürfe.
Das Ausstiegspaket entsprechend geschützt behandeln.

## Zugriffsbereiche

Die Praxisleitung besitzt alle Formularrechte. Persönliche Entwürfe
anderer Konten lassen sich darüber nicht öffnen. Die Standardrollen Behandlung, Empfang
und technische Administration erhalten keine automatischen Formularrechte für
Kontingentserien. Die Leitung vergibt eigene Rollen unter **Einstellungen →
Rollen & Rechte**. Rechte mehrerer Rollen addieren sich. Bei einem Test mit
Vertretung oder einer Teamzuordnung zuerst die betroffenen Personen begrenzen.

| Aufgabe | Berechtigung und Reichweite |
| --- | --- |
| Einzelne Formularart einsehen | Leserecht für diese Formularart. Bei unvollständigem Überblick bleibt die Saldoanzeige ausgeblendet. |
| Arbeitsliste für die Verwaltung | Alle vier Leserechte für Antrag, Antragsstand, Kontingent und Kontingentänderung. Namen, Antragsstand, bewilligte Menge und Prüftermine sind sichtbar. |
| Klinische Arbeitsliste | Zusätzlich alle drei Leserechte für Sitzung, Bericht und Abschluss. Erst damit zeigt die Liste Nutzung, Rest, Zahl der Sitzungen und klinischen Abschluss. |
| Anträge und Bewilligungen bearbeiten | Schreibrecht für Antrag, Antragsstand bzw. Kontingent. Hinzu kommen die Leserechte für die vier Verwaltungsformulare einschließlich Kontingentänderung. |
| Kontingent ändern | Eigenes Schreibrecht und Leserechte für alle sieben Formulare. Dadurch kann die Verwaltung den Verbrauch nicht über versuchsweise Kürzungen erfragen. |
| Sitzungen, Berichte, Abschluss | Jeweiliges Schreibrecht und Leserechte für alle sieben Formulare. Dieselben Rechte braucht das eigene Konto zum Abruf seiner Sitzungs- oder Berichtsentwürfe. |
| Nachtrag oder Berichtigung | Gleiche Formularrechte wie beim ursprünglichen Eintrag. Auch nach Abschluss bleibt die Historie lesbar. Ein Nachtrag verändert keinen Zähler. |
| Vertretung | Die zeitliche Freigabe einer Person erweitert keine Formularrechte. Bei Ablauf und Entzug erneut anmelden und den Zugriff kontrollieren. |

Die Anwendung ergänzt die erforderlichen Aktenrechte beim Erstellen einer
Rolle. Die Verwaltungsansicht ist daher keine Beschränkung auf reine
Stammdaten. **In Verwaltungsfeldern und Begründungen keine vertraulichen
Sitzungsinhalte erfassen.** Allgemeine Akteneinträge und hochgeladene Dokumente
haben eigene Zugriffsregeln. Beim Eingang die [vertrauliche Ablage](vertrauliche-dokumente.md)
ausdrücklich auswählen und ihre zusätzlichen Lese- und Schreibrechte
getrennt prüfen. Bestehende Dateien bleiben allgemein. Innerhalb derselben Person gibt es keine weitere
Trennung nach einzelnen Serien. Vor jeglicher fachlicher Nutzung sind die
Dokumenteinsicht, Teamzuständigkeit und die Rolle der Praxisleitung unabhängig
zu prüfen.

Bei Aufgaben aus Moduleinträgen zählt das Leserecht für das auslösende
Formular. Bei fehlender Berechtigung prüft die Leitung die Zuordnung unter
**Aufgaben → Workflows**. Die Regelvorschau kennt noch keinen konkreten
Eintrag. Im Änderungsprotokoll bleiben Zeitpunkt, Aktion und Konto für
Protokollrollen sichtbar. Ohne vollständige Formularleserechte bleiben
Personen- und Objektkennung für diese Modulzugriffe ausgeblendet, auch bei
der Suche nach einer Person.

## Regeln für den Abgleich

- Ein Antrag kann direkt mit einem bereits bekannten Stand erfasst werden.
  Danach gilt die Folge Vorbereitung, Einreichung, Bewilligung oder Ablehnung.
  Jede Bewilligung kann genau eine Serie eröffnen.
- Neue Vorgänge haben ein Datum bis einschließlich heute in Europe/Berlin.
  Das Datum darf nicht vor dem letzten Antragsstand bzw. Serieneintrag liegen.
- Eine Wiedervorlage ist bei „In Vorbereitung“ und „Eingereicht“ möglich.
  Sie darf frühestens auf das Datum dieses Stands fallen. Der jüngste Stand
  ersetzt den bisherigen Termin auch dann, wenn das Datumsfeld leer bleibt.
  Bewilligung und Ablehnung beenden die Wiedervorlage. Der Prüftermin des
  Kontingents darf frühestens auf das eingetragene Kontingentdatum fallen. Beide Termine
  dürfen in der Zukunft liegen.
- Erhöhungen und Kürzungen sind getrennte Einträge mit Begründung.
  Das Kontingent umfasst 1 bis 999 ganze Einheiten. Es darf die bereits
  genutzte Anzahl nicht unterschreiten. Eine Sitzung verbraucht mindestens
  eine Einheit. Für einen bloßen Kalendereintrag wird nichts abgezogen.
- Bei parallelen Eingaben prüft der Server den aktuellen Stand nach der
  Sperre des zugehörigen Antrags oder Kontingents. Bei einem Konflikt den
  Verlauf aktualisieren und die Abweichung prüfen.
- Der reguläre Abschluss erfordert mindestens eine dokumentierte Sitzung
  sowie einen aktuellen Abschlussbericht derselben Serie. Nach einer
  weiteren Sitzung, Kontingentänderung oder einem neuen Bericht den
  Abschlussbericht aktualisieren. Ein Abbruch erfordert eine Begründung.
- Die [Aktenkopie](aktenkopie.md) enthält den Verlauf und eine lesbare
  Zusammenfassung. Beim Auslassen des Moduls entfallen auch die Nachträge.
  Der [Ausstieg](ausstieg.md) erhält Originale und Verweise. Nach einer
  Deaktivierung bleibt das [Modularchiv](modulkatalog.md) für die Leitung
  mit Angabe des Anlasses zugänglich.

## Modulupdate auf 1.2.0

Vor dem Programmwechsel die beiden Datenbanken, Schlüssel und Installation
mit dem bisherigen [Sicherungsverfahren](wiederanlauf.md) sichern.
OpenHealth 1.5 führt Schema 14 für die Modulentwürfe ein. Die Anwendung
lässt das bereits installierte Manifest zunächst unverändert.

Als Praxisleitung unter **Module → Psychotherapie → Update auf 1.2.0
prüfen** den installierten Vorgänger und die zusätzlichen Felder prüfen.
Von beiden Originalfassungen ist der direkte Wechsel möglich.
Abweichende lokale Varianten bleiben unverändert. Installierte Module,
die die bisherige Version voraussetzen, blockieren das Update.
Nach dem Abgleich **Sicherung und zusätzliche Rechte geprüft** bestätigen
und **Update installieren** wählen.

Die Schreibrechte eigener Rollen entfallen beim Modulwechsel, falls die
erforderlichen Leserechte in der jeweiligen Rolle fehlen. Vorhandene
Leserechte bleiben erhalten. Bei einem effektiven Rechteverlust enden
laufende Sitzungen. Nach Prüfung gezielt neu zuweisen. Ein Rückweg auf das
vorherige Programm erfordert die zugehörige Sicherung und einen Abgleich
späterer Änderungen.

### Wechsel von 1.0.0

Die Anwendung entzieht der allgemeinen Rolle Behandlung schon beim Start
die früheren automatischen Rechte für dieses Modul. Eigene Freigaben
vorab prüfen. Nach dem [Modulupdate](#modulupdate-auf-120) bleiben alte
Kontingente als Altserien ohne Antragsbezug nutzbar. Jede damalige Sitzung
ohne Mengenangabe zählt einmal. Alte Freitexte, frühere Überschreitungen
und Fehlzuordnungen vor der Weiterarbeit prüfen.

### Wechsel von 1.1.0

Beim [Modulupdate](#modulupdate-auf-120) bleiben Antragsverweise, Änderungen
und tatsächlich erfasste Einheiten einschließlich Mehrfacheinheiten erhalten.
Die zusätzlichen Felder sind optional. Für alte Einträge werden weder
Dauer und Gesprächsform noch Wiedervorlagen oder Prüftermine ergänzt.

## Technische Probe

Der [Modulvertrag](../modules/README.md#serien-mit-kontingent) ist auch für
andere deklarative Module verfügbar. Die [API-Tests](../server/modules/quota.test.ts),
[Rollentests](../server/quota-access.test.ts), [Prüfungen der Arbeitsliste](../server/modules/quota-board.test.ts)
und [Browserprobe](../scripts/quota-browser.mjs)
verwenden eine eigene Testdatenbank. Die praktische Abnahme durch ein
Psychotherapie-Team, eine Prüfung getrennter Dokumentenbereiche und ein
Pilotstandort stehen aus. Das Modul vor einer Physiotherapie-Pilotsimulation
deaktivieren. Die laufende Simulation erlaubt keine Modulwechsel.
