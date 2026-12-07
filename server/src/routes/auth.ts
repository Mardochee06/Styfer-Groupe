import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { requireAuth, sign } from '../auth.js';
import { z } from 'zod';
import { journal, one, q } from '../db.js';

const r = Router();

r.post('/login', async (req, res) => {
  const { email, password } = req.body ?? {};
  const u = await one('SELECT * FROM utilisateurs WHERE email = $1', [String(email ?? '').toLowerCase().trim()]);
  if (!u || !(await bcrypt.compare(String(password ?? ''), u.mot_de_passe))) return res.status(401).json({ error: 'Identifiants incorrects' });
  const user = { id: u.id, email: u.email, nom: u.nom, role: u.role, titre: u.titre };
  res.json({ token: sign(user), user: { ...user, photo: u.photo ?? null } });
});

r.get('/me', requireAuth, async (req, res) => {
  const u = await one('SELECT photo FROM utilisateurs WHERE id = $1', [req.user.id]);
  res.json({ ...req.user, photo: u?.photo ?? null });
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
  res.json({ user: req.user, activite, actions: total.n, demo: !!process.env.DEMO_TODAY });
});

/** Changement de mot de passe (désactivé en démonstration : les comptes sont partagés). */
r.put('/mot-de-passe', requireAuth, async (req, res) => {
  if (process.env.DEMO_TODAY) return res.status(409).json({ error: 'Désactivé en démonstration : les comptes de démo sont partagés' });
  const d = z.object({ actuel: z.string().min(1), nouveau: z.string().min(8, 'Au moins 8 caractères') }).parse(req.body);
  const u = await one('SELECT * FROM utilisateurs WHERE id = $1', [req.user.id]);
  if (!u || !(await bcrypt.compare(d.actuel, u.mot_de_passe))) return res.status(400).json({ error: 'Mot de passe actuel incorrect' });
  await q('UPDATE utilisateurs SET mot_de_passe = $2 WHERE id = $1', [u.id, await bcrypt.hash(d.nouveau, 10)]);
  await journal('Sécurité', 'Mot de passe modifié', req.user.nom);
  res.json({ ok: true });
});

export default r;
