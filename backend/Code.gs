/**
 * Verna Tests — API (Google Apps Script + Google Sheet)                         v3.0
 * ------------------------------------------------------------------------------------
 * The website (student page + teacher cabinet) lives on GitHub Pages.
 * This script is only the back end: it keeps the data in a Google Sheet, hides the
 * answer keys and marks the tests. The site talks to it with POST requests (JSON).
 *
 * Sheets (created by setup):
 *   Attempts — one row per student attempt
 *   Codes    — start codes (code → test + group, open / closed, from / to)
 *   Roster   — student names per group (students pick their name from a list)
 *   Tests    — the tests themselves, as JSON (added from the teacher cabinet)
 *
 * First run: choose `setup` in the editor → Run. Then Deploy → New deployment →
 * Web app → Execute as: Me · Who has access: Anyone. Copy the /exec URL into
 * assets/js/config.js on the site. Full guide: docs/SETUP.md
 *
 * Answer keys never leave this script: a student only receives publicTest_(test).
 */

var VERSION = '3.7';

var CONFIG = {
  DEFAULT_PASSWORD: 'verna-bloom', // used only until you change it in the cabinet (Settings)
  TOKEN_HOURS: 12,                 // how long a teacher login lasts
  EVENTS_MAX: 400,                 // proctoring events kept per attempt
  GRACE_SECONDS: 90,               // extra seconds accepted after the timer ends (slow internet)
  AUTO_FINISH_MINUTES: 15,         // an unsent attempt is sent automatically this long after its time is over
  CHUNK: 45000                     // a Sheet cell holds max 50 000 characters; long JSON is split
};

// Old tests written as Tests_<id>.gs files still work: they fill this object.
// Run migrateLegacyTests() once to copy them into the Tests sheet, then you can delete those files.
var TESTS = (typeof TESTS === 'object' && TESTS) ? TESTS : {};

var SHEET_ATTEMPTS = 'Attempts';
var SHEET_CODES = 'Codes';
var SHEET_ROSTER = 'Roster';
var SHEET_TESTS = 'Tests';
var A_COLS = ['attemptId', 'testId', 'group', 'code', 'name', 'status', 'startedAt', 'submittedAt',
  'durationSec', 'score', 'max', 'sections', 'answers', 'detail', 'overrides', 'strikes', 'flags',
  'events', 'device', 'lastSeen', 'plays', 'grants'];
var C_COLS = ['code', 'testId', 'group', 'from', 'to', 'active', 'note'];
var R_COLS = ['group', 'name'];
var T_COLS = ['id', 'title', 'subtitle', 'course', 'status', 'updatedAt', 'json', 'json_2', 'json_3', 'json_4', 'json_5', 'json_6'];

/* ================================================================== HTTP entry points */

function doPost(e) {
  var req = {};
  try { req = JSON.parse((e && e.postData && e.postData.contents) || '{}'); } catch (err) { return out_({ ok: false, error: 'Bad request.' }); }
  return out_(route_(req));
}

function doGet(e) {
  var p = (e && e.parameter) || {};
  if (p.action === 'ping') return out_({ ok: true, version: VERSION, serverNow: Date.now() });
  if (p.action === 'diag') return out_(diag_());
  // Old links (…/exec?code=BLOOM5) are sent to the new site.
  var site = prop_('SITE_URL');
  var html;
  if (site) {
    var target = site.replace(/\/+$/, '/') + (p.page === 'teacher' ? 'teacher.html' : (p.code ? '?code=' + encodeURIComponent(p.code) : ''));
    html = '<!doctype html><meta charset="utf-8"><title>Verna Tests</title><script>window.top.location.replace(' + JSON.stringify(target) + ');</script>' +
      '<p style="font-family:sans-serif">Verna Tests moved. <a href="' + target + '" target="_top">Open the new page</a>.</p>';
  } else {
    html = '<!doctype html><meta charset="utf-8"><p style="font-family:sans-serif">Verna Tests API v' + VERSION + ' is running.</p>';
  }
  return HtmlService.createHtmlOutput(html).setTitle('Verna Tests');
}

function out_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

var STUDENT_ACTIONS = {
  ping: function () { return { version: VERSION }; },
  diag: function () { return diag_(); },
  checkCode: function (r) { return checkCode(r.code); },
  startAttempt: function (r) { return startAttempt(r.code, r.name, r.device); },
  saveProgress: function (r) { return saveProgress(r.attemptId, r.answers, r.events, r.strikes, r.plays); },
  submitAttempt: function (r) { return submitAttempt(r.attemptId, r.answers, r.events, r.strikes, r.reason, r.plays); }
};

var TEACHER_ACTIONS = {
  overview: function () { return teacherOverview_(); },
  testData: function (r) { return teacherData_(r.testId); },
  override: function (r) { return teacherOverride_(r.attemptId, r.itemId, r.value); },
  finishAttempt: function (r) { return teacherFinish_(r.attemptId); },
  voidAttempt: function (r) { return teacherVoid_(r.attemptId); },
  deleteAttempt: function (r) { return teacherDeleteAttempt_(r.attemptId); },
  grantPlay: function (r) { return teacherGrantPlay_(r.attemptId, r.audioId); },
  getTest: function (r) { return { test: getTest_(r.id, true) }; },
  saveTest: function (r) { return saveTest_(r.test, r.overwrite); },
  setTestStatus: function (r) { return setTestStatus_(r.id, r.status); },
  deleteTest: function (r) { return deleteTest_(r.id); },
  saveCode: function (r) { return saveCode_(r.code, r.original); },
  deleteCode: function (r) { return deleteCode_(r.code); },
  saveRoster: function (r) { return saveRoster_(r.group, r.names); },
  settings: function () { return { siteUrl: prop_('SITE_URL') || '', version: VERSION, sheetUrl: ss_().getUrl() }; },
  saveSettings: function (r) { return saveSettings_(r); }
};

function route_(req) {
  var a = String(req.action || '');
  try {
    if (a === 'login') return wrap_(teacherLogin_(req.password));
    if (STUDENT_ACTIONS[a]) return wrap_(STUDENT_ACTIONS[a](req));
    if (TEACHER_ACTIONS[a]) {
      if (!checkToken_(req.token)) return { ok: false, auth: true, error: 'Session expired. Log in again.' };
      return wrap_(TEACHER_ACTIONS[a](req));
    }
    return { ok: false, error: 'Unknown action: ' + a };
  } catch (err) {
    var where = err && err.stack ? String(err.stack).split('\n').slice(0, 2).join(' ').replace(/\s+/g, ' ') : '';
    return { ok: false, error: String(err && err.message || err), where: where };
  }
}

function wrap_(res) {
  res = res || {};
  if (res.ok === undefined) res.ok = true;
  res.serverNow = Date.now();
  return res;
}

/** Read-only self-check (…/exec?action=diag). Shows which spreadsheet the web app opens and what it can read. No student data. */
function diag_() {
  var r = { version: VERSION, steps: [] };
  function step(name, fn) {
    try { var v = fn(); r.steps.push({ step: name, ok: true, value: v }); return v; }
    catch (e) { r.steps.push({ step: name, ok: false, error: String(e && e.message || e) }); return null; }
  }
  var id = prop_('SS_ID') || '';
  r.ssIdProp = id ? id.slice(0, 6) + '…' + id.slice(-4) : '(none)';
  var active = step('getActiveSpreadsheet', function () { var a = SpreadsheetApp.getActiveSpreadsheet(); return a ? a.getId().slice(0, 6) + '…' + a.getId().slice(-4) : null; });
  var byId = step('openById(SS_ID)', function () { return SpreadsheetApp.openById(id).getName(); });
  [SHEET_ATTEMPTS, SHEET_CODES, SHEET_ROSTER, SHEET_TESTS].forEach(function (n) {
    step('active: ' + n + ' rows/cols', function () { var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(n); return sh ? sh.getLastRow() + '/' + sh.getLastColumn() : 'missing'; });
    step('byId: ' + n + ' rows/cols', function () { var sh = SpreadsheetApp.openById(id).getSheetByName(n); return sh ? sh.getLastRow() + '/' + sh.getLastColumn() : 'missing'; });
  });
  step('byId: Attempts values', function () { var v = SpreadsheetApp.openById(id).getSheetByName(SHEET_ATTEMPTS).getDataRange().getValues(); return v.length + ' rows, ' + JSON.stringify(v).length + ' chars'; });
  step('lock + Attempts rows', function () { return withLock_(function () { return SpreadsheetApp.openById(id).getSheetByName(SHEET_ATTEMPTS).getLastRow(); }); });
  step('sheet_(Attempts) via ss_()', function () { return sheet_(SHEET_ATTEMPTS).getLastRow(); });
  step('sheet_(Codes) via ss_()', function () { return sheet_(SHEET_CODES).getLastRow(); });
  step('readTable_(Attempts)', function () { return readTable_(SHEET_ATTEMPTS).length; });
  step('getTest_ then sheet_(Attempts)', function () { var k = Object.keys(TESTS)[0] || 'bloom-pt1'; getTest_(k); return sheet_(SHEET_ATTEMPTS).getLastRow(); });
  step('write to Diag sheet', function () {
    var ss = ss_(), sh = ss.getSheetByName('Diag') || ss.insertSheet('Diag');
    sh.getRange(1, 1, 1, 2).setValues([['last check', new Date()]]); return 'ok';
  });
  step('lock + read + write Diag', function () { return withLock_(function () { readTable_(SHEET_ATTEMPTS); var sh = ss_().getSheetByName('Diag'); sh.getRange(2, 1, 1, 2).setValues([['lock check', new Date()]]); return sheet_(SHEET_ATTEMPTS).getLastRow(); }); });
  step('Attempts: longest cell', function () { var v = SpreadsheetApp.openById(id).getSheetByName(SHEET_ATTEMPTS).getDataRange().getValues(), m = 0, at = ''; v.forEach(function (row, i) { row.forEach(function (c, j) { var l = String(c).length; if (l > m) { m = l; at = 'r' + (i + 1) + ' c' + (j + 1); } }); }); return m + ' chars at ' + at; });
  step('Attempts: rewrite row 2 + flush', function () { var sh = SpreadsheetApp.openById(id).getSheetByName(SHEET_ATTEMPTS); if (sh.getLastRow() < 2) return 'no rows'; var rg = sh.getRange(2, 1, 1, sh.getLastColumn()); rg.setValues(rg.getValues()); SpreadsheetApp.flush(); return 'ok'; });
  step('Attempts: append + delete + flush', function () { var sh = SpreadsheetApp.openById(id).getSheetByName(SHEET_ATTEMPTS); sh.appendRow(['diag-test-row']); SpreadsheetApp.flush(); var last = sh.getLastRow(); if (String(sh.getRange(last, 1).getValue()) === 'diag-test-row') sh.deleteRow(last); SpreadsheetApp.flush(); return 'ok'; });
  step('Attempts: grid size', function () { var sh = SpreadsheetApp.openById(id).getSheetByName(SHEET_ATTEMPTS); return sh.getMaxRows() + 'x' + sh.getMaxColumns(); });
  step('Attempts: protections', function () { var sh = SpreadsheetApp.openById(id).getSheetByName(SHEET_ATTEMPTS); return sh.getProtections(SpreadsheetApp.ProtectionType.SHEET).length + ' sheet / ' + sh.getProtections(SpreadsheetApp.ProtectionType.RANGE).length + ' range'; });
  step('sheet list', function () { return SpreadsheetApp.openById(id).getSheets().map(function (s) { return s.getName() + (s.getSheetProtection && s.getProtections(SpreadsheetApp.ProtectionType.SHEET).length ? ' (protected)' : ''); }).join(', '); });
  return r;
}

/* ================================================================== setup & sheets */

function setup() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error('Open this script from the Google Sheet (Extensions → Apps Script), then run setup again.');
  var props = PropertiesService.getScriptProperties();
  props.setProperty('SS_ID', ss.getId());
  if (!props.getProperty('TOKEN_SECRET')) props.setProperty('TOKEN_SECRET', Utilities.getUuid() + Utilities.getUuid());
  if (!props.getProperty('PW_HASH')) setPassword_(CONFIG.DEFAULT_PASSWORD);
  ensureSheet_(ss, SHEET_ATTEMPTS, A_COLS);
  ensureSheet_(ss, SHEET_CODES, C_COLS);
  ensureSheet_(ss, SHEET_ROSTER, R_COLS);
  ensureSheet_(ss, SHEET_TESTS, T_COLS);
  return 'Setup done (v' + VERSION + '). Sheets: Attempts, Codes, Roster, Tests. Next: Deploy → Web app.';
}

/** Run once if you had tests in Tests_<id>.gs files. Copies them into the Tests sheet. */
function migrateLegacyTests() {
  var done = [];
  Object.keys(TESTS).forEach(function (id) {
    if (readTestRow_(id)) return;
    var t = JSON.parse(JSON.stringify(TESTS[id]));
    t.id = t.id || id;
    saveTest_(t, false);
    done.push(id);
  });
  return done.length ? 'Copied into the Tests sheet: ' + done.join(', ') : 'Nothing to copy — all tests are already in the Tests sheet.';
}

/** Emergency: run from the editor to reset the teacher password. */
function resetTeacherPassword() { setPassword_(CONFIG.DEFAULT_PASSWORD); return 'Password reset to: ' + CONFIG.DEFAULT_PASSWORD; }

function ensureSheet_(ss, name, cols) {
  var sh = ss.getSheetByName(name);
  if (!sh) sh = ss.insertSheet(name);
  ensureHeader_(sh, cols);
  return sh;
}

function ss_() {
  var ss = null;
  try { ss = SpreadsheetApp.getActiveSpreadsheet(); } catch (e) { ss = null; }
  if (!ss) {
    var id = prop_('SS_ID');
    if (!id) throw new Error('Run setup() once from the script editor.');
    ss = SpreadsheetApp.openById(id);
  }
  return ss;
}

var SHEET_COLS = {};
SHEET_COLS[SHEET_ATTEMPTS] = A_COLS; SHEET_COLS[SHEET_CODES] = C_COLS; SHEET_COLS[SHEET_ROSTER] = R_COLS; SHEET_COLS[SHEET_TESTS] = T_COLS;

/**
 * Google sometimes refuses the first read of a large sheet with "You do not have permission to
 * access the requested document" and then allows it a moment later. Such refusals are retried.
 */
function retry_(fn) {
  var last;
  for (var i = 0; i < 5; i++) {
    try { return fn(); } catch (err) {
      last = err;
      if (!/permission|document|service|timed out|try again|internal error/i.test(String(err && err.message || err))) throw err;
      Utilities.sleep(300 + 500 * i);
    }
  }
  throw last;
}

function sheet_(name) {
  return retry_(function () {
    var ss = ss_(), sh = ss.getSheetByName(name), cols = SHEET_COLS[name];
    if (!sh) sh = ss.insertSheet(name);
    if (cols) ensureHeader_(sh, cols);
    return sh;
  });
}

// Self-repair: puts the header back if it was deleted, and adds new columns (v3 added plays, grants).
function ensureHeader_(sh, cols) {
  var last = sh.getLastRow();
  if (last >= 1) {
    var head = sh.getRange(1, 1, 1, Math.max(cols.length, sh.getLastColumn())).getValues()[0];
    if (String(head[0]).trim() === cols[0]) {
      var same = cols.every(function (c, i) { return String(head[i]).trim() === c; });
      if (!same) sh.getRange(1, 1, 1, cols.length).setValues([cols]);
      return;
    }
    sh.insertRowBefore(1);
  }
  sh.getRange(1, 1, 1, cols.length).setValues([cols]);
  try { sh.setFrozenRows(1); sh.getRange(1, 1, 1, cols.length).setFontWeight('bold'); } catch (e) { /* optional */ }
}

function withLock_(fn) {
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try { return fn(); } finally { lock.releaseLock(); }
}

function prop_(k) { return PropertiesService.getScriptProperties().getProperty(k); }

/* ================================================================== helpers */

function normCode_(c) { return String(c == null ? '' : c).trim().toUpperCase().replace(/\s+/g, ''); }
function normName_(n) { return String(n == null ? '' : n).trim().toLowerCase().replace(/\s+/g, ' '); }

function norm_(s) {
  return String(s == null ? '' : s)
    .toLowerCase()
    .replace(/[’‘`´]/g, "'")
    .replace(/[“”«»]/g, '"')
    .replace(/[–—]/g, '-')
    .replace(/\s+/g, ' ')
    .replace(/^[\s.,!?;:"]+|[\s.,!?;:"]+$/g, '')
    .trim();
}

function toBool_(v) {
  if (v === true) return true;
  var s = String(v == null ? '' : v).trim().toLowerCase();
  return s === 'true' || s === 'yes' || s === '1' || s === 'да' || s === 'иә';
}

function toTime_(v) {
  if (v === '' || v == null) return null;
  if (Object.prototype.toString.call(v) === '[object Date]') return v.getTime();
  if (typeof v === 'number') return v;
  var t = new Date(v).getTime();
  return isNaN(t) ? null : t;
}

function parseJSON_(s, def) {
  if (s === '' || s == null) return def;
  if (typeof s === 'object') return s;
  try { return JSON.parse(s); } catch (e) { return def; }
}

function readTable_(name) {
  var sh = sheet_(name);
  var values = retry_(function () { return sh.getDataRange().getValues(); });
  var head = values[0] || [];
  var rows = [];
  for (var r = 1; r < values.length; r++) {
    var o = { _row: r + 1, _raw: values[r] };
    for (var c = 0; c < head.length; c++) if (head[c] !== '') o[head[c]] = values[r][c];
    rows.push(o);
  }
  return rows;
}

function cell_(v) {
  if (v === undefined || v === null) return '';
  if (typeof v === 'object' && Object.prototype.toString.call(v) !== '[object Date]') return JSON.stringify(v);
  if (typeof v === 'string' && /^[=+\-@]/.test(v)) v = "'" + v; // never let text become a formula
  if (typeof v === 'string' && v.length > 49000) v = v.slice(0, 49000); // Sheets cell limit is 50000
  return v;
}

function writeAttempt_(rowIndex, obj) {
  var sh = sheet_(SHEET_ATTEMPTS);
  var row = A_COLS.map(function (k) { return cell_(obj[k]); });
  retry_(function () {
    if (rowIndex) sh.getRange(rowIndex, 1, 1, A_COLS.length).setValues([row]);
    else sh.appendRow(row);
    SpreadsheetApp.flush(); // surface a failed write here, not at the next read
  });
}

function attemptFromRow_(r) {
  return {
    _row: r._row,
    attemptId: String(r.attemptId),
    testId: String(r.testId),
    group: String(r.group),
    code: String(r.code),
    name: String(r.name),
    status: String(r.status),
    startedAt: Number(r.startedAt) || toTime_(r.startedAt),
    submittedAt: Number(r.submittedAt) || toTime_(r.submittedAt) || null,
    durationSec: r.durationSec === '' || r.durationSec == null ? null : Number(r.durationSec),
    score: r.score === '' || r.score == null ? null : Number(r.score),
    max: r.max === '' || r.max == null ? null : Number(r.max),
    sections: parseJSON_(r.sections, {}),
    answers: parseJSON_(r.answers, {}),
    detail: parseJSON_(r.detail, {}),
    overrides: parseJSON_(r.overrides, {}),
    strikes: Number(r.strikes) || 0,
    flags: parseJSON_(r.flags, {}),
    events: parseJSON_(r.events, []),
    device: String(r.device || ''),
    lastSeen: Number(r.lastSeen) || null,
    plays: parseJSON_(r.plays, {}),
    grants: parseJSON_(r.grants, {})
  };
}

function findAttempt_(attemptId) {
  var rows = readTable_(SHEET_ATTEMPTS);
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i].attemptId) === String(attemptId)) return attemptFromRow_(rows[i]);
  }
  return null;
}

function eachItem_(test, fn) {
  test.sections.forEach(function (sec) {
    sec.blocks.forEach(function (bl) {
      bl.items.forEach(function (it) { fn(it, sec, bl); });
    });
  });
}

function countItems_(test) { var n = 0; eachItem_(test, function () { n++; }); return n; }
function itemPoints_(it) { return Number(it.points) > 0 ? Number(it.points) : 1; }
function maxPoints_(test) { var n = 0; eachItem_(test, function (it) { n += itemPoints_(it); }); return n; }
function findItem_(test, id) { var f = null; eachItem_(test, function (it) { if (it.id === id) f = it; }); return f; }
function wordCount_(s) { var m = String(s == null ? '' : s).match(/[A-Za-z0-9’']+/g); return m ? m.length : 0; }

/** The test without answers — this is all a student ever receives. */
function publicTest_(test) {
  var t = JSON.parse(JSON.stringify(test));
  eachItem_(t, function (it) {
    delete it.a; delete it.accept; delete it.rubric; delete it.explain;
    if (it.blanks) it.blanks.forEach(function (b) { delete b.accept; });
  });
  delete t.teacherNotes;
  return t;
}

/* ================================================================== tests (stored in the Tests sheet) */

function readTestRow_(id) {
  var rows = readTable_(SHEET_TESTS);
  for (var i = 0; i < rows.length; i++) if (String(rows[i].id) === String(id)) return rows[i];
  return null;
}

function testFromRow_(row) {
  var json = row._raw.slice(6).join('');
  return parseJSON_(json, null);
}

/** Full test (with answers) for the server. Cached for 10 minutes. */
function getTest_(id, strict) {
  id = String(id || '');
  var cache = CacheService.getScriptCache(), key = 'test3:' + id;
  var hit = cache.get(key);
  if (hit) return JSON.parse(hit);
  var row = readTestRow_(id), t = row ? testFromRow_(row) : null;
  if (!t && TESTS[id]) t = TESTS[id];
  if (!t) { if (strict) throw new Error('Unknown test: ' + id); return null; }
  try { var s = JSON.stringify(t); if (s.length < 95000) cache.put(key, s, 600); } catch (e) { /* cache is optional */ }
  return t;
}

function allTests_() {
  var list = [], seen = {};
  readTable_(SHEET_TESTS).forEach(function (r) {
    if (!r.id) return;
    seen[r.id] = 1;
    var t = testFromRow_(r);
    if (t) list.push({ test: t, status: String(r.status || 'active'), updatedAt: toTime_(r.updatedAt) });
  });
  Object.keys(TESTS).forEach(function (id) { if (!seen[id]) list.push({ test: TESTS[id], status: 'legacy', updatedAt: null }); });
  return list;
}

function saveTest_(test, overwrite) {
  if (typeof test === 'string') test = JSON.parse(test);
  var errors = validateTest_(test);
  if (errors.length) return { ok: false, error: 'The test has problems:\n• ' + errors.join('\n• '), errors: errors };
  return withLock_(function () {
    var sh = sheet_(SHEET_TESTS), row = readTestRow_(test.id);
    if (row && !overwrite) return { ok: false, exists: true, error: 'A test with id "' + test.id + '" already exists.' };
    var json = JSON.stringify(test), parts = [];
    for (var i = 0; i < json.length; i += CONFIG.CHUNK) parts.push(json.slice(i, i + CONFIG.CHUNK));
    if (parts.length > 6) return { ok: false, error: 'The test is too big (over 270 000 characters).' };
    while (parts.length < 6) parts.push('');
    var values = [test.id, test.title || '', test.subtitle || '', test.course || '', row ? (row.status || 'active') : 'active', new Date()].concat(parts);
    if (row) sh.getRange(row._row, 1, 1, values.length).setValues([values]);
    else sh.appendRow(values);
    CacheService.getScriptCache().remove('test3:' + test.id);
    return { ok: true, id: test.id, updated: !!row };
  });
}

function setTestStatus_(id, status) {
  return withLock_(function () {
    var row = readTestRow_(id);
    if (!row) throw new Error('This test is not in the Tests sheet yet.');
    sheet_(SHEET_TESTS).getRange(row._row, 5).setValue(status === 'archived' ? 'archived' : 'active');
    return { ok: true };
  });
}

function deleteTest_(id) {
  return withLock_(function () {
    var used = readTable_(SHEET_ATTEMPTS).some(function (r) { return String(r.testId) === String(id); });
    if (used) throw new Error('Students already took this test. Archive it instead of deleting (the results need it).');
    var row = readTestRow_(id);
    if (!row) throw new Error('Test not found.');
    sheet_(SHEET_TESTS).deleteRow(row._row);
    CacheService.getScriptCache().remove('test3:' + id);
    return { ok: true };
  });
}

/** Checks a test before saving. The same rules are in the cabinet (assets/js/testformat.js). */
function validateTest_(t) {
  var E = [];
  if (!t || typeof t !== 'object') return ['The text is not a test object.'];
  if (!/^[a-z0-9][a-z0-9-]{1,40}$/.test(String(t.id || ''))) E.push('id must be lower-case letters, digits and "-" (e.g. bloom-pt6).');
  if (!t.title) E.push('title is missing.');
  if (!(Number(t.minutes) > 0)) E.push('minutes must be a number above 0.');
  if (!Array.isArray(t.sections) || !t.sections.length) { E.push('sections are missing.'); return E; }
  var ids = {}, audio = t.audio || {};
  t.sections.forEach(function (sec, si) {
    var where = 'Section ' + (sec.key || si + 1);
    if (!sec.key || !sec.title) E.push(where + ': key and title are needed.');
    if (!Array.isArray(sec.blocks) || !sec.blocks.length) { E.push(where + ': blocks are missing.'); return; }
    sec.blocks.forEach(function (bl) {
      if (bl.audio && !audio[bl.audio]) E.push(where + ': audio "' + bl.audio + '" is not in test.audio.');
      if (!Array.isArray(bl.items) || !bl.items.length) { E.push(where + ': a block has no items.'); return; }
      bl.items.forEach(function (it) {
        var w = 'Item ' + (it.id || '?');
        if (!it.id) E.push(where + ': an item has no id.');
        else if (ids[it.id]) E.push(w + ': the id is used twice.');
        ids[it.id] = 1;
        if (!it.q) E.push(w + ': q (the question) is missing.');
        if (it.type === 'mc') {
          if (!Array.isArray(it.o) || it.o.length < 2) E.push(w + ': o needs at least 2 options.');
          else if (it.o.indexOf(it.a) < 0) E.push(w + ': the answer a must be exactly one of the options o.');
        } else if (it.type === 'gap') {
          var n = (String(it.q).match(/\{\d+\}/g) || []).length;
          if (!Array.isArray(it.blanks) || it.blanks.length !== n) E.push(w + ': ' + n + ' {n} gaps in q, but ' + ((it.blanks || []).length) + ' blanks.');
          else it.blanks.forEach(function (b, i) {
            if (!Array.isArray(b.accept) || !b.accept.length) E.push(w + ': blank ' + (i + 1) + ' has no accept list.');
            if (Array.isArray(b.opts) && b.accept && !b.accept.some(function (a) { return b.opts.some(function (o) { return norm_(o) === norm_(a); }); }))
              E.push(w + ': blank ' + (i + 1) + ' — no accepted answer is in its drop-down opts.');
          });
        } else if (it.type === 'order') {
          if (!Array.isArray(it.tokens) || it.tokens.length < 2) E.push(w + ': tokens are missing.');
          if (!Array.isArray(it.accept) || !it.accept.length) E.push(w + ': accept is missing.');
        } else if (it.type === 'write') {
          if (!(Number(it.points) > 0)) E.push(w + ': a writing task needs points.');
        } else E.push(w + ': unknown type "' + it.type + '" (use mc, gap, order or write).');
      });
    });
  });
  Object.keys(audio).forEach(function (k) {
    var src = [].concat(audio[k].src || []);
    if (!src.length) E.push('Audio ' + k + ': src is missing.');
  });
  return E;
}

/* ================================================================== codes & roster */

function findCode_(code) {
  var c = normCode_(code);
  if (!c) return null;
  var rows = readTable_(SHEET_CODES);
  for (var i = 0; i < rows.length; i++) if (normCode_(rows[i].code) === c) return rows[i];
  return null;
}

function codeProblem_(row, now) {
  if (!row) return 'This code does not exist. Check it with your teacher.';
  if (!toBool_(row.active)) return 'This code is closed.';
  var t = getTest_(String(row.testId));
  if (!t) return 'This test is not available.';
  var from = toTime_(row.from), to = toTime_(row.to);
  if (from && now < from) return 'This test is not open yet.';
  if (to && now > to) return 'This test is already closed.';
  return '';
}

function roster_(group) {
  try {
    return readTable_(SHEET_ROSTER)
      .filter(function (r) { return String(r.group).trim().toLowerCase() === String(group).trim().toLowerCase() && String(r.name).trim(); })
      .map(function (r) { return String(r.name).trim(); });
  } catch (e) { return []; }
}

function codeOut_(r) {
  return { code: normCode_(r.code), testId: String(r.testId), group: String(r.group), active: toBool_(r.active),
    from: toTime_(r.from), to: toTime_(r.to), note: String(r.note || '') };
}

function saveCode_(c, original) {
  c = c || {};
  var code = normCode_(c.code);
  if (!/^[A-Z0-9-]{3,20}$/.test(code)) throw new Error('A code is 3–20 letters or digits, e.g. BLOOM6.');
  if (!getTest_(c.testId)) throw new Error('Choose a test for this code.');
  if (!String(c.group || '').trim()) throw new Error('Write the group name.');
  return withLock_(function () {
    var sh = sheet_(SHEET_CODES);
    var row = findCode_(original || code);
    if (original && normCode_(original) !== code && findCode_(code)) throw new Error('The code ' + code + ' already exists.');
    if (!original && row) throw new Error('The code ' + code + ' already exists.');
    var values = [code, String(c.testId), String(c.group).trim(), c.from ? new Date(c.from) : '', c.to ? new Date(c.to) : '', !!c.active, String(c.note || '')];
    if (row) sh.getRange(row._row, 1, 1, values.length).setValues([values]);
    else sh.appendRow(values);
    return { ok: true };
  });
}

function deleteCode_(code) {
  return withLock_(function () {
    var row = findCode_(code);
    if (!row) throw new Error('Code not found.');
    sheet_(SHEET_CODES).deleteRow(row._row);
    return { ok: true };
  });
}

function saveRoster_(group, names) {
  group = String(group || '').trim();
  if (!group) throw new Error('Group name is empty.');
  var clean = [], seen = {};
  (names || []).forEach(function (n) {
    n = String(n || '').trim().replace(/\s+/g, ' ');
    if (n && !seen[n.toLowerCase()]) { seen[n.toLowerCase()] = 1; clean.push(n); }
  });
  return withLock_(function () {
    var sh = sheet_(SHEET_ROSTER);
    var keep = readTable_(SHEET_ROSTER).filter(function (r) {
      return String(r.name).trim() && String(r.group).trim().toLowerCase() !== group.toLowerCase();
    }).map(function (r) { return [String(r.group), String(r.name)]; });
    clean.forEach(function (n) { keep.push([group, n]); });
    var last = sh.getLastRow();
    if (last > 1) sh.getRange(2, 1, last - 1, 2).clearContent();
    if (keep.length) sh.getRange(2, 1, keep.length, 2).setValues(keep);
    return { ok: true, count: clean.length };
  });
}

/* ================================================================== grading */

function gradeItem_(item, ans) {
  if (ans == null) return false;
  if (item.type === 'mc') return norm_(ans) === norm_(item.a);
  if (item.type === 'gap') {
    if (!Array.isArray(ans)) return false;
    return item.blanks.every(function (b, i) {
      var v = norm_(ans[i]);
      return !!v && b.accept.some(function (a) { return norm_(a) === v; });
    });
  }
  if (item.type === 'order') {
    if (!Array.isArray(ans) || ans.length !== item.tokens.length) return false;
    var s = norm_(ans.join(' '));
    return item.accept.some(function (a) { return norm_(a) === s; });
  }
  return false;
}

/** detail[id] = { auto, ok, pts } (+ pending, words for `write`). A `write` mark lives in overrides[id]. */
function grade_(test, answers, overrides) {
  var detail = {}, sections = {}, score = 0, max = 0;
  overrides = overrides || {}; answers = answers || {};
  test.sections.forEach(function (sec) { sections[sec.key] = { score: 0, max: 0 }; });
  eachItem_(test, function (it, sec) {
    var pts = itemPoints_(it);
    var has = overrides.hasOwnProperty(it.id) && overrides[it.id] !== null && overrides[it.id] !== '';
    sections[sec.key].max += pts; max += pts;
    if (it.type === 'write') {
      var words = wordCount_(answers[it.id]);
      var s = has ? Math.max(0, Math.min(pts, Number(overrides[it.id]) || 0)) : 0;
      detail[it.id] = { auto: false, ok: has && s >= pts / 2, pts: s, pending: !has && words > 0, words: words };
      sections[sec.key].score += s; score += s;
      return;
    }
    var auto = gradeItem_(it, answers[it.id]);
    var ok = has ? !!overrides[it.id] : auto;
    detail[it.id] = { auto: auto, ok: ok, pts: ok ? pts : 0 };
    if (ok) { sections[sec.key].score += pts; score += pts; }
  });
  return { detail: detail, sections: sections, score: score, max: max };
}

function summarizeFlags_(events, strikes) {
  var f = { strikes: strikes || 0 };
  (events || []).forEach(function (ev) {
    var k = ev && ev.e;
    if (!k || k === 'ans') return;
    f[k] = (f[k] || 0) + 1;
  });
  return f;
}

function mergePlays_(a, plays) {
  a.plays = a.plays || {};
  Object.keys(plays || {}).forEach(function (k) { a.plays[k] = Math.max(Number(a.plays[k]) || 0, Number(plays[k]) || 0); });
}

function finalize_(att, test, answers, events, strikes, status, now) {
  var g = grade_(test, answers, att.overrides);
  var deadline = att.startedAt + test.minutes * 60000;
  att.answers = answers;
  att.events = (events || []).slice(-CONFIG.EVENTS_MAX);
  att.strikes = Math.max(att.strikes || 0, Number(strikes) || 0);
  att.status = status;
  att.submittedAt = now;
  att.durationSec = Math.round((now - att.startedAt) / 1000);
  att.score = g.score; att.max = g.max; att.sections = g.sections; att.detail = g.detail;
  att.flags = summarizeFlags_(att.events, att.strikes);
  if (now > deadline + CONFIG.GRACE_SECONDS * 1000) att.flags.late = 1;
  att.lastSeen = now;
  writeAttempt_(att._row, att);
  return att;
}

/**
 * Attempts whose time ended more than AUTO_FINISH_MINUTES ago but which nobody sent (the student
 * closed the page) are sent here automatically as TIMEOUT, with the answers that were saved.
 * They are dated at the deadline, so they are not marked as late, and the log shows 'expired_auto'
 * (the cabinet labels them "сдано автоматически"). Called whenever the teacher opens the cabinet.
 */
function expireStale_(testsById) {
  var now = Date.now(), byId = testsById;
  if (!byId) { byId = {}; allTests_().forEach(function (x) { byId[x.test.id] = x.test; }); }
  var stale = readTable_(SHEET_ATTEMPTS).filter(function (r) {
    if (String(r.status) !== 'IN_PROGRESS') return false;
    var t = byId[String(r.testId)], started = Number(r.startedAt) || toTime_(r.startedAt);
    return t && started && now > started + t.minutes * 60000 + CONFIG.AUTO_FINISH_MINUTES * 60000;
  });
  if (!stale.length) return 0;
  return withLock_(function () {
    var n = 0, rows = readTable_(SHEET_ATTEMPTS), ids = {};
    stale.forEach(function (r) { ids[String(r.attemptId)] = 1; });
    rows.forEach(function (r) {
      if (!ids[String(r.attemptId)] || String(r.status) !== 'IN_PROGRESS') return;
      var a = attemptFromRow_(r), t = byId[a.testId], deadline = a.startedAt + t.minutes * 60000;
      a.events.push({ t: deadline - a.startedAt, e: 'expired_auto' });
      finalize_(a, t, a.answers, a.events, a.strikes, 'TIMEOUT', deadline);
      n++;
    });
    return n;
  });
}

/** expireStale_ must never stop the cabinet from opening. Errors are kept for the Settings page. */
function safeExpire_(testsById) {
  try { expireStale_(testsById); return ''; }
  catch (err) {
    var msg = String(err && err.message || err) + (err && err.stack ? ' | ' + String(err.stack).split('\n').slice(0, 3).join(' ') : '');
    try { CacheService.getScriptCache().put('expire_error', msg.slice(0, 900), 21600); } catch (e) { /* optional */ }
    return msg;
  }
}

/** Run from the editor (choose debugExpire → Run) to see what the automatic sending does. */
function debugExpire() { return 'Sent automatically: ' + expireStale_(); }

/* ================================================================== student API */

function checkCode(code) {
  var row = findCode_(code);
  var problem = codeProblem_(row, Date.now());
  if (problem) return { ok: false, msg: problem };
  var test = getTest_(String(row.testId));
  return {
    ok: true,
    code: normCode_(row.code),
    group: String(row.group),
    title: test.title, subtitle: test.subtitle || '', course: test.course || '',
    minutes: test.minutes, strikes: test.strikes || 3,
    items: countItems_(test),
    hasAudio: !!(test.audio && Object.keys(test.audio).length),
    sections: test.sections.map(function (s) { return s.title; }),
    roster: roster_(row.group)
  };
}

function startAttempt(code, name, device) {
  name = String(name || '').trim().replace(/\s+/g, ' ');
  if (name.length < 3) return { ok: false, msg: 'Please write your first name and surname.' };
  return withLock_(function () {
    var now = Date.now();
    var row = findCode_(code);
    var problem = codeProblem_(row, now);
    if (problem) return { ok: false, msg: problem };
    var test = getTest_(String(row.testId), true);
    var cn = normCode_(row.code), nn = normName_(name);
    var existing = readTable_(SHEET_ATTEMPTS).map(attemptFromRow_).filter(function (a) {
      return normCode_(a.code) === cn && normName_(a.name) === nn && a.status !== 'VOID';
    });
    for (var i = 0; i < existing.length; i++) {
      var a = existing[i];
      if (a.status === 'IN_PROGRESS') {
        var deadline = a.startedAt + test.minutes * 60000;
        if (now > deadline + CONFIG.GRACE_SECONDS * 1000) {
          a.events.push({ t: now - a.startedAt, e: 'expired_on_resume' });
          finalize_(a, test, a.answers, a.events, a.strikes, 'TIMEOUT', now);
          return { ok: false, msg: 'Your time for this test is over. Your answers were saved.' };
        }
        a.events.push({ t: now - a.startedAt, e: 'resumed' });
        a.lastSeen = now;
        writeAttempt_(a._row, a);
        return {
          ok: true, resumed: true, attemptId: a.attemptId, name: a.name, startedAt: a.startedAt,
          minutes: test.minutes, strikesMax: test.strikes || 3, strikes: a.strikes,
          answers: a.answers, events: a.events, plays: a.plays, grants: a.grants, test: publicTest_(test)
        };
      }
      return { ok: false, msg: 'You have already finished this test. If something went wrong, tell your teacher.' };
    }
    var att = {
      attemptId: Utilities.getUuid(),
      testId: test.id, group: String(row.group), code: cn, name: name,
      status: 'IN_PROGRESS', startedAt: now, submittedAt: '', durationSec: '', score: '', max: maxPoints_(test),
      sections: {}, answers: {}, detail: {}, overrides: {}, strikes: 0, flags: {},
      events: [{ t: 0, e: 'start' }], device: String(device || '').slice(0, 300), lastSeen: now, plays: {}, grants: {}
    };
    writeAttempt_(null, att);
    return {
      ok: true, resumed: false, attemptId: att.attemptId, name: name, startedAt: now,
      minutes: test.minutes, strikesMax: test.strikes || 3, strikes: 0, answers: {}, events: att.events,
      plays: {}, grants: {}, test: publicTest_(test)
    };
  });
}

function saveProgress(attemptId, answers, events, strikes, plays) {
  return withLock_(function () {
    var now = Date.now();
    var a = findAttempt_(attemptId);
    if (!a) return { ok: false, status: 'MISSING' };
    if (a.status !== 'IN_PROGRESS') return { ok: false, status: a.status };
    a.answers = answers || {};
    a.events = (events || []).slice(-CONFIG.EVENTS_MAX);
    a.strikes = Math.max(a.strikes || 0, Number(strikes) || 0);
    mergePlays_(a, plays);
    a.lastSeen = now;
    writeAttempt_(a._row, a);
    return { ok: true, status: a.status, plays: a.plays, grants: a.grants };
  });
}

function submitAttempt(attemptId, answers, events, strikes, reason, plays) {
  return withLock_(function () {
    var now = Date.now();
    var a = findAttempt_(attemptId);
    if (!a) return { ok: false, msg: 'Attempt not found.' };
    if (a.status === 'VOID') return { ok: false, msg: 'Your teacher cancelled this attempt.' };
    var test = getTest_(a.testId, true);
    if (a.status !== 'IN_PROGRESS') return { ok: true, already: true };
    var status = reason === 'STOPPED' ? 'STOPPED' : (reason === 'TIMEOUT' ? 'TIMEOUT' : 'SUBMITTED');
    mergePlays_(a, plays);
    finalize_(a, test, answers || {}, events || [], strikes, status, now);
    var res = { ok: true };
    if (test.showScore) { res.score = a.score; res.max = a.max; }
    return res;
  });
}

/* ================================================================== teacher: auth */

function sha_(s) {
  return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s, Utilities.Charset.UTF_8));
}

function setPassword_(pw) {
  var salt = Utilities.getUuid();
  var p = PropertiesService.getScriptProperties();
  p.setProperty('PW_SALT', salt);
  p.setProperty('PW_HASH', sha_(salt + '|' + pw));
}

function passwordOk_(pw) {
  var hash = prop_('PW_HASH'), salt = prop_('PW_SALT');
  if (!hash) return String(pw) === CONFIG.DEFAULT_PASSWORD;
  return sha_(salt + '|' + String(pw)) === hash;
}

function secret_() {
  var s = prop_('TOKEN_SECRET');
  if (!s) { s = Utilities.getUuid() + Utilities.getUuid(); PropertiesService.getScriptProperties().setProperty('TOKEN_SECRET', s); }
  return s;
}

function sign_(payload) {
  return Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(payload, secret_())).replace(/=+$/, '');
}

function teacherLogin_(pw) {
  var cache = CacheService.getScriptCache();
  var fails = Number(cache.get('login_fails') || 0);
  if (fails >= 10) return { ok: false, error: 'Too many wrong passwords. Wait 10 minutes.' };
  if (!passwordOk_(pw)) {
    cache.put('login_fails', String(fails + 1), 600);
    return { ok: false, error: 'Wrong password.' };
  }
  var exp = Date.now() + CONFIG.TOKEN_HOURS * 3600000;
  var payload = 'T' + exp;
  return { ok: true, token: payload + '.' + sign_(payload), expires: exp, defaultPassword: !prop_('PW_HASH') || passwordOk_(CONFIG.DEFAULT_PASSWORD) };
}

function checkToken_(token) {
  var parts = String(token || '').split('.');
  if (parts.length !== 2) return false;
  var exp = Number(parts[0].slice(1));
  if (!exp || exp < Date.now()) return false;
  return sign_(parts[0]) === parts[1];
}

function saveSettings_(r) {
  var p = PropertiesService.getScriptProperties();
  if (r.siteUrl !== undefined) {
    var u = String(r.siteUrl || '').trim();
    if (u && !/^https:\/\//.test(u)) throw new Error('The site address must start with https://');
    p.setProperty('SITE_URL', u);
  }
  if (r.newPassword) {
    if (!passwordOk_(r.oldPassword)) throw new Error('The current password is wrong.');
    if (String(r.newPassword).length < 8) throw new Error('The new password needs at least 8 characters.');
    setPassword_(String(r.newPassword));
  }
  return { ok: true };
}

/* ================================================================== teacher: data */

function teacherOverview_() {
  var list = allTests_(), byId = {}, stats = {};
  list.forEach(function (x) { byId[x.test.id] = x.test; });
  var expireError = safeExpire_(byId);
  var attempts = readTable_(SHEET_ATTEMPTS).map(attemptFromRow_);
  attempts.forEach(function (a) {
    if (a.status !== 'VOID' && a.status !== 'IN_PROGRESS' && byId[a.testId]) {
      var g = grade_(byId[a.testId], a.answers, a.overrides);
      a.score = g.score; a.max = g.max; a.detail = g.detail;
    }
    var s = stats[a.testId] = stats[a.testId] || { done: 0, live: 0, sum: 0, pending: 0, groups: {}, last: 0 };
    s.groups[a.group] = 1;
    s.last = Math.max(s.last, a.lastSeen || a.startedAt || 0);
    if (a.status === 'IN_PROGRESS') s.live++;
    else if (a.status !== 'VOID') {
      s.done++;
      if (a.max) s.sum += a.score / a.max;
      Object.keys(a.detail || {}).forEach(function (k) { if (a.detail[k] && a.detail[k].pending) s.pending++; });
    }
  });
  var tests = list.map(function (x) {
    var t = x.test, s = stats[t.id] || { done: 0, live: 0, sum: 0, pending: 0, groups: {}, last: 0 };
    return {
      id: t.id, title: t.title, subtitle: t.subtitle || '', course: t.course || '', minutes: t.minutes,
      items: countItems_(t), max: maxPoints_(t), status: x.status, updatedAt: x.updatedAt,
      sections: t.sections.map(function (sc) { return { key: sc.key, title: sc.title }; }),
      hasAudio: !!(t.audio && Object.keys(t.audio).length), hasWriting: JSON.stringify(t).indexOf('"type":"write"') >= 0,
      done: s.done, live: s.live, avg: s.done ? Math.round(100 * s.sum / s.done) : null, pending: s.pending,
      groups: Object.keys(s.groups), last: s.last || null
    };
  });
  var codes = readTable_(SHEET_CODES).filter(function (r) { return String(r.code).trim(); }).map(codeOut_);
  var roster = {};
  readTable_(SHEET_ROSTER).forEach(function (r) {
    var g = String(r.group).trim(), n = String(r.name).trim();
    if (g && n) (roster[g] = roster[g] || []).push(n);
  });
  return { tests: tests, codes: codes, roster: roster, version: VERSION, expireError: expireError };
}

function teacherData_(testId) {
  safeExpire_();
  var test = getTest_(testId, true);
  var attempts = readTable_(SHEET_ATTEMPTS).map(attemptFromRow_).filter(function (a) { return a.testId === testId; });
  // Marks are always counted with the current answer key, so a fixed key updates old results too.
  attempts.forEach(function (a) {
    if (a.status !== 'VOID') {
      var g = grade_(test, a.answers, a.overrides);
      a.detail = g.detail; a.sections = g.sections; a.score = g.score; a.max = g.max;
    }
    if (a.status === 'IN_PROGRESS') a.flags = summarizeFlags_(a.events, a.strikes);
    delete a._row;
  });
  return { test: test, attempts: attempts };
}

/** value: true/false = count/don't count an auto-marked item; null = automatic. For `write`: a number 0…points. */
function teacherOverride_(attemptId, itemId, value) {
  return withLock_(function () {
    var a = findAttempt_(attemptId);
    if (!a) throw new Error('Attempt not found.');
    var test = getTest_(a.testId, true), it = findItem_(test, itemId);
    if (!it) throw new Error('Unknown question: ' + itemId);
    if (value === null || value === undefined || value === '') delete a.overrides[itemId];
    else if (it.type === 'write') a.overrides[itemId] = Math.max(0, Math.min(itemPoints_(it), Number(value) || 0));
    else a.overrides[itemId] = !!value;
    var g = grade_(test, a.answers, a.overrides);
    a.detail = g.detail; a.sections = g.sections; a.max = g.max;
    if (a.status !== 'IN_PROGRESS') a.score = g.score;
    writeAttempt_(a._row, a);
    return { ok: true };
  });
}

function teacherVoid_(attemptId) {
  return withLock_(function () {
    var a = findAttempt_(attemptId);
    if (!a) throw new Error('Attempt not found.');
    a.status = 'VOID';
    a.events.push({ t: Date.now() - a.startedAt, e: 'voided_by_teacher' });
    writeAttempt_(a._row, a);
    return { ok: true };
  });
}

function teacherDeleteAttempt_(attemptId) {
  return withLock_(function () {
    var a = findAttempt_(attemptId);
    if (!a) throw new Error('Attempt not found.');
    sheet_(SHEET_ATTEMPTS).deleteRow(a._row);
    return { ok: true };
  });
}

function teacherFinish_(attemptId) {
  return withLock_(function () {
    var a = findAttempt_(attemptId);
    if (!a) throw new Error('Attempt not found.');
    if (a.status !== 'IN_PROGRESS') return { ok: true };
    a.events.push({ t: Date.now() - a.startedAt, e: 'finished_by_teacher' });
    finalize_(a, getTest_(a.testId, true), a.answers, a.events, a.strikes, 'SUBMITTED', Date.now());
    return { ok: true };
  });
}

/** One more listening play for one student (e.g. the sound failed in class). */
function teacherGrantPlay_(attemptId, audioId) {
  return withLock_(function () {
    var a = findAttempt_(attemptId);
    if (!a) throw new Error('Attempt not found.');
    if (a.status !== 'IN_PROGRESS') throw new Error('The student is not writing the test now.');
    a.grants = a.grants || {};
    a.grants[audioId] = (Number(a.grants[audioId]) || 0) + 1;
    a.events.push({ t: Date.now() - a.startedAt, e: 'grant_play', a: audioId });
    writeAttempt_(a._row, a);
    return { ok: true, grants: a.grants };
  });
}
