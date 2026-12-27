"""Every name imported from an app file must be exported by that file (run from mobile/).

A missing export is `undefined` at run time and only crashes when the screen opens (v2.42.0: ROAD_GROUPS was
deleted from api/road.js and the Voice Alerts screen closed the app). ESLint's no-undef does not see this.
"""
import glob
import os
import re
import sys

EXTS = ['.js', '.jsx', '/index.js', '/index.jsx']


def resolve(base, spec):
    path = os.path.normpath(os.path.join(os.path.dirname(base), spec))
    for ext in [''] + EXTS:
        if os.path.isfile(path + ext):
            return path + ext
    return None


def exports_of(path, seen=None):
    seen = seen or set()
    if path in seen:
        return set(), False
    seen.add(path)
    s = open(path, encoding='utf-8').read()
    names = set(re.findall(r'export\s+(?:async\s+)?(?:const|let|var|function\*?|class)\s+([A-Za-z_$][\w$]*)', s))
    for block in re.findall(r'export\s*\{([^}]*)\}', s):
        for part in block.split(','):
            part = part.strip()
            if part:
                names.add(part.split(' as ')[-1].strip())
    has_default = bool(re.search(r'export\s+default\b', s)) or 'default' in names
    for spec in re.findall(r"export\s+\*\s+from\s+['\"](\.[^'\"]+)['\"]", s):
        target = resolve(path, spec)
        if target:
            more, _ = exports_of(target, seen)
            names |= more
    return names, has_default


bad = False
for f in sorted(glob.glob('src/**/*.js', recursive=True) + glob.glob('src/**/*.jsx', recursive=True)):
    s = open(f, encoding='utf-8').read()
    for m in re.finditer(r"import\s+([^'\";]*?)\s+from\s+['\"](\.[^'\"]+)['\"]", s):
        clause, spec = m.group(1).strip(), m.group(2)
        target = resolve(f, spec)
        if not target:
            if not re.search(r'\.(png|jpe?g|json|svg|ttf|mp3|wav)$', spec):
                bad = True
                print(f'{f}: file not found: {spec}')
            continue
        if target.endswith('.json'):
            continue
        names, has_default = exports_of(target)
        if clause.startswith('* as'):
            continue
        default = re.match(r'^([A-Za-z_$][\w$]*)\s*(,|$)', clause)
        if default and not has_default:
            bad = True
            print(f'{f}: {spec} has no default export ({default.group(1)})')
        braces = re.search(r'\{([^}]*)\}', clause)
        for part in (braces.group(1).split(',') if braces else []):
            name = part.strip().split(' as ')[0].strip()
            if name and name not in names:
                bad = True
                print(f'{f}: {spec} does not export {name}')
sys.exit(1 if bad else 0)
