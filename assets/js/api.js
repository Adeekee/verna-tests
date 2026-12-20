/* Talks to the Apps Script API. One POST per call; plain-text body avoids a CORS pre-flight. */
(function () {
  var CFG = window.VERNA_CONFIG || {};
  function apiUrl() {
    try { var o = localStorage.getItem('vt_api_override'); if (o) return o; } catch (e) {}
    return CFG.API_URL;
  }
  function post(action, data, opts) {
    opts = opts || {};
    var body = Object.assign({ action: action }, data || {});
    var url = apiUrl();
    if (!url || url.indexOf('PASTE_YOUR') >= 0) return Promise.reject(new Error('The site is not connected yet: put the API address into assets/js/config.js (see docs/SETUP.md).'));
    var timeout = opts.timeout || 30000, tries = opts.retries == null ? 1 : opts.retries;
    function once() {
      var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, timeout) : null;
      return fetch(url, { method: 'POST', body: JSON.stringify(body), redirect: 'follow', signal: ctrl ? ctrl.signal : undefined })
        .then(function (r) {
          if (!r.ok) throw new Error('Server answered ' + r.status);
          return r.json();
        })
        .finally(function () { if (timer) clearTimeout(timer); });
    }
    function attempt(left) {
      return once().catch(function (e) {
        if (left > 0) return new Promise(function (res) { setTimeout(res, 1200); }).then(function () { return attempt(left - 1); });
        var m = e && e.name === 'AbortError' ? 'The server did not answer in time.' : (e && e.message) || 'No connection.';
        var err = new Error(m); err.network = true; throw err;
      });
    }
    return attempt(tries);
  }
  window.VT_API = { post: post, url: apiUrl };
})();
