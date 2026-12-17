"""Common lossless field mappings for the reference and update importers."""
from xml.etree import ElementTree as ET


def parse(data):
    root = ET.fromstring(data)
    for node in root.iter():
        node.tag = node.tag.split('}')[-1]
    return root


def val(node, path='.', key='V'):
    found = node.find(path)
    return found.get(key, '') if found is not None else ''


def values(node, path):
    return [val(child) for child in node.findall(path)]


def num(node, path):
    return float(val(node, path).replace(',', '.')) if val(node, path) else None


def age(e):
    return dict(min=num(e, 'mindestalter_jahre'), max=num(e, 'hoechstalter_jahre'))


def remedies(node, kind):
    items = [dict(name=val(m, 'name'), order=num(m, 'reihenfolge') or 0, **age(m),
                  massage=val(m, 'massagetechnik') == 'true', symptom=val(m, 'erforderliche_leitsymptomatik'),
                  codes=values(m, 'erforderliche_diagnosen/icd_code'), positions=values(m, './/positionsnr'))
             for m in node.findall('.//' + kind)]
    return sorted(items, key=lambda x: x['order'])


def group(g, area):
    vo = g.find('heilmittelverordnung')
    qty = vo.find('verordnungsmenge')
    if qty is None:
        qty = ET.Element('leer')
    orient = 'orientierende_behandlungsmenge'
    freq = vo.find('frequenzempfehlung_liste')
    frequencies = [] if freq is None else [
        dict(unit=val(freq, 'frequenzempfehlungstyp'), low=num(f, 'minimale_anzahl'),
             high=num(f, 'maximale_anzahl'), default=val(f, 'richtlinie') == 'true')
        for f in freq.findall('frequenzempfehlung')]
    return dict(id=val(g), name=val(g, '.', 'DN'), area=area,
                symptoms={val(s): s.get('DN') for s in g.findall('.//leitsymptomatik')},
                individual=val(g, './/patientenindividuelle_leitsymptomatik') == 'true',
                codes=values(g, 'erforderliche_diagnosen/icd_code'), notes=values(g, 'hinweis_liste/hinweis'),
                primary=remedies(vo, 'vorrangiges_heilmittel'), extra=remedies(vo, 'ergaenzendes_heilmittel'),
                combo=remedies(vo, 'standardisierte_heilmittel_kombination'), frequencies=frequencies,
                limit=num(qty, 'hoechstmenge_verordnung'), orient=num(qty, orient),
                age=num(qty, orient + '/hoechstalter_jahre'), young=num(qty, orient + '/' + orient + '_hoechstalter'),
                exceptions=values(qty, orient + '//icd_code'), special=num(qty, orient + '/' + orient + '_icd_code'),
                massage=num(qty, orient + '_massage'), standard=num(qty, orient + '_standardisiert'))


def carrier_index(root):
    plans = {}
    iks = {}
    for plan in root.iter('kostentraeger'):
        key = val(plan)
        plans[key] = dict(valid=val(plan, 'gueltigkeit'), end=val(plan, 'existenzbeendigung'),
                          last=val(plan, 'existenzbeendigung/letztes_quartal'),
                          successor=val(plan, 'existenzbeendigung/aufnehmender_kostentraeger'),
                          exclusions=values(plan, 'unz_kv_geltungsbereich_liste/unz_kv_geltungsbereich'),
                          areas={val(a): dict(valid=val(a, 'gueltigkeit'), name=val(a, 'bedruckungsname'))
                                 for a in plan.findall('kt_abrechnungsbereich_liste/kt_abrechnungsbereich')})
        for item in plan.findall('ik_liste/ik'):
            if val(item) in iks:
                raise ValueError('Mehrdeutige Kostenträgerkennung')
            iks[val(item)] = dict(key=key, valid=val(item, 'gueltigkeit'))
    if not plans or not iks or any(p['end'] == 'F' and p['successor'] not in plans for p in plans.values()):
        raise ValueError('Unvollständige Kostenträgerbeziehungen.')
    return dict(plans=plans, iks=iks)


def groups(root):
    return [group(g, area) for area, chapter in enumerate(root.iter('kapitel'))
          for g in chapter.findall('diagnosegruppe')]


def blank(root):
    return [dict(first=val(i, 'erster_icd_code'), second=val(i, 'erster_icd_code/zweiter_icd_code'),
              group=val(i, 'diagnosegruppe'), **age(i)) for i in root.iter('indikation')]


def needs(root):
    return [dict(first=val(v, 'icd_code'), second=val(h, 'sekundaercode'), region=val(v, 'geltungsbereich_kv'),
              kind=val(h, 'anlage_heilmittelvereinbarung'), groups=values(h, './/diagnosegruppe'),
              min=num(h, 'untere_altersgrenze'), max=num(h, 'obere_altersgrenze'),
              months=num(h, 'zeitraum_akutereignis'), note=val(h, 'hinweistext'))
         for v in root.iter('verordnungsbedarf') for h in v.findall('heilmittel_liste/heilmittel')]


def icd(root):
    return {val(d, 'icd_code'): val(d, 'bezeichnung') for d in root.iter('diagnose')}
