/* Shared test rendering: used by the student page and by the teacher's preview,
   so the preview looks exactly like the real test. */
(function () {
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function words(s) { var m = String(s == null ? '' : s).match(/[A-Za-z0-9’']+/g); return m ? m.length : 0; }
  function md(s) { return esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>'); }

  /* seeded shuffle: a resumed attempt keeps the same order */
  function rng(seedStr) {
    seedStr = String(seedStr || 'x');
    var h = 1779033703 ^ seedStr.length;
    for (var i = 0; i < seedStr.length; i++) { h = Math.imul(h ^ seedStr.charCodeAt(i), 3432918353); h = h << 13 | h >>> 19; }
    return function () { h = Math.imul(h ^ h >>> 16, 2246822507); h = Math.imul(h ^ h >>> 13, 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
  }
  function shuffle(arr, r) { var a = arr.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(r() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }

  /** Numbers the items, shuffles where the test says so, returns the flat item list. */
  function prepare(test, seed, noShuffle) {
    var r = rng(seed), n = 0, items = [], audioMax = {};
    test.sections.forEach(function (sec, si) {
      sec.blocks.forEach(function (bl) {
        if (bl.audio) audioMax[bl.audio] = bl.plays || 2;
        var its = bl.shuffle && !noShuffle ? shuffle(bl.items, r) : bl.items.slice();
        bl._items = its;
        its.forEach(function (it) {
          n++; it._n = n; it._sec = si; it._audio = bl.audio || null;
          if (it.type === 'mc') it._o = (bl.keepOrder || noShuffle) ? it.o.slice() : shuffle(it.o, r);
          if (it.type === 'order') it._pool = noShuffle ? it.tokens.map(function (t, i) { return i; }) : shuffle(it.tokens.map(function (t, i) { return i; }), r);
          if (it.blanks) it.blanks.forEach(function (b) {
            if (b.opts === 'bank') b._opts = (sec.bank || []).slice().sort();
            else if (Array.isArray(b.opts)) b._opts = b.opts.slice();
          });
          items.push(it);
        });
      });
    });
    return { items: items, audioMax: audioMax };
  }

  function answered(it, a) {
    if (it.type === 'mc') return a != null && a !== '';
    if (it.type === 'gap') return Array.isArray(a) && it.blanks.every(function (b, i) { return a[i] && String(a[i]).trim(); });
    if (it.type === 'order') return Array.isArray(a) && a.length === it.tokens.length;
    if (it.type === 'write') return words(a) >= (it.minWords ? Math.min(20, it.minWords) : 1);
    return false;
  }

  function sectionHead(sec) {
    var h = '<div class="sec-head"><h2><span class="sk">' + esc(sec.key) + '</span>' + esc(sec.title) + '</h2>';
    if (sec.intro) h += '<p>' + md(sec.intro) + '</p>';
    if (sec.words && sec.words.length) {
      h += '<div class="vocab"><b>New words · Новые слова</b><ul>' + sec.words.map(function (w) {
        return '<li><strong>' + esc(w.en) + '</strong> <span>— ' + esc(w.ru || '') + (w.kz ? ' · ' + esc(w.kz) : '') + '</span></li>';
      }).join('') + '</ul></div>';
    }
    if (sec.bank) h += '<div class="bank">' + sec.bank.map(function (w) { return '<span>' + esc(w) + '</span>'; }).join('') + '</div>';
    return h + '</div>';
  }

  function blockHead(bl) {
    var h = '';
    if (bl.title) h += '<div class="blocktitle">' + esc(bl.title) + '</div>';
    if (bl.note) h += '<div class="blocknote">' + md(bl.note) + '</div>';
    return h;
  }

  function passage(text) {
    return '<div class="passage"><h3>' + esc(text.title || '') + '</h3>' + (text.byline ? '<div class="by">' + esc(text.byline) + '</div>' : '') +
      text.paragraphs.map(function (p) { return '<p>' + esc(p) + '</p>'; }).join('') + '</div>';
  }

  var LETTERS = 'ABCDEFGH';

  /**
   * One question card.
   * st = { answer, order (array of token indexes) }   opts = { key: true } shows the answer key (teacher preview).
   */
  function item(it, st, opts) {
    st = st || {}; opts = opts || {};
    var a = st.answer, done = answered(it, a);
    var h = '<div class="item' + (done ? ' done' : '') + '" data-item="' + esc(it.id) + '" id="it_' + esc(it.id) + '"><div class="q"><span class="num">' + it._n + '</span><div class="qt">';
    if (it.type === 'gap') {
      var cur = a || [];
      h += esc(it.q).replace(/\{(\d+)\}/g, function (m, k) {
        var i = +k - 1, b = it.blanks[i] || {}, v = cur[i] || '';
        var key = opts.key && b.accept ? '<span class="key">' + esc(b.accept.join(' / ')) + '</span>' : '';
        if (b._opts) {
          return '<select class="gapsel' + (v ? ' filled' : '') + '" data-gap="' + esc(it.id) + '" data-i="' + i + '" aria-label="Gap ' + k + '"><option value="">—</option>' +
            b._opts.map(function (o) { return '<option' + (o === v ? ' selected' : '') + '>' + esc(o) + '</option>'; }).join('') + '</select>' + key;
        }
        return '<input class="gapin' + (b.wide ? ' wide' : '') + (v ? ' filled' : '') + '" data-gap="' + esc(it.id) + '" data-i="' + i + '" value="' + esc(v) + '"' +
          (b.wide ? ' placeholder="Write the full sentence"' : '') + ' aria-label="Gap ' + k + '" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false">' + key;
      });
      h += '</div></div>';
    } else if (it.type === 'mc') {
      var short = it._o.every(function (o) { return String(o).length <= 12; }), long = it._o.some(function (o) { return String(o).length > 30; });
      h += esc(it.q).replace(/_{3,}/g, '<span class="blank-line"></span>') + '</div></div><div class="opts' + (short ? ' short' : long ? ' long' : '') + '" role="radiogroup">' +
        it._o.map(function (o, i) {
          var sel = a === o, isKey = opts.key && o === it.a;
          return '<button type="button" role="radio" aria-checked="' + sel + '" class="opt' + (sel ? ' sel' : '') + (isKey ? ' iskey' : '') + '" data-mc="' + esc(it.id) + '" data-v="' + esc(o) + '"><span class="k">' + LETTERS[i] + '</span><span>' + esc(o) + '</span></button>';
        }).join('') + '</div>';
    } else if (it.type === 'order') {
      var used = st.order || [];
      h += esc(it.q) + (opts.key && it.accept ? '<span class="key">' + esc(it.accept[0] + (it.end || '')) + '</span>' : '') + '</div></div><div class="order"><div class="line">' +
        (used.length ? used.map(function (ti, k) { return '<button type="button" class="chipw" data-ord="' + esc(it.id) + '" data-pos="' + k + '">' + esc(it.tokens[ti]) + '</button>'; }).join('') : '<span class="ph">Tap the words below in the right order</span>') +
        (used.length === it.tokens.length && it.end ? '<b>' + esc(it.end) + '</b>' : '') + '</div><div class="pool">' +
        it._pool.filter(function (ti) { return used.indexOf(ti) < 0; }).map(function (ti) { return '<button type="button" class="chipw" data-pool="' + esc(it.id) + '" data-ti="' + ti + '">' + esc(it.tokens[ti]) + '</button>'; }).join('') +
        '</div>' + (used.length ? '<button type="button" class="linkbtn" data-clear="' + esc(it.id) + '">Clear</button>' : '') + '</div>';
    } else if (it.type === 'write') {
      h += '<b>' + esc(it.q) + '</b>' + (it.task && it.task.length ? '<ul class="task">' + it.task.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul>' : '') +
        (opts.key && it.rubric ? '<ul class="rubric">' + it.rubric.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul>' : '') + '</div></div>' +
        '<textarea class="wbox" data-write="' + esc(it.id) + '" placeholder="Write here…" autocomplete="off" autocorrect="off" autocapitalize="sentences" spellcheck="false">' + esc(a || '') + '</textarea>' +
        '<div class="wcount" id="wc_' + esc(it.id) + '">' + wcount(it, a) + '</div>';
    }
    return h + '</div>';
  }

  function wcount(it, text) {
    var n = words(text), mn = it.minWords || 0, mx = it.maxWords || 0;
    var cls = mn && n < mn ? '' : (mx && n > mx + 10 ? 'over' : 'ok');
    var pct = mx ? Math.min(100, 100 * n / mx) : (mn ? Math.min(100, 100 * n / mn) : 0);
    return '<span class="n ' + cls + '">' + n + ' words</span>' + (mn ? '<div class="meter"><i style="width:' + pct + '%"></i></div><span class="muted">aim: ' + mn + (mx ? '–' + mx : '+') + '</span>' : '');
  }

  window.VT_RENDER = { esc: esc, md: md, words: words, prepare: prepare, answered: answered, sectionHead: sectionHead, blockHead: blockHead, passage: passage, item: item, wcount: wcount };
})();
