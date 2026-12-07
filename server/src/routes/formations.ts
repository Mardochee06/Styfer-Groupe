/**
 * Formations (guide missions RH 3.8) : identifier et prioriser le besoin, faire autoriser le coût
 * par le DG Finances & Logistique, organiser, faire émarger, évaluer l'atteinte des objectifs.
 */
import { Router } from 'express';
import { z } from 'zod';
import { requireRole } from '../auth.js';
import { journal, one, q, today } from '../db.js';

const r = Router();
const fcfa = (n: number) => `${n.toLocaleString('fr-FR').replace(/ | /g, ' ')} FCFA`;

r.get('/', async (_req, res) => {
  const [formations, participants] = await Promise.all([
    q(`SELECT * FROM formations ORDER BY date_debut DESC, id DESC`),
    q(`SELECT fp.*, p.nom, p.prenom, p.branche, p.statut, p.fonction FROM formation_participants fp JOIN personnes p ON p.id = fp.personne_id ORDER BY p.nom`),
  ]);
  res.json({
    today: today(),
    formations: formations.map((f) => ({ ...f, participants: participants.filter((p) => p.formation_id === f.id) })),
  });
});

/** Formations suivies par une personne (fiche 8 du dossier individuel). */
r.get('/personne/:id', async (req, res) => {
  res.json(await q(`SELECT f.id, f.intitule, f.date_debut, f.duree, f.statut, fp.present, fp.objectifs FROM formation_participants fp
                    JOIN formations f ON f.id = fp.formation_id WHERE fp.personne_id = $1 AND f.statut <> 'ANNULEE' ORDER BY f.date_debut DESC`, [req.params.id]));
});

const Formation = z.object({
  intitule: z.string().trim().min(3), objectif: z.string().trim().optional(), public_cible: z.string().trim().optional(),
  branche: z.enum(['DIRECTION', 'IMMOBILIER', 'AUTO', 'ENERGIE', 'SERVICE']).nullable().optional().or(z.literal('')),
  priorite: z.enum(['SECURITE', 'HAUTE', 'NORMALE']).default('NORMALE'),
  formateur: z.string().trim().optional(), lieu: z.string().trim().optional(),
  date_debut: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), duree: z.string().trim().optional(),
  cout: z.coerce.number().int().min(0).default(0),
  participants: z.array(z.number()).default([]),
});

/** Inscription au plan : une formation gratuite est autorisée d'office, sinon l'avis budgétaire est requis. */
r.post('/', requireRole('DRH'), async (req, res) => {
  const d = Formation.parse(req.body);
  const row = await one(
    `INSERT INTO formations (intitule, objectif, public_cible, branche, priorite, formateur, lieu, date_debut, duree, cout, avis_budget, created_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::date + now()::time) RETURNING *`,
    [d.intitule, d.objectif || null, d.public_cible || null, d.branche || null, d.priorite, d.formateur || null, d.lieu || null, d.date_debut, d.duree || null, d.cout, d.cout > 0 ? 'EN_ATTENTE' : 'FAVORABLE', today()]);
  for (const p of d.participants) await q('INSERT INTO formation_participants (formation_id, personne_id) VALUES ($1,$2) ON CONFLICT DO NOTHING', [row.id, p]);
  await journal('Formation', `Formation inscrite au plan : ${d.intitule}${d.cout > 0 ? ` (${fcfa(d.cout)}, avis budgétaire demandé)` : ''}`, req.user.nom);
  res.status(201).json(row);
});

r.post('/:id/avis', requireRole('DAF'), async (req, res) => {
  const avis = req.body?.avis === 'DEFAVORABLE' ? 'DEFAVORABLE' : 'FAVORABLE';
  const row = await one(`UPDATE formations SET avis_budget = $2 WHERE id = $1 AND statut = 'PLANIFIEE' RETURNING *`, [req.params.id, avis]);
  if (!row) return res.status(409).json({ error: 'Seule une formation planifiée peut recevoir un avis' });
  await journal('Formation', `Avis budgétaire ${avis.toLowerCase()} : ${row.intitule} (${fcfa(row.cout)})`, req.user.nom);
  res.json(row);
});

/** Participants (convocations) : modifiables tant que la formation n'est pas réalisée. */
r.put('/:id/participants', requireRole('DRH', 'SECRETARIAT'), async (req, res) => {
  const ids = z.array(z.number()).parse(req.body?.participants);
  const f = await one('SELECT * FROM formations WHERE id = $1', [req.params.id]);
  if (!f) return res.status(404).json({ error: 'Formation introuvable' });
  if (f.statut !== 'PLANIFIEE') return res.status(409).json({ error: 'La liste des participants est close' });
  await q('DELETE FROM formation_participants WHERE formation_id = $1 AND NOT (personne_id = ANY($2::int[]))', [f.id, ids]);
  for (const p of ids) await q('INSERT INTO formation_participants (formation_id, personne_id) VALUES ($1,$2) ON CONFLICT DO NOTHING', [f.id, p]);
  res.json({ ok: true });
});

/** Feuille d'émargement : présence de chaque participant (le jour même ou après). */
r.patch('/:id/participants/:pid', requireRole('DRH', 'SECRETARIAT'), async (req, res) => {
  const d = z.object({ present: z.boolean().nullable().optional(), objectifs: z.enum(['OUI', 'PARTIEL', 'NON']).nullable().optional(), commentaire: z.string().optional() }).parse(req.body);
  const f = await one('SELECT * FROM formations WHERE id = $1', [req.params.id]);
  if (!f) return res.status(404).json({ error: 'Formation introuvable' });
  if (f.avis_budget !== 'FAVORABLE') return res.status(409).json({ error: 'Formation non autorisée : avis budgétaire favorable requis' });
  if (f.date_debut > today()) return res.status(409).json({ error: "L'émargement s'ouvre le jour de la formation" });
  if (d.objectifs !== undefined && req.user.role !== 'DRH') return res.status(403).json({ error: "L'évaluation revient à la Direction RH" });
  const row = await one(
    `UPDATE formation_participants SET present = CASE WHEN $3::boolean IS NULL AND NOT $6 THEN present ELSE $3 END,
       objectifs = CASE WHEN $7 THEN $4 ELSE objectifs END, commentaire = COALESCE($5, commentaire)
     WHERE formation_id = $1 AND personne_id = $2 RETURNING *`,
    [f.id, req.params.pid, d.present ?? null, d.objectifs ?? null, d.commentaire ?? null, d.present !== undefined, d.objectifs !== undefined]);
  res.json(row);
});

/** Clôture : formation réalisée (après émargement) ou annulée. */
r.post('/:id/statut', requireRole('DRH'), async (req, res) => {
  const d = z.object({ statut: z.enum(['REALISEE', 'ANNULEE', 'PLANIFIEE']), bilan: z.string().trim().optional() }).parse(req.body);
  const f = await one('SELECT * FROM formations WHERE id = $1', [req.params.id]);
  if (!f) return res.status(404).json({ error: 'Formation introuvable' });
  if (d.statut === 'REALISEE') {
    if (f.avis_budget !== 'FAVORABLE') return res.status(409).json({ error: 'Formation non autorisée : avis budgétaire favorable requis' });
    const { n } = await one('SELECT count(*) FILTER (WHERE present IS NULL)::int n FROM formation_participants WHERE formation_id = $1', [f.id]);
    if (n) return res.status(409).json({ error: `Feuille d'émargement incomplète : ${n} participant(s) sans présence indiquée` });
  }
  const row = await one('UPDATE formations SET statut = $2, bilan = COALESCE($3, bilan) WHERE id = $1 RETURNING *', [f.id, d.statut, d.bilan || null]);
  const { n } = await one('SELECT count(*) FILTER (WHERE present)::int n FROM formation_participants WHERE formation_id = $1', [f.id]);
  if (d.statut !== 'PLANIFIEE') await journal('Formation', d.statut === 'REALISEE' ? `Formation réalisée : ${f.intitule} (${n} participant${n > 1 ? 's' : ''})` : `Formation annulée : ${f.intitule}`, req.user.nom);
  res.json(row);
});

export default r;
