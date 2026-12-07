import { Router } from 'express';
import { z } from 'zod';
import { journal, one, q, today } from '../db.js';

const r = Router();

r.get('/', async (_req, res) => {
  res.json(await q(
    `SELECT a.*, p.nom, p.prenom, p.branche, p.fonction, p.ref, (a.date_fin - a.date_debut + 1) AS jours
     FROM absences a JOIN personnes p ON p.id = a.personne_id ORDER BY
       CASE a.statut WHEN 'SOUMISE' THEN 0 WHEN 'ANALYSE_RH' THEN 1 WHEN 'AVIS_DAF' THEN 2 ELSE 3 END, a.created_at DESC`));
});

const Nouvelle = z.object({
  personne_id: z.number(),
  type: z.string(),
  date_debut: z.string(),
  date_fin: z.string(),
  motif: z.string().optional(),
  justificatif: z.boolean().optional(),
  impact_finances: z.boolean().optional(),
});

r.post('/', async (req, res) => {
  const d = Nouvelle.parse(req.body);
  const p = await one('SELECT nom, prenom FROM personnes WHERE id = $1', [d.personne_id]);
  const hist = [{ etape: 'SOUMISE', par: req.user.nom, date: today(), note: `Déclarée pour ${p.prenom} ${p.nom}` }];
  const a = await one(
    `INSERT INTO absences (personne_id, type, date_debut, date_fin, motif, justificatif, impact_finances, historique, created_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::date + now()::time) RETURNING *`,
    [d.personne_id, d.type, d.date_debut, d.date_fin, d.motif ?? null, d.justificatif ?? false, d.impact_finances ?? false, JSON.stringify(hist), today()]);
  await journal('Absences', `${d.type} déclaré(e) pour ${p.prenom} ${p.nom}`, req.user.nom);
  res.status(201).json(a);
});

/**
 * Circuit de validation (Guide opérationnel RH, mission 3.7) :
 * SOUMISE → ANALYSE_RH (DRH) → [AVIS_DAF si impact finances/logistique] → VALIDEE / REFUSEE (autorité habilitée = DRH)
 */
r.post('/:id/action', async (req, res) => {
  const { action, note } = req.body as { action: string; note?: string };
  const a = await one('SELECT * FROM absences WHERE id = $1', [req.params.id]);
  if (!a) return res.status(404).json({ error: 'Demande introuvable' });
  const role = req.user.role;
  let next: string | null = null;

  if (action === 'analyser' && role === 'DRH' && a.statut === 'SOUMISE') next = 'ANALYSE_RH';
  else if (action === 'transmettre_daf' && role === 'DRH' && a.statut === 'ANALYSE_RH') next = 'AVIS_DAF';
  else if (action === 'avis_favorable' && role === 'DAF' && a.statut === 'AVIS_DAF') next = 'AVIS_FAVORABLE';
  else if (action === 'avis_defavorable' && role === 'DAF' && a.statut === 'AVIS_DAF') next = 'AVIS_DEFAVORABLE';
  else if (action === 'valider' && role === 'DRH' && ['SOUMISE', 'ANALYSE_RH', 'AVIS_FAVORABLE', 'AVIS_DEFAVORABLE'].includes(a.statut)) next = 'VALIDEE';
  else if (action === 'refuser' && role === 'DRH' && ['SOUMISE', 'ANALYSE_RH', 'AVIS_FAVORABLE', 'AVIS_DEFAVORABLE'].includes(a.statut)) next = 'REFUSEE';
  if (!next) return res.status(403).json({ error: "Cette action n'est pas possible à cette étape ou pour votre rôle" });

  const hist = [...a.historique, { etape: next, par: req.user.nom, date: today(), note: note ?? '' }];
  const updated = await one('UPDATE absences SET statut = $2, historique = $3 WHERE id = $1 RETURNING *', [a.id, next, JSON.stringify(hist)]);

  // Une absence validée alimente automatiquement le registre des présences
  if (next === 'VALIDEE') {
    await q(
      `INSERT INTO presences (personne_id, jour, statut, motif)
       SELECT $1, d::date, CASE WHEN $4 = 'Congé' THEN 'CONGE' ELSE 'ABSENT' END, $4 || ' validé(e)'
       FROM generate_series($2::date, $3::date, '1 day') d WHERE extract(isodow FROM d) < 6
       ON CONFLICT (personne_id, jour) DO UPDATE SET statut = EXCLUDED.statut, motif = EXCLUDED.motif`,
      [a.personne_id, a.date_debut, a.date_fin, a.type]);
  }
  const p = await one('SELECT nom, prenom FROM personnes WHERE id = $1', [a.personne_id]);
  const labels: Record<string, string> = { ANALYSE_RH: 'prise en charge par les RH', AVIS_DAF: 'transmise à la Direction Finances', AVIS_FAVORABLE: 'avis favorable des Finances', AVIS_DEFAVORABLE: 'avis défavorable des Finances', VALIDEE: 'validée', REFUSEE: 'refusée' };
  await journal('Absences', `Demande de ${p.prenom} ${p.nom} : ${labels[next]}`, req.user.nom);
  res.json(updated);
});

export default r;
