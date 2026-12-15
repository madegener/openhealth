# Freigabe und Wiederaufbau

Das [Prüfprogramm](../scripts/release_check.py) deckt OH-03, die
Wiederaufbauprobe aus OH-06 sowie die technischen Proben aus den Kapiteln 07, 08 und 10 der
[Roadmap](../ROADMAP.md) ab. Es verwendet ausschließlich erfundene Daten
und drei neu angelegte Compose-Projekte. Es liest keine vorhandene
Praxiskonfiguration und bindet keine Volumes laufender Installationen ein.

## Modulübergreifende Probe

Der [gemeinsame Test](../scripts/module-rehearsal.mjs) ist Teil von
`release:check` und `rehearsal:check`. Er lässt sich separat mit
`node --import tsx --test scripts/module-rehearsal.mjs` und eigener
`TEST_DATABASE_URL` ausführen. Er aktiviert die acht Module der Fachprobe,
prüft 109 Quellzeilen für 16 erfundene Personen, erstellt eine Heilmittelausgabe
und wechselt den Datenschlüssel. Die alte Sitzung muss ungültig werden.
Nach Neuanmeldung müssen Datei und Zuordnungen gleich bleiben. Nach
Deaktivierung der sechs Zusatzmodule prüft der unabhängige Archivleser
den Gesamtbestand und alle erwarteten Modulkennungen. Die zusätzliche
[Suchmessung](suchmessung.md) ist Teil von `rehearsal:check`.

## Prüfablauf

Für die reguläre Freigabe in einem sauberen Git-Checkout ausführen.

```sh
npm run release:check
```

Benötigt werden Node.js 24 mit npm, Python 3.10 oder neuer, Bash,
OpenSSL, Git, tar, age mit age-keygen, sha256sum oder shasum und ein
lokaler Docker-Daemon mit Compose. Der Prüfhost muss temporäre Dateien
unter `/tmp` in Docker-Container einbinden können. Für fehlende Pakete und
Images wird Internetzugang benötigt.

Der [Compose-Zusatz für den Labortest](../compose.offline-test.yaml) setzt
die veröffentlichten Ports der App und von Keycloak mit `!reset` zurück.
Die verwendete Compose-Version muss dieses Tag unterstützen. Ein eigener
Testcontainer leitet zwei an Loopback gebundene Ports an diese Dienste
weiter. Vor der ersten und der erneuten Anmeldung prüft das Skript für
App, Keycloak und beide Datenbanken, dass jedes tatsächlich verwendete
Docker-Netz als intern konfiguriert ist. Der Host bleibt während der
Probe online. DNS, HTTPS, Zeitversorgung und Internetausfall im Praxisnetz
müssen am späteren Standort getrennt geprüft werden.

Die [GitHub-Aktion](../.github/workflows/release.yml) führt dieselbe Prüfung
für Pushes und Pull Requests sowie auf manuellen Aufruf aus. Für eine
verbindliche Freigabe im Repository den erfolgreichen Job als erforderliche
Statusprüfung festlegen. Diese Einstellung gehört zur Repositoryverwaltung.

1. Ein nicht sauberer Checkout stoppt den Lauf. Aus der geprüften Revision
   exportiert das Programm die nötigen Quellen in ein leeres Verzeichnis.
   `npm ci` nutzt die Lockdatei. `npm run build` prüft die Typen von
   Anwendung und Tests und erstellt Weboberfläche und API.
2. Die Betriebsprüfungen laufen mit echten age-Dateien und Ed25519-Signaturen.
   Eine eigene PostgreSQL-17-Instanz läuft auf einem zufälligen lokalen
   Port. Die Tests bekommen nur diese Verbindungsadresse. Das Programm
   verwirft die Testdatenbank anschließend.
3. Das erste Compose-Projekt startet mit eigenen Schlüsseln, leeren
   Datenbanken und dem regulären Keycloak-Realm. Die [Anmeldeprobe](../scripts/release_probe.py)
   durchläuft über HTTP Anmeldeformular, Einrichtung des zweiten Faktors,
   Kennwortwechsel, OIDC-Rückleitung und `GET /api/v1/me`. Sie prüft die
   Rolle der Praxisleitung.
4. Eine neue Regel erzeugt für eine Patientenaufnahme eine Aufgabe.
   Dieselbe Anfrage wird mit derselben Vorgangskennung zweimal gesendet.
   Erwartet werden dieselbe Antwort, eine Person und genau eine Aufgabe.
   Die Probe ergänzt einen Termin, einen Akteneintrag, eine Originaldatei
   mit Prüfentscheidung und Freigabe, einen Nachtrag und eine abgeschlossene
   Physiotherapieserie mit sechs Einheiten, Absage, Ersatz, Nachweisen
   und Bericht. Sie prüft die Protokollkette.
   Vor der Sicherung legt das Labor einen zweiten, vollständig
   synthetischen Testdurchlauf an. Die 51 erfundenen Prüfbelege und
   elf Registereinträge bleiben in der isolierten Testinstallation.
   Eine laufende Pilotsimulation ist Bestandteil der Sicherung.
5. Die [Ausfallprobe](../scripts/resilience_trial.py) erstellt zwei
   signierte Offline-Pakete. Das zweite enthält eine absichtlich
   fehlerhafte zusätzliche Datenbankmigration. Das
   [Sicherungsverfahren](wiederanlauf.md) hält die schreibenden
   Dienste an. Es sichert Datenbanken, Konfiguration und passendes
   Paket, prüft die Kopie und startet die Dienste wieder.
6. Nach der Sicherung wird ein weiteres Konto gesperrt. Die Probe unterbricht
   den [Schlüsselwechsel](schluesselwechsel.md), setzt ihn fort und
   prüft die Daten erneut. Die aktuelle Kontenliste wird getrennt
   aufbewahrt. Der [Tresor](tresor.md) übernimmt die Sicherung. Die
   Eingangskopie wird gezielt beschädigt. Das erste Testprojekt wird
   mit beiden Datenvolumes entfernt.
7. Die signierte Freigabe wird an die ausgewählte Sicherung gebunden.
   Das zweite Projekt erhält frische Volumes. Die absichtlich
   scheiternde Migration muss zurückrollen. Die Probe kontrolliert
   das vorherige Schema, das Fehlen der Testtabelle und den Stillstand.
8. Das dritte Projekt wird aus dem ursprünglichen Paket und der
   Tresorkopie aufgebaut. Ein gesperrtes Konto muss vor Freigabe in App
   und Keycloak deaktiviert sein. Die alte Sitzung muss ungültig sein.
   Die Anmeldung mit dem geänderten Kennwort und zweitem Faktor muss
   funktionieren. Die Probe vergleicht Rollen, Akte, Originalbytes,
   Dokumentfreigabe, Modulwerte, Leistungsstand, Absage, Ersatz, Serie
   und Aufgabe mit dem Ausgangsstand. Sie prüft die Protokollkette erneut.

9. Der Pilot muss nach dem Wiederanlauf angehalten sein. Die Testaufnahme
   wird mit HTTP 423 abgelehnt. Die Probe prüft den Wiederherstellungsvorfall
   und beendet die Simulation ausdrücklich mit einer Übergabe.
   Das vor der Sicherung erstellte Prüfprotokoll muss nach dem Rückweg
   wieder lesbar sein. Ein Papiernachtrag aus der Unterbrechung wird
   mit gleicher Vorgangskennung zweimal gesendet. Geprüft werden genau
   ein Eintrag, der Abgleich durch zwei Testrollen und weiterhin sichtbare
   offene Prüfpunkte.
10. Der [Beispielumzug](umzug.md) muss nach zwei Übernahmen denselben
    Bestand liefern. Der [unabhängige Leser](ausstieg.md) prüft
    Ausgabe, Bezüge, Originaldateien, Herkunft und den Pilotvorfall. Die Protokolle enthalten
    ausschließlich synthetische Übungsfälle.

Ein Fehler in einem Schritt beendet die Prüfung mit einem Fehlerstatus. Das
Programm entfernt seine eigenen Container und Volumes sowie temporäre
Sicherungen und Schlüssel. Bei einem harten Abbruch wie einem Stromausfall
die im Protokoll genannten Projektkennungen prüfen. Nur eindeutig zugeordnete
Testressourcen bereinigen.

## Während der Entwicklung

Für noch nicht in Git festgehaltene Änderungen gibt es einen getrennten Aufruf.
Er kopiert die relevanten Quelldateien in das temporäre Verzeichnis und
durchläuft die übrigen Schritte unverändert.

```sh
npm run release:check -- --worktree
```

Für den reinen [Testlauf mit Datenbankpflicht](../scripts/test-required.mjs)
eine eigens dafür bestimmte PostgreSQL-Datenbank verwenden. Die Testrolle
muss Schemas erstellen dürfen.

```sh
TEST_DATABASE_URL=postgresql://localhost/openhealth_test npm run test:release
```

Der Testlauf scheitert bei fehlender Datenbankadresse, Verbindungsfehler,
fehlenden Pflichtdateien der Datenbank- und Webtests, Fehlern, Abbrüchen,
übersprungenen Tests, offenen TODO-Tests oder einem unvollständigen
TAP-Ergebnis. `npm test` bleibt für schnelle lokale Teilprüfungen verfügbar.

## Lokaler Prüfnachweis für Schema 16 vom 15. Dezember 2026

Die Arbeitskopie 3.0.0-alpha.1 bestand `npm run release:check -- --worktree`
mit 343 Anwendungs- und Datenbanktests, 47 Prüfungen der Betriebswerkzeuge
und dem separaten Moduldurchlauf. Der Test verwendete PostgreSQL 17 und
isolierte Compose-Projekte mit synthetischen Konten, einer Testserie und
einer eigenen lokalen Paketsignatur. Eine vorherige Bauprobe hatte fehlende
Testhilfen im Docker-Kontext aufgedeckt. Diese liegen jetzt im Serververzeichnis.

Anmeldung mit zweitem Faktor und Rückkehr in die Anwendung gelangen
auch nach der Wiederherstellung. Der unterbrochene Schlüsselwechsel ließ
sich fortsetzen. Die absichtlich fehlerhafte nächste Migration wurde
zurückgenommen. Schema 16 blieb erhalten. Nach dem Wiederaufbau aus
der Sicherung war die später verhängte Kontosperre in Anwendung und
Keycloak wirksam. Alte Sitzungen blieben ungültig. Die Pilotsimulation
blieb angehalten. Der Papiernachtrag wurde genau einmal übernommen,
der Gesamtausstieg mit dem unabhängigen Leser geprüft.

| Messstrecke | Ein einzelner lokaler Durchlauf |
| --- | --- |
| Alter des Sicherungsstands beim simulierten Ausfall | 37,4 s |
| Wiederaufbau des ursprünglichen Pakets bis zur Betriebsbereitschaft | 95,8 s |
| Ab Beginn des fehlerhaften Updateversuchs einschließlich Rückweg und erneuter Anmeldung | 136,3 s |

Die letzten beiden Zeiträume überlappen sich. Diese Messung gilt für den
lokalen Testbestand. Für die [beiden Standortfälle](standortprobe.md#beide-wege-nach-einer-sicherung-vergleichen)
wurden die fachlichen Daten in gesonderten PostgreSQL-Proben verglichen.
Eine unabhängige Probe in einer realen Praxis und eine verbindliche
Festlegung der Verlust- und Wiederanlaufzeiten stehen aus.

## Lokaler Prüfnachweis für Schema 15 vom 15. Dezember 2026

`npm run release:check -- --worktree` bestand mit der Arbeitskopie
1.6.0-alpha.1 und ausschließlich erfundenen Daten. In den isolierten
Compose-Projekten funktionierten Anmeldung mit zweitem Faktor, Rückkehr
zur Anwendung, Sicherung und Wiederanlauf. Nach einer Unterbrechung des
Schlüsselwechsels blieb die gesamte Serie mit sechs Einheiten lesbar.

Eine absichtlich fehlerhafte nächste Migration scheiterte. Schema 15
blieb erhalten. Das ursprüngliche Paket wurde aus der gesicherten Kopie
auf einem frischen Ziel wiederhergestellt. Eine nach der Sicherung
verhängte Kontosperre galt in Anwendung und Keycloak weiter.
Alte Sitzungen waren ungültig. Die Pilotsimulation blieb angehalten.
Der Papiernachtrag wurde genau einmal übernommen. Die unabhängige
Leseprobe des Gesamtausstiegs bestand.

| Messstrecke | Ein einzelner lokaler Durchlauf |
| --- | --- |
| Alter des Sicherungsstands beim simulierten Ausfall | 47,0 s |
| Wiederaufbau des ursprünglichen Pakets bis zur Betriebsbereitschaft | 88,3 s |
| Ab Beginn des fehlerhaften Updateversuchs einschließlich Rückweg und erneuter Anmeldung | 129,8 s |

Die beiden letzten Messstrecken überlappen sich. Die Zeiten gelten für
den Testrechner und diesen kleinen Bestand. Die [Profilprobe](praxisprofile.md#profilübernahme-und-wiederherstellung-im-labor)
und der [Browserdurchlauf](roadmap-stand.md#lokale-prüfungen-vom-15-dezember-2026)
liefen separat. Die Vor-Ort-Abnahme, eine Lastmessung auf Praxisgeräten
und die Freigabe eines konkreten Git-Stands bleiben offen.

## Pilotsimulation für 0.9

Der [Prüfbericht zu Schema 12](meilenstein-09.md) hält Messwerte und
Grenzen fest. Der erweiterte Lauf mit `npm run rehearsal:check` enthält
zwei zusätzliche Browserproben. Die erste kontrolliert den Entwurf und
gesperrten Start, die zweite den vollständigen Ablauf vom simulierten Start
bis zum Abschluss einschließlich Stopp in einem zweiten Tab. Weitere
Fälle prüft die [API-Testsuite](../server/pilot-control.test.ts).
Die [Anleitung zum Pilotbetrieb](pilotbetrieb.md) beschreibt den Einsatz
im synthetischen Testnetz.

## Erweiterte Generalprobe für 0.6

`npm run rehearsal:check` ergänzt die Datenbankprüfung in Schritt 2 um
die Browserabläufe und den Lasttest mit zehn parallelen Browserkontexten.
Die [Anleitung](generalprobe.md#technische-probe-wiederholen) erklärt
die zusätzlichen Voraussetzungen. Der [Bericht für Schema 11](meilenstein-06.md)
trennt die lokalen Messungen von der offenen Abnahme in einer Praxis.
Der reguläre CI-Aufruf `release:check` lässt Browser und Lastprobe aus.

## Wiederanlaufprüfung für 0.5

Der [Prüfbericht zu 0.5](meilenstein-05.md) hält die Ergebnisse aus
dem lokalen Checkout fest. Weitere Prüfungen für virtuelle
[Anmeldemittel](keycloak-betrieb.md), das HTTPS-Profil und die Bedienung
im Browser laufen separat. Der nachfolgende Abschnitt dokumentiert die
frühere Prüfung von 0.4 mit dem damaligen Sicherungsverfahren.

## Lokaler Prüfnachweis für Schema 10 vom 15. Dezember 2026

Für [0.4](meilenstein-04.md) wurde ein unabhängiges temporäres
Git-Repository mit 178 Quelldateien angelegt und neu geklont.
Die Arbeitskopie des Projekts enthält weiterhin keinen Commit.
In der Testkopie bestanden Build, Typprüfung und 108 von 108 Tests
mit PostgreSQL 17. Die lokalen Prüfungen auf PostgreSQL 16.11
ergaben ebenfalls 108 bestandene Tests. Kein Test wurde ausgelassen.

In beiden isolierten Compose-Projekten funktionierten die Anmeldung
mit Keycloak und TOTP sowie die Prüfung der Protokollkette. Alle vier
Dienste liefen jeweils ausschließlich in internen Netzen. Nach dem
Wiederaufbau stimmten alle oben genannten Werte einschließlich einer
bestätigten und einer noch geplanten Einheit überein. Die frühere
Sitzung war ungültig. Der Abgleich dauerte ab Start der leeren
Datenbanken 39,5 Sekunden. Beschaffung, Installation und Image-Build
sind in dieser Laborzeit nicht enthalten. Quell- und Zielsystem
liefen auf demselben Rechner. Der Test eines physischen Ersatzsystems
und die Prüfung im entfernten Repository stehen aus.

## Lokaler Prüfnachweis für Schema 9 vom 15. Dezember 2026

Die Prüfung lief lokal auf einem Mac mit ARM64,
Node.js 24.0.2, Docker Compose 5.1.0, PostgreSQL 17, Keycloak 26.8.2
und age 1.4.0. Jeder Durchlauf erhielt ein frisches Quellverzeichnis,
neu installierte npm-Abhängigkeiten und eigene Datenvolumes.

| Prüfung | Beobachtung |
| --- | --- |
| Build und Typprüfung | Lokaler Build und Build im Anwendungscontainer erfolgreich |
| Datenbank- und Webtests | Je 88 von 88 bestanden in der Arbeitskopie mit PostgreSQL 16 und im frischen Git-Klon mit PostgreSQL 17. Keine Tests übersprungen. |
| Anmeldung | Erstanmeldung mit Kennwortwechsel und TOTP erfolgreich. Nach dem Import wurden das geänderte Kennwort und ein neuer Einmalcode akzeptiert. |
| Wiederholte Aufnahme | Genau eine Person und eine Folgeaufgabe nach zwei Anfragen mit derselben Vorgangskennung |
| Wiederherstellung | Beide Zielschemata waren leer. Alle oben genannten Vergleichswerte stimmten überein. Die frühere Sitzung war ungültig. |
| Netze und Protokoll | Jeweils vor und nach Wiederherstellung nur interne Netze an den vier Diensten. Die Protokollprüfung ergab in beiden Fällen keine Abweichung. |
| Zeitmessung | 33,7 Sekunden im abschließenden frischen Git-Klon ab Start der leeren Datenbanken bis zum erfolgreichen Abgleich nach Anmeldung, ohne Beschaffung, Installation und Image-Build |
| Negative Einzelprüfungen am Vorgängerstand | Fehlende Testdatenbankadresse, fehlende Pflichtdateien, absichtlich übersprungener Test und nicht sauberer Checkout führten jeweils zum Fehlerstatus. |

Die beiden Compose-Projekte simulieren Quelle und Ersatzsystem auf
demselben physischen Rechner. Die Probe belegt weder die Wiederanlaufzeit
einer größeren Praxis noch die Wiederherstellung nach Verlust der
Hostkonfiguration. Dazu ist der Aufbau auf separater Hardware mit den
gesondert verwahrten Schlüsseln und einer repräsentativen Datenmenge
zu wiederholen. Die Anmeldeprobe verwendet HTTP auf Loopback und einen
synthetischen TOTP-Authenticator. HTTPS im Praxisnetz, Hardware-Schlüssel und
die Oberfläche auf realen Praxisgeräten sind getrennt zu prüfen.

Das Projekt enthielt noch keinen Git-Commit. Deshalb wurde für den
regulären Aufruf ein unabhängiges, temporäres Git-Repository mit den
156 für den Prüflauf erforderlichen Quelldateien angelegt und neu geklont.
Der Standardaufruf lief in diesem Klon vollständig durch. Die optionalen
Browserprüfungen sind separate Testläufe. Im Projekt selbst wurde kein
Commit erstellt. Der GitHub-Job wurde lokal vorbereitet und noch nicht
auf GitHub ausgeführt. Der lokale Nachweis erteilt keine Freigabe für
echte Patientendaten.

## Prüfkandidat 1.0

Auf einem sauberen Stand die [technische Probe](generalprobe.md#technische-probe-wiederholen) einschließlich Browser und Lastmessung wiederholen.
Mit den neuen [Paketwerkzeugen](releasepaket.md) Quellarchiv, Komponenten,
Hinweise und Signaturen prüfen. Die Proben ergänzen den [Modulkatalog](modulkatalog.md),
das [SDK](sdk.md) und die [Abschlussprüfung](abschlusspruefung.md).
Das [Protokoll für einen zweiten Standort](zweiter-standort.md)
bleibt bis zum eigenständigen Versuch offen. Keine Meldung der Testsoftware
ist eine Freigabe für echte Patientendaten.
