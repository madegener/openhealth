# Dokumente · Eingang bis Ausgabe

Beim Hochladen vor der Aufnahme den [Dokumentbereich](vertrauliche-dokumente.md) auswählen. Für die spätere [Suche und Texterkennung](suche.md) gilt dieselbe Zugriffsgrenze.

Stand für Tests mit synthetischen Daten ab Schema 9. Für die Erprobung
zwei Testpersonen und harmlose Beispieldateien verwenden. Die Praxis muss
vor einem späteren Betrieb das Eingangsverfahren, den Schadsoftwareschutz,
die Zuständigkeiten sowie Aufbewahrungs- und Löschregeln festlegen.

## Mehrere Dateien vor der Zuordnung sichten

Im **Dokumenteneingang** über **Dateien auswählen** bis zu 20 PDF-, PNG-
oder JPEG-Dateien mit jeweils höchstens 10 MiB öffnen. Der Browser braucht
HTTPS oder localhost für die lokale Prüfsumme. Die Liste besteht nur im
Speicher dieser Ansicht. Beim Verlassen oder über **Lokale Liste leeren**
entfällt sie. Die lokalen Originale und bereits übertragenen Dateien bleiben
erhalten. Noch offene Dateien bei Bedarf am selben Arbeitsplatz neu auswählen.

1. Jeden Scan einzeln auswählen und das Original am vorgesehenen Eingang
   vergleichen. Für Bilder gibt es eine lokale Vorschau. Bei PDFs zeigt
   die Ansicht höchstens 40 einfache Textstellen aus dem ersten MiB an.
   Sie führt keine PDF-Funktionen aus. Der Auszug kann leer, unvollständig
   oder irreführend sein. Immer alle Seiten des Originals prüfen.
2. **Doppelt im Stapel** verweist bei identischen Bytes auf die erste
   Datei, auch wenn sie anders heißt. Nur die erste ist zuordenbar.
   Unklare Identität über **Unklar**, fehlende Lesbarkeit über
   **Unleserlich** zurückstellen. Beides bleibt lokal. Nach Klärung
   über **Erneut prüfen** neu beginnen oder einen lesbaren Scan besorgen.
3. Über **Akte suchen** eine Person ausdrücklich auswählen. Die Suche
   verwendet das berechtigte Patientenverzeichnis. Bei gleichem Namen
   das Geburtsdatum vergleichen und vom Original eingeben. Bei mehreren
   sichtbaren Akten mit gleichem Namen und Geburtsdatum die Stammdaten
   zuerst klären. Der Eingang sperrt diese Zuordnung.
4. Den Dokumentbereich bewusst wählen. Fehlen die Rechte für vertrauliche
   Dokumente, solche Unterlagen zurückstellen. Erst nach dem Abgleich die
   Bestätigung setzen und **In Quarantäne aufnehmen** wählen. Für die
   nächste Datei sind Person, Bereich und Prüfung neu festzulegen.
5. Der Server erhält zunächst die bestätigten Angaben mit Dateiname und
   SHA-256. **Doppelt in Akte** stoppt die Übertragung bei identischem
   Inhalt in einer sichtbaren Fassung dieser Akte, einschließlich bereits
   zurückgewiesener Fassungen. Die Prüfung umfasst weder fremde Akten noch
   verborgene Dokumente. Ein neu eingescannter oder geänderter Inhalt kann
   eine andere Prüfsumme haben.
6. Weitere Dateien sichten, bevor **Zur Prüfung** die gewählte Akte
   öffnet. Dort jede übertragene Datei wie unten beschrieben prüfen.
   Ein unklarer Übertragungsstand erfordert zuerst den Abgleich in der Akte.

Die [Schnittstelle](../server/openapi-documents.json) prüft beim Upload
die Zuordnung, den Aktenstand, den Bereich und den Dateiinhalt erneut.
Der Nachweis gilt fünf Minuten in derselben Sitzung. Direkte Einzeluploads
in der Akte und Folgeversionen behalten ihren bisherigen Ablauf.
Die Prüfung des Dateiformats ersetzt keinen Schadsoftwareschutz.

### Laborprobe mit zwei gleichnamigen Personen

Zwei künstliche Akten mit gleichem Namen und unterschiedlichen Geburtsdaten
anlegen. Einen gut lesbaren Scan, eine umbenannte Kopie davon und eine
unleserliche Seite auswählen. Die Kopie muss gesperrt bleiben, die dritte
Seite lokal zurückstellen. Bei der ersten Datei die falsche Akte auswählen
und das Geburtsdatum vom Original eingeben. Die Übertragung muss gesperrt
bleiben. Nach bewusster Auswahl der passenden Akte ausschließlich diese
Datei vertraulich in Quarantäne aufnehmen. Die andere Akte bleibt leer.
Ein Konto ohne vertrauliches Leserecht sieht auch nach der Freigabe weder
die Datei noch einen Dublettenhinweis für den vertraulichen Inhalt.

## Eine Datei aufnehmen

1. In der Patientenakte Namen und Geburtsdatum vergleichen. Unter
   **Dokumente → Hochladen** eine PDF-, PNG- oder JPEG-Datei von höchstens
   10 MiB auswählen. **In Quarantäne aufnehmen** bestätigt die Zielakte.
2. Unter **Prüfen** den Dateinamen, den Zeitpunkt, die hochladende Person
   und die SHA-256-Prüfsumme mit der vorliegenden Quelle abgleichen. Auch
   das Original selbst am vorgesehenen sicheren Eingang prüfen.
3. Bei passender Zuordnung die Quelle eintragen, die Prüfung bestätigen
   und **Freigeben** wählen. Eine automatische Folgeaufgabe für
   „Dokument abgelegt“ entsteht erst mit dieser Entscheidung.
4. Eine unpassende Datei über **Zurückweisen …** mit Begründung aus der
   Bearbeitung nehmen. Bei einer fehlerhaften Dateiprüfung steht nur die
   Zurückweisung zur Verfügung. Das Original bleibt verschlüsselt erhalten.

| Status | Was erlaubt ist |
| --- | --- |
| Quarantäne | Metadaten prüfen, freigeben, zurückweisen oder durch die Leitung neu zuordnen |
| Gesperrt | Prüfergebnis ansehen und begründet zurückweisen |
| Freigegeben | Vorschau, Download, Ausgabe und eine weitere Version. Die Leitung kann eine falsche Zuordnung berichtigen. |
| Zurückgewiesen | Entscheidung nachvollziehen und bei Bedarf eine neue Version aufnehmen. Keine Ausgabe. |

Die Aktenkopie bleibt gesperrt, solange eine Datei in Quarantäne oder
gesperrt ist. Sie berücksichtigt alle freigegebenen Versionen. Eine
gezielt gekürzte [Ausgabe](aktenkopie.md) ändert keine Originale.
Downloads der freigegebenen Dateien und ZIP-Kopien sind unverschlüsselt.
Bereits heruntergeladene Kopien bleiben auch nach einer Neuzuordnung am
Zielgerät. Eine fehlerhafte Weitergabe muss gesondert behandelt werden.

## Neue Version und Korrektur

**Details → Neue Version** hängt die nächste Fassung an die letzte
abgeschlossene Version an. Jede Fassung erhält eine eigene Kennung,
Prüfsumme, Quelle und Prüfentscheidung. Zwei konkurrierende neue Versionen
auf derselben Grundlage führen zu einem Konflikt. Die erste bleibt erhalten.

Bei einer falschen Akte wählt die **Praxisleitung** unter **Details** oder
**Prüfen** die Aktion **Zuordnung ändern**. Die neue Person suchen, beide
Geburtsdaten prüfen, einen Grund eintragen und die Zuordnung bestätigen.
Nur die gewählte Fassung wechselt die Akte. Die Anwendung bindet Dateinamen
und Inhalt kryptografisch an die neue Akte und schickt die Datei dort als
erste Version einer eigenen Reihe wieder in Quarantäne. Die übrigen Fassungen
bleiben an ihrem bisherigen Ort. Die Leitung kann die früheren Entscheidungen
und Zuordnungen in der Zielakte unter **Verlauf** einsehen. Die API schreibt
Protokolleinträge zu beiden Akten. Für eine Rückkehr dasselbe Verfahren mit
der ursprünglichen Zielakte wiederholen.

## Rechte und technische Grenzen

- Wer Dokumente nur lesen darf, sieht ausschließlich freigegebene Fassungen.
  Für Eingang, Prüfung und Zurückweisung ist zusätzlich das Schreibrecht
  erforderlich. Eine zweite, unabhängige Person ist technisch nicht
  vorgeschrieben. Befristete und behandlungsbezogene Aktenrechte gelten auch
  bei Vorschau, Download und direktem Zugriff. Nur die Praxisleitung kann
  Daten zwischen Akten verschieben und die Entscheidungshistorie einsehen.
- Bei der Umstellung auf Schema 9 werden ältere Originaldateien geprüft und
  in Quarantäne übernommen. Die Herkunft ist zunächst „Altbestand“.
  Fehlende Freigaben müssen nachgeholt werden. Vor dem Upgrade die
  [Sicherung und Schlüssel](data-protection.md) prüfen.
- Der lokale Filter bewertet Signatur, Endung und ausgewählte Strukturmerkmale.
  Er prüft bei PNG auch Blockprüfsummen, bei JPEG die Rahmenangaben, bei
  Bildern höchstens 10.000 Pixel je Seite und 20 Millionen Pixel insgesamt.
  Bei PDF akzeptiert er einfache Dateien mit klassischer Querverweistabelle.
  Erkannte aktive Bestandteile, Verschlüsselung oder eingebettete Objekte
  führen zur Sperre. Auch gültige, komplexere Dateien können betroffen sein.
  **Es gibt keinen integrierten Virenscanner.** Der Filter kann gefährliche
  oder fehlerhafte Dateien übersehen.
- Die Bildvorschau zeichnet freigegebene PNG- und JPEG-Dateien auf eine
  Zeichenfläche. Für PDF werden höchstens 40 einfache Textfragmente aus dem
  ersten MiB als Klartext angezeigt. Layout, Bilder und komprimierter Text
  fehlen. Bei Scans kann der Auszug leer sein. Es wird kein PDF eingebettet.
- Die [API](../server/openapi-documents.json) prüft beim Freigeben und
  Umhängen die gelesene Revision. Beim Upload, bei der Entscheidung und beim
  Umhängen unterstützt sie dieselbe Vorgangskennung bei einem erneuten
  Übertragungsversuch in derselben Sitzung. Nach einem Nutzerwechsel oder
  Neuladen zuerst den tatsächlichen Stand kontrollieren.

[Integrationstests](../server/documents.test.ts) prüfen Quarantäne,
Freigabe, Rückweisung, Originalbytes, Vorschau, Versionskonflikte,
Neuzuordnung, Altbestände und Prüfsummen in einer getrennten PostgreSQL-Datenbank.
