/**
 * Notifications internes entre utilisateurs de l'application STYFER (directions, secrétariat,
 * service informatique, personnel STYFER) : consignes de travail, rappels, réponses et accusés de lecture.
 */
import { Router } from 'express';
import { z } from 'zod';
import { journal, one, q } from '../db.js';

const r = Router();

r.get('/', async (req, res) => {
  const uid = req.user.id;
  const [recues, envoyees, destinataires] = await Promise.all([
    q(`SELECT n.id, n.expediteur_id, e.nom expediteur_nom, e.role expediteur_role, e.titre expediteur_titre,
              n.objet, n.message, n.priorite, n.lu_le, n.created_at
       FROM notifications_internes n JOIN utilisateurs e ON e.id = n.expediteur_id
       WHERE n.destinataire_id = $1 ORDER BY n.created_at DESC LIMIT 60`, [uid]),
    q(`SELECT n.id, n.destinataire_id, d.nom destinataire_nom, d.role destinataire_role, d.titre destinataire_titre,
              n.objet, n.message, n.priorite, n.lu_le, n.created_at
       FROM notifications_internes n JOIN utilisateurs d ON d.id = n.destinataire_id
       WHERE n.expediteur_id = $1 ORDER BY n.created_at DESC LIMIT 60`, [uid]),
    q(`SELECT u.id, u.nom, u.role, u.titre, p.branche
       FROM utilisateurs u LEFT JOIN personnes p ON p.id = u.personne_id
       WHERE u.actif AND u.id <> $1 ORDER BY (u.role = 'EMPLOYE'), u.role, u.nom`, [uid]),
  ]);
  const non_lues = recues.filter((x) => !x.lu_le).length;
  const urgentes = recues.filter((x) => !x.lu_le && x.priorite === 'URGENTE').length;
  res.json({ non_lues, urgentes, recues, envoyees, destinataires });
});

r.post('/', async (req, res) => {
  const d = z.object({
    cible: z.enum(['PERSONNE', 'BRANCHE', 'TOUS']).default('PERSONNE'),
    destinataire_id: z.number().int().positive().optional(),
    branche: z.enum(['DIRECTION', 'IMMOBILIER', 'AUTO', 'ENERGIE', 'SERVICE']).optional(),
    objet: z.string().trim().min(2, 'Indiquez un objet').max(140),
    message: z.string().trim().min(2, 'Écrivez votre message').max(2000),
    priorite: z.enum(['NORMALE', 'URGENTE']).default('NORMALE'),
  }).parse(req.body);

  const peutDiffuser = ['DRH', 'DAF', 'SECRETARIAT'].includes(req.user.role);
  if (d.cible !== 'PERSONNE' && !peutDiffuser) {
    return res.status(403).json({ error: 'Seules les directions et le secrétariat peuvent envoyer une notification collective' });
  }

  let ids: number[] = [];
  let libCible = '';
  if (d.cible === 'PERSONNE') {
    if (!d.destinataire_id) return res.status(400).json({ error: 'Choisissez un destinataire' });
    if (d.destinataire_id === req.user.id) return res.status(400).json({ error: 'Vous ne pouvez pas vous envoyer une notification à vous-même' });
    const dest = await one('SELECT id, nom FROM utilisateurs WHERE id = $1 AND actif', [d.destinataire_id]);
    if (!dest) return res.status(404).json({ error: 'Destinataire introuvable ou compte désactivé' });
    ids = [dest.id];
    libCible = dest.nom;
  } else if (d.cible === 'BRANCHE') {
    if (!d.branche) return res.status(400).json({ error: 'Choisissez une branche' });
    const rows = await q(`SELECT u.id FROM utilisateurs u JOIN personnes p ON p.id = u.personne_id WHERE u.actif AND u.id <> $1 AND p.branche = $2`, [req.user.id, d.branche]);
    ids = rows.map((x) => x.id);
    if (!ids.length) return res.status(400).json({ error: 'Aucun compte actif rattaché à cette branche' });
    libCible = `branche ${d.branche} (${ids.length})`;
  } else {
    const rows = await q(`SELECT id FROM utilisateurs WHERE actif AND id <> $1`, [req.user.id]);
    ids = rows.map((x) => x.id);
    if (!ids.length) return res.status(400).json({ error: 'Aucun autre compte actif' });
    libCible = `toute l’équipe (${ids.length})`;
  }

  for (const destId of ids) {
    await q(`INSERT INTO notifications_internes (expediteur_id, destinataire_id, objet, message, priorite) VALUES ($1,$2,$3,$4,$5)`,
      [req.user.id, destId, d.objet, d.message, d.priorite]);
  }
  await journal('Notifications', `Notification${d.priorite === 'URGENTE' ? ' urgente' : ''} envoyée à ${libCible} : ${d.objet}`, req.user.nom);
  res.status(201).json({ envoyees: ids.length });
});

r.post('/:id/lire', async (req, res) => {
  await q(`UPDATE notifications_internes SET lu_le = COALESCE(lu_le, now()) WHERE id = $1 AND destinataire_id = $2`, [req.params.id, req.user.id]);
  res.json({ ok: true });
});

r.post('/tout-lire', async (req, res) => {
  await q(`UPDATE notifications_internes SET lu_le = now() WHERE destinataire_id = $1 AND lu_le IS NULL`, [req.user.id]);
  res.json({ ok: true });
});

export default r;
