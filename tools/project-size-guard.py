#!/usr/bin/env python3
'''Project-wide logical byte budget; never deletes or follows links.'''
from pathlib import Path
import os
import stat
import sys

LIMIT = 3_000_000_000
WARN = 2_700_000_000
ROOT = Path(__file__).resolve().parent.parent


def main():
    totals = {}
    skipped = errors = 0
    stack = [(ROOT, None)]
    while stack:
        path, top = stack.pop()
        try:
            with os.scandir(path) as entries:
                for entry in entries:
                    try:
                        st = entry.stat(follow_symlinks=False)
                        if entry.is_symlink() or getattr(st, 'st_file_attributes', 0) & getattr(stat, 'FILE_ATTRIBUTE_REPARSE_POINT', 0):
                            skipped += 1
                            continue
                        key = entry.name if top is None else top
                        if stat.S_ISDIR(st.st_mode):
                            stack.append((Path(entry.path), key))
                        elif stat.S_ISREG(st.st_mode):
                            totals[key] = totals.get(key, 0) + st.st_size
                    except OSError as exc:
                        print(f'ERROR {entry.path}: {exc}', file=sys.stderr)
                        errors += 1
        except OSError as exc:
            print(f'ERROR {path}: {exc}', file=sys.stderr)
            errors += 1
    total = sum(totals.values())
    for key, size in sorted(totals.items(), key=lambda item: -item[1])[:15]:
        print(f'{size:>14,d} bytes  {key}')
    result = 'ERROR' if errors else 'FAIL' if total > LIMIT else 'PASS'
    print(f'{result}: {total:,} / {LIMIT:,} bytes; {LIMIT-total:+,} bytes headroom; skipped links/reparse={skipped}; scan errors={errors}')
    if not errors and WARN <= total <= LIMIT:
        print('WARNING: over 90% of project storage budget; clean before generating large outputs.')
    return 2 if errors else 1 if total > LIMIT else 0


if __name__ == '__main__':
    sys.exit(main())
