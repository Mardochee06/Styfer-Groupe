import { Router } from 'express';
import { z } from 'zod';
import { requireRole } from '../auth.js';
import { journal, one, q, today } from '../db.js';

/** Échéances, documents et journal. */
const r = Router();

r.get('/echeances', async (_req, res) => {
  res.json(await q(
    `SELECT e.*, p.nom, p.prenom, p.branche, p.ref, (e.date_prevue - $1::date) AS jours
     FROM echeances e JOIN personnes p ON p.id = e.personne_id ORDER BY e.fait, e.date_prevue`, [today()]));
});

r.patch('/echeances/:id', requireRole('DRH', 'SECRETARIAT'), async (req, res) => {
  res.json(await one('UPDATE echeances SET fait = $2 WHERE id = $1 RETURNING *', [req.params.id, Boolean(req.body?.fait)]));
});

export const MODELES = {
  CT: 'Contrat de travail',
  CS: 'Convention de stage',
  FP: 'Fiche de poste',
  DA: "Décision d'affectation",
  AT: 'Attestation de travail',
  AS: 'Attestation de stage',
  NS: 'Note de service',
  CR: 'Courrier administratif',
} as const;

r.get('/documents', async (_req, res) => {
  res.json(await q(`SELECT d.*, p.nom, p.prenom, p.branche FROM documents d LEFT JOIN personnes p ON p.id = d.personne_id ORDER BY d.created_at DESC, d.id DESC`));
});

/** Enregistre un document émis et lui attribue une référence unique (règle n°1 de la bibliothèque RH). */
r.post('/documents', requireRole('DRH', 'SECRETARIAT'), async (req, res) => {
  const d = z.object({ code: z.enum(Object.keys(MODELES) as [keyof typeof MODELES]), personne_id: z.number() }).parse(req.body);
  const { n } = await one(`SELECT count(*)::int + 1 AS n FROM documents`);
  const ref = `STYFER-RH-${d.code}-${String(n).padStart(4, '0')}`;
  const doc = await one(`INSERT INTO documents (ref, modele, personne_id, cree_par, created_at) VALUES ($1,$2,$3,$4,$5::date + now()::time) RETURNING *`,
    [ref, MODELES[d.code], d.personne_id, req.user.nom, today()]);
  const p = await one('SELECT nom, prenom FROM personnes WHERE id = $1', [d.personne_id]);
  await journal('Documents', `${MODELES[d.code]} généré(e) pour ${p.prenom} ${p.nom} (${ref})`, req.user.nom);
  res.status(201).json(doc);
});

r.get('/journal', async (_req, res) => res.json(await q('SELECT * FROM journal ORDER BY created_at DESC LIMIT 50')));

export default r;
