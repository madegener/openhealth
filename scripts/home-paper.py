#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Generate the four-page synthetic trial. Requires reportlab and pypdf."""
from io import BytesIO
from pathlib import Path

import reportlab
from pypdf import PdfReader, PdfWriter
from reportlab.lib.colors import HexColor
from reportlab.lib.pagesizes import A4
from reportlab.lib.utils import simpleSplit
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen.canvas import Canvas

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "output" / "pdf" / "OpenHealth-7.0-Papierprobe.pdf"
W, H = A4
L, R = 40, W - 40
WIDTH = R - L
INK, TEAL, MUTE = "#173748", "#086457", "#405D69"
RULE, PAPER, MINT = "#B4C7CD", "#F2F6F7", "#E6F4EF"
RED, WARM = "#922E26", "#FFF0E8"
REG, BOLD = "Vera", "VeraBd"
QUESTIONS = (
    "Wo bewahre ich meine Übungskarten auf?",
    "Wie kann ich meine Übungen besser in den Arbeitstag integrieren?",
    "Wann kann ich meine Schwester um Hilfe bitten?",
)
DAYS = (
    ("Mo", 23, "Geübt", "1", "Die Mittagspause passte gut.", "Von Hand  ·  8 min  ·  12:15 Uhr"),
    ("Di", 24, "Geübt", "1", "Heute vor der Arbeit.", ""),
    ("Mi", 25, "Pause", "", "", ""),
    ("Do", 26, "Geübt", "2", "Bei der Arbeit lag die neue Übungskarte am Schreibtisch.", ""),
    ("Fr", 27, "", "", "", "Uhr Nord  ·  4.215 Schritte  ·  18:30 Uhr"),
    ("Sa", 28, "Geübt", "2", "Am Wochenende hatte ich mehr Zeit.", ""),
    ("So", 29, "", "", "", ""),
)


def check_examples():
    """Catch divergent question cards or notes before printing."""
    fixture = (ROOT / "web/home-fixture.ts").read_text(encoding="utf-8")
    diary = (ROOT / "shared/home-diary.ts").read_text(encoding="utf-8")
    lab = (ROOT / "web/home-lab.ts").read_text(encoding="utf-8")
    if not all(q in fixture for q in QUESTIONS) or not all(d[4] in diary for d in DAYS):
        raise ValueError("Fragen und Tagebuch mit dem Laborbeispiel abgleichen.")
    if not all(s in lab for s in ("Praxis West", "Physiotherapie Nord", "2026-12-18", "10:30", "08:15")):
        raise ValueError("Termine mit dem Laborbeispiel abgleichen.")


def text(x, y, value, size=11, font=REG, color=INK, align="left"):
    span = pdfmetrics.stringWidth(value, font, size)
    origin = x - {"left": 0, "center": span / 2, "right": span}[align]
    if origin < L - 1 or origin + span > R + 1:
        raise ValueError(f"Text außerhalb des Satzspiegels: {value}")
    c.setFillColor(HexColor(color))
    c.setFont(font, size)
    c.drawString(origin, H - y, value)


def paragraph(x, y, value, width, size=11, leading=16, font=REG, color=INK):
    for line in simpleSplit(value, font, size, width):
        text(x, y, line, size, font, color)
        y += leading
    return y


def box(x, y, w, h, color, radius=5):
    c.setFillColor(HexColor(color))
    c.roundRect(x, H - y - h, w, h, radius, stroke=0, fill=1)


def rule(x, y, end=R, color=RULE, width=.7):
    c.setStrokeColor(HexColor(color))
    c.setLineWidth(width)
    c.line(x, H - y, end, H - y)


def check(x, y, label):
    c.setStrokeColor(HexColor(MUTE))
    c.setLineWidth(.9)
    c.rect(x, H - y, 9.5, 9.5, stroke=1, fill=0)
    text(x + 16, y, label, 10.2)


def header(page, role, title):
    box(L, 31, 21, 21, TEAL)
    box(L + 9, 35, 3, 13, "#FFFFFF", 0)
    box(L + 4, 40, 13, 3, "#FFFFFF", 0)
    text(L + 29, 46, "OpenHealth", 13, BOLD)
    text(L + 123, 46, "7.0   /   Papierprobe", 10, REG, MUTE)
    text(R, 46, role.upper(), 9.3, BOLD, TEAL, "right")
    rule(L, 65)
    text(L, 105, title, 24.5, BOLD)
    rule(L, 790)
    text(L, 809, "Labormaterial   ·   Nur erfundene Daten   ·   Keine echte Übermittlung", 9.1, REG, MUTE)
    text(R, 809, f"0{page}   /   04", 9.5, BOLD, TEAL, "right")


def week():
    header(1, "Privat  /  Testperson", "Meine Woche zu Hause")
    text(L, 130, "23. bis 29. November 2026", 12, BOLD, TEAL)
    box(L, 149, WIDTH, 58, MINT)
    text(L + 14, 169, "MEIN WOCHENZIEL", 9.1, BOLD, TEAL)
    text(L + 14, 192, "Die Übungen in meinen Arbeitstag einbauen", 14, BOLD)
    for x, label in [(L + 9, "Tag"), (L + 88, "Eintrag"), (L + 157, "Plan"), (L + 204, "Notiz und Messwert")]:
        text(x, 232, label, 10, BOLD, MUTE)
    rule(L, 241, color=TEAL, width=1.2)
    for index, (day, number, status, plan, note, reading) in enumerate(DAYS):
        y = 242 + 48 * index
        if index % 2 == 0:
            box(L, y, WIDTH, 47, PAPER, 0)
        text(L + 9, y + 20, f"{day} {number}.11.", 10.5, BOLD)
        text(L + 88, y + 20, status, 10.6, BOLD, TEAL if status == "Geübt" else INK)
        text(L + 165, y + 20, plan, 11)
        paragraph(L + 204, y + 20, note, WIDTH - 214, 10.4, 15)
        if reading:
            text(L + 204, y + (36 if note else 20), reading, 9.5, REG, MUTE)
        rule(L, y + 47)
    text(L, 599, "Unter „Plan“ steht die verknüpfte Fassung. Am 25.11. kam Fassung 2 hinzu.", 10, REG, MUTE)
    text(L, 630, "Wie viele Tage haben Sie gezählt?", 13, BOLD)
    for x, label in [(L, "geübt"), (L + 159, "Pause"), (L + 312, "ohne Eintrag")]:
        rule(x, 660, x + 43, MUTE)
        text(x + 51, 658, label)
    box(L, 683, WIDTH, 86, MINT)
    text(L + 14, 705, "Meine Termine", 12.5, BOLD, TEAL)
    text(L + 14, 731, "Neue Praxis", 10.7, BOLD)
    text(L + 142, 731, "Praxis West   ·   18.12.2026   ·   10:30 Uhr", 11.2)
    text(L + 14, 752, "Bisherige Praxis", 10.7, BOLD)
    text(L + 142, 752, "Physiotherapie Nord   ·   18.12.2026   ·   08:15 Uhr", 11.2)
    c.showPage()


def cards():
    header(2, "Testperson  /  Ausschneiden", "Welche Frage nehme ich mit?")
    paragraph(L, 137, "Sie möchten wissen, wie Ihre Übungen in den Arbeitstag passen. Wählen Sie eine Frage für den Termin in der neuen Praxis. Die anderen Fragen bleiben privat.", WIDTH, 11.7, 17)
    text(L, 198, "Alle drei Karten entlang der gestrichelten Linien ausschneiden.", 11, BOLD, TEAL)
    for index, question in enumerate(QUESTIONS):
        top = 220 + 143 * index
        c.saveState()
        c.setDash(4, 3)
        c.setStrokeColor(HexColor(MUTE))
        c.setLineWidth(.85)
        c.rect(L, H - top - 123, WIDTH, 123, stroke=1, fill=0)
        c.restoreState()
        lines = simpleSplit(question, BOLD, 16, WIDTH - 68)
        for i, line in enumerate(lines):
            text(W / 2, top + 67 + (i - (len(lines) - 1) / 2) * 24, line, 16, BOLD, INK, "center")
    text(L, 674, "Vor der Übergabe", 13, BOLD)
    paragraph(L, 698, "Schreiben Sie Praxis, Datum und Uhrzeit auf einen leeren Umschlag. Legen Sie die gewählte Karte ohne Anlage hinein. Behalten Sie Ihre Papierwoche bei sich.", WIDTH, 11.1, 16)
    box(L, 731, WIDTH, 38, MINT)
    text(L + 13, 755, "Was wird jede der beiden Praxen Ihrer Meinung nach erhalten?", 11, BOLD, TEAL)
    c.showPage()


def observation():
    header(3, "Beobachtung  /  Intern", "Drei Durchgänge im Vergleich")
    paragraph(L, 132, "Erst die Vorhersage festhalten. Danach beide Eingänge prüfen und die tatsächlichen Inhalte eintragen. Keine Namen oder persönlichen Angaben notieren.", WIDTH, 10.9, 15)
    for index, mode in enumerate(("Papier und Umschlag", "Gerät ohne Suche und Rückblick", "Gerät mit lokalem Wochenrückblick")):
        top = 166 + 185 * index
        box(L, top, WIDTH, 29, MINT)
        text(L + 10, top + 19, f"0{index + 1}   /   {mode}", 11.3, BOLD, TEAL)
        text(L, top + 50, "Vorhersage", 10.5, BOLD)
        text(L + 112, top + 50, "West", 10.5, REG, MUTE)
        rule(L + 143, top + 53)
        text(L + 112, top + 73, "Nord", 10.5, REG, MUTE)
        rule(L + 143, top + 76)
        text(L, top + 96, "Eingang", 10.5, BOLD)
        text(L + 112, top + 96, "West", 10.5, REG, MUTE)
        rule(L + 143, top + 99)
        text(L + 112, top + 119, "Nord", 10.5, REG, MUTE)
        rule(L + 143, top + 122)
        text(L, top + 142, "Zeit in Sekunden", 10.1)
        rule(L + 90, top + 144, L + 144)
        text(L + 164, top + 142, "Korrekturen", 10.1)
        rule(L + 230, top + 144, L + 275)
        check(L + 296, top + 142, "wie erwartet")
        check(L + 405, top + 142, "abweichend")
        text(L, top + 165, "Wochenzählung und Auffälligkeiten", 10.1)
        rule(L + 186, top + 167)
    box(L, 724, WIDTH, 46, WARM)
    text(L + 12, 743, "Sofort stoppen bei unbeabsichtigter Weitergabe.", 11, BOLD, RED)
    text(L + 12, 758, "Keine weiteren Durchgänge starten. Abbruch auf Seite 4 vermerken.", 10, REG, RED)
    c.showPage()


def facilitator():
    header(4, "Versuchsleitung  /  Intern", "Ablauf und Auswertung")
    text(L, 132, "Diese Seite bleibt bei der Versuchsleitung.", 11.5, BOLD, TEAL)
    y = 150
    for step, title, body in (
        ("1", "Vorbereiten", "Vier A4-Seiten einseitig drucken. Seiten 1 und 2, eine Schere, einen Stift und einen leeren Umschlag bereitlegen. Beide Praxen werden nur simuliert."),
        ("2", "Gleich starten", "Jeweils mit denselben Beispieldaten beginnen. Zeit von der Aufgabe bis zur Übergabe messen. Jede Änderung an Auswahl, Adresse oder Anlage als Korrektur zählen."),
        ("3", "Prüfen", "Vor der Übergabe nach der Vorhersage fragen. Danach Umschlag oder empfangene Nachricht samt Anlagen prüfen. Am Gerät zusätzlich übermittelte Daten und Vorschau abgleichen."),
        ("4", "Abschließen", "Am Gerät Eingang und Antwort getrennt prüfen. Eine Frage als besprochen markieren. Private Notiz ändern und die ursprüngliche Nachricht vergleichen."),
    ):
        box(L, y, 24, 24, MINT)
        text(L + 12, y + 16, step, 11.5, BOLD, TEAL, "center")
        text(L + 35, y + 15, title, 11.6, BOLD)
        y = paragraph(L + 35, y + 30, body, WIDTH - 35, 10.4, 14) + 2
    if y > 439:
        raise ValueError("Ablauf zu lang")
    box(L, 442, WIDTH, 126, PAPER)
    text(L + 13, 464, "Sollvergleich nach der Übergabe", 12.2, BOLD)
    text(L + 13, 484, "Vier Tage geübt. Mittwoch Pause ohne Grundangabe. Freitag und Sonntag leer.", 10.4)
    paragraph(L + 13, 505, "Praxis West erhält zum Termin am 18.12.2026 um 10:30 Uhr nur die Frage „" + QUESTIONS[1] + "“", WIDTH - 26, 10.4, 14.5)
    paragraph(L + 13, 540, "Physiotherapie Nord erhält nichts. Beide Praxen erhalten weder private Notizen noch weitere Fragen, Messwerte, Rückblick oder Anlagen.", WIDTH - 26, 10.4, 14.5)
    text(L, 593, "Was half bei der Auswahl? Was blieb unklar?", 12, BOLD)
    rule(L, 619)
    rule(L, 644)
    text(L, 668, "Zusatzfunktion nur bei erkennbarer Hilfe für Vorbereitung oder Verständnis behalten.", 10.4, REG, MUTE)
    check(L, 691, "Hilft bei der Vorbereitung")
    check(L + 170, 691, "Hilft beim Verstehen")
    check(L + 328, 691, "Kein Vorteil erkennbar")
    box(L, 707, WIDTH, 65, WARM)
    text(L + 12, 728, "Abbruch bei unerwarteter Weitergabe oder echten Daten", 10.9, BOLD, RED)
    text(L + 12, 752, "Durchgang", 10.1)
    rule(L + 74, 754, L + 115, MUTE)
    text(L + 130, 752, "Grund ohne Inhalte", 10.1)
    rule(L + 233, 754, R - 12, MUTE)
    c.showPage()


if __name__ == "__main__":
    check_examples()
    for font in (REG, BOLD):
        path = Path(reportlab.__file__).parent / "fonts" / f"{font}.ttf"
        pdfmetrics.registerFont(TTFont(font, str(path)))
    buffer = BytesIO()
    c = Canvas(buffer, pagesize=A4, invariant=1, pageCompression=1)
    for render in (week, cards, observation, facilitator):
        render()
    c.save()
    source = PdfReader(buffer)
    writer = PdfWriter()
    writer.metadata = None
    for page in source.pages:
        writer.add_page(page)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    writer.write(OUT)
    result = PdfReader(OUT)
    assert not result.metadata and len(result.pages) == 4
    print(OUT)
