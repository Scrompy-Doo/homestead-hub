/* Finds new versions of the hub on GitHub Pages. The button on Home checks right away; the hub also checks
   every 30 minutes and installs by itself while it is asleep, so nobody loses what they were typing. */
(() => {
const FILES = ['index.html', 'storage.js', 'config.js', 'update.js'], $ = i => document.getElementById(i);
const state = $('upState'), btn = $('upBtn'); let first = null, ready = false, busy = false;
const read = async () => (await Promise.all(FILES.map(async f => { const r = await fetch(`${f}?t=${Date.now()}`, { cache: 'no-store' }); if (!r.ok) throw Error(r.status); return r.text(); })));
async function check() {
  if (ready) return true;
  const t = await read(), all = t.join('\n'), v = t[0].match(/HUB_VERSION\s*=\s*'([^']+)'/)?.[1];
  ready = (v && v !== window.HUB_VERSION) || (first !== null && all !== first); first ??= all;
  if (ready) { state.textContent = 'A new version is ready.'; btn.textContent = 'Update now'; btn.className = 'go'; }
  return ready;
}
async function install(asleep) {
  if (busy) return;
  /* at most one automatic try every 20 minutes, in case GitHub is still serving the old copy */
  if (asleep) try { if (Date.now() - (+localStorage.getItem('hub-tried') || 0) < 12e5) return; localStorage.setItem('hub-tried', Date.now()); } catch {}
  busy = true; state.textContent = 'Updating…';
  try { await Promise.all(FILES.map(f => fetch(f, { cache: 'reload' }))); if (asleep) sessionStorage.setItem('hub-asleep', '1'); location.reload(); }
  catch { busy = false; state.textContent = 'The update did not finish. Check the connection and try again.'; }
}
btn.onclick = async () => {
  if (ready) { install(false); return; }
  btn.disabled = true; state.textContent = 'Checking GitHub…';
  try { if (await check()) await install(false); else state.textContent = `Up to date. Version ${window.HUB_VERSION}.`; }
  catch { state.textContent = 'Could not check. Try again when you are online.'; }
  btn.disabled = false;
};
state.textContent = `Version ${window.HUB_VERSION}`;
const quiet = async () => { try { if (await check() && !$('sleep').hidden) install(true); } catch {} };
setTimeout(quiet, 4000); setInterval(quiet, 18e5);
/* an update found while awake goes in once the hub falls asleep */
setInterval(() => { if (ready && !$('sleep').hidden) install(true); }, 6e4);
})();
