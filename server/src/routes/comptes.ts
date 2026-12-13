/**
 * Comptes de l'équipe, gérés par le Service informatique : création avec mot de passe provisoire
 * (à changer à la première connexion), réinitialisation, désactivation / réactivation.
 * Le Service informatique ne voit ni ne choisit les mots de passe définitifs.
 */
import bcrypt from 'bcryptjs';
import { randomInt } from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { requireRole } from '../auth.js';
import { journal, one, q } from '../db.js';

const r = Router();
r.use(requireRole('INFORMATIQUE'));
const ROLES = ['DRH', 'DAF', 'SECRETARIAT', 'INFORMATIQUE'] as const;

/** Mot de passe provisoire lisible (sans caractères ambigus), communiqué en main propre. */
function provisoire() {
  const L = 'abcdefghjkmnpqrstuvwxyz', D = '23456789';
  const p = Array.from({ length: 6 }, () => L[randomInt(L.length)]).join('');
  return `${p.slice(0, 3)}-${p.slice(3)}-${Array.from({ length: 3 }, () => D[randomInt(D.length)]).join('')}`;
}

r.get('/', async (_req, res) => {
  res.json(await q(`SELECT id, email, nom, role, titre, actif, doit_changer, derniere_connexion FROM utilisateurs ORDER BY actif DESC, role, nom`));
});

r.post('/', async (req, res) => {
  const d = z.object({
    email: z.string().trim().toLowerCase().email('Adresse e-mail invalide'), nom: z.string().trim().min(2, 'Indiquez le nom').max(80),
    role: z.enum(ROLES), titre: z.string().trim().min(2, 'Indiquez la fonction').max(120),
  }).parse(req.body);
  if (await one('SELECT 1 FROM utilisateurs WHERE email = $1', [d.email])) return res.status(409).json({ error: 'Un compte existe déjà avec cette adresse' });
  const mdp = provisoire();
  await q('INSERT INTO utilisateurs (email, mot_de_passe, nom, role, titre, doit_changer) VALUES ($1,$2,$3,$4,$5,true)', [d.email, await bcrypt.hash(mdp, 10), d.nom, d.role, d.titre]);
  await journal('Sécurité', `Compte créé : ${d.nom} (${d.email})`, req.user.nom);
  res.status(201).json({ provisoire: mdp });
});

r.post('/:id/:action', async (req, res) => {
  const u = await one('SELECT id, nom, email, role, actif FROM utilisateurs WHERE id = $1', [req.params.id]);
  if (!u) return res.status(404).json({ error: 'Compte introuvable' });
  const qui = req.user.nom;
  switch (req.params.action) {
    case 'reinitialiser': {
      const mdp = provisoire();
      await q('UPDATE utilisateurs SET mot_de_passe = $2, doit_changer = true WHERE id = $1', [u.id, await bcrypt.hash(mdp, 10)]);
      await journal('Sécurité', `Mot de passe réinitialisé : ${u.nom}`, qui);
      return res.json({ provisoire: mdp });
    }
    case 'desactiver':
    case 'activer': {
      const actif = req.params.action === 'activer';
      if (!actif && u.id === req.user.id) return res.status(409).json({ error: 'Vous ne pouvez pas désactiver votre propre compte' });
      if (!actif && u.role === 'INFORMATIQUE') {
        const autres = await one(`SELECT count(*)::int n FROM utilisateurs WHERE role = 'INFORMATIQUE' AND actif AND id <> $1`, [u.id]);
        if (!autres.n) return res.status(409).json({ error: 'Il faut garder au moins un compte Service informatique actif' });
      }
      await q('UPDATE utilisateurs SET actif = $2 WHERE id = $1', [u.id, actif]);
      await journal('Sécurité', `Compte ${actif ? 'réactivé' : 'désactivé'} : ${u.nom}`, qui);
      return res.json({ ok: true });
    }
    case 'modifier': {
      const d = z.object({ nom: z.string().trim().min(2).max(80), role: z.enum(ROLES), titre: z.string().trim().min(2).max(120) }).parse(req.body);
      if (u.id === req.user.id && d.role !== 'INFORMATIQUE') return res.status(409).json({ error: 'Vous ne pouvez pas changer votre propre rôle' });
      await q('UPDATE utilisateurs SET nom = $2, role = $3, titre = $4 WHERE id = $1', [u.id, d.nom, d.role, d.titre]);
      await journal('Sécurité', `Compte modifié : ${d.nom} (${d.role})`, qui);
      return res.json({ ok: true });
    }
    default: return res.status(404).json({ error: 'Action inconnue' });
  }
});

export default r;
