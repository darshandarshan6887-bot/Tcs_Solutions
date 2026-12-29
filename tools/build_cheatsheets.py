#!/usr/bin/env python3
"""Build the chapter cheat sheets (pages/cs-*.html) from cheatsheet_data.py.

    python3 tools/build_cheatsheets.py            # build pages, manifest, search index
    python3 tools/build_cheatsheets.py --report   # only print the importance table

Importance is measured from your own papers: every entry has a few keywords, and the script counts
the past questions (tutorials, quizzes, exams) whose text matches. Tiers:
  Must know     named in the instructor's "do not skip" list, OR asked in 4+ exam/major-quiz questions,
                OR asked in 15+ questions overall
  Good to know  asked at least once, or listed as an "extra" topic
  Rarely asked  not found in any past question
Re-run after you add pages and rebuild search-index.json, so the counts stay current.
"""
import html, json, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _site as S
from cheatsheet_data import CHAPTERS

EM_MIN, ALL_MIN = 4, 15
LABEL = {1: 'Must know', 2: 'Good to know', 3: 'Rarely asked'}

def is_em(page):   # exam papers and major quizzes
    return page.startswith('exam') or page.startswith('major')

def load_questions():
    rows = json.load(open(S.INDEX, encoding='utf-8'))['items']
    return [r for r in rows if not (r['p'].startswith('n-') or r['p'].startswith('cs-'))]

def analyse(entry, rows):
    rx = [re.compile(k, re.I) for k in entry.get('kw', [])]
    hits = [r for r in rows if any(x.search(r['t']) for x in rx)]
    em = sum(1 for r in hits if is_em(r['p']))
    tier = 1 if (entry.get('key') is True or em >= EM_MIN or len(hits) >= ALL_MIN) else (2 if hits else 3)
    if entry.get('key') == 'x': tier = min(tier, 2)
    return hits, em, tier

def pick_links(hits, titles, n=3):
    order = sorted(hits, key=lambda r: (not is_em(r['p']), r['p'], r['s']))
    seen_pages, out = set(), []
    for r in order:                       # one link per page first, so the examples are varied
        if r['p'] in seen_pages: continue
        seen_pages.add(r['p']); out.append(r)
        if len(out) == n: break
    return out

def esc(t): return html.escape(t, quote=True)

HEAD = '''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Caveat:wght@700&family=Patrick+Hand&display=swap" rel="stylesheet">
<link rel="stylesheet" href="../assets/ref.css">
<title>%(title)s – COMP202 cheat sheet</title>
<style>:root{--acc:%(color)s}</style>
</head>
<body>
<main>
<h1>%(title)s</h1>
<p class="sub">%(desc)s</p>
%(nav)s
<div class="bar">
<input id="flt" type="search" placeholder="Filter this sheet, e.g. %(example)s…" aria-label="Filter formulas" autocomplete="off">
<button class="tier-btn" type="button" data-max="1" aria-pressed="false">Must know (%(n1)d)</button>
<button class="tier-btn" type="button" data-max="2" aria-pressed="false">+ Good to know (%(n12)d)</button>
<button class="tier-btn" type="button" data-max="3" aria-pressed="true">All (%(n)d)</button>
</div>
<p class="legend-t"><span><span class="pill t1">Must know</span> on your instructor’s “do not skip” list, or asked often in exams and quizzes</span><span><span class="pill t2">Good to know</span> asked at least once</span><span><span class="pill t3">Rarely asked</span> not in any past paper</span></p>
<p id="none" class="hide">No formula matches. Try a shorter word.</p>
'''
TAIL = '''<p class="src">Importance is counted from your tutorials, quizzes and exam papers on this site. “Added” marks topics that are not in your handwritten notes and come from the standard textbook.</p>
</main>
<script src="../assets/ref.js"></script>
</body>
</html>
'''

def main():
    report = '--report' in sys.argv
    rows = load_questions()
    man = S.load_manifest()
    titles = {p['id']: p['title'] for p in man['pages']}
    ntitles = {'n-counting': 'Counting and Pigeonhole'}
    entries, idx_rows, ids = [], [], []
    totals = {1: 0, 2: 0, 3: 0}
    for order, ch in enumerate(CHAPTERS, 1):
        cards, counts = [], {1: 0, 2: 0, 3: 0}
        for e in ch['entries']:
            hits, em, tier = analyse(e, rows)
            counts[tier] += 1; totals[tier] += 1
            if report:
                print('%-14s %-18s EM=%2d all=%3d  tier %d%s' % (ch['id'], e['id'], em, len(hits), tier, '  (key)' if e.get('key') else ''))
            links = pick_links(hits, titles)
            seen = ''
            if hits:
                seen = '<p class="seen">Asked in %d past question%s%s. ' % (len(hits), '' if len(hits) == 1 else 's',
                        ' (%d in exams or major quizzes)' % em if em else '')
                seen += ''.join('<a target="_top" href="../viewer.html?page=%s#%s">%s %s</a>' % (r['p'], r['s'], esc(titles.get(r['p'], r['p'])), esc(r['h'] if len(r['h']) <= 44 else r['h'][:43] + '…')) for r in links)
                seen += '</p>'
            elif tier == 3:
                seen = '<p class="seen">Not found in any past question.</p>'
            badges = '<span class="pill t%d">%s</span>' % (tier, LABEL[tier])
            if e.get('added'): badges += ' <span class="pill t3" title="Not in your handwritten notes">Added</span>'
            cards.append((e, tier, '<div class="f t%d" id="%s" data-tier="%d" data-idx="%s"><h3>%s %s</h3><div class="body">%s</div>%s</div>' % (
                tier, e['id'], tier, esc(e['t']), esc(e['t']), badges, e['h'], seen)))
        n = len(cards)
        nav = '<nav class="chapnav" aria-label="Cheat sheets">%s</nav>' % ''.join(
            '<a target="_top" href="../viewer.html?page=%s"%s>%s</a>' % (c['id'], ' aria-current="page"' if c['id'] == ch['id'] else '', esc(c['short'])) for c in CHAPTERS)
        body = HEAD % dict(title=esc(ch['title']), desc=esc(ch['desc']), color=ch['color'], nav=nav, n=n,
                           n1=counts[1], n12=counts[1] + counts[2], example=esc(ch['entries'][0]['t'].split(' ')[0].lower()))
        body += '\n'.join(c[2] for c in cards) + '\n'
        body += '<section class="mistakes"><h2>Common mistakes</h2><ul>%s</ul></section>\n' % ''.join('<li>%s</li>' % m for m in ch['mistakes'])
        if ch.get('notes'):
            body += '<p class="src">Read the notes: %s</p>\n' % ' · '.join(
                '<a target="_top" href="../viewer.html?page=%s">%s</a>' % (p, esc(t)) for p, t in ch['notes'])
        body += TAIL
        rel = 'pages/%s.html' % ch['id']
        if not report:
            open(os.path.join(S.ROOT, rel), 'w', encoding='utf-8').write(body)
            idx_rows += S.static_items(ch['id'], rel); ids.append(ch['id'])
        entries.append({'id': ch['id'], 'title': ch['title'], 'file': rel, 'group': 'ref', 'order': order + 1, 'color': ch['color'],
                        'topic': '%s · %d must know, %d in total' % (ch['desc'], counts[1], n), 'tags': [ch['tag']]})
        print('%-14s %3d entries: %2d must know, %2d good to know, %2d rarely asked' % (ch['id'], n, counts[1], counts[2], counts[3]))
    print('TOTAL', totals)
    if report: return
    m = S.load_manifest()
    old = [p for p in m['pages'] if p['id'] in ('cheatsheet', 'exam-cheatsheet')]
    for p in old:
        p['title'] = 'All formulas on one page'; p['order'] = 1; p['topic'] = 'Every chapter on a single printable sheet'
    m['pages'] = [p for p in m['pages'] if p.get('group') != 'ref'] + old + entries
    S.upsert_group(m, {'id': 'ref', 'title': 'Cheat Sheets', 'single': 'Cheat sheet',
                       'desc': 'Chapter-wise formulas, ranked by exam importance', 'color': '#8b5cf6', 'order': 5})
    S.save_manifest(m)
    S.update_index(idx_rows, set(ids))
    print('indexed', len(idx_rows), 'cheat sheet entries')

if __name__ == '__main__':
    main()
