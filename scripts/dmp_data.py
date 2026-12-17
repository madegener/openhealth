"""Build the local E1–E14 lab from pinned KBV interfaces, never from real records."""
import argparse
from copy import deepcopy
import hashlib
import io
import json
from pathlib import Path
import re
import tempfile
from urllib.request import urlopen
from zipfile import ZipFile

try:
    from lxml import etree as xml
except ImportError as exc:
    raise SystemExit("Python benötigt lxml. Einrichtung siehe docs/dmp.md.") from exc

ROOT = Path(__file__).resolve().parents[1]
SOURCES = json.loads((ROOT / "shared/dmp-sources.json").read_text(encoding="utf-8"))
BASE = "https://update.kbv.de/ita-update/Medizinische-Dokumentationen/"
LAB = ROOT / "output/dmp"
LIMIT = 16 * 1024 * 1024
HI = ("EDMP_HI_EE", "EDMP_HI_EV")


def digest(data):
    return hashlib.sha256(data).hexdigest()


def require(condition, message):
    if not condition:
        raise ValueError(message)


def archive(source, cache, offline):
    path = cache / Path(source["path"]).name
    if path.exists():
        require(path.stat().st_size <= LIMIT, "Archiv zu groß")
        data = path.read_bytes()
    else:
        require(not offline, f"Archiv fehlt · {path}")
        with urlopen(BASE + source["path"], timeout=45) as response:
            data = response.read(LIMIT + 1)
    require(len(data) <= LIMIT and digest(data) == source["sha256"],
            f"Abweichende KBV-Datei · {path.name} · Stand vor Aktualisierung prüfen")
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
    return ZipFile(io.BytesIO(data))


def parse(data):
    # No DTD resolution, entity substitution, includes or document-supplied schema paths.
    parser = xml.XMLParser(resolve_entities=False, no_network=True, remove_comments=True, remove_blank_text=True)
    root = xml.fromstring(data, parser)
    require(not root.getroottree().docinfo.doctype, "DTD nicht zulässig")
    return root


def label(text):
    text = text.lower().replace("ü", "ue").replace("ä", "ae").replace("ö", "oe").replace("ß", "ss")
    return re.sub("[^a-z0-9]", "", text)


def vocabulary(folder, code):
    suffix = "_" + code.split("_")[1] if code.startswith("EHKS_") else ""
    files = list(folder.glob("Ergebnistexte*" + suffix + ".xsd"))
    require(len(files) == 1, code + " · Ergebnistexte nicht eindeutig")
    result = {}
    for typ in parse(files[0].read_bytes()).findall(".//{*}simpleType"):
        options = [e.get("value") for e in typ.findall(".//{*}enumeration")]
        if options and typ.get("name"):
            result[label(typ.get("name"))] = options
    return result


# The XSD uses a union across fields. Do not treat all accepted strings as
# interchangeable or guess by similarity. Use explicit aliases for known types.
ALIASES = {
    "vompatientengewuenschteinformationsangebotederkrankenkasse": "vompatientgewuenschteinfo",
    "relevanteereignisse": "relevanteereignissetxt",
    "diabetesschulung": "empfohleneschulungen",
    "hypertonieschulung": "empfohleneschulungen",
    "insulinoderinsulinanaloga": "insulininsulinanaloga",
    "systemischeglukokortikosteroide": "systemischeglukokortisteroide",
    "sonstigeasthmaspezifischemedikation": "sonstigeasthmatischemedikation",
    "kurzwirksameinhalativebeta2sympathomimetika": "kurzwirksamebeta2sympathomimetikabevorzugtinhalativ",
    "kurzwirksamebeta2sympathomimetikaundoderanticholinergika": "kurzwirksameanticholinergikaundoderbeta2sympathomimetika",
    "haeufigkeitvonasthmasymptomentagsueber": "haeufigkeitaktuellvorliegenderasthmasymptome",
    "einschreibungerfolgtewegen": "einschreibungerfolgtwegenergebnistexte",
    "empfohleneschulungwahrgenommen": "empfohlenecopdschulungwahrgenommen",
    "empfohleneschulungenwahrgenommen": "empfohleneschulungen",
    "fuehreneinesgewichtsprotokolls": "fuehrengewichtsprotokoll",
    "anderweitigetherapieoderdiagnostikvorgenommenbzweingeleitet":
        "anderweitigetherapieoderdiagnostikvorgenommeneingeleitet",
    "derzeitkeineweiteretherapiediagnostik": "keineweiteretherapiediagnostik",
}


def choices(vocab, name, parent, reference):
    key = label(name)
    short = label(name.split(" (")[0].split(": ")[-1])
    keys = [label(parent) + key, key, short, ALIASES.get(key), ALIASES.get(short)]
    for prefix in ("serumelektrolyteundegfr", "osteoporosebedingtefraktur",
                   "neuaufgetreteneosteoporosebedingtefraktur", "ophthalmologischenetzhautuntersuchung",
                   "fortfuehrungderadjuvantenendokrinentherapie"):
        if key.startswith(prefix):
            keys.append(prefix)
    for candidate in keys:
        if candidate in vocab and reference in vocab[candidate]:
            return vocab[candidate]
    return [reference]  # Unmapped example values stay read-only.


def observations(nodes, vocab, parent=""):
    result = []
    for node in nodes:
        name = node[0].attrib["DN"]
        fields, children = [], []
        for element in node[1:]:
            tag = xml.QName(element).localname
            if tag == "Beobachtungen":
                children = observations(element, vocab, name)
                continue
            value = element.attrib["V"]
            field = {"example": value, "tag": tag}
            if tag == "Ergebnistext":
                # Keep the sample's programme and multiple response sets intact.
                fixed = name == "Einschreibung wegen" or len(node.findall("{*}Ergebnistext")) > 1
                field["options"] = [value] if fixed else choices(vocab, name, parent, value)
            elif tag == "Ergebniswert":
                field["unit"] = element.attrib["U"]
            else:
                require(tag == "Zeitpunkt_dttm", "Unbekannter Ergebnistyp")
            fields.append(field)
        result.append({"name": name, "fields": fields, "children": children})
    return result


def profile(source, folder, sample, root, code):
    location = root.attrib["{http://www.w3.org/2001/XMLSchema-instance}schemaLocation"]
    schema = location.split()[-1].replace("\\", "/").split("/")[-1]
    require(re.fullmatch(r"[\w.-]+\.xsd", schema), "Ungültiger Schemaname")
    validator = xml.XMLSchema(file=str(folder / schema))
    header, body = root
    if code in HI:
        # Guard this narrowly scoped correction against a change in the originals.
        require(not validator.validate(root), "HI-Korrektur neu prüfen")
        software, = [s for s in header.findall(".//{*}Software")
                     if s.find("{*}SoftwareName").get("V") == "XSD_EHI"]
        version = software.find("{*}SoftwareVersion")
        require(version.get("V") == "1.03" and source["version"] == "1.04", "HI-Version geändert")
        version.set("V", "1.04")
    validator.assertValid(root)
    vocab = vocabulary(folder, code)
    groups = []
    for paragraph in body[0]:
        name = paragraph.find(".//{*}caption_cd").attrib["DN"]
        groups.append({"name": name, "observations": observations(paragraph.find(".//{*}Beobachtungen"), vocab)})
    return {
        "id": source["id"], "name": source["name"], "version": source["version"],
        "code": code, "sample": sample, "schema": schema, "date": header.find("{*}origination_dttm").attrib["V"],
        "header": xml.tostring(header, encoding="unicode", with_tail=False), "groups": groups,
    }, validator


def profiles(cache, offline):
    for source in SOURCES:
        with archive(source, cache, offline) as package, tempfile.TemporaryDirectory() as work:
            folder = Path(work)
            for entry in package.namelist():
                if entry.endswith(".xsd"):
                    dest = folder / Path(entry).name
                    require(not dest.exists(), "Mehrdeutige Schemadatei")
                    dest.write_bytes(package.read(entry))
            selected = {}
            largest = {}
            for entry in sorted(package.namelist()):
                if entry.endswith("/") or Path(entry).parent.name.lower() != "xml":
                    continue
                root = parse(package.read(entry))
                code = root[0].find("{*}document_type_cd").attrib["V"]
                if code.endswith(("_A", "_4A")):
                    continue
                # The shortest dermatologist example lacks the biopsy branch.
                if code not in selected or (code == "EHKS_D" and len(root[1][0]) > largest[code]):
                    selected[code] = (entry, root)
                    largest[code] = len(root[1][0])
            require(len(selected) == (4 if source["id"] == "E14" else 2), "Unerwartete Profilanzahl")
            for code, (entry, root) in selected.items():
                doc, validator = profile(source, folder, entry, root, code)
                yield doc, validator, root


def generate(cache, offline):
    docs = [doc for doc, _, _ in profiles(cache, offline)]
    raw = json.dumps(docs, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode()
    LAB.mkdir(parents=True, exist_ok=True)
    target = LAB / "laborprofile.json"
    target.write_bytes(raw)
    print(f"{len(docs)} Profile · {target}\nSHA-256 {digest(raw)}")


def semantic_tree(element):
    return element.tag, dict(element.attrib), element.text, [semantic_tree(child) for child in element]


def screening_subset(doc, reference, root):
    """Derive the permissible eHKS omissions independently of the web renderer."""
    expected = deepcopy(reference[1])
    groups = deepcopy(doc["groups"])
    biopsy = False
    for i, group in enumerate(list(groups)):
        if group["name"] == "Histopathologie" and not biopsy:
            expected[0].remove(expected[0][i])
            groups.remove(group)
            continue
        paragraph = root[1][0][i]
        observations = expected[0][i].find(".//{*}Beobachtungen")
        observed = {o[0].attrib["DN"]: o[1].get("V") for o in paragraph.find(".//{*}Beobachtungen")}
        first = group["observations"][0]["name"]
        if first.startswith("Biopsie zu"):
            biopsy = observed.get(first) == "Ja"
        for obs, element in zip(list(group["observations"]), list(observations)):
            name = obs["name"]
            detail = first.startswith(("Verdachtsdiagnose", "Angabe über die Verdachtsdiagnose")) and name != first
            if ((detail and observed.get(first) == "Nein" and not name.startswith("Screening-")) or
                    (name.startswith("Anzahl der entnommenen") and not biopsy)):
                group["observations"].remove(obs)
                observations.remove(element)
            elif obs["children"] and observed.get(name) == "Nein":
                obs["children"] = []
                element.remove(element.find("{*}Beobachtungen"))
    return expected, groups


def validate(data, doc, validator, reference, exact=False):
    require(len(data) <= 500000 and b"OpenHealth SCHEMATEST." in data, "Nur Labor-XML zulässig")
    root = parse(data)
    require(root.getroottree().docinfo.encoding.upper() == "ISO-8859-15", "Falscher Zeichensatz")
    validator.assertValid(root)
    require(semantic_tree(root[0]) == semantic_tree(reference[0]), "Kopf passt nicht zur Testperson oder Dokumentart")
    # XSD has unions spanning unrelated parameters. Bind each result to the
    # matching parameter in this scenario, including nested and repeated answers.
    def fields(items):
        for obs in items:
            yield from obs["fields"]
            yield from fields(obs["children"])

    expected, groups = reference[1], doc["groups"]
    if doc["id"] == "E14" and not exact:
        expected, groups = screening_subset(doc, reference, root)
    answers = [field for group in groups for field in fields(group["observations"])]
    edits = [e for e in root[1].iter() if "V" in e.attrib]
    original = [e for e in expected.iter() if "V" in e.attrib]
    require(len(edits) == len(original) == len(answers), "Abweichende Zahl von Ergebnissen")
    values = []
    for edit, source, answer in zip(edits, original, answers):
        value = edit.get("V")
        if "options" in answer:
            require(value in answer["options"], "Auswahlwert passt nicht zum Feld")
        elif answer["tag"] == "Ergebniswert":
            require(re.fullmatch(r"-?\d{1,3}([.,]\d{1,2})?", value), "Ungültige Zahl")
        values.append(value)
        edit.set("V", source.get("V"))
    require(semantic_tree(root[1]) == semantic_tree(expected), "Abweichende Parameter oder Einheiten")
    for edit, value in zip(edits, values):
        edit.set("V", value)
    if exact:
        require(semantic_tree(root[1]) == semantic_tree(reference[1]), doc["code"] + " · Werte weichen ab")
    return root


def check_export(cache, path):
    require(path.is_file() and path.stat().st_size <= 500000, "Ungültige Testdatei")
    data = path.read_bytes()
    for doc, validator, ref in profiles(cache, True):
        prefix = "SCHEMATEST-" + doc["code"]
        if path.name in (prefix + ".xml", prefix + "-edit.xml"):
            validate(data, doc, validator, ref)
            print(doc["code"], "· XSD und Testkopf geprüft · kein XPM-Lauf · SHA-256", digest(data))
            return
    raise ValueError("Original-Dateinamen SCHEMATEST-<Dokumentart>.xml verwenden")


def audit(cache, folder):
    rows = []
    for doc, validator, ref in profiles(cache, True):
        code = doc["code"]
        original = (folder / (code + ".xml")).read_bytes()
        changed = (folder / (code + "-edit.xml")).read_bytes()
        root = validate(original, doc, validator, ref, exact=True)
        edit = validate(changed, doc, validator, ref)
        require(semantic_tree(edit[1]) != semantic_tree(root[1]), code + " · Bearbeitung fehlt")
        # A compulsory structural node must really be checked by the selected XSD.
        param = root[1].find(".//{*}Parameter")
        param.getparent().remove(param)
        require(not validator.validate(root), code + " · Negativkontrolle erwartet")
        source = next(s for s in SOURCES if s["id"] == doc["id"])
        rows.append(dict(source=source, code=code, schema=doc["schema"],
                         date=doc["date"], correctedXsdVersion=code in HI, xmlSha256=digest(original),
                         editSha256=digest(changed), matchesReference=True, editValid=True, missingParameterRejected=True))
    require(len(rows) == 30, "Unvollständige Prüfung")
    return rows


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache", type=Path, default=ROOT / "tmp/dmp")
    parser.add_argument("--offline", action="store_true")
    actions = parser.add_mutually_exclusive_group()
    actions.add_argument("--check", type=Path, help="Einzelne SCHEMATEST-XML offline prüfen")
    actions.add_argument("--audit", type=Path, help="Kontrolllauf für die Testreihe")
    args = parser.parse_args()
    if args.check:
        check_export(args.cache, args.check)
    elif args.audit:
        print(json.dumps(audit(args.cache, args.audit), ensure_ascii=False))
    else:
        generate(args.cache, args.offline)


if __name__ == "__main__":
    main()
