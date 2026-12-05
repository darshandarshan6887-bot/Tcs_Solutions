#!/usr/bin/env python3
"""Build the Notes section from the .docx files in notes/.

    python3 tools/build_notes.py [folder-with-docx]

Writes pages/n-*.html, assets/notes/<id>/ (pictures), updates manifest.json and
search-index.json. Needs: pip install lxml pillow
"""
import html, os, re, shutil, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from docx_to_html import Doc, plain
import _site as S

SRC = sys.argv[1] if len(sys.argv) > 1 else os.path.join(S.ROOT, 'notes')
# id, docx name, title, description, tags, colour
NOTES = [
 ('n-counting', 'Discrete_Mathematics_Counting_Notes', 'Counting and Pigeonhole',
  'Product, sum and division rules, inclusion–exclusion, circular seating, Ramsey numbers, pigeonhole', ['Counting'], '#e0556b'),
 ('n-binomial', 'Discrete_Mathematics_Notes', 'Permutations, Binomials and Recurrences',
  'Arrangements, combinations, binomial identities, Catalan, Fibonacci, recurrences, generating functions',
  ['Counting', 'Generating functions & recurrences'], '#2f7de1'),
 ('n-logic-relations', 'TCS_Typed_Study_Notes', 'Logic, Induction, Relations and Automata',
  'Merged notebooks: logic, proofs, induction, relations, then automata', ['Logic & proofs', 'Induction & recursion', 'Relations', 'Automata & languages'], '#14a07d'),
 ('n-automata', 'Automata_Regular_Languages_Notes', 'Automata and Regular Languages',
  'Strings, DFA design, Myhill–Nerode counting, minimum-state formulas', ['Automata & languages'], '#e59a0b'),
 ('n-nfa-regex', 'TCS_Notes_Clean', 'NFAs, Closure and Regular Expressions',
  'DFA operations, NFAs, subset construction, closure properties, regular expressions', ['Automata & languages'], '#8b5cf6'),
 ('n-conversions', 'TCS_Notes_Part3_Clean', 'Converting Between Automata and Regex',
  'Regex to NFA, GNFA, state elimination, Arden, ε-NFA to DFA', ['Automata & languages'], '#0ea5b7'),
 ('n-minimize-cfg', 'TCS_Notes_Typed', 'Minimisation, Pumping Lemma and CFGs',
  'DFA minimisation, pumping lemma, grammars, parse trees, ambiguity, Chomsky normal form', ['Automata & languages', 'Grammars, PDAs & TMs'], '#e0556b'),
 ('n-pda-tm', 'Theory_of_Computation_Notes', 'PDAs, Turing Machines and Decidability',
  'Pushdown automata, Turing machines, variants, decidability of DFA problems', ['Grammars, PDAs & TMs'], '#2f7de1'),
 ('n-decidability', 'TCS_Notes_Part4_Clean', 'Decidability and Complexity: P and NP',
  'Decidable problems for DFAs and CFGs, EQ_CFG undecidable, time and space, P, NP, verifiers, CLIQUE', ['Grammars, PDAs & TMs'], '#14a07d'),
]

HEAD = '''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Caveat:wght@700&family=Patrick+Hand&display=swap" rel="stylesheet">
<link rel="stylesheet" href="../assets/ref.css">
<title>%(title)s – COMP202 Notes</title>
</head>
<body>
<header class="nhead">
<div class="kicker">Notes</div>
<h1>%(title)s</h1>
<p class="sub">%(desc)s</p>
<a class="dl" href="../notes/%(docx)s.docx" download>Download the original Word file</a>
<div class="key" aria-label="Colour key"><span class="k-good">green = corrected</span><span class="k-blue">blue = filled in from context</span><span class="k-amber">amber box = double-check</span><span class="k-teal">shaded box = definition or formula</span></div>
</header>
<div class="nwrap">
<details class="toc" open><summary>Contents</summary>
%(toc)s
</details>
<article class="doc">
'''
TAIL = '''
</article>
</div>
<script src="../assets/ref.js"></script>
</body>
</html>
'''

# Website version: the crossed-out text from the handwritten notes is left out, and so are the
# review-log sections that explain the red/green marking. Corrected text stays.
DROP_TITLES = (r'^(how to read this document|review checklist|22 review log|review log|'
               r'[a-c]\. (corrections|reconstructed)|corrections \(red|reconstructed( gaps|/ gaps)|'
               r'flagged|diagrams rebuilt|appendix [a-z] ·)')
DROP_BLOCKS = r'strikethrough|struck|original wrong statement|wrong text is shown|colou?r key'

# Editorial markers added while the handwriting was typed up: review flags ("CHECK ...", "UNCLEAR ...")
# and the red-cross / green-tick labels. The website keeps only the corrected content.
DROP_STARTS = (r'(check\b|⚠|note\s*—|gap in notes|unclear|correction\s*—|reading uncertainty|'
               r'partially cut off|label hard|handwritten notes, typed|you left the subject|\d+\.\s+review log)')
LABEL_ONLY = re.compile(r'[✗✘]\s*(as written in (the )?notes|in the notes|original( text)?)?\s*:?', re.I)

def clean_markup(h):
    def para(m):
        t = plain(m.group(0))
        if re.search(r'is a slip for|contradicts .undirected', t): return ''     # remarks about a slip of the pen
        if t.startswith('⚠'): return ''                              # reviewer remarks about the handwriting
        if LABEL_ONLY.fullmatch(t) or re.fullmatch(r'(as written in (the )?notes|in the notes|original( text)?)\s*:?', t, re.I): return ''                       # red-cross label whose text was struck out
        if re.match(r'(corrected|original|as written)( text| version| in (the )?notes)?\s*:?\s*$', t, re.I): return ''
        if re.match(r'corrected\s*:', t, re.I):                    # "Corrected: ..." label in front of the right version
            return re.sub(r'Corrected\s*:\s*', '', m.group(0), count=1, flags=re.I)
        if re.match(r'checked\s*:', t, re.I):                       # "Checked: ..." review stamp, dropped
            return ''
        if t.startswith('✓'):                                       # green-tick label in front of the corrected text
            return re.sub(r'✓\s*(?:Corrected(?: text| version)?\s*:?\s*)?', '', m.group(0), count=1)
        return m.group(0)
    return re.sub(r'<p\b[^>]*>.*?</p>', para, h, flags=re.S)

def toc_html(toc):
    items = [(l, i, t) for (l, i, t) in toc if l <= 2]
    out, open_sub = ['<ol>'], False
    for l, i, t in items:
        link = '<a href="#%s">%s</a>' % (i, html.escape(t))
        if l == 1:
            if open_sub: out.append('</ul></li>'); open_sub = False
            elif len(out) > 1: out.append('</li>')
            out.append('<li>' + link)
        else:
            if len(out) == 1: out.append('<li>' + link); continue
            if not open_sub: out.append('<ul>'); open_sub = True
            out.append('<li>%s</li>' % link)
    if open_sub: out.append('</ul>')
    if len(out) > 1: out.append('</li>')
    out.append('</ol>')
    return '\n'.join(out)

def optimise(folder):
    try: from PIL import Image
    except ImportError: return
    for n in os.listdir(folder):
        p = os.path.join(folder, n)
        try:
            im = Image.open(p)
            if im.width > 1500:
                im = im.resize((1500, int(im.height * 1500 / im.width)), Image.LANCZOS)
            if n.lower().endswith('.png'):
                # diagrams use few colours: a 256-colour palette is visually identical and ~3x smaller
                q = im.convert('RGB').quantize(256, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
                q.save(p, optimize=True)
            else:
                im.save(p, quality=85, optimize=True)
        except Exception as e:
            print('  could not optimise', n, e)

def main():
    os.makedirs(os.path.join(S.ROOT, 'notes'), exist_ok=True)
    entries, rows, ids = [], [], []
    for order, (nid, fname, title, desc, tags, color) in enumerate(NOTES, 1):
        src = os.path.join(SRC, fname + '.docx')
        if not os.path.exists(src): print('missing', src); continue
        dst_docx = os.path.join(S.ROOT, 'notes', fname + '.docx')
        if os.path.abspath(src) != os.path.abspath(dst_docx): shutil.copy(src, dst_docx)
        img_dir = os.path.join(S.ROOT, 'assets', 'notes', nid)
        shutil.rmtree(img_dir, ignore_errors=True)
        d = Doc(src, img_dir, '../assets/notes/' + nid, drop_strike=True)
        body = d.convert(DROP_TITLES, DROP_BLOCKS, DROP_STARTS, clean_markup)
        if d.images: optimise(img_dir)
        page = HEAD % dict(title=html.escape(title), desc=html.escape(desc), docx=fname, toc=toc_html(d.toc)) + body + TAIL
        rel = 'pages/%s.html' % nid
        open(os.path.join(S.ROOT, rel), 'w', encoding='utf-8').write(page)
        entries.append({'id': nid, 'title': title, 'file': rel, 'group': 'notes', 'order': order, 'color': color,
                        'topic': desc, 'tags': tags})
        rows += S.static_items(nid, rel); ids.append(nid)
        print('%-18s %3d sections %3d images %6.0f KB' % (nid, len(d.sections), len(d.images), len(page) / 1024))
    m = S.load_manifest()
    S.upsert_group(m, {'id': 'notes', 'title': 'Notes', 'single': 'Note', 'desc': 'Your typed and corrected study notes',
                       'color': '#0ea5b7', 'order': 6})
    S.upsert_pages(m, 'notes', entries)
    S.save_manifest(m)
    S.update_index(rows, set(ids))
    print('indexed', len(rows), 'note sections')

if __name__ == '__main__':
    main()
