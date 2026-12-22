#!/usr/bin/env python3
"""Prevent committed privileged credentials in tracked dotenv files; log names only."""
import base64
import json
import re
import subprocess
import sys
from pathlib import PurePath

ASSIGN = re.compile(r"^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$")
SECRET_NAME = re.compile(r"(?:^|_)(?:SECRET(?:_KEY|_TOKEN)?|SERVICE_ROLE(?:_KEY)?|PRIVATE_KEY|API_KEY|ACCESS_TOKEN|PASSWORD|PASSPHRASE)$", re.I)
PUBLIC_NAMES = {"SUPABASE_PUBLISHABLE_KEY", "VITE_SUPABASE_PUBLISHABLE_KEY", "BW_SUPABASE_PUBLISHABLE_KEY", "SUPABASE_ANON_KEY", "VITE_SUPABASE_ANON_KEY", "VITE_PAYMENTS_CLIENT_TOKEN", "VITE_TURNSTILE_SITE_KEY"}

def dotenv(path):
    return any(p == '.env' or p.startswith('.env.') for p in PurePath(path).parts) or PurePath(path).name == '.dev.vars'

def jwt_role(value):
    try:
        header, body, sig = value.split('.')
        return json.loads(base64.urlsafe_b64decode(body + '=' * (-len(body) % 4))).get('role')
    except (ValueError, TypeError, AttributeError, UnicodeError):
        return None

def issues(contents):
    for line in contents.splitlines():
        match = ASSIGN.match(line)
        if not match:
            continue
        name, value = match.groups()
        value = value.split(' #', 1)[0].strip().strip('"\'')
        if not value or value in {'<replace-me>', 'YOUR_VALUE_HERE', 'REPLACE_ME'}:
            continue
        # Never allow an elevated key even when mislabeled as public.
        if value.startswith('sb_secret_') or jwt_role(value) == 'service_role':
            yield name
        elif SECRET_NAME.search(name) and name not in PUBLIC_NAMES:
            yield name

def main():
    tracked = subprocess.check_output(['git', 'ls-files', '-z']).decode('utf-8', 'surrogateescape').split('\0')
    bad = 0
    for path in tracked:
        if not path or not dotenv(path):
            continue
        # Scan the committed/indexed bytes, rather than any local untracked secret.
        raw = subprocess.check_output(['git', 'show', ':' + path])
        for name in issues(raw.decode('utf-8', 'replace')):
            # Names only; never print the value or full source line.
            print(f'Privileged dotenv entry detected: {path}: {name}', file=sys.stderr)
            bad += 1
    if bad:
        print(f'{bad} privileged dotenv entr{ "y" if bad == 1 else "ies" } rejected.', file=sys.stderr)
        return 1
    print('Tracked dotenv secret check passed.')
    return 0

if __name__ == '__main__':
    sys.exit(main())
