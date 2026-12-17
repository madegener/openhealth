"""Reproducible, offline structural probes on pinned KBV samples only."""
import argparse
import collections
import copy
import datetime
import hashlib
import io
import re
import urllib.request
import uuid
import xml.etree.ElementTree as ET
import zipfile
from pathlib import Path

BASE = "https://update.kbv.de/ita-update/DigitaleMuster/"
PACKAGES = {
    "eAU/eAU_Beispiele_V1.2.zip": "aa17891cd9ac6b0959cc99f8276df835f7b8c6e14cd418d053f68f4c39490f49",
    "eVDGA/eVDGA_Beispieldaten_V1.2.zip": "dcbfa58d8f50720d0d5553038e63043e4fbcc1e66d4eb353dcf79b072d74b054",
}
PREFIX = "https://fhir.kbv.de/StructureDefinition/KBV_PR_"


def require(condition, message):
    if not condition:
        raise ValueError(message)


def val(node, path):
    fields = node.findall(path)
    require(len(fields) == 1 and fields[0].get("value"), "Feld fehlt oder mehrfach vorhanden · " + path)
    return fields[0].get("value")


def profile(node):
    return val(node, "meta/profile")


def check(root, originals):
    kind = profile(root)
    if kind == PREFIX + "EAU_health_insurance_Practitioner|1.2":
        require(root.tag == "OperationOutcome" and val(root, "issue/severity") == "fatal", "Fehlertyp")
        code = val(root, "issue/details/coding/code")
        require(code in ("301", "100"), "Unbekannter Fehler im Referenzsatz")
        require(val(root, "issue/extension/extension/valueIdentifier/value"), "Fehlerbezug")
        return "Fehler " + code
    require(root.tag == "Bundle" and val(root, "type") == "document", "Dokumenttyp")
    by_ref = {}
    resources = []
    for entry in root.findall("entry"):
        nodes = entry.findall("resource/*")
        require(len(nodes) == 1, "Eintrag ohne eindeutige Ressource")
        node = nodes[0]
        resources.append(node)
        for key in {val(entry, "fullUrl"), node.tag + "/" + val(node, "id")}:
            require(key not in by_ref, "Doppelte Ressourcenkennung")
            by_ref[key] = node
    for ref in root.iter("reference"):
        require(ref.get("value") in by_ref, "Unaufgelöste Referenz")
    require(resources and resources[0].tag == "Composition", "Dokumentkopf")
    head = resources[0]
    require(val(head, "status") == "final", "Dokumentstatus")
    entries = [by_ref[x.attrib["value"]] for x in head.findall("section/entry/reference")]
    if kind == PREFIX + "EAU_Storno_Bundle|1.2":
        require(len(entries) == 1 and entries[0].tag == "List", "Stornoliste")
        item = entries[0]
        require(val(item, "entry/deleted") == "true" and val(item, "mode") == "changes", "Stornokennzeichen")
        require(originals[val(item, "entry/item/identifier/value")] == 1, "Unbekannte oder mehrdeutige Ursprungs-eAU")
        return "Storno mit Ursprungsbezug"
    patient = by_ref[val(head, "subject/reference")]
    require(patient.tag == "Patient", "Patientenbezug")
    coverage = [x for x in entries if x.tag == "Coverage"]
    require(len(coverage) == 1 and by_ref[val(coverage[0], "beneficiary/reference")] is patient, "Versicherungsbezug")
    if kind == PREFIX + "EVDGA_Bundle|1.2":
        requests = [x for x in entries if x.tag == "DeviceRequest"]
        require(len(requests) == 1, "Verordnungsbezug")
        req = requests[0]
        require(profile(req) == PREFIX + "EVDGA_HealthAppRequest|1.2", "Anforderungsprofil")
        require(val(req, "status") == "active" and val(req, "intent") == "order", "Auftrag")
        require(by_ref[val(req, "subject/reference")] is patient, "Abweichender Patient")
        require(by_ref[val(req, "insurance/reference")] is coverage[0], "Abweichende Versicherung")
        path = "codeCodeableConcept/coding/"
        require(val(req, path + "system") == "http://fhir.de/CodeSystem/ifa/pzn"
                and re.fullmatch(r"[0-9]{8}", val(req, path + "code")), "PZN")
        datetime.date.fromisoformat(val(req, "authoredOn"))
        return "PKV-Negativfall gesperrt" if val(coverage[0], "type/coding/code") == "PKV" else "eVDGA"
    require(kind == PREFIX + "EAU_Bundle|1.2", "Unbekanntes Profil")
    cases = [x for x in entries if profile(x) == PREFIX + "EAU_Condition_AU|1.2"]
    require(len(cases) == 1 and by_ref[val(cases[0], "subject/reference")] is patient, "AU-Bezug")
    au = cases[0]
    coding = [x for x in head.findall("type/coding")
              if val(x, "system") == "https://fhir.kbv.de/CodeSystem/KBV_CS_EAU_AU_Type"]
    require(len(coding) == 1, "AU-Kodierung")
    code = val(coding[0], "code")
    require(code in ("ERST", "ERST_END", "FOLGE", "FOLGE_END"), "AU-Art")
    date = datetime.date.fromisoformat
    date(val(au, "extension[@url='http://hl7.org/fhir/StructureDefinition/condition-assertedDate']/valueDateTime"))
    end = date(val(au, "onsetPeriod/end"))
    if code.startswith("ERST") or au.find("onsetPeriod/start") is not None:
        require(date(val(au, "onsetPeriod/start")) <= end, "AU-Zeitraum")
    return "eAU " + code


def probe(folder, download):
    documents = {}
    for path, digest in PACKAGES.items():
        local = folder / Path(path).name
        if not local.exists() and download:
            with urllib.request.urlopen(BASE + path, timeout=30) as response:
                data = response.read(2_000_000)
            require(hashlib.sha256(data).hexdigest() == digest, "Geänderter Download · " + path)
            folder.mkdir(parents=True, exist_ok=True)
            local.write_bytes(data)
        data = local.read_bytes()
        require(hashlib.sha256(data).hexdigest() == digest, "Archiv geändert · " + path)
        with zipfile.ZipFile(io.BytesIO(data)) as archive:
            for name in sorted(archive.namelist()):
                if name.endswith(".xml"):
                    root = ET.fromstring(archive.read(name))
                    for element in root.iter():
                        require(element.tag.startswith("{http://hl7.org/fhir}"), "FHIR-Namensraum")
                        element.tag = element.tag.split("}", 1)[1]
                    documents[name] = root
    originals = collections.Counter(val(r, "identifier/value") for r in documents.values()
                                    if profile(r) == PREFIX + "EAU_Bundle|1.2")
    # Two independent official examples share one logical identifier. Never
    # overwrite one with the other or accept an ambiguous cancellation.
    require(sorted(originals.values()) == [1] * 10 + [2], "Geänderte eAU-Referenzen")
    counts = collections.Counter()
    counts["eAU mit mehrdeutiger Kennung im gemeinsamen Bestand"] = sum(n for n in originals.values() if n > 1)
    for name, root in documents.items():
        try:
            result = check(root, originals)
            require(("negativer_Testfall" in name) == (result == "PKV-Negativfall gesperrt"), "Falsche Zuordnung")
            counts[result] += 1
            invalid = copy.deepcopy(root)
            if result.startswith("Fehler"):
                invalid.find("issue/details/coding/code").set("value", "")
            elif result.startswith("Storno"):
                invalid.find(".//List/entry/item/identifier/value").set("value", uuid.UUID(int=0).urn)
            elif result.startswith("eAU"):
                invalid.find(".//onsetPeriod/end").set("value", "2026-02-29")
            else:
                invalid.find(".//DeviceRequest/codeCodeableConcept/coding/code").set("value", "123")
            try:
                check(invalid, originals)
            except ValueError:
                counts["Manipulation erkannt"] += 1
            else:
                raise ValueError("Manipulation übersehen")
        except ValueError as exc:
            raise ValueError(name + " · " + str(exc)) from exc
    require(counts["Manipulation erkannt"] == len(documents) == 27, "Fallzahl")
    return counts


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--folder", type=Path, default=Path("output/kbv-fhir"))
    parser.add_argument("--download", action="store_true")
    args = parser.parse_args()
    for key, total in sorted(probe(args.folder, args.download).items()):
        print(key, total)
