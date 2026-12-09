"""Apply a fixes JSON (aliases, planet picks, accepted and new answers) to
scripts/questions/sheet-data/answers.csv, and write the matching sheet edits
(cell updates + appended rows) to scripts/questions/fixes/<name>.sheet.json so
the Google Sheet can be updated the same way.

Usage: python3 scripts/questions/fixes/apply.py scripts/questions/fixes/<name>.json
"""
import csv, json, re, statistics, sys, unicodedata

fix_path = sys.argv[1]
fix = json.load(open(fix_path))
note = fix['note']
path = 'scripts/questions/sheet-data/answers.csv'
with open(path, newline='') as f:
    reader = csv.reader(f)
    header = next(reader)
    rows = list(reader)
col = {h: i for i, h in enumerate(header)}
letters = 'ABCDEFGHIJ'
updates = []  # (A1 cell, value)

def find(qid, aid):
    hits = [i for i, r in enumerate(rows) if r[col['Question ID']] == qid and r[col['Answer ID']] == aid]
    if len(hits) != 1:
        raise SystemExit(f'{qid}/{aid}: {len(hits)} rows')
    return hits[0]

def set_cell(i, name, value):
    rows[i][col[name]] = value
    updates.append((f'Answers!{letters[col[name]]}{i + 2}', value))

def add_note(i):
    old = rows[i][col['Notes']]
    if note not in old:
        set_cell(i, 'Notes', f'{old}; {note}' if old else note)

for qid, aid, extra in fix['aliases']:
    i = find(qid, aid)
    have = [a.strip() for a in rows[i][col['Aliases']].split(',') if a.strip()]
    low = {a.lower() for a in have} | {rows[i][col['Answer']].lower()}
    have += [a for a in extra if a.lower() not in low]
    set_cell(i, 'Aliases', ', '.join(have))
    add_note(i)

for qid, aid, planet in fix['rarity']:
    i = find(qid, aid)
    set_cell(i, 'Rarity', planet)
    add_note(i)

def slug(s):
    s = unicodedata.normalize('NFKD', s).encode('ascii', 'ignore').decode().lower()
    return re.sub(r'[^a-z0-9]+', '-', s).strip('-')

prompts = {}
for r in rows:
    prompts.setdefault(r[col['Question ID']], r[col['Prompt']])
appended = []

def append(qid, answer, aliases, rarity, popularity, notes, aid):
    if qid not in prompts:
        raise SystemExit(f'no question {qid}')
    ids = {r[col['Answer ID']] for r in rows if r[col['Question ID']] == qid}
    names = {r[col['Answer']].lower() for r in rows if r[col['Question ID']] == qid}
    if aid in ids or answer.lower() in names:
        raise SystemExit(f'{qid}: {answer} already there')
    row = [''] * len(header)
    row[col['Question ID']] = qid
    row[col['Prompt']] = prompts[qid]
    row[col['Answer']] = answer
    row[col['Aliases']] = aliases
    row[col['Rarity']] = rarity
    row[col['Popularity (data)']] = str(popularity)
    row[col['Notes']] = notes
    row[col['Answer ID']] = aid
    rows.append(row)
    appended.append(row)

for qid, answer, aliases, planet, aid in fix['accepted']:
    # Accepted on the dashboard: keep the owner's planet and the answer id that holds the counts.
    pops = [int(r[col['Popularity (data)']] or 0) for r in rows if r[col['Question ID']] == qid]
    append(qid, answer, aliases, planet, int(statistics.median(pops)), f'Accepted on the dashboard (Dec 8-9); {note}', aid)

for qid, answer, aliases, planet in fix['new']:
    band = [int(r[col['Popularity (data)']] or 0) for r in rows
            if r[col['Question ID']] == qid and r[col['Est. planet']] == planet and r[col['Rarity']] != 'Pluto']
    if not band:
        raise SystemExit(f'{qid}: no {planet} answers to copy popularity from')
    append(qid, answer, aliases, '', int(statistics.median(band)), f'Claude estimate ({note})', slug(answer))

with open(path, 'w', newline='') as f:
    w = csv.writer(f, lineterminator='\n')
    w.writerow(header)
    w.writerows(rows)
out = fix_path.replace('.json', '.sheet.json')
json.dump({'updates': updates, 'append': appended}, open(out, 'w'), indent=1, ensure_ascii=False)
print(f'{len(updates)} cell updates, {len(appended)} new rows -> {out}')
