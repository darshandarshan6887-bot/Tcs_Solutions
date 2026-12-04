"""Helpers shared by the build scripts (manifest + static search index)."""
import json, os, re, html
from lxml import html as LH

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MANIFEST = os.path.join(ROOT, 'manifest.json')
INDEX = os.path.join(ROOT, 'search-index.json')

def load_manifest():
    return json.load(open(MANIFEST, encoding='utf-8'))
def save_manifest(m):
    with open(MANIFEST, 'w', encoding='utf-8') as f:
        json.dump(m, f, ensure_ascii=False, indent=1); f.write('\n')

def upsert_group(m, g):
    for i, x in enumerate(m['groups']):
        if x['id'] == g['id']: m['groups'][i] = g; return
    m['groups'].append(g)

def upsert_pages(m, group_id, entries):
    """Replace every page of `group_id` with `entries` (keeps pages of other groups)."""
    m['pages'] = [p for p in m['pages'] if p.get('group') != group_id] + entries

def static_items(page_id, file_path):
    """Search-index rows for a static page: every element with data-idx is one searchable unit."""
    doc = LH.fromstring(open(os.path.join(ROOT, file_path), encoding='utf-8').read())
    rows = []
    for el in doc.xpath('//*[@data-idx]'):
        eid = el.get('id')
        if not eid: continue
        text = re.sub(r'\s+', ' ', el.text_content()).strip()
        head = el.get('data-idx')
        body = text[len(head):].strip() if text.startswith(head) else text
        rows.append({'p': page_id, 's': eid, 'h': head, 'q': (el.get('data-q') or body)[:300], 't': text[:1800]})
    return rows

def update_index(page_rows, group_page_ids):
    idx = json.load(open(INDEX, encoding='utf-8'))
    idx['items'] = [r for r in idx['items'] if r['p'] not in group_page_ids] + page_rows
    with open(INDEX, 'w', encoding='utf-8') as f:
        json.dump(idx, f, ensure_ascii=False, separators=(',', ':'))
