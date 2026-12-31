/* Where the hub keeps its data. With config.js filled in: Firebase, shared live by every signed-in device.
   Without it: this browser only. index.html talks to both through window.claude.use('db' | 'assets'). */
(() => {
const SDK = 'https://www.gstatic.com/firebasejs/13.5.0/';
const cfg = window.HUB_FIREBASE || {}, cloud = !!(cfg.apiKey && cfg.projectId);
window.hubLocal = !cloud;

/* ---- a small on-device store: documents (local mode) and photo files (both modes) ---- */
let idb;
const openIdb = () => idb ||= new Promise((ok, no) => {
  const r = indexedDB.open('homestead-hub', 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('docs'); r.result.createObjectStore('blobs'); };
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
});
const tx = async (store, mode, fn) => {
  const d = await openIdb();
  return new Promise((ok, no) => { const t = d.transaction(store, mode), q = fn(t.objectStore(store)); t.oncomplete = () => ok(q?.result); t.onerror = t.onabort = () => no(t.error); });
};
const deep = (a, b) => { const o = { ...a }; for (const k in b) o[k] = b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) ? deep(o[k] || {}, b[k]) : b[k]; return o; };

/* ---- photos: a screen-size file and a thumbnail, each fetched once per device and then kept ---- */
let getRemote = null, putRemote = null, dropRemote = null;
const urls = new Map();
window.hubPhoto = async (id, thumb) => {
  const key = id + (thumb ? '_t' : '');
  if (urls.has(key)) { const u = urls.get(key); urls.delete(key); urls.set(key, u); return u; }
  let b = await tx('blobs', 'readonly', s => s.get(key)).catch(() => null);
  if (!b && getRemote) { b = await getRemote(key); if (b) tx('blobs', 'readwrite', s => s.put(b, key)).catch(() => {}); }
  if (!b) return '';
  const u = URL.createObjectURL(b); urls.set(key, u);
  const full = [...urls.keys()].filter(k => !k.endsWith('_t'));
  if (full.length > 6) { URL.revokeObjectURL(urls.get(full[0])); urls.delete(full[0]); }
  return u;
};
async function small(blob) {
  const b = await createImageBitmap(blob), k = Math.min(1, 420 / Math.max(b.width, b.height)), c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(b.width * k)); c.height = Math.max(1, Math.round(b.height * k)); c.getContext('2d').drawImage(b, 0, 0, c.width, c.height); b.close();
  return new Promise((ok, no) => c.toBlob(x => x ? ok(x) : no(Error('encode')), 'image/jpeg', .8));
}
const assets = {
  async upload(blob) {
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 10), t = await small(blob);
    if (putRemote) { await putRemote(id, blob); await putRemote(id + '_t', t); }
    const keep = Promise.all([tx('blobs', 'readwrite', s => s.put(blob, id)), tx('blobs', 'readwrite', s => s.put(t, id + '_t'))]);
    if (putRemote) await keep.catch(() => {}); else await keep;
    return { id };
  },
  async delete(id) {
    for (const k of [id, id + '_t']) { if (dropRemote) await dropRemote(k); await tx('blobs', 'readwrite', s => s.delete(k)).catch(() => {}); }
    return { deleted: true };
  }
};

/* ---- this device only ---- */
function localDb() {
  const mem = {}, subs = [], snap = k => ({ id: k.split('/').pop(), exists: k in mem, data: () => mem[k], metadata: { fromCache: false } });
  const tell = c => subs.filter(s => s.c === c).forEach(s => s.fire());
  const loaded = tx('docs', 'readonly', s => { const q = s.openCursor(); q.onsuccess = () => { const c = q.result; if (c) { mem[c.key] = c.value; c.continue(); } }; });
  const write = async (k, v) => { await loaded; await tx('docs', 'readwrite', s => v ? s.put(v, k) : s.delete(k)); if (v) mem[k] = v; else delete mem[k]; tell(k.split('/')[0]); };
  return {
    doc: k => ({ get: async () => (await loaded, snap(k)), set: d => write(k, d), mergeSet: async d => { await loaded; return write(k, deep(mem[k] || {}, d)); }, delete: () => write(k, null) }),
    collection: c => ({ onSnapshot(next, err) { const s = { c, fire: () => next({ docs: Object.keys(mem).filter(k => k.startsWith(c + '/')).map(snap), metadata: { fromCache: false } }) }; subs.push(s); loaded.then(s.fire, e => err?.({ code: 'unavailable', message: String(e) })); } })
  };
}

/* ---- Firebase ---- */
const code = e => ({ code: { 'permission-denied': 'denied', unauthenticated: 'denied', 'resource-exhausted': 'quota_exceeded', 'invalid-argument': 'invalid_argument' }[e?.code] || 'unavailable', message: e?.message || '' });
/* a write is safe on this device at once; don't hold the screen for a slow connection */
const settle = p => { let late = false; p.catch(e => late && dispatchEvent(new CustomEvent('hub-error', { detail: code(e) }))); return Promise.race([p.catch(e => { throw code(e); }), new Promise(r => setTimeout(() => { late = true; r(); }, 5000))]); };

function signIn(auth, A) {
  return new Promise(done => {
    let box;
    A.onAuthStateChanged(auth, u => {
      if (u) { box?.remove(); done(u); return; }
      if (box) return;
      box = document.createElement('div'); box.id = 'signin';
      box.innerHTML = `<style>#signin{position:fixed;inset:0;z-index:60;display:grid;place-items:center;padding:16px;background:var(--bg)}#signin form{display:grid;gap:14px;width:min(400px,100%);background:var(--panel);border-radius:18px;padding:26px}#signin p{min-height:24px}</style>
      <form><h2>Family sign-in</h2><small>Sign in once on each device. It stays signed in.</small><label>Email<input type="email" id="si-email" autocomplete="username" required></label><label>Password<input type="password" id="si-pass" autocomplete="current-password" required></label><p role="alert"></p><button class="go">Sign in</button><button type="button" class="quiet">Forgot password</button></form>`;
      document.body.append(box);
      const f = box.querySelector('form'), msg = t => { box.querySelector('p').textContent = t; }, email = () => box.querySelector('#si-email').value.trim();
      f.onsubmit = async e => {
        e.preventDefault(); msg('Signing in…');
        try { await A.signInWithEmailAndPassword(auth, email(), box.querySelector('#si-pass').value); }
        catch (x) { msg({ 'auth/network-request-failed': 'No connection. Check the Wi-Fi and try again.', 'auth/too-many-requests': 'Too many tries. Wait a few minutes.', 'auth/operation-not-allowed': 'Email sign-in is not turned on in Firebase yet.', 'auth/configuration-not-found': 'Authentication is not set up in Firebase yet.' }[x.code] || (/api-key/.test(x.code) ? 'The Firebase details in config.js look wrong.' : 'That email and password did not match.')); }
      };
      f.querySelector('.quiet').onclick = async () => { if (!email()) { msg('Type the email first.'); return; } await A.sendPasswordResetEmail(auth, email()).catch(() => {}); msg('If that email has an account, a reset link is on its way.'); };
    });
  });
}

const start = (async () => {
  if (!cloud) return { db: localDb(), assets };
  const [App, A, F] = await Promise.all(['app', 'auth', 'firestore'].map(m => import(SDK + `firebase-${m}.js`)));
  const app = App.initializeApp(cfg), auth = A.getAuth(app);
  window.hubTestAuth?.(A, auth);
  const fs = F.initializeFirestore(app, { ignoreUndefinedProperties: true, localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }) });
  await signIn(auth, A);
  window.hubSignOut = async () => { await A.signOut(auth); location.reload(); };
  getRemote = async k => { const s = await F.getDoc(F.doc(fs, 'blobs', k)); return s.exists() ? new Blob([s.data().b.toUint8Array()], { type: 'image/jpeg' }) : null; };
  putRemote = async (k, b) => { try { await F.setDoc(F.doc(fs, 'blobs', k), { b: F.Bytes.fromUint8Array(new Uint8Array(await b.arrayBuffer())) }); } catch (e) { const c = code(e); throw c.code === 'quota_exceeded' ? { ...c, code: 'quota_or_state' } : c; } };
  dropRemote = k => F.deleteDoc(F.doc(fs, 'blobs', k));
  const wrap = s => ({ id: s.id, exists: s.exists(), data: () => s.data(), metadata: s.metadata });
  return {
    assets,
    db: {
      doc: k => { const r = F.doc(fs, k); return { get: async () => wrap(await F.getDoc(r)), set: d => settle(F.setDoc(r, d)), mergeSet: d => settle(F.setDoc(r, d, { merge: true })), delete: () => settle(F.deleteDoc(r)) }; },
      collection: c => ({ onSnapshot: (next, err) => F.onSnapshot(F.collection(fs, c), { includeMetadataChanges: true }, q => next({ docs: q.docs.map(wrap), metadata: q.metadata }), e => err?.(code(e))) })
    }
  };
})();
start.catch(e => console.error('Storage could not start', e));
window.claude = { use: async n => (await start)[n] || null };
})();
