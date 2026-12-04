/* COMP202 dashboard - shared code. Plain JS, no libraries. */
(function () {
  'use strict';

  var PENS = ['#e0556b', '#2f7de1', '#14a07d', '#e59a0b', '#8b5cf6'];
  var PEN_INK = { '#e59a0b': '#1d1d1d' }; // amber needs dark text for contrast
  // SHA-256 of the password. This is a SOFT lock only (anyone can read this file).
  var PASS_HASH = '99cf15ac55d54e0c14d9bd363e3037ab63daebbc68b836ea162fcd22f86c4545';
  var MAX_BYTES = 5 * 1024 * 1024;
  var MAX_NAME = 60;
  var TCS = (window.TCS = {});

  /* ---------- small helpers ---------- */
  var mem = {};
  var ss = {
    get: function (k) { try { var v = sessionStorage.getItem(k); return v === null ? (mem[k] || null) : v; } catch (e) { return mem[k] || null; } },
    set: function (k, v) { try { sessionStorage.setItem(k, v); } catch (e) { mem[k] = v; } },
    del: function (k) { try { sessionStorage.removeItem(k); } catch (e) {} delete mem[k]; }
  };

  // Build elements with textContent only, so names can never inject HTML.
  function el(tag, attrs, kids) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === 'text') n.textContent = attrs[k];
      else if (k === 'class') n.className = attrs[k];
      else if (k.slice(0, 2) === 'on') n.addEventListener(k.slice(2), attrs[k]);
      else n.setAttribute(k, attrs[k]);
    });
    (kids || []).forEach(function (c) { if (c != null) n.append(c.nodeType ? c : document.createTextNode(String(c))); });
    return n;
  }
  TCS.el = el;

  function natural(a, b) { return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' }); }
  TCS.sortPages = function (list) {
    return list.slice().sort(function (a, b) { return (a.order - b.order) || natural(a.title, b.title); });
  };

  /* ---------- theme ---------- */
  function applyTheme(t) { if (t) document.documentElement.setAttribute('data-theme', t); else document.documentElement.removeAttribute('data-theme'); }
  TCS.initTheme = function (btn) {
    var saved = null; try { saved = localStorage.getItem('tcs_theme'); } catch (e) {}
    applyTheme(saved);
    function isDark() { var t = document.documentElement.getAttribute('data-theme'); return t ? t === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches; }
    function label() { btn.textContent = isDark() ? '☀ Light' : '☾ Dark'; btn.setAttribute('aria-label', isDark() ? 'Switch to light mode' : 'Switch to dark mode'); }
    btn.addEventListener('click', function () {
      var next = isDark() ? 'light' : 'dark'; applyTheme(next);
      try { localStorage.setItem('tcs_theme', next); } catch (e) {}
      label();
    });
    label();
  };

  /* ---------- manifest ---------- */
  var DEFAULT_GROUPS = [
    { id: 'tutorial', title: 'Tutorials', single: 'Tutorial', desc: '', color: PENS[0], order: 1 },
    { id: 'minor', title: 'Minor Quizzes', single: 'Minor Quiz', desc: '', color: PENS[1], order: 2 },
    { id: 'major', title: 'Major Quizzes', single: 'Major Quiz', desc: '', color: PENS[2], order: 3 },
    { id: 'exam', title: 'Exam Papers', single: 'Exam Paper', desc: '', color: PENS[3], order: 4 }
  ];

  function applyPending(m) {
    var p; try { p = JSON.parse(ss.get('tcs_pending') || 'null'); } catch (e) { p = null; }
    if (!p || Date.now() - p.t > 10 * 60 * 1000) { ss.del('tcs_pending'); return m; }
    (p.adds || []).forEach(function (a) { if (!m.pages.some(function (x) { return x.id === a.id; })) { a.pending = true; m.pages.push(a); } });
    if (p.removes && p.removes.length) m.pages = m.pages.filter(function (x) { return p.removes.indexOf(x.id) < 0; });
    Object.keys(p.renames || {}).forEach(function (id) { m.pages.forEach(function (x) { if (x.id === id) x.title = p.renames[id]; }); });
    return m;
  }
  function addPending(fn) {
    var p; try { p = JSON.parse(ss.get('tcs_pending') || 'null'); } catch (e) { p = null; }
    if (!p || Date.now() - p.t > 10 * 60 * 1000) p = { t: Date.now(), adds: [], removes: [], renames: {} };
    fn(p); p.t = Date.now(); ss.set('tcs_pending', JSON.stringify(p));
  }

  TCS.loadManifest = function () {
    return fetch('manifest.json', { cache: 'no-store' }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }).then(function (m) {
      if (!m || typeof m !== 'object') m = {};
      m.groups = (Array.isArray(m.groups) && m.groups.length ? m.groups : DEFAULT_GROUPS).slice().sort(function (a, b) { return (a.order || 0) - (b.order || 0); });
      m.pages = Array.isArray(m.pages) ? m.pages.filter(function (p) { return p && p.id && p.file && p.title; }) : [];
      return applyPending(m);
    });
  };

  TCS.showLoadError = function (container, err) {
    container.textContent = '';
    var offline = !navigator.onLine;
    container.append(el('div', { class: 'msg', role: 'alert' }, [
      el('h2', { text: offline ? 'You are offline' : 'Could not load the page list' }),
      el('p', { text: offline ? 'Connect to the internet and try again.' : 'The file manifest.json is missing or broken (' + err.message + '). If you just edited it, check that it is valid JSON.' }),
      el('button', { class: 'btn small', onclick: function () { location.reload(); }, text: 'Try again' })
    ]));
  };

  /* ---------- cards ---------- */
  TCS.pageCard = function (p, idx, opts) {
    opts = opts || {};
    var pen = p.color && /^#[0-9a-f]{6}$/i.test(p.color) ? p.color : PENS[idx % PENS.length];
    var card = el('article', { class: 'card' });
    card.style.setProperty('--pen', pen);
    card.style.setProperty('--pen-ink', PEN_INK[pen.toLowerCase()] || '#fff');
    if (p.pending) card.append(el('span', { class: 'badge', text: 'publishing…' }));
    card.append(el('h3', { text: p.title }));
    card.append(el('p', { class: 'topic', text: p.topic || '' }));
    if (opts.groupLabel) card.append(el('span', { class: 'count', text: opts.groupLabel }));
    card.append(el('a', { class: 'btn', href: 'viewer.html?page=' + encodeURIComponent(p.id), 'aria-label': 'Open ' + p.title, text: 'Open' }));
    var prog = TCS.progressOf(p);
    if (prog) {
      card.append(el('div', { class: 'prog', title: prog.done + ' of ' + prog.total + ' questions marked done' }, [
        el('div', { class: 'prog-bar' }, [el('i', { style: 'width:' + Math.round(100 * prog.done / prog.total) + '%' })]),
        el('span', { text: prog.done + ' / ' + prog.total + ' done' })
      ]));
    }
    var nSaved = TCS.savedOf(p);
    if (nSaved) card.append(el('span', { class: 'count', text: '\u2605 ' + nSaved + ' saved' }));
    if (p.pdf) card.append(el('a', { class: 'pdf', href: p.pdf, target: '_blank', rel: 'noopener', text: 'Question paper (PDF)' }));
    var owner = el('div', { class: 'row owner-only' }, [
      el('button', { class: 'btn small ghost', text: 'Rename', onclick: function () { TCS.renamePage(p); } }),
      el('button', { class: 'btn small ghost', text: 'Remove', onclick: function () { TCS.removePage(p); } })
    ]);
    card.append(owner);
    return card;
  };

  TCS.filter = function (pages, q) {
    q = (q || '').trim().toLowerCase();
    if (!q) return pages;
    return pages.filter(function (p) { return (p.title + ' ' + (p.topic || '') + ' ' + (p.tags || []).join(' ')).toLowerCase().indexOf(q) >= 0; });
  };

  /* ---------- progress (stored only in this browser) ---------- */
  TCS.savedOf = function (p) {
    try { return (JSON.parse(localStorage.getItem('tcs_saved:' + p.id) || '[]') || []).length; } catch (e) { return 0; }
  };
  TCS.progressOf = function (p) {
    if (!p || !p.qcount) return null;
    var ids = []; try { ids = JSON.parse(localStorage.getItem('tcs_done:' + p.id) || '[]'); } catch (e) {}
    var done = Math.min(ids.length, p.qcount);
    return { done: done, total: p.qcount };
  };

  /* ---------- question-level search ---------- */
  var indexPromise = null;
  function loadIndex() {
    if (!indexPromise) {
      indexPromise = fetch('search-index.json').then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      }).then(function (d) {
        var items = Array.isArray(d.items) ? d.items : [];
        items.forEach(function (it) { it._t = (it.h + ' ' + it.t).toLowerCase(); it._q = (it.q || '').toLowerCase(); });
        return items;
      }).catch(function () { indexPromise = null; return []; });
    }
    return indexPromise;
  }
  // Returns up to `limit` question hits for the typed words. Every word must appear.
  TCS.searchQuestions = function (term, pages, limit) {
    var words = (term || '').toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length || term.trim().length < 2) return Promise.resolve([]);
    var byId = {}; pages.forEach(function (p) { byId[p.id] = p; });
    return loadIndex().then(function (items) {
      var hits = [];
      items.forEach(function (it) {
        var p = byId[it.p]; if (!p) return;
        var score = 0;
        for (var i = 0; i < words.length; i++) {
          var w = words[i];
          if (it._t.indexOf(w) < 0) return;
          score += 1 + (it._q.indexOf(w) >= 0 ? 3 : 0) + (it.h.toLowerCase().indexOf(w) >= 0 ? 2 : 0) + (p.title.toLowerCase().indexOf(w) >= 0 ? 1 : 0);
        }
        var q = it.q || '', at = it._q.indexOf(words[0]);
        var snippet = at > 60 ? '…' + q.slice(at - 50, at + 130) : q.slice(0, 180);
        hits.push({ page: p, id: it.s, heading: it.h, snippet: snippet + (q.length > 180 ? '…' : ''), score: score });
      });
      hits.sort(function (a, b) { return b.score - a.score; });
      return hits.slice(0, limit || 30);
    });
  };
  TCS.questionResults = function (hits, term) {
    var box = el('section', { class: 'qhits', 'aria-label': 'Matching questions' });
    box.append(el('h2', { text: hits.length ? 'Matching questions (' + hits.length + (hits.length === 30 ? '+' : '') + ')' : 'No question matches "' + term + '"' }));
    hits.forEach(function (h) {
      box.append(el('a', { class: 'qhit', href: 'viewer.html?page=' + encodeURIComponent(h.page.id) + '#' + encodeURIComponent(h.id) }, [
        el('strong', { text: h.page.title + ' · ' + h.heading }),
        el('span', { text: h.snippet })
      ]));
    });
    return box;
  };

  /* ---------- offline support ---------- */
  if ('serviceWorker' in navigator && window.isSecureContext) {
    window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () {}); });
  }

  /* ---------- modal ---------- */
  function modal(title) {
    var ov = el('div', { class: 'overlay', role: 'dialog', 'aria-modal': 'true' });
    var box = el('div', { class: 'modal' }, [el('h2', { text: title })]);
    ov.append(box);
    var prev = document.activeElement;
    function close() { document.removeEventListener('keydown', onKey); ov.remove(); if (prev && prev.focus) prev.focus(); }
    function onKey(e) { if (e.key === 'Escape') close(); }
    document.addEventListener('keydown', onKey);
    ov.addEventListener('mousedown', function (e) { if (e.target === ov) close(); });
    document.body.append(ov);
    return { box: box, close: close };
  }

  function field(label, input, id) {
    input.id = id;
    return [el('label', { for: id, text: label }), input];
  }

  /* ---------- password (soft lock) ---------- */
  function sha256(text) {
    if (!(window.crypto && crypto.subtle)) return Promise.reject(new Error('This browser cannot check the password here. Use the https:// address of your site.'));
    return crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)).then(function (buf) {
      return Array.prototype.map.call(new Uint8Array(buf), function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
    });
  }

  var fails = 0, lockUntil = 0;
  TCS.isOwner = function () { return ss.get('tcs_owner') === '1'; };
  TCS.requireOwner = function () {
    if (TCS.isOwner()) return Promise.resolve(true);
    return new Promise(function (resolve) {
      var m = modal('Owner password');
      var pw = el('input', { type: 'password', autocomplete: 'off', required: 'required' });
      var err = el('p', { class: 'err', role: 'alert' });
      var form = el('form', {}, [
        el('p', { class: 'warn', text: 'This password only hides the buttons from casual visitors. Anyone who views the page source can find it. The real protection is your GitHub token.' })
      ].concat(field('Password', pw, 'pw'), [err, el('div', { class: 'row' }, [
        el('button', { type: 'button', class: 'btn small ghost', text: 'Cancel', onclick: function () { m.close(); resolve(false); } }),
        el('button', { type: 'submit', class: 'btn small', text: 'Unlock' })
      ])]));
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        if (Date.now() < lockUntil) { err.textContent = 'Too many tries. Wait ' + Math.ceil((lockUntil - Date.now()) / 1000) + ' seconds.'; return; }
        sha256(pw.value).then(function (h) {
          if (h === PASS_HASH) { ss.set('tcs_owner', '1'); document.body.classList.add('owner'); m.close(); resolve(true); }
          else {
            fails++; pw.value = '';
            if (fails >= 5) { lockUntil = Date.now() + 15000; fails = 0; err.textContent = 'Wrong password. Locked for 15 seconds.'; }
            else err.textContent = 'Wrong password. Try again.';
            pw.focus();
          }
        }).catch(function (x) { err.textContent = x.message; });
      });
      m.box.append(form); pw.focus();
    });
  };
  TCS.initOwner = function () { if (TCS.isOwner()) document.body.classList.add('owner'); };

  /* ---------- GitHub API ---------- */
  function guessRepo() {
    var h = location.hostname;
    if (/\.github\.io$/i.test(h)) {
      var owner = h.split('.')[0];
      var seg = location.pathname.split('/')[1] || '';
      var repo = (!seg || /\.html?$/i.test(seg)) ? owner + '.github.io' : seg;
      return owner + '/' + repo;
    }
    return '';
  }
  function ghErr(status, msg) { var e = new Error(msg); e.status = status; return e; }
  function friendly(e) {
    if (e.status === 401) return 'GitHub rejected the token. It is wrong, expired or revoked. Create a new one and try again.';
    if (e.status === 403) return 'GitHub refused this action. Check that the token has "Contents: Read and write" for this repository, or wait a few minutes if you hit a rate limit.';
    if (e.status === 404) return 'Repository not found, or the token cannot see it. Check the "owner/repo" text and the token\'s repository access.';
    if (e.status === 409 || e.status === 422) return 'GitHub says the file changed while saving (' + e.message + '). Reload the dashboard and try again.';
    if (e instanceof TypeError) return 'No connection to GitHub. Check your internet and try again.';
    return e.message || 'Something went wrong.';
  }
  function gh(repo, token, method, path, body) {
    return fetch('https://api.github.com/repos/' + repo + path, {
      method: method,
      headers: { 'Authorization': 'Bearer ' + token, 'Accept': 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined
    }).then(function (r) {
      if (r.ok) return r.status === 204 ? null : r.json();
      return r.json().catch(function () { return {}; }).then(function (j) { throw ghErr(r.status, j.message || ('HTTP ' + r.status)); });
    });
  }
  function getFile(repo, token, path) {
    return gh(repo, token, 'GET', '/contents/' + path).catch(function (e) { if (e.status === 404) return null; throw e; });
  }
  function b64FromBytes(bytes) {
    var s = '', chunk = 0x8000;
    for (var i = 0; i < bytes.length; i += chunk) s += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    return btoa(s);
  }
  function b64FromText(t) { return b64FromBytes(new TextEncoder().encode(t)); }
  function textFromB64(b) {
    var bin = atob(b.replace(/\s/g, '')), bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }
  // Read the live manifest from the repo, let `change` edit it, write it back.
  function updateManifest(repo, token, change, message) {
    return getFile(repo, token, 'manifest.json').then(function (f) {
      if (!f) throw new Error('manifest.json was not found in the repository root.');
      var m; try { m = JSON.parse(textFromB64(f.content)); } catch (e) { throw new Error('manifest.json in the repository is not valid JSON.'); }
      if (!Array.isArray(m.pages)) m.pages = [];
      change(m);
      return gh(repo, token, 'PUT', '/contents/manifest.json', { message: message, content: b64FromText(JSON.stringify(m, null, 2) + '\n'), sha: f.sha });
    });
  }

  /* ---------- shared form pieces ---------- */
  function connectionFields(form) {
    var repo = el('input', { type: 'text', autocomplete: 'off', placeholder: 'username/repository', required: 'required' });
    repo.value = ss.get('tcs_repo') || guessRepo();
    var token = el('input', { type: 'password', autocomplete: 'off', placeholder: 'github_pat_…', required: 'required' });
    token.value = ss.get('tcs_token') || '';
    var kids = [].concat(
      field('Repository (owner/repo)', repo, 'f-repo'),
      field('GitHub token (fine-grained, this repo only, Contents: Read and write)', token, 'f-token'),
      [el('p', { class: 'note', text: 'The token stays in this browser tab only and is cleared when you close the tab. It is never saved in the repository.' })]
    );
    kids.forEach(function (k) { form.append(k); });
    return { repo: repo, token: token };
  }
  function checkConn(c) {
    var r = c.repo.value.trim(), t = c.token.value.trim();
    if (!/^[\w.-]+\/[\w.-]+$/.test(r)) return 'Type the repository as owner/repo, for example sam/tcs-solutions.';
    if (!t) return 'Paste your GitHub token.';
    ss.set('tcs_repo', r); ss.set('tcs_token', t);
    return '';
  }
  function progress() {
    var ul = el('ul', { class: 'steps', 'aria-live': 'polite' });
    return {
      ul: ul,
      step: function (text) { var li = el('li', { class: 'run', text: text }); ul.append(li); return { ok: function () { li.className = 'ok'; }, bad: function () { li.className = 'bad'; } }; }
    };
  }
  function afterSuccess(m, msg) {
    m.box.append(el('p', { class: 'warn', text: msg }));
    setTimeout(function () { location.reload(); }, 2500);
  }

  /* ---------- add page ---------- */
  TCS.addPage = function (manifest, presetGroup) {
    TCS.requireOwner().then(function (ok) {
      if (!ok) return;
      var m = modal('Add a new page');
      var form = el('form', {});
      var name = el('input', { type: 'text', maxlength: String(MAX_NAME), required: 'required', placeholder: 'e.g. Tutorial 13' });
      var group = el('select', {});
      manifest.groups.forEach(function (g) { var o = el('option', { value: g.id, text: g.single || g.title }); if (g.id === presetGroup) o.selected = true; group.append(o); });
      var file = el('input', { type: 'file', accept: '.html,text/html', required: 'required' });
      [].concat(field('Button name', name, 'f-name'), field('Group', group, 'f-group'), field('HTML file from your computer (max 5 MB)', file, 'f-file')).forEach(function (n) { form.append(n); });
      var c = connectionFields(form);
      var err = el('p', { class: 'err', role: 'alert' });
      var prog = progress();
      var submit = el('button', { type: 'submit', class: 'btn small', text: 'Publish page' });
      form.append(err, el('div', { class: 'row' }, [el('button', { type: 'button', class: 'btn small ghost', text: 'Cancel', onclick: m.close }), submit]), prog.ul);
      m.box.append(form); name.focus();

      form.addEventListener('submit', function (e) {
        e.preventDefault(); err.textContent = ''; prog.ul.textContent = '';
        var title = name.value.trim(), f = file.files && file.files[0];
        if (!title) { err.textContent = 'Type a button name.'; return; }
        if (title.length > MAX_NAME) { err.textContent = 'Button name is too long (max ' + MAX_NAME + ' characters).'; return; }
        if (!f) { err.textContent = 'Choose an .html file.'; return; }
        if (!/\.html$/i.test(f.name)) { err.textContent = 'Only .html files are allowed.'; return; }
        if (f.size === 0) { err.textContent = 'That file is empty.'; return; }
        if (f.size > MAX_BYTES) { err.textContent = 'That file is ' + (f.size / 1048576).toFixed(1) + ' MB. The limit is 5 MB.'; return; }
        var clean = f.name.toLowerCase().replace(/\.html$/, '').replace(/\s+/g, '-').replace(/[^a-z0-9_-]/g, '').replace(/^[-_]+/, '');
        if (!clean) { err.textContent = 'The file name has no usable letters or digits. Rename the file (for example t13.html) and try again.'; return; }
        var id = clean.slice(0, 60), fname = id + '.html', path = 'pages/' + fname;
        if (manifest.pages.some(function (p) { return p.id === id || p.file === path; })) { err.textContent = 'A page named ' + fname + ' already exists. Rename your file and try again.'; return; }
        var ce = checkConn(c); if (ce) { err.textContent = ce; return; }
        var repo = c.repo.value.trim(), token = c.token.value.trim();
        submit.disabled = true;

        var s1 = prog.step('Checking the file name…');
        var s2, s3, bytes;
        f.arrayBuffer().then(function (buf) {
          bytes = new Uint8Array(buf);
          try { // give new pages practice mode, progress ticks and "report a mistake"
            var txt = new TextDecoder('utf-8').decode(bytes);
            if (txt.indexOf('assets/enhance.js') < 0) {
              var tag = '<script src="../assets/enhance.js"></script>', at = txt.toLowerCase().lastIndexOf('</body>');
              txt = at >= 0 ? txt.slice(0, at) + tag + '\n' + txt.slice(at) : txt + '\n' + tag;
              bytes = new TextEncoder().encode(txt);
            }
          } catch (e) {}
          return getFile(repo, token, path);
        }).then(function (existing) {
          if (existing) throw new Error('A file called ' + fname + ' is already in the repository. Rename your file and try again.');
          s1.ok(); s2 = prog.step('Uploading ' + fname + '…');
          return gh(repo, token, 'PUT', '/contents/' + path, { message: 'Add page: ' + title, content: b64FromBytes(bytes) });
        }).then(function () {
          s2.ok(); s3 = prog.step('Updating the page list (manifest.json)…');
          var gid = group.value, entry;
          return updateManifest(repo, token, function (man) {
            if (man.pages.some(function (p) { return p.id === id; })) throw new Error('manifest.json already lists ' + id + '.');
            var inGroup = man.pages.filter(function (p) { return p.group === gid; });
            var order = inGroup.reduce(function (a, p) { return Math.max(a, p.order || 0); }, 0) + 1;
            entry = { id: id, title: title, file: path, group: gid, order: order, color: PENS[(inGroup.length) % PENS.length], topic: '' };
            man.pages.push(entry);
            addPending(function (p) { p.adds.push(entry); });
          }, 'Add to manifest: ' + title);
        }).then(function () {
          s3.ok(); afterSuccess(m, 'Done! GitHub Pages needs about 1 minute to publish. The new button shows up now, but it may say "not found" until then.');
        }).catch(function (x) {
          (s3 || s2 || s1).bad(); err.textContent = friendly(x); submit.disabled = false;
          if (s3) err.textContent += ' The page file was uploaded, but the button was not added. Try again with the same file, or add it to manifest.json by hand.';
        });
      });
    });
  };

  /* ---------- rename / remove ---------- */
  function simpleOwnerForm(title, intro, build, run, okLabel) {
    TCS.requireOwner().then(function (ok) {
      if (!ok) return;
      var m = modal(title), form = el('form', {});
      form.append(el('p', { text: intro }));
      var extra = build(form);
      var c = connectionFields(form);
      var err = el('p', { class: 'err', role: 'alert' }), prog = progress();
      var submit = el('button', { type: 'submit', class: 'btn small', text: okLabel });
      form.append(err, el('div', { class: 'row' }, [el('button', { type: 'button', class: 'btn small ghost', text: 'Cancel', onclick: m.close }), submit]), prog.ul);
      m.box.append(form);
      form.addEventListener('submit', function (e) {
        e.preventDefault(); err.textContent = ''; prog.ul.textContent = '';
        var ce = checkConn(c); if (ce) { err.textContent = ce; return; }
        var bad = extra && extra.validate && extra.validate(); if (bad) { err.textContent = bad; return; }
        submit.disabled = true;
        run(c.repo.value.trim(), c.token.value.trim(), extra, prog).then(function (msg) { afterSuccess(m, msg); })
          .catch(function (x) { err.textContent = friendly(x); submit.disabled = false; });
      });
    });
  }

  TCS.renamePage = function (p) {
    simpleOwnerForm('Rename page', 'New button name for "' + p.title + '":', function (form) {
      var n = el('input', { type: 'text', maxlength: String(MAX_NAME), required: 'required' }); n.value = p.title;
      field('Button name', n, 'f-newname').forEach(function (k) { form.append(k); });
      return { validate: function () { var v = n.value.trim(); return !v ? 'Type a button name.' : v.length > MAX_NAME ? 'Button name is too long (max ' + MAX_NAME + ').' : ''; }, value: function () { return n.value.trim(); } };
    }, function (repo, token, x, prog) {
      var t = x.value(), s = prog.step('Updating manifest.json…');
      return updateManifest(repo, token, function (man) {
        var hit = man.pages.filter(function (q) { return q.id === p.id; })[0];
        if (!hit) throw new Error('That page is no longer in manifest.json.');
        hit.title = t; addPending(function (q) { q.renames[p.id] = t; });
      }, 'Rename: ' + t).then(function () { s.ok(); return 'Renamed. It can take about 1 minute to show for everyone.'; }, function (e) { s.bad(); throw e; });
    }, 'Save name');
  };

  TCS.removePage = function (p) {
    simpleOwnerForm('Remove page', 'This deletes "' + p.title + '" (' + p.file + ') from the repository. You can restore it from GitHub history, but it will disappear from the dashboard.', function () { return null; }, function (repo, token, x, prog) {
      var s1 = prog.step('Updating manifest.json…'), s2;
      return updateManifest(repo, token, function (man) {
        man.pages = man.pages.filter(function (q) { return q.id !== p.id; });
        addPending(function (q) { q.removes.push(p.id); });
      }, 'Remove from manifest: ' + p.title).then(function () {
        s1.ok(); s2 = prog.step('Deleting ' + p.file + '…');
        return getFile(repo, token, p.file);
      }).then(function (f) {
        if (f) return gh(repo, token, 'DELETE', '/contents/' + p.file, { message: 'Remove page: ' + p.title, sha: f.sha });
      }).then(function () { s2.ok(); return 'Removed. It can take about 1 minute to disappear for everyone.'; }, function (e) { (s2 || s1).bad(); throw e; });
    }, 'Remove page');
  };

  /* ---------- footer ---------- */
  TCS.footer = function (node, manifest) {
    node.textContent = '';
    node.append(el('div', { text: 'COMP202 · Theoretical Computer Science · Vidyashilp University' }));
    node.append(el('button', { type: 'button', text: TCS.isOwner() ? 'Owner tools are on' : 'Owner login', onclick: function () { TCS.requireOwner().then(function (ok) { if (ok) location.reload(); }); } }));
  };
})();
