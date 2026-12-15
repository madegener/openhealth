#!/usr/bin/env python3
"""Minimal local receiver for the optional system journal hook."""
import json
import re
import subprocess
import sys


def message(payload):
    name=payload.get('project')
    if not isinstance(name,str) or not re.fullmatch('[a-z0-9][a-z0-9_-]{0,62}',name):
        raise ValueError()
    return 'OpenHealth · '+name+' · Betriebsprüfung erfordert Aufmerksamkeit. Lokalen Statusbericht prüfen.'


if __name__=='__main__':
    try:
        # Never pass free text, credentials or filenames from the payload to syslog.
        line=message(json.loads(sys.stdin.buffer.read(256*1024)))
        subprocess.run(['/usr/bin/logger','-p','user.err','-t','openhealth','--',line],
                       check=True,stdin=subprocess.DEVNULL,timeout=5)
    except (OSError,ValueError,TypeError,AttributeError,subprocess.SubprocessError):
        sys.exit(1)
