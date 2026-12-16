"""Rebuild public/streets/index.json from public Census TIGER/Line archives (stdlib only)."""
import collections
import io
import json
from pathlib import Path
import re
import struct
from urllib.request import urlopen
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
BASE = 'https://www2.census.gov/geo/tiger/TIGER2025/ADDRFEAT/'
# Eight service cities, neighboring VA counties/cities (including James City and
# York for Williamsburg mailing addresses), and adjacent NC border counties.
COUNTIES = '''51550 51650 51700 51710 51740 51800 51810 51830 51095 51199
51181 51093 51036 51127 51735 51073 51620 51175 37029 37053 37073 37139'''.split()


def records(county):
    stem = f'tl_2025_{county}_addrfeat'
    with urlopen(BASE + stem + '.zip', timeout=60) as response:
        data = response.read()
    with ZipFile(io.BytesIO(data)) as archive, archive.open(stem + '.dbf') as table:
        encoding = archive.read(stem + '.cpg').decode().strip()
        count, header, width = struct.unpack_from('<IHH', table.read(32), 4)
        descriptors = table.read(header - 32)
        fields = {}
        offset = 1  # DBF deletion flag
        for i in range(0, len(descriptors) - 1, 32):
            name = descriptors[i:i+11].rstrip(b'\0').decode('ascii')
            size = descriptors[i+16]
            fields[name] = slice(offset, offset + size)
            offset += size
        if offset != width:
            raise ValueError('Unexpected DBF layout')
        for _ in range(count):
            row = table.read(width)
            if len(row) != width:
                raise ValueError('Truncated DBF')
            if row[:1] != b'*':
                def field(key):
                    return row[fields[key]].strip().decode(encoding)
                for side in 'LR':
                    yield (field('ZIP'+side), field('FULLNAME'), field(side+'FROMHN'),
                           field(side+'TOHN'), field('PARITY'+side))


def compact(sides):
    # Join only uninterrupted runs of identical parity (never bridge a gap).
    groups = collections.defaultdict(list)
    special = set()
    for start, end, parity in sides:
        step = {'O': 2, 'E': 2, 'B': 1}[parity]
        a, b = [re.fullmatch(r'(.*?)([0-9]+)', v).groups() for v in (start, end)]
        lo, hi = sorted([int(a[1]), int(b[1])])
        if a[0] != b[0] or (step == 2 and (lo % 2 != (parity == 'O') or hi % 2 != lo % 2)):
            raise ValueError(f'Unexpected Census interval: {start} {end} {parity}')
        if a[0] or any(v != str(int(v)) for v in (a[1], b[1])):
            # Keep the Census spelling of prefixed or zero-padded endpoints.
            special.add((start, end, step) if int(a[1]) <= int(b[1]) else (end, start, step))
        else:
            groups[(step, lo % step)].append((lo, hi))
    merged = []
    for (step, _), intervals in sorted(groups.items()):
        run = []
        for lo, hi in sorted(intervals):
            if run and lo <= run[-1][1] + step:
                run[-1][1] = max(run[-1][1], hi)
            else:
                run.append([lo, hi, step])
        merged.extend(run)
    return [v for triple in sorted(merged) + sorted(special) for v in triple]


def main():
    coverage = (ROOT/'src/data/coverage.js').read_text(encoding='utf-8')
    zips = set(re.findall(r'"(\d{5})"\s*:', coverage))
    streets = {z: collections.defaultdict(set) for z in sorted(zips)}
    for county in COUNTIES:
        for z, name, start, end, parity in records(county):
            if z in streets and name and start and end:
                streets[z][name].add((start, end, parity))
    if not zips or not all(streets.values()):
        raise ValueError('Missing service ZIPs; check coverage and source counties')
    index = {z: [[name, *compact(sides)] for name, sides in sorted(names.items())]
             for z, names in streets.items()}
    path = ROOT/'public/streets/index.json'
    path.write_bytes((json.dumps(index, ensure_ascii=False, separators=(',', ':'))+'\n').encode())
    print(f'{len(index)} ZIPs; {sum(map(len,index.values()))} ZIP/street pairs; {path.stat().st_size} bytes')


if __name__ == '__main__':
    main()
