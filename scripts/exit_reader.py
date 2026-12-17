#!/usr/bin/env python3
"""Standalone OpenHealth exit v1 reader. Requires Python 3.10+ standard library only."""
import argparse
from datetime import datetime, timezone
import hashlib
import json
import os
from pathlib import Path
import re
import stat
import sys
import tempfile
import uuid
import zipfile


# Use an independent contract, not the list of files supplied by the archive.
TABLES_11 = {
    'schema_versions': 'version applied_at',
    'users': 'id name email active team_only coverage_only',
    'access_roles': 'id name permissions built_in',
    'user_roles': 'user_id role_id',
    'practice_settings': 'id settings revision',
    'desk_settings': 'user_id settings revision',
    'patients': 'id gdt_number revision details',
    'patient_links': 'id primary_id related_id created_by created_at reason removed_at removed_by removal_reason',
    'coverage_grants': 'id user_id patient_id starts_at ends_at created_at created_by revoked_at revoked_by',
    'treatment_access': 'id user_id patient_id created_by created_at ends_at reason revoked_at revoked_by reviewed_at reviewed_by review',
    'chart_entries': 'id patient_id author_id created_at entry',
    'chart_drafts': 'author_id patient_id revision updated_at draft',
    'module_installations': 'id manifest active series_since',
    'module_entries': 'id module_id patient_id form_id author_id created_at values',
    'amendments': 'id patient_id chart_id module_entry_id author_id created_at module_id amendment',
    'appointments': 'id revision patient_id user_id day starts_at ends_at type room status series_id treatment_entry_id replaces_id cancelled_at cancelled_by cancellation_reason notes',
    'calendar_absences': 'id user_id starts_on ends_on',
    'calendar_waitlist': 'id patient_id series_id type starts_on ends_on starts_at ends_at created_at',
    'chart_documents': 'id patient_id author_id created_at mime bytes series_id version revision sha256 review_state issue reviewed_by reviewed_at filename source path',
    'document_decisions': 'id document_id revision version series_id patient_id next_patient_id action author_id created_at decision',
    'audit_log': 'id created_at user_id action entity_id patient_id chain_position seal',
    'audit_head': 'singleton position digest',
    'workflow_rules': 'id name event title active delay assignee',
    'workflow_tasks': 'id rule_id source event_id patient_id owner_id title due done revision',
    'task_handovers': 'id task_id previous_owner next_owner actor_id created_at revision',
    'import_records': 'id run_id row_number actor_id created_at kind target_id patient_id origin',
    'rehearsal_runs': 'id owner_id created_at updated_at revision protocol',
}
TABLES_12 = {
    **TABLES_11,
    'pilot_runs': 'id owner_id rehearsal_id phase created_at updated_at revision protocol',
}
# TABLES also fixes the order of the current exporter. Earlier archives
# retain their own required field sets even for tables of the same name.
TABLES_13 = {
    **TABLES_12,
    'workflow_rules': TABLES_12['workflow_rules']+' only_actor notify revision',
    'workflow_tasks': TABLES_12['workflow_tasks']+' version_id notify',
    'workflow_versions': 'id original_rule revision event active delay assignee only_actor notify action created_at actor_id',
}
TABLES_14 = {**TABLES_13,
          'module_drafts': 'id author_id patient_id module_id parent_id form_id revision updated_at draft'}
TABLES_15 = {**TABLES_14,
          'calendar_waitlist': TABLES_14['calendar_waitlist']+' duration preferred_staff preferred_room'}
TABLES_16 = {**TABLES_15,'extension_records': 'id feature patient_id created_at revision data'}
TABLES = {**TABLES_16,'appointments': TABLES_16['appointments']+' video_entry_id'}
SCHEMAS = {11: TABLES_11, 12: TABLES_12, 13: TABLES_13, 14: TABLES_14, 15: TABLES_15,
           16: TABLES_16, 17: TABLES_16, 18: TABLES}
TABLE_PATHS = {schema:{'tables/'+name+'.jsonl' for name in tables} for schema,tables in SCHEMAS.items()}
KEYS = {'schema_versions':'version','user_roles':'user_id role_id','desk_settings':'user_id',
        'chart_drafts':'author_id patient_id','audit_head':'singleton'}
REFERENCE = {
    'users': 'author_id user_id actor_id created_by removed_by revoked_by reviewed_by cancelled_by owner_id assignee previous_owner next_owner only_actor preferred_staff',
    'patients': 'patient_id primary_id related_id next_patient_id',
    'access_roles': 'role_id', 'module_installations': 'module_id', 'module_entries': 'module_entry_id treatment_entry_id',
    'chart_entries': 'chart_id video_entry_id', 'appointments': 'replaces_id', 'chart_documents': 'document_id',
    'workflow_rules': 'rule_id','workflow_tasks': 'task_id', 'audit_log':'event_id',
    'rehearsal_runs': 'rehearsal_id', 'workflow_versions':'version_id',
}
IMPORTS = {'patient':'patients','appointment':'appointments','entry':'chart_entries',
           'module':'module_entries','document':'chart_documents'}
DIGEST = re.compile('[0-9a-f]{64}')
MIB = 1024**2


class Invalid(Exception):
    pass


def require(ok, reason='Archivstruktur oder Querverweis ungültig.'):
    if not ok:
        raise Invalid(reason)


def identifier(value):
    require(type(value) is str and value == str(uuid.UUID(value)), 'Ungültige Kennung.')
    return value


def check_destination(path):
    parent = path.parent.lstat()
    require(stat.S_ISDIR(parent.st_mode) and parent.st_uid == os.geteuid() and parent.st_mode & 0o077 == 0,
            'Eigenen geschützten Zielordner mit Modus 0700 verwenden.')
    require(not path.exists() and not path.is_symlink(), 'Zieldatei ist bereits belegt.')


def write_private(path, data):
    check_destination(path)
    with tempfile.TemporaryDirectory(dir=path.parent) as tmp:
        pending = Path(tmp)/'new'
        with pending.open('xb') as f:
            os.fchmod(f.fileno(), 0o600)
            f.write(data)
            f.flush()
            os.fsync(f.fileno())
        os.link(pending, path)


def digest(stream):
    h = hashlib.sha256()
    for chunk in iter(lambda: stream.read(MIB), b''):
        h.update(chunk)
    return h.hexdigest()


def unique(pairs):
    result = dict(pairs)
    require(len(result) == len(pairs), 'Doppelter JSON-Schlüssel.')
    return result


def decode(data):
    def invalid(_):
        raise Invalid('Ungültiger Zahlenwert.')
    return json.loads(data.decode('utf-8'), object_pairs_hook=unique, parse_constant=invalid)


def contents(archive):
    names = set()
    for item in archive.infolist():
        require(item.filename == item.orig_filename and item.filename not in names and
                stat.S_IFMT(item.external_attr >> 16) in (0,stat.S_IFREG) and
                item.compress_type == zipfile.ZIP_STORED and item.file_size == item.compress_size and
                not item.flag_bits & 1, 'Unzulässiger ZIP-Eintrag.')
        names.add(item.filename)
    require('manifest.json' in names and archive.getinfo('manifest.json').file_size < 64*MIB)
    info = decode(archive.read('manifest.json'))
    require(set(info)==set('format schema version counts documentBytes exportId createdAt owner origin timeZone defaultPractice files'.split()))
    require(info['format']=='openhealth-exit-v1' and type(info['schema']) is int
            and info['schema'] in SCHEMAS and info['origin']=='OpenHealth'
            and info['timeZone']=='Europe/Berlin' and re.fullmatch(r'\d+\.\d+\.\d+([-+][.a-zA-Z0-9-]+)?',info['version']),
            'Unbekannte Formatversion.')
    identifier(info['exportId'])
    identifier(info['owner'])
    require(datetime.fromisoformat(info['createdAt'].replace('Z','+00:00')).tzinfo is not None)
    files = info['files']
    require(set(files) == names-{'manifest.json'}, 'Datei fehlt oder wurde hinzugefügt.')
    for name in files:
        spec = files[name]
        require(name in TABLE_PATHS[info['schema']] or (re.fullmatch(r'(originals|quarantine)/[0-9a-f-]{36}\.bin', name)
                and spec['bytes'] <= 10*MIB), 'Unerwarteter Dateipfad oder zu große Anlage.')
        require(archive.getinfo(name).file_size == spec['bytes'], 'Falsche Dateigröße.')
        with archive.open(name) as f:
            require(digest(f) == spec['sha256'], 'Dateiprüfsumme falsch.')
    return info


def rows(archive, name, tables):
    expected = set(tables[name].split())
    with archive.open('tables/'+name+'.jsonl') as stream:
        while data := stream.readline(24*MIB):
            require(data.endswith(b'\n'), 'Unvollständige oder zu lange Zeile.')
            row = decode(data)
            require(isinstance(row, dict) and set(row)==expected, 'Abweichende Felder in '+name+'.')
            yield row


def workflow_state(row):
    require(type(row['revision']) is int and row['revision']>0 and
            type(row['delay']) is int and 0<=row['delay']<=365 and
            type(row['active']) is bool and type(row['notify']) is bool and
            isinstance(row['event'],str) and row['event'], 'Ungültige Aufgabenregel.')
    return {k:row[k] for k in ('revision','event','active','delay','assignee','only_actor','notify')}


def verify(archive, info):
    # Keep identifiers and link targets only. PDFs, full texts, drafts and
    # other payloads can be larger than RAM in aggregate.
    tables = SCHEMAS[info['schema']]
    index = {name:{} for name in tables}
    forms = {}
    modules_with_series = set()
    modules_with_invoices = set()
    invoice_numbers = set()
    bookings = {}
    corrected = set()
    moved = set()
    revisions = {}
    workflows = {}
    task_events = {}
    source_hashes = {}
    started = False
    originals = set()
    drafts = quarantined = size = position = 0
    seal = '0'*64
    for name in tables:
        key = KEYS.get(name,'id').split()
        for row in rows(archive,name,tables):
            pk = tuple(row[k] for k in key) if len(key)>1 else row[key[0]]
            require(pk not in index[name] and pk is not None, 'Doppelte oder fehlende Kennung in '+name+'.')
            index[name][pk] = row.get('patient_id')
            if name=='module_installations':
                manifest = row['manifest']
                require(manifest['id']==pk and manifest['version'] and manifest['apiVersion'])
                if manifest.get('invoicing'):
                    modules_with_invoices.add(pk)
                if manifest.get('series'):
                    modules_with_series.add(pk)
                for form in manifest['forms']:
                    require((pk,form['id']) not in forms)
                    forms[pk,form['id']] = [field for field in form['fields'] if field['type']=='reference']
            elif name=='module_entries':
                index[name][pk] = (row['patient_id'],row['module_id'],row['form_id'])
                if row['module_id'] in modules_with_invoices:
                    values = row['values']
                    if row['form_id'] in ('invoice','cancellation'):
                        require(values['number'] not in invoice_numbers, 'Doppelte Belegnummer.')
                        invoice_numbers.add(values['number'])
                    if row['form_id']=='payment' and values['kind']!='Korrektur':
                        bookings[pk] = (values['invoice'],values['amount'])
            elif name in ('chart_drafts','module_drafts') and row['draft'] is not None:
                drafts += 1
            elif name=='chart_documents':
                require(row['review_state'] in ('released','pending','blocked','rejected'))
                release = row['review_state']=='released'
                path = ('originals/' if release else 'quarantine/')+identifier(pk)+'.bin'
                require(row['path']==path and info['files'][path]==dict(sha256=row['sha256'],bytes=row['bytes']),
                        'Original passt nicht zum Dokument.')
                source_hashes[pk] = row['sha256']
                originals.add(path)
                quarantined += not release
                size += row['bytes']
            elif name=='document_decisions':
                key_at_review = (row['document_id'],row['revision'])
                require(key_at_review not in revisions)
                revisions[key_at_review] = (row['action'],row['patient_id'],row['author_id'],row['decision']['source'])
                if row['action']=='reassign':
                    moved.add((row['document_id'],row['patient_id']))
            elif name=='audit_log':
                if row['action']=='exit.started' and row['entity_id']==info['exportId'] and row['user_id']==info['owner']:
                    started = True
                position += 1
                seal = row['seal']
                require(row['chain_position']==str(position) and DIGEST.fullmatch(seal),
                        'Lücke im Änderungsprotokoll.')
            elif name=='audit_head':
                require(row==dict(singleton=True,position=str(position),digest=seal),
                        'Unpassender Protokollkopf.')
            elif name=='workflow_rules' and 'workflow_versions' in tables:
                index[name][identifier(pk)] = workflow_state(row)
            elif name=='workflow_tasks' and 'workflow_versions' in tables:
                require(type(row['notify']) is bool)
                if row['version_id'] is not None:
                    task_events[row['event_id']] = None
            elif name=='workflow_versions':
                rule = identifier(row['original_rule'])
                state = workflow_state(row)
                action = row['action']
                previous = workflows.get(rule)
                require((action=='migrated')==(row['actor_id'] is None), 'Fehlende Verantwortung der Regelversion.')
                if previous is None:
                    require(state['revision']==1 and action in ('created','migrated'), 'Erster Regelstand fehlt.')
                else:
                    require(previous['action']!='deleted' and action in ('updated','deleted') and
                            state['revision']==previous['revision']+1, 'Lücke im Regelverlauf.')
                workflows[rule] = index[name][identifier(pk)] = dict(state,action=action,rule=rule)
        require(len(index[name])==info['files']['tables/'+name+'.jsonl']['rows'],
                'Abweichende Datensatzanzahl in '+name+'.')
    require(started and set(info['files'])==TABLE_PATHS[info['schema']]|originals)
    require(set(index['schema_versions']) == set(range(1,info['schema']+1)))
    if 'workflow_versions' in tables:
        require({rule:workflow_state(state) for rule,state in workflows.items() if state['action']!='deleted'} ==
                index['workflow_rules'],
                'Regelstand und letzte Version weichen ab.')
    require(info['owner'] in index['users'] and (info['owner'],'admin') in index['user_roles'] and len(index['audit_head'])==1)
    summary = dict(patients=len(index['patients']),appointments=len(index['appointments']),
        entries=len(index['chart_entries']),amendments=len(index['amendments']),documents=len(originals),
        quarantined=quarantined,moduleEntries=len(index['module_entries']),modules=len(index['module_installations']),
        drafts=drafts,tasks=len(index['workflow_tasks']))
    require(info['counts']==summary and info['documentBytes']==size, 'Bestandsabgleich nicht bestanden.')

    # Resolve backwards and circular links, including patient ownership.
    modules = index['module_entries']
    video_entries = set()
    for name in tables:
        for row in rows(archive,name,tables):
            for target,fields in REFERENCE.items():
                for field in fields.split():
                    if row.get(field) is not None:
                        require(row[field] in index[target], 'Fehlender Verweis in '+name+' auf '+target+'.')
            person = row.get('patient_id')
            if name=='chart_documents' and row['review_state'] in ('released','rejected'):
                released = row['review_state']=='released'
                require(row['reviewed_by'] and row['reviewed_at'] and not (released and row['issue']),
                        'Dokumentprüfung unvollständig.')
                decision = revisions.get((row['id'],row['revision']-1))
                require(decision==('release' if released else 'reject',person,row['reviewed_by'],row['source']),
                        'Dokumentprüfung und Freigabe stimmen nicht überein.')
            elif name=='extension_records':
                require((row['feature'] in ('portal','exercises','voice','visits','sites','handover')
                         or info['schema']>=17 and row['feature'] in ('planning','proxy','marketplace','devices','maintenance')
                         or info['schema']>=18 and row['feature']=='kim')
                        and type(row['revision']) is int and row['revision']>0 and isinstance(row['data'],dict),
                        'Ungültiger Erweiterungsdatensatz.')
            elif name=='module_drafts':
                module = row['module_id']
                require(modules[row['parent_id']]==(person,module,'quota') and
                        (module,row['form_id']) in forms and row['form_id'] in ('session','report') and
                        type(row['revision']) is int and row['revision']>0 and
                        (row['draft'] is None or isinstance(row['draft'],dict)),
                        'Unpassender Entwurfsbezug.')
            elif name=='module_entries':
                module = row['module_id']
                values = row['values']
                for field in forms[module,row['form_id']]:
                    value = values.get(field['id'])
                    if value:
                        require(modules[value]==(person,module,field['formId']), 'Unpassender Formularbezug.')
                    else:
                        require(not field['required'], 'Formularbezug fehlt.')
                if module in modules_with_invoices:
                    form = row['form_id']
                    if form=='draft':
                        require(modules[values['root']]==(person,module,'draft'), 'Entwurfsbezug fehlt.')
                    if form in ('invoice','draft'):
                        data = decode(values['data'].encode('utf-8'))
                        require(data['total']==values['total']==data['net']+data['tax'] and
                                data['net']==sum(item['amount']*item['quantity'] for item in data['items']),
                                'Abweichender Rechnungsbetrag.')
                        for item in data['items']:
                            if item.get('serviceId'):
                                require(modules[item['serviceId']]==(person,module,'service'),
                                        'Unpassender Leistungsbezug.')
                    if form=='payment' and values['kind']=='Korrektur':
                        target = values['corrects']
                        require(target not in corrected and bookings[target]==(values['invoice'],-values['amount']),
                                'Unpassende Gegenbuchung.')
                        corrected.add(target)
                if module in modules_with_series and values.get('appointment'):
                    require(index['appointments'][values['appointment']]==person)
            elif name in ('appointments','calendar_waitlist'):
                if row['series_id']:
                    series = modules[row['series_id']]
                    require(series[0]==person and series[2]=='series')
                if row.get('treatment_entry_id'):
                    require(row['series_id'] and modules[row['treatment_entry_id']]==(person,series[1],'session'))
                if row.get('video_entry_id') is not None:
                    entry = row['video_entry_id']
                    require(index['chart_entries'][entry]==person and entry not in video_entries
                            and row['status']=='completed' and not row['cancelled_at']
                            and not row['series_id'] and not row['treatment_entry_id'],
                            'Unpassender Bezug zum Videoprotokoll.')
                    video_entries.add(entry)
                if row.get('replaces_id'):
                    require(index['appointments'][row['replaces_id']]==person)
            elif name=='amendments':
                require(bool(row['chart_id']) != bool(row['module_entry_id']))
                if row['chart_id']:
                    require(index['chart_entries'][row['chart_id']]==person)
                else:
                    require(modules[row['module_entry_id']][:2]==(person,row['module_id']))
            elif name=='audit_log' and row['id'] in task_events:
                task_events[row['id']] = (row['action'],row['user_id'])
            elif name=='workflow_tasks':
                require(index['audit_log'][row['event_id']]==person)
                if row.get('version_id') is not None:
                    version = index['workflow_versions'][row['version_id']]
                    event,actor = task_events[row['event_id']]
                    live = version['rule'] if version['rule'] in index['workflow_rules'] else None
                    require(version['active'] and version['action']!='deleted' and
                            version['event']==event and version['only_actor'] in (None,actor) and
                            row['rule_id']==live and version['notify']==row['notify'],
                            'Aufgabe passt nicht zur auslösenden Regelversion.')
            elif name=='pilot_runs':
                identifier(row['id'])
                identifier(row['owner_id'])
                if row['rehearsal_id'] is not None:
                    identifier(row['rehearsal_id'])
                require(row['phase'] in ('draft','active','paused','closed') and
                        type(row['revision']) is int and row['revision']>0, 'Unbekannter Pilotstand.')
                protocol = row['protocol']
                require(isinstance(protocol['plan'],dict) and
                        all(isinstance(protocol[k],list) for k in ('register','days','events','incidents')),
                        'Unvollständiges Pilotprotokoll.')
                require(protocol['plan']['rehearsalId']==(row['rehearsal_id'] or ''),
                        'Generalprobe und Pilotplan weichen voneinander ab.')
                team = protocol['plan']['team']
                require(isinstance(team,list) and row['owner_id'] in team and len(set(team))==len(team)
                        and all(identifier(user) in index['users'] for user in team),
                        'Fehlendes Konto im Pilotteam.')
                for group in ('events','incidents'):
                    for item in protocol[group]:
                        require(identifier(item['actor']) in index['users'],
                                'Fehlendes Konto im Pilotprotokoll.')
                # A failed daily reconciliation and its automatic pause
                # are separate events within the same committed revision.
                revision = 0
                for event in protocol['events']:
                    step = event['revision']
                    require(type(step) is int and max(1,revision)<=step<=revision+1,
                            'Lücke im Pilotprotokoll.')
                    revision = step
                require(revision==row['revision'], 'Letzter Pilotstand fehlt.')
            elif name=='import_records':
                target = row['target_id']
                origin = row['origin']
                require(origin['source'] and DIGEST.fullmatch(origin['digest']) and DIGEST.fullmatch(origin['fingerprint']))
                if target is None:
                    require(person is None and origin['message'] and origin['status'] in ('duplicate','error'))
                else:
                    require(origin['status'] in ('existing','imported'))
                    kind = row['kind']
                    link = index[IMPORTS[kind]][target]
                    if kind=='document':
                        require(source_hashes[target]==origin['sha256']==origin['verifiedSha256'],
                                'Original weicht von der Prüfsumme der Importquelle ab.')
                    expected = target if kind=='patient' else link[0] if kind=='module' else link
                    require(person==expected or (kind=='document' and (target,person) in moved),
                            'Falscher Patientenbezug der Importquelle.')


def read_archive(path, expected=None, *, patient=None, table=None, original=None, out=None, listing=False):
    require(stat.S_ISREG(path.lstat().st_mode), 'Reguläre Archivdatei erforderlich.')
    with path.open('rb') as raw:
        before = os.fstat(raw.fileno())
        sha = digest(raw)
        require(expected is None or expected==sha, 'Falscher Archivfingerabdruck.')
        with zipfile.ZipFile(raw) as archive:
            info = contents(archive)
            verify(archive, info)
            tables = SCHEMAS[info['schema']]
            receipt = {key:info[key] for key in ('format','version','schema','counts','documentBytes','createdAt','exportId')}
            receipt.update(sha256=sha, verifiedAt=datetime.now(timezone.utc).isoformat(timespec='milliseconds').replace('+00:00','Z'))
            result = receipt
            if original:
                key = 'originals/'+identifier(original)+'.bin'
                require(key in info['files'], 'Original ist nicht freigegeben oder fehlt.')
                data = archive.read(key)
                require(hashlib.sha256(data).hexdigest()==info['files'][key]['sha256'])
            elif listing:
                result = [dict(id=p['id'], **{k:p['details'][k] for k in ('firstName','lastName','birthDate')})
                          for p in rows(archive,'patients',tables)]
            elif table:
                require(table in tables, 'Tabelle in diesem Archivstand nicht enthalten.')
                result = list(rows(archive, table,tables))
            elif patient:
                identifier(patient)
                # Patient mode is a reader for authorized operators, not a
                # disclosure copy. Include notes on linked and reassigned files.
                result = {'patients':[r for r in rows(archive,'patients',tables) if r['id']==patient]}
                require(result['patients'], 'Unbekannte Aktenkennung.')
                for name in tables:
                    if 'patient_id' in tables[name] or name=='patient_links':
                        result[name] = [r for r in rows(archive,name,tables) if patient in
                                        (r.get('patient_id'),r.get('next_patient_id'),r.get('primary_id'),r.get('related_id'))]
            after = os.fstat(raw.fileno())
            require((before.st_mtime_ns,before.st_size)==(after.st_mtime_ns,after.st_size),
                    'Archiv während der Prüfung verändert.')
            if original:
                write_private(out,data)
            return result


def main():
    parser = argparse.ArgumentParser(description='OpenHealth-Ausstieg unabhängig lesen und prüfen. Ausgabe kann vertrauliche Daten enthalten.')
    parser.add_argument('archive', type=Path)
    parser.add_argument('--sha256', help='Vorher getrennt übernommener SHA-256 des ZIP-Archivs')
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument('--report',type=Path,help='Zusätzlich einen Prüfbeleg ohne Akteninhalte speichern')
    mode.add_argument('--list',action='store_true',help='Kennungen, Namen und Geburtsdaten anzeigen')
    mode.add_argument('--patient',help='Akte anhand ihrer UUID im JSON-Format lesen')
    mode.add_argument('--table', choices=TABLES,help='Gesamte Tabelle im JSON-Format lesen')
    mode.add_argument('--original',help='Freigegebenes Original anhand der Dokument-UUID speichern')
    parser.add_argument('--out',type=Path,help='Neuer Pfad für das Original, Zielordner mit Modus 0700')
    args=parser.parse_args()
    if (args.original is None)!=(args.out is None):
        parser.error('--original und --out gemeinsam verwenden')
    try:
        result=read_archive(args.archive,args.sha256,patient=args.patient,table=args.table,listing=args.list,
                            original=args.original,out=args.out)
        data = (json.dumps(result,ensure_ascii=False,indent=2)+'\n').encode()
        if args.report:
            write_private(args.report,data)
        sys.stdout.buffer.write(data)
    except Invalid as error:
        sys.exit('Abbruch. '+str(error))
    except Exception:
        sys.exit('Abbruch. Dateizugriff, Vollständigkeit, Version und interne Verweise prüfen.')


if __name__ == '__main__':
    main()
