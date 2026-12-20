/* Checks a test before it is saved. Same rules as validateTest_ in backend/Code.gs. */
(function () {
  function norm(s) {
    return String(s == null ? '' : s).toLowerCase().replace(/[’‘`´]/g, "'").replace(/[“”«»]/g, '"').replace(/[–—]/g, '-')
      .replace(/\s+/g, ' ').replace(/^[\s.,!?;:"]+|[\s.,!?;:"]+$/g, '').trim();
  }
  function validate(t) {
    var E = [], W = [];
    if (!t || typeof t !== 'object') return { errors: ['Это не объект теста.'], warnings: W };
    if (!/^[a-z0-9][a-z0-9-]{1,40}$/.test(String(t.id || ''))) E.push('id: только маленькие латинские буквы, цифры и «-» (например bloom-pt6).');
    if (!t.title) E.push('Нет title (названия теста).');
    if (!(Number(t.minutes) > 0)) E.push('minutes должно быть числом больше 0.');
    if (!Array.isArray(t.sections) || !t.sections.length) { E.push('Нет sections.'); return { errors: E, warnings: W }; }
    var ids = {}, audio = t.audio || {}, used = {};
    t.sections.forEach(function (sec, si) {
      var where = 'Раздел ' + (sec.key || si + 1);
      if (!sec.key || !sec.title) E.push(where + ': нужны key и title.');
      if (!Array.isArray(sec.blocks) || !sec.blocks.length) { E.push(where + ': нет blocks.'); return; }
      sec.blocks.forEach(function (bl) {
        if (bl.audio) { used[bl.audio] = 1; if (!audio[bl.audio]) E.push(where + ': аудио «' + bl.audio + '» не описано в test.audio.'); }
        if (bl.text && (!Array.isArray(bl.text.paragraphs) || !bl.text.paragraphs.length)) E.push(where + ': у текста нет paragraphs.');
        if (!Array.isArray(bl.items) || !bl.items.length) { E.push(where + ': в блоке нет вопросов.'); return; }
        bl.items.forEach(function (it) {
          var w = 'Вопрос ' + (it.id || '?');
          if (!it.id) E.push(where + ': у вопроса нет id.');
          else if (ids[it.id]) E.push(w + ': id повторяется.');
          ids[it.id] = 1;
          if (!it.q) E.push(w + ': нет q (текста вопроса).');
          if (it.lesson != null && t.lessons && !t.lessons[it.lesson]) W.push(w + ': урок «' + it.lesson + '» не описан в lessons.');
          if (it.type === 'mc') {
            if (!Array.isArray(it.o) || it.o.length < 2) E.push(w + ': в o нужно минимум 2 варианта.');
            else if (it.o.indexOf(it.a) < 0) E.push(w + ': ответ a должен точно совпадать с одним из вариантов o.');
          } else if (it.type === 'gap') {
            var n = (String(it.q).match(/\{\d+\}/g) || []).length;
            if (!Array.isArray(it.blanks) || it.blanks.length !== n) E.push(w + ': в q ' + n + ' пропуск(а) {n}, а blanks — ' + ((it.blanks || []).length) + '.');
            else it.blanks.forEach(function (b, i) {
              if (!Array.isArray(b.accept) || !b.accept.length) E.push(w + ': у пропуска ' + (i + 1) + ' нет accept.');
              else if (Array.isArray(b.opts) && !b.accept.some(function (a) { return b.opts.some(function (o) { return norm(o) === norm(a); }); }))
                E.push(w + ': пропуск ' + (i + 1) + ' — ни один ответ из accept не стоит в выпадающем списке opts.');
            });
          } else if (it.type === 'order') {
            if (!Array.isArray(it.tokens) || it.tokens.length < 2) E.push(w + ': нет tokens.');
            if (!Array.isArray(it.accept) || !it.accept.length) E.push(w + ': нет accept.');
          } else if (it.type === 'write') {
            if (!(Number(it.points) > 0)) E.push(w + ': у письменного задания нужны points.');
          } else E.push(w + ': неизвестный type «' + it.type + '» (бывают mc, gap, order, write).');
        });
      });
    });
    Object.keys(audio).forEach(function (k) {
      var src = [].concat(audio[k].src || []);
      if (!src.length) E.push('Аудио ' + k + ': нет src.');
      src.forEach(function (s) { if (!/^https:\/\//.test(s)) W.push('Аудио ' + k + ': адрес должен начинаться с https:// — ' + s); });
      if (!used[k]) W.push('Аудио ' + k + ' описано, но ни один блок его не использует.');
    });
    return { errors: E, warnings: W };
  }
  function stats(t) {
    var n = 0, pts = 0, types = {};
    (t.sections || []).forEach(function (s) { (s.blocks || []).forEach(function (b) { (b.items || []).forEach(function (it) { n++; pts += Number(it.points) > 0 ? Number(it.points) : 1; types[it.type] = (types[it.type] || 0) + 1; }); }); });
    return { items: n, points: pts, types: types };
  }
  window.VT_FORMAT = { validate: validate, stats: stats, norm: norm };
})();
