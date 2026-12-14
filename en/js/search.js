/* Site search (FAST Lab style modal):
   loads /index.json, fuzzy-matches with Fuse.js, renders hits in the
   full-screen overlay and navigates to the page on click/Enter. */
(function () {
  'use strict';
  var openBtn = document.getElementById('search-open');
  var modal = document.getElementById('search');
  var closeBtn = document.getElementById('search-close');
  var input = document.getElementById('search-query');
  var hits = document.getElementById('search-hits');
  if (!openBtn || !modal || !closeBtn || !input || !hits) return;

  var fuse = null;
  var data = [];
  var active = -1;
  var debounce = null;

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function loadIndex() {
    if (fuse) return Promise.resolve();
    return fetch('/en/index.json', { credentials: 'same-origin' })
      .then(function (r) {
        if (!r.ok) throw new Error('index ' + r.status);
        return r.json();
      })
      .then(function (items) {
        data = items;
        fuse = new Fuse(items, {
          includeScore: true,
          threshold: 0.4,
          ignoreLocation: true,
          keys: [
            { name: 'title', weight: 0.5 },
            { name: 'summary', weight: 0.3 },
            { name: 'content', weight: 0.2 }
          ]
        });
      });
  }

  function highlight(text, query) {
    var out = esc(text);
    if (!query) return out;
    var toks = query.trim().split(/\s+/).filter(Boolean);
    toks.forEach(function (t) {
      var q = esc(t).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      out = out.replace(new RegExp('(' + q + ')', 'gi'), '<mark>$1</mark>');
    });
    return out;
  }

  function render(results) {
    hits.innerHTML = '';
    active = -1;
    if (!results.length) {
      var none = document.createElement('div');
      none.className = 'search-none';
      none.textContent = 'No results found';
      hits.appendChild(none);
      return;
    }
    results.forEach(function (r) {
      var a = document.createElement('a');
      a.href = r.item.url;
      a.className = 'search-item';

      var t = document.createElement('div');
      t.className = 'search-item-title';
      t.innerHTML = highlight(r.item.title, input.value);

      var m = document.createElement('div');
      m.className = 'search-item-meta';
      var meta = [];
      if (r.item.section) meta.push(r.item.section);
      if (r.item.date && r.item.date !== '0001-01-01') meta.push(r.item.date);
      if (r.item.summary) meta.push(r.item.summary);
      m.innerHTML = highlight(meta.join(' · '), input.value);

      a.appendChild(t);
      a.appendChild(m);
      hits.appendChild(a);
    });
  }

  function run(q) {
    if (!q) { hits.innerHTML = ''; return; }
    var res = fuse.search(q).slice(0, 8);
    if (!res.length) {
      /* Fallback: substring matching, which also covers CJK phrases */
      var tokens = q.trim().split(/\s+/).filter(Boolean);
      res = data
        .map(function (it) {
          var hay = (it.title + ' ' + it.summary + ' ' + it.content).toLowerCase();
          var score = 0;
          tokens.forEach(function (tok) {
            if (tok && hay.indexOf(tok.toLowerCase()) !== -1) score++;
          });
          return { item: it, score: -score };
        })
        .filter(function (x) { return x.score < 0; })
        .sort(function (a, b) { return a.score - b.score; })
        .slice(0, 8);
    }
    render(res);
  }

  function open() {
    modal.classList.add('open');
    document.body.style.overflow = 'hidden';
    openBtn.setAttribute('aria-expanded', 'true');
    input.focus();
    if (input.value.trim()) {
      loadIndex().then(function () { run(input.value.trim()); }).catch(loadError);
    }
  }
  function close() {
    modal.classList.remove('open');
    document.body.style.overflow = '';
    openBtn.setAttribute('aria-expanded', 'false');
    hits.innerHTML = '';
    active = -1;
  }

  function onInput() {
    var q = input.value.trim();
    if (!q) { hits.innerHTML = ''; return; }
    loadIndex().then(function () { run(q); }).catch(loadError);
  }

  function loadError() {
    hits.innerHTML = '<div class="search-none">Search index unavailable</div>';
  }

  openBtn.addEventListener('click', open);
  closeBtn.addEventListener('click', close);

  input.addEventListener('input', function () {
    clearTimeout(debounce);
    debounce = setTimeout(onInput, 120);
  });

  input.addEventListener('keydown', function (e) {
    var items = hits.querySelectorAll('.search-item');
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!items.length) return;
      active = e.key === 'ArrowDown'
        ? (active + 1) % items.length
        : (active - 1 + items.length) % items.length;
      items.forEach(function (it, i) { it.classList.toggle('active', i === active); });
      items[active].scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'Enter') {
      if (active >= 0 && items[active]) { window.location.href = items[active].href; return; }
      if (items.length === 1) { window.location.href = items[0].href; }
    } else if (e.key === 'Escape') {
      close();
    }
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && modal.classList.contains('open')) close();
  });
})();
