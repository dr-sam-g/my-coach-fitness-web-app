// My Coach reminder sender. Turn "Verify JWT" OFF for this function: it does its own checks.
// It knows push addresses, reminder times and one of four kinds. Nothing else.
type Dev = { id: string; endpoint: string; p256dh: string; auth: string };
type Env = { url: string; key: string };
const enc = new TextEncoder();
export const b64 = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b as ArrayBuffer))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const unb64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const cat = (...l: Uint8Array[]) => { const o = new Uint8Array(l.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of l) { o.set(x, i); i += x.length; } return o; };
const hkdf = async (salt: Uint8Array, ikm: Uint8Array, info: Uint8Array, n: number) => new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info } as HkdfParams, await crypto.subtle.importKey('raw', ikm as BufferSource, 'HKDF', false, ['deriveBits']), n * 8));
const hash = async (s: string) => b64(await crypto.subtle.digest('SHA-256', enc.encode(s)));

/** Encrypts one message for one phone (RFC 8291, aes128gcm). */
export async function encrypt(text: string, d: Pick<Dev, 'p256dh' | 'auth'>): Promise<Uint8Array> {
  const ua = unb64(d.p256dh); const pair = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']) as CryptoKeyPair; const as = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
  const pub = await crypto.subtle.importKey('raw', ua, { name: 'ECDH', namedCurve: 'P-256' }, false, []); const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: pub }, pair.privateKey, 256));
  const ikm = await hkdf(unb64(d.auth), shared, cat(enc.encode('WebPush: info\0'), ua, as), 32); const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16), nonce = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12);
  const body = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']), cat(enc.encode(text), new Uint8Array([2]))));
  return cat(salt, new Uint8Array([0, 0, 16, 0, as.length]), as, body);
}
/** Signs the request so the push service accepts it (RFC 8292). */
export async function vapid(endpoint: string, jwk: JsonWebKey, subject: string): Promise<string> {
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']); const p = (o: unknown) => b64(enc.encode(JSON.stringify(o)));
  const t = `${p({ typ: 'JWT', alg: 'ES256' })}.${p({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 43200, sub: subject })}`; const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(t)); return `vapid t=${t}.${b64(sig)}, k=${rawPub(jwk)}`;
}
export const rawPub = (j: JsonWebKey) => b64(cat(new Uint8Array([4]), unb64(j.x!), unb64(j.y!)));
/** Only real push services, so the sender can never be pointed at another address. */
export const okEndpoint = (s: unknown): s is string => { try { const u = new URL(String(s)); return String(s).length < 900 && u.protocol === 'https:' && !u.port && !u.username && (u.hostname === 'web.push.apple.com' || u.hostname.endsWith('.push.apple.com') || u.hostname === 'fcm.googleapis.com' || u.hostname === 'updates.push.services.mozilla.com' || u.hostname.endsWith('.notify.windows.com')); } catch { return false; } };
const KINDS = ['daily', 'upcoming', 'missed', 'weekly'];

export async function handle(req: Request, env: Env, net: typeof fetch = fetch): Promise<Response> {
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type', 'access-control-allow-methods': 'POST', 'content-type': 'application/json' }; const out = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: cors });
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors }); if (req.method !== 'POST') return out({ error: 'Use POST' }, 405);
  const rpc = async (fn: string, args: unknown) => { const r = await net(`${env.url}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: env.key, 'content-type': 'application/json', ...(env.key.startsWith('ey') ? { authorization: `Bearer ${env.key}` } : {}) }, body: JSON.stringify(args) }); if (!r.ok) throw new Error(`database ${fn} ${r.status}`); return r.json(); };
  const keys = async () => { let k = await rpc('coach_keys', { p_new: null, p_url: `${env.url}/functions/v1/coach-push` }); if (!k.vapid) { const p = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']) as CryptoKeyPair; k = await rpc('coach_keys', { p_new: JSON.stringify(await crypto.subtle.exportKey('jwk', p.privateKey)), p_url: null }); } return { jwk: JSON.parse(k.vapid) as JsonWebKey, cron: k.cron as string }; };
  const send = async (d: Dev, kind: string, jwk: JsonWebKey) => { if (!okEndpoint(d.endpoint)) return 0; const { key_ops: _k, ext: _e, ...j } = jwk; const r = await net(d.endpoint, { method: 'POST', redirect: 'error', headers: { authorization: await vapid(d.endpoint, j, env.url), 'content-encoding': 'aes128gcm', 'content-type': 'application/octet-stream', ttl: '1800', urgency: 'high' }, body: await encrypt(JSON.stringify({ kind }), d) as BodyInit }); await r.body?.cancel(); if (r.status === 404 || r.status === 410) await rpc('coach_remove', { p_id: d.id, p_hash: null }); return r.status; };
  try {
    const raw = await req.text(); if (raw.length > 20000) return out({ error: 'Too large' }, 413); let b: any; try { b = JSON.parse(raw); } catch { return out({ error: 'Bad request' }, 400); } if (!b || typeof b !== 'object') return out({ error: 'Bad request' }, 400);
    if (b.action === 'key') return out({ publicKey: rawPub((await keys()).jwk) });
    if (b.action === 'run') { const k = await keys(); const got = req.headers.get('x-coach-cron') ?? ''; if (!k.cron || (await hash(got)) !== (await hash(k.cron))) return out({ error: 'No' }, 401); const due = await rpc('coach_due', {}) as (Dev & { kind: string })[]; const res = await Promise.allSettled(due.map((d) => send(d, d.kind, k.jwk))); return out({ sent: res.filter((r) => r.status === 'fulfilled' && r.value >= 200 && r.value < 300).length, due: due.length }); }
    if (b.action === 'register') { const s = b.sub; if (!okEndpoint(s?.endpoint) || typeof s.p256dh !== 'string' || typeof s.auth !== 'string' || unb64(s.p256dh).length !== 65 || unb64(s.auth).length !== 16) return out({ error: 'This push address is not supported' }, 400); const secret = b64(crypto.getRandomValues(new Uint8Array(32))); const id = await rpc('coach_register', { p_endpoint: s.endpoint, p_p256dh: s.p256dh, p_auth: s.auth, p_hash: await hash(secret) }); return id ? out({ id, secret }) : out({ error: 'Too many devices are registered' }, 429); }
    if (typeof b.id !== 'string' || !/^[0-9a-f-]{36}$/i.test(b.id) || typeof b.secret !== 'string' || b.secret.length > 100) return out({ error: 'Unknown device' }, 401); const p_hash = await hash(b.secret);
    if (b.action === 'sync') { if (!Array.isArray(b.items) || b.items.length > 150 || !b.items.every((x: any) => x && KINDS.includes(x.kind) && typeof x.at === 'string' && x.at.length < 40 && !isNaN(Date.parse(x.at)))) return out({ error: 'Bad list' }, 400); const ok = await rpc('coach_sync', { p_id: b.id, p_hash, p_items: b.items.map((x: any) => ({ at: new Date(x.at).toISOString(), kind: x.kind })) }); return ok ? out({ ok: true }) : out({ error: 'Unknown device' }, 401); }
    if (b.action === 'remove') { await rpc('coach_remove', { p_id: b.id, p_hash }); return out({ ok: true }); }
    if (b.action === 'test') { const d = await rpc('coach_device', { p_id: b.id, p_hash }) as Dev | null; if (!d) return out({ error: 'Unknown device' }, 401); const s = await send(d, 'test', (await keys()).jwk); return s >= 200 && s < 300 ? out({ ok: true }) : out({ error: `The push service answered ${s}` }, 502); }
    return out({ error: 'Unknown action' }, 400);
  } catch (e) { console.error(e instanceof Error ? e.message : 'error'); return out({ error: 'The sender had a problem. Was the SQL step run?' }, 500); }
}
const D = (globalThis as any).Deno;
if (D?.serve) { let key = D.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''; try { const k = JSON.parse(D.env.get('SUPABASE_SECRET_KEYS') ?? '{}'); key = k.default ?? Object.values(k)[0] ?? key; } catch { /* older project */ } D.serve((r: Request) => handle(r, { url: D.env.get('SUPABASE_URL')!, key })); }
