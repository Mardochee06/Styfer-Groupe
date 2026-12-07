import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { requireAuth, sign } from '../auth.js';
import { one } from '../db.js';

const r = Router();

r.post('/login', async (req, res) => {
  const { email, password } = req.body ?? {};
  const u = await one('SELECT * FROM utilisateurs WHERE email = $1', [String(email ?? '').toLowerCase().trim()]);
  if (!u || !(await bcrypt.compare(String(password ?? ''), u.mot_de_passe))) return res.status(401).json({ error: 'Identifiants incorrects' });
  const user = { id: u.id, email: u.email, nom: u.nom, role: u.role, titre: u.titre };
  res.json({ token: sign(user), user });
});

r.get('/me', requireAuth, (req, res) => res.json(req.user));

export default r;
