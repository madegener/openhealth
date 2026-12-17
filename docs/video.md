# Videosprechstunde im lokalen Test

Für [Ziel 14.0](roadmap-10-20.md#140--videosprechstunde-aus-dem-kalender) können zwei Browser Bild und Ton per WebRTC austauschen. Die Kalenderfunktion bleibt ohne Videodienst nutzbar. Diese Erprobung ist auf erfundene Fälle beschränkt. Ein zertifizierter Anbieter, die Anbindung an dessen Testzugang und die Freigabe für den Praxisbetrieb stehen aus.

## Einen Testtermin durchführen

1. In einer getrennten Testinstallation mit `SEED_DEMO=true` als Praxisleitung unter **Kalender → Videosprechstunde** den Testdienst aktivieren. Während eines aktiven oder pausierten Piloten ist der Videotest gesperrt.
2. Einen offenen Einzeltermin für die eigene Person wählen. Die zuständige Fachkraft braucht Schreibrechte für Kalender und Akte. Die Uhrzeit und Terminart kommen aus dem Kalender. Termine aus Verordnungsserien bleiben in ihrem eigenen Ablauf.
3. **Einladung erstellen** und den nur einmal angezeigten Link direkt an die Testperson weitergeben. Bei Verlust die Einladung zurückziehen und neu erstellen. Eine Umbuchung, eine Absage oder eine andere Änderung am Termin sperrt den bisherigen Link automatisch.
4. Die Testperson öffnet den Link in einem eigenen Browserfenster. Beide Seiten prüfen Bild und Ton. Erst nach **Im Wartezimmer anmelden** erhält der Gast einen Prüfcode. Die Fachkraft prüft Identität und Termin über einen getrennt vereinbarten Weg, gibt den Code ein und lässt den Gast ein. Der Code allein belegt keine Identität.
5. Für die Abbruchprobe **Verbindung unterbrechen** wählen. Beide Seiten prüfen erneut Kamera und Mikrofon und wiederholen die Anmeldung mit neuem Code. Alternativ kann die Fachkraft einen Rückruf vermerken oder zur Umbuchung wechseln. Rückruf und Terminvereinbarung führt das Team selbst durch.
6. Nach einer erfolgreichen Verbindung tatsächliche Dauer, Verlauf und Abrechnungsweg zur Prüfung eintragen. **Protokoll bestätigen** speichert einen verschlüsselten Akteneintrag, schließt den Termin und sperrt die Einladung. Eine Leistung, Rechnung oder Kontingentbuchung entsteht dabei nicht. Die Abrechnungsprüfung ist ein eigener Arbeitsschritt.

## Testgrenzen und Fehlerfälle

- Die Browser benötigen einen sicheren Kontext. Für zwei Fenster auf demselben Rechner genügt localhost. Für ein zweites Gerät im Praxisnetz brauchen beide eine erreichbare HTTPS-Adresse der Testinstallation. Die Browser müssen sich direkt erreichen können. OpenHealth betreibt in dieser Probe keinen Relay-Dienst und verwendet keine externen ICE-Server. Wie bei direkten WebRTC-Verbindungen können Netzadressen für die Gegenseite sichtbar sein.
- Der Link enthält einen zufälligen, auf 24 Stunden begrenzten Zugang im URL-Fragment. Der Gastzugang entfernt das Fragment nach dem Laden. Das Gastfenster sendet keine Praxis-Cookies und erhält weder Namen noch Akten- oder Kalenderdaten. Die Datenbank enthält nur den Hash des Zugangscodes. Pro Termin gilt höchstens eine Einladung, pro Einlass genau ein Gastfenster und ein zugehöriges Behandlungsfenster.
- Der Praxisserver übermittelt die Verbindungsbeschreibungen über den separaten Videokanal. Er hält sie höchstens eine Minute im Arbeitsspeicher eines einzelnen Serverprozesses. Nach dem Einlass übertragen die Browser Bild und Ton direkt. OpenHealth zeichnet keine Medien auf und übergibt keine Gesprächsdaten an die KI.
- Beide Fenster prüfen die Berechtigung regelmäßig. Eine abgewiesene Anfrage oder ein Zeitablauf stoppt lokal Bild und Ton. Bei unsicherem Sperrstatus den Zugang nach Wiederkehr des Praxisservers erneut prüfen und die Einladung zurückziehen. Bei einem Ausfall bleiben unbestätigte Sitzungen ohne Akteneintrag. Die Praxisleitung kann über **Testdienst verwalten** sämtliche Einladungen der Installation sperren. Nach einer Wiederherstellung wird der Testdienst deaktiviert.

## Wiederholbare Tests

Die Tests brauchen eine separate PostgreSQL-Testdatenbank in `TEST_DATABASE_URL`. Der Browsertest setzt zusätzlich den aktuellen Web-Build und Playwright mit Chromium voraus. Er nutzt zwei getrennte Browserkontexte sowie künstliche Kamera- und Mikrofonspuren. Die mobile Ansicht simuliert einen 375 Pixel breiten Bildschirm.

```sh
node --import tsx --test server/video.test.ts
node --import tsx --test scripts/video-browser.mjs
```

Die Tests prüfen unter anderem doppelte Einladungen, Terminwechsel, die Trennung zweier Räume, fehlende Rechte, eine unterbrochene und wiederaufgenommene Verbindung sowie die einmalige Zuordnung des Protokolls zur richtigen Akte. Ein Versuch mit zwei physischen Geräten und der unabhängigen Gegenstelle bleibt offen.
