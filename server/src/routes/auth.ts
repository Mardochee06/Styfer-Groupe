import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { requireAuth, sign } from '../auth.js';
import { z } from 'zod';
import { journal, one, q } from '../db.js';

const r = Router();

/** Comptes de démonstration partagés : leur mot de passe ne peut pas être changé en mode démo. */
export const COMPTES_DEMO = ['rh@styfer.cg', 'finances@styfer.cg', 'secretariat@styfer.cg', 'informatique@styfer.cg'];

/** Limite des tentatives : 8 échecs en 15 minutes par adresse IP et identifiant, puis attente. */
const echecs = new Map<string, { n: number; depuis: number }>();
const FENETRE = 15 * 60 * 1000;
const cle = (ip: string | undefined, email: string) => `${ip ?? '?'}|${email}`;
function bloque(k: string) {
  const e = echecs.get(k);
  if (!e || Date.now() - e.depuis > FENETRE) { echecs.delete(k); return 0; }
  return e.n >= 8 ? Math.ceil((FENETRE - (Date.now() - e.depuis)) / 60000) : 0;
}
function echec(k: string) {
  const e = echecs.get(k);
  if (!e || Date.now() - e.depuis > FENETRE) echecs.set(k, { n: 1, depuis: Date.now() }); else e.n++;
  if (echecs.size > 5000) echecs.clear(); // garde-fou mémoire
}

r.post('/login', async (req, res) => {
  const { email, password } = req.body ?? {};
  const mail = String(email ?? '').toLowerCase().trim();
  const k = cle(req.ip, mail);
  const attente = bloque(k);
  if (attente) return res.status(429).json({ error: `Trop de tentatives : réessayez dans ${attente} minute${attente > 1 ? 's' : ''}` });
  const u = await one('SELECT * FROM utilisateurs WHERE email = $1', [mail]);
  if (!u || !(await bcrypt.compare(String(password ?? ''), u.mot_de_passe))) { echec(k); return res.status(401).json({ error: 'Identifiants incorrects' }); }
  if (!u.actif) return res.status(403).json({ error: 'Compte désactivé : contactez le service informatique' });
  echecs.delete(k);
  await q('UPDATE utilisateurs SET derniere_connexion = now() WHERE id = $1', [u.id]);
  const user = { id: u.id, email: u.email, nom: u.nom, role: u.role, titre: u.titre };
  res.json({ token: sign(user), user: { ...user, photo: u.photo ?? null, doitChanger: u.doit_changer } });
});

r.get('/me', requireAuth, async (req, res) => {
  const u = await one('SELECT photo, actif, doit_changer FROM utilisateurs WHERE id = $1', [req.user.id]);
  if (!u?.actif) return res.status(401).json({ error: 'Compte désactivé' });
  res.json({ ...req.user, photo: u.photo ?? null, doitChanger: u.doit_changer });
});

/** Photo de profil : image JPEG/PNG/WebP en data URL (redimensionnée par le navigateur), ou null pour revenir à l'avatar. */
r.put('/photo', requireAuth, async (req, res) => {
  const photo = z.string().max(150_000).regex(/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/, 'Image invalide').nullable().parse(req.body?.photo);
  await q('UPDATE utilisateurs SET photo = $2 WHERE id = $1', [req.user.id, photo]);
  res.json({ photo });
});

/** Profil : compte connecté et ses dernières actions inscrites au journal. */
r.get('/profil', requireAuth, async (req, res) => {
  const [activite, total] = await Promise.all([
    q('SELECT domaine, message, created_at FROM journal WHERE auteur = $1 ORDER BY created_at DESC LIMIT 8', [req.user.nom]),
    one('SELECT count(*)::int n FROM journal WHERE auteur = $1', [req.user.nom]),
  ]);
  res.json({ user: req.user, activite, actions: total.n, demo: !!process.env.DEMO_TODAY && COMPTES_DEMO.includes(req.user.email) });
});

/** Changement de mot de passe (impossible sur les comptes de démonstration partagés). */
export const motDePasse = z.string().min(8, 'Au moins 8 caractères').max(100).regex(/[A-Za-z]/, 'Au moins une lettre').regex(/\d/, 'Au moins un chiffre');
r.put('/mot-de-passe', requireAuth, async (req, res) => {
  if (process.env.DEMO_TODAY && COMPTES_DEMO.includes(req.user.email)) return res.status(409).json({ error: 'Désactivé en démonstration : les comptes de démo sont partagés' });
  const d = z.object({ actuel: z.string().min(1, 'Saisissez le mot de passe actuel'), nouveau: motDePasse }).parse(req.body);
  if (d.nouveau === d.actuel) return res.status(400).json({ error: 'Choisissez un mot de passe différent de l’actuel' });
  const u = await one('SELECT * FROM utilisateurs WHERE id = $1', [req.user.id]);
  if (!u || !(await bcrypt.compare(d.actuel, u.mot_de_passe))) return res.status(400).json({ error: 'Mot de passe actuel incorrect' });
  await q('UPDATE utilisateurs SET mot_de_passe = $2, doit_changer = false WHERE id = $1', [u.id, await bcrypt.hash(d.nouveau, 10)]);
  await journal('Sécurité', 'Mot de passe modifié', req.user.nom);
  res.json({ ok: true });
});

export default r;
