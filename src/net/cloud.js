// Sauvegarde en ligne de la progression (niveau, pièces, tenues, classé, amis).
// Le joueur l'active lui-même : un compte invité est créé sur Supabase, puis il
// peut le relier à Google pour retrouver sa progression sur tous ses appareils.
// La bibliothèque Supabase n'est chargée qu'à ce moment-là (vendor/supabase.js).
import { store } from '../engine/util.js';
import { levelOf } from '../meta/account.js';
import { rankOnline } from './rankonline.js';
import { PC } from '../engine/pc.js';

// Clés du stockage local qui voyagent avec le compte (pas les réglages de l'appareil).
export const CLOUD_KEYS = ['account', 'wallet', 'skins', 'unlocks', 'profile', 'ranked', 'secret', 'friends', 'rivals', 'daily', 'badges', 'played', 'challenge', 'cups', 'outfits'];

let cfgP = null;
function config() {
  if (cfgP) return cfgP;
  const p = new URLSearchParams(location.search);
  if (p.get('api')) return (cfgP = Promise.resolve({ url: p.get('api').replace(/\/$/, ''), key: 'test', google: p.get('google') === '1' }));
  if (location.protocol === 'file:') return (cfgP = Promise.resolve(null));
  cfgP = fetch('online-config.json', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null))
    .then((c) => (c && /^https:\/\/[^/]+$/.test(String(c.url || '').replace(/\/$/, '')) && c.key ? { url: c.url.replace(/\/$/, ''), key: c.key, google: !!c.google } : null))
    .catch(() => null);
  return cfgP;
}

const backUrl = () => location.origin + location.pathname;
const oauthBack = () => /[#&?](access_token|code)=/.test(location.href);

export const cloud = {
  state: 'off', // off | unavailable | connecting | on | error
  user: null,
  cfg: null,
  listeners: new Set(),
  onChange(f) { this.listeners.add(f); return () => this.listeners.delete(f); },
  changed() { this.listeners.forEach((f) => f()); },
  get enabled() { return store.get('cloud', 0) === 1; },
  get google() { return !!(this.cfg && this.cfg.google); },

  async init(app) {
    this.app = app;
    store.onSet = (k) => { if (!this.applying && CLOUD_KEYS.includes(k)) this.push(); };
    const c = await config();
    if (!c) { this.state = 'unavailable'; this.changed(); return; }
    this.cfg = c;
    if (PC) PC.surConnexion((r) => this.finishGoogle(r));
    if (this.enabled || oauthBack()) { store.set('cloud', 1); this.connect(); }
  },

  loadLib() {
    if (window.supabase && window.supabase.createClient) return Promise.resolve();
    return new Promise((ok, ko) => {
      const s = document.createElement('script');
      s.src = 'vendor/supabase.js'; s.onload = ok; s.onerror = () => ko(new Error('lib'));
      document.head.appendChild(s);
    });
  },

  async enable() { store.set('cloud', 1); return this.connect(); },

  async connect() {
    if (!this.cfg || this.state === 'connecting') return;
    this.state = 'connecting'; this.changed();
    try {
      if (!this.sb) {
        await this.loadLib();
        this.sb = window.supabase.createClient(this.cfg.url, this.cfg.key, {
          auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: !PC, storageKey: 'midas.auth', ...(PC && { flowType: 'pkce' }) },
        });
        this.sb.auth.onAuthStateChange((ev, s) => {
          const prev = this.user && this.user.id;
          this.user = s ? s.user : null;
          // Connexion à un autre compte (Google déjà utilisé) : on reprend sa progression.
          if (s && prev && prev !== s.user.id) setTimeout(() => this.syncDown(true).catch(() => {}), 0);
          this.changed();
        });
      }
      let { data: { session } } = await this.sb.auth.getSession();
      if (!session) {
        const { data, error } = await this.sb.auth.signInAnonymously();
        if (error) throw error;
        session = data.session;
      }
      this.user = session.user;
      if (oauthBack()) history.replaceState(null, '', location.pathname + location.search.replace(/[?&](code|error[^=]*)=[^&]*/g, ''));
      await this.syncDown(false);
      this.state = 'on';
    } catch (e) {
      console.warn('Midas sauvegarde en ligne :', e && e.message);
      this.state = 'error';
    }
    this.changed();
  },

  isGuest() { return !this.user || this.user.is_anonymous || !(this.user.identities || []).some((i) => i.provider !== 'anonymous'); },
  email() { return (this.user && (this.user.email || (this.user.user_metadata || {}).email)) || ''; },

  snapshot() {
    const d = {};
    for (const k of CLOUD_KEYS) { const v = store.get(k, undefined); if (v !== undefined) d[k] = v; }
    return d;
  },

  // La progression la plus avancée (en XP) gagne ; force : on prend celle du compte.
  async syncDown(force) {
    const uid = this.user && this.user.id; if (!uid) return;
    const { data, error } = await this.sb.from('midas_saves').select('data').eq('user_id', uid).maybeSingle();
    if (error) throw error;
    const remote = data && data.data;
    const localXp = (store.get('account', {}) || {}).xp | 0;
    if (remote && (force || ((remote.account || {}).xp | 0) > localXp)) this.apply(remote);
    await this.pushNow();
  },

  apply(d) {
    this.applying = true;
    try { for (const k of CLOUD_KEYS) if (k in d) store.set(k, d[k]); } finally { this.applying = false; }
    this.restored = Date.now();
    this.changed();
    if (this.app && this.app.toast) this.app.toast('Progression récupérée depuis ton compte');
  },

  push() {
    if (this.state !== 'on') return;
    clearTimeout(this.pushT);
    this.pushT = setTimeout(() => this.pushNow().catch(() => {}), 2500);
  },

  async pushNow() {
    const uid = this.user && this.user.id; if (!uid || !this.sb) return;
    const data = this.snapshot();
    const xp = (data.account && data.account.xp) | 0;
    const { error } = await this.sb.from('midas_saves').upsert({ user_id: uid, data, xp, level: Math.min(999, levelOf(xp).level), updated_at: new Date().toISOString() });
    if (error) throw error;
    this.lastPush = Date.now();
  },

  // Invité -> Google : on relie Google au compte actuel (la progression suit).
  async linkGoogle() {
    if (!this.sb) return;
    await this.pushNow().catch(() => {});
    if (PC) return this.googlePC(true);
    const { error } = await this.sb.auth.linkIdentity({ provider: 'google', options: { redirectTo: backUrl() } });
    if (error) return this.signInGoogle();
  },
  // Compte Google déjà utilisé ailleurs : on s'y connecte et on reprend sa progression.
  async signInGoogle() {
    if (!this.sb) return;
    if (PC) return this.googlePC(false);
    await this.sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: backUrl() } });
  },

  // Version PC : Google refuse les fenêtres d'application. La connexion se fait
  // dans le navigateur du joueur, puis connexion-pc.html rappelle l'application
  // avec un code à usage unique (PKCE), inutilisable sans le secret gardé ici.
  async googlePC(link) {
    const auth = this.sb.auth;
    const opts = { provider: 'google', options: { redirectTo: PC.site + 'connexion-pc.html', skipBrowserRedirect: true } };
    let r = link ? await auth.linkIdentity(opts) : await auth.signInWithOAuth(opts);
    if (r.error && link) r = await auth.signInWithOAuth(opts);
    if (r.error || !r.data?.url) { this.app.toast('Connexion Google impossible pour le moment'); return; }
    PC.ouvrir(r.data.url);
    this.app.toast('Connecte-toi dans ton navigateur, puis reviens ici');
  },
  async finishGoogle({ code, error }) {
    if (!this.enabled) return;
    if (!this.sb || this.state === 'connecting') { await this.connect(); for (let i = 0; i < 40 && this.state === 'connecting'; i++) await new Promise((ok) => setTimeout(ok, 250)); }
    if (!this.sb) return;
    // Ce compte Google a déjà une progression Midas : on s'y connecte.
    if (error === 'identity_already_exists') return this.googlePC(false);
    const r = code ? await this.sb.auth.exchangeCodeForSession(code) : { error: true };
    if (r.error) { this.app.toast('La connexion Google n\'a pas abouti'); return; }
    this.user = r.data.user || this.user;
    this.app.toast('Connecté avec Google !');
    this.changed();
  },

  // Droit à l'effacement : sauvegarde en ligne et fiche du classement supprimées.
  // La progression locale reste sur l'appareil.
  async forget() {
    if (!this.cfg) return false;
    clearTimeout(this.pushT);
    if (!this.sb) {
      await this.loadLib();
      this.sb = window.supabase.createClient(this.cfg.url, this.cfg.key, { auth: { persistSession: true, storageKey: 'midas.auth' } });
    }
    const { error } = await this.sb.rpc('midas_forget', { p_secret: store.get('secret', null) });
    if (error) return false;
    this.applying = true;
    store.set('secret', null);
    this.applying = false;
    rankOnline.me = null;
    await this.disable(true);
    return true;
  },

  // Déconnexion : la progression reste sur l'appareil, la sauvegarde en ligne s'arrête.
  async disable(noPush = false) {
    clearTimeout(this.pushT);
    if (this.state === 'on' && !noPush) await this.pushNow().catch(() => {});
    if (this.sb) await this.sb.auth.signOut().catch(() => {});
    this.user = null;
    store.set('cloud', 0);
    this.state = 'off';
    this.changed();
  },
};
