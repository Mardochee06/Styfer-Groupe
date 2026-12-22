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
const ROLES = ['DRH', 'DAF', 'SECRETARIAT', 'INFORMATIQUE', 'EMPLOYE'] as const;

/** Mot de passe provisoire lisible (sans caractères ambigus), communiqué en main propre. */
function provisoire() {
  const L = 'abcdefghjkmnpqrstuvwxyz', D = '23456789';
  const p = Array.from({ length: 6 }, () => L[randomInt(L.length)]).join('');
  return `${p.slice(0, 3)}-${p.slice(3)}-${Array.from({ length: 3 }, () => D[randomInt(D.length)]).join('')}`;
}

r.get('/', async (_req, res) => {
  res.json(await q(`SELECT u.id, u.email, u.nom, u.role, u.titre, u.actif, u.doit_changer, u.derniere_connexion, u.personne_id, p.ref personne_ref
    FROM utilisateurs u LEFT JOIN personnes p ON p.id = u.personne_id ORDER BY u.actif DESC, (u.role = 'EMPLOYE'), u.role, u.nom`));
});

/** Fiches du personnel en activité sans compte (identité minimale, pour rattacher un compte « Personnel STYFER »). */
r.get('/personnes', async (_req, res) => {
  res.json(await q(`SELECT p.id, p.ref, p.prenom, p.nom, p.branche, p.fonction, p.email FROM personnes p
    WHERE p.situation <> 'Sorti' AND NOT EXISTS (SELECT 1 FROM utilisateurs u WHERE u.personne_id = p.id) ORDER BY p.nom, p.prenom`));
});

r.post('/', async (req, res) => {
  const d = z.object({
    email: z.string().trim().toLowerCase().email('Adresse e-mail invalide'), nom: z.string().trim().min(2, 'Indiquez le nom').max(80),
    role: z.enum(ROLES), titre: z.string().trim().min(2, 'Indiquez la fonction').max(120), personne_id: z.number().int().nullable().optional(),
  }).parse(req.body);
  if (await one('SELECT 1 FROM utilisateurs WHERE email = $1', [d.email])) return res.status(409).json({ error: 'Un compte existe déjà avec cette adresse' });
  if (d.role === 'EMPLOYE' && !d.personne_id) return res.status(400).json({ error: 'Choisissez la fiche du collaborateur à rattacher' });
  if (d.personne_id && await one('SELECT 1 FROM utilisateurs WHERE personne_id = $1', [d.personne_id])) return res.status(409).json({ error: 'Ce collaborateur a déjà un compte' });
  const mdp = provisoire();
  await q('INSERT INTO utilisateurs (email, mot_de_passe, nom, role, titre, doit_changer, personne_id) VALUES ($1,$2,$3,$4,$5,true,$6)', [d.email, await bcrypt.hash(mdp, 10), d.nom, d.role, d.titre, d.personne_id ?? null]);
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
      const d = z.object({
        nom: z.string().trim().min(2).max(80),
        email: z.string().trim().toLowerCase().email('Adresse e-mail invalide').optional(),
        role: z.enum(ROLES),
        titre: z.string().trim().min(2).max(120),
      }).parse(req.body);
      if (u.id === req.user.id && d.role !== 'INFORMATIQUE') return res.status(409).json({ error: 'Vous ne pouvez pas changer votre propre rôle' });
      if (d.role === 'EMPLOYE' && !(await one('SELECT personne_id FROM utilisateurs WHERE id = $1', [u.id]))?.personne_id) return res.status(409).json({ error: 'Un compte Personnel doit être rattaché à une fiche : créez-le depuis « Nouveau compte »' });
      if (d.email && d.email !== u.email && await one('SELECT 1 FROM utilisateurs WHERE email = $1 AND id <> $2', [d.email, u.id])) {
        return res.status(409).json({ error: 'Un autre compte utilise déjà cette adresse e-mail' });
      }
      await q('UPDATE utilisateurs SET nom = $2, email = COALESCE($3, email), role = $4, titre = $5 WHERE id = $1', [u.id, d.nom, d.email ?? null, d.role, d.titre]);
      await journal('Sécurité', `Compte modifié : ${d.nom} (${d.role})`, qui);
      return res.json({ ok: true });
    }
    default: return res.status(404).json({ error: 'Action inconnue' });
  }
});

/** Suppression définitive d'un compte créé par erreur (Service informatique uniquement). */
r.delete('/:id', async (req, res) => {
  const u = await one('SELECT id, nom, email, role, actif FROM utilisateurs WHERE id = $1', [req.params.id]);
  if (!u) return res.status(404).json({ error: 'Compte introuvable' });
  if (u.id === req.user.id) return res.status(409).json({ error: 'Vous ne pouvez pas supprimer votre propre compte' });
  if (u.role === 'INFORMATIQUE' && u.actif) {
    const autres = await one(`SELECT count(*)::int n FROM utilisateurs WHERE role = 'INFORMATIQUE' AND actif AND id <> $1`, [u.id]);
    if (!autres.n) return res.status(409).json({ error: 'Il faut garder au moins un compte Service informatique actif' });
  }
  await q('DELETE FROM utilisateurs WHERE id = $1', [u.id]);
  await journal('Sécurité', `Compte supprimé : ${u.nom} (${u.email})`, req.user.nom);
  res.json({ ok: true });
});

export default r;
