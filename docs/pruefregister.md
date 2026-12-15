# Prüfregister für die Pilotsimulation

Version 1.0.0-rc.1 verwendet ausschließlich synthetische Fälle. Das Prüfregister
hält fest, wer welchen Sachverhalt in welcher Fassung geprüft hat. Die
Praxisleitung trägt im Bereich **Pilotbetrieb** nur Belegkennungen und
Übungsangaben ein. Die zugehörigen Berichte bleiben in der geschützten
Ablage. Keine Patientenangaben, Zugangsdaten oder Schlüssel eintragen.

## Vorbereiten

Zuerst den Umfang der Simulation festlegen. Dazu gehören die erlaubten
Daten, der Teilnehmerkreis, die Rollen, die führende Dokumentationsstelle
je Prozess und das Ende des Versuchs. Die [Generalprobe](generalprobe.md)
liefert Hinweise für diese Festlegung. Ihre Ergebnisse werden nicht
automatisch als Nachweise für den Pilotplan übernommen.

Die sieben Themen unter **Prüfregister Deutschland** entsprechen den
[Prüffragen für Deutschland](pruefplan.md#prüfregister-für-deutschland).
Die zuständige Person prüft die Quellen aus
[Kapitel 09](../ROADMAP.md#09-prüfplan-für-deutschland) für den benannten
Einsatzbereich und dokumentiert die tatsächlich verwendete Fassung.
Beim Anlegen sind alle Themen offen.

## Einen Nachweis erfassen

1. Das Thema öffnen und Funktion und Zweck auf den konkreten Pilotumfang
   beziehen. Die genaue Quelle und die verwendete Fassung eintragen.
2. **Klärung offen** wählen, solange Fragen bestehen. Als Nachweis den
   bisherigen Prüfstand und die offene Frage festhalten. Nach erfolgreicher
   Prüfung **Nachgewiesen** wählen und den Geltungsgrund dokumentieren.
   Falls ein Thema für den festgelegten Umfang nicht einschlägig ist,
   **Begründete Ausnahme** wählen. Auch hierfür sind Begründung,
   Prüfperson, Quelle, Fassung und Beleg erforderlich.
3. Prüfdatum, verantwortliche Person und Prüfperson angeben. Ergebnis und
   Kennung des Belegs so erfassen, dass eine andere Person ihn findet.
   Die Angabe einer Prüfperson bestätigt weder ihre Identität noch ihre
   Unabhängigkeit.
4. Den nächsten Prüfanlass benennen, etwa den Wechsel des Dienstleisters.
   Optional zusätzlich **Gültig bis einschließlich** eintragen. Das Datum
   darf nicht vor der Prüfung liegen. Ab dem folgenden Kalendertag in
   Europe/Berlin ist die erneute Prüfung fällig. Ereignisse wie ein
   Anbieterwechsel muss die verantwortliche Person selbst nachverfolgen.
5. **Nachweis speichern** wählen. Bei einer zwischenzeitlichen Änderung
   den aktuellen Stand neu laden und die Angaben vor dem erneuten
   Speichern vergleichen.

## Vier Startnachweise

Zusätzlich zum Umfang müssen die vier weiteren
[Startbedingungen](../ROADMAP.md#bedingungen-für-den-start) einzeln
nachgewiesen werden. Für sie ist keine Ausnahme vorgesehen.

| Nachweis | Was der Beleg abdecken soll |
| --- | --- |
| Fachprüfung und Datenschutz | Abschluss beider Prüfungen und erfolgreiche Nachtests aller hohen und kritischen Risiken |
| Übung auf den vorgesehenen Geräten | Sperren, Ausfall, Nachtrag, Sicherung und Wiederanlauf durch Team, Vertretung und IT |
| Rückweg und Zugriffsrechte | [Ausstieg](ausstieg.md), [Übernahme](umzug.md), Rückkehr zum führenden Verfahren und Einzelprüfung der Rechte je Konto |
| Getrennte Installation und Ausschlüsse | Abgrenzung von Demo und Übung, Verfahren für den Ausschluss von Testfällen und Demo-Zugängen, deaktivierte KI, ungeprüfte Erweiterungen, TI-Versand und direkte Kassenabrechnung |

Fehlende, offene und abgelaufene Einträge bleiben Sperrgründe. Das
Prüfregister prüft die Struktur und die angegebenen Daten. Es bewertet
weder die Quellen noch den Inhalt der Belege. Auch ein vollständiges
Register erteilt keine Freigabe für echte Daten. Die Vor-Ort-Prüfung
und die Entscheidung der Praxis stehen aus.

Die [Definitionen und Fristprüfung](../shared/pilot-register.ts),
die [Eingabeprüfung](../server/pilot-register.ts) und die
[automatischen Tests](../web/pilot-register.test.ts) gehören zum Quellpaket.
