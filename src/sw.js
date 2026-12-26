/* My Coach service worker. __LIST__ and __VER__ are filled in at build time. */
const V = 'mc-__VER__', PICS = 'mc-pics', LIST = __LIST__;
const at = (u) => new URL(u, self.registration.scope).href;
self.addEventListener('install', (e) => e.waitUntil((async () => { const c = await caches.open(V); const q = LIST.slice(); await Promise.all(Array.from({ length: 6 }, async () => { for (let u = q.shift(); u; u = q.shift()) { const r = await fetch(new Request(at(u), { cache: 'reload' })); if (!r.ok) throw new Error(u + ' ' + r.status); await c.put(at(u), r); } })); })()));
self.addEventListener('activate', (e) => e.waitUntil((async () => { for (const k of await caches.keys()) if (k.startsWith('mc-') && k !== V && k !== PICS) await caches.delete(k); await self.clients.claim(); })()));
self.addEventListener('message', (e) => { if (e.data === 'skip') self.skipWaiting(); });
self.addEventListener('fetch', (e) => {
  const r = e.request, u = new URL(r.url); if (r.method !== 'GET' || u.origin !== location.origin || !u.href.startsWith(self.registration.scope)) return;
  if (r.mode === 'navigate') { e.respondWith((async () => (await (await caches.open(V)).match(at('index.html'))) || fetch(r))()); return; }
  e.respondWith((async () => { const k = u.origin + u.pathname; const c = await caches.open(V); const hit = (await c.match(k)) || (await (await caches.open(PICS)).match(k)); if (hit) return hit; const res = await fetch(r); if (res.ok && u.pathname.includes('/ex/')) { const p = await caches.open(PICS); await p.put(k, res.clone()).catch(() => {}); } return res; })());
});
// ---- reminders: the server only sends a kind. The words are made here, on the phone.
const read = () => new Promise((ok) => { const o = indexedDB.open('my-coach', 1); o.onerror = () => ok(null); o.onupgradeneeded = () => { o.transaction.abort(); }; o.onsuccess = () => { try { const g = o.result.transaction('kv').objectStore('kv').get('state'); g.onsuccess = () => { ok(g.result || null); o.result.close(); }; g.onerror = () => ok(null); } catch { ok(null); } }; });
const day = (n = 0) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Zurich', year: 'numeric', month: '2-digit', day: '2-digit' }).format(Date.now() + n * 864e5);
function words(kind, st) {
  const t = day(), s = st ? st.sessions.filter((x) => x.date === t && x.status === 'planned') : []; const home = s.find((x) => ['home', 'mobility', 'hiit'].includes(x.sport)), out = s.find((x) => !['home', 'mobility', 'hiit'].includes(x.sport)); const did = st && st.activities.some((a) => a.date === t);
  if (kind === 'daily') return home ? [home.title, `${home.minutes} minutes. Ready when you are.`] : ['Time to move', 'Your short session is waiting.'];
  if (kind === 'upcoming') return out ? [`${out.title}${out.start ? ' at ' + out.start : ''}`, 'Get your things ready.'] : ['Session coming up', 'Get your things ready.'];
  if (kind === 'missed') return did ? ['Done for today', 'Rest well tonight.'] : ['Still time for ten minutes', 'Easy mobility counts and keeps your streak.'];
  if (kind === 'weekly') { if (!st) return ['Your week', 'Open My Coach for your summary.']; const from = day(-6); const a = st.activities.filter((x) => x.date >= from); return ['Your week', a.length ? `${a.length} session${a.length > 1 ? 's' : ''}, ${a.reduce((n, x) => n + x.minutes, 0)} minutes. See what comes next.` : 'A quiet one. Next week is ready for you.']; }
  return ['Reminders work', 'This is how your coach will reach you.'];
}
self.addEventListener('push', (e) => e.waitUntil((async () => { let kind = ''; try { kind = e.data.json().kind; } catch { /* still show something */ } const [title, body] = words(kind, await read().catch(() => null)); await self.registration.showNotification(title, { body, tag: 'mc-' + kind, icon: at('icons/icon-192.png'), badge: at('icons/badge.png'), data: { to: kind === 'weekly' ? '#/progress' : '#/today' } }); })()));
self.addEventListener('notificationclick', (e) => { e.notification.close(); const to = at('./') + (e.notification.data?.to || ''); e.waitUntil((async () => { const l = await self.clients.matchAll({ type: 'window', includeUncontrolled: true }); if (l[0]) { await l[0].focus(); l[0].postMessage({ go: e.notification.data?.to }); } else await self.clients.openWindow(to); })()); });
