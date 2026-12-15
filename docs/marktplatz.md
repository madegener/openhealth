# Lokaler Marktplatz und getrennte Sperrliste

**Labor für 3.3 und 4.0 mit synthetischen Daten.** Die Praxisleitung verwaltet
bis zu acht getrennte Verzeichnisse unter **Marktplatz**. Die technische
Betreuung stellt dafür geprüfte Lesekopien am Praxisserver bereit. Die
Anwendung lädt keine Pakete aus dem Internet. Eine Praxis kann ihr eigenes
Verzeichnis herausgeben.

## Einen Stand veröffentlichen

Die [Community-Anleitung](community.md) beschreibt den bisherigen
Ed25519-Vertrauensweg. Für dieses Beispiel in einer Arbeitskopie mit den
Entwicklungsabhängigkeiten und einem neuen Testschlüssel arbeiten. Der
Herausgeber führt die ersten Schritte in einem eigenen privaten Ordner aus.

```sh
umask 077
LAB="$(mktemp -d)"
node scripts/signature.mjs keygen "$LAB/praxis.key"
cat > "$LAB/pakete.json" <<'JSON'
[
  {
    "kind":"module","id":"sprachwerkstatt","version":"1.0.0",
    "maintainedUntil":"2029-12-31","compatible":["4.0"]
  },
  {
    "kind":"profile","id":"aufnahme","version":"1.0.0",
    "name":"Erstgespräch","author":"Testteam","source":"Musterpraxis",
    "maintainedUntil":"2029-12-31","compatible":["4.0"],
    "profile":{"format":"openhealth-profile","version":1,"items":[
      {"kind":"template","name":"Erstgespräch","text":"Gespräch in {{Raum}}"}
    ]}
  }
]
JSON
node --import tsx scripts/community.mjs publish --catalog praxis --revision 1 \
  --key "$LAB/praxis.key" --out "$LAB/stand-1.json" \
  --module docs/examples/sprachwerkstatt --listings "$LAB/pakete.json"
```

Der Zusatz `--listings` ist Teil der Signatur. Für ein Formular
`"kind":"form"` angeben und dessen Manifest ebenso über `--module`
mitgeben. Kennung und Version müssen übereinstimmen. Deklarative
API-1-Formulare unterliegen denselben Einschränkungen wie im Community-
Verzeichnis. Das Pflegeende gilt einschließlich des genannten UTC-Tags.
Die kompatiblen Versionslinien vergleichen Haupt- und Nebenversion der
Anwendung. Beides sind Angaben des Herausgebers. Bei alten Verzeichnissen
ohne Zusatz zeigt die App fehlende Angaben und prüft das Manifest gegen
die unterstützte API. Pro Verzeichnis sind höchstens 32 Module und 32
Zusatzangaben erlaubt. In Profilen nur geprüfte leere Bausteine bereitstellen.
Text und Bezeichnungen auf Personenbezug und Geheimnisse prüfen.

## Quellen einrichten und verwalten

Den öffentlichen Prüfschlüssel und dessen Fingerabdruck unabhängig
bestätigen. Der private Schlüssel verbleibt beim Herausgeber. Für den
folgenden Teil der Probe sind nur der öffentliche Schlüssel und der
signierte Stand aus dem ersten Schritt nötig. Mit `init` entsteht der lokale
Spiegel der Praxis. Der App werden nur Kopien der öffentlichen Dateien
schreibgeschützt bereitgestellt.

```sh
WORK="$(mktemp -d)"
node --import tsx scripts/community.mjs init --catalog praxis \
  --key "$LAB/praxis.key.pub" --file "$LAB/stand-1.json" --store "$WORK/spiegel"
export OPENHEALTH_MARKETPLACE_DIR="$WORK/freigaben"
export OPENHEALTH_MARKETPLACE_RECOVERY_DIR="$WORK/abgleich"
mkdir -p "$WORK/freigaben/praxis" "$WORK/abgleich"
cp "$WORK/spiegel/mirror.json" "$WORK/freigaben/praxis/"
cp "$LAB/praxis.key.pub" "$WORK/freigaben/praxis/publisher.pub"
chmod 0755 "$WORK/freigaben" "$WORK/freigaben/praxis" "$WORK/abgleich"
chmod 0444 "$WORK/freigaben/praxis/"*
shasum -a 256 "$WORK/spiegel/mirror.json" "$WORK/freigaben/praxis/mirror.json"
```

Beide Prüfsummen vergleichen. In der Testkonfiguration die folgenden
Platzhalter durch jeweils 64 kleine Hexzeichen ersetzen. `anchor` ist der
Fingerprint des öffentlichen Schlüssels in DER/SPKI, `digest` der bestätigte
SHA-256-Wert der gesamten Datei `mirror.json`. Die Freigaben separat von der
Sicherung schützen und nur über einen geprüften Weg ändern.

```sh
export OPENHEALTH_MARKETPLACE_SOURCES='[{"id":"praxis","catalog":"praxis","anchor":"FINGERABDRUCK","digest":"SPIEGEL"}]'
```

Für Compose zusätzlich zu den bisherigen Dateien
`-f docs/examples/compose.marktplatz.yaml` verwenden. Der zweite Ordner
bleibt bis zum Abgleich leer. Jede weitere Quelle erhält ein eigenes
Unterverzeichnis und ein eigenes Objekt in der Liste. Die lokale `id`
bezeichnet den Ordner. Kleinbuchstaben, Ziffern und Bindestrich sind
zulässig, beginnend mit einem Buchstaben. Der Schlüssel und `catalog` sind
nach Übernahme an diese Kennung gebunden. Zum Abschalten der Oberfläche
`marketplace` in `OPENHEALTH_DISABLED_FEATURES` aufnehmen. Bestehende
Rückrufe bleiben auch dann wirksam.

1. Unter **Marktplatz** Schlüssel, Stand und Sperren prüfen. **Stand
   übernehmen** speichert die Freigabe mit den Versionshöchstständen
   verschlüsselt in der Praxisdatenbank. Ein Ausfall einer Quelle lässt
   sich getrennt prüfen. **Neu prüfen** liest die konfigurierten Dateien.
2. **Installation prüfen** zeigt Inhalt und Rechte. Erst nach Bestätigung
   wird ein inaktives Modul angelegt. Unter **Module** die Rollen kontrollieren
   und separat aktivieren. Vor der Aktivierung werden die Signatur und der
   freigegebene Stand erneut geprüft. Bei Konflikten zwischen Herausgebern
   bleibt die bisherige Installation erhalten. Kein automatischer Austausch.
3. **Profil prüfen** bietet eine unverschlüsselte JSON-Datei für den
   regulären Vergleich unter **Praxisprofile**. Die Übergabe aktiviert keine
   Regeln. Ein späterer Rückruf verhindert neue Downloads. Bereits ausgegebene
   Dateien und daraus übernommene Vorlagen muss die Praxis separat prüfen.
4. **Fassung archivieren** deaktiviert ein einzelnes Modul. **Quelle pausieren**
   deaktiviert ihre Module samt aktiven abhängigen Modulen. Die Praxisleitung
   kann unter **Patienten → Akte → Modularchiv** mit den erforderlichen
   Leserechten und einem dokumentierten Anlass weiter lesen. Eine vollständige
   Aktenkopie bleibt bei verwendeten inaktiven Modulen gesperrt. Der
   [Gesamtexport](ausstieg.md) ist davon unabhängig.

## Abgleich beim Rechnerwechsel

Nach jeder Änderung den vollständigen bestätigten Spiegel, den öffentlichen
Schlüssel und die getrennt bestätigte Prüfsumme außerhalb der normalen
Datensicherung verwahren. Vor dem Wiederanlauf die jüngste Kopie aus dieser
Verwahrung prüfen. Nur die technische Betreuung kann feststellen, ob eine
noch neuere externe Kopie existiert. Eine Datenbank allein belegt das nicht.

Für eine Probe nach der Sicherung eine neue Revision mit Rückruf
veröffentlichen. Anschließend den lokalen Spiegel mit dem öffentlichen
Schlüssel fortschreiben und die geschützte Kopie für den Test bereitstellen.

```sh
node --import tsx scripts/community.mjs publish --catalog praxis --revision 2 \
  --key "$LAB/praxis.key" --out "$LAB/stand-2.json" --recall sprachwerkstatt@1.0.0
node --import tsx scripts/community.mjs mirror --catalog praxis \
  --key "$LAB/praxis.key.pub" --file "$LAB/stand-2.json" --store "$WORK/spiegel"
mkdir "$WORK/abgleich/praxis"
cp "$WORK/spiegel/mirror.json" "$WORK/abgleich/praxis/"
cp "$LAB/praxis.key.pub" "$WORK/abgleich/praxis/publisher.pub"
chmod 0755 "$WORK/abgleich/praxis"
chmod 0444 "$WORK/abgleich/praxis/"*
shasum -a 256 "$WORK/spiegel/mirror.json" "$WORK/abgleich/praxis/mirror.json"
```

Vor dem ersten Start der Ersatzinstallation im Objekt der Quelle zusätzlich
`"recovery":"PRÜFSUMME_DER_GETRENNTEN_KOPIE"` hinterlegen. Ist die frühere
Quelle ausgefallen, kann `digest` entfallen. Solange dieser Abgleich offen
ist, sind neue Einträge und Aktivierungen der betroffenen Marktplatzmodule
gesperrt. Das gilt auch für Nachträge. Jeder Wiederanlauf setzt die Sperre
für alle wiederhergestellten Quellen erneut. Sie bleibt bei einem fehlenden
Prüfwert, fehlender Konfiguration oder einer beschädigten Kopie bestehen.
Das normale Verzeichnis kann diese Sperre nicht aufheben.

**Sperrliste abgleichen** prüft Herausgeber, Signatur, Revision,
Ausstellungszeit, Versionshöchststände und den separat bestätigten
Dateiprüfwert. Der Abgleich übernimmt die Vereinigungsmenge aller bekannten
Rückrufe und lokalen Sperren. Eine ältere Revision oder eine andere Signatur
derselben Revision wird zurückgewiesen. Ein abgelaufener Stand kann Sperren
liefern. Er erlaubt keine Installation. Zurückgerufene aktive Module und
ihre aktiven Abhängigkeiten auf Nutzerseite werden in derselben Transaktion
deaktiviert. Das Protokoll enthält Quelle und Prüfsumme. Die Quelle erst
nach Prüfung eines gleichwertigen oder neueren Spiegels erneut freigeben.
Ein unveränderter Rückruf bleibt auch in späteren Ständen wirksam.

Die automatische Sperre gilt für Installationen über den Marktplatz.
Frühere manuelle Installationen und der einzelne [Community-Spiegel](community.md)
behalten ihre bisherigen Verfahren. Laufende Installationen erhalten ohne
neue lokal bereitgestellte Freigabe keine Kenntnis von externen Rückrufen.

## Prüfungen

Mit einer getrennten PostgreSQL-Testinstanz unter `TEST_DATABASE_URL` und
einem aktuellen Web-Build die folgenden Prüfungen ausführen. Für die
Browserprobe muss Playwright im Labor verfügbar sein.

```sh
node --import tsx --test server/marketplace.test.ts
node --import tsx --test scripts/marketplace-browser.mjs
npm run test:handoff-recovery
```
