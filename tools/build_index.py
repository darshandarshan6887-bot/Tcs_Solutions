#!/usr/bin/env python3
"""Build search-index.json (question-level search) and add "qcount" to manifest.json.

Run this after you add, remove or edit solution pages:

    pip install playwright
    playwright install chromium
    python3 tools/build_index.py

It opens every page listed in manifest.json in a headless browser (the pages draw
their questions with JavaScript, so plain text parsing would miss them), reads each
question section, and writes:
  - search-index.json   one entry per question
  - manifest.json       each page gets "qcount" (number of questions) for progress bars
"""
import asyncio, json, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
QSEL = '.q,.qs,.qb,.qt,.qbox,.question'
MAX_TEXT = 1800   # characters of searchable text kept per question
MAX_Q = 320       # characters of the question statement shown in results

JS = """(args) => {
  const [QSEL, MAX_TEXT, MAX_Q] = args;
  const clean = t => (t || '').replace(/\\s+/g, ' ').trim();
  return [...document.querySelectorAll('section')].filter(s => s.id && s.querySelector(QSEL)).map(s => {
    const h = s.querySelector('h2,h3');
    const q = s.querySelector(QSEL);
    return { s: s.id, h: clean(h && h.textContent) || s.id,
             q: clean(q.textContent).replace(/^Question:\\s*/i, '').slice(0, MAX_Q),
             t: clean(s.textContent).slice(0, MAX_TEXT) };
  });
}"""

async def main():
    from playwright.async_api import async_playwright   # imported here so the other build scripts work without it
    manifest_path = os.path.join(ROOT, 'manifest.json')
    manifest = json.load(open(manifest_path, encoding='utf-8'))
    items, problems = [], []
    async with async_playwright() as p:
        browser = await p.chromium.launch()
        page = await browser.new_page()
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        for entry in manifest['pages']:
            if entry.get('group') in ('ref', 'notes'):   # cheat sheets and notes have no questions (tools/build_cheatsheets.py and build_notes.py index them)
                continue
            path = os.path.join(ROOT, entry['file'])
            if not os.path.exists(path):
                problems.append(f"missing file: {entry['file']}")
                continue
            errors.clear()
            await page.goto('file://' + path)
            await page.wait_for_timeout(300)
            rows = await page.evaluate(JS, [QSEL, MAX_TEXT, MAX_Q])
            if errors:
                problems.append(f"{entry['id']}: JavaScript error: {errors[0]}")
            if not rows:
                problems.append(f"{entry['id']}: no question sections found")
            entry['qcount'] = len(rows)
            for r in rows:
                items.append({'p': entry['id'], **r})
        await browser.close()

    json.dump(manifest, open(manifest_path, 'w', encoding='utf-8'), indent=2, ensure_ascii=False)
    open(manifest_path, 'a').write('\n')
    # keep the cheat-sheet and notes sections searchable (they are plain HTML, no browser needed)
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    import _site
    for entry in manifest['pages']:
        if entry.get('group') in ('ref', 'notes') and os.path.exists(os.path.join(ROOT, entry['file'])):
            items += _site.static_items(entry['id'], entry['file'])
    out = os.path.join(ROOT, 'search-index.json')
    json.dump({'v': 1, 'items': items}, open(out, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print(f"{len(items)} questions from {len(manifest['pages'])} pages -> search-index.json ({os.path.getsize(out)//1024} KB)")
    for pr in problems:
        print('WARNING:', pr)
    return 1 if problems else 0

if __name__ == '__main__':
    sys.exit(asyncio.run(main()))
