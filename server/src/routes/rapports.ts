/**
 * Rapports journaliers de fin de journée (côté direction : DRH, Secrétariat / assistant, DAF en lecture).
 * Permet de suivre les comptes rendus par jour et par branche, relancer en 1 clic par notification interne,
 * consulter la pièce jointe facultative, commenter et viser (DRH et Secrétariat).
 */
import { Router } from 'express';
import { z } from 'zod';
import { requireRole } from '../auth.js';
import { journal, one, q, today } from '../db.js';

const r = Router();

r.get('/', async (req, res) => {
  const t = today();
  const jourParam = String(req.query.jour || t);
  const tous = jourParam === 'TOUS';
  const jour = tous ? t : (/^\d{4}-\d{2}-\d{2}$/.test(jourParam) ? jourParam : t);
  const branche = req.query.branche ? String(req.query.branche) : null;
  const personneId = req.query.personne_id ? Number(req.query.personne_id) : null;

  const [rapports, manquants] = await Promise.all([
    q(`SELECT r.id, r.personne_id, r.jour::text jour, r.activites, r.difficultes, r.priorites_demain,
              r.piece_nom, r.piece_type, (r.piece_contenu IS NOT NULL) AS has_piece,
              r.statut, r.commentaire_direction, r.vise_par, r.vise_le::text vise_le, r.soumis_le, r.maj_le,
              p.ref, p.nom, p.prenom, p.branche, p.fonction, p.photo_mini,
              (SELECT u.id FROM utilisateurs u WHERE u.personne_id = p.id AND u.actif LIMIT 1) AS user_id
       FROM rapports_journaliers r JOIN personnes p ON p.id = r.personne_id
       WHERE ($1::boolean OR r.jour = $2::date)
         AND ($3::text IS NULL OR p.branche = $3)
         AND ($4::int IS NULL OR r.personne_id = $4)
       ORDER BY r.jour DESC, CASE r.statut WHEN 'SOUMIS' THEN 0 WHEN 'A_COMPLETER' THEN 1 ELSE 2 END, r.soumis_le DESC
       LIMIT 150`, [tous || !!personneId, jour, branche, personneId]),
    q(`SELECT p.id, p.ref, p.nom, p.prenom, p.branche, p.fonction, p.photo_mini, u.id AS user_id
       FROM personnes p JOIN utilisateurs u ON u.personne_id = p.id AND u.actif AND u.role = 'EMPLOYE'
       WHERE p.situation <> 'Sorti'
         AND ($2::text IS NULL OR p.branche = $2)
         AND NOT EXISTS (SELECT 1 FROM rapports_journaliers r WHERE r.personne_id = p.id AND r.jour = $1::date)
       ORDER BY p.branche, p.nom, p.prenom`, [jour, branche]),
  ]);

  res.json({
    today: t,
    jour: tous ? 'TOUS' : jour,
    rapports,
    manquants,
    stats: {
      total: rapports.length,
      a_viser: rapports.filter((x) => x.statut === 'SOUMIS').length,
      a_completer: rapports.filter((x) => x.statut === 'A_COMPLETER').length,
      vises: rapports.filter((x) => x.statut === 'VISE').length,
      manquants: manquants.length,
    },
  });
});

r.get('/:id/piece', async (req, res) => {
  const f = await one('SELECT piece_nom, piece_type, piece_contenu FROM rapports_journaliers WHERE id = $1', [req.params.id]);
  if (!f?.piece_contenu) return res.status(404).json({ error: 'Aucune pièce jointe sur ce rapport' });
  res.setHeader('Content-Type', f.piece_type || 'application/octet-stream');
  res.setHeader('Content-Disposition', `inline; filename*=UTF-8''${encodeURIComponent(f.piece_nom || 'piece')}`);
  res.setHeader('Cache-Control', 'private, no-store');
  res.send(f.piece_contenu);
});

/** Viser ou demander un complément (DRH et Secrétariat / assistant). Notifie automatiquement le collaborateur. */
r.post('/:id/viser', requireRole('DRH', 'SECRETARIAT'), async (req, res) => {
  const d = z.object({
    statut: z.enum(['VISE', 'A_COMPLETER']),
    commentaire_direction: z.string().trim().max(1500).optional().default(''),
  }).parse(req.body);
  if (d.statut === 'A_COMPLETER' && d.commentaire_direction.length < 4) {
    return res.status(400).json({ error: 'Précisez ce que le collaborateur doit compléter' });
  }
  const cur = await one(`SELECT r.id, r.jour::text jour, r.personne_id, p.prenom, p.nom,
      (SELECT u.id FROM utilisateurs u WHERE u.personne_id = p.id AND u.actif LIMIT 1) AS user_id
    FROM rapports_journaliers r JOIN personnes p ON p.id = r.personne_id WHERE r.id = $1`, [req.params.id]);
  if (!cur) return res.status(404).json({ error: 'Rapport introuvable' });

  const t = today();
  const qui = req.user.nom;
  await q(`UPDATE rapports_journaliers SET statut = $2, commentaire_direction = $3, vise_par = $4, vise_le = $5, maj_le = now() WHERE id = $1`,
    [cur.id, d.statut, d.commentaire_direction || null, qui, t]);
  const jj = cur.jour.split('-').reverse().join('/');
  await journal('Rapports', `Rapport du ${jj} (${cur.prenom} ${cur.nom}) ${d.statut === 'VISE' ? 'visé' : 'renvoyé à compléter'}`, qui);

  if (cur.user_id) {
    const obj = d.statut === 'VISE' ? `Rapport du ${jj} visé` : `Rapport du ${jj} à compléter`;
    const msg = d.statut === 'VISE'
      ? `Votre rapport journalier du ${jj} a été visé par ${qui}.${d.commentaire_direction ? `\nCommentaire : ${d.commentaire_direction}` : ''}`
      : `${qui} vous demande de compléter votre rapport journalier du ${jj} :\n${d.commentaire_direction}`;
    await q(`INSERT INTO notifications_internes (expediteur_id, destinataire_id, objet, message, priorite) VALUES ($1,$2,$3,$4,$5)`,
      [req.user.id, cur.user_id, obj, msg, d.statut === 'A_COMPLETER' ? 'URGENTE' : 'NORMALE']);
  }
  res.json({ ok: true });
});

/** Relancer un collaborateur qui n'a pas encore soumis son rapport du jour (notification interne directe). */
r.post('/relancer', requireRole('DRH', 'SECRETARIAT'), async (req, res) => {
  const d = z.object({ personne_id: z.number().int().positive(), jour: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }).parse(req.body);
  const target = await one(`SELECT p.prenom, p.nom, u.id user_id FROM personnes p JOIN utilisateurs u ON u.personne_id = p.id AND u.actif WHERE p.id = $1 LIMIT 1`, [d.personne_id]);
  if (!target) return res.status(404).json({ error: 'Ce collaborateur n’a pas de compte actif' });
  const jj = d.jour.split('-').reverse().join('/');
  await q(`INSERT INTO notifications_internes (expediteur_id, destinataire_id, objet, message, priorite) VALUES ($1,$2,$3,$4,'NORMALE')`,
    [req.user.id, target.user_id, `Rappel · Rapport journalier du ${jj}`, `Bonjour ${target.prenom}, merci de transmettre votre rapport de fin de journée du ${jj} depuis votre espace STYFER.`]);
  await journal('Rapports', `Relance envoyée à ${target.prenom} ${target.nom} pour le rapport du ${jj}`, req.user.nom);
  res.json({ ok: true });
});

export default r;
