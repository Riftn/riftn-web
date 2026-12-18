"""Enrich exported history after backfill. Only fixed labels and counts leave Git."""
import json
import re
import subprocess
import sys
from pathlib import Path

areas = {
    'Messaging': 'chat|message|inbox|conversation',
    'Video playback': 'player|playback|video',
    'Live streams': 'stream|broadcast|livecenter',
    'Profiles': 'profile|avatar',
    'Notifications': 'notif',
    'Sign-in': 'auth|login|signup',
    'Search': 'search',
    'Navigation': 'navigation|navbar|tabbar|sidebar|router',
    'Games': 'game|gaming',
    'Music': 'music|audio',
    'Posts and feeds': 'post|feed|scroller',
    'Wallet': 'wallet|payment',
    'Settings': 'settings|preferences',
    'Translations': 'locale|i18n|translation',
    'Tests': 'test|spec',
    'Dependencies': 'package.*json|lock$',
    'Styles': 'theme|css$|style',
    'Artwork': 'assets|png$|svg$|jpg$',
    'Interface': 'component|screen|page|tsx$|jsx$',
    'App logic': 'hook|util|lib/|service|ts$|js$',
    'Project configuration': 'config|gradle|manifest|json$',
}
patterns = [(label, re.compile(pattern, re.I)) for label, pattern in areas.items()]

def enrich(repo, rows):
    ids = [row[2] for row in rows]
    assert all(re.fullmatch('[0-9a-f]{12}', key) for key in ids)
    if not ids:
        return []
    output = subprocess.check_output(
        ['git','-C',str(repo),'log','--no-walk','--format=%x1e%H',
         '--name-only','--no-renames','--diff-merges=first-parent',*ids,'--'])
    details = {}
    for block in output.split(b'\x1e')[1:]:
        sha, *files = block.decode('utf8','replace').strip().splitlines()
        files = [f for f in files if f]
        scores = {}
        for path in files:
            for label, pattern in patterns:
                if pattern.search(path):
                    scores[label] = scores.get(label, 0) + 1
                    break
        labels = sorted(scores, key=scores.get, reverse=True)[:2]
        details[sha[:12]] = [' / '.join(labels) or 'Project update', len(files)]
    return [row[:3] + details[row[2]] for row in rows]

if __name__ == '__main__':
    git, source, target = map(Path, sys.argv[1:])
    target.mkdir(exist_ok=True)
    for client in ('web','mobile','tv','xbox'):
        name = client+'-history.json'
        rows = json.loads((source/name).read_bytes())
        result = [item for i in range(0,len(rows),200) for item in enrich(git/('riftn-'+client+'.git'), rows[i:i+200])]
        print(client, len(result), result[:2], flush=True)
        (target/name).write_text(json.dumps(result,separators=(',',':')))
