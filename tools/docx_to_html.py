#!/usr/bin/env python3
"""Small, dependency-light .docx -> HTML converter used for the Notes section.

It keeps what matters for these notes: headings, lists, tables, shaded call-out
boxes, text colours (red = error, green = correction, blue = reconstructed),
strike-through, sub/superscripts and pictures. Needs only `lxml`.
"""
import html, os, re, zipfile
from lxml import etree

NS = {'w': 'http://schemas.openxmlformats.org/wordprocessingml/2006/main',
      'r': 'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
      'a': 'http://schemas.openxmlformats.org/drawingml/2006/main',
      'wp': 'http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing',
      'rel': 'http://schemas.openxmlformats.org/package/2006/relationships'}
def q(t):
    p, n = t.split(':'); return '{%s}%s' % (NS[p], n)
def val(el, default=None):
    return default if el is None else el.get(q('w:val'), default)
def on(el):                      # <w:b/> style toggles
    return el is not None and val(el, 'true') not in ('0', 'false', 'off')
def lum(hexc):
    r, g, b = (int(hexc[i:i + 2], 16) for i in (0, 2, 4)); return (0.299 * r + 0.587 * g + 0.114 * b) / 255
def clean_color(c, allow_white=False):
    if not c or c.lower() in ('auto', 'none') or not re.fullmatch(r'[0-9a-fA-F]{6}', c): return None
    c = c.lower()
    if c == 'ffffff' and not allow_white: return None
    return c
def plain(htm):
    return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', htm))).strip()
def slug(t):
    s = re.sub(r'[^a-z0-9]+', '-', plain(t).lower()).strip('-')[:40]
    return s or 'sec'

class Doc:
    def __init__(self, path, img_dir, img_url, drop_strike=False):
        self.drop_strike = drop_strike
        self.z = zipfile.ZipFile(path)
        self.img_dir, self.img_url = img_dir, img_url
        self.styles = self._styles(); self.numfmt = self._numbering(); self.rels = self._rels()
        self.counters = {}; self.ids = {}; self.sections = []; self.toc = []; self.images = []
        self.cur = None

    # ----- package parts -----
    def _xml(self, name):
        try: return etree.fromstring(self.z.read(name))
        except KeyError: return None
    def _rpr(self, rpr):
        d = {}
        if rpr is None: return d
        for k, tag in (('b', 'w:b'), ('i', 'w:i'), ('strike', 'w:strike')):
            e = rpr.find(q(tag))
            if e is not None: d[k] = on(e)
        va = val(rpr.find(q('w:vertAlign')))
        if va in ('superscript', 'subscript'): d['va'] = va
        c = clean_color(val(rpr.find(q('w:color'))))
        if rpr.find(q('w:color')) is not None: d['color'] = c
        f = rpr.find(q('w:rFonts'))
        if f is not None and re.search(r'consolas|courier|mono|menlo', (f.get(q('w:ascii')) or '').lower()): d['mono'] = True
        return d
    def _styles(self):
        root = self._xml('word/styles.xml'); out = {}
        if root is None: return out
        for s in root.findall(q('w:style')):
            b = s.find(q('w:basedOn'))
            nm = s.find(q('w:name'))
            out[s.get(q('w:styleId'))] = {'based': val(b), 'name': (val(nm) or '').lower(), 'rpr': self._rpr(s.find(q('w:rPr')))}
        return out
    def style_rpr(self, sid):
        d, chain = {}, []
        while sid and sid in self.styles and sid not in chain:
            chain.append(sid); sid = self.styles[sid]['based']
        for s in reversed(chain): d.update(self.styles[s]['rpr'])
        return d
    def _numbering(self):
        root = self._xml('word/numbering.xml'); out = {}
        if root is None: return out
        absn = {}
        for a in root.findall(q('w:abstractNum')):
            absn[a.get(q('w:abstractNumId'))] = {l.get(q('w:ilvl')): val(l.find(q('w:numFmt')), 'bullet') for l in a.findall(q('w:lvl'))}
        for n in root.findall(q('w:num')):
            out[n.get(q('w:numId'))] = absn.get(val(n.find(q('w:abstractNumId'))), {})
        return out
    def _rels(self):
        root = self._xml('word/_rels/document.xml.rels'); out = {}
        if root is not None:
            for r in root: out[r.get('Id')] = r.get('Target')
        return out

    # ----- images -----
    def image(self, drawing):
        blip = drawing.find('.//' + q('a:blip'))
        if blip is None: return ''
        target = self.rels.get(blip.get(q('r:embed')))
        if not target: return ''
        src = 'word/' + target.lstrip('/') if not target.startswith('word/') else target
        name = 'image%d%s' % (len(self.images) + 1, os.path.splitext(target)[1].lower() or '.png')
        os.makedirs(self.img_dir, exist_ok=True)
        with open(os.path.join(self.img_dir, name), 'wb') as f: f.write(self.z.read(src))
        self.images.append(name)
        ext = drawing.find('.//' + q('wp:extent')); dp = drawing.find('.//' + q('wp:docPr'))
        w = int(int(ext.get('cx')) / 9525) if ext is not None else 0
        alt = html.escape((dp.get('descr') or dp.get('title') or '') if dp is not None else '', quote=True)
        wa = ' width="%d"' % w if w else ''
        return '<img src="%s/%s" alt="%s"%s loading="lazy">' % (self.img_url, name, alt, wa)

    # ----- inline -----
    def runs(self, p, ctx, heading=False):
        segs = []
        def add(key, inner):
            if segs and segs[-1][0] == key and key is not None: segs[-1][1] += inner
            else: segs.append([key, inner])
        def walk(node):
            for ch in node:
                if ch.tag == q('w:r'): run(ch)
                elif ch.tag in (q('w:ins'), q('w:hyperlink'), q('w:smartTag'), q('w:sdt'), q('w:sdtContent')): walk(ch)
        def run(r):
            rp = self.style_rpr(val(r.find(q('w:rPr') + '/' + q('w:rStyle'))))
            rp.update(self._rpr(r.find(q('w:rPr'))))
            col = None if heading else rp.get('color')
            if col and not ctx.get('bg') and max(int(col[i:i + 2], 16) for i in (0, 2, 4)) - min(int(col[i:i + 2], 16) for i in (0, 2, 4)) < 28: col = None
            if self.drop_strike and rp.get('strike'): return      # crossed-out text from the handwritten notes
            key = (bool(rp.get('b')) and not heading, bool(rp.get('i')), bool(rp.get('strike')), rp.get('va'), col, bool(rp.get('mono')))
            for ch in r:
                if ch.tag == q('w:t'): add(key, html.escape(ch.text or '', quote=False))
                elif ch.tag == q('w:tab'): add(key, '&emsp;')
                elif ch.tag == q('w:noBreakHyphen'): add(key, '&#8209;')
                elif ch.tag == q('w:br') and ch.get(q('w:type')) != 'page': add(key, '<br>')
                elif ch.tag == q('w:drawing'): add(None, self.image(ch))
        walk(p)
        out = []
        for key, inner in segs:
            if key is None:
                out.append(inner); continue
            b, i, s, va, col, mono = key
            if mono: inner = '<code>%s</code>' % inner
            if va: t = 'sup' if va == 'superscript' else 'sub'; inner = '<%s>%s</%s>' % (t, inner, t)
            if s: inner = '<del>%s</del>' % inner
            if i: inner = '<em>%s</em>' % inner
            if b: inner = '<strong>%s</strong>' % inner
            if col: inner = '<span class="tc" style="--c:#%s">%s</span>' % (col, inner)
            out.append(inner)
        return ''.join(out)

    # ----- blocks -----
    def heading_html(self, level, inner):
        text = plain(inner)
        sid = slug(text); n = self.ids.get(sid, 0); self.ids[sid] = n + 1
        if n: sid = '%s-%d' % (sid, n + 1)
        self.sections.append({'id': sid, 'h': text, 'level': level, 'html': [], 'text': []})
        self.toc.append((level, sid, text))
        return sid

    def blocks(self, elems, ctx):
        out, stack = [], []   # stack: dict(tag, level)
        def close_to(level):
            while stack and stack[-1]['level'] > level:
                out.append('</li></%s>' % stack.pop()['tag'])
        for el in elems:
            if el.tag == q('w:tbl'):
                close_to(-1); out.append(self.table(el, ctx)); continue
            if el.tag != q('w:p'): continue
            ppr = el.find(q('w:pPr')); sid = val(ppr.find(q('w:pStyle'))) if ppr is not None and ppr.find(q('w:pStyle')) is not None else ''
            sname = self.styles.get(sid, {}).get('name', '') or (sid or '').lower()
            m = re.fullmatch(r'heading ?([1-6])', sname)
            if sname == 'title': sid = 'Title'
            numpr = ppr.find(q('w:numPr')) if ppr is not None else None
            if m and not ctx.get('cell'):
                close_to(-1)
                lvl = int(m.group(1)); inner = self.runs(el, ctx, heading=True)
                if not plain(inner): continue
                hid = self.heading_html(lvl, inner); tag = 'h%d' % min(lvl + 1, 4)
                chunk = '<%s>%s</%s>' % (tag, inner, tag)
                out.append(('\0SEC', hid, lvl, chunk, plain(inner))); continue
            inner = self.runs(el, ctx)
            if not plain(inner) and '<img' not in inner: continue
            style = []
            jc = val(ppr.find(q('w:jc'))) if ppr is not None and ppr.find(q('w:jc')) is not None else None
            if jc in ('center', 'right'): style.append('text-align:' + jc)
            shde = ppr.find(q('w:shd')) if ppr is not None else None
            shd = clean_color(shde.get(q('w:fill'))) if shde is not None else None
            cls = []
            if shd: style.append('background:#' + shd + ';padding:.3rem .6rem;border-radius:6px'); cls.append('sh' + (' dk' if lum(shd) < 0.45 else ''))
            if sid == 'Title': cls.append('doc-title')
            if numpr is not None and numpr.find(q('w:numId')) is not None and val(numpr.find(q('w:numId'))) != '0':
                nid = val(numpr.find(q('w:numId'))); lvl = int(val(numpr.find(q('w:ilvl')), '0'))
                fmt = self.numfmt.get(nid, {}).get(str(lvl), 'bullet')
                tag = 'ul' if fmt in ('bullet', 'none') else 'ol'
                close_to(lvl)
                if stack and stack[-1]['level'] == lvl:
                    if stack[-1]['tag'] != tag: out.append('</li></%s>' % stack.pop()['tag'])
                    else: out.append('</li>')
                if not stack or stack[-1]['level'] < lvl:
                    c = self.counters.get((nid, lvl), 0)
                    out.append('<%s%s>' % (tag, ' start="%d"' % (c + 1) if tag == 'ol' and c else '')); stack.append({'tag': tag, 'level': lvl})
                for k in [k for k in self.counters if k[0] == nid and k[1] > lvl]: del self.counters[k]
                self.counters[(nid, lvl)] = self.counters.get((nid, lvl), 0) + 1
                out.append('<li>%s' % inner); continue
            close_to(-1)
            out.append('<p%s%s>%s</p>' % (' class="%s"' % ' '.join(cls) if cls else '', ' style="%s"' % ';'.join(style) if style else '', inner))
        close_to(-1)
        return out

    def table(self, tbl, ctx):
        rows = tbl.findall(q('w:tr'))
        grid = [int(g.get(q('w:w'), 0)) for g in tbl.findall(q('w:tblGrid') + '/' + q('w:gridCol'))]
        cells_all = [tc for r in rows for tc in r.findall(q('w:tc'))]
        if len(rows) == 1 and len(cells_all) == 1:
            return self.callout(cells_all[0], ctx)
        total = sum(grid) or 1
        matrix, active = [], {}
        for ri, r in enumerate(rows):
            row, col = [], 0
            for tc in r.findall(q('w:tc')):
                tcpr = tc.find(q('w:tcPr')); span = int(val(tcpr.find(q('w:gridSpan')), '1')) if tcpr is not None and tcpr.find(q('w:gridSpan')) is not None else 1
                vm = tcpr.find(q('w:vMerge')) if tcpr is not None else None
                if vm is not None and val(vm, 'continue') != 'restart':
                    if col in active: active[col]['rowspan'] += 1
                else:
                    info = {'tc': tc, 'span': span, 'rowspan': 1, 'cols': (col, span)}
                    row.append(info)
                    if vm is not None: active[col] = info
                    else: active.pop(col, None)
                col += span
            matrix.append((r, row))
        out = ['<div class="tw"><table>']
        if grid and len(grid) > 1:
            out.append('<colgroup>' + ''.join('<col style="width:%.1f%%">' % (100.0 * g / total) for g in grid) + '</colgroup>')
        for r, row in matrix:
            hdr = r.find(q('w:trPr') + '/' + q('w:tblHeader')) is not None
            out.append('<tr>')
            for info in row:
                tc = info['tc']; tcpr = tc.find(q('w:tcPr'))
                shd = clean_color(tcpr.find(q('w:shd')).get(q('w:fill'))) if tcpr is not None and tcpr.find(q('w:shd')) is not None else None
                va = val(tcpr.find(q('w:vAlign'))) if tcpr is not None and tcpr.find(q('w:vAlign')) is not None else None
                c2 = dict(ctx, cell=True, bg=shd or ctx.get('bg'))
                inner = ''.join(x if isinstance(x, str) else x[3] for x in self.blocks(list(tc), c2))
                attrs = ''
                if info['span'] > 1: attrs += ' colspan="%d"' % info['span']
                if info['rowspan'] > 1: attrs += ' rowspan="%d"' % info['rowspan']
                st = []
                if shd: st.append('background:#' + shd)
                if va in ('center', 'bottom'): st.append('vertical-align:' + ('middle' if va == 'center' else 'bottom'))
                cls = (' class="sh%s"' % (' dk' if shd and lum(shd) < 0.45 else '')) if shd else ''
                tag = 'th' if hdr else 'td'
                out.append('<%s%s%s%s>%s</%s>' % (tag, attrs, cls, ' style="%s"' % ';'.join(st) if st else '', inner, tag))
            out.append('</tr>')
        out.append('</table></div>')
        return ''.join(out)

    def callout(self, tc, ctx):
        tcpr = tc.find(q('w:tcPr'))
        shd = clean_color(tcpr.find(q('w:shd')).get(q('w:fill'))) if tcpr is not None and tcpr.find(q('w:shd')) is not None else None
        bl = None
        if tcpr is not None:
            for side in ('left', 'start'):
                e = tcpr.find(q('w:tcBorders') + '/' + q('w:' + side))
                if e is not None and val(e) not in (None, 'nil', 'none'): bl = clean_color(e.get(q('w:color'))); break
        c2 = dict(ctx, cell=True, bg=shd or ctx.get('bg'))
        inner = ''.join(x if isinstance(x, str) else x[3] for x in self.blocks(list(tc), c2))
        st = []
        if shd: st.append('--bg-c:#' + shd)
        if bl: st.append('--bl:#' + bl)
        cls = 'callout' + (' sh' + (' dk' if shd and lum(shd) < 0.45 else '') if shd else '')
        return '<div class="%s"%s>%s</div>' % (cls, ' style="%s"' % ';'.join(st) if st else '', inner)

    # ----- whole document -----
    def convert(self, drop_titles=None, drop_blocks=None, drop_starts=None, post=None):
        """drop_titles: regex; sections whose heading matches are left out (with their contents-list entry).
        drop_blocks: regex; paragraphs, tables and boxes whose text matches are left out."""
        body = self._xml('word/document.xml').find(q('w:body'))
        items = self.blocks([e for e in body if e.tag in (q('w:p'), q('w:tbl'))], {})
        # flat sections: each heading starts a new <section id=...>
        parts, open_, skipping, dropped, after_legend = [], False, False, set(), False
        for it in items:
            if isinstance(it, tuple):
                skipping = bool(drop_titles and re.search(drop_titles, it[4], re.I))
                if skipping: dropped.add(it[1]); continue
            elif skipping: continue
            elif it.startswith(('<p', '<div class="tw"', '<div class="callout')):
                if post: it = post(it)
                txt = plain(it)
                if drop_titles and re.fullmatch(r'how to read this document', txt, re.I):    # bold line, not a heading
                    after_legend = True; continue
                if after_legend and it.startswith(('<div class="tw"', '<div class="callout')): continue
                after_legend = False
                if not txt and '<img' not in it: continue
                if drop_blocks and re.search(drop_blocks, txt, re.I): continue
                if drop_starts and re.match(drop_starts, txt, re.I): continue
            if isinstance(it, tuple):
                if open_: parts.append('</section>')
                parts.append('<section id="%s" data-idx="%s">' % (it[1], html.escape(it[4], quote=True)))
                parts.append(it[3]); open_ = True
            else:
                if not open_:
                    parts.append('<section id="intro" data-idx="Introduction">'); open_ = True
                    self.sections.insert(0, {'id': 'intro', 'h': 'Introduction', 'level': 1})
                parts.append(it)
        if open_: parts.append('</section>')
        self.toc = [t for t in self.toc if t[1] not in dropped]
        self.sections = [x for x in self.sections if x['id'] not in dropped]
        return '\n'.join(parts)
