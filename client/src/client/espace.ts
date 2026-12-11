/** Session de l'espace client (jeton distinct de celui de l'équipe) et appels à /api/espace. */
const BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
const CLE = 'styfer_client_session';
export type Session = { token: string; client: { nom: string; telephone: string } };

export const lireSession = (): Session | null => { try { return JSON.parse(localStorage.getItem(CLE) ?? 'null'); } catch { return null; } };
export const ecrireSession = (s: Session | null) => { if (s) localStorage.setItem(CLE, JSON.stringify(s)); else localStorage.removeItem(CLE); window.dispatchEvent(new Event('styfer-session')); };

export async function espace<T = any>(path: string, opts: { method?: string; body?: unknown; token?: string } = {}): Promise<T> {
  const token = opts.token ?? lireSession()?.token;
  const res = await fetch(`${BASE}/api/espace${path}`, {
    method: opts.method ?? 'GET',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && path !== '/acces') ecrireSession(null);
  if (!res.ok) throw new Error(data.error || 'Erreur, réessayez');
  return data as T;
}

/** Connexion ou création du compte (téléphone + code à 4 chiffres). */
export async function acceder(nom: string, telephone: string, code: string) {
  const r = await espace<Session & { nouveau?: boolean }>('/acces', { method: 'POST', body: { nom, telephone, code } });
  ecrireSession({ token: r.token, client: r.client });
  return r;
}
