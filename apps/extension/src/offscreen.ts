// Offscreen document: MV3 service workers can't play audio, so the worker asks this page to.
let playing = 0;

chrome.runtime.onMessage.addListener((msg: { target?: string; type?: string; url?: string; volume?: number }) => {
  if (msg?.target !== 'offscreen' || msg.type !== 'play' || !msg.url) return;
  const audio = new Audio(msg.url);
  audio.volume = Math.max(0, Math.min(1, msg.volume ?? 0.8));
  playing++;
  const done = () => {
    playing = Math.max(0, playing - 1);
    if (playing === 0) void chrome.runtime.sendMessage({ target: 'sw', type: 'idle' });
  };
  audio.addEventListener('ended', done, { once: true });
  audio.addEventListener('error', done, { once: true });
  void audio.play().catch(done);
});
