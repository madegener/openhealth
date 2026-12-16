import type { AppointmentType } from '../../shared/types'

export type DemoForm = {
  title: string
  source: string
  fields: [string, string][]
}

type Case = {
  name: string
  birthDate: string
  topic: string
  history: string
  progress: string
  forms: [DemoForm, DemoForm]
  type: AppointmentType
}

function physio(name: string, birthDate: string, topic: string, history: string, goal: string,
  progress: string, exercise: string, observation: string): Case {
  return {
    name, birthDate, topic, history, progress, type: 'Behandlung',
    forms: [
      { title: 'Heilmittelverordnung', source: 'Orthopädie am Lindenplatz', fields: [
        ['Anlass', topic], ['Heilmittel', 'Krankengymnastik · 6 Einheiten'],
        ['Therapieziel', goal], ['Rückmeldung', 'Verlaufsbericht zum Abschluss der Serie erbeten.'],
      ] },
      { title: 'Übungsplan', source: 'Physiotherapie', fields: [
        ['Ziel im Alltag', goal], ['Gemeinsam erprobt', exercise],
        ['Rückmeldung aus der Therapie', progress], ['Beim nächsten Termin besprechen', observation],
      ] },
    ],
  }
}

function therapy(name: string, birthDate: string, topic: string, history: string, goal: string,
  progress: string, title: string, observations: [string, string][], next: string): Case {
  return {
    name, birthDate, topic, history, progress, type: 'Behandlung',
    forms: [
      { title, source: 'Selbstauskunft', fields: observations },
      { title: 'Sitzungsprotokoll', source: 'Psychotherapie', fields: [
        ['Schwerpunkt', topic], ['Persönliches Ziel', goal], ['Rückblick', progress], ['Vereinbarung', next],
      ] },
    ],
  }
}

function family(name: string, birthDate: string, topic: string, history: string, progress: string,
  report: DemoForm, followUp: DemoForm, type: AppointmentType = 'Kontrolle'): Case {
  return { name, birthDate, topic, history, progress, type, forms: [report, followUp] }
}

export const practices = {
  physiotherapie: {
    label: 'Physiotherapie', name: 'Physiotherapie am Park',
    team: ['Mira Baumann', 'Jonas Weber', 'Leonie Seidel'],
    rooms: ['Bewegungsraum', 'Therapie 1', 'Therapie 2'],
    tasks: ['Rückruf zur sechsten Einheit', 'Übungsplan für die Schulter bereitlegen',
      'Termin für das Gangtraining bestätigen', 'Bericht für die Orthopädie vorbereiten'],
    cases: [
      physio('Laura Wagner', '1988-03-25', 'Rechtes Knie nach Meniskusoperation',
        'Beim Abwärtsgehen auf der Treppe noch unsicher. Wohnung im zweiten Stock ohne Aufzug. Aktive Beugung rechts 105°.',
        'Zwei Stockwerke im Wechselschritt bewältigen.',
        'Beugung rechts 115°. Eine Etage aufwärts im Wechselschritt, abwärts noch mit Handlauf.',
        'Gewichtsverlagerung am Geländer und kontrolliertes Aufstehen von der Sitzbank.',
        'Wie sicher fühlt sich die letzte Stufe vor dem Absatz an?'),
      physio('Cem Aydin', '1974-07-14', 'Linke Schulter bei Überkopfarbeit',
        'Beim Einräumen hoher Regale seit dem Umzug Schmerzen links. In Ruhe beschwerdefrei.',
        'Ordner wieder ins obere Büroregal stellen.',
        'Armhebung bis 135° möglich. Leere Ordner lassen sich wieder einräumen.',
        'Gleiten mit dem Unterarm an der Wand. Griff zu einem leeren Ordner im Stand.',
        'Bei welcher Regalhöhe beginnt das Ziehen?'),
      physio('Lina Peters', '1993-10-19', 'Sprunggelenk rechts nach Umknicken',
        'Unsicherheit auf Kopfsteinpflaster, besonders auf dem Weg zur Arbeit. Sportpause seit dem Unfall.',
        'Den unebenen Weg zur Haltestelle ohne Pause zurücklegen.',
        'Auf ebenem Grund wieder sicher. Einbeinstand rechts für 18 Sekunden gehalten.',
        'Standwechsel vor dem Spiegel und Abrollen auf der Matte.',
        'Wie hat sich der Weg zur Haltestelle im Wochenverlauf verändert?'),
      physio('Erwin Bode', '1957-04-03', 'Beweglichkeit der rechten Hüfte',
        'Das Einsteigen ins Auto fällt nach längeren Spaziergängen schwer. Niedrige Sitze werden gemieden.',
        'Selbstständig auf den Fahrersitz wechseln.',
        'Transfer von der Bank in den Stand ohne Abstützen gelungen. Drehen bleibt mühsam.',
        'Sitzwechsel auf unterschiedlich hohen Bänken und seitliches Umsetzen.',
        'Welche Sitzhöhe war im Alltag angenehm?'),
      physio('Sina Vogt', '1981-02-11', 'Nackenbeschwerden am Bildschirm',
        'Nachmittags Spannung bis zum rechten Schulterblatt. Beim Radfahren ist der Schulterblick eingeschränkt.',
        'Beim Abbiegen wieder frei nach rechts schauen.',
        'Drehung nach rechts im Sitzen von 50° auf 60° verbessert. Nach langen Besprechungen weiter verspannt.',
        'Brustkorbdrehung im Sitz und Blickwechsel zu seitlichen Markierungen.',
        'Bei welchen Tätigkeiten tritt die Spannung zuerst auf?'),
      physio('Nils Krüger', '1998-06-08', 'Vorderer Knieschmerz links',
        'Beschwerden beim Bergablaufen nach einer Wanderung, ebenes Gelände problemlos.',
        'Die kurze Runde am Hang wieder gehen können.',
        'Kleine Stufe mehrfach kontrolliert bewältigt. Am Hang nach zehn Minuten noch Pause nötig.',
        'Langsames Absteigen von einer niedrigen Stufe mit seitlicher Stütze.',
        'Wie lange war der Abstieg ohne Pause möglich?'),
      physio('Eva Lindner', '1962-12-17', 'Rechtes Handgelenk nach Ruhigstellung',
        'Gläser öffnen und eine volle Tasse halten fällt schwer. Beweglichkeit morgens am geringsten.',
        'Beim Frühstück die Kaffeekanne selbst anheben.',
        'Leere Kanne mit einer Hand sicher angehoben. Drehbewegung beim Öffnen noch eingeschränkt.',
        'Greifen unterschiedlich großer Becher und Drehen eines weichen Balls.',
        'Welche Griffform hat sich bewährt?'),
      physio('David Nguyen', '1984-05-22', 'Lendenbereich bei langen Fahrten',
        'Nach etwa einer halben Stunde im Lieferwagen ziehender Schmerz beim Aussteigen.',
        'Die erste Liefertour ohne zusätzliche Unterbrechung schaffen.',
        'Erste Tour mit einer kurzen Pause geschafft. Beim Aussteigen weniger Anlaufschmerz.',
        'Wechsel zwischen aufrechter und entspannter Sitzhaltung und Aufstehen vom Hocker.',
        'Wie verlief die längste Fahrt?'),
      physio('Mona Engel', '1979-01-13', 'Linker Ellenbogen beim Greifen',
        'Arbeiten mit der Gartenschere seit drei Wochen erschwert. Keine Beschwerden in Ruhe.',
        'Kleine Zweige wieder selbst schneiden.',
        'Lockerer Zangengriff möglich, kräftiges Zupacken noch unangenehm.',
        'Wechsel zwischen Öffnen der Hand und Greifen eines Schwamms.',
        'Wie reagierte der Arm bei der Gartenarbeit?'),
      physio('Karl Thomsen', '1952-11-09', 'Gangsicherheit nach längerer Pause',
        'Nach Klinikaufenthalt auf längeren Wegen unsicher. Geht aktuell mit Begleitung einkaufen.',
        'Den Wochenmarkt wieder allein erreichen.',
        '200 Meter mit einer Sitzpause zurückgelegt. Richtungswechsel deutlich sicherer.',
        'Gehen entlang von Bodenmarkierungen und Wendung an einer Bank.',
        'An welcher Stelle des Weges wurde eine Pause gebraucht?'),
    ],
  },
  psychotherapie: {
    label: 'Psychotherapie', name: 'Psychotherapie am Ufer',
    team: ['Dr. Nora Beck', 'Paul Lenz', 'Samira Hahn'],
    rooms: ['Gespräch 1', 'Gespräch 2', 'Praxisraum'],
    tasks: ['Schlaftagebuch für die Sitzung sichten', 'Gesprächsnotizen zur Probepräsentation zuordnen',
      'Folgetermin nach Dienstplan abstimmen', 'Aktivitätenliste für die Sitzung bereitlegen'],
    cases: [
      therapy('Johanna Stein', '1990-09-17', 'Abendliches Grübeln',
        'Seit dem Wechsel der Teamleitung kreisen die Gedanken abends um unerledigte Aufgaben. Am Wochenende gelingt das Abschalten leichter.',
        'Abends wieder lesen und das Arbeitstelefon liegen lassen.',
        'An zwei Abenden gelang der Übergang vom Schreibtisch zum Lesen. Das Schlaftagebuch zeigt längere Wachphasen nach späten Nachrichten.',
        'Schlaftagebuch', [
          ['Erster Abend', '22.30 Uhr ins Bett, etwa 50 Minuten wach. Dienstliche Nachricht kurz vor dem Schlafengehen.'],
          ['Zweiter Abend', 'Ab 21 Uhr gelesen. Gegen 23 Uhr eingeschlafen und einmal kurz wach geworden.'],
          ['Dritter Abend', 'Nach einem Spaziergang um 22.45 Uhr ins Bett. Nach etwa 20 Minuten eingeschlafen.'],
          ['Eigene Beobachtung', 'Wenn ich die Aufgaben für morgen schon aufgeschrieben habe, schaue ich seltener auf das Telefon.'],
        ], 'Beim nächsten Gespräch die Abende mit und ohne Arbeitstelefon vergleichen.'),
      therapy('Tom Adler', '1996-11-05', 'Anspannung vor Präsentationen',
        'Bei Wortmeldungen im Seminar starke Selbstbeobachtung. Bereitet Sätze oft mehrfach vor.',
        'Ein Kurzreferat vor der Lerngruppe halten.',
        'Probepräsentation vor zwei vertrauten Personen gehalten. Die Anspannung sank während der ersten Minuten.',
        'Situationsprotokoll', [['Situation', 'Drei Minuten über das Projekt gesprochen.'], ['Vorher', 'Anspannung 8 von 10. Ich werde den Faden verlieren.'], ['Danach', 'Anspannung 4 von 10. Eine Pause gemacht und weitergesprochen.']],
        'Rückmeldungen der Lerngruppe mit den eigenen Erwartungen vergleichen.'),
      therapy('Lea Özdemir', '1985-04-28', 'Belastung im Schichtdienst',
        'Kurzfristige Dienstwechsel erschweren Verabredungen. Erholungstage werden mit Erledigungen gefüllt.',
        'Einen freien Nachmittag pro Woche schützen.',
        'Ersten freien Nachmittag im Dienstplan markiert. Verabredung im Park als erholsam erlebt.',
        'Wochenrückblick', [['Frühdienst', 'Abends erschöpft, Einkauf verschoben.'], ['Freier Tag', 'Spaziergang mit Freundin, danach ruhiger.'], ['Spätdienst', 'Vormittag für mich genutzt.']],
        'Den neuen Dienstplan gemeinsam auf freie Zeitfenster prüfen.'),
      therapy('Felix Lorenz', '1971-07-16', 'Rückzug im Alltag',
        'Seit dem Umzug nur wenige Kontakte im Viertel. Frühere Freizeitaktivitäten ruhen.',
        'Wieder regelmäßig mit anderen Musik machen.',
        'Kontakt zum alten Chor aufgenommen und eine offene Probe besucht. Die Fahrt dorthin fiel schwerer als die Probe.',
        'Aktivitätenliste', [['Montag', 'Mit dem Chorleiter telefoniert.'], ['Mittwoch', 'Eine Stunde bei der Probe geblieben.'], ['Freitag', 'Mit einem Chormitglied Kaffee getrunken.']],
        'Beim nächsten Termin besprechen, was bei der ersten Fahrt geholfen hat.'),
      therapy('Mila Konrad', '2000-02-02', 'Prüfungsdruck im Studium',
        'Vor Klausuren werden Pausen zunehmend ausgelassen. Schwierigkeiten, nachmittags mit dem Lernen aufzuhören.',
        'Einen Lerntag mit klarer Schlusszeit gestalten.',
        'Zwei Lerntage wie geplant beendet. Am dritten Tag nach einer Nachricht aus der Lerngruppe länger geblieben.',
        'Lernprotokoll', [['Plan', 'Bis 17 Uhr in der Bibliothek.'], ['Beobachtung', 'Nachmittags mit einer Freundin Pause gemacht.'], ['Rückblick', 'Nach der Pause konnte ich mich leichter konzentrieren.']],
        'Umgang mit kurzfristigen Anfragen aus der Lerngruppe besprechen.'),
      therapy('Ralf Simon', '1963-06-14', 'Übergang in den Ruhestand',
        'Vermisst die feste Tagesstruktur und den Austausch am Arbeitsplatz.',
        'Den Wochenanfang wieder bewusst gestalten.',
        'Mit dem ehemaligen Kollegen einen festen Frühstückstermin gefunden. Der Nachmittag bleibt noch wenig strukturiert.',
        'Wochenplan', [['Montag', 'Frühstück im Viertel.'], ['Mittwoch', 'Werkstatt im Bürgerhaus besucht.'], ['Samstag', 'Enkel vom Sport abgeholt.']],
        'Erfahrungen mit der offenen Werkstatt sammeln.'),
      therapy('Anja Scholz', '1976-10-27', 'Eigene Grenzen in der Familie',
        'Übernimmt neben der Arbeit viele organisatorische Aufgaben für Angehörige. Eigene Pläne fallen häufig aus.',
        'Aufgaben mit den Geschwistern teilen.',
        'Eine Einkaufsfahrt wurde vom Bruder übernommen. Erleichterung und schlechtes Gewissen gleichzeitig beschrieben.',
        'Gesprächsnotiz', [['Anliegen', 'Aufteilung der Einkäufe.'], ['Gespräch', 'Bruder übernimmt den Donnerstag.'], ['Offen', 'Wer kann kurzfristig einspringen?']],
        'Den Verlauf des nächsten Familiengesprächs reflektieren.'),
      therapy('Ben Ritter', '1992-03-09', 'Unsicherheit in vollen Bahnen',
        'Nutzt für den Arbeitsweg häufig längere Busverbindungen. Besonders der morgendliche Umstieg ist belastend.',
        'Den direkten Weg zur Arbeit wieder nutzen.',
        'Kurze Bahnfahrt außerhalb der Hauptzeit mit Begleitung ausprobiert. Beim Umstieg blieb die Anspannung spürbar.',
        'Fahrtenprotokoll', [['Strecke', 'Zwei Stationen bis zum Markt.'], ['Vor dem Einstieg', 'Bahnsteig übersichtlich, Anspannung 6 von 10.'], ['Am Ziel', 'Anspannung 3 von 10. Rückfahrt mit dem Bus.']],
        'Erfahrungen am Bahnsteig und beim Umstieg getrennt betrachten.'),
      therapy('Daria Wolf', '1989-12-08', 'Hoher Anspruch an eigene Arbeit',
        'Überarbeitet kurze Texte mehrfach und verschiebt dadurch Abgaben.',
        'Eine Routineaufgabe innerhalb der vorgesehenen Zeit abschließen.',
        'Ersten Entwurf früher im Team geteilt. Nur eine inhaltliche Rückfrage erhalten.',
        'Arbeitsprotokoll', [['Aufgabe', 'Kurzbericht für das Team.'], ['Zeit', '45 Minuten eingeplant, 50 Minuten gebraucht.'], ['Ergebnis', 'Entwurf nach einer Korrekturrunde abgegeben.']],
        'Rückblick auf die erwarteten und tatsächlichen Reaktionen.'),
      therapy('Jan Meier', '1980-08-23', 'Wiedereinstieg nach Auszeit',
        'Vor dem Wiedereinstieg Sorge vor spontanen Fragen im Kollegenkreis.',
        'Das erste Teamgespräch vorbereiten.',
        'Zwei kurze Antworten im Rollenspiel entwickelt. Das Aussprechen einer Grenze fiel im zweiten Durchgang leichter.',
        'Gesprächsvorbereitung', [['Was ich teilen möchte', 'Ich freue mich auf die Zusammenarbeit.'], ['Was privat bleibt', 'Einzelheiten meiner Auszeit.'], ['Offene Frage', 'Wie läuft die erste Übergabe?']],
        'Nach dem ersten Gespräch die hilfreichen Formulierungen festhalten.'),
    ],
  },
  hausarztpraxis: {
    label: 'Hausarztpraxis', name: 'Hausarztpraxis Lindenhof',
    team: ['Dr. Anna Keller', 'Dr. Farid Yilmaz', 'Dr. Lea Hoffmann'],
    rooms: ['Sprechzimmer 1', 'Sprechzimmer 2', 'Sprechzimmer 3'],
    tasks: ['Heimmessungen mit Laborbefund abgleichen', 'Impfpass für die Vorsorge vormerken',
      'Rückruf zur Befundbesprechung', 'Bericht der Augenpraxis nachfragen'],
    cases: [
      family('Martin Hansen', '1964-02-14', 'Blutdruckkontrolle',
        'Bei der Vorsorge in der Praxis 148/88 mmHg gemessen. Zu Hause bisher nur Einzelwerte. Messgerät zum Vergleich mitgebracht.',
        'Eigene Messreihe gemeinsam gesichtet. Abends niedrigere Werte als morgens. Laborbefund liegt zur Besprechung vor.',
        { title: 'Laborbefund', source: 'Labor am Stadtgarten', fields: [
          ['Material', 'Serum und EDTA-Blut'], ['Kreatinin', '0,91 mg/dl'], ['Kalium', '4,3 mmol/l'],
          ['Natrium', '140 mmol/l'], ['HbA1c', '5,6 %'],
        ] },
        { title: 'Blutdruckprotokoll', source: 'Häusliche Messreihe', fields: [
          ['Messbedingungen', 'Oberarm links, im Sitzen. Angaben in mmHg.'],
          ['Tag 1', 'Morgens 138/84 · Abends 129/78'], ['Tag 2', 'Morgens 135/82 · Abends 128/76'],
          ['Tag 3', 'Morgens 136/83 · Abends 131/79'],
        ] }),
      family('Selin Kaya', '1983-05-30', 'Vorsorge und Impfunterlagen',
        'Erste Vorsorge in dieser Praxis nach Umzug. Bringt den alten Impfpass und eine Kopie der letzten Untersuchung mit.',
        'Vorbefund übernommen. Ein weiterer Impfpass liegt laut Patientin noch bei den Eltern.',
        { title: 'Vorbefund', source: 'Gemeinschaftspraxis am Turm', fields: [
          ['Anlass', 'Letzte Vorsorge vor dem Umzug'], ['Messwerte', 'Blutdruck 122/76 mmHg · Puls 72/min'], ['Anlage', 'Kopie des Untersuchungsbogens'],
        ] },
        { title: 'Impfpassauszug', source: 'Mitgebrachte Unterlagen', fields: [
          ['Vorhanden', 'Gelbes Impfbuch ab 2015'], ['Eintrag 2019', 'Tetanus und Diphtherie'], ['Offen', 'Früheres Impfbuch zum Abgleich erbeten.'],
        ] }, 'Vorsorge'),
      family('Bruno Hoff', '1959-09-06', 'Kontrolle nach Klinikaufenthalt',
        'Nach Entlassung wegen eines Infekts noch rasch erschöpft. Beim Treppensteigen Pause nach einer Etage.',
        'Kurze Spaziergänge wieder möglich. Entlassungsbrief und neue Laborwerte für den Rückruf zusammengestellt.',
        { title: 'Entlassungsbrief', source: 'Klinik am Mühlenbach', fields: [
          ['Aufnahmegrund', 'Infekt mit ausgeprägter Erschöpfung'], ['Verlauf', 'Mobilisation auf Station und Gespräche mit dem Sozialdienst.'], ['Entlassung', 'Zurück in die eigene Wohnung mit Unterstützung der Tochter.'],
        ] },
        { title: 'Kontrolllabor', source: 'Labor am Stadtgarten', fields: [
          ['Material', 'EDTA-Blut und Serum'], ['Leukozyten', '7,1 G/l'], ['CRP', '3,2 mg/l'],
        ] }),
      family('Rita Kühn', '1956-11-18', 'Diabetes-Verlauf',
        'Bringt ein handschriftliches Messheft zur Quartalskontrolle mit. Letzte Untersuchung der Augen in externer Praxis.',
        'Messheft und Laborbescheid besprochen. Der aktuelle Augenarztbericht ist noch nicht eingegangen.',
        { title: 'Messheft', source: 'Eigenmessung', fields: [
          ['Zeitpunkt', 'Morgens vor dem Frühstück'], ['Erster Eintrag', '117 mg/dl'], ['Zweiter Eintrag', '121 mg/dl'],
        ] },
        { title: 'Quartalslabor', source: 'Labor am Stadtgarten', fields: [
          ['Material', 'EDTA-Blut'], ['HbA1c', '6,7 %'], ['Vorquartal', '6,9 %'],
        ] }),
      family('Mara Schulz', '1991-04-04', 'Müdigkeit im Alltag',
        'Seit mehreren Wochen nachmittags häufig müde. Derzeit wechselnde Arbeitszeiten und wenig feste Pausen.',
        'Schlafzeiten und Arbeitsrhythmus dokumentiert. Blutbild zur gemeinsamen Durchsicht eingetroffen.',
        { title: 'Anamnesebogen', source: 'Selbstauskunft', fields: [
          ['Beginn', 'Seit dem Wechsel in den Frühdienst'], ['Schlaf', 'An Arbeitstagen etwa sechs Stunden.'], ['Wochenende', 'Späteres Aufstehen, weniger Müdigkeit.'],
        ] },
        { title: 'Kleines Blutbild', source: 'Labor am Stadtgarten', fields: [
          ['Hämoglobin', '13,1 g/dl'], ['Leukozyten', '6,5 G/l'], ['Thrombozyten', '255 G/l'],
        ] }, 'Sprechstunde'),
      family('Ole Franke', '1977-12-01', 'Schulter nach Fahrradsturz',
        'Nach Sturz auf die linke Seite zunächst in der Unfallambulanz vorgestellt. Arbeiten über Schulterhöhe erschwert.',
        'Kann sich wieder selbst anziehen. Bericht der Physiotherapie zur Verlaufskontrolle mitgebracht.',
        { title: 'Ambulanzbericht', source: 'Unfallambulanz West', fields: [
          ['Unfallhergang', 'Sturz vom Fahrrad auf die linke Schulter.'], ['Untersuchung', 'Aktive Armhebung schmerzbedingt eingeschränkt.'], ['Bildgebung', 'Röntgenaufnahmen der linken Schulter in zwei Ebenen.'],
        ] },
        { title: 'Therapiebericht', source: 'Physiotherapie am Steg', fields: [
          ['Bisherige Termine', 'Drei Einheiten'], ['Verlauf', 'Armhebung von 90° auf 125° gesteigert.'], ['Alltagsziel', 'Arbeitsjacke ohne Hilfe anziehen.'],
        ] }),
      family('Hanna Lange', '2001-08-26', 'Saisonale Beschwerden',
        'Im Frühjahr tränende Augen und häufiges Niesen auf dem Radweg. Vorbefund aus der HNO-Praxis angefordert.',
        'Tagebuch mit den Vorjahresangaben verglichen. Beschwerden vor allem auf der Strecke durch den Park.',
        { title: 'HNO-Bericht', source: 'HNO am Markt', fields: [
          ['Anlass', 'Wiederkehrende Beschwerden im Frühjahr'], ['Vorgeschichte', 'Ähnliche Episode im Vorjahr.'], ['Gespräch', 'Saisonalen Verlauf anhand des Kalenders besprochen.'],
        ] },
        { title: 'Beschwerdetagebuch', source: 'Selbstauskunft', fields: [
          ['Morgens', 'Auf dem Weg durch den Park tränende Augen.'], ['Mittags', 'Im Seminarraum kaum Beschwerden.'], ['Abends', 'Nach Regen auf dem Heimweg kein Niesen.'],
        ] }, 'Sprechstunde'),
      family('Peter Held', '1951-01-21', 'Alltag nach Rehabilitation',
        'Nach Reha wegen Hüftoperation zur weiteren Betreuung vorgestellt. Wohnt mit Partnerin im ersten Stock.',
        'Geht kurze Strecken selbstständig. Hilfsmittelversorgung und Übergang zur ambulanten Physiotherapie geklärt.',
        { title: 'Reha-Bericht', source: 'Rehazentrum Talblick', fields: [
          ['Anlass', 'Rehabilitation nach Hüftoperation rechts'], ['Mobilität', 'Treppentraining mit Handlauf und Begleitung.'], ['Ziel', 'Eigenständiger Weg zur Bushaltestelle.'],
        ] },
        { title: 'Hilfsmittelübersicht', source: 'Sanitätshaus Ufer', fields: [
          ['Ausgabe', 'Zwei Unterarmgehstützen'], ['Anpassung', 'Griffhöhe vor Ort eingestellt.'], ['Übergabe', 'Empfang durch den Patienten bestätigt.'],
        ] }),
      family('Emma Schubert', '1986-10-12', 'Schilddrüsenkontrolle',
        'Nach Praxiswechsel frühere Sonografiebilder und Laborwerte zum Abgleich mitgebracht.',
        'Vorbericht eingescannt. Aktueller Laborbefund für das vereinbarte Gespräch verfügbar.',
        { title: 'Sonografiebericht', source: 'Praxis am Rathaus', fields: [
          ['Untersuchung', 'Sonografie der Schilddrüse'], ['Volumen', 'Rechts 7 ml · Links 6 ml'], ['Anlage', 'Zwei Übersichtsaufnahmen im Vorarchiv.'],
        ] },
        { title: 'Schilddrüsenlabor', source: 'Labor am Stadtgarten', fields: [
          ['Material', 'Serum'], ['TSH', '2,1 mIU/l'], ['Vorwert', '2,4 mIU/l'],
        ] }),
      family('Jakob Neumann', '1972-06-11', 'Gesundheitsuntersuchung',
        'Möchte die aktuellen Blutfette mit den Werten der letzten Vorsorge vergleichen. Fährt seit dem Sommer mit dem Rad zur Arbeit.',
        'Vorwerte aus dem Archiv ergänzt. Aktuelles Lipidprofil zur Besprechung bereit.',
        { title: 'Vorsorgebogen', source: 'Praxisarchiv', fields: [
          ['Bewegung', 'Drei Fahrradfahrten pro Woche'], ['Blutdruck', '126/80 mmHg'], ['Vorwert', 'Gesamtcholesterin 206 mg/dl'],
        ] },
        { title: 'Lipidprofil', source: 'Labor am Stadtgarten', fields: [
          ['Gesamtcholesterin', '194 mg/dl'], ['HDL-Cholesterin', '56 mg/dl'], ['LDL-Cholesterin', '116 mg/dl'], ['Triglyceride', '110 mg/dl'],
        ] }, 'Vorsorge'),
    ],
  },
}

export type Specialty = keyof typeof practices

export function specialtyFrom(search: string): Specialty {
  const id = new URLSearchParams(search).get('fachbereich')
  return id === 'psychotherapie' || id === 'hausarztpraxis' ? id : 'physiotherapie'
}
