# Fachmodule im lokalen Labor

Die fünf Module verwenden das [deklarative SDK](../modules/README.md) mit REST-API v1. Jedes Modul ist einzeln installierbar und pausierbar. Alle Fallbeispiele sind erfunden. Eine fachliche Abnahme durch die jeweilige Praxis steht aus.

Für die [gemeinsame Probe](freigabe.md#modulübergreifende-probe) kommt
zu den 15 Fällen ein [Heilmittelfall](examples/heilmittel.json) aus der
Physiotherapie hinzu. Den [Ablauf](heilmittel.md) getrennt prüfen.

## Fälle ausprobieren

1. Im Bereich **Module** das gewünschte Modul suchen. Die Paketdetails und Formularnamen prüfen, dann **Installieren** und **Aktivieren**. Für diese Probe eine getrennte Testinstallation ohne laufende Pilotsimulation verwenden.
2. Als Praxisleitung in **Generalprobe → Datenumzug → Eigene JSON-Datei prüfen** die passende Datei aus der folgenden Tabelle auswählen. Die Vorschau muss drei Personen und die angegebene Anzahl an Moduleinträgen zeigen. Bei Zuordnungsproblemen zuerst die Quelle prüfen. In einer leeren Testinstallation sollten alle Zeilen eindeutig zugeordnet sein.
3. Übernahme bestätigen. Dieselbe Datei noch einmal in der Vorschau prüfen. Alle Zeilen sollten bereits vorhanden sein. Die Quellkennungen pro Datei beibehalten.
4. Über **Patienten** nach dem Vornamen in der Tabelle suchen. Nach Abgleich des Geburtsdatums den Reiter des Fachmoduls öffnen. Ein Klick auf einen Verweis führt zum zugehörigen Eintrag. Neue Formulare erscheinen, sobald die benötigten Einträge vorhanden sind und die Zugriffsrechte passen.
5. Mit dem Fachteam Original, abweichenden Fall, Berichtigung und Export durchgehen. Die Verantwortung für jeden Schritt und offene Abweichungen vor einer Freigabe namentlich festhalten.

| Modul und Testdatei | Personen und Moduleinträge | Fall 1 | Fall 2 | Ausnahmefall |
|---|---:|---|---|---|
| [Ergotherapie](../modules/occupational-therapy/manifest.json) · [Daten](examples/occupational-therapy.json) | 3 + 18 | Jona erreicht das Frühstücksziel | Mira erhält einen Zwischenbericht zum Einkauf | Filiz erhält ein neues Ziel wegen fehlenden Materials |
| [Logopädie](../modules/speech-therapy/manifest.json) · [Daten](examples/speech-therapy.json) | 3 + 18 | Sören bittet um Selbstauskunft | Paulas Vollmacht erfasst nur den Übungsplan | Für Rani fehlt ein Nachweis, Auskunft abgelehnt |
| [Hausarzt · Verlauf](../modules/family-care/manifest.json) · [Daten](examples/family-care.json) | 3 + 17 | Olga hat zwei dokumentierte Planstände und einen Impfeintrag | Carlo durchläuft zwei Programmtermine | Nellis auffällig gekennzeichneter Testbefund wird zugeordnet und geprüft |
| [Augenheilkunde](../modules/ophthalmology/manifest.json) · [Daten](examples/ophthalmology.json) | 3 + 18 | Darios Messreihe rechts | Talias Messreihe links | Ein Messpunkt bei Hauke ist unbrauchbar, der Brief zurückgestellt |
| [Heilpraktiker](../modules/naturopathy/manifest.json) · [Daten](examples/naturopathy.json) | 3 + 15 | Leon schließt das Testgespräch ab | Theo vereinbart einen Folgekontakt | Jasmins Termin fällt aus, die Briefprüfung bleibt offen |

## Fachlicher Abgleich

**Ergotherapie.** Nach dem Alltagsbefund gemeinsam ein beobachtbares Erstziel mit Kriterium und Auswertungsdatum festhalten. Im [Zielverlauf](#zielverlauf-in-der-ergotherapie) die Maßnahme dokumentieren und mit dem Ziel abgleichen. Der gesonderte [SDK-Beispielfall für Terminserien](examples/ergotherapie.json) hat eine andere Modulkennung.

**Logopädie.** Ziel, Übungsplan, Verlauf und Berichtsentwurf aufeinander beziehen. Für jede anfragende Person eine eigene Auskunftsanfrage zum Entwurf erfassen. Die [Ausgabe für zu Hause](#übungen-für-zu-hause-in-der-logopädie) beschränkt sich auf einzeln freigegebene Übungen einer konkreten Planfassung. Die fachliche Prüfung der Berechtigung und die Übergabe bleiben Aufgaben der Praxis.

**Hausarztpraxis.** Das [bestehende Hausarztmodul](../modules/general-practice/manifest.json) bleibt unverändert. Im eigenständigen Modul **Hausarzt · Verlauf** einen Betreuungsanlass mit Quellenbezug beginnen. Angaben aus anderen Modulen anhand des Belegs manuell abgleichen. Eine Änderung der Medikation ist ein neuer datierter Eintrag mit bisherigem und aktuellem Stand laut Quelle. Impfereignisse und Programmabschnitte jeweils einzeln dokumentieren. Im dritten Fall Auftrag TEST-L3, Kennzeichnung laut Befund, Zuständigkeit und Prüffrist kontrollieren. Die offene Rückfrage und die spätere Kenntnisnahme verweisen beide auf den Befund. Eine Rückmeldung schließt die manuelle Wiedervorlage fachlich ab. Zuständigkeit und Fälligkeit im Formular dienen der Dokumentation. Für eine Aufgabe zusätzlich eine geprüfte [Workflow-Regel](workflows.md) nutzen. Es erfolgen keine diagnostische Bewertung, automatische Fristüberwachung oder DMP-Übermittlung.

**Augenheilkunde.** Für jede Messgröße, Einheit und Seite eine eigene Reihe anlegen. Messpunkte mit Gerätekennung, Softwarestand, Verantwortung und Qualitätsvermerk dokumentieren. Im dritten Fall muss der verworfene Messpunkt erkennbar bleiben. Den Befund auf den maßgeblichen Messpunkt beziehen und die Vergleichbarkeit im Text beurteilen. Briefentwurf und Briefprüfung erfolgen getrennt. Es besteht keine direkte Geräteverbindung.

**Heilpraktiker.** Das Erstgespräch grenzt den vereinbarten Umfang ein. Die Privatvereinbarung hält Leistungskennung und Fassung der Vereinbarung fest. Im Verlauf die tatsächlich erbrachte Leistung oder den Ausfallgrund dokumentieren. Im dritten Fall darf aus der Anfrage keine Rechnung entstehen. Das Modul löst selbst keine Buchungen aus. Für eine getrennt zu prüfende [Privatabrechnung](privatabrechnung.md) Preis, Kennung, Leistungsdatum, Vereinbarung und Berechtigung vor der Übernahme manuell prüfen. Eigene Formulare können in einem gesonderten Modul mit neuer Kennung erprobt werden.

## Zielverlauf in der Ergotherapie

Für den Beispieldatensatz das Modul **Ergotherapie 1.1.0** verwenden. Bei installiertem [Original 1.0.0](../modules/occupational-therapy/1.0.0.json) zuerst sichern, Rollen abgleichen und unter **Module** das Update prüfen und bestätigen. Die Akten bleiben unverändert. Ohne eindeutige Verknüpfung erscheint an einer alten Zieländerung oder einem alten Folgeziel **Vorgänger ungeklärt**. Die Software errät keine Beziehung aus Datum, Titel oder gemeinsamem Befund. Eine bereits übernommene ältere Testdatei bleibt im Ursprungsstand. Die aktualisierte Datei in einer eigenen leeren Testinstallation erproben.

1. Bei Filiz im **Zielverlauf** die zweite Vereinbarung wählen. Links steht das bisherige Ziel mit allen Materialien, daneben das neue Kriterium für zwei Materialien und der Auswertungstermin 20.03.2026. Über **Zum Vorgänger** und **Zum Nachfolger** beide Fassungen vergleichen. Die Verweise unter dem Vergleich öffnen den jeweiligen Originaleintrag mit Nachträgen. Der Abschlussbericht beendet das neue Ziel.
2. Bei Mira lässt der Zwischenbericht die Bearbeitung offen. Auf zwei Arbeitsplätzen dasselbe Ziel auswählen, **Ziel ändern oder fortführen** öffnen und jeweils einen anderen Vorschlag speichern. Nur der erste kann das alte Ziel ersetzen. Auf dem zweiten Arbeitsplatz den Konflikt lesen, schließen und **Neu laden**. Für unabhängige Ziele zum selben Befund jeweils **Erstziel** wählen.
3. Ein weiteres Erstziel mit heutigem Auswertungstermin anlegen. Unter **Heute** öffnet **Ziel auswerten** genau dieses Ziel. Den Abgleich nach der ersten Maßnahme dokumentieren. Der Hinweis entfällt, bis eine weitere Maßnahme einen erneuten Abgleich erfordert. Die Übersicht berücksichtigt überfällige Termine und setzt Schreibzugriff auf den Zielabgleich voraus.

Das Profil `goalSeries: true` verwendet die fünf Formulare des [Manifests](../modules/occupational-therapy/manifest.json) mit `explicitAccess: true`. Zieländerung und Folgeziel benötigen den Verweis `previous` auf das bisherige Ziel desselben Befunds. Das Erstziel hat keinen Vorgänger. Die jüngste Maßnahme bestimmt den Zielabgleich. Erst danach sind Änderung oder Bericht möglich. Für Berichte zählt der jüngste Abgleich dieser Maßnahme. Abschluss, Abbruch und Ablösung beenden die weitere Erfassung am bisherigen Ziel. Berichtigungen bleiben möglich. Der Auswertungstermin liegt frühestens am Tag der Vereinbarung. Die zeitliche Reihenfolge und gleichzeitige Änderungen prüft der Server auch beim Import. Die [Zielverlaufsproben](../server/modules/goals.test.ts) verwenden ausschließlich synthetische Daten.

## Übungen für zu Hause in der Logopädie

Das mitgelieferte Modul Logopädie 1.0.0 verwendet seine bisherigen sechs Formulare. Die [Beispieldaten](examples/speech-therapy.json) bleiben unverändert. Eine als Freitext dokumentierte **Freigabeprüfung** allein erlaubt keinen Druck. Für jede Person und Planfassung ist eine eigene Entscheidung erforderlich.

1. Bei Paula **Logopädie → Plan ändern** öffnen. Die erste Fassung gehört zum Ziel „Eine Bildfolge erzählen“. Als Übung je eine Zeile „Karte eins“ und „Karte zwei“ eintragen. Das aktuelle Datum und den vereinbarten Umfang prüfen und **Neue Fassung speichern** wählen. Parallele Änderungen auf derselben Ausgangsfassung werden abgewiesen. Die vorherige Fassung bleibt sichtbar.
2. Unter **Verlauf** die zweite Planfassung auswählen und eine neue Rückmeldung dokumentieren. Beide Fassungen mit ihren jeweiligen Rückmeldungen vergleichen. Über **Original öffnen** den Plan und seine Nachträge lesen.
3. Für den neuen Verlauf einen **Berichtsentwurf** erstellen und darauf eine **Auskunftsanfrage** beziehen. Den Nachweis und den konkreten Umfang für die bevollmächtigte Testperson B prüfen. Die alte Anfrage mit Frist 27.03.2026 bezieht sich ausschließlich auf die bisherige Fassung.
4. Unter **Übungen für zu Hause** bei der neuen Anfrage **Übungen freigeben** wählen. Nur „Karte zwei“ markieren, Frist und Begründung angeben und die Prüfung bestätigen. Pro Freigabe sind höchstens 50 vollständige Übungszeilen möglich. Leerzeilen zählen nicht. Keinen Namen, Befund oder internen Vermerk in eine Übungszeile schreiben.
5. In **Übungen drucken** Person, Umfang und Frist erneut prüfen. Der Server liefert nur die freigegebenen Übungszeilen. Im Druckdialog Kopf- und Fußzeilen deaktivieren und vor der Übergabe den Ausdruck kontrollieren. Die App protokolliert die Ausgabe an den Browser. Ob der Druckdialog abgebrochen, das Blatt gedruckt oder übergeben wurde, kann sie nicht feststellen.
6. **Freigabe zurückziehen** mit Grund bestätigen. Eine erneute Ausgabe muss scheitern. Bei Rani bleibt die abgelehnte Anfrage gesperrt. Abgelaufene, zurückgestellte oder ersetzte Freigaben lassen sich ebenfalls nicht drucken. Bei Nachträgen an Plan, Verlauf, Bericht, Anfrage oder Freigabe sind die betroffenen Quellen vor einer neuen Anfrage zu erneuern.

Für den Plan genügt das Schreibrecht auf `plan` mit seinen Lesevoraussetzungen. Zum Vergleichen der Rückmeldungen zusätzlich `session` lesen. Übungsfreigabe, Rücknahme und Druck benötigen Leserechte an allen sechs Formularen. Freigabe und Rücknahme erfordern zusätzlich das Schreibrecht an `review`, der Ausdruck stattdessen `core.export.run`. Eine Freigabe erteilt der Bezugsperson keinen Kontozugriff. Die Praxis prüft Identität und Nachweis manuell. Es erfolgt kein Versand.

Bei Änderungen nennt `POST /modules/speech-therapy/patients/:id/entries` die aktuelle Plan-ID in `previousPlan`. Die neue Fassung bleibt ein eigener Eintrag unter demselben Ziel. Für `POST /modules/speech-therapy/patients/:id/exercises` kontrolliert der Server Anfrage, Planfassung und Entscheidung bei jeder Ausgabe erneut. Ein importierter Vermerk ohne die zugehörige protokollierte Freigabe genügt nicht. Die [API-Tests](../server/modules/speech.test.ts) prüfen manipulierte Werte, Rollen, konkurrierende Änderungen und Wiederholungen. Die [Browserprobe](../scripts/speech-browser.mjs) prüft den sichtbaren Druckinhalt unter den Druckstilen mit einer simulierten Druckfunktion.

## Rollen und Grenzen

Die Manifeste setzen `explicitAccess` auf `true`. Automatisch erhält nur die **Praxisleitung** Modulrechte. Ein Konto mit **Behandlung**, **Empfang** oder **Technische Administration** benötigt eine zusätzliche eigene Rolle mit passenden Formularrechten. Die Rechte greifen auch bei einer lokalen Offline-Installation. Bereits vorhandene Rollen mit derselben Modulkennung vor dem Einsatz abgleichen.

In der Ergotherapie ab Modulversion 1.1.0 brauchen die gemeinsame Ansicht, Verlaufseinträge ab der Zielvereinbarung und ihre Nachträge alle fünf Formularleserechte. Diese Rechte einzeln prüfen und freigeben. Für jeden Schreibschritt zusätzlich das betreffende Schreibrecht vergeben. Ein Alltagsbefund kann weiterhin separat erfasst werden. Bei Teileinsicht bleiben die freigegebenen Originale sichtbar.

Für eine minimale Leseprobe ein eigenes Rollenprofil mit genau dem Recht aus der zweiten Spalte anlegen. Beim Speichern werden die nötigen Kernrechte für Akten und Stammdaten ergänzt. Die Leserechte an der Kernakte beim Berechtigungskonzept berücksichtigen. Für den vollen fachlichen Schreibablauf die Formulare aus der dritten Spalte jeweils mit `<Modul>.<Formular>.write` freigeben. Die Lesevoraussetzungen werden ergänzt. Für einen kleineren Arbeitsbereich ausschließlich die benötigten Schritte wählen.

| Modul | Erstes Formular lesen | Formularfolge für die vollständige Schreibprobe |
|---|---|---|
| Ergotherapie | `occupational-therapy.assessment.read` | assessment, goal, session, evaluation, report |
| Logopädie | `speech-therapy.goal.read` | goal, plan, session, report, request, review |
| Hausarzt · Verlauf | `family-care.case.read` | case, medication, lab, review, vaccination, programme, recall, resolution |
| Augenheilkunde | `ophthalmology.series.read` | series, sample, finding, letter, review |
| Heilpraktiker | `naturopathy.intake.read` | intake, agreement, visit, letter, review |

Die Formularrechte gelten innerhalb des jeweiligen Aktenzugriffs. Für eingeschränkte Konten [Vertretung](vertretung.md) und Behandlungsteam prüfen. Keine gemeinsame Sammelrolle für alle Fachrichtungen vergeben. Dokumente folgen weiterhin den Kernrechten. Eine fachlich getrennte Dokumentenablage muss für den jeweiligen Einsatz gesondert beurteilt werden.

Verweise prüfen Modul, Zieltyp und Akte. Die Reihenfolge von Ereignissen, Berechtigung einer anfragenden Person, Auswahl des richtigen Belegs innerhalb einer Akte und fachliche Freigabe bleiben menschliche Aufgaben. Die genannten Prüfformulare erzeugen interne Vermerke. Ein unabhängiges Vieraugenverfahren, eine Signatur oder ein externer Austausch entstehen dadurch nicht.

## Korrektur, Export und Rückweg

Mit dem jeweiligen Schreibrecht eine **Berichtigung** mit Begründung zur ursprünglichen Fassung ergänzen. Fachliche Entwicklungen als neue Einträge speichern. Für die [Aktenkopie](aktenkopie.md) sind die Rechte für die verwendeten Formulare und die entsprechende Exportfreigabe erforderlich. Eine unvollständige Berechtigung sperrt die Vollkopie. Nach Deaktivierung über das Modularchiv als Praxisleitung mit Anlass nachlesen. Nach erneuter Aktivierung die Einträge mit der vorherigen Kopie vergleichen.

Die [automatisierten Tests](../server/modules/specialty.test.ts) prüfen diese Schritte pro Fall, einschließlich der Querverweise und der Zugriffssperren. Für die [Wiederherstellungsprobe](wiederanlauf.md) vor einer Abnahme alle 15 Testakten sichern, auf einem getrennten Ziel einspielen und die fünf Mengen, Originale, Berichtigungen, Kästchen der Rechteverwaltung und die jeweils dritte Ausnahme mit dem Ausgangsstand vergleichen. Eine unabhängige Wiederherstellung und die fachlichen Abnahmen stehen aus.
