/* Verna Tests — student page */
(function () {
  var R = window.VT_RENDER, API = window.VT_API, esc = R.esc;
  var S = {
    code: '', info: null, name: '', att: null, test: null, items: [], audioMax: {}, answers: {}, order: {}, events: [],
    strikes: 0, strikesMax: 3, offset: 0, deadline: 0, startedAt: 0, sec: 0, running: false, finished: false,
    tick: null, saver: null, dirty: false, saving: false, again: false, lastStrike: 0, firstAns: {}, blurAt: 0,
    translateHit: false, plays: {}, grants: {}, playing: null, saveTimer: null, lastSaved: 0
  };
  var AUD = {};
  var TOUCH = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
  var SCHOOL = (window.VERNA_CONFIG || {}).SCHOOL || 'Verna English';
  var ICON = {
    play: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z"/></svg>',
    lock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>',
    load: '<span class="spinner" style="border-color:rgba(255,255,255,.2);border-top-color:#fff"></span>'
  };

  function $(id) { return document.getElementById(id); }
  function now() { return Date.now() + S.offset; }
  function store(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function load(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
  function mmss(sec) { sec = Math.max(0, Math.round(sec || 0)); return Math.floor(sec / 60) + ':' + ('0' + (sec % 60)).slice(-2); }
  function call(action, data, opts) {
    return API.post(action, data, opts).then(function (r) { if (r && r.serverNow) S.offset = r.serverNow - Date.now(); return r; });
  }
  function toast(t, ms) {
    Array.prototype.forEach.call(document.querySelectorAll('.toast'), function (x) { x.remove(); }); var d = document.createElement('div'); d.className = 'toast'; d.textContent = t; document.body.appendChild(d);
    setTimeout(function () { d.remove(); }, ms || 3200);
  }
  function showOverlay(html) { $('ov').innerHTML = '<div class="overlay"><div class="dialog" role="dialog" aria-modal="true">' + html + '</div></div>'; }
  function hideOverlay() { $('ov').innerHTML = ''; }
  function confirmBox(o) {
    showOverlay((o.icon ? '<div class="big-ic">' + o.icon + '</div>' : '') + '<h2>' + esc(o.title) + '</h2>' + (o.html || '') +
      '<div class="acts"><button class="btn ghost" id="cb_no">' + esc(o.no || 'Go back') + '</button><button class="btn ' + (o.danger ? 'danger solid' : '') + '" id="cb_yes">' + esc(o.yes || 'OK') + '</button></div>');
    $('cb_no').onclick = function () { hideOverlay(); if (o.onNo) o.onNo(); };
    $('cb_yes').onclick = function () { hideOverlay(); o.onYes(); };
  }
  function persist() { if (S.att) store('vt_' + S.att, { answers: S.answers, events: S.events, strikes: S.strikes, plays: S.plays }); }

  /* ================================================================ screens before the test */
  function shell(inner) {
    return '<div class="s-wrap"><div class="s-top"><div class="brand"><span class="logo"><span>V</span></span><div><b>Verna Tests</b><small>' + esc(SCHOOL) + '</small></div></div></div>' + inner + '</div>';
  }

  function screenCode(prefill, msg) {
    document.body.className = '';
    $('app').innerHTML = shell(
      '<h1 class="s-title">Start your test</h1><p class="s-sub">Write the code from your teacher.<br>Введите код, который дал преподаватель.</p>' +
      '<div class="card"><label class="lbl" for="code">Test code</label>' +
      '<input id="code" class="field big" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="BLOOM6" maxlength="20" value="' + esc(prefill || '') + '">' +
      '<button id="go" class="btn dark lg block" style="margin-top:16px">Continue</button><div id="msg" class="err" role="alert">' + esc(msg || '') + '</div></div>');
    $('go').onclick = submitCode;
    $('code').onkeydown = function (e) { if (e.key === 'Enter') submitCode(); };
    if (!prefill) $('code').focus();
  }

  function submitCode() {
    var code = $('code').value.trim();
    if (!code) { $('msg').textContent = 'Write the code. · Введите код.'; return; }
    $('go').disabled = true; $('go').innerHTML = '<span class="spinner" style="border-color:rgba(255,255,255,.2);border-top-color:#fff"></span>'; $('msg').textContent = '';
    call('checkCode', { code: code }).then(function (r) {
      if (!r.ok) { $('go').disabled = false; $('go').textContent = 'Continue'; $('msg').textContent = r.msg || r.error; return; }
      S.code = r.code; S.info = r;
      try { history.replaceState(null, '', '?code=' + encodeURIComponent(r.code)); } catch (e) {}
      screenName();
    }).catch(function (e) { $('go').disabled = false; $('go').textContent = 'Continue'; $('msg').textContent = 'No connection. Try again. · Нет связи. (' + e.message + ')'; });
  }

  function heroInfo(r, step) {
    return '<div class="steps-mini" aria-label="Step ' + step + ' of 2"><i class="on"></i><i' + (step > 1 ? ' class="on"' : '') + '></i></div>' +
      '<h1 class="s-title">' + esc(r.title) + '</h1><p class="s-sub">' + esc(r.subtitle || '') + (r.course ? '<br>' + esc(r.course) : '') + '</p>' +
      '<div class="facts"><div><b>' + r.minutes + ' min</b><span>time</span></div><div><b>' + r.items + '</b><span>questions</span></div><div><b>' + esc(r.group) + '</b><span>group</span></div></div>';
  }

  function screenName() {
    var r = S.info, f;
    if (r.roster && r.roster.length) {
      f = '<label class="lbl" for="nm">Your name · Ваше имя</label><select id="nm" class="field"><option value="">— choose your name —</option>' +
        r.roster.map(function (n) { return '<option>' + esc(n) + '</option>'; }).join('') + '</select>' +
        '<div class="hint">Not in the list? Tell your teacher. · Нет в списке — скажите преподавателю.</div>';
    } else {
      f = '<label class="lbl" for="nm">First name and surname</label><input id="nm" class="field" autocomplete="off" spellcheck="false" placeholder="e.g. Aida Serikova">' +
        '<div class="hint">Write your real name in English letters. · Напишите имя и фамилию латиницей.</div>';
    }
    $('app').innerHTML = shell(heroInfo(r, 1) + '<div class="card">' + f +
      '<div class="row" style="margin-top:16px"><button class="btn ghost" id="back">Back</button><span class="spacer"></span><button id="go" class="btn dark">Continue</button></div><div id="msg" class="err"></div></div>');
    $('back').onclick = function () { screenCode(S.code); };
    $('go').onclick = function () {
      var n = $('nm').value.trim().replace(/\s+/g, ' ');
      if (n.length < 3 || (!r.roster.length && n.indexOf(' ') < 0)) { $('msg').textContent = 'Write your first name and surname.'; return; }
      S.name = n; screenRules();
    };
  }

  function screenRules() {
    var r = S.info;
    var rules = [
      ['🧑‍🎓', 'Work alone.', 'No books, notes, phones or translators.', 'Без книг, подсказок и переводчиков.'],
      ['🖥', 'Stay on this page.', 'Leaving the page (another app, tab or window) gives a warning. After ' + r.strikes + ' warnings the test stops.', 'После ' + r.strikes + ' предупреждений тест закончится.'],
      ['⏱', 'The timer does not stop.', 'When the time is over, the test is sent automatically.', 'Таймер не останавливается.'],
      ['💾', 'Your answers are saved while you work.', 'One attempt. If the internet stops, keep working — answers stay on this device.', 'Ответы сохраняются автоматически.']
    ];
    if (r.hasAudio) rules.splice(2, 0, ['🎧', 'Listening: two plays, no pause.', 'A play goes from start to end. If you leave the page while it plays, that play is lost.', 'Аудио нельзя поставить на паузу. Ушли со страницы — попытка сгорает.']);
    $('app').innerHTML = shell(heroInfo(r, 2) +
      '<div class="card"><h3 style="font-size:18px;margin-bottom:16px">Before you start, ' + esc(S.name.split(' ')[0]) + '</h3><ul class="rules">' +
      rules.map(function (x) { return '<li><span class="ri">' + x[0] + '</span><div><b>' + esc(x[1]) + '</b><span>' + esc(x[2]) + '</span><span>' + esc(x[3]) + '</span></div></li>'; }).join('') + '</ul>' +
      (r.hasAudio ? '<div class="sound"><b>Sound check · Проверка звука</b><div class="hint" style="margin:4px 0 12px">Put on headphones. Tap the button and listen. · Наденьте наушники.</div>' +
        '<button class="btn ghost sm" id="beep" type="button">Play a test sound</button><label class="check" style="margin-top:12px"><input type="checkbox" id="hear"> I can hear the sound. · Я слышу звук.</label></div>' : '') +
      '<label class="check" style="margin-top:12px"><input type="checkbox" id="ok"> I understand the rules. · Я понимаю правила.</label>' +
      '<button id="go" class="btn lg block" style="margin-top:16px" disabled>Start the test</button><div id="msg" class="err"></div></div>');
    var ready = function () { $('go').disabled = !($('ok').checked && (!$('hear') || $('hear').checked)); };
    $('ok').onchange = ready; if ($('hear')) $('hear').onchange = ready;
    if ($('beep')) $('beep').onclick = function () { try { new Audio(beepUrl()).play().catch(function () {}); } catch (e) {} };
    $('go').onclick = startTest;
  }

  function startTest() {
    $('go').disabled = true; $('go').innerHTML = ICON.load; $('msg').textContent = '';
    if (!TOUCH) { try { var el = document.documentElement; if (el.requestFullscreen) el.requestFullscreen().catch(function () {}); } catch (e) {} }
    call('startAttempt', { code: S.code, name: S.name, device: navigator.userAgent }).then(function (r) {
      if (!r.ok) { $('go').disabled = false; $('go').textContent = 'Start the test'; $('msg').textContent = r.msg || r.error; return; }
      S.att = r.attemptId; S.name = r.name; S.test = r.test; S.startedAt = r.startedAt;
      S.deadline = r.startedAt + r.minutes * 60000;
      S.strikesMax = r.strikesMax || 3; S.strikes = r.strikes || 0;
      S.events = r.events || [];
      S.plays = r.plays || {}; S.grants = r.grants || {};
      var local = load('vt_' + S.att);
      S.answers = Object.assign({}, r.answers || {}, (local && local.answers) || {});
      if (local && local.events && local.events.length > S.events.length) S.events = local.events;
      if (local && local.strikes > S.strikes) S.strikes = local.strikes;
      if (local && local.plays) Object.keys(local.plays).forEach(function (k) { S.plays[k] = Math.max(S.plays[k] || 0, local.plays[k] || 0); });
      S.events.forEach(function (ev) { if (ev.e === 'ans' && ev.id) S.firstAns[ev.id] = 1; });
      var p = R.prepare(S.test, S.att);
      S.items = p.items; S.audioMax = p.audioMax;
      S.items.forEach(function (it) {
        if (it.type !== 'order') return;
        var saved = S.answers[it.id] || [], used = [];
        saved.forEach(function (tok) { for (var i = 0; i < it.tokens.length; i++) if (used.indexOf(i) < 0 && it.tokens[i] === tok) { used.push(i); break; } });
        S.order[it.id] = used;
      });
      S.running = true; document.body.className = 'testing locked';
      $('wm').textContent = Array(140).join(S.name + '    ');
      if (r.resumed) { log('resumed_client'); toast('Welcome back! Your answers are here. · Ответы восстановлены.'); }
      renderTest(); window.scrollTo({ top: 0, behavior: 'instant' });
      S.tick = setInterval(tick, 500);
      S.saver = setInterval(function () { if (S.dirty || Date.now() - S.lastSaved > 25000) saveNow(); }, 10000);
      tick();
      Object.keys((S.test.audio || {})).forEach(function (id) { preloadAudio(id); });
    }).catch(function (e) { $('go').disabled = false; $('go').textContent = 'Start the test'; $('msg').textContent = 'No connection. Try again. (' + e.message + ')'; });
  }

  /* ================================================================ answers */
  function itemById(id) { for (var i = 0; i < S.items.length; i++) if (S.items[i].id === id) return S.items[i]; }
  function isDone(it) { return R.answered(it, S.answers[it.id]); }

  function setAnswer(it, val) {
    S.answers[it.id] = val;
    if (!S.firstAns[it.id]) {
      S.firstAns[it.id] = 1; log('ans', { id: it.id });
      if (it._audio && !(S.plays[it._audio] || 0)) log('early', { id: it.id });
    }
    S.dirty = true; persist();
    clearTimeout(S.saveTimer); S.saveTimer = setTimeout(saveNow, 4000);
    var card = document.querySelector('[data-item="' + it.id + '"]');
    if (card) card.classList.toggle('done', isDone(it));
    updateProgress();
  }

  /* ================================================================ test layout */
  function sectionItems(i) { return S.items.filter(function (it) { return it._sec === i; }); }

  function renderTest() {
    var secs = S.test.sections, isReview = S.sec >= secs.length;
    var steps = secs.map(function (s, i) {
      var its = sectionItems(i), done = its.filter(isDone).length;
      return '<button class="step' + (S.sec === i ? ' cur' : '') + (done === its.length ? ' full' : '') + '" data-step="' + i + '"><b>' + esc(s.title) + '</b><small>' + done + '/' + its.length + '</small></button>';
    }).join('') + '<button class="step fin' + (isReview ? ' cur' : '') + '" data-step="' + secs.length + '"><b>Review and send</b></button>';
    var allDone = S.items.filter(isDone).length;

    var body = isReview ? renderReview() : renderSection(secs[S.sec]);
    $('app').innerHTML =
      '<header class="topbar"><div class="in"><span class="logo"><span>V</span></span><div class="ttl"><b>' + esc(S.test.title + (S.test.subtitle ? ' · ' + S.test.subtitle : '')) + '</b><span>' + esc(S.name) + '</span></div>' +
      '<span id="save" class="chip save"><span class="dot"></span><span class="lbl-t">Saved</span></span>' +
      '<span id="warn" class="chip">Warnings ' + S.strikes + '/' + S.strikesMax + '</span><span id="timer" class="timer">--:--</span></div>' +
      '<nav class="steps" aria-label="Sections">' + steps + '</nav><div class="tprog"><i id="tprog" style="width:' + (100 * allDone / S.items.length) + '%"></i></div></header>' +
      '<main class="t-main' + (isReview ? ' wide' : '') + '"><div class="t-content">' + body + '</div>' + (isReview ? '' : renderSide()) + '</main>' +
      '<footer class="navbar"><div class="in">' +
      (S.sec > 0 ? '<button class="btn ghost" id="prev">Back</button>' : '<span></span>') +
      '<span class="where">' + (isReview ? 'Check your answers' : 'Part ' + (S.sec + 1) + ' of ' + secs.length) + '</span>' +
      (isReview ? '<button class="btn" id="finish">Send the test</button>' : '<button class="btn" id="next">' + (S.sec === secs.length - 1 ? 'Review answers' : 'Next') + '</button>') +
      '</div></footer>';
    updateWarn(); setSaveUI();
    Array.prototype.forEach.call(document.querySelectorAll('[data-step]'), function (b) { b.onclick = function () { go(+b.getAttribute('data-step')); }; });
    if ($('prev')) $('prev').onclick = function () { go(S.sec - 1); };
    if ($('next')) $('next').onclick = function () { go(S.sec + 1); };
    if ($('finish')) $('finish').onclick = confirmFinish;
    bindItems();
    Object.keys(AUD).forEach(updatePlayer);
    var cur = document.querySelector('.step.cur'), bar = document.querySelector('.steps');
    if (cur && bar) bar.scrollLeft = cur.offsetLeft - (bar.clientWidth - cur.clientWidth) / 2;
    tick();
  }

  function renderSection(sec) {
    var h = R.sectionHead(sec);
    sec.blocks.forEach(function (bl) {
      h += R.blockHead(bl);
      if (bl.audio) h += renderPlayer(bl.audio);
      var its = bl._items.map(function (it) { return R.item(it, { answer: S.answers[it.id], order: S.order[it.id] }); }).join('');
      if (bl.text) h += '<div class="split">' + R.passage(bl.text) + '<div>' + its + '</div></div>';
      else h += its;
    });
    return h;
  }

  function renderSide() {
    var its = sectionItems(S.sec), all = S.items.filter(isDone).length;
    return '<aside class="side"><div class="card"><h4>This part</h4><div class="qgrid">' +
      its.map(function (it) { return '<button class="qcell' + (isDone(it) ? ' ok' : '') + '" data-jump="' + esc(it.id) + '" title="Question ' + it._n + '">' + (it.type === 'write' ? '✎' : it._n) + '</button>'; }).join('') +
      '</div><div class="legend"><span><b style="background:var(--mark)"></b>done</span><span><b style="border:1px solid var(--rule-2)"></b>empty</span></div>' +
      '<div class="sum"><strong id="sumDone">' + all + ' / ' + S.items.length + '</strong>answered in the whole test</div></div></aside>';
  }

  function updateProgress() {
    var secs = S.test.sections;
    Array.prototype.forEach.call(document.querySelectorAll('[data-step]'), function (b) {
      var i = +b.getAttribute('data-step'); if (i >= secs.length) return;
      var its = sectionItems(i), done = its.filter(isDone).length;
      b.querySelector('small').textContent = done + '/' + its.length;
      b.classList.toggle('full', done === its.length);
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-jump]'), function (c) { c.classList.toggle('ok', isDone(itemById(c.getAttribute('data-jump')))); });
    var tp = $('tprog'); if (tp) tp.style.width = (100 * S.items.filter(isDone).length / S.items.length) + '%';
    var sd = $('sumDone'); if (sd) sd.textContent = S.items.filter(isDone).length + ' / ' + S.items.length;
  }

  function go(i) {
    if (S.playing && i !== S.sec) {
      confirmBox({ icon: '🎧', title: 'The recording is playing', html: '<p>If you leave this part now, the recording stops and <b>this play is lost</b>.</p><p class="ru">Если уйти, запись остановится и попытка сгорит.</p>',
        no: 'Stay and listen', yes: 'Leave anyway', danger: true, onYes: function () { cutAudio('left the section'); go(i); } });
      return;
    }
    S.sec = i; saveNow(); renderTest(); window.scrollTo({ top: 0, behavior: 'instant' });
  }

  function jumpTo(id) {
    var it = itemById(id);
    var doJump = function () {
      var c = document.querySelector('[data-item="' + id + '"]');
      if (c) { c.scrollIntoView({ block: 'center', behavior: 'smooth' }); c.classList.add('flash'); setTimeout(function () { c.classList.remove('flash'); }, 1400); }
    };
    if (it._sec !== S.sec) { go(it._sec); setTimeout(doJump, 60); } else doJump();
  }

  function bindItems() {
    Array.prototype.forEach.call(document.querySelectorAll('[data-gap]'), function (el) {
      var handler = function () {
        var it = itemById(el.getAttribute('data-gap')), i = +el.getAttribute('data-i');
        var cur = (S.answers[it.id] || []).slice();
        while (cur.length < it.blanks.length) cur.push('');
        cur[i] = el.value.slice(0, 300);
        el.classList.toggle('filled', !!el.value.trim());
        setAnswer(it, cur);
      };
      if (el.tagName === 'SELECT') el.onchange = handler; else el.oninput = handler;
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-write]'), function (el) {
      el.oninput = function () {
        var it = itemById(el.getAttribute('data-write'));
        setAnswer(it, el.value.slice(0, 5000));
        var c = $('wc_' + it.id); if (c) c.innerHTML = R.wcount(it, S.answers[it.id]);
      };
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-mc]'), function (el) {
      el.onclick = function () {
        var it = itemById(el.getAttribute('data-mc'));
        setAnswer(it, el.getAttribute('data-v'));
        Array.prototype.forEach.call(document.querySelectorAll('[data-mc="' + it.id + '"]'), function (b) { b.classList.toggle('sel', b === el); b.setAttribute('aria-checked', b === el); });
      };
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-pool]'), function (el) {
      el.onclick = function () { var it = itemById(el.getAttribute('data-pool')); S.order[it.id].push(+el.getAttribute('data-ti')); orderChanged(it); };
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-ord]'), function (el) {
      el.onclick = function () { var it = itemById(el.getAttribute('data-ord')); S.order[it.id].splice(+el.getAttribute('data-pos'), 1); orderChanged(it); };
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-clear]'), function (el) {
      el.onclick = function () { var it = itemById(el.getAttribute('data-clear')); S.order[it.id] = []; orderChanged(it); };
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-play]'), function (el) {
      el.onclick = function () { askPlay(el.getAttribute('data-play')); };
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-jump],[data-cell]'), function (el) {
      el.onclick = function () { jumpTo(el.getAttribute('data-jump') || el.getAttribute('data-cell')); };
    });
  }

  function orderChanged(it) {
    setAnswer(it, S.order[it.id].map(function (ti) { return it.tokens[ti]; }));
    var card = document.querySelector('[data-item="' + it.id + '"]');
    var tmp = document.createElement('div'); tmp.innerHTML = R.item(it, { answer: S.answers[it.id], order: S.order[it.id] });
    card.parentNode.replaceChild(tmp.firstChild, card);
    bindItems();
  }

  function renderReview() {
    var left = S.items.filter(function (it) { return !isDone(it); }).length;
    var h = '<div class="sec-head"><h2>Check and finish</h2><p>Tap a number to go back to that question. · Нажмите номер, чтобы вернуться к вопросу.</p></div><div class="card" style="margin-top:16px">';
    S.test.sections.forEach(function (sec, i) {
      var its = sectionItems(i);
      h += '<div class="rsec"><h4>' + esc(sec.key + ' · ' + sec.title) + ' — ' + its.filter(isDone).length + '/' + its.length + '</h4><div class="rgrid">' +
        its.map(function (it) { return '<button class="gcell' + (isDone(it) ? ' ok' : '') + '" data-cell="' + esc(it.id) + '">' + (it.type === 'write' ? '✎' : it._n) + '</button>'; }).join('') + '</div></div>';
    });
    h += '<p style="margin-top:20px;font-weight:800;font-size:17px">' + (left ? '⚠ ' + left + ' question' + (left > 1 ? 's have' : ' has') + ' no answer.' : '✓ All questions have an answer.') + '</p>' +
      '<p class="muted">After you send the test, you cannot change your answers. · После отправки ответы изменить нельзя.</p></div>';
    return h;
  }

  function confirmFinish() {
    var left = S.items.filter(function (it) { return !isDone(it); }).length;
    confirmBox({ icon: '📨', title: 'Send the test?', html: '<p>' + (left ? 'You have <b>' + left + '</b> question(s) with no answer.' : 'All questions have an answer.') + '</p><p class="ru">Отправить тест? Изменить ответы будет нельзя.</p>',
      no: 'Go back', yes: 'Yes, send it', onYes: function () { finish('SUBMITTED'); } });
  }

  /* ================================================================ timer, saving, finishing */
  function tick() {
    if (!S.running) return;
    var left = Math.max(0, Math.round((S.deadline - now()) / 1000));
    var t = $('timer');
    if (t) { t.textContent = mmss(left); t.classList.toggle('low', left <= 300 && left > 60); t.classList.toggle('crit', left <= 60); }
    if (left === 300 && !S.warned5) { S.warned5 = true; toast('5 minutes left · Осталось 5 минут'); }
    if (left <= 0) finish('TIMEOUT');
  }

  function setSaveUI(state) {
    if (state) S.saveState = state;
    var el = $('save'); if (!el) return;
    var st = S.saveState || 'ok';
    el.className = 'chip save' + (st === 'busy' ? ' busy' : st === 'off' ? ' off' : '');
    el.querySelector('.lbl-t').textContent = st === 'busy' ? 'Saving…' : st === 'off' ? 'Offline · kept here' : 'Saved';
    el.title = st === 'off' ? 'No internet. Your answers are kept on this device and will be sent later.' : '';
  }

  function saveNow() {
    clearTimeout(S.saveTimer);
    if (!S.running) return;
    if (S.saving) { S.again = true; return; }
    S.saving = true; S.dirty = false; setSaveUI('busy');
    call('saveProgress', { attemptId: S.att, answers: S.answers, events: S.events, strikes: S.strikes, plays: S.plays }, { retries: 0, timeout: 20000 }).then(function (r) {
      S.saving = false;
      if (r && r.ok) {
        setSaveUI('ok'); S.lastSaved = Date.now();
        if (r.grants) applyGrants(r.grants);
      } else if (r && r.status === 'MISSING') { S.dirty = true; setSaveUI('off'); }
      else if (r && r.status === 'VOID') { stopAll(); screenEnd('🚫', 'Your teacher cancelled this attempt.', 'Ask your teacher what to do next. · Спросите преподавателя.'); return; }
      else if (r && r.status && r.status !== 'IN_PROGRESS') { stopAll(); screenDone(); return; }
      if (S.again) { S.again = false; saveNow(); }
    }).catch(function () { S.saving = false; S.dirty = true; setSaveUI('off'); });
  }

  function applyGrants(g) {
    var changed = false;
    Object.keys(g).forEach(function (k) { if ((g[k] || 0) > (S.grants[k] || 0)) changed = true; });
    S.grants = g;
    if (changed) { Object.keys(AUD).forEach(updatePlayer); toast('🎧 Your teacher gave you one more play. · Ещё одно прослушивание.', 5000); }
  }

  function stopAll() {
    S.running = false; S.finished = true;
    clearInterval(S.tick); clearInterval(S.saver); clearTimeout(S.saveTimer);
    Object.keys(AUD).forEach(function (k) { try { AUD[k].stopping = true; AUD[k].el.pause(); } catch (e) {} });
    S.playing = null;
    document.body.className = '';
    $('wm').textContent = '';
    try { if (document.fullscreenElement) document.exitFullscreen(); } catch (e) {}
  }

  function finish(reason) {
    if (S.finished) return;
    log(reason === 'SUBMITTED' ? 'finish' : reason.toLowerCase());
    stopAll(); hideOverlay();
    store('vt_' + S.att, { answers: S.answers, events: S.events, strikes: S.strikes, plays: S.plays, final: reason });
    $('app').innerHTML = shell('<div class="card" style="text-align:center;margin-top:60px"><span class="spinner"></span><h2 style="margin-top:14px">Sending your answers…</h2><p class="muted">Please wait. Do not close this page. · Не закрывайте страницу.</p></div>');
    sendFinal(reason, 0);
  }

  function sendFinal(reason, tries) {
    call('submitAttempt', { attemptId: S.att, answers: S.answers, events: S.events, strikes: S.strikes, reason: reason, plays: S.plays }, { retries: 0, timeout: 30000 }).then(function (r) {
      if (r && r.ok) {
        if (reason === 'STOPPED') screenEnd('⛔', 'The test stopped.', 'You left the test page ' + S.strikesMax + ' times. Your answers were sent to your teacher. · Ответы отправлены преподавателю.');
        else if (reason === 'TIMEOUT') screenEnd('⏰', 'Time is over.', 'Your answers were sent to your teacher. · Время вышло, ответы отправлены.');
        else screenDone(r);
      } else screenEnd('⚠', 'Something went wrong.', (r && (r.msg || r.error)) || 'Tell your teacher.');
    }).catch(function () {
      if (tries < 4) { setTimeout(function () { sendFinal(reason, tries + 1); }, 2500 * (tries + 1)); return; }
      $('app').innerHTML = shell('<div class="card" style="text-align:center;margin-top:60px"><div class="big-ic" style="font-size:44px">📡</div><h2>No internet</h2><p>Your answers are kept on this device. Connect to the internet and tap the button.</p><p class="muted">Ответы сохранены на устройстве. Подключитесь к интернету и нажмите кнопку.</p><button class="btn dark" id="retry">Send again</button></div>');
      $('retry').onclick = function () { $('app').innerHTML = shell('<div class="card" style="text-align:center;margin-top:60px"><span class="spinner"></span><h2>Sending…</h2></div>'); sendFinal(reason, 0); };
    });
  }

  function screenDone(r) {
    var extra = r && r.max ? '<p class="big-score">' + r.score + ' / ' + r.max + '</p>' : '';
    $('app').innerHTML = shell('<div class="card"><div class="done-ic">✓</div><h1 class="s-title">Thank you, ' + esc(S.name.split(' ')[0]) + '!</h1><p class="s-sub">Your answers are saved. Your teacher will show the results in class.<br>Ответы сохранены. Результаты покажут на уроке.</p>' +
      extra + '<p class="muted" style="margin:18px 0 0;font-size:14px">You can close this page now. · Можно закрыть страницу.</p></div>');
  }

  function screenEnd(icon, title, text) {
    $('app').innerHTML = shell('<div class="card"><div class="done-ic" style="background:var(--desk);color:var(--ink)">' + icon + '</div><h1 class="s-title" style="font-size:30px">' + esc(title) + '</h1><p class="s-sub">' + esc(text) + '</p></div>');
  }

  /* ================================================================ listening */
  function audioInfo(id) { return (S.test.audio || {})[id] || {}; }
  function audioSrcs(id) { return [].concat(audioInfo(id).src || []); }
  function playsLeft(id) {
    var allowed = (S.audioMax[id] || 2) + (Number(S.grants[id]) || 0) + (Number(S.plays[id + '!err']) || 0);
    return Math.max(0, allowed - (Number(S.plays[id]) || 0));
  }

  function aud(id) {
    if (AUD[id]) return AUD[id];
    var el = new Audio(), A = { id: id, el: el, state: 'idle', pct: 0, mode: 'blob', i: 0, stopping: false, msg: '', info: '' };
    el.preload = 'auto';
    el.addEventListener('timeupdate', function () { if (A.state === 'playing') updateTrack(id); });
    el.addEventListener('loadedmetadata', function () { updateTrack(id); });
    el.addEventListener('ended', function () {
      if (A.state !== 'playing') return;
      A.state = 'ready'; S.playing = null; log('audio_end', { a: id }); clearMediaSession();
      A.msg = ''; A.info = playsLeft(id) ? 'Finished. You can listen once more when you are ready.' : 'Finished. No more plays.';
      Object.keys(AUD).forEach(updatePlayer); saveNow();
    });
    el.addEventListener('pause', function () {
      // Only the page itself may stop the recording. Any other pause (media keys, system) costs the play.
      if (A.state === 'playing' && !A.stopping && !el.ended) cutAudio('paused from outside');
    });
    el.addEventListener('error', function () {
      if (A.state === 'playing') {
        // The file broke while playing (only possible when streaming). Not the student's fault: give the play back.
        S.plays[id + '!err'] = (Number(S.plays[id + '!err']) || 0) + 1;
        S.playing = null; log('audio_error', { a: id, during: 1 }); clearMediaSession();
        A.state = 'idle'; A.msg = 'The recording stopped because of the internet. This play is given back. Wait for it to load and press Play.';
        updatePlayer(id); saveNow(); preloadAudio(id, true);
      }
    });
    AUD[id] = A;
    return A;
  }

  /** Download the whole file first (no stutter while playing). Falls back to streaming if the server blocks downloads. */
  function preloadAudio(id, again) {
    var A = aud(id);
    if (!again && (A.state === 'loading' || A.state === 'ready' || A.state === 'playing')) return;
    A.state = 'loading'; A.pct = 0; A.mode = 'blob'; updatePlayer(id);
    var srcs = audioSrcs(id);
    if (!srcs.length) { A.state = 'error'; A.msg = 'No recording in this test. Tell your teacher.'; updatePlayer(id); return; }
    tryBlob(0);
    function tryBlob(i) {
      if (i >= srcs.length) return tryStream(0);
      fetchWithProgress(srcs[i], function (p) { A.pct = p; updatePlayer(id); }).then(function (blob) {
        if (!blob || blob.size < 1000) throw new Error('empty');
        if (A.url) URL.revokeObjectURL(A.url);
        A.url = URL.createObjectURL(blob); A.i = i;
        whenReady(A.url, 'loadedmetadata', function () { A.state = 'ready'; A.pct = 100; updatePlayer(id); }, function () { tryBlob(i + 1); });
      }).catch(function () { log('audio_dl_fail', { a: id, src: i }); tryBlob(i + 1); });
    }
    function tryStream(i) {
      if (i >= srcs.length) { A.state = 'error'; A.msg = 'The recording did not load. Check the internet and tap “Try again”. · Проверьте интернет.'; log('audio_error', { a: id }); updatePlayer(id); return; }
      A.mode = 'stream'; A.i = i;
      whenReady(srcs[i], 'canplaythrough', function () { A.state = 'ready'; A.pct = 100; updatePlayer(id); }, function () { tryStream(i + 1); });
    }
    function whenReady(src, evName, ok, fail) {
      var el = A.el, done = false;
      var t = setTimeout(function () { finishWith(false); }, 45000);
      function finishWith(good) { if (done) return; done = true; clearTimeout(t); el.removeEventListener(evName, onOk); el.removeEventListener('error', onErr); good ? ok() : fail(); }
      function onOk() { finishWith(true); }
      function onErr() { finishWith(false); }
      el.addEventListener(evName, onOk); el.addEventListener('error', onErr);
      el.src = src; el.load();
    }
  }

  function fetchWithProgress(url, onP) {
    var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var t = ctrl ? setTimeout(function () { ctrl.abort(); }, 90000) : null;
    return fetch(url, { mode: 'cors', signal: ctrl ? ctrl.signal : undefined }).then(function (res) {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      var total = Number(res.headers.get('content-length')) || 0;
      if (!res.body || !res.body.getReader) return res.blob();
      var reader = res.body.getReader(), chunks = [], got = 0;
      function pump() {
        return reader.read().then(function (r) {
          if (r.done) return new Blob(chunks, { type: res.headers.get('content-type') || 'audio/mpeg' });
          chunks.push(r.value); got += r.value.length;
          onP(total ? Math.min(99, Math.round(100 * got / total)) : -got);
          return pump();
        });
      }
      return pump();
    }).finally(function () { if (t) clearTimeout(t); });
  }

  function renderPlayer(id) {
    var info = audioInfo(id);
    return '<div class="player" id="pl_' + id + '"><button class="pbtn" id="pbtn_' + id + '" data-play="' + id + '" aria-label="Play the recording">' + ICON.load + '</button>' +
      '<div class="pmeta"><div class="pt">' + esc(info.title || 'Recording') + '</div>' + (info.credit ? '<div class="pc">' + esc(info.credit) + '</div>' : '') +
      '<div class="ptrack"><div class="pbar" id="pb_' + id + '"><i></i></div><div class="ptime" id="pt_' + id + '">—</div></div>' +
      '<div class="pplays" id="pp_' + id + '"></div><div class="pmsg" id="pm_' + id + '"></div></div></div>';
  }

  function updateTrack(id) {
    var A = AUD[id]; if (!A) return;
    var b = $('pb_' + id), t = $('pt_' + id), el = A.el, d = el.duration;
    if (!b || !t) return;
    if (A.state === 'loading') {
      b.classList.add('load'); b.firstChild.style.width = (A.pct > 0 ? A.pct : 15) + '%';
      t.textContent = A.pct > 0 ? 'loading ' + A.pct + '%' : (A.pct < 0 ? 'loading ' + (Math.round(-A.pct / 104857.6) / 10) + ' MB' : 'loading…');
      return;
    }
    b.classList.remove('load');
    if (A.state === 'playing' && d) { b.firstChild.style.width = Math.min(100, 100 * el.currentTime / d) + '%'; t.textContent = mmss(el.currentTime) + ' / ' + mmss(d); }
    else { b.firstChild.style.width = '0%'; t.textContent = d && isFinite(d) ? mmss(d) : (A.state === 'ready' ? 'ready' : '—'); }
  }

  function updatePlayer(id) {
    var A = AUD[id], btn = $('pbtn_' + id); if (!A || !btn) return;
    var left = playsLeft(id), max = (S.audioMax[id] || 2) + (Number(S.grants[id]) || 0) + (Number(S.plays[id + '!err']) || 0);
    var used = Math.max(0, max - left);
    btn.classList.toggle('playing', A.state === 'playing');
    if (A.state === 'loading' || A.state === 'idle') { btn.disabled = true; btn.innerHTML = ICON.load; btn.onclick = null; }
    else if (A.state === 'error') { btn.disabled = false; btn.innerHTML = '↻'; btn.style.fontSize = '28px'; btn.onclick = function () { preloadAudio(id, true); }; }
    else if (A.state === 'playing') { btn.disabled = true; btn.innerHTML = '<span class="eq"><i></i><i></i><i></i><i></i></span>'; }
    else { btn.style.fontSize = ''; btn.disabled = !left || !!S.playing; btn.innerHTML = left ? ICON.play : ICON.lock; btn.onclick = function () { askPlay(id); }; }
    var pp = $('pp_' + id);
    if (pp) {
      var dots = ''; for (var i = 0; i < max; i++) dots += '<span class="d' + (i < used ? ' used' : '') + '"></span>';
      pp.innerHTML = dots + '<span>' + (A.state === 'playing' ? 'Playing — no pause · Идёт воспроизведение' : left + ' of ' + max + ' plays left') + '</span>';
    }
    var pm = $('pm_' + id);
    if (pm) {
      var m = A.msg, info = '';
      if (!m) {
        if (A.state === 'loading') info = 'Loading the recording so it plays without stops… · Загружаем запись…';
        else if (A.state === 'ready' && !used) info = 'Read the questions first. The recording plays to the end — you cannot pause it.';
        else info = A.info || '';
      }
      pm.className = 'pmsg' + (m ? '' : ' info'); pm.textContent = m || info;
    }
    updateTrack(id);
  }

  function askPlay(id) {
    var A = aud(id);
    if (A.state !== 'ready' || S.playing || playsLeft(id) <= 0) return;
    var n = (Number(S.plays[id]) || 0) + 1;
    confirmBox({ icon: '🎧', title: 'Play ' + n + ' — ready?', html: '<p>The recording plays <b>from start to end</b>. You cannot pause it.</p><p>If you leave the page or switch the tab, it stops and <b>this play is lost</b>.</p><p class="ru">Паузы нет. Ушли со страницы — попытка сгорает.</p>',
      no: 'Not yet', yes: '▶ Start', onYes: function () { startPlay(id); } });
  }

  function startPlay(id) {
    var A = aud(id);
    if (A.state !== 'ready' || S.playing || playsLeft(id) <= 0) return;
    A.msg = ''; A.info = ''; A.stopping = false;
    try { A.el.currentTime = 0; } catch (e) {}
    var b = $('pbtn_' + id); if (b) { b.disabled = true; b.innerHTML = ICON.load; }
    var p = A.el.play();
    (p && p.then ? p : Promise.resolve()).then(function () {
      if (!S.running) { A.el.pause(); return; }
      A.state = 'playing'; S.playing = id;
      S.plays[id] = (Number(S.plays[id]) || 0) + 1;
      log('play', { a: id, n: S.plays[id] }); persist();
      lockMediaSession(id);
      Object.keys(AUD).forEach(updatePlayer); saveNow();
    }).catch(function () { A.msg = 'The browser blocked the sound. Tap Play again.'; updatePlayer(id); });
  }

  function cutAudio(why) {
    var id = S.playing; if (!id) return;
    var A = AUD[id];
    A.stopping = true;
    try { A.el.pause(); A.el.currentTime = 0; } catch (e) {}
    A.stopping = false;
    A.state = 'ready'; S.playing = null; clearMediaSession();
    log('audio_cut', { a: id, why: why });
    A.msg = 'The recording stopped: ' + why + '. This play is lost. · Попытка сгорела.';
    persist(); Object.keys(AUD).forEach(updatePlayer); saveNow();
  }

  function lockMediaSession(id) {
    if (!('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({ title: audioInfo(id).title || 'Listening', artist: 'Verna Tests' });
      ['pause', 'stop', 'seekbackward', 'seekforward', 'seekto', 'previoustrack', 'nexttrack'].forEach(function (a) { try { navigator.mediaSession.setActionHandler(a, function () {}); } catch (e) {} });
    } catch (e) {}
  }
  function clearMediaSession() { if (!('mediaSession' in navigator)) return; try { navigator.mediaSession.metadata = null; } catch (e) {} }

  function beepUrl() {
    var sr = 22050, n = Math.floor(sr * 0.7), buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf);
    function w(o, str) { for (var i = 0; i < str.length; i++) v.setUint8(o + i, str.charCodeAt(i)); }
    w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true);
    v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true);
    v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
    for (var i = 0; i < n; i++) { var env = Math.min(1, i / 800, (n - i) / 800); v.setInt16(44 + i * 2, Math.sin(2 * Math.PI * 660 * i / sr) * 0.4 * env * 32767, true); }
    return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
  }

  /* ================================================================ proctoring */
  function log(e, extra) {
    var ev = { t: S.startedAt ? Math.max(0, now() - S.startedAt) : 0, e: e };
    if (extra) for (var k in extra) ev[k] = extra[k];
    S.events.push(ev);
    if (S.events.length > 400) S.events = S.events.slice(-400);
    S.dirty = true;
  }

  function strike(why) {
    if (!S.running) return;
    var t = Date.now();
    if (t - S.lastStrike < 1500) return;
    S.lastStrike = t; S.strikes++;
    log('strike', { why: why }); persist(); updateWarn();
    if (S.strikes >= S.strikesMax) { saveNow(); finish('STOPPED'); return; }
    saveNow();
    showOverlay('<div class="big-ic">⚠️</div><h2>Warning ' + S.strikes + ' of ' + S.strikesMax + '</h2><p><b>' + esc(why) + '</b></p><p>Stay on the test page. After ' + S.strikesMax + ' warnings the test stops.</p><p class="ru">Не уходите со страницы теста. После ' + S.strikesMax + ' предупреждений тест закончится.</p><div class="acts"><button class="btn dark" id="okw">Back to the test</button></div>');
    $('okw').onclick = hideOverlay;
  }

  function updateWarn() { var w = $('warn'); if (w) { w.textContent = 'Warnings ' + S.strikes + '/' + S.strikesMax; w.classList.toggle('bad', S.strikes > 0); w.title = 'Warnings'; } }

  document.addEventListener('visibilitychange', function () {
    if (!S.running) return;
    if (document.hidden) { S.wasHidden = true; log('hidden'); if (S.playing) cutAudio('you left the page'); strike('You left the test page.'); }
    else { log('visible'); if (S.dirty) saveNow(); }
  });
  window.addEventListener('blur', function () {
    if (!S.running) return;
    S.blurAt = Date.now(); S.wasHidden = false; log('blur');
    if (S.playing && !TOUCH) cutAudio('you used another window');
  });
  window.addEventListener('focus', function () {
    if (!S.running || !S.blurAt) return;
    var ms = Date.now() - S.blurAt; S.blurAt = 0;
    log('focus', { ms: ms });
    if (S.wasHidden) { S.wasHidden = false; return; }
    if (!TOUCH && !document.hidden && ms > 3000) strike('You used another window.');
  });
  window.addEventListener('online', function () { if (S.running) saveNow(); });
  ['copy', 'cut', 'paste'].forEach(function (k) {
    document.addEventListener(k, function (e) { if (S.running) { e.preventDefault(); log(k); } }, true);
  });
  document.addEventListener('contextmenu', function (e) { if (S.running) { e.preventDefault(); log('rightclick'); } }, true);
  document.addEventListener('dragstart', function (e) { if (S.running) e.preventDefault(); }, true);
  document.addEventListener('drop', function (e) { if (S.running) { e.preventDefault(); log('drop'); } }, true);
  document.addEventListener('beforeinput', function (e) {
    if (!S.running) return;
    if (e.inputType === 'insertFromPaste' || e.inputType === 'insertFromDrop') { e.preventDefault(); log('paste'); }
    else if (e.data && e.data.length > 25) log('longinput', { n: e.data.length });
  }, true);
  document.addEventListener('keydown', function (e) {
    if (!S.running) return;
    var k = (e.key || '').toLowerCase(), mod = e.ctrlKey || e.metaKey;
    if (k === 'printscreen') { log('printscreen'); return; }
    if (k === 'mediaplaypause' || k === 'mediastop' || k === 'mediapause') { e.preventDefault(); return; }
    if (k === 'f12' || (mod && ['c', 'x', 'v', 'p', 's', 'u', 'a'].indexOf(k) >= 0 && !(k === 'a' && /INPUT|TEXTAREA/.test(e.target.tagName))) || (mod && e.shiftKey && ['i', 'j', 'c'].indexOf(k) >= 0)) {
      e.preventDefault(); log('key', { k: (mod ? 'ctrl+' : '') + (e.shiftKey ? 'shift+' : '') + k });
    }
  }, true);
  document.addEventListener('fullscreenchange', function () { if (S.running && !document.fullscreenElement) log('fs_exit'); });
  window.addEventListener('beforeunload', function (e) { if (S.running) { log('unload'); persist(); e.preventDefault(); e.returnValue = ''; } });

  function translated() {
    var c = document.documentElement.className || '';
    return /translated-(ltr|rtl)/.test(c) || !!document.querySelector('font[style*="vertical-align"], .goog-te-banner-frame, #goog-gt-tt') ||
      (document.documentElement.lang && document.documentElement.lang !== 'en');
  }
  new MutationObserver(function () {
    if (S.running && !S.translateHit && translated()) { S.translateHit = true; log('translator'); strike('A page translator was used.'); }
  }).observe(document.documentElement, { attributes: true, childList: true, subtree: true, characterData: false });

  /* ================================================================ boot */
  var q = new URLSearchParams(location.search);
  screenCode((q.get('code') || '').toUpperCase());
})();
