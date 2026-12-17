# Zwei Planstände und ein offener Laborauftrag

**OpenHealth 9.0 Alpha · Übung zu Pharmacy und Lab mit erfundenen Daten**

Die Praxis am Markt klärt nach der Entlassung von Lea Testfall Hafen zwei
organisatorische Fragen. Welche Planfassung wurde geprüft? Zu welchem
Befund hat die Testperson schon eine Rückmeldung erhalten?
Die Zeichen im Plan und die Testwerte haben keine medizinische Bedeutung.
Die Übung erlaubt keine Therapieentscheidung oder Kommunikation mit echten
Empfängern.

## Zwei Vorproben aus der Hausarztpraxis

In `entlassung.html` die Vorproben zu [Hausarzt · Verlauf](fachmodule.md)
öffnen. Sie verwenden getrennte Ausschnitte der [Testquelle](examples/family-care.json).

- **Olga Testfall Verlauf.** Die Angaben „Begonnen“ aus Testplan A1 und
  „Pausiert“ aus A2 stehen nebeneinander. Beide Quellen prüfen. A2 ist
  jünger. Die Reihenfolge allein entscheidet den Widerspruch nicht.
- **Nelli Testfall Verlauf.** Bei Auftrag `TEST-L3` dreimal **Nächsten
  Schritt zeigen** wählen. Am 3. März bleibt die Zuordnung offen. Die
  Kenntnisnahme am 4. März lässt die Rückmeldung offen. Erst am 11. März
  ist die Wiedervorlage erledigt.

Keine Auswahl aus diesen Vorproben wird in Leas Fall übernommen. Für die
gemeinsame [Entlassungsprobe](../ROADMAP.md#zielbild-90) gelten eigene
Kennungen und feste Übungstage im Januar 2027.

## Die Rückfrage an die Apotheke

1. Die Klinik am Park bittet die Praxis um Klärung bis 15. Januar um
   16 Uhr. In der Praxis den Auftrag annehmen. Eine technische Quittung
   allein überträgt die Verantwortung nicht.
2. Unter **Medikationsplan vergleichen** Quelle, Verfasser und Datum der
   beiden Zeilen prüfen. `PLAN-H9-1` vom 12. Januar trägt das Zeichen
   „Kreis“, `PLAN-H9-2` vom 14. Januar das Zeichen „Quadrat“.
3. Im Feld **Planausschnitt** Fassung 2 auswählen. **Ausschnitt anfragen**
   wählen und vor dem Weitergeben den Inhalt in der Vorschau prüfen.
   Die Apotheke am Tor erhält die Frage und die einzelne Zeile zum
   Testpräparat H mit Zeichen, Fassung, Quellenkennung, Ursprung, Verfasser
   und Datum. Weitere Planzeilen, Identitätsdaten der Testperson,
   Klinikbericht, Pflege- und Labordaten bleiben außerhalb der Anfrage.
4. Zur Apotheke wechseln, die Zeile mit der Übungsvorlage vergleichen und
   **Antwort vorbereiten** wählen. Die Antwort bezieht sich ausschließlich
   auf die angefragte Fassung. Nach der Zustellung bleibt die Klärung offen.
5. In der Praxis Antwort und beide Quellen abgleichen. Nur wenn die Prüfung
   in der Übung erfolgt ist, das Kästchen bestätigen und **Klärung
   dokumentieren** wählen. Die frühere Quelle bleibt sichtbar. Erst der
   übergebene Prüfstand aktualisiert die Koordinationsansicht der Klinik.

**Verspätete Antwort erproben.** In einer neuen Runde zuerst zu Fassung 1
anfragen, die Antwort für diese Fassung zurückhalten und anschließend
Fassung 2 wie oben klären. Die spätere Zustellung der ersten Antwort
ergänzt nur die erste Frage. Eine erneute Zustellung derselben Antwort
ändert die Klärung ebenfalls nicht.

**Neue Fassung erproben.** Unter **Weitere Planänderung erproben** die
dritte Fassung einspielen. Der Punkt öffnet sich erneut. Bis zur neuen
Rückfrage, Antwort und Dokumentation fehlt in der aktualisierten
persönlichen Übersicht ein bestätigter Planwert. Der frühere Prüfstand
bleibt in der Praxis nachvollziehbar.

## Den Laborauftrag verfolgen

Die Praxis übernimmt den Auftrag für den erwarteten Befund bis
18. Januar um 14 Uhr. Unter **Befund nachverfolgen** den Auftrag
`TEST-H9-41` prüfen und **Befund anfordern** wählen. Der fachliche Inhalt
an Labor West besteht ausschließlich aus der Auftragskennung und der
Art der Nachricht. Im Labor **Befund vorbereiten** wählen und die erste
Fassung zustellen. Zum Test dieselbe Lieferung erneut einlesen.

| Schritt in der Praxis | Erwartetes Ergebnis |
| --- | --- |
| Eingang vergleichen | Genau eine Fassung `BEF-H9-1` mit sieben Testeinheiten liegt vor. Sie wartet auf Zuordnung. |
| **Lokaler Datensatz** wählen und **Befund zuordnen** | Die namensgleiche Person `H9-14` mit Geburtsdatum 16.08.1992 wird abgewiesen. Erst `H9-41` mit Geburtsdatum 18.06.1992 passt zum Übungsauftrag. |
| Fassung prüfen und **Kenntnisnahme dokumentieren** | Das prüfende Team ist erkennbar. Die Rückmeldung bleibt offen. |
| Rückmeldung nachspielen | Unter **Weg der Rückmeldung** telefonisch oder persönlich auswählen. Erst nach erfolgter Rückmeldung bestätigen und **Rückmeldung dokumentieren** wählen. |

Nach Abschluss den Schichtwechsel von Team Morgen an Team Abend anbieten
und übernehmen. Im Labor **Berichtigung vorbereiten** wählen und zustellen.
`BEF-H9-2` vom 19. Januar mit neun Testeinheiten ersetzt die erste Fassung.
Die Berichtigung öffnet nur den Laborpunkt wieder. Das neue Prüfziel ist
der 19. Januar um 14 Uhr. Die frühere Fassung samt damaligem Team und Weg
der Rückmeldung bleibt sichtbar. Für die Berichtigung alle Schritte der
Praxis wiederholen. Eine verspätete erste Fassung verdrängt die
Berichtigung auch dann nicht, wenn sie erstmals nach ihr eintrifft.

## Prüfvermerk in der Praxis

Team Morgen hat in der Übung die feste Fachperson M. Probe, Team Abend
die Fachperson A. Probe. Das lokale Prüfprotokoll bindet Kennung, Fassung,
Fachperson und Übungstag. Beim Schichtwechsel bleibt die frühere Prüfung
bei ihrer ursprünglichen Person. In der Praxisübersicht lässt sich der
Weg der Rückmeldung je Befund nachlesen. Die Klinik erhält den Stand und
das zugehörige Team. Die Namen der prüfenden Fachpersonen und der Weg der
Rückmeldung bleiben in der Praxis.

## Grenzen und Wiederholung

Die Kennungen für Fall, Nachricht und beteiligte Stellen gehören zur
technischen Hülle. Sie erlauben Rückschlüsse auf zusammengehörige
Lieferungen. Die Übung verwendet feste, streng geprüfte Datenfelder.
Sie stellt keine unabhängige Prüfung der Absenderidentität bereit.
Eine bereits gespeicherte persönliche Übersicht kennt Änderungen erst
nach der Weitergabe einer neuen Ausgabe. Die Prüfung mit externen
Einrichtungen, echten Systemen und einer verantwortlichen Fachperson
steht aus.

Die [Logik für die Fachprobe](../shared/discharge-evidence.ts) verwendet
für jede Fassung einen festen Quellenbezug. Wie im
[Austauschlabor](austauschlabor.md) werden unbekannte Zusatzfelder und
widersprüchliche Angaben zur gleichen Kennung zurückgewiesen.
Im vollständigen Projekt mit installierten Abhängigkeiten lassen sich die
[Tests](../web/discharge-evidence.test.ts) ohne Datenbank wiederholen.

```sh
node --import tsx --test web/discharge-evidence.test.ts
```
