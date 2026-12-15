"""Private, offline host reports. No shell, browser server or application session."""
import html
import json
import os
import secrets
import stat
import subprocess
import sys
import tempfile
from datetime import datetime, timezone
from pathlib import Path


LABELS = {'ok': 'In Ordnung', 'info': 'Hinweis', 'warning': 'Prüfen', 'error': 'Störung'}
MODES = {'test': 'TEST · Nur Beispieldaten', 'practice': 'PRAXISKONFIGURATION · Keine Betriebsfreigabe'}
# Do not pass .env, proxy or Compose overrides to any of the child processes.
ENV = {key: os.environ[key] for key in ('HOME', 'PATH', 'XDG_RUNTIME_DIR', 'DOCKER_CONFIG') if key in os.environ}
ENV['LC_ALL'] = 'C'


class Report:
    def __init__(self, mode, project):
        self.items = []
        self.data = {'format': 1, 'checkedAt': datetime.now(timezone.utc).isoformat(timespec='seconds'),
                     'mode': mode, 'project': project, 'checks': self.items}

    def add(self, name, status, detail):
        self.items.append({'name': name, 'status': status, 'detail': detail})

    def test(self, name, passed, good, bad, severity='error'):
        self.add(name, 'ok' if passed else severity, good if passed else bad)

    @property
    def code(self):
        return max(({'ok': 0, 'info': 0, 'warning': 1, 'error': 2}[item['status']] for item in self.items), default=0)

    def json(self):
        return json.dumps({**self.data, 'status': ('ok', 'warning', 'error')[self.code]}, ensure_ascii=False, indent=2)+'\n'

    def text(self):
        print('OpenHealth ·', MODES[self.data['mode']], '·', self.data['project'], '·', self.data['checkedAt'])
        for item in self.items:
            print(f"{LABELS[item['status']]:12} {item['name']} · {item['detail']}")


def render(report):
    """The browser reads one file, including its style and staleness check."""
    nonce = secrets.token_hex(18)
    generated = report.data['checkedAt']
    mode = report.data['mode']
    status = ('ok', 'warning', 'error')[report.code]
    failures = sum(row['status'] in ('error', 'warning') for row in report.items)
    rows = []
    for row in sorted(report.items, key=lambda x: ('error', 'warning', 'info', 'ok').index(x['status'])):
        kind = row['status']
        rows.append(f'<li><span class="{kind}">{LABELS[kind]}</span><b>{html.escape(row["name"])}</b>'
                    f'<div>{html.escape(row["detail"])}</div></li>')
    return f"""<!doctype html>
<html lang="de"><head><meta charset="utf-8"><title>OpenHealth · Betrieb</title>
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-{nonce}'; style-src 'nonce-{nonce}'; base-uri 'none'; form-action 'none'">
<meta http-equiv="refresh" content="60"><meta name="viewport" content="width=device-width, initial-scale=1">
<style nonce="{nonce}">
*{{box-sizing:border-box}} body{{margin:0 auto;padding:24px;max-width:980px;color:#19283b;background:#f5f7fb;font:16px/1.53 system-ui,sans-serif}}
header,section{{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}}
header strong{{color:#184ebf;font-size:22px}}h1{{font-size:clamp(23px,4vw,36px);line-height:1.2;margin:0}}
section{{margin-top:30px}} p{{margin:10px 0;color:#465873;font-size:15px}}
ul{{list-style:none;padding:0;border:1px solid #dfe5ef;border-radius:16px;background:white;overflow:hidden}}
li{{display:grid;grid-template-columns:125px minmax(160px,1fr) 2fr;gap:12px;padding:17px 20px;align-items:start}}
li+li{{border-top:1px solid #e7ebf3}}div{{overflow-wrap:anywhere}}
span{{padding:4px 10px;border-radius:8px;font-size:14px;font-weight:650;justify-self:start}}
.error,.test{{color:#941d23;background:#ffe8e8}}.warning{{color:#794402;background:#ffeac4}}
.info,.practice{{color:#23457c;background:#e6eeff}}.ok{{color:#005a49;background:#d5f7ec}}
#old{{padding:15px;border-radius:8px;font-weight:700}}
@media(max-width:700px){{body{{padding:15px}}li{{grid-template-columns:auto 1fr;padding:15px;gap:8px}}li div{{grid-column:1/-1}}}}
</style></head>
<body><header><strong>OpenHealth</strong><span class="{mode}">{MODES[mode]}</span></header>
<section><h1>Betriebsübersicht</h1><span class="{status}">{LABELS[status]} · {failures} offen</span></section>
<p>{html.escape(report.data['project'])} · Messung vom <time datetime="{generated}">{generated}</time></p>
<p id="old" class="error" role="alert">Aktualität ungeklärt oder älter als fünf Minuten. Zeitplan und Host prüfen.</p>
<ul>{''.join(rows)}</ul>
<p>Diese Seite lädt die lokale Datei jede Minute neu. Eine Messung gilt nur zum angegebenen Zeitpunkt.</p>
<script nonce="{nonce}">
const stamp=document.querySelector('time'), date=new Date(stamp.dateTime)
stamp.textContent=date.toLocaleString('de-DE',{{dateStyle:'long',timeStyle:'medium'}})
function checkAge() {{
  const age=Date.now()-date.getTime()
  document.getElementById('old').hidden=age>=0 && age<300000
}}
checkAge()
setInterval(checkAge,10000)
</script></body></html>"""


def write_report(folder: Path, report):
    folder.mkdir(mode=0o700, parents=True, exist_ok=True)
    st = folder.lstat()
    if not stat.S_ISDIR(st.st_mode) or st.st_uid != os.geteuid() or st.st_mode & 0o077:
        raise ValueError('Kein privater Ordner')
    for name, value in (('index.html', render(report)), ('status.json', report.json())):
        dest = folder/name
        # Reject collisions with unrelated operator files.
        if dest.exists() or dest.is_symlink():
            old = dest.lstat()
            if not stat.S_ISREG(old.st_mode) or old.st_uid != os.geteuid() or old.st_mode & 0o077:
                raise ValueError('Ungeeignetes Ziel')
            with dest.open('rb') as previous:
                if not previous.read(256).startswith(b'<!doctype html>\n<html lang="de"><head><meta charset="utf-8"><title>OpenHealth'
                                                    if name.endswith('.html') else b'{\n  "format": 1,\n  "checkedAt":'):
                    raise ValueError('Fremde Datei')
        with tempfile.NamedTemporaryFile('w', encoding='utf-8', dir=folder, delete=False) as file:
            try:
                file.write(value)
                file.flush()
                os.fsync(file.fileno())
                file.close()
                os.replace(file.name, dest)
            finally:
                Path(file.name).unlink(missing_ok=True)


def emit(args, report):
    if args.output:
        try:
            write_report(args.output, report)
        except (ValueError, OSError):
            report.add('Statusdatei', 'error', 'Privaten Zielordner, Speicherplatz und Schreibrechte prüfen.')
    if report.code:
        # Even a failed command or missing .env must be visible to the scheduler.
        print('OpenHealth ·', LABELS[('ok', 'warning', 'error')[report.code]], file=sys.stderr)
        if args.alarm:
            try:
                st = args.alarm.lstat()
                if not args.alarm.is_absolute() or not stat.S_ISREG(st.st_mode) or st.st_uid not in (0, os.geteuid()) or st.st_mode & 0o022:
                    raise ValueError('Unsicherer Melder')
                subprocess.run([args.alarm], input=report.json().encode(), env=ENV, cwd='/',
                               check=True, timeout=10, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            except (ValueError, OSError, subprocess.SubprocessError):
                report.add('Alarmweg', 'error', 'Meldeprogramm fehlgeschlagen. Ausweichweg nutzen.')
                print('OpenHealth · Alarmweg fehlgeschlagen.', file=sys.stderr)
    if args.json:
        print(report.json(), end='')
    else:
        report.text()
    return report.code
