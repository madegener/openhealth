# Einzelne Kopien für die persönliche Unterlagenmappe ausstellen

**6.0 Alpha · Ausschließlich für erfundene Akten.** In der
[Patienten-App](patienten-app.md) und unter **Patienten → Testakte →
Unterlagenmappe** lässt sich der Offline-Leser herunterladen. Für die
Übungen mit bereits signierten Beispielen ist kein eigener Ausgabeschlüssel
erforderlich. Die Praxis kann die persönliche Mappe und private Fragen
der Person nicht öffnen.

## Eine Kopie prüfen und mitgeben

1. Als Praxisleitung die richtige Akte öffnen. Unter **Unterlagenmappe**
   die gewünschte Unterlage anhand von Datum, Fassung und Erfassungszeit
   wählen. Bei gleichem Namen das Geburtsdatum persönlich abgleichen.
   Eine ungeklärte mögliche Dublette verhindert die Ausgabe.
2. **Kopie prüfen** öffnen. Ausstellende Praxis, verfassende Person,
   tatsächlichen Wortlaut und etwaige Berichtigungen prüfen. Die Vorschau
   unter **Kennungen und Signaturschlüssel** enthält die exportierten
   Kennungen. Stimmen die Angaben nicht oder nennt der Freitext andere
   Personen, die Ausgabe abbrechen und die Quelle klären.
3. Identität, Drittangaben und Übergabeweg einzeln bestätigen. **Signieren
   und laden** gibt genau eine unverschlüsselte Kopie als
   `OpenHealth-Kopie.json` aus. Die Signatur schützt den Inhalt vor
   unbemerkten Änderungen. Die Datei enthält Name und Geburtsdatum im
   lesbaren Datenformat. Ausschließlich einen geschützten Speicherort
   verwenden und die Kopie persönlich übergeben.
4. Den SHA-256-Fingerabdruck der Praxis über einen getrennten Weg
   übermitteln und beim Laden mit dem vom Leser angezeigten Wert
   vergleichen. Der Fingerabdruck gehört zum öffentlichen Schlüssel
   der Praxis. Ein Schlüssel in der Datei allein belegt keine Identität.
5. Bei Berichtigungen den **Originalbericht** und jede bestätigte
   **Berichtigung** einzeln prüfen und mitgeben. Die Mappe benötigt das
   Original vor der Berichtigung. Die Vorschau einer geänderten Auswahl
   erneut öffnen. Die Person entscheidet über die Weitergabe in ihrer
   eigenen Mappe.

Die Bestätigungen protokollieren einen Prüfschritt. Die Anwendung kann
Namen Dritter im Freitext nicht selbstständig zuverlässig erkennen.
Der Download belegt die Ausgabe durch die Praxis. Die Übergabe an die
Person und der Empfang in der neuen Praxis sind getrennte Schritte.

## Welche Inhalte stehen zur Wahl?

| Quelle | Ausgabe und Grenzen |
| --- | --- |
| Termin | Datum, Uhrzeit und aktueller Status aus dem Kalender. Der jüngste belegte Terminstand liefert Verfasser und Erfassungszeit. Ein Alttermin ohne zugehöriges Protokollereignis fehlt in der Auswahl. Raum, interne Notizen und Absagegründe bleiben in der Praxis. |
| Übungsplan | Aktuell freigegebene Fassung einer Serie einschließlich Häufigkeit und Dauer. Ausgaberechte und Gültigkeit entsprechen dem Ausdruck. Nach Rücknahme, Ablauf oder Nachtrag scheidet die Fassung aus. Eine Folgefassung benennt geänderte Felder oder eine erneute Freigabe. Der Plan enthält keine frei ergänzte medizinische Begründung, Fragen oder Zugangscodes. |
| Bericht | Nur ein Abschlussbericht, auf den sich eine abgeschlossene Serie ausdrücklich bezieht. Die Ausgabe enthält das Datum und den Text des Berichts. Zwischenbefunde und interne Sitzungsnotizen bleiben in der Akte. |
| Berichtigung | Ein bestätigter Eintrag der Art **Berichtigung** am betreffenden Abschlussbericht. Originalkennung, Fassung, Grund und Text bleiben verbunden. Ein Datum aus Freitext wird nicht als Bezugsdatum interpretiert. Ein Nachtrag oder eine persönliche Prüfbitte ist keine Berichtigung. |

Die Serienfunktionen greifen auf aktivierte Module mit dem Serienvertrag
zu. Sie benötigen Leserechte für alle zugehörigen Formulare. Für Pläne
gilt zusätzlich das Schreibrecht auf das Planformular. Die Schalter
`exercises` und `handover` begrenzen die jeweiligen Quellen.
Die gesamte Ausgabe erfordert die aktive Patienten-App, praxisweiten
Leitungszugriff, Lesezugriff auf Patienten und Kalender, Lese- und
Schreibzugriff auf die Akte sowie `core.export.run`. Während einer aktiven
oder angehaltenen Pilotsimulation ist die Ausgabe gesperrt.

## Den Ausgabeschlüssel einer Testpraxis einrichten

Jede Testpraxis erhält einen eigenen RSA-Schlüssel mit 3072 oder 4096 Bit
und Exponent 65537. Ausschließlich für diesen Zweck einen neuen privaten
PKCS#8-Schlüssel erzeugen. Das folgende Beispiel legt ihn außerhalb des
Projektordners in einem neuen, privaten Verzeichnis ab. Den Pfad für
spätere Starts festhalten und den Schlüssel gesondert sichern. Beim
Neustart dieselbe Datei verwenden.

```sh
umask 077
mappe_dir="$(mktemp -d "$HOME/openhealth-mappe.XXXXXXXX")" &&
export MAPPE_KEY_PATH="$mappe_dir/ausgabe.pem" &&
openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:3072 -out "$MAPPE_KEY_PATH" &&
openssl pkey -in "$MAPPE_KEY_PATH" -pubout -outform DER | openssl dgst -sha256
```

Der letzte Befehl erzeugt den Vergleichswert über den öffentlichen
Schlüssel im DER-Format SPKI. Für die lokale Entwicklung vor dem Start des
API-Prozesses im selben Terminal setzen.

```sh
export OPENHEALTH_PORTFOLIO_SIGNING_KEY_FILE="$MAPPE_KEY_PATH"
```

Für eine **getrennte** Compose-Testinstallation eine zusätzliche lokale
Datei `compose.mappe.yaml` verwenden. Nur die Anwendung erhält den
schreibgeschützten Dateizugriff. Das Konto `node` im Container muss die
Datei lesen können. Eigentümer und Berechtigungen der eingebundenen Datei
auf dem Testsystem prüfen. Gruppen- oder Weltzugriff sperrt die Ausgabe.

```yaml
services:
  app:
    environment:
      OPENHEALTH_PORTFOLIO_SIGNING_KEY_FILE: /run/openhealth/portfolio.pem
    volumes:
      - type: bind
        source: ${MAPPE_KEY_PATH:?Absoluten Pfad zum Testschluessel setzen}
        target: /run/openhealth/portfolio.pem
        read_only: true
        bind:
          create_host_path: false
```

Die Konfiguration mit `docker compose -f compose.yaml -f compose.mappe.yaml
config --quiet` prüfen. Beim Start der Laborinstallation beide
`-f`-Angaben wiederverwenden. Der API-Prozess liest beim Start einen
absoluten Pfad zu einer regulären Datei mit Modus 0400 oder 0600.
Bei nicht gesetztem Pfad bleibt die Ausgabe deaktiviert. Bei falscher
Datei zeigt die Oberfläche **Ausgabeschlüssel prüfen**. Die Anwendung
erzeugt dabei keinen Ersatzschlüssel.

Eine normale Datenbanksicherung enthält den getrennt eingebundenen
Schlüssel nicht. Nach einem Wiederanlauf in einer isolierten Kopie
Schlüsseldatei, Fingerabdruck und Praxisnamen abgleichen. Eine
Schlüsseländerung oder Umbenennung der Praxis kann die Zuordnung zur
früheren Quelle verhindern. Die unabhängige erneute Zuordnung ist offen.
Eine Rücknahme des Portalzugangs löscht keine ausgehändigten Kopien.

## Automatische Prüfung

Der [API-Vertrag](../server/openapi-portfolio.json) beschreibt die
Vorschau und die bestätigte Ausgabe. Die Kennungen für die Mappe sind
von den internen Aktenkennungen getrennt. Das Protokoll führt Sichtung,
Prüfung und Signaturausgabe mit Kennung und Prüfwert. Bei einem bereits
ausgegebenen Dokument verhindert ein abweichender Inhalt unter derselben
Kennung eine erneute Signatur.

Nach [Einrichtung der Testumgebung](freigabe.md) die folgenden Befehle
mit einer getrennten Testdatenbank ausführen. Die Tests erzeugen ihre
eigenen kurzlebigen Schlüssel. Der API-Test stellt zwei Planfassungen,
den Bericht nach sechs dokumentierten Terminen und eine spätere
Berichtigung aus. Das [Empfangsprogramm](empfangsprogramm.md) liest die
ausgewählten Kopien in einem eigenen Prozess und gibt die Belege zum
Abgleich zurück. Dafür werden Python 3 mit SQLite und OpenSSL benötigt.

```sh
node --import tsx --test server/portfolio-issuer.test.ts
node --import tsx --test scripts/portfolio-issuer-browser.mjs
```
