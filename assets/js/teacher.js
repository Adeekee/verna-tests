/* Verna Tests — teacher cabinet (личный кабинет учителя) */
(function () {
  var R = window.VT_RENDER, F = window.VT_FORMAT, API = window.VT_API, esc = R.esc;
  var T = { token: '', ov: null, data: {}, tab: 'results', group: '__all', hideNames: false, present: false, auto: true, timer: null, openId: null, busy: false };
  var STATUS = { IN_PROGRESS: ['пишет', 't-live'], SUBMITTED: ['сдал', 't-ok'], STOPPED: ['остановлен', 't-bad'], TIMEOUT: ['время вышло', 't-warn'], VOID: ['аннулирован', 't-mute'] };
  var IC = {
    home: '<path d="M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
    tests: '<path d="M7 3h10a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"/><path d="M9 8h6M9 12h6M9 16h4"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    key: '<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M17 6l3 3"/>',
    users: '<circle cx="9" cy="8" r="4"/><path d="M2 21a7 7 0 0 1 14 0M17 4a4 4 0 0 1 0 8M22 21a7 7 0 0 0-4-6.3"/>',
    cog: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    menu: '<path d="M3 6h18M3 12h18M3 18h18"/>',
    link: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
    out: '<path d="M15 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4M10 16l-4-4 4-4M6 12h10"/>'
  };
  function ic(n) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + IC[n] + '</svg>'; }
  function $(id) { return document.getElementById(id); }
  function pct(a, b) { return b ? Math.round(100 * a / b) : 0; }
  function mmss(sec) { if (sec == null || isNaN(sec)) return '—'; sec = Math.max(0, Math.round(sec)); return Math.floor(sec / 60) + ':' + ('0' + (sec % 60)).slice(-2); }
  function ptsOf(it) { return Number(it.points) > 0 ? Number(it.points) : 1; }
  function got(d, it) { d = d || {}; return d.pts != null ? Number(d.pts) : (d.ok ? ptsOf(it) : 0); }
  function fmtDate(ms, withTime) {
    if (!ms) return '—';
    var d = new Date(ms), o = { day: 'numeric', month: 'short' };
    if (withTime) { o.hour = '2-digit'; o.minute = '2-digit'; }
    return d.toLocaleString('ru-RU', o);
  }
  function ago(ms) {
    if (!ms) return '—';
    var s = Math.round((Date.now() - ms) / 1000);
    if (s < 60) return s + ' с назад'; if (s < 3600) return Math.round(s / 60) + ' мин назад';
    if (s < 86400) return Math.round(s / 3600) + ' ч назад'; return fmtDate(ms);
  }
  function siteBase() { return location.origin + location.pathname.replace(/teacher\.html.*$/, '').replace(/\/?$/, '/'); }
  function studentLink(code) { return siteBase() + '?code=' + encodeURIComponent(code); }
  function toast(t, ms) { Array.prototype.forEach.call(document.querySelectorAll('.toast'), function (x) { x.remove(); }); var d = document.createElement('div'); d.className = 'toast'; d.textContent = t; document.body.appendChild(d); setTimeout(function () { d.remove(); }, ms || 2600); }
  function copy(text, msg) {
    var done = function () { toast(msg || 'Скопировано'); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, function () { prompt('Скопируйте:', text); });
    else prompt('Скопируйте:', text);
  }
  function download(name, text, type) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: type || 'text/plain;charset=utf-8' }));
    a.download = name; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }

  /* ================================================================ API */
  function tcall(action, data, opts) {
    return API.post(action, Object.assign({ token: T.token }, data || {}), opts).then(function (r) {
      if (r && r.auth) { logout('Сессия истекла. Войдите снова.'); throw new Error('auth'); }
      if (!r || r.ok === false) throw new Error(((r && (r.error || r.msg)) || 'Ошибка сервера') + (r && r.where ? ' [' + r.where + ']' : ''));
      return r;
    });
  }
  function fail(e) { if (e && e.message !== 'auth') alert('Ошибка: ' + e.message); }

  /* ================================================================ modal */
  function modal(html, wide) {
    $('ov').innerHTML = '<div class="overlay" id="mbg"><div class="dialog" style="text-align:left;max-width:' + (wide ? 760 : 560) + 'px;max-height:92vh;overflow:auto">' + html + '</div></div>';
    $('mbg').onclick = function (e) { if (e.target.id === 'mbg') closeModal(); };
  }
  function closeModal() { $('ov').innerHTML = ''; }
  function ask(title, text, yes, danger) {
    return new Promise(function (res) {
      modal('<h2>' + esc(title) + '</h2><p class="muted">' + text + '</p><div class="acts" style="justify-content:flex-end"><button class="btn ghost" id="a_no">Отмена</button><button class="btn ' + (danger ? 'danger solid' : '') + '" id="a_yes">' + esc(yes || 'OK') + '</button></div>');
      $('a_no').onclick = function () { closeModal(); res(false); };
      $('a_yes').onclick = function () { closeModal(); res(true); };
    });
  }

  /* ================================================================ login */
  function screenLogin(msg) {
    clearInterval(T.timer);
    $('app').innerHTML = '<div class="login-wrap"><div class="login"><div class="brand"><span class="logo"><span>V</span></span><div><b>Verna Tests</b><small>Кабинет учителя</small></div></div>' +
      '<h1>Вход</h1><p class="muted" style="margin:0 0 16px">Пароль учителя (его знаете только вы).</p>' +
      '<input id="pw" type="password" class="field" placeholder="Пароль" autocomplete="current-password"><button id="go" class="btn lg block" style="margin-top:14px">Войти</button>' +
      '<div id="err" class="err">' + esc(msg || '') + '</div><p class="hint" style="margin-top:18px"><a href="./">← Страница для студентов</a></p></div></div>';
    $('go').onclick = login;
    $('pw').onkeydown = function (e) { if (e.key === 'Enter') login(); };
    $('pw').focus();
  }
  function login() {
    var pw = $('pw').value;
    if (!pw) return;
    $('go').disabled = true; $('go').innerHTML = '<span class="spinner" style="border-color:rgba(255,255,255,.2);border-top-color:#fff"></span>';
    API.post('login', { password: pw }).then(function (r) {
      if (!r.ok) throw new Error(r.error === 'Wrong password.' ? 'Неверный пароль.' : r.error);
      T.token = r.token;
      try { localStorage.setItem('vt_teacher', JSON.stringify({ token: r.token, exp: r.expires })); } catch (e) {}
      if (r.defaultPassword) setTimeout(function () { toast('Пароль ещё стандартный — смените его в «Настройках».', 5000); }, 800);
      boot2();
    }).catch(function (e) { $('go').disabled = false; $('go').textContent = 'Войти'; $('err').textContent = e.message; });
  }
  function logout(msg) { T.token = ''; try { localStorage.removeItem('vt_teacher'); } catch (e) {} screenLogin(msg); }

  function loadOverview() { return tcall('overview').then(function (r) { T.ov = r; return r; }); }

  /* ================================================================ layout & routing */
  function route() { return (location.hash || '#/').slice(2).split('/').map(decodeURIComponent); }

  function layout(inner) {
    var r = route()[0] || '', ov = T.ov || { tests: [], codes: [] };
    var pending = ov.tests.reduce(function (s, t) { return s + (t.pending || 0); }, 0);
    var live = ov.tests.reduce(function (s, t) { return s + (t.live || 0); }, 0);
    function a(href, key, icon, label, cnt, cls) { return '<a href="' + href + '" class="' + (r === key ? 'cur' : '') + '">' + ic(icon) + '<span>' + label + '</span>' + (cnt ? '<span class="cnt' + (cls ? ' ' + cls : '') + '" title="' + (cls ? 'письменные работы ждут оценки' : 'пишут сейчас') + '">' + cnt + '</span>' : '') + '</a>'; }
    $('app').innerHTML = '<div class="app' + (T.present ? ' present' : '') + '">' +
      '<aside class="sidebar" id="sb"><a class="brand" href="#/"><span class="logo"><span>V</span></span><div><b>Verna Tests</b><small>Кабинет учителя</small></div></a>' +
      '<a class="btn block" href="#/import">' + ic('plus') + ' Добавить тест</a>' +
      '<nav class="menu">' + a('#/', '', 'home', 'Главная', live || '') + a('#/tests', 'tests', 'tests', 'Тесты', pending || '', 'mark') +
      '<div class="grp-l">Доступ</div>' + a('#/codes', 'codes', 'key', 'Коды доступа', '') + a('#/groups', 'groups', 'users', 'Группы и студенты', '') + '</nav>' +
      '<div class="side-foot"><a href="./" target="_blank" rel="noopener">' + ic('link') + 'Страница студента</a><a href="#/settings" class="' + (r === 'settings' ? 'cur' : '') + '">' + ic('cog') + 'Настройки</a><button id="logout">' + ic('out') + 'Выйти</button><span class="ver">API ' + esc(ov.version || '?') + '</span></div></aside>' +
      '<div><div class="mobile-top"><button class="iconbtn" id="burger" aria-label="Меню">' + ic('menu') + '</button><a class="brand" href="#/"><span class="logo"><span>V</span></span><b>Verna Tests</b></a></div><main class="main" id="main">' + inner + '</main></div></div>';
    $('logout').onclick = function () { logout(); };
    $('burger').onclick = function (e) { e.stopPropagation(); $('sb').classList.toggle('open'); };
    document.querySelector('.main').onclick = function () { $('sb').classList.remove('open'); };
  }

  function render() {
    if (!T.token) return screenLogin();
    clearInterval(T.timer);
    var r = route();
    if (r[0] !== 'test') { T.present = false; closeDrawer(); }
    var pages = { '': home, tests: testsPage, import: importPage, codes: codesPage, groups: groupsPage, settings: settingsPage, test: testPage, preview: previewPage };
    (pages[r[0]] || home)(r[1]);
  }
  window.addEventListener('hashchange', render);

  function head(title, sub, actions, crumb) {
    return (crumb ? '<div class="crumb">' + crumb + '</div>' : '') + '<div class="page-head"><div><h1>' + title + '</h1>' + (sub ? '<p>' + sub + '</p>' : '') + '</div><span class="spacer"></span><div class="row">' + (actions || '') + '</div></div>';
  }
  function kpi(v, l, accent) { return '<div class="kpi' + (accent ? ' accent' : '') + '"><b>' + v + '</b><span>' + l + '</span></div>'; }
  function testById(id) { return (T.ov.tests || []).filter(function (t) { return t.id === id; })[0]; }
  function testName(id) { var t = testById(id); return t ? t.title + (t.subtitle ? ' · ' + t.subtitle : '') : id; }

  /* ================================================================ home */
  function testCard(t) {
    var codes = T.ov.codes.filter(function (c) { return c.testId === t.id && c.active && String(c.group).toLowerCase() !== 'demo'; });
    return '<button class="tcard' + (t.status === 'archived' ? ' archived' : '') + '" data-go="#/test/' + esc(t.id) + '"><span class="course">' + esc(t.course || '') + '</span><h3>' + esc(t.title) + '</h3>' +
      '<span class="sub">' + esc(t.subtitle || '') + '</span><div class="meta"><span class="tag t-mute">' + t.minutes + ' мин</span><span class="tag t-mute">' + t.items + ' вопросов</span>' +
      (t.hasAudio ? '<span class="tag t-mute">Listening</span>' : '') + (t.hasWriting ? '<span class="tag t-mute">Письмо</span>' : '') + (t.live ? '<span class="tag t-live">' + t.live + ' пишут</span>' : '') + (t.pending ? '<span class="tag t-peach">' + t.pending + ' ждут оценки</span>' : '') +
      (t.status === 'legacy' ? '<span class="tag t-warn">старый .gs</span>' : '') + (t.status === 'archived' ? '<span class="tag t-mute">архив</span>' : '') + '</div>' +
      (codes.length ? '<div class="codes">' + codes.map(function (c) { return '<span class="code-pill on" title="Открыт для группы ' + esc(c.group) + '">' + esc(c.code) + '</span>'; }).join('') + '</div>' : '') +
      '<div class="stats" style="margin-top:12px"><div><b>' + t.done + '</b><span>сдали</span></div><div><b>' + (t.avg == null ? '—' : t.avg + '%') + '</b><span>средний балл</span></div><div><b>' + t.live + '</b><span>пишут сейчас</span></div></div></button>';
  }
  function bindGo() { Array.prototype.forEach.call(document.querySelectorAll('[data-go]'), function (b) { b.onclick = function () { location.hash = b.getAttribute('data-go'); }; }); }

  function home() {
    var ov = T.ov, tests = ov.tests.filter(function (t) { return t.status !== 'archived'; });
    tests.sort(function (a, b) { return (b.live - a.live) || (b.last || 0) - (a.last || 0) || String(a.title).localeCompare(b.title); });
    var live = tests.reduce(function (s, t) { return s + t.live; }, 0), pending = tests.reduce(function (s, t) { return s + t.pending; }, 0);
    var openCodes = ov.codes.filter(function (c) { return c.active && String(c.group).toLowerCase() !== 'demo'; });
    if (ov.expireError) setTimeout(function () { toast('Автоотправка не сработала: ' + ov.expireError, 9000); }, 400);
    var hr = new Date().getHours(), hi = hr < 12 ? 'Доброе утро' : hr < 18 ? 'Добрый день' : 'Добрый вечер';
    var h = head(hi, live ? 'Сейчас тест пишут ' + live + ' студ. — результаты обновляются сами.' : 'Все тесты и результаты групп.', '<a class="btn ghost" href="#/codes">' + ic('key') + ' Коды доступа</a>') +
      '<div class="kpis">' + kpi(live, 'пишут сейчас', live > 0) + kpi(pending, 'письменных работ ждут оценки') + kpi(openCodes.length, 'кодов открыто для групп') + kpi(tests.length, 'тестов') + '</div>';
    if (openCodes.length > 6) h += '<div class="note warn">Открыто ' + openCodes.length + ' кодов. Закройте коды прошедших тестов в разделе <a href="#/codes">Коды доступа</a>, чтобы туда никто не зашёл случайно.</div>';
    h += tests.length ? '<div class="tests-grid">' + tests.map(testCard).join('') + '</div>' :
      '<div class="empty"><b>Тестов пока нет</b>Нажмите «Добавить тест» и вставьте JSON, который подготовил Claude.</div>';
    layout(h); bindGo();
  }

  /* ================================================================ one test: results */
  function testPage(id) {
    var t = testById(id);
    if (!t) { layout('<div class="empty"><b>Тест не найден</b><a href="#/">На главную</a></div>'); return; }
    if (!T.data[id]) {
      layout(head(esc(t.title), esc(t.subtitle), '', '<a href="#/">Главная</a> / тест') + '<div class="loading-screen"><span class="spinner"></span></div>');
      loadTest(id).then(function () { if (route()[1] === id) testPage(id); }).catch(fail);
      return;
    }
    T.cur = id; prepare(id); renderTestPage();
    T.timer = setInterval(function () {
      if (!T.auto || T.present || route()[1] !== id) return;
      if (document.activeElement && /TEXTAREA|INPUT/.test(document.activeElement.tagName)) return;
      loadTest(id, true).then(function () { if (route()[1] === id) { prepare(id); renderBody(); if (T.openId) openStudent(T.openId, true); } });
    }, 15000);
  }

  function loadTest(id, silent) {
    return tcall('testData', { testId: id }, { retries: silent ? 0 : 1 }).then(function (r) { T.data[id] = r; return r; }).catch(function (e) { if (!silent) throw e; });
  }

  function prepare(id) {
    var d = T.data[id], test = d.test, n = 0;
    T.items = []; T.maxPts = 0;
    test.sections.forEach(function (sec) {
      sec.blocks.forEach(function (bl) {
        bl.items.forEach(function (it) { n++; it._n = n; it._sec = sec.key; it._block = bl.title || sec.title; it._audio = bl.audio || null; T.maxPts += ptsOf(it); T.items.push(it); });
      });
    });
    T.writeItems = T.items.filter(function (it) { return it.type === 'write'; });
    var groups = {};
    d.attempts.forEach(function (a) { groups[a.group] = 1; });
    T.groups = Object.keys(groups).sort();
    if (T.group !== '__all' && T.groups.indexOf(T.group) < 0) T.group = '__all';
    if (T.groupFor !== id) {
      T.groupFor = id; T.tab = 'results'; T.openId = null;
      var real = T.groups.filter(function (g) { return g.toLowerCase() !== 'demo'; });
      T.group = real.length === 1 ? real[0] : '__all';
    }
  }

  function visible() {
    return T.data[T.cur].attempts.filter(function (a) { return T.group === '__all' || a.group === T.group; })
      .sort(function (a, b) { return a.name.localeCompare(b.name); });
  }
  function counted() { return visible().filter(function (a) { return a.status !== 'VOID' && a.status !== 'IN_PROGRESS'; }); }
  function pendingWrites(a) { return T.writeItems.filter(function (it) { return ((a.detail || {})[it.id] || {}).pending; }).length; }
  function answeredCount(a) {
    var ans = a.answers || {};
    return T.items.filter(function (it) {
      var v = ans[it.id];
      if (it.type === 'write') return R.words(v) > 0;
      if (Array.isArray(v)) return v.join('').trim() !== '';
      return v != null && v !== '';
    }).length;
  }

  function statusOf(a) {
    var live = a.status === 'IN_PROGRESS', over = live && T.data[T.cur] && a.startedAt + T.data[T.cur].test.minutes * 60000 < (T.data[T.cur].serverNow || Date.now());
    if ((a.flags || {}).expired_auto || (a.events || []).some(function (e) { return e.e === 'expired_auto'; })) return ['сдано автоматически', 't-warn'];
    if (over) return ['время вышло, не отправил', 't-warn'];
    return STATUS[a.status] || [a.status, 't-mute'];
  }

  function integrity(a) {
    var f = a.flags || {};
    if (a.status === 'VOID') return ['—', 't-mute', ''];
    var bad = a.status === 'STOPPED' || f.translator || f.late;
    var notes = [];
    if (a.strikes) notes.push(a.strikes + ' уход(а) со страницы');
    if (f.translator) notes.push('переводчик');
    if (f.copy || f.cut) notes.push('копирование');
    if (f.paste) notes.push('вставка');
    if (f.longinput) notes.push('длинный ввод');
    if (f.rightclick) notes.push('правый клик');
    if (f.key) notes.push('горячие клавиши');
    if (f.resumed) notes.push('перезаход');
    if (f.late) notes.push('поздняя отправка');
    if (f.early) notes.push('ответы на аудирование до прослушивания: ' + f.early);
    if (f.audio_cut) notes.push('прервал аудио: ' + f.audio_cut);
    if (f.audio_error) notes.push('аудио не загрузилось: ' + f.audio_error);
    if (bad) return ['нарушение', 't-bad', notes.join(', ')];
    if (notes.length) return ['проверить', 't-warn', notes.join(', ')];
    return ['чисто', 't-ok', ''];
  }

  function renderTestPage() {
    var d = T.data[T.cur], test = d.test, id = T.cur;
    var codes = T.ov.codes.filter(function (c) { return c.testId === id; });
    var grpOpts = '<option value="__all"' + (T.group === '__all' ? ' selected' : '') + '>Все группы</option>' + T.groups.map(function (g) { return '<option' + (g === T.group ? ' selected' : '') + '>' + esc(g) + '</option>'; }).join('');
    var h = '<div class="hide-present">' + head(esc(test.title) + (test.subtitle ? ' <span class="sub">' + esc(test.subtitle) + '</span>' : ''), esc(test.course || ''),
      '<select class="field" id="grp" style="width:auto;padding:8px 32px 8px 12px;font-size:14px">' + grpOpts + '</select>' +
      '<label class="switch small" title="Обновлять каждые 15 секунд"><input type="checkbox" id="auto"' + (T.auto ? ' checked' : '') + '> Автообновление</label>' +
      '<button class="btn ghost sm" id="refresh">Обновить</button><a class="btn ghost sm" href="#/preview/' + esc(id) + '">Просмотр теста</a><button class="btn ghost sm" id="csv">Скачать CSV</button>',
      '<a href="#/tests">Тесты</a> / результаты') +
      '<div class="note row" style="gap:8px"><span class="muted">Коды:</span> ' + (codes.length ? codes.map(function (c) {
        return '<button class="code-pill' + (c.active ? ' on' : '') + '" style="border:0;cursor:pointer" data-copy="' + esc(studentLink(c.code)) + '" title="' + esc(c.group) + (c.active ? ' — открыт' : ' — закрыт') + '. Нажмите, чтобы скопировать ссылку">' + esc(c.code) + '</button>';
      }).join(' ') + '<span class="muted small">нажмите на код, чтобы скопировать ссылку</span>' : '<span class="muted">у этого теста ещё нет кода</span>') + '<span class="spacer"></span><button class="btn xs ghost" id="newcode">Новый код для теста</button></div>' +
      '<div id="kpis"></div><div class="tabs" id="tabs"></div></div><div id="body"></div>';
    layout(h);
    $('grp').onchange = function () { T.group = this.value; renderBody(); };
    $('auto').onchange = function () { T.auto = this.checked; };
    $('refresh').onclick = function () { loadTest(id).then(function () { prepare(id); renderBody(); toast('Обновлено'); }).catch(fail); };
    $('csv').onclick = exportCSV;
    $('newcode').onclick = function () { codeForm({ testId: id, group: T.group !== '__all' ? T.group : '', active: true }); };
    Array.prototype.forEach.call(document.querySelectorAll('[data-copy]'), function (b) { b.onclick = function () { copy(b.getAttribute('data-copy'), 'Ссылка для студентов скопирована'); }; });
    renderBody();
  }

  function renderBody() {
    if (!$('body')) return;
    var vis = visible(), done = counted();
    var live = vis.filter(function (a) { return a.status === 'IN_PROGRESS'; }).length;
    var scores = done.map(function (a) { return pct(a.score, a.max); }).sort(function (a, b) { return a - b; });
    var avg = scores.length ? Math.round(scores.reduce(function (s, x) { return s + x; }, 0) / scores.length) : 0;
    var med = scores.length ? scores[Math.floor((scores.length - 1) / 2)] : 0;
    var flagged = done.filter(function (a) { return integrity(a)[1] !== 't-ok'; }).length;
    var waiting = done.filter(function (a) { return pendingWrites(a) > 0; }).length;
    if ($('kpis')) $('kpis').innerHTML = '<div class="kpis">' + kpi(done.length, 'сдали') + kpi(live, 'пишут сейчас', live > 0) + kpi(done.length ? avg + '%' : '—', 'средний результат') +
      kpi(done.length ? med + '%' : '—', 'медиана') + kpi(flagged, 'проверить честность') + (T.writeItems.length ? kpi(waiting, 'письмо ждёт оценки') : '') + '</div>';
    if (T.tab === 'writing' && !T.writeItems.length) T.tab = 'results';
    function tab(k, l, c) { return '<button class="tab' + (T.tab === k ? ' cur' : '') + '" data-tab="' + k + '">' + l + (c ? '<span class="cnt">' + c + '</span>' : '') + '</button>'; }
    if ($('tabs')) {
      $('tabs').innerHTML = tab('results', 'Результаты') + (T.writeItems.length ? tab('writing', 'Письмо', waiting) : '') + tab('items', 'Разбор ошибок') + tab('lessons', 'По урокам');
      Array.prototype.forEach.call(document.querySelectorAll('[data-tab]'), function (b) { b.onclick = function () { T.tab = b.getAttribute('data-tab'); renderBody(); }; });
    }
    ({ results: renderResults, writing: renderWriting, items: renderItems, lessons: renderLessons })[T.tab]();
  }

  function renderResults() {
    var test = T.data[T.cur].test, vis = visible(), now = T.data[T.cur].serverNow || Date.now();
    if (!vis.length) { $('body').innerHTML = '<div class="empty"><b>Пока никто не начал тест</b>Дайте студентам ссылку с кодом — результаты появятся здесь сами.</div>'; return; }
    var keys = test.sections.map(function (s) { return s.key; });
    var h = '<p class="muted small" style="margin:0 0 10px">Нажмите на строку, чтобы открыть ответы студента. Пока студент пишет, балл считается «на лету».</p><div class="table-wrap"><table class="t"><tr><th>#</th><th>Студент</th><th>Статус</th><th>Ответов</th><th>Балл</th><th>%</th>' +
      keys.map(function (k) { return '<th>' + esc(k) + '</th>'; }).join('') + '<th>Время</th><th>Честность</th></tr>';
    vis.forEach(function (a, i) {
      var st = statusOf(a), ig = integrity(a), p = pct(a.score, a.max), live = a.status === 'IN_PROGRESS';
      var dur = live ? (now - a.startedAt) / 1000 : a.durationSec;
      var seen = live && a.lastSeen ? Math.round((now - a.lastSeen) / 1000) : null;
      var pw = pendingWrites(a);
      h += '<tr class="click" data-open="' + esc(a.attemptId) + '"><td class="muted">' + (i + 1) + '</td><td><b>' + esc(a.name) + '</b>' + (T.group === '__all' ? '<div class="muted small">' + esc(a.group) + '</div>' : '') + '</td>' +
        '<td><span class="tag ' + st[1] + '">' + st[0] + '</span>' + (pw && !live ? ' <span class="tag t-peach">письмо</span>' : '') + '</td>' +
        '<td class="nm prog">' + answeredCount(a) + ' / ' + T.items.length + (seen != null ? '<small>сохр. ' + (seen < 60 ? seen + ' с' : Math.round(seen / 60) + ' мин') + ' назад</small>' : '') + '</td>' +
        '<td class="nm"><b>' + (a.score == null ? '—' : a.score) + '</b> / ' + (a.max || T.maxPts) + '</td>' +
        '<td><div class="pct"><div class="bar ' + (p < 50 ? 'low' : p < 70 ? 'mid' : '') + '"><i style="width:' + p + '%"></i></div><span>' + p + '%</span></div></td>' +
        keys.map(function (k) { var s = (a.sections || {})[k]; return '<td class="nm">' + (s ? s.score + '/' + s.max : '—') + '</td>'; }).join('') +
        '<td class="nm">' + mmss(dur) + '</td><td><span class="tag ' + ig[1] + '">' + ig[0] + '</span>' + (ig[2] ? '<div class="muted small" style="max-width:260px">' + esc(ig[2]) + '</div>' : '') + '</td></tr>';
    });
    $('body').innerHTML = h + '</table></div>';
    Array.prototype.forEach.call(document.querySelectorAll('[data-open]'), function (r) { r.onclick = function () { openStudent(r.getAttribute('data-open')); }; });
  }

  function rubricHtml(it) { return it.rubric && it.rubric.length ? '<ul class="rubric">' + it.rubric.map(function (r) { return '<li>' + esc(r) + '</li>'; }).join('') + '</ul>' : ''; }

  function writeCard(a, it, withName) {
    var d = (a.detail || {})[it.id] || {}, txt = (a.answers || {})[it.id] || '', n = R.words(txt), pts = ptsOf(it);
    var has = (a.overrides || {}).hasOwnProperty(it.id), live = a.status === 'IN_PROGRESS', cur = has ? Number(a.overrides[it.id]) : null;
    var range = (it.minWords || '') + (it.maxWords ? '–' + it.maxWords : '');
    var h = '<div class="wcard' + (n && !has && !live ? ' todo' : '') + '"><div class="row">' + (withName ? '<b style="font-size:16px">' + esc(a.name) + '</b>' : '') +
      '<span class="tag ' + (n < (it.minWords || 0) ? 't-warn' : 't-ok') + '">' + n + ' слов' + (range ? ' (нужно ' + range + ')' : '') + '</span>' + (live ? '<span class="tag t-live">ещё пишет</span>' : '') +
      '<span class="spacer"></span><b style="font-size:18px">' + (has ? cur + ' / ' + pts : (n ? 'не оценено' : 'нет текста')) + '</b></div>' +
      '<div class="essay">' + (txt ? esc(txt) : '<span class="muted">—</span>') + '</div>';
    if (n && !live) {
      h += '<div class="scores">';
      for (var s = 0; s <= pts; s++) h += '<button class="sbtn' + (cur === s ? ' cur' : '') + '" data-score="' + s + '" data-att="' + esc(a.attemptId) + '" data-id="' + esc(it.id) + '">' + s + '</button>';
      if (has) h += '<button class="btn soft xs" data-score="" data-att="' + esc(a.attemptId) + '" data-id="' + esc(it.id) + '">сбросить</button>';
      h += '</div>';
    }
    return h + '</div>';
  }

  function bindScores() {
    Array.prototype.forEach.call(document.querySelectorAll('[data-score]'), function (b) {
      b.onclick = function () { var v = b.getAttribute('data-score'); act(tcall('override', { attemptId: b.getAttribute('data-att'), itemId: b.getAttribute('data-id'), value: v === '' ? null : Number(v) })); };
    });
  }

  function renderWriting() {
    var vis = visible().filter(function (a) { return a.status !== 'VOID'; });
    if (!vis.length) { $('body').innerHTML = '<div class="empty"><b>Текстов пока нет</b>Они появятся, когда студенты начнут писать.</div>'; return; }
    var h = '<div class="note">Тексты видны, пока студенты пишут. Оценку ставьте после сдачи: нажмите число — балл сразу добавится к результату.</div>';
    T.writeItems.forEach(function (it) { h += '<h3 style="font-size:16px;margin:16px 0 4px">' + esc(it.q) + '</h3>' + rubricHtml(it); vis.forEach(function (a) { h += writeCard(a, it, true); }); });
    $('body').innerHTML = h; bindScores();
  }

  function fmtAnswer(it, ans) {
    if (ans == null || ans === '' || (Array.isArray(ans) && !ans.join(''))) return '';
    if (it.type === 'mc' || it.type === 'write') return String(ans);
    if (it.type === 'gap') return ans.map(function (x) { return x || '…'; }).join(' / ');
    if (it.type === 'order') return ans.join(' ') + (it.end || '');
    return JSON.stringify(ans);
  }
  function fmtCorrect(it) {
    if (it.type === 'mc') return it.a;
    if (it.type === 'gap') return it.blanks.map(function (b) { return b.accept.join(' | '); }).join(' / ');
    if (it.type === 'order') return it.accept.map(function (s) { return s + (it.end || ''); }).join('  или  ');
    return 'оценивает учитель';
  }
  function fmtQ(it) {
    return esc(it.q).replace(/\{(\d+)\}/g, '<b>____</b>').replace(/_{3,}/g, '<b>____</b>') +
      (it.type === 'order' ? '<div class="muted small">Слова: ' + esc(it.tokens.join(' · ')) + '</div>' : '');
  }

  function renderItems() {
    var done = counted();
    if (!done.length) { $('body').innerHTML = '<div class="empty"><b>Разбор появится после первой сданной работы</b></div>'; return; }
    var stats = T.items.map(function (it) {
      var ok = 0, sum = 0, wrong = {}, empty = [];
      done.forEach(function (a) {
        var d = (a.detail || {})[it.id]; sum += got(d, it);
        if (it.type === 'write') return;
        if (d && d.ok) { ok++; return; }
        var f = fmtAnswer(it, (a.answers || {})[it.id]);
        if (!f) empty.push(a.name); else (wrong[f] = wrong[f] || []).push(a.name);
      });
      return { it: it, ok: ok, p: pct(sum, done.length * ptsOf(it)), wrong: wrong, empty: empty, avg: Math.round(10 * sum / done.length) / 10 };
    }).sort(function (a, b) { return a.p - b.p || a.it._n - b.it._n; });
    var h = '<div class="row" style="margin-bottom:12px"><b>' + done.length + ' работ · от самого трудного вопроса</b><span class="spacer"></span>' +
      '<label class="switch small"><input type="checkbox" id="hn"' + (T.hideNames ? ' checked' : '') + '> скрыть имена</label>' +
      '<button class="btn ' + (T.present ? 'danger' : 'ghost') + ' sm" id="pres">' + (T.present ? 'Выйти из показа (Esc)' : 'Показать классу') + '</button></div>';
    var hardest = stats.filter(function (s) { return s.p < 70 && s.it.type !== 'write'; });
    if (hardest.length && !T.present) h += '<div class="callout">Повторить в первую очередь: <b>' + hardest.slice(0, 5).map(function (s) { return '№' + s.it._n + ' (' + s.p + '%)'; }).join(', ') + '</b></div>';
    stats.forEach(function (s) {
      var cls = s.p < 50 ? 'low' : s.p < 80 ? 'mid' : 'high', lessons = T.data[T.cur].test.lessons || {};
      h += '<div class="itemcard ' + cls + '"><div class="ihead"><span class="inum">' + s.it._n + '</span><div class="iq">' + fmtQ(s.it) +
        '<div class="muted small hide-present" style="font-weight:600">' + esc(s.it._sec + ' · ' + s.it._block) + (s.it.lesson != null ? ' · ' + esc(lessons[s.it.lesson] || 'урок ' + s.it.lesson) : '') + '</div></div><span class="ipct">' + s.p + '%</span></div>';
      if (s.it.type === 'write') { h += '<div class="correct">Средний балл: <span class="k">' + s.avg + ' / ' + ptsOf(s.it) + '</span></div></div>'; return; }
      h += '<div class="correct">Правильно: <span class="k">' + esc(fmtCorrect(s.it)) + '</span> <span class="muted">' + s.ok + ' из ' + done.length + '</span></div>';
      var keys = Object.keys(s.wrong);
      if (keys.length || s.empty.length) {
        h += '<div class="wrongs">' + keys.map(function (k) { return '<div><span class="ans">' + esc(k) + '</span> — ' + (T.hideNames ? s.wrong[k].length + ' чел.' : esc(s.wrong[k].join(', '))) + '</div>'; }).join('') +
          (s.empty.length ? '<div><span class="ans" style="background:var(--paper-2)">без ответа</span> — ' + (T.hideNames ? s.empty.length + ' чел.' : esc(s.empty.join(', '))) + '</div>' : '') + '</div>';
      }
      h += '</div>';
    });
    $('body').innerHTML = h;
    $('hn').onchange = function () { T.hideNames = this.checked; renderItems(); };
    $('pres').onclick = togglePresent;
  }
  function togglePresent() {
    T.present = !T.present;
    try { if (T.present) document.documentElement.requestFullscreen().catch(function () {}); else if (document.fullscreenElement) document.exitFullscreen(); } catch (e) {}
    document.querySelector('.app').classList.toggle('present', T.present);
    renderItems();
  }

  function renderLessons() {
    var done = counted(), lessons = T.data[T.cur].test.lessons || {};
    if (!done.length) { $('body').innerHTML = '<div class="empty"><b>Анализ по урокам появится после первых сданных работ</b></div>'; return; }
    var keys = Object.keys(lessons);
    if (!keys.length) { $('body').innerHTML = '<div class="empty"><b>В тесте не указаны уроки</b>Добавьте поле lessons и lesson у вопросов.</div>'; return; }
    function lp(list, L) {
      var ok = 0, all = 0;
      list.forEach(function (a) { T.items.forEach(function (it) { if (String(it.lesson) === String(L)) { all += ptsOf(it); ok += got((a.detail || {})[it.id], it); } }); });
      return all ? pct(ok, all) : null;
    }
    var rows = keys.map(function (L) { return { L: L, p: lp(done, L) }; }).filter(function (x) { return x.p != null; }).sort(function (a, b) { return a.p - b.p; });
    var h = rows.length ? '<div class="callout">Слабее всего: <b>' + esc(lessons[rows[0].L]) + '</b> — ' + rows[0].p + '%</div>' : '';
    h += '<div class="table-wrap"><table class="t"><tr><th>Урок / тема</th><th>Группа</th>' + done.map(function (a) { return '<th>' + esc(T.hideNames ? '•' : a.name.split(' ')[0]) + '</th>'; }).join('') + '</tr>';
    keys.forEach(function (L) {
      var gp = lp(done, L); if (gp == null) return;
      h += '<tr><td><b>' + esc(lessons[L]) + '</b></td><td><div class="pct"><div class="bar ' + (gp < 50 ? 'low' : gp < 70 ? 'mid' : '') + '"><i style="width:' + gp + '%"></i></div><span>' + gp + '%</span></div></td>' +
        done.map(function (a) { var p = lp([a], L); return '<td class="nm" style="' + (p < 50 ? 'color:var(--bad);font-weight:800' : '') + '">' + p + '%</td>'; }).join('') + '</tr>';
    });
    $('body').innerHTML = h + '</table></div>';
  }

  /* ---------- one student (drawer) ---------- */
  var EV = { start: 'начал тест', hidden: 'ушёл со страницы', visible: 'вернулся', blur: 'окно потеряло фокус', focus: 'фокус вернулся', strike: 'ПРЕДУПРЕЖДЕНИЕ', copy: 'копирование', cut: 'вырезание', paste: 'вставка',
    rightclick: 'правый клик', drop: 'перетаскивание', key: 'горячая клавиша', printscreen: 'Print Screen', fs_exit: 'вышел из полного экрана', unload: 'закрыл/обновил страницу', resumed: 'перезашёл в тест', resumed_client: 'продолжил после перезахода',
    translator: 'ПЕРЕВОДЧИК', longinput: 'длинный ввод', finish: 'нажал «Send»', timeout: 'время вышло', stopped: 'тест остановлен', voided_by_teacher: 'аннулировано учителем', finished_by_teacher: 'завершено учителем', expired_on_resume: 'время вышло при перезаходе', expired_auto: 'СДАНО АВТОМАТИЧЕСКИ (время вышло, страница была закрыта)',
    play: 'включил аудио', audio_end: 'аудио доиграло до конца', audio_cut: 'АУДИО ПРЕРВАНО', audio_error: 'АУДИО НЕ ЗАГРУЗИЛОСЬ', audio_dl_fail: 'аудио: запасной источник', early: 'ответил на аудирование до прослушивания', grant_play: 'учитель дал +1 прослушивание' };
  var BAD_EV = { strike: 1, translator: 1, audio_cut: 1, paste: 1, audio_error: 1 };

  function closeDrawer() { T.openId = null; if ($('drawer')) $('drawer').innerHTML = ''; }

  function openStudent(id, refresh) {
    var a = T.data[T.cur].attempts.filter(function (x) { return x.attemptId === id; })[0];
    if (!a) { closeDrawer(); return; }
    var panel = document.querySelector('.drawer .panel'), keep = refresh && panel ? panel.scrollTop : 0;
    T.openId = id;
    var st = statusOf(a), ig = integrity(a), test = T.data[T.cur].test, live = a.status === 'IN_PROGRESS';
    var h = '<div class="drawer" id="dbg"><div class="panel"><div class="dhead"><div class="row"><h2 style="flex:1;font-size:22px">' + esc(a.name) + '</h2><button class="btn ghost sm" id="dclose">Закрыть</button></div>' +
      '<div class="row" style="margin-top:10px"><span class="tag ' + st[1] + '">' + st[0] + '</span><span class="tag ' + ig[1] + '">' + ig[0] + '</span>' +
      '<b style="font-size:18px">' + (a.score == null ? '—' : a.score) + ' / ' + (a.max || T.maxPts) + '</b>' +
      '<span class="muted small">группа ' + esc(a.group) + ' · код ' + esc(a.code) + ' · ответов ' + answeredCount(a) + '/' + T.items.length + ' · время ' + mmss(live ? (T.data[T.cur].serverNow - a.startedAt) / 1000 : a.durationSec) + ' · начал ' + fmtDate(a.startedAt, true) + '</span></div>' +
      (ig[2] ? '<div class="note" style="margin-top:10px">Сигналы: ' + esc(ig[2]) + '</div>' : '') + '<div class="row" style="margin-top:10px">';
    if (live) {
      h += '<button class="btn sm" id="dfin">Завершить попытку сейчас</button>';
      Object.keys(test.audio || {}).forEach(function (aid) {
        var used = Number((a.plays || {})[aid]) || 0, g = Number((a.grants || {})[aid]) || 0;
        h += '<button class="btn ghost sm" data-grant="' + esc(aid) + '">+1 прослушивание «' + esc((test.audio[aid] || {}).title || aid) + '» <span class="muted">(было ' + used + (g ? ', +' + g : '') + ')</span></button>';
      });
    }
    if (a.status !== 'VOID') h += '<button class="btn danger sm" id="dvoid">Аннулировать и разрешить пересдачу</button>';
    if (a.status === 'VOID' || String(a.group).toLowerCase() === 'demo') h += '<button class="btn ghost sm" id="ddel">Удалить запись</button>';
    h += '</div></div><div class="dbody">';
    test.sections.forEach(function (sec) {
      var s = (a.sections || {})[sec.key];
      h += '<h3>' + esc(sec.key + ' · ' + sec.title) + (s ? ' — ' + s.score + '/' + s.max : '') + '</h3>';
      T.items.filter(function (it) { return it._sec === sec.key; }).forEach(function (it) {
        if (it.type === 'write') { h += '<div style="margin-top:8px"><b>' + it._n + '.</b> ' + esc(it.q) + rubricHtml(it) + writeCard(a, it, false) + '</div>'; return; }
        var d = (a.detail || {})[it.id] || {}, ans = fmtAnswer(it, (a.answers || {})[it.id]), ov = (a.overrides || {}).hasOwnProperty(it.id);
        h += '<div class="ans-row"><span class="mark ' + (d.ok ? 'ok' : 'no') + '">' + (d.ok ? '✓' : '✗') + '</span><div><div><b>' + it._n + '.</b> ' + fmtQ(it) + '</div>' +
          '<div style="margin-top:4px">Ответ: <b>' + (ans ? esc(ans) : '<span class="muted">нет ответа</span>') + '</b>' + (d.ok ? '' : ' · правильно: <b>' + esc(fmtCorrect(it)) + '</b>') + '</div>' +
          (ov ? '<div class="ovr">оценено вручную (автопроверка: ' + (d.auto ? 'верно' : 'неверно') + ')</div>' : '') + '</div>' +
          '<div class="row" style="gap:6px">' + (d.ok ? '<button class="btn ghost xs" data-ov="0" data-id="' + esc(it.id) + '">Не засчитать</button>' : '<button class="btn xs" data-ov="1" data-id="' + esc(it.id) + '">Засчитать</button>') +
          (ov ? '<button class="btn soft xs" data-ov="" data-id="' + esc(it.id) + '">Авто</button>' : '') + '</div></div>';
      });
    });
    var evs = (a.events || []).filter(function (e) { return e.e !== 'ans'; });
    h += '<h3>Журнал действий</h3><div class="log">' + (evs.length ? evs.map(function (e) {
      var label = EV[e.e] || e.e;
      return '<span class="' + (BAD_EV[e.e] ? 'bad' : '') + '">' + mmss(e.t / 1000) + '  ' + esc(label) + (e.why ? ' — ' + esc(e.why) : '') + (e.ms ? ' (' + Math.round(e.ms / 1000) + ' с)' : '') + (e.k ? ' ' + esc(e.k) : '') +
        (e.e === 'play' ? ' (' + e.n + '-й раз)' : '') + (e.e === 'early' ? ' ' + esc(e.id) : '') + '</span>';
    }).join('<br>') : 'пусто') + '</div><p class="muted small">Устройство: ' + esc(a.device) + '</p></div></div></div>';
    $('drawer').innerHTML = h;
    if (keep) document.querySelector('.drawer .panel').scrollTop = keep;
    $('dclose').onclick = closeDrawer;
    $('dbg').onclick = function (e) { if (e.target.id === 'dbg') closeDrawer(); };
    if ($('dfin')) $('dfin').onclick = function () { ask('Завершить попытку?', 'Тест студента будет отправлен с текущими ответами.', 'Завершить').then(function (y) { if (y) act(tcall('finishAttempt', { attemptId: a.attemptId })); }); };
    if ($('dvoid')) $('dvoid').onclick = function () { ask('Аннулировать попытку?', 'Студент сможет пройти тест заново с тем же кодом. Эта попытка не войдёт в статистику.', 'Аннулировать', true).then(function (y) { if (y) act(tcall('voidAttempt', { attemptId: a.attemptId })); }); };
    if ($('ddel')) $('ddel').onclick = function () { ask('Удалить запись?', 'Строка будет удалена из таблицы Attempts. Отменить нельзя.', 'Удалить', true).then(function (y) { if (y) act(tcall('deleteAttempt', { attemptId: a.attemptId }), true); }); };
    Array.prototype.forEach.call(document.querySelectorAll('[data-grant]'), function (b) {
      b.onclick = function () { act(tcall('grantPlay', { attemptId: a.attemptId, audioId: b.getAttribute('data-grant') }).then(function (r) { toast('Готово: студент увидит +1 прослушивание в течение ~10 секунд.', 4000); return r; })); };
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-ov]'), function (b) {
      b.onclick = function () { var v = b.getAttribute('data-ov'); act(tcall('override', { attemptId: a.attemptId, itemId: b.getAttribute('data-id'), value: v === '' ? null : v === '1' })); };
    });
    bindScores();
  }
  function act(p, close) {
    p.then(function () { if (close) closeDrawer(); return loadTest(T.cur); }).then(function () { prepare(T.cur); renderBody(); if (T.openId) openStudent(T.openId, true); loadOverview(); }).catch(fail);
  }

  function exportCSV() {
    var test = T.data[T.cur].test, keys = test.sections.map(function (s) { return s.key; });
    var rows = [['Name', 'Group', 'Status', 'Score', 'Max', '%'].concat(keys).concat(['Minutes', 'Integrity', 'Signals']).concat(T.items.map(function (it) { return 'Q' + it._n + ' (' + it.id + ')'; }))];
    visible().forEach(function (a) {
      var ig = integrity(a);
      rows.push([a.name, a.group, a.status, a.score, a.max, pct(a.score, a.max)].concat(keys.map(function (k) { var s = (a.sections || {})[k]; return s ? s.score : ''; }))
        .concat([a.durationSec ? Math.round(a.durationSec / 6) / 10 : '', ig[0], ig[2]]).concat(T.items.map(function (it) { return got((a.detail || {})[it.id], it); })));
    });
    var csv = rows.map(function (r) { return r.map(function (v) { v = v == null ? '' : String(v); return /[",;\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(';'); }).join('\r\n');
    download(test.id + '-results.csv', '\ufeff' + csv, 'text/csv;charset=utf-8');
  }

  /* ================================================================ tests list */
  function testsPage() {
    var tests = T.ov.tests.slice().sort(function (a, b) { return (a.status === 'archived') - (b.status === 'archived') || String(a.course).localeCompare(b.course) || String(a.title).localeCompare(b.title); });
    var legacy = tests.filter(function (t) { return t.status === 'legacy'; }).length;
    var h = head('Тесты и результаты', 'Нажмите на тест, чтобы открыть результаты. Ключи ответов хранятся только в Google-таблице.', '<a class="btn" href="#/import">' + ic('plus') + ' Добавить тест</a>');
    if (legacy) h += '<div class="note">⚠ ' + legacy + ' тест(а) ещё живут в старых файлах Tests_*.gs. Откройте Apps Script, выберите функцию <b>migrateLegacyTests</b> → «Выполнить». После этого старые файлы можно удалить.</div>';
    if (!tests.length) h += '<div class="empty"><b>Тестов пока нет</b><a class="btn dark" href="#/import">Добавить первый</a></div>';
    else h += '<div class="table-wrap"><table class="t"><tr><th>Тест</th><th>Вопросов</th><th>Время</th><th>Сдали</th><th>Средний</th><th>Статус</th><th></th></tr>' + tests.map(function (t) {
      var st = t.status === 'archived' ? '<span class="tag t-mute">в архиве</span>' : t.status === 'legacy' ? '<span class="tag t-warn">старый .gs</span>' : (t.live ? '<span class="tag t-live">' + t.live + ' пишут</span>' : '<span class="tag t-ok">активен</span>');
      return '<tr class="click" data-row="' + esc(t.id) + '"><td><b>' + esc(t.title) + '</b> <span class="muted">' + esc(t.subtitle) + '</span><div class="muted small">' + esc(t.course) + ' <span class="code-font" style="opacity:.7">' + esc(t.id) + '</span></div></td><td class="nm">' + t.items + (t.max !== t.items ? ' <span class="muted">(' + t.max + ' б.)</span>' : '') + '</td><td class="nm">' + t.minutes + ' мин</td>' +
        '<td class="nm">' + t.done + (t.pending ? ' <span class="tag t-peach">' + t.pending + ' ждут</span>' : '') + '</td><td class="nm">' + (t.avg == null ? '—' : t.avg + '%') + '</td><td>' + st + '</td><td class="acts">' +
        '<a class="btn xs ghost" href="#/preview/' + esc(t.id) + '">Просмотр</a> <button class="btn xs ghost" data-edit="' + esc(t.id) + '">Изменить</button> <button class="btn xs ghost" data-dl="' + esc(t.id) + '">JSON</button> ' +
        (t.status !== 'legacy' ? '<button class="btn xs ghost" data-arch="' + esc(t.id) + '" data-st="' + (t.status === 'archived' ? 'active' : 'archived') + '">' + (t.status === 'archived' ? 'Вернуть' : 'В архив') + '</button> ' : '') +
        (t.status !== 'legacy' && !t.done && !t.live ? '<button class="btn xs danger" data-del="' + esc(t.id) + '">Удалить</button>' : '') + '</td></tr>';
    }).join('') + '</table></div>';
    layout(h);
    Array.prototype.forEach.call(document.querySelectorAll('[data-row]'), function (r) { r.onclick = function (e) { if (e.target.closest('.acts')) return; location.hash = '#/test/' + r.getAttribute('data-row'); }; });
    Array.prototype.forEach.call(document.querySelectorAll('[data-dl]'), function (b) {
      b.onclick = function () { tcall('getTest', { id: b.getAttribute('data-dl') }).then(function (r) { download(r.test.id + '.json', JSON.stringify(r.test, null, 2), 'application/json'); }).catch(fail); };
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-edit]'), function (b) {
      b.onclick = function () { tcall('getTest', { id: b.getAttribute('data-edit') }).then(function (r) { T.draft = JSON.stringify(r.test, null, 2); location.hash = '#/import'; }).catch(fail); };
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-arch]'), function (b) {
      b.onclick = function () { tcall('setTestStatus', { id: b.getAttribute('data-arch'), status: b.getAttribute('data-st') }).then(loadOverview).then(testsPage).catch(fail); };
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-del]'), function (b) {
      b.onclick = function () {
        var id = b.getAttribute('data-del');
        ask('Удалить тест ' + id + '?', 'Тест исчезнет из таблицы Tests. Удалить можно только тест, который ещё никто не проходил.', 'Удалить', true).then(function (y) {
          if (y) tcall('deleteTest', { id: id }).then(loadOverview).then(function () { toast('Тест удалён'); testsPage(); }).catch(fail);
        });
      };
    });
  }

  /* ================================================================ import / edit a test */
  function parseTestText(txt) {
    txt = String(txt || '').trim();
    if (!txt) throw new Error('Вставьте текст теста.');
    try { return { test: JSON.parse(txt), js: false }; } catch (e) { /* maybe an old .gs file */ }
    var a = txt.indexOf('{'), b = txt.lastIndexOf('}');
    if (a < 0 || b < a) throw new Error('Не похоже на тест: нет фигурных скобок { }.');
    var body = txt.slice(a, b + 1);
    try { return { test: JSON.parse(body), js: false }; } catch (e) { /* JS object literal */ }
    try { return { test: (new Function('"use strict";return (' + body + ');'))(), js: true }; }
    catch (e) { throw new Error('Не удалось прочитать текст: ' + e.message + '. Нужен JSON (лучше всего — тот, что подготовил Claude).'); }
  }

  function importPage() {
    var draft = T.draft || '';
    var h = head('Добавить или изменить тест', 'Вставьте JSON теста (его готовит Claude по вашему запросу) или откройте файл .json. Затем «Проверить» → посмотрите предпросмотр → «Сохранить».', '', '<a href="#/tests">Тесты</a> / импорт') +
      '<div class="card flat"><div class="row" style="margin-bottom:10px"><label class="btn soft sm" style="cursor:pointer">Открыть файл .json<input type="file" id="file" accept=".json,.txt,.js,.gs,application/json" hidden></label>' +
      '<button class="btn soft sm" id="tpl">Пример формата</button><span class="spacer"></span><span class="muted small" id="len"></span></div>' +
      '<textarea class="field code-font" id="json" rows="16" spellcheck="false" placeholder="{ &quot;id&quot;: &quot;bloom-pt6&quot;, &quot;title&quot;: &quot;Progress test 6&quot;, … }">' + esc(draft) + '</textarea>' +
      '<div class="row" style="margin-top:12px"><button class="btn ghost" id="check">Проверить</button><button class="btn" id="save" disabled>Сохранить тест</button><span class="spacer"></span><a class="muted small" href="#/tests">Отмена</a></div>' +
      '<div id="res" style="margin-top:14px"></div></div><div id="pv" style="margin-top:18px"></div>';
    layout(h);
    var parsed = null;
    var setLen = function () { $('len').textContent = $('json').value.length ? $('json').value.length.toLocaleString('ru-RU') + ' символов' : ''; };
    setLen();
    $('json').oninput = function () { parsed = null; $('save').disabled = true; setLen(); T.draft = this.value; };
    $('file').onchange = function () {
      var f = this.files[0]; if (!f) return;
      var rd = new FileReader(); rd.onload = function () { $('json').value = rd.result; T.draft = rd.result; setLen(); check(); }; rd.readAsText(f, 'utf-8');
    };
    $('tpl').onclick = function () {
      fetch('examples/demo-test.json').then(function (r) { return r.text(); }).then(function (t) { $('json').value = t; T.draft = t; setLen(); check(); }).catch(function () { alert('Файл примера не найден.'); });
    };
    $('check').onclick = check;
    $('save').onclick = function () { if (parsed) save(parsed, false); };
    if (draft) check();

    function check() {
      $('pv').innerHTML = ''; $('save').disabled = true; parsed = null;
      var p;
      try { p = parseTestText($('json').value); } catch (e) { $('res').innerHTML = '<div class="errlist">' + esc(e.message) + '</div>'; return; }
      var v = F.validate(p.test), s = F.stats(p.test), exists = !!testById(p.test.id);
      var h2 = '';
      if (v.errors.length) h2 += '<div class="errlist">Нужно исправить (' + v.errors.length + '):<ul>' + v.errors.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></div>';
      else h2 += '<div class="oklist">✓ Тест в порядке: «' + esc(p.test.title) + (p.test.subtitle ? ' · ' + esc(p.test.subtitle) : '') + '» — ' + s.items + ' вопросов, ' + s.points + ' баллов, ' + p.test.minutes + ' минут.' +
        (exists ? '<br>⚠ Тест с id <b>' + esc(p.test.id) + '</b> уже есть — при сохранении он будет заменён (результаты студентов останутся).' : '') + (p.js ? '<br>Текст был в формате JS (из старого .gs) — сохранится как JSON.' : '') + '</div>';
      if (v.warnings.length) h2 += '<div class="note" style="margin-top:10px">Замечания (можно сохранить и так):<ul style="margin:6px 0 0">' + v.warnings.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></div>';
      $('res').innerHTML = h2;
      if (!v.errors.length) { parsed = p.test; $('save').disabled = false; $('save').textContent = exists ? 'Заменить тест' : 'Сохранить тест'; $('pv').innerHTML = previewHtml(JSON.parse(JSON.stringify(p.test))); bindPreview(); }
    }
    function save(test, overwrite) {
      $('save').disabled = true;
      tcall('saveTest', { test: test, overwrite: overwrite || !!testById(test.id) }).then(function () {
        T.draft = ''; delete T.data[test.id];
        return loadOverview();
      }).then(function () {
        var hasCode = T.ov.codes.some(function (c) { return c.testId === test.id; });
        toast('Тест сохранён ✓');
        if (!hasCode) {
          ask('Тест сохранён ✓', 'Создать для него код доступа, чтобы студенты могли начать?', 'Создать код').then(function (y) {
            if (y) codeForm({ testId: test.id, active: false, note: test.title + (test.subtitle ? ' · ' + test.subtitle : '') }, function () { location.hash = '#/tests'; });
            else location.hash = '#/tests';
          });
        } else location.hash = '#/tests';
      }).catch(function (e) { $('save').disabled = false; fail(e); });
    }
  }

  /* ================================================================ preview (with answer key) */
  function previewHtml(test, secIndex) {
    R.prepare(test, 'preview', true);
    secIndex = secIndex || 0;
    var tabs = test.sections.map(function (s, i) { return '<button class="tab' + (i === secIndex ? ' cur' : '') + '" data-pvsec="' + i + '">' + esc(s.key + ' · ' + s.title) + '</button>'; }).join('');
    var sec = test.sections[secIndex], body = R.sectionHead(sec);
    sec.blocks.forEach(function (bl) {
      body += R.blockHead(bl);
      if (bl.audio) {
        var au = (test.audio || {})[bl.audio] || {};
        body += '<div class="player" style="grid-template-columns:1fr"><div><div class="pt">🎧 ' + esc(au.title || bl.audio) + ' · ' + (bl.plays || 2) + ' прослушивания</div><div class="pc">' + esc(au.credit || '') + '</div>' +
          [].concat(au.src || []).slice(0, 1).map(function (s) { return '<audio controls preload="none" src="' + esc(s) + '" style="width:100%;margin-top:10px"></audio>'; }).join('') + '<div class="pc" style="margin-top:6px">У студентов плеер без паузы; здесь — обычный, чтобы вы могли проверить запись.</div></div></div>';
      }
      var its = bl._items.map(function (it) { return R.item(it, {}, { key: true }); }).join('');
      body += bl.text ? '<div class="split">' + R.passage(bl.text) + '<div>' + its + '</div></div>' : its;
    });
    return '<div class="preview-frame"><div class="pv-head"><b>' + esc(test.title) + '</b><span class="key">правильные ответы</span><span class="muted">так их видите только вы</span><span class="spacer"></span>' + test.minutes + ' мин</div>' +
      '<div class="pv-body"><div class="tabs" style="margin-top:14px">' + tabs + '</div>' + body + '</div></div>';
  }
  function bindPreview(test) {
    Array.prototype.forEach.call(document.querySelectorAll('[data-pvsec]'), function (b) {
      b.onclick = function () {
        var t = test || T.pvTest || (function () { try { return parseTestText($('json').value).test; } catch (e) { return null; } })();
        if (!t) return;
        var holder = $('pv'); holder.innerHTML = previewHtml(JSON.parse(JSON.stringify(t)), +b.getAttribute('data-pvsec')); bindPreview(test);
        holder.scrollIntoView({ block: 'start' });
      };
    });
    Array.prototype.forEach.call(document.querySelectorAll('#pv .opt, #pv .chipw'), function (b) { b.disabled = true; });
  }
  function previewPage(id) {
    layout(head('Предпросмотр', '', '', '<a href="#/tests">Тесты</a> / предпросмотр') + '<div id="pv"><div class="loading-screen"><span class="spinner"></span></div></div>');
    tcall('getTest', { id: id }).then(function (r) {
      T.pvTest = r.test;
      document.querySelector('.page-head h1').textContent = r.test.title + (r.test.subtitle ? ' · ' + r.test.subtitle : '');
      $('pv').innerHTML = previewHtml(JSON.parse(JSON.stringify(r.test))); bindPreview(r.test);
    }).catch(fail);
  }

  /* ================================================================ codes */
  function toLocalInput(ms) { if (!ms) return ''; var d = new Date(ms); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); }
  function allGroups() {
    var g = {};
    T.ov.codes.forEach(function (c) { if (c.group) g[c.group] = 1; });
    Object.keys(T.ov.roster || {}).forEach(function (k) { g[k] = 1; });
    return Object.keys(g).sort();
  }

  function codesPage() {
    var byGroup = {};
    T.ov.codes.forEach(function (c) { (byGroup[c.group] = byGroup[c.group] || []).push(c); });
    var groups = Object.keys(byGroup).sort(function (a, b) { return (a.toLowerCase() === 'demo') - (b.toLowerCase() === 'demo') || a.localeCompare(b); });
    var h = head('Коды доступа', 'Студент открывает ссылку с кодом и сразу попадает в свой тест. Закрытый код никого не пускает.', '<button class="btn" id="add">' + ic('plus') + ' Новый код</button>');
    if (!groups.length) h += '<div class="empty"><b>Кодов пока нет</b>Создайте код для теста и группы.</div>';
    groups.forEach(function (g) {
      var codes = byGroup[g].sort(function (a, b) { return a.code.localeCompare(b.code, undefined, { numeric: true }); });
      var open = codes.filter(function (c) { return c.active; }).length;
      h += '<h2 class="sec-title">' + esc(g) + ' <span class="tag t-mute">' + codes.length + ' кодов' + (open ? ', открыто ' + open : '') + '</span>' + (g.toLowerCase() === 'demo' ? '<span class="muted small" style="font-weight:400">для ваших проверок, в статистику класса не входят</span>' : '') + '</h2>' +
        '<div class="table-wrap"><table class="t"><tr><th style="width:130px">Код</th><th>Тест</th><th style="width:90px">Открыт</th><th style="width:200px">Когда</th><th style="width:1%"></th></tr>' + codes.map(function (c) {
          var t = testById(c.testId), tn = t ? t.title + (t.subtitle ? ' — ' + t.subtitle : '') : c.testId;
          var showNote = c.note && (!t || c.note.indexOf(t.title) < 0);
          var win = c.from || c.to ? (c.from ? 'с ' + fmtDate(c.from, true) : '') + (c.to ? ' до ' + fmtDate(c.to, true) : '') : '<span class="muted">без ограничений</span>';
          return '<tr><td><span class="code-pill' + (c.active ? ' on' : '') + '">' + esc(c.code) + '</span></td><td>' + esc(tn) + (showNote ? '<div class="muted small">' + esc(c.note) + '</div>' : '') + '</td>' +
            '<td><label class="switch" title="' + (c.active ? 'Закрыть' : 'Открыть') + '"><input type="checkbox" data-tog="' + esc(c.code) + '"' + (c.active ? ' checked' : '') + '></label></td><td class="small">' + win + '</td>' +
            '<td class="acts"><button class="btn xs ghost" data-link="' + esc(c.code) + '">Копировать ссылку</button> <button class="btn xs ghost" data-ed="' + esc(c.code) + '">Изменить</button> <button class="btn xs danger" data-rm="' + esc(c.code) + '">Удалить</button></td></tr>';
        }).join('') + '</table></div>';
    });
    layout(h);
    $('add').onclick = function () { codeForm({ active: true }); };
    function find(code) { return T.ov.codes.filter(function (c) { return c.code === code; })[0]; }
    Array.prototype.forEach.call(document.querySelectorAll('[data-link]'), function (b) { b.onclick = function () { copy(studentLink(b.getAttribute('data-link')), 'Ссылка скопирована — отправьте её группе'); }; });
    Array.prototype.forEach.call(document.querySelectorAll('[data-ed]'), function (b) { b.onclick = function () { codeForm(find(b.getAttribute('data-ed')), null, true); }; });
    Array.prototype.forEach.call(document.querySelectorAll('[data-tog]'), function (b) {
      b.onchange = function () {
        var c = Object.assign({}, find(b.getAttribute('data-tog')), { active: b.checked });
        tcall('saveCode', { code: c, original: c.code }).then(loadOverview).then(function () { toast(c.code + (c.active ? ' открыт' : ' закрыт')); codesPage(); }).catch(function (e) { b.checked = !b.checked; fail(e); });
      };
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-rm]'), function (b) {
      b.onclick = function () {
        var code = b.getAttribute('data-rm');
        ask('Удалить код ' + code + '?', 'Результаты студентов останутся. Просто этим кодом больше нельзя будет войти.', 'Удалить', true).then(function (y) {
          if (y) tcall('deleteCode', { code: code }).then(loadOverview).then(codesPage).catch(fail);
        });
      };
    });
  }

  function codeForm(c, after, editing) {
    c = c || {};
    var tests = T.ov.tests.filter(function (t) { return t.status !== 'archived' || t.id === c.testId; });
    var groups = allGroups();
    modal('<h2>' + (editing ? 'Код ' + esc(c.code) : 'Новый код') + '</h2><p class="muted" style="margin-bottom:16px">Код — короткое слово из латинских букв и цифр, например BLOOM6.</p><div class="form-grid">' +
      '<div><label class="lbl">Код</label><input class="field" id="c_code" value="' + esc(c.code || '') + '" style="text-transform:uppercase" maxlength="20" placeholder="BLOOM6"></div>' +
      '<div><label class="lbl">Группа</label><input class="field" id="c_group" list="grplist" value="' + esc(c.group || '') + '" placeholder="Bloom"><datalist id="grplist">' + groups.map(function (g) { return '<option>' + esc(g) + '</option>'; }).join('') + '<option>Demo</option></datalist></div>' +
      '<div class="full"><label class="lbl">Тест</label><select class="field" id="c_test"><option value="">— выберите тест —</option>' + tests.map(function (t) { return '<option value="' + esc(t.id) + '"' + (t.id === c.testId ? ' selected' : '') + '>' + esc(t.title + (t.subtitle ? ' · ' + t.subtitle : '') + ' — ' + t.course) + '</option>'; }).join('') + '</select></div>' +
      '<div><label class="lbl">Открыть с (необязательно)</label><input class="field" type="datetime-local" id="c_from" value="' + toLocalInput(c.from) + '"></div>' +
      '<div><label class="lbl">Закрыть в (необязательно)</label><input class="field" type="datetime-local" id="c_to" value="' + toLocalInput(c.to) + '"></div>' +
      '<div class="full"><label class="lbl">Заметка</label><input class="field" id="c_note" value="' + esc(c.note || '') + '" placeholder="Progress test 6 · Lessons 23–26"></div>' +
      '<div class="full"><label class="switch"><input type="checkbox" id="c_active"' + (c.active ? ' checked' : '') + '> Код открыт — студенты могут начать</label></div></div>' +
      '<div class="err" id="c_err"></div><div class="acts" style="justify-content:flex-end"><button class="btn ghost" id="c_no">Отмена</button><button class="btn" id="c_yes">Сохранить</button></div>');
    if (!editing) $('c_code').focus();
    $('c_no').onclick = closeModal;
    $('c_yes').onclick = function () {
      var v = { code: $('c_code').value.trim().toUpperCase(), group: $('c_group').value.trim(), testId: $('c_test').value,
        from: $('c_from').value ? new Date($('c_from').value).getTime() : null, to: $('c_to').value ? new Date($('c_to').value).getTime() : null,
        note: $('c_note').value.trim(), active: $('c_active').checked };
      $('c_yes').disabled = true;
      tcall('saveCode', { code: v, original: editing ? c.code : null }).then(loadOverview).then(function () {
        closeModal(); toast('Код ' + v.code + ' сохранён');
        if (after) after(); else render();
      }).catch(function (e) { $('c_yes').disabled = false; $('c_err').textContent = e.message; });
    };
  }

  /* ================================================================ groups */
  function groupsPage() {
    var roster = T.ov.roster || {}, groups = allGroups();
    var h = head('Группы и списки студентов', 'Если у группы есть список, студент не пишет имя, а выбирает его — меньше опечаток и дублей.', '<button class="btn" id="addg">' + ic('plus') + ' Группа</button>');
    if (!groups.length) h += '<div class="empty"><b>Групп пока нет</b>Группа появляется, когда вы создаёте код или список.</div>';
    groups.forEach(function (g) {
      var names = roster[g] || [], codes = T.ov.codes.filter(function (c) { return c.group === g; });
      h += '<div class="grp"><div class="row"><h3>' + esc(g) + '</h3><span class="tag t-mute">' + names.length + ' студ.</span>' + codes.map(function (c) { return '<span class="tag ' + (c.active ? 't-ok' : 't-mute') + '">' + esc(c.code) + '</span>'; }).join('') +
        '<span class="spacer"></span><button class="btn sm ghost" data-g="' + esc(g) + '">Изменить список</button></div>' +
        (names.length ? '<div class="names">' + names.map(function (n) { return '<span>' + esc(n) + '</span>'; }).join('') + '</div>' : '<p class="muted small" style="margin:8px 0 0">Списка нет — студенты этой группы вписывают имя сами.</p>') + '</div>';
    });
    layout(h);
    $('addg').onclick = function () { rosterForm(''); };
    Array.prototype.forEach.call(document.querySelectorAll('[data-g]'), function (b) { b.onclick = function () { rosterForm(b.getAttribute('data-g')); }; });
  }
  function rosterForm(g) {
    var names = (T.ov.roster || {})[g] || [];
    modal('<h2>' + (g ? 'Список: ' + esc(g) : 'Новая группа') + '</h2><div style="margin-top:14px">' + (g ? '' : '<label class="lbl">Название группы</label><input class="field" id="r_g" placeholder="Verna A2 Class" style="margin-bottom:14px">') +
      '<label class="lbl">Студенты — по одному на строку</label><textarea class="field" id="r_n" rows="10" placeholder="Aida Serikova&#10;Timur Bekov">' + esc(names.join('\n')) + '</textarea>' +
      '<p class="hint">Имена пишите латиницей, как студенты увидят их в списке. Пустой список = студенты вписывают имя сами.</p></div>' +
      '<div class="err" id="r_err"></div><div class="acts" style="justify-content:flex-end"><button class="btn ghost" id="r_no">Отмена</button><button class="btn" id="r_yes">Сохранить</button></div>');
    $('r_no').onclick = closeModal;
    $('r_yes').onclick = function () {
      var group = g || $('r_g').value.trim();
      var list = $('r_n').value.split('\n').map(function (s) { return s.trim(); }).filter(Boolean);
      if (!group) { $('r_err').textContent = 'Напишите название группы.'; return; }
      $('r_yes').disabled = true;
      tcall('saveRoster', { group: group, names: list }).then(loadOverview).then(function () { closeModal(); toast('Список сохранён'); groupsPage(); })
        .catch(function (e) { $('r_yes').disabled = false; $('r_err').textContent = e.message; });
    };
  }

  /* ================================================================ settings */
  function settingsPage() {
    var h = head('Настройки', '', '') + '<div class="card flat">' +
      '<div class="settings-sec"><div><h3>Подключение</h3><p class="d">Сервер в Google Apps Script и таблица с данными.</p></div><div id="st_info" class="muted"><span class="spinner"></span></div></div>' +
      '<div class="settings-sec"><div><h3>Адрес сайта</h3><p class="d">Старые ссылки …/exec?code=… будут открывать этот адрес.</p></div><div class="row"><input class="field" id="site" style="flex:1;min-width:240px" value="' + esc(siteBase()) + '"><button class="btn ghost" id="savesite">Сохранить</button></div></div>' +
      '<div class="settings-sec"><div><h3>Пароль</h3><p class="d">Минимум 8 символов. После смены войдите заново на других устройствах.</p></div><div><div class="form-grid"><div><label class="lbl">Текущий пароль</label><input class="field" type="password" id="pw0" autocomplete="current-password"></div>' +
      '<div><label class="lbl">Новый пароль</label><input class="field" type="password" id="pw1" autocomplete="new-password"></div></div>' +
      '<div class="err" id="pw_err"></div><button class="btn" id="savepw">Сменить пароль</button></div></div></div>';
    layout(h);
    tcall('settings').then(function (r) {
      $('st_info').innerHTML = '<div class="row"><span class="tag t-ok">Работает</span><span class="small">версия ' + esc(r.version) + '</span></div>' +
        '<div class="copy" style="margin-top:10px"><code>' + esc(API.url()) + '</code></div>' +
        '<p style="margin:10px 0 0"><a href="' + esc(r.sheetUrl) + '" target="_blank" rel="noopener">Открыть Google-таблицу с данными</a></p>';
    }).catch(function (e) { $('st_info').innerHTML = '<span class="tag t-bad">Нет связи</span> ' + esc(e.message); });
    $('savesite').onclick = function () { tcall('saveSettings', { siteUrl: $('site').value.trim() }).then(function () { toast('Адрес сохранён'); }).catch(fail); };
    $('savepw').onclick = function () {
      $('pw_err').textContent = '';
      tcall('saveSettings', { oldPassword: $('pw0').value, newPassword: $('pw1').value }).then(function () { $('pw0').value = $('pw1').value = ''; toast('Пароль изменён'); })
        .catch(function (e) { $('pw_err').textContent = e.message === 'The current password is wrong.' ? 'Текущий пароль неверный.' : e.message === 'The new password needs at least 8 characters.' ? 'Новый пароль — минимум 8 символов.' : e.message; });
    };
  }

  /* ================================================================ boot */
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    if ($('ov').innerHTML) closeModal();
    else if (T.openId) closeDrawer();
    else if (T.present) togglePresent();
  });

  function boot2() {
    $('app').innerHTML = '<div class="loading-screen"><div><span class="spinner"></span><p>Загружаем данные…</p></div></div>';
    loadOverview().then(render).catch(function (e) { if (e.message !== 'auth') $('app').innerHTML = '<div class="loading-screen"><div><h2>Нет связи с сервером</h2><p class="muted">' + esc(e.message) + '</p><button class="btn dark" onclick="location.reload()">Повторить</button></div></div>'; });
  }

  (function boot() {
    var s = null;
    try { s = JSON.parse(localStorage.getItem('vt_teacher')); } catch (e) {}
    if (s && s.token && s.exp > Date.now() + 60000) { T.token = s.token; boot2(); }
    else screenLogin();
  })();
})();
