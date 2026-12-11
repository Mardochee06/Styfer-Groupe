const BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export async function api<T = any>(path: string, opts: { method?: string; body?: unknown } = {}): Promise<T> {
  const token = localStorage.getItem('styfer_token');
  const res = await fetch(`${BASE}/api${path}`, {
    method: opts.method ?? 'GET',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  if (res.status === 401 && !path.startsWith('/auth')) {
    localStorage.removeItem('styfer_token');
    window.location.href = '/connexion';
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data.error || 'Erreur');
  return data as T;
}

const auth = (): Record<string, string> => {
  const t = localStorage.getItem('styfer_token');
  return t ? { Authorization: `Bearer ${t}` } : {};
};

/** Envoi d'un fichier brut (corps binaire, nom dans l'en-tête X-Nom-Fichier). */
export async function apiUpload(path: string, file: Blob, nom: string): Promise<void> {
  const res = await fetch(`${BASE}/api${path}`, { method: 'PUT', headers: { 'Content-Type': file.type, 'X-Nom-Fichier': encodeURIComponent(nom), ...auth() }, body: file });
  if (res.status === 413) throw new ApiError(413, 'Fichier trop lourd (4 Mo maximum)');
  if (!res.ok) throw new ApiError(res.status, (await res.json().catch(() => ({}))).error || 'Erreur');
}

/** Téléchargement authentifié d'un fichier (renvoie un Blob). */
export async function apiBlob(path: string): Promise<Blob> {
  const res = await fetch(`${BASE}/api${path}`, { headers: auth() });
  if (!res.ok) throw new ApiError(res.status, (await res.json().catch(() => ({}))).error || 'Erreur');
  return res.blob();
}
