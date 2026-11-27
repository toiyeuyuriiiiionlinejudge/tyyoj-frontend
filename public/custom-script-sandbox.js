/**
 * Isolated execution harness inside `<iframe sandbox="allow-scripts">` (opaque origin `null`).
 * Runs user custom JavaScript delivered via `postMessage` without access to parent DOM,
 * `document.cookie`, `localStorage`, or authenticated network calls.
 */
window.addEventListener('message', function (event) {
  if (event.source !== window.parent) return;
  var msg = event.data;
  if (!msg || msg.type !== 'TYYOJ_EXEC_CUSTOM_SCRIPT' || typeof msg.code !== 'string') {
    return;
  }
  try {
    var fn = new Function(msg.code);
    fn();
  } catch (err) {
    console.error('[TYYOJ Custom Script Sandbox Error]', err);
  }
});
