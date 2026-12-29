// Hands the email sign-in link to the Progress Tracker extension (Chrome or Edge).
// The extension accepts messages only from this origin (manifest "externally_connectable").
(function () {
  'use strict';
  var EXTENSION_IDS = [
    'dmehnpaobpcgaombbpfnkljcfcchjkie', // Chrome Web Store
    'kikpdgmgbcdkjeibplnpnpkjfegmenon', // Microsoft Edge Add-ons
  ];
  // Unpacked development builds: add ?ext=<id> to the action URL (handled by the extension in dev mode).
  var params = new URLSearchParams(location.search);
  var devId = params.get('ext');
  if (devId && /^[a-p]{32}$/.test(devId)) EXTENSION_IDS.push(devId);

  var link = location.href;
  var statusEl = document.getElementById('status');
  var fallback = document.getElementById('fallback');

  function showFallback(message) {
    statusEl.textContent = message;
    fallback.hidden = false;
  }

  if (!params.get('oobCode')) {
    showFallback('This page only works with a sign-in link from Progress Tracker.');
    document.getElementById('copy').hidden = true;
    return;
  }

  var runtime = window.chrome && window.chrome.runtime;
  if (!runtime || !runtime.sendMessage) {
    showFallback('Progress Tracker isn\u2019t installed in this browser.');
  } else {
    var pending = EXTENSION_IDS.length;
    var done = false;
    EXTENSION_IDS.forEach(function (id) {
      try {
        runtime.sendMessage(id, { type: 'signin-link', link: link }, function (response) {
          void (runtime.lastError); // not installed under this ID
          pending--;
          if (done) return;
          if (response && response.ok) {
            done = true;
            statusEl.textContent = 'You\u2019re signed in. You can close this tab and return to Progress Tracker.';
            history.replaceState(null, '', location.pathname); // drop the one-time code from the address bar
          } else if (response && response.error) {
            done = true;
            showFallback('Sign-in failed: ' + response.error);
          } else if (pending === 0) {
            showFallback('Progress Tracker isn\u2019t installed in this browser.');
          }
        });
      } catch {
        pending--;
        if (pending === 0 && !done) showFallback('Progress Tracker isn\u2019t installed in this browser.');
      }
    });
  }

  document.getElementById('copy').addEventListener('click', function () {
    navigator.clipboard.writeText(link).then(function () {
      document.getElementById('copied').hidden = false;
    });
  });
})();
