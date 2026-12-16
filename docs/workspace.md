# OpenHealth im Praxisteam testen

Ausschließlich erfundene Angaben und Testdokumente verwenden. Die Anleitung
beschreibt die lokal implementierten Abläufe und ihre Grenzen.

Für die neuen Arbeitsabläufe direkt zur [Aktensuche](suche.md), zur
[vertraulichen Ablage](vertrauliche-dokumente.md), zur [Heilmittelprüfung](heilmittel.md),
zu den [Fachmodulen](fachmodule.md) oder zum [Entwurfsassistenten](entwurfsassistent.md)
wechseln. Die zusätzlichen Module einzeln im Katalog aktivieren.

## Nach der Anmeldung

Die **Startseite** zeigt den heutigen Tagesplan und die eigenen offenen
Aufgaben nach Fälligkeit. Sie aktualisiert sich jede Minute und beim
Zurückkehren in den Tab. Über das Auge in der Kopfzeile lassen sich auf
der Startseite Patientennamen und Aufgabentexte ausblenden. Die Wahl
gilt bis zur erneuten Anzeige oder zum Neuladen. Am gemeinsam genutzten
Arbeitsplatz zum Verlassen das Schloss wählen.

- **Alle** zeigt die freigegebenen Termine der Praxis, **Meine** nur die
  eigenen. Bei der Anmeldung richtet sich die Vorauswahl nach dem
  [gespeicherten Arbeitsbereich](arbeitsbereich.md). Die Zahlen über
  dem Tagesplan folgen dieser Auswahl. **Eingetroffen** und
  **Abgeschlossen** filtern die Liste nach Status.
- Eine Terminzeile öffnet die zugehörige Person. **Kalender öffnen**
  übernimmt Tag und Teamauswahl. **Neuer Termin** und **Neuer Patient**
  öffnen bei vorhandenen Schreibrechten die passenden Dialoge.
- Das Kästchen neben einer Aufgabe markiert sie als erledigt.
  **Rückgängig** öffnet die zuletzt erledigte Aufgabe wieder.
  Alle weiteren Aufgaben und Übergaben stehen unter **Aufgaben**.
- Über **Strg + K** oder **Cmd + K** und „Startseite“ gelangt man zurück.
  Die technische Administration hat einen eigenen Schnellzugriff ohne
  Patientendaten. Die öffentliche Lesedemo zeigt die Startseite mit
  erfundenen Terminen und Aufgaben. Änderungen sind dort gesperrt.

## Konten und Rechte

Unter **Einstellungen → Team** legt die Praxisleitung eine Person an, wählt
eine oder mehrere Rollen und lässt dabei ein Keycloak-Konto erzeugen.
Das Startkennwort wird einmal angezeigt. Für reine Kalenderressourcen
gibt es **Ohne Zugang einplanen**. Die Option zur Zuordnung einer bereits
vorhandenen Keycloak-ID ist der Praxisleitung vorbehalten. Hinweise zum
[Verwaltungsclient und zu bestehenden Konten](keycloak.md) beachten.

| Integrierte Rolle | Befugnisse |
| --- | --- |
| Praxisleitung | Vollzugriff einschließlich Behandlung, Export, Protokoll und Benutzerverwaltung |
| Technische Administration | Verwaltung von Einstellungen, Modulen, Sitzungen und Zugängen im Rahmen der eigenen Rechte. Keine Patientenliste, Termine oder Akten |
| Behandlung | Stammdaten, Kalender, Akten, allgemeine Dokumente, lokale KI und übliche Formularrechte. Ausgenommen sind Kontingentserien, Finanzaktionen und Module mit expliziter Vergabe |
| Empfang | Stammdaten, Planungsdaten der Verordnung und Kalender einschließlich Terminhinweisen und Absagegründen |

**Bestehende Administratoren bleiben Praxisleitung.** Für rein technische
Tätigkeiten ein eigenes Konto mit der Rolle Technische Administration
anlegen. Wer zusätzlich eine klinische Rolle vergibt, gewährt deren
Berechtigungen. Konten mit Schreibrecht für die Akte sind als
Behandlungspersonen einplanbar.

Unter **Rollen & Rechte** eine Standardrolle kopieren oder eine eigene Rolle
anlegen. Die Matrix ergänzt notwendige Leserechte. Beim Entfernen eines
Leserechts entfallen davon abhängige Schreibrechte. Alle zugeordneten Rollen
wirken additiv. Bei Rollenwechsel, Sperre oder Änderung der Berechtigungen
einer zugeordneten Rolle verlieren die betroffenen Sitzungen ihren lokalen
Zugang. Niemand kann sich über die Teamverwaltung selbst weitere Rechte
geben. Standardkonten haben praxisweiten Zugriff im Rahmen ihrer Rollen.
Unter **Einstellungen → Vertretung** kann die Praxisleitung Konten auf
[befristet freigegebene Patienten](vertretung.md) beschränken.
Unter **Einstellungen → Behandlungsteam** verbindet die Leitung einzelne
Konten mit den ihnen zugeordneten Patienten. Der Zugang setzt dann eine
Zuordnung oder eine [befristete Ausnahme](behandlungsteam.md) voraus.
Termine bewirken keine automatische Freigabe.

**Sitzungen** zeigt persönliche Sitzungen. Bei entsprechender Freigabe
kann man Sitzungen des gesamten Teams einsehen und beenden. Die Geräteangabe
stammt aus der Browserkennung und ist keine verifizierte Geräteidentität.
Im Profilmenü beendet **Benutzer wechseln** den bisherigen Zugang und
führt zur Neuanmeldung. **Arbeitsplatz sperren** entfernt die geöffneten
Praxisansichten und beendet ebenfalls die Sitzung. Der lokale Timer ersetzt
keine Sperre des Betriebssystems.

## Personen vor der Aufnahme unterscheiden

Bei einem Hinweis auf eine mögliche Dublette die vorgeschlagenen
Namen und Geburtsdaten vergleichen. **Bestehende Person öffnen** und
**Eingaben verwerfen und öffnen** beenden die Eingabe ohne Anlage.
Über **Zurück** bleiben die Eingaben erhalten. Nur wenn eine andere Person gemeint ist, die
Prüfung bestätigen und erneut speichern. Das gilt auch beim Datenimport.
Der Vergleich findet häufige Schreibvarianten und einzelne Tippfehler.
Er erfasst nicht alle möglichen Verwechslungen.

Bei bereits doppelt erfassten Personen kann die Praxisleitung in der
führenden Akte unter **Aktenzuordnung → Akte verknüpfen** beide Datensätze
vergleichen, die Übereinstimmung bestätigen und den Grund festhalten.
Über die jeweilige Zuordnung lässt sich zur anderen Akte wechseln.
**Verknüpfung aufheben** verlangt ebenfalls eine Begründung. Personen,
Dokumente, Rechte und Kopien bleiben getrennt. Es erfolgt keine automatische
Zusammenführung. Den Verlauf unter **Aktenzuordnung** prüfen.

## An zwei Plätzen arbeiten

Unter **Patienten** nach Wortanfang, Geburtsdatum, Telefonnummer oder
E-Mail suchen. Mehrere Wörter grenzen die Auswahl ein. Die Liste zeigt
Seiten mit bis zu 30 Treffern. Vor dem Öffnen das Geburtsdatum vergleichen.

Ändert jemand die Stammdaten oder einen Termin während der Bearbeitung,
zeigt **Änderungen vergleichen** beide Fassungen. Bei konkurrierenden
Änderungen am selben Feld den gewünschten Wert ausdrücklich auswählen.
Bei geänderter Patientenzuordnung auch den Terminhinweis prüfen. Über
**Auswahl übernehmen** zum Formular zurückkehren und nach Kontrolle erneut
speichern. **Zurück zur Eingabe** behält den eigenen Entwurf.

Fehlt die Bestätigung nach einem Verbindungsabbruch, versucht die Anwendung
bei unterstützten lokalen Aktionen die Übermittlung einmal erneut. Falls der
Status unklar bleibt, die identische Eingabe im selben geöffneten Formular
wiederholen. Nach einem Neuladen, einer Sperre oder einem Benutzerwechsel
zuerst prüfen, ob der Datensatz oder eine Aufgabe bereits angelegt wurde.

## Einrichtung und Dokumentation

- **Einstellungen → Praxis** speichert Kontaktangaben, Standorte mit eindeutigen
  Raumnamen, allgemeine Öffnungszeiten und Aktenvorlagen. Die Raumnamen stehen
  im Termindialog als Vorschläge bereit. Freie Eingaben bleiben möglich.
  Die optionale Zeitprüfung gilt für Neuanlage und Änderung von Terminen.
  Vorlagen dürfen keine persönlichen Angaben enthalten.
- **Patienten → Patientenakte** bietet einen durchsuchbaren Verlauf. Einträge
  sind unveränderlich. Pro Person und Verfasser existiert ein persönlicher,
  verschlüsselter Entwurf. Nach einer Eingabepause von 650 ms wird er gesichert.
  Beim Schließen wird noch ausstehender Text gespeichert. Vor einem
  Benutzerwechsel den Speicherstatus prüfen. Bei konkurrierenden Änderungen
  bleibt die ältere Fassung zum Lesen geöffnet. Die noch benötigten
  Angaben prüfen. **Ohne Speichern schließen → Lokale Eingabe verwerfen**
  lässt die neuere Fassung auf dem Server unverändert. Die optionale Behandlungszeit
  bezieht sich auf Berlin. **Eintrag freigeben** macht die Dokumentation
  in der Akte sichtbar und ergänzt die Erfassungszeit sowie den Verfasser.
  Alte Einträge ohne Behandlungszeit bleiben als solche gekennzeichnet.
- [Berichtigungen und Nachträge](aktenkopie.md) direkt am Original erfassen.
  Eine Aktenkopie enthält die Originalanlagen und einen Prüfbericht.
  Die ZIP-Datei ist unverschlüsselt und muss vor einer Weitergabe geprüft werden.
- Unter **Dokumente** PDF, PNG und JPEG bis 10 MiB in die [Quarantäne](dokumente.md)
  aufnehmen. Vor der Freigabe Original und Zuordnung prüfen und die Quelle
  angeben. Die lokale Dateiprüfung umfasst keinen Virenscanner. Downloads
  werden lokal unverschlüsselt abgelegt.
- Im Profil unter **Änderungsprotokoll** kann die Praxisleitung Ereignisse
  nach Person, Teammitglied, Art und Datum filtern und die
  [Integrität der Ereigniskette](protokoll.md) prüfen.
- Im optionalen [KI-Betrieb](ai.md) lassen sich Notizen strukturieren und
  WAV-Diktate transkribieren. Das Ergebnis prüfen, übernehmen und gesondert
  als Eintrag speichern. Keine automatische medizinische Bewertung.

## Pilotbetrieb

Die Leitung öffnet **Pilotbetrieb** über die Seitenleiste oder die
Befehlspalette. Die [Anleitung](pilotbetrieb.md) beschreibt den begrenzten
Umfang, das [Register](pruefregister.md), den Tagesabgleich und die
Wiederaufnahme. In der laufenden Simulation sehen alle Mitglieder den
Schalter **Pilot anhalten**. Bei einer Abweichung die Arbeit unterbrechen,
die Leitung informieren und das vereinbarte Ersatzverfahren verwenden.

## Generalprobe und Übergabe

Die [Generalprobe](generalprobe.md) ist für die Praxisleitung vorgesehen.
Im Bereich **Aufgaben** kann jedes berechtigte Teammitglied seinen
[Arbeitsbereich mit persönlichen Filtern](arbeitsbereich.md) wählen und
offene Aufgaben im Rahmen der Zugriffsrechte übergeben.

## Aufgaben und ereignisbasierte Abläufe

Unter **Aufgaben → Workflows** eine Regel anlegen. Zum Test das Ereignis
**Patient angelegt**, die Aufgabe „Unterlagen prüfen“, die auslösende Person
und einen Tag Frist wählen. Dann einen Testpatienten anlegen. Die Aufgabe
erscheint unter **Offen** und führt zur richtigen Akte. Die Person kann sie
abschließen und später wieder öffnen.

Eine Regel löst eine Folgeaufgabe aus. Alternativ ist eine feste Person
wählbar. Ereignisse umfassen Patientenneuanlage, neue, abgesagte oder gelöschte Termine,
Akteneinträge, Dokumente und Moduleinträge. Regeländerungen betreffen künftige
Ereignisse. Beim Löschen bleiben bestehende Aufgaben erhalten. Es gibt keine
freien Skripte und keine externen Aktionen. Keine personenbezogenen Daten
in Regelnamen und Aufgabenbeschreibungen eintragen.

## Module und Schnittstellen

Unter **Module** liegen sechs lokale Erweiterungen. Installieren und
Aktivieren sind getrennte Schritte. Unter **Manifest importieren** lassen
sich zusätzliche lokale JSON- oder YAML-Manifeste vor der Installation prüfen. Siehe
[Modul-SDK](../modules/README.md).

- [Physiotherapie](physiotherapie.md) verbindet Verordnungen, [Terminplanung](kalender.md),
  Sitzungen, Übungen, Befunde, Nachweise und Abschluss. Die Praxisleitung
  erreicht über **Serienübersicht** die offenen Fälle, fehlende Nachweise und
  Abweichungen. **Strg+K** oder **⌘K** öffnet die Suche nach Befehlen und Personen.
- [Psychotherapie](psychotherapie.md) dokumentiert Antragsverlauf,
  Kontingentänderungen, Sitzungen, Berichte und Abschluss.
  Für Behandlung und Verwaltung sind ausdrückliche Formularrechte nötig.
- Die Hausarztpraxis erfasst Medikation, Laborwerte, Impfungen und DMP-Verlauf.
- Das Gesprächsprotokoll ist ein einfaches Beispiel für eigene Formulare.
- Die [Privatabrechnung](privatabrechnung.md) verbindet Leistungen, Entwürfe,
  PDF-Rechnungen und Stornos mit Zahlungen, Korrekturen und Erstattungen.
  **Rechnungen** öffnet die Übersicht mit Suche, offenen Posten und CSV.
  Die [Gebührenprüfung](gebuehren.md) deckt ausgewählte Fälle ab.
- KIM-Entwürfe erzeugt lokale, unversendete EML-Dateien. Die Funktion
  enthält weder eine Adressprüfung im Verzeichnisdienst noch eine Verbindung
  zur TI. Es erfolgt kein Versand. Keine Patientendaten per normaler E-Mail
  übertragen. Eine produktive Umsetzung erfordert eine separate Integration
  der [KIM-Primärsystemschnittstelle](https://github.com/gematik/api-kim/blob/main/docs/Primaersystem.adoc).
  ePA und eRezept sind nicht angebunden.

Die [Stammdaten-Schnittstellen](exchange.md) unterstützen FHIR R4 Patient
und GDT 2.1 Satzart 6301. Sie sind kein vollständiger Aktenexport.
