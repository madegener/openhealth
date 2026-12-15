# OpenHealth

OpenHealth ist ein lokal betreibbarer Prototyp für die Praxisverwaltung.
Die Browseroberfläche und die REST-API laufen mit Keycloak und PostgreSQL auf
dem eigenen Rechner. Nach der Installation benötigt der laufende Kern
keine Cloud-Dienste. Die Schrift und die Symbole werden lokal ausgeliefert.

**Entwicklungsstand 7.0.0-alpha.1 · Schema 17 · REST-API v1 · Nur mit synthetischen Daten testen.**
Für den Betrieb mit echten Patientendaten fehlen unter anderem ein geprüftes
Schutzkonzept für Server und Endgeräte, die Einrichtung von TLS und
verschlüsseltem Speicher sowie die fachliche und regulatorische Prüfung.

Der [Umsetzungsstand aller 15 Roadmap-Kapitel](docs/roadmap-stand.md)
trennt die nutzbaren Funktionen von den Simulationen und offenen Abnahmen.

**Neu in 7.0 Alpha** · [OpenHealth Home](docs/home.md) erweitert den
Offline-Leser um [Tagebuch, Messwerte und lokale Suche](docs/tagebuch.md).
Aus drei privaten Fragen wird eine verschlüsselte [Terminfrage](docs/praxisfragen.md).
Die Patienten-App übermittelt die ausdrücklich gewählte Datei. Eingang,
Antwort und ein von der Behandlung geprüfter Akteneintrag bleiben getrennt.
Das [Übungspaket zum Selbstbauen](docs/home.md#selbst-bauen-und-prüfen)
enthält beide Seiten für den Offline-Versuch mit Praxis West und Nord.
Für die [Papierprobe](docs/gespraechsprobe.md) sind Woche, Fragekarten
und Beobachtungsbogen vorbereitet.

**Seit 6.0 Alpha** · Beim [Praxiswechsel](docs/unterlagenmappe.md) öffnet
Maja signierte Kopien offline, hält eigene Fragen privat und übergibt zwei
ausgewählte Unterlagen. Auf der Gegenseite prüft ein [separates Programm](docs/empfangsprogramm.md)
die Zuordnung und erstellt Empfangsbelege. Der Leser lässt sich aus der
Patienten-App herunterladen. Die [Ausgabe aus der Akte](docs/mappen-ausgabe.md)
benötigt einen eigenen, ausdrücklich eingerichteten Laborschlüssel.

**Seit 5.0 Alpha** · Unter **Module → OpenHealth Studio** erstellt die
Praxisleitung eine [Sprachgruppe](docs/studio.md), prüft die Rollen und
übt eine Absage mit bestätigtem Nachrücken. Die
[Offline-Werkstatt](docs/sdk-werkstatt.md) prüft beide Reihenfolgen
gleichzeitiger Anmeldungen. Die [Partnerübungen](docs/partner-exchange.md)
verwenden ausschließlich Testwerte im Browser. `npm run test:group-recovery`
prüft die Übernahme mit lokalen Regeln, Aktenkopie und Rückweg.

**Seit 4.0 Alpha** · Beim [IT-Wechsel](docs/it-wechsel.md) übernimmt
eine Ersatzinstallation drei bestätigte Einheiten, den Ersatztermin und
das Modularchiv. `npm run test:handoff-recovery` prüft beide Varianten
mit getrennten Datenbanken. [Wartung](docs/wartung-uebergabe.md),
[Marktplatz](docs/marktplatz.md), [Geräteeingang](docs/geraeteadapter.md)
und [Wochenvergleich mit Rückrufaufgaben](docs/wochenvergleich.md) sind
für die Testleitung in der Navigation erreichbar. Die
[Patienten-App](docs/patienten-app.md) wird unter `/patienten-app/`
separat geöffnet. [OpenHealth OS](docs/openhealth-os.md) ist eine
optionale Bauanleitung für ein Installationsmedium.

**Seit 3.0 Alpha** · Die [Standortprobe](docs/standortprobe.md)
verbindet [Terminanfragen](docs/terminportal.md), [Übungspläne und lokale
Sprachsteuerung](docs/uebungen.md), [Hausbesuche](docs/hausbesuche.md),
[Wegezeiten zwischen Standorten](docs/standorte.md) und die
[Berichtsübergabe](docs/berichtsuebergabe.md) zwischen getrennten Testpraxen.
Der Test vergleicht denselben Fall mit dem Telefon- und Papierweg.
`npm run test:site-recovery` prüft die Wiederherstellung beider Varianten. Testzugänge
nur im isolierten Netz verwenden.

**Seit 1.6 Alpha** · [Heute in der Praxis](docs/praxistag.md) öffnet
fehlende Ersatztermine, fällige Wiedervorlagen, eigene Entwürfe und
Zielauswertungen. Die Vorschau der Schritte 1.7 bis 1.17 reicht von
der Ergotherapie bis zum [Austausch von Praxisprofilen](docs/praxisprofile.md).
Der [Test mit zwei getrennten Praxisbeständen](server/profile-handover.test.ts)
bereitet die gemeinsame Erprobung für 2.0 vor. Mit
[`npm run test:profile-recovery`](docs/praxisprofile.md#profilübernahme-und-wiederherstellung-im-labor)
lässt sich die Übernahme einschließlich Wiederherstellung der Anwendungsdatenbank
in zwei temporären PostgreSQL-Instanzen prüfen.

Mit 1.5 Alpha bündelt [Psychotherapie 1.2.0](docs/psychotherapie.md)
Antragsstände, Wiedervorlagen und Prüftermine in der [Arbeitsliste
Kontingente](docs/kontingentliste.md). Der Behandlungsverlauf ergänzt
Dauer, Gesprächsform, Sitzungsziel und Interventionen. Sitzungen und
Berichte erhalten [geschützte persönliche Entwürfe](docs/modulentwuerfe.md).
Nur die Praxisleitung erhält automatisch alle Formularrechte. Die
[Laborprobe](server/psychotherapy.test.ts) prüft unter anderem Vertretung,
vertrauliche Dokumente und gekürzte Aktenkopien. Die unabhängige fachliche
Abnahme durch ein Psychotherapie-Team steht aus.

Seit 1.4 Alpha können zwei Personen den [Praxisablauf der Physiotherapie](docs/praxisablauf.md)
auf Desktop und Tablet erproben. Weitere Laborwerkzeuge unterstützen die
[Bedienung per Tastatur](docs/tastatur.md), den [Lastvergleich zwischen Geräten](docs/vergleichsmessung.md)
und die [Entwicklung eigener Formulare im Offline-SDK](docs/sdk-werkstatt.md).
Die Prüfung durch ein Praxisteam und eine unabhängige Modulentwicklung stehen aus.

Version 1.3 Alpha ergänzt die [Heilmittelprüfung](docs/heilmittel.md),
[fünf Fachmodule mit 15 Beispielfällen](docs/fachmodule.md),
[Aktensuche und Texterkennung](docs/suche.md), [vertrauliche Dateien](docs/vertrauliche-dokumente.md)
sowie [Formular- und Regelentwürfe](docs/entwurfsassistent.md).

[Privatabrechnung 1.2.0](docs/privatabrechnung.md) ergänzt die Akte um
Entwürfe, Rechnungen, Zahlungsbelege, Storno und Erstattungen. Die
Praxisleitung findet unter **Rechnungen** die offenen Posten aller
zugänglichen Akten. Für die Physiotherapie-Simulation das Modul deaktivieren.

Seit [Version 1.1 Alpha](docs/psychotherapie.md) lässt sich Psychotherapie
separat installieren. Die Physiotherapie-Simulation erfordert ein
deaktiviertes Psychotherapie-Modul.

[Version 1.0.0-rc.1](docs/meilenstein-10.md) ergänzt unter **Pilotbetrieb → Abschlussprüfung 1.0**
die serverseitige [Auswertung](docs/abschlusspruefung.md) und acht Prüfvermerke.
Der [lokale Modulkatalog](docs/modulkatalog.md) und das Modularchiv
erhalten die Lesbarkeit nach einer Stilllegung. Hinzu kommen das
[SDK mit Musterprojekt](docs/sdk.md), [Beitragsregeln](CONTRIBUTING.md),
[signierte Pakete](docs/releasepaket.md) und das [Handbuch für den zweiten Standort](docs/zweiter-standort.md).

**Von 0.9 auf den Prüfkandidaten** ergänzt [Schema 13](docs/data-protection.md#umstieg-auf-schema-13)
die [Aufgabenregeln](docs/workflows.md). Die [Versionshinweise zum aktuellen Stand](CHANGELOG.md)
beschreiben Sicherung, Paketprüfung, Umstieg und Rückweg. Für den neuen
Versionsstand Generalprobe und Simulation neu anlegen.

[Version 0.9](docs/meilenstein-09.md) ergänzt die [Pilotsimulation](docs/pilotbetrieb.md).
Die Leitung legt Team, führendes Verfahren, Fallgrenze und Support fest,
verknüpft die Generalprobe und führt das [Prüfregister](docs/pruefregister.md).
Im simulierten Betrieb gelten Tagesabgleiche, eine Sicherungsfrist und ein
sofortiger Stopp für das gesamte Team. Ein Wiederanlauf hält die Simulation an.

[Version 0.6](docs/meilenstein-06.md) bringt die [zehntägige Generalprobe](docs/generalprobe.md),
persönliche [Arbeitsbereiche und Übergaben](docs/arbeitsbereich.md),
die [Datenübernahme](docs/umzug.md) und den [vollständigen fachlichen Ausstieg](docs/ausstieg.md).
Die Praxisleitung findet den Prüfplan unter **Generalprobe** oder über
**Strg + K**. Die synthetische Probe ersetzt keine Erprobung vor Ort.

[Version 0.5](docs/meilenstein-05.md) ergänzt die gemeinsame Sicherung
von Praxis und Keycloak, die Prüfung signierter Offline-Pakete und einen
Wiederanlauf mit Abgleich späterer Sperren. Schema 10 und das
Physiotherapie-Modul bleiben gegenüber 0.4 unverändert.

Der [Bericht zu 0.4](docs/meilenstein-04.md) beschreibt den geprüften
Ablauf von der Verordnung bis zum Abschluss. Die
[Anleitung für die Physiotherapie](docs/physiotherapie.md) führt durch den
Fall mit sechs Einheiten. Frühere Stände stehen in den Berichten zu
[0.3](docs/meilenstein-03.md) und den [ersten 90 Tagen](docs/90-tage.md).
Die [Roadmap](ROADMAP.md) beginnt mit Physiotherapie und Psychotherapie. Eine Pilotpraxis steht noch aus.

**Vor dem Upgrade auf Schema 17** die [Übergabe vorbereiten](docs/wartung.md#wechsel-auf-40-alpha)
und externe Modulverzeichnisse mit der jüngsten Sperrliste getrennt sichern.
Die [Migration](docs/data-protection.md#umstieg-auf-schema-17) erweitert die
zulässigen Datensätze der Laborfunktionen.

**Vor dem Upgrade auf Schema 16** den bisherigen Stand einschließlich
Keycloak, Konfiguration und Schlüsseln vollständig sichern. Erst auf einem
[getrennten Ziel aktualisieren](docs/wartung.md#wechsel-auf-30-alpha).
Die [neuen Erweiterungsdaten](docs/data-protection.md#umstieg-auf-schema-16)
gehören zur Sicherung und zum vollständigen Offline-Ausstieg.

**Vor dem Upgrade auf Schema 15** den 1.5-Stand vollständig
[sichern und den Rückweg prüfen](docs/wiederanlauf.md). Die
[Migration](docs/data-protection.md#umstieg-auf-schema-15) ergänzt die
Warteliste und Indizes. Das Modulupdate auf Ergotherapie 1.1.0 separat
prüfen und bestätigen. Der [signierte Community-Spiegel](docs/community.md)
ist optional.

**Vor dem Upgrade auf Schema 14** beide Datenbanken, Quellstand,
Konfiguration und Schlüssel [gemeinsam sichern](docs/wiederanlauf.md).
Die Migration legt `module_drafts` an. Den [Modulwechsel von Psychotherapie
1.0.0 oder 1.1.0 auf 1.2.0](docs/psychotherapie.md#modulupdate-auf-120)
nach Rechteprüfung gesondert bestätigen. Der [Schlüsselwechsel](docs/schluesselwechsel.md)
berücksichtigt die neuen Entwürfe. Der [Gesamtausstieg](docs/ausstieg.md)
enthält sie im Klartext und gehört auf einen geschützten Datenträger.
Der unabhängige Leser unterstützt Schema 11 bis 15.

**Vor dem Upgrade auf Schema 12** den laufenden 0.6-Stand mit dem
passenden signierten Paket und beiden Datenbanken sichern und den
Rückweg prüfen. [Migration auf Schema 12](docs/data-protection.md#umstieg-auf-schema-12)
und Betriebswerkzeuge gemeinsam aktualisieren. Die frühere Generalprobe
bleibt einsehbar. Für 0.9 einen neuen Durchlauf anlegen.

**Vor dem Upgrade auf Schema 11** den laufenden 0.5-Stand mit seinen
damaligen Werkzeugen und dem passenden [Paket sichern](docs/wiederanlauf.md).
Den Rückweg getrennt prüfen. Schema 11 ergänzt Importherkunft,
Prüfprotokolle, Filter, Aufgabenrevisionen und Übergaben. Die Anwendung
und die Betriebswerkzeuge gemeinsam aktualisieren, eine neue Sicherung
erstellen und die Browser neu laden. [Migrationshinweise](docs/data-protection.md#umstieg-auf-schema-11).

**Vor dem Upgrade auf Schema 10** beide Datenbanken, den bisherigen
Quellstand, die Konfiguration und die passenden Schlüssel
[sichern](docs/data-protection.md#umstieg-auf-schema-10). Server und Weboberfläche
gemeinsam aktualisieren und alle Tabs neu laden. Die Praxisleitung bestätigt
im Anschluss unter **Module → Physiotherapie → Update auf 1.1.0 prüfen**
den separaten Modulwechsel. Einträge bleiben erhalten. Frühere Sitzungen
brauchen für die Leistungszählung einen geprüften Terminbezug und Nachweis.
Beim Wechsel von einem Stand vor Schema 9 auch die
[Dokumentprüfung und Aktenkopie](docs/aktenkopie.md) und den Zugriff je
[Behandlungsteam](docs/behandlungsteam.md) berücksichtigen.

## Demo ausprobieren

Eine neu aufgebaute Demo verwendet **7.0 Alpha und Schema 17**. Vor dem Wechsel
einer älteren Demo beide Datenbanken und die Konfiguration sichern und
die [Migration an einer Kopie prüfen](docs/wartung.md#wechsel-auf-70-alpha).

Für die lokale Demo werden Docker Compose v2, OpenSSL, eine POSIX-Shell
und Node.js 24 benötigt. Im Projektordner ausführen.

```sh
npm run demo
```

[OpenHealth öffnen](http://127.0.0.1:5174) und **Mit Keycloak anmelden** wählen.
Das Konto heißt `admin@openhealth.local`. Sein zufälliges Startkennwort steht
unter `ADMIN_PASSWORD` in der automatisch erstellten Datei `.env.demo`.
Die [Keycloak-Administration](http://127.0.0.1:8182/admin/) hat separate
Zugangsdaten. Die Demo verwendet ein eigenes Compose-Projekt mit eigenen
Volumes. `npm run demo:stop` stoppt die Dienste. Beim nächsten Start bleiben
Konten und Daten erhalten. Die Demo enthält 40 fiktive Patienten, ein
vierköpfiges Team und sechs Kalenderwochen. **Nur in der Demo** sind
Passwortwechsel und zweiter Faktor bei der Erstanmeldung nicht erforderlich.

Mit **Wochenvergleich → Woche vergleichen** lassen sich zwei Varianten
für dieselbe Woche berechnen, ohne Termine zu ändern. Die
[Patienten-App](http://127.0.0.1:5174/patienten-app/) hat einen eigenen Einstieg.

Für die Erweiterungen aus 1.3 unter **Module** die gewünschten Module
installieren und aktivieren. Für **Heilmittel** zuerst Physiotherapie 1.1.0
aktivieren. Danach eine Testakte öffnen und den jeweiligen Reiter wählen.
Die Praxisleitung erhält Zugriff. Weitere Rollen einzeln prüfen. Für
die eng begrenzte Pilotsimulation ausschließlich das zugelassene Serienmodul
aktiv lassen. Neu angelegte Demos behalten die [Startauswahl](modules/demo.json).

Für den [Abrechnungstest](docs/privatabrechnung.md) unter **Module** die
**Privatabrechnung** installieren und aktivieren. Bei älteren Demos unter
**Leistungserfassung → Update auf 1.2.0 prüfen** nach Sicherung und Rechteprüfung
den Wechsel bestätigen. Die bisherige Aktivierung bleibt erhalten.
Dann **Patienten → Testakte → Privatabrechnung → Rechnung anlegen** öffnen.

Für den zweiten Fachablauf **Module → Psychotherapie → Installieren → Aktivieren**
wählen, dann eine Testakte öffnen. Mit Modul 1.2.0 lässt sich alternativ die
[Testquelle](docs/examples/psychotherapie.json) unter **Generalprobe →
Datenumzug → Eigene JSON-Datei prüfen** laden. Unter **Kontingente** nach
„Nora“ suchen und die [erwarteten Ergebnisse](docs/psychotherapie.md#mit-dem-laborbeispiel-abgleichen)
mit den freigegebenen Ansichten vergleichen.

1. Im Kalender einen Termin öffnen und über **Zur Akte** zur Person wechseln.
2. Unter **Physiotherapie → Verordnung anlegen** die Angaben erfassen.
   Über **Termine planen** einen passenden Termin für heute buchen,
   dokumentieren und den Nachweis bestätigen. Die **Serienübersicht**
   zeigt der Praxisleitung den Stand der Verordnungen.
3. Unter **Module** das Gesprächsprotokoll installieren und aktivieren.
   Das zusätzliche Formular erscheint in der Akte. Die Deaktivierung
   sperrt den Zugriff und erhält die Einträge.
4. Über **Strg+K** oder **⌘K** nach einem Namen suchen. Pfeiltasten und
   Eingabe wählen einen Treffer aus. Über das Profil links unten lässt sich
   das Änderungsprotokoll öffnen.
5. Unter **Einstellungen → Vertretung** eine [befristete Freigabe](docs/vertretung.md)
   testen. Im Aktenverlauf [Berichtigungen und Aktenkopie](docs/aktenkopie.md)
   ausprobieren. Heruntergeladene Kopien liegen unverschlüsselt vor.
6. Im Bereich [Dokumente](docs/dokumente.md) eine harmlose Testdatei
   aufnehmen, die Quelle bestätigen und die Vorschau öffnen. Im
   [Änderungsprotokoll](docs/protokoll.md) nach der Person filtern
   und **Integrität prüfen** wählen.

## Generalprobe ausprobieren

1. **Generalprobe → Neuer Durchlauf** öffnen. Teststandort, Leitung, Geräte
   und fiktives Quellsystem eintragen und die Verwendung von Testdaten bestätigen.
2. Unter **Datenumzug → Beispiel prüfen** die Vorschau ansehen.
   Acht eindeutige Treffer, eine Dublette und ein ungültiges Datum sind
   im unveränderten Beispiel vorgesehen. Erst die Bestätigung schreibt
   die Daten. Eine zweite Vorschau erkennt bereits übernommene Einträge.
3. **Ausstieg** zeigt den Bestand und vergleicht den lokalen Prüfbeleg.
   Die autorisierte Betriebsstelle erstellt das [Facharchiv](docs/ausstieg.md)
   auf geschütztem Speicher. Dieses Archiv ist unverschlüsselt.
4. [Ersatzformular](web/public/ersatzformular.html) vor der Ausfallübung
   drucken. Papierabgleich, Befunde und Nachtests dokumentieren.
   Unter **Protokoll** stehen Druckfassung und JSON bereit.

Für die optionale [Physiotherapie-Probe](docs/praxisablauf.md) vor Beginn
Physiotherapie 1.1.0 aktivieren. Unter **Generalprobe → Praxisablauf** für
Desktop und Tablet je eine synthetische Akte mit getrennten Prüfkürzeln
anlegen. Jeweils Verordnung A erfassen und die Kontrollserie B unverändert
lassen. Der Server prüft den Stand. Dauer, Aktionen und Abweichungen erfassen
und die drei häufigsten Abweichungen für Nachtests heranziehen. Sobald die
Probe begonnen hat, müssen beide Fälle im aktuellen Stand bestätigt werden.

## Pilotbetrieb vorbereiten

1. Als Praxisleitung **Pilotbetrieb → Simulation planen** wählen. Nur
   erfundene Angaben eintragen. Im Demoprofil sind Planung, Prüfung der
   Sperrgründe und Bericht verfügbar. Der Start bleibt dort gesperrt.
2. Auf einer getrennten regulären Testinstallation eine Generalprobe
   desselben Standorts abschließen, Nachweise eintragen und die
   [Unterbrechung und Wiederaufnahme](docs/pilotbetrieb.md) üben.
3. `npm run rehearsal:check` prüft diese Abläufe mit Wegwerfdatenbanken
   und Browsern. [Voraussetzungen und Aufruf](docs/generalprobe.md#technische-probe-wiederholen).

## Einrichtung, Sicherung und Wiederanlauf

- [Host einrichten und überwachen](docs/betrieb.md) mit lokaler
  Betriebsübersicht, Zertifikatsprüfung und Alarm bei ausgefallener App.
- [Keycloak übergeben](docs/keycloak-betrieb.md) mit zwei persönlichen
  Administrationskonten und geübtem Wiederzugang bei Geräteverlust.
- [Sicherung einrichten](docs/wiederanlauf.md) mit getrennten Schlüsseln,
  Wartungsfenster, Zeitplan, Offline-Paket und [Tresor](docs/tresor.md).
  Die Sicherung unterbricht kurz den Zugriff.
- [Datenschlüssel wechseln](docs/schluesselwechsel.md), den
  [Wiederanlauf](docs/wiederanlauf.md#5--ausfall-und-ersatzbetrieb)
  mit frischen Volumes üben und spätere Änderungen im
  [Ausfallprotokoll](docs/ausfallprotokoll.md) abgleichen.
- [Wartungsplan](docs/wartung.md) und [vertrauliche Meldung](SECURITY.md).

Der Wechsel von 0.4 setzt eine geprüfte Sicherung beider Datenbanken,
Konfiguration, Schlüssel und des bisherigen Softwarestands voraus.
Ein [älteres Archivpaar](docs/backup-encrypted.md) benötigt das bisherige
Verfahren. Nach der Aktualisierung ein neues signiertes Paket und die
erste vollständige Sicherung der neuen Version erstellen.

## Neuinstallation mit verpflichtendem zweiten Faktor

```sh
./scripts/setup.sh
docker compose up -d --build --wait
```

[OpenHealth öffnen](http://127.0.0.1:3000). Das erste Praxiskonto
`admin@openhealth.local` verwendet das Startkennwort `ADMIN_PASSWORD` aus
`.env`. Bei der ersten Anmeldung eine Authenticator-App einrichten und
das Kennwort ändern. Die Praxis startet mit einer leeren Patientendatenbank.
Unter **Einstellungen → Team** für jede Person ein Konto mit den
benötigten Rollen einrichten. Die Arbeitsplatzsperre im Profil und die
automatische Sperre nach fünf Minuten Inaktivität erfordern eine erneute
Anmeldung.

**Vor einer Aktualisierung** den bisherigen Stand beider Datenbanken und
der Konfiguration sichern. Für vorhandene Keycloak-Installationen die
[Realm-Aktualisierung](docs/keycloak.md#update-eines-bestehenden-openhealth-realm)
beachten. Bei älteren Installationen mit lokaler Kennwortanmeldung gilt die
[Anleitung zur Übernahme](docs/deployment.md#übernahme-einer-installation-mit-lokaler-kennwortanmeldung).
Die Migration auf Datenbankschema 7 verschlüsselt bestehende Inhalte.
Den zugehörigen [Datenschlüssel](docs/data-protection.md) getrennt sichern.

## Was der MVP kann

Die [Anleitung für das Praxisteam](docs/workspace.md) beschreibt die
Abläufe zum Ausprobieren mit synthetischen Daten.

| Bereich | Umfang |
| --- | --- |
| Kalender | Tages-, Wochen- und Monatsansicht, Filter nach Person und Terminart, Räume, Konfliktprüfung, [Wiederholungen, Warteliste, Abwesenheiten, Absagen und Ersatz](docs/kalender.md). Zeiten gelten in Europe/Berlin. |
| Physiotherapie | Verordnung und Serienplanung, Sitzungen, Vorlagen, Übungsplan, Zwischenbefund, Nachweise, Bericht, Leistungsliste und Abschluss. |
| Praxis | Kontakt, Standorte, Räume, Öffnungszeiten, optionale Terminprüfung und eigene Vorlagen. |
| Patienten | Dublettenhinweis, korrigierbare Aktenverknüpfung, Terminverlauf, durchsuchbare Chronik, persönliche Entwürfe, Freigabe und Nachträge. Vollständige oder gekürzte Aktenkopie. |
| Dokumente | Quarantäne, lokale Formatprüfung, Freigabe, Vorschau, Versionen und Neuzuordnung für PDF, PNG und JPEG. Kein Virenscanner. |
| Team | [Keycloak-Konten](docs/keycloak.md), kombinierbare Rollen, Formularrechte, [Behandlungsteam und Ausnahmezugriff](docs/behandlungsteam.md), Vertretung, Sitzungen, Benutzerwechsel und Sperre. |
| Aufgaben | Persönliche Übersicht für Empfang und Behandlung, gespeicherte Filter, Übergabe, Fristen, Aktenbezug und Folgeregeln für sieben Ereignisse. |
| Module | Lokaler Katalog, JSON- und YAML-Import, getrennte Aktivierung und bestätigte Updates. [Kontingentverwaltung](docs/psychotherapie.md), Beispiele für Hausarztpraxis, Gesprächsprotokoll und KIM-Entwürfe. |
| Kontingente | Anträge und Prüftermine aller zugänglichen Akten. Verbrauch, Rest und klinischer Abschluss erfordern zusätzliche Leserechte. |
| [Privatabrechnung](docs/privatabrechnung.md) | Private Preisvereinbarungen, [GOÄ- und GOP-Auswahl](docs/gebuehren.md), Belege als PDF, Zahlungen und Gegenbuchungen, offene Posten und CSV-Ausgabe. |
| Datenaustausch | [FHIR R4 Patient und GDT 2.1](docs/exchange.md) für einzelne Stammdatensätze. |
| KI | Optional [Ollama und Whisper](docs/ai.md) für Entwürfe und WAV-Diktate mit manueller Übernahme. |
| Protokoll | Filter und Folgeseiten, Nachweis der Einsicht, Prüfung der Ereigniskette ab dem Migrationsstand und Nachholen interner Ereignisse. |

Bestehende Administratoren behalten als **Praxisleitung** den Vollzugriff.
Die neue Rolle **Technische Administration** hat für sich allein keinen
Zugang zu Patienten, Terminen und Akten. Privilegien addieren sich bei
weiteren Rollen. Der Server prüft die wirksamen Rechte bei jeder Anfrage.

Die [Betriebsanleitung](docs/deployment.md) erläutert die Einrichtung.
[HTTPS über Caddy](docs/https.md) und [verschlüsselte Sicherungen mit
Zeitplan](docs/wiederanlauf.md) werden separat konfiguriert. Für die
Demo sind weder LAN-Freigabe noch ein geplanter Sicherungslauf eingerichtet.

## Entwicklung

Die [englische Entwicklerdokumentation](developer-docs/README.md) enthält
den lokalen Einstieg, die Modulwerkstatt und die REST-Referenz. Das
Fumadocs-Projekt liegt in `developer-docs/` und erzeugt eine statische Website.

Für den lokalen Entwicklungsserver eine leere PostgreSQL-Datenbank mit
Berechtigung zum Erstellen von Tabellen bereitstellen. In einer **neuen**
Entwicklungsinstallation `./scripts/setup.sh --demo` ausführen und in
`.env` vor dem ersten Realm-Import folgende Werte ergänzen. Die
Datenbankadresse an die lokale Entwicklungsdatenbank anpassen.

```dotenv
DATABASE_URL=postgresql://localhost/openhealth_dev
APP_ORIGIN=http://127.0.0.1:5173
OIDC_ISSUER=http://127.0.0.1:8080/realms/openhealth
```

```sh
docker compose up -d --wait keycloak
npm ci
npm run dev
```

Vite unter [127.0.0.1:5173](http://127.0.0.1:5173) verwenden. Der Proxy
leitet API-Aufrufe lokal an Port 3000 weiter. Der Backchannel im mitgelieferten
Realm erreicht nur die App in Compose. Bei lokalem Node-Prozess bleibt die
regelmäßige Sitzungsprüfung aktiv. Für `npm start` müssen `APP_ORIGIN` und
die in Keycloak registrierten Redirect-URIs stattdessen zum gemeinsamen
Port passen.

```sh
npm run typecheck
npm run build
npm start
```

Der Build erzeugt `dist/client` sowie die kompilierte API in `dist/server`.
`npm start` bedient beides über denselben Port. Der Server führt ausstehende
Migrationen beim Start in einer Transaktion aus.

### Automatisierte Tests

```sh
npm test
TEST_DATABASE_URL=postgresql://localhost/openhealth_test npm test
```

Ohne Testdatenbank laufen Kalender-, Sitzungs-, Signatur- und Manifesttests. Für den
vollständigen Lauf eine eigene PostgreSQL-Testdatenbank mit der Berechtigung
zum Anlegen von Schemas verwenden. Jeder Integrationstest nutzt ein eigenes
Schema und entfernt es am Ende.

Für den verbindlichen Testlauf mit eigener Testdatenbank
`npm run test:release` verwenden. Der [vollständige Freigabetest](docs/freigabe.md)
startet mit `npm run release:check` aus einem sauberen Git-Checkout und
umfasst Build, Datenbanktests, Keycloak mit TOTP, Schlüsselwechsel,
fehlgeschlagene Migration und Wiederherstellung. Die Betriebswerkzeuge
lassen sich separat mit `npm run test:ops` prüfen. Dafür werden Python
ab 3.10, Node.js 24, OpenSSL und age mit age-keygen benötigt.
Die [technische Generalprobe](docs/generalprobe.md#technische-probe-wiederholen)
kombiniert die Freigabe mit Browserabläufen, zehn gleichzeitigen Sitzungen
und 10.000 Testpersonen sowie eine getrennte Messung an 10.000 verschlüsselten Akteneinträgen. Dafür `npm run rehearsal:check` mit vorbereitetem
Playwright verwenden.

Weitere getrennte Messungen sind `PILOT_BROWSER=1 npm run benchmark:patients`
und [`npm run benchmark:search`](docs/suchmessung.md). Ausschließlich
mit einer eigenen Testdatenbank ausführen.
Für einen [gemeinsamen Bericht und Gerätevergleich](docs/vergleichsmessung.md)
nach dem Build `npm run benchmark:report -- run --out probe.json` verwenden.
Der Bericht erfasst die Browserzeiten und beide API-Messungen.

### Aufbau und Erweiterungen

- [Weboberfläche](web/src) mit React, TypeScript und gemeinsamen Bedienelementen.
- [REST-API und Ereignisse](server/README.md) mit Express, PostgreSQL,
  versionierten Endpunkten unter `/api/v1` und internen Ereignissen nach dem Commit.
- [Modul-SDK](modules/README.md) mit Typen, Manifestprüfung und JSON-Schema.
  Das [Physiotherapie-Modul](modules/physiotherapy/manifest.json) definiert
  Leistungsarten, Vorlagen und Berichtspflicht. Das separat importierbare
  [Ergotherapie-Beispiel](docs/examples/ergotherapie.json) verwendet dieselben
  Serienformulare, Kalenderfunktionen und Prüfungen ohne Änderung am Core.

### Grenzen und Ausblick

Die App verarbeitet deklarative JSON- und YAML-Manifeste. [Signierte
Verzeichnisse und WebAssembly](docs/community.md) werden separat erprobt.
Freie Codeausführung in der App, ein öffentlicher Marktplatz und ein
automatischer Produktivwechsel bleiben ausgeschlossen. Für ein isoliertes
Ersatzgerät gibt es ein [Wartungsfenster](docs/wartungsfenster.md).
Die Aktensuche arbeitet abschnittsweise auf freigegebenen Quellen.
Für Scans ist die optionale OCR separat einzurichten. Reguläre
Rollen gelten praxisweit. Für Vertretungen lassen sich einzelne Personen
befristet freigeben. Das Protokoll enthält keine vollständige Feldhistorie.
Die Privatabrechnung erfordert fachliche und steuerliche Prüfung. Eine
vollständige Tarifprüfung, strukturierte E-Rechnung, Bankanbindung und
Kassenübermittlung fehlen. KIM-Entwürfe bleiben lokal als EML-Dateien.
Es gibt keine Anbindung an KIM, ePA und eRezept.

## Lizenz

[GNU Affero General Public License, Version 3](LICENSE) (AGPL-3.0-only).
