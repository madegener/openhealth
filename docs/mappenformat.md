# Austauschformat der Unterlagenmappe · Version 1

Das Format ist ein lokaler Versuchsstand für **synthetische Daten**.
Beispiel und Referenzprogramm sind im [Übungspaket](unterlagenmappe.md)
enthalten. Die [Typen und Laufzeitschemata](../shared/portfolio-format.ts)
und der [Empfänger](empfangsprogramm.md) lassen sich getrennt prüfen.

## Konventionen

Dateien sind UTF-8-JSON. Doppelte Schlüssel, unbekannte Felder und
unbekannte Formate führen zur Ablehnung. Pflichtfelder dürfen nicht
entfallen. Nur ausdrücklich optionale Felder dürfen fehlen.
Kennungen sind kanonische UUIDs in Kleinbuchstaben. Kalendertage verwenden
`YYYY-MM-DD`, Zeitpunkte UTC mit abschließendem `Z`. In der Ausgabe des
Beispiels haben sie Millisekunden. Base64 verwendet das Standardalphabet
mit Auffüllzeichen, ohne Leerzeichen oder Zeilenumbrüche.

## Eine Kopie prüfen

Eine Datei aus der Praxis oder ein Eintrag in `documents` enthält genau
drei Base64-Zeichenketten.

| Feld | Inhalt |
| --- | --- |
| `key` | Öffentlicher RSA-Schlüssel als DER-codierte SubjectPublicKeyInfo. |
| `data` | Exakte UTF-8-Bytes des signierten Kopienobjekts. |
| `signature` | RSASSA-PKCS1-v1_5 mit SHA-256 über die dekodierten Bytes von `data`. |

Vor der Prüfung die Bytes weder neu serialisieren noch normalisieren.
Der SHA-256-Wert der dekodierten Schlüsselbytes in 64 kleinen Hexzeichen
muss über einen getrennt erhaltenen Vergleichswert der richtigen Praxis
zugeordnet werden. Der Leser unterstützt RSA mit 2048 bis 4096 Bit.
Die [Ausgabe aus der Akte](mappen-ausgabe.md) erwartet 3072 oder 4096 Bit.
Die synthetischen Testdateien verwenden 2048 Bit. Das Format stellt keine
öffentliche Vertrauenskette oder Sperrlistenabfrage bereit.

| Signiertes Feld | Bedeutung |
| --- | --- |
| `format`, `synthetic` | Fester Wert `openhealth-copy-v1` und boolesch `true`. |
| `id`, `series`, `version` | Eindeutige Kopie, zusammengehörige Reihe, Ganzzahl von 1 bis 99999. Die Reihe verbindet Fassungen ohne Verweis auf sonstige Akteninhalte. |
| `kind` | `appointment`, `report`, `plan` oder `correction`. |
| `subject` | Objekt aus `name` und `birthDate`. Kein Abgleich allein über den Namen. |
| `source`, `author`, `title` | Ausstellende Praxis, verfassende Person und Bezeichnung. |
| `createdAt`, `eventDate` | Erstellungszeit und Ereignistag. Bei unklarem Ereignistag ausdrücklich `null`. |
| `body` | Text der freigegebenen Kopie, 1 bis 16000 UTF-16-Codeeinheiten, Zeilenumbrüche LF oder CRLF möglich. |
| `reason` | Änderungsgrund bis 1000 Zeichen. Bei einer Berichtigung oder einer Folgefassung Pflicht, sonst optional. |
| `corrects` | Nur bei einer Berichtigung erforderlich und zulässig. Kennung des Originals derselben Quelle, Person, Reihe und Fassung. |

Einfache Textfelder sind einzeilig, nicht leer und auf 200 UTF-16-Codeeinheiten
begrenzt, sofern oben nichts anderes angegeben ist. Steuerzeichen und
bidirektionale Umschaltungen sind unzulässig. Persönliche Anmerkungen,
Anmeldedaten, Portalverweise, weitere Dateien und interne Bezüge zur Akte
sind keine Felder einer Kopie.

## Gezielte Ausgabe

| Feld | Inhalt |
| --- | --- |
| `format`, `synthetic` | `openhealth-delivery-v1` und `true`. |
| `id`, `recipient`, `channel` | Kennung dieser Ausgabe, Name der Empfangsstelle, `file` oder `paper`. |
| `documents` | 1 bis 30 verschiedene signierte Einzelkopien. |

Jede Ausgabe erhält eine neue Kennung. Ein erneuter Versuch mit derselben
Datei behält die Kennung und alle Bytes. Die Vorschau zeigt eine lesbare
Fassung mit sämtlichen Sachangaben, Kennungen und Fingerabdrücken sowie
bei Dateiausgabe den exakten JSON-Inhalt. Die lesbare Textdatei dient dem
Vergleich. Zur Signaturprüfung die strukturierte Fassung verwenden.
Die äußere Hülle mit Empfänger und Umfang ist unsigniert. Deshalb
Dateiinhalt, SHA-256 der exakten Datei und beabsichtigte Übergabe vor der
Übernahme abgleichen. Eine Kopie lässt sich auch von anderen Personen lesen,
die Zugriff auf die Datei erlangen.

Das Referenzprogramm prüft diese Angaben in einem eigenen Prozess. Es
hält verifizierte Kopien von der expliziten Zuordnung getrennt. Nur eine
zugeordnete und ausgewählte Unterlage erscheint in der lokalen Akte des
Versuchs. Eine vorauseilende Berichtigung bleibt offen, bis ihr Original
übernommen ist und die Berichtigung erneut geprüft wird. Eine erneute
Übernahme derselben Kennung mit anderen Daten ist gesperrt.

## Beleg

| Feld | Inhalt |
| --- | --- |
| `format`, `synthetic` | `openhealth-receipt-v1` und `true`. |
| `deliveryId`, `recipient`, `channel` | Müssen zu genau einer gespeicherten Ausgabe passen. |
| `issuedAt`, `revision` | Zeitstempel und positive, fortlaufende Belegfassung. |
| `documents` | Jede ausgegebene Kennung genau einmal, als Objekt aus `id`, `status` und `note` bis 500 Zeichen. |

Ohne Beleg bleibt der Eingang unbestätigt. `pending` bestätigt den
Eingang bei offener Übernahme. `accepted` steht für eine Übernahme
oder zugeordnete Berichtigung. Die Mappe ignoriert identische oder ältere
Fassungen. Sie verwirft widersprüchliche Belege derselben Fassung, falsche
Kennungen und eine Rückstufung von übernommen auf offen. Die zunächst
unsignierten Belege erfordern einen manuellen Abgleich. Ein Ausdruck
ohne digitale Daten kann über die gedruckten Kennungen einen eigenen
Eingangsbeleg erhalten.

## Private Datei

Nur der Leser schreibt `openhealth-folder-v1`. Ein zufälliger
256-Bit-Schlüssel verschlüsselt den privaten Inhalt mit AES-GCM. Zwei
getrennte AES-GCM-Hüllen schützen diesen Schlüssel. Der Kennwortweg
verwendet PBKDF2-HMAC-SHA-256 mit 600000 Iterationen und zufälligem
16-Byte-Salt. Der zweite Weg verwendet den zufälligen 256-Bit-
Wiederherstellungsschlüssel. Jede Verschlüsselung erhält eine zufällige
12-Byte-IV. Die Kopfdaten einschließlich beider Hüllen sind als Zusatzdaten
an den Inhalt gebunden. Die [Implementierung](../shared/portfolio-lock.ts)
legt Reihenfolge und Kodierung fest. Beim Öffnen prüft der Leser auch
die eingebetteten Signaturen erneut.

Die private Datei enthält höchstens 150 Kopien, 500 Vermerke und
500 Ausgaben mit letztem Beleg. Die gemeinsame Grenze beträgt 30 MiB
unverschlüsselte Nutzdaten. Es gibt keinen Abgleich mit einem Server.
Eine ältere, in sich gültige Dateikopie lässt sich weiterhin öffnen.
Die Person muss die aktuelle Datei erkennen und selbst sichern.

Seit 7.0 enthält dieselbe verschlüsselte Hülle den strikten Inhalt
`openhealth-personal-v2`. [Home](home.md) ergänzt das Tagebuch und bis zu
200 eigene Fragen mit insgesamt 500 verschlüsselten Ausgaben und Belegen.
Beim Öffnen werden die konkreten Planverweise, Einladungen, Fragen, Anlagen
und Antworten abgeglichen. Der Termincode bleibt im geschützten Inhalt.
Die alte innere Fassung `openhealth-personal-v1` wird ohne Tagebuch und
Gesprächsverlauf eingelesen. Beim Sichern entsteht eine neue Datei.
Ein Leser von 6.0 kann diese nicht öffnen. Der unabhängige Austausch der
signierten Dokumente und Berichtigungen behält sein bisheriges Format.

Seit 8.0 speichert der Leser den Inhalt `openhealth-personal-v3` in
derselben Hülle. Beim Öffnen von v1 und v2 fehlen Termine im privaten
Tagesplan, Begleitungen und Kopplungen. Signierte Terminkopien verbleiben
in der Zeitleiste. Sie lösen keine Abfahrt aus. Nach erneutem Sichern
ist der Leser aus 8.0 erforderlich. Die ursprüngliche Mappe behalten.

- `household` enthält bis zu 500 persönliche Termine mit letztem Stand,
  möglicher Vorfassung, eigener Abholfassung und jeweiligem Hinweis.
  Dazu kommen die Regel und optional der Kanal mit letztem Signalplan.
  Ein überholter Plan bleibt zur Kontrolle markiert, bis eine aktuelle
  Ausgabe erstellt wurde. Ob sie auf der Steuerung eingelesen wurde,
  muss die Person dort prüfen.
- `rides` enthält bis zu 500 Anfragen einschließlich privater Bezeichnungen
  und Codes sowie höchstens einen Zeitvergleich. Eine offene oder zugesagte
  Fahrt muss zur aktuellen Abholung passen. Beim Einlesen werden Kennungen
  und Fassungen sowie Tag und Uhrzeit verglichen.
- Die [Haushaltsprobe](haushalt.md) erklärt die getrennten Austauschdateien.
  Die verschlüsselte Hülle schützt weder deren Klartext noch alte Stände.
  Den bisherigen Dateistand und die aktuelle Steuerung vor dem Wechsel prüfen.
