/* Shared behaviour for cheat sheets and notes pages (no dependencies). */
(function () {
  var KEY = 'tcs_theme', root = document.documentElement;
  function theme() {
    var t = null; try { t = localStorage.getItem(KEY); } catch (e) {}
    if (t === 'dark' || t === 'light') root.setAttribute('data-theme', t); else root.removeAttribute('data-theme');
  }
  theme();
  window.addEventListener('storage', function (e) { if (e.key === KEY) theme(); });

  /* ---- cheat sheet: text filter + importance filter ---- */
  var flt = document.getElementById('flt');
  if (flt && document.querySelector('.f')) {
    var cards = [].slice.call(document.querySelectorAll('.f')), none = document.getElementById('none');
    var tier = 3, btns = [].slice.call(document.querySelectorAll('.tier-btn'));
    var run = function () {
      var q = flt.value.trim().toLowerCase(), shown = 0;
      cards.forEach(function (c) {
        var t = +c.getAttribute('data-tier');
        var ok = t <= tier && (!q || c.textContent.toLowerCase().indexOf(q) >= 0);
        c.classList.toggle('hide', !ok); if (ok) shown++;
      });
      if (none) none.classList.toggle('hide', shown > 0);
    };
    btns.forEach(function (b) {
      b.addEventListener('click', function () {
        tier = +b.getAttribute('data-max');
        btns.forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
        try { sessionStorage.setItem('tcs_tier', String(tier)); } catch (e) {}
        run();
      });
    });
    var saved = null; try { saved = sessionStorage.getItem('tcs_tier'); } catch (e) {}
    if (saved && /^[123]$/.test(saved)) { var b0 = btns.filter(function (b) { return b.getAttribute('data-max') === saved; })[0]; if (b0) b0.click(); }
    flt.addEventListener('input', run);
  }

  /* ---- notes: collapse contents on small screens, highlight current section ---- */
  var toc = document.querySelector('details.toc');
  if (toc) {
    if (window.matchMedia && window.matchMedia('(max-width:900px)').matches) toc.removeAttribute('open');
    var links = [].slice.call(toc.querySelectorAll('a[href^="#"]')), map = {};
    links.forEach(function (a) { map[a.getAttribute('href').slice(1)] = a; });
    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (es) {
        es.forEach(function (e) {
          if (e.isIntersecting && map[e.target.id]) {
            links.forEach(function (a) { a.classList.remove('on'); });
            map[e.target.id].classList.add('on');
          }
        });
      }, { rootMargin: '0px 0px -75% 0px' });
      [].forEach.call(document.querySelectorAll('.doc section[id]'), function (s) { io.observe(s); });
    }
  }
})();
