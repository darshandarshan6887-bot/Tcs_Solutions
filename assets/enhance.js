/* COMP202 solution pages - shared extras. Plain JS, no libraries.
   Adds to every page that includes it:
   - Practice mode: hides each solution until the student presses "Show solution"
   - "Mark done" tick per question (saved in this browser only) + progress counter
   - "Report a mistake" link per question (opens a prefilled GitHub issue)
   - Follows the dashboard's light/dark choice
   - Opens and highlights the question named in the URL (#q3), used by search results
*/
(function () {
  'use strict';
  if (window.__tcsEnhance) return;
  window.__tcsEnhance = true;

  var REPO = 'darshandarshan6887-bot/Tcs_Solutions';
  var QSEL = '.q,.qs,.qb,.qt,.qbox,.question';
  var page = (location.pathname.split('/').pop() || 'page').replace(/\.html$/i, '');
  var DONE_KEY = 'tcs_done:' + page;
  var MODE_KEY = 'tcs_practice';
  var SAVE_KEY = 'tcs_saved:' + page;
  function readSaved() { try { return JSON.parse(store(true, SAVE_KEY) || '[]'); } catch (e) { return []; } }
  function writeSaved(a) { store(false, SAVE_KEY, JSON.stringify(a)); }

  function store(get, k, v) {
    try { return get ? localStorage.getItem(k) : localStorage.setItem(k, v); } catch (e) { return null; }
  }
  function readDone() { try { return JSON.parse(store(true, DONE_KEY) || '[]'); } catch (e) { return []; } }
  function writeDone(a) { store(false, DONE_KEY, JSON.stringify(a)); }

  /* ---- follow the dashboard theme (same origin, so localStorage is shared) ---- */
  var theme = store(true, 'tcs_theme');
  if (theme === 'dark' || theme === 'light') document.documentElement.setAttribute('data-theme', theme);

  /* ---- styles (use the page's own colour variables when they exist) ---- */
  var css = [
    '.tcs-row{display:flex;flex-wrap:wrap;gap:8px 14px;align-items:center;margin:4px 0 8px;font:600 15px/1.2 system-ui,sans-serif}',
    '.tcs-row label{display:inline-flex;align-items:center;gap:6px;cursor:pointer;min-height:32px}',
    '.tcs-row input{width:18px;height:18px;accent-color:#14a07d}',
    '.tcs-row a{color:var(--mut,#6b6f8a);text-decoration:underline;font-weight:500}',
    '.tcs-solbtn{display:none;margin:8px 0;padding:8px 16px;min-height:44px;border:2px dashed var(--ck,#168a4a);border-radius:10px;',
    'background:var(--paper,#fffef6);color:var(--ink,#1d2b6b);font:700 16px system-ui,sans-serif;cursor:pointer}',
    '.tcs-prac .tcs-solbtn{display:inline-block}',
    '.tcs-prac .tcs-sol:not(.tcs-shown){display:none!important}',
    '.tcs-bar{position:fixed;right:10px;bottom:calc(10px + env(safe-area-inset-bottom,0px));z-index:60;display:flex;flex-wrap:wrap;gap:8px;',
    'justify-content:flex-end;max-width:calc(100% - 20px);font:600 14px system-ui,sans-serif}',
    '.tcs-bar button,.tcs-bar span{padding:8px 14px;min-height:40px;display:inline-flex;align-items:center;border-radius:999px;',
    'border:2px solid #2575fc;background:#fff;color:#1d2b6b;box-shadow:0 2px 8px rgba(0,0,0,.3);font:inherit}',
    '.tcs-bar button{cursor:pointer}',
    '.tcs-bar button[aria-pressed="true"]{background:#2575fc;color:#fff}',
    '.tcs-bar .tcs-reveal{display:none}',
    '.tcs-on .tcs-bar .tcs-reveal{display:inline-flex}',
    '.tcs-hit{outline:4px solid #e59a0b;outline-offset:4px;transition:outline-color 2s}',
    '@media(prefers-color-scheme:dark){:root:not([data-theme="light"]) .tcs-bar button,:root:not([data-theme="light"]) .tcs-bar span{background:#22232f;color:#e6e8ff}',
    ':root:not([data-theme="light"]) .tcs-bar button[aria-pressed="true"]{background:#2575fc;color:#fff}}',
    ':root[data-theme="dark"] .tcs-bar button,:root[data-theme="dark"] .tcs-bar span{background:#22232f;color:#e6e8ff}',
    ':root[data-theme="dark"] .tcs-bar button[aria-pressed="true"]{background:#2575fc;color:#fff}',
    '@media print{.tcs-bar,.tcs-row,.tcs-solbtn{display:none!important}.tcs-prac .tcs-sol:not(.tcs-shown){display:revert!important}}',
    '.tcs-row .tcs-save{font:inherit;color:inherit;background:transparent;border:2px solid currentColor;border-radius:8px;padding:2px 10px;min-height:32px;cursor:pointer}',
    '.tcs-row .tcs-save[aria-pressed="true"]{background:rgba(229,154,11,.35)}',
    'body{padding-bottom:calc(70px + env(safe-area-inset-bottom,0px))}'
  ].join('');

  function el(tag, props, kids) {
    var n = document.createElement(tag);
    Object.keys(props || {}).forEach(function (k) {
      if (k === 'text') n.textContent = props[k];
      else if (k === 'class') n.className = props[k];
      else if (k.slice(0, 2) === 'on') n.addEventListener(k.slice(2), props[k]);
      else n.setAttribute(k, props[k]);
    });
    (kids || []).forEach(function (c) { n.append(c); });
    return n;
  }

  function init() {
    var style = document.createElement('style'); style.textContent = css; document.head.append(style);

    var sections = Array.prototype.slice.call(document.querySelectorAll('section')).filter(function (s) {
      return s.id && s.querySelector(QSEL);
    });
    if (!sections.length) return;
    var sumSecs = Array.prototype.slice.call(document.querySelectorAll('section')).filter(function (s) {
      var h = s.querySelector('h2');
      return h && /summary|final answers/i.test(h.textContent) && sections.indexOf(s) < 0;
    });

    var done = readDone(), saved = readSaved();
    var counter = el('span', { 'aria-live': 'polite' });
    function refresh() {
      var valid = done.filter(function (id) { return sections.some(function (s) { return s.id === id; }); });
      counter.textContent = '✓ ' + valid.length + ' / ' + sections.length + ' done';
    }

    sections.forEach(function (sec) {
      /* every question statement gets its own "Show solution" button; what follows it
         (until the next question) is the solution */
      var qs = Array.prototype.slice.call(sec.querySelectorAll(QSEL)).filter(function (n) {
        var outer = n.parentElement.closest(QSEL);   // skip questions nested inside another question box
        return !(outer && outer !== sec && sec.contains(outer));
      });
      qs.forEach(function (q) {
        var group = [], node = q, stop = false;
        while (node && node !== sec && !stop) {
          for (var x = node.nextElementSibling; x; x = x.nextElementSibling) {
            if (x.matches(QSEL) || x.querySelector(QSEL)) { stop = true; break; }
            x.classList.add('tcs-sol'); group.push(x);
          }
          node = node.parentElement;
        }
        var btn = el('button', { type: 'button', class: 'tcs-solbtn', text: 'Show solution' });
        btn.addEventListener('click', function () {
          var show = !group.length || !group[0].classList.contains('tcs-shown');
          group.forEach(function (g) { g.classList.toggle('tcs-shown', show); });
          btn.textContent = show ? 'Hide solution' : 'Show solution';
        });
        btn._group = group;
        q.after(btn);
      });

      /* done tick + report link */
      var heading = sec.querySelector('h2,h3');
      var title = heading ? heading.textContent.trim() : sec.id;
      var cb = el('input', { type: 'checkbox', 'aria-label': 'Mark ' + title + ' as done' });
      cb.checked = done.indexOf(sec.id) >= 0;
      cb.addEventListener('change', function () {
        done = done.filter(function (id) { return id !== sec.id; });
        if (cb.checked) done.push(sec.id);
        writeDone(done); refresh();
      });
      var issue = 'https://github.com/' + REPO + '/issues/new?title=' +
        encodeURIComponent('[' + page + '] ' + title + ': possible mistake') +
        '&body=' + encodeURIComponent('Page: ' + page + '\nQuestion: ' + title + '\nLink: ' + location.href.split('#')[0] + '#' + sec.id + '\n\nWhat looks wrong?\n');
      var sv = el('button', { type: 'button', class: 'tcs-save', 'aria-label': 'Save ' + title + ' for later' });
      function paintSave() { var on = saved.indexOf(sec.id) >= 0; sv.setAttribute('aria-pressed', on ? 'true' : 'false'); sv.textContent = on ? '\u2605 Saved' : '\u2606 Save'; }
      sv.addEventListener('click', function () {
        var i = saved.indexOf(sec.id); if (i >= 0) saved.splice(i, 1); else saved.push(sec.id);
        writeSaved(saved); paintSave();
      });
      paintSave();
      var row = el('div', { class: 'tcs-row' }, [
        el('label', {}, [cb, document.createTextNode('Mark done')]),
        sv,
        el('a', { href: issue, target: '_blank', rel: 'noopener', text: 'Report a mistake' })
      ]);
      if (heading && heading.parentNode) heading.after(row); else sec.prepend(row);
    });

    /* the summary lists every final answer, so it stays hidden in practice mode too */
    sumSecs.forEach(function (sec) {
      var h = sec.querySelector('h2'), group = [];
      for (var x = h.nextElementSibling; x; x = x.nextElementSibling) { x.classList.add('tcs-sol'); group.push(x); }
      if (!group.length) return;
      var b = el('button', { type: 'button', class: 'tcs-solbtn', text: 'Show all final answers' });
      b._lbl = ['Show all final answers', 'Hide final answers']; b._group = group;
      b.addEventListener('click', function () {
        var on = !group[0].classList.contains('tcs-shown');
        group.forEach(function (g) { g.classList.toggle('tcs-shown', on); });
        b.textContent = b._lbl[on ? 1 : 0];
      });
      h.after(b);
    });

    /* floating bar */
    var root = document.documentElement;
    var practice = store(true, MODE_KEY) !== '0';   /* on unless the student switched it off */
    var toggle = el('button', { type: 'button', 'aria-pressed': 'false' });
    var reveal = el('button', { type: 'button', class: 'tcs-reveal', text: 'Reveal all' });
    function setLabels() {
      Array.prototype.forEach.call(document.querySelectorAll('.tcs-solbtn'), function (b) {
        var on = b._group.length && b._group[0].classList.contains('tcs-shown');
        b.textContent = b._lbl ? b._lbl[on ? 1 : 0] : (on ? 'Hide solution' : 'Show solution');
      });
    }
    function showAll(scope, on) {
      Array.prototype.forEach.call(scope.querySelectorAll('.tcs-sol'), function (n) { n.classList.toggle('tcs-shown', on); });
      setLabels();
    }
    function apply() {
      toggle.setAttribute('aria-pressed', practice ? 'true' : 'false');
      toggle.textContent = practice ? 'Practice mode: ON' : 'Practice mode: OFF';
      root.classList.toggle('tcs-on', practice);
      sections.concat(sumSecs).forEach(function (sec) { sec.classList.toggle('tcs-prac', practice); });
      if (!practice) showAll(document, false); else setLabels();
    }
    toggle.addEventListener('click', function () { practice = !practice; store(false, MODE_KEY, practice ? '1' : '0'); apply(); });
    reveal.addEventListener('click', function () { showAll(document, true); });
    document.body.append(el('div', { class: 'tcs-bar' }, [counter, reveal, toggle]));
    refresh(); apply();

    /* jump to the question in the URL (#q3), open it and highlight it */
    function jump() {
      var id = decodeURIComponent((location.hash || '').slice(1));
      var s = id && document.getElementById(id);
      if (!s) return;
      if (s.classList.contains('tcs-prac')) showAll(s, true);
      s.scrollIntoView({ block: 'start' });
      s.classList.add('tcs-hit'); setTimeout(function () { s.classList.remove('tcs-hit'); }, 2500);
    }
    jump();
    window.addEventListener('load', function () { setTimeout(jump, 150); });
    window.addEventListener('hashchange', jump);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
