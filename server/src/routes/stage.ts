import { Router } from 'express';
import { z } from 'zod';
import { requireRole } from '../auth.js';
import { journal, one, q, today } from '../db.js';
import { CRITERES, scorePondere } from '../scoring.js';

const r = Router();

r.get('/', async (_req, res) => {
  const [stagiaires, evals, decisions, pres] = await Promise.all([
    q(`SELECT p.*, e.nom AS tuteur_nom, e.prenom AS tuteur_prenom FROM personnes p LEFT JOIN personnes e ON e.id = p.encadreur_id WHERE p.statut = 'Stagiaire' ORDER BY p.branche, p.nom`),
    q(`SELECT ev.* FROM evaluations ev JOIN personnes p ON p.id = ev.personne_id WHERE p.statut = 'Stagiaire'`),
    q(`SELECT * FROM decisions`),
    q(`SELECT personne_id, round(100.0 * count(*) FILTER (WHERE statut IN ('PRESENT','RETARD')) / nullif(count(*),0), 1)::float AS taux
       FROM presences GROUP BY personne_id`),
  ]);
  const list = stagiaires.map((s) => {
    const inter = evals.find((e) => e.personne_id === s.id && e.type === 'INTERMEDIAIRE');
    const finale = evals.find((e) => e.personne_id === s.id && e.type === 'FINALE');
    return {
      ...s,
      intermediaire: inter ? { ...inter, score: scorePondere(inter) } : null,
      finale: finale ? { ...finale, score: scorePondere(finale) } : null,
      decision: decisions.find((d) => d.personne_id === s.id) ?? null,
      assiduite: pres.find((p) => p.personne_id === s.id)?.taux ?? null,
    };
  });
  res.json({
    today: today(),
    criteres: CRITERES,
    calendrier: [
      { phase: 'Accueil et formation générale', debut: '2027-07-01', fin: '2027-07-16' },
      { phase: 'Affectation dans les branches', debut: '2027-07-19', fin: '2027-07-31' },
      { phase: 'Immersion pratique + évaluation intermédiaire', debut: '2027-08-01', fin: '2027-08-31' },
      { phase: 'Missions finales + évaluation finale', debut: '2027-09-01', fin: '2027-09-30' },
      { phase: 'Décisions de recrutement', debut: '2027-10-01', fin: '2027-10-31' },
      { phase: 'Intégration des recrues', debut: '2027-11-01', fin: '2027-11-30' },
    ],
    stagiaires: list,
  });
});

const note = z.coerce.number().min(0).max(20);
const Evaluation = z.object({
  personne_id: z.number(), type: z.enum(['INTERMEDIAIRE', 'FINALE']),
  discipline: note, comportement: note, technique: note, apprentissage: note, equipe: note, initiative: note, qualite: note,
  commentaire: z.string().optional(),
});

r.put('/evaluations', requireRole('DRH'), async (req, res) => {
  const d = Evaluation.parse(req.body);
  const row = await one(
    `INSERT INTO evaluations (personne_id, type, date_eval, evaluateur, discipline, comportement, technique, apprentissage, equipe, initiative, qualite, commentaire)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
     ON CONFLICT (personne_id, type) DO UPDATE SET date_eval = $3, evaluateur = $4, discipline = $5, comportement = $6, technique = $7,
       apprentissage = $8, equipe = $9, initiative = $10, qualite = $11, commentaire = $12 RETURNING *`,
    [d.personne_id, d.type, today(), req.user.nom, d.discipline, d.comportement, d.technique, d.apprentissage, d.equipe, d.initiative, d.qualite, d.commentaire ?? null]);
  if (d.type === 'FINALE') await q(`UPDATE echeances SET fait = true WHERE personne_id = $1 AND nature = 'Évaluation finale'`, [d.personne_id]);
  const p = await one('SELECT nom, prenom FROM personnes WHERE id = $1', [d.personne_id]);
  await journal('Stage', `Évaluation ${d.type === 'FINALE' ? 'finale' : 'intermédiaire'} enregistrée : ${p.prenom} ${p.nom} (${String(scorePondere(row)).replace('.', ',')}/20)`, req.user.nom);
  res.json({ ...row, score: scorePondere(row) });
});

/** Proposition de recrutement par la DRH. */
r.put('/decisions/:personneId', requireRole('DRH'), async (req, res) => {
  const { proposition, poste_propose, commentaire } = req.body as Record<string, string>;
  const row = await one(
    `INSERT INTO decisions (personne_id, proposition, poste_propose, commentaire) VALUES ($1,$2,$3,$4)
     ON CONFLICT (personne_id) DO UPDATE SET proposition = $2, poste_propose = $3, commentaire = $4, statut = 'PROPOSEE', updated_at = now() RETURNING *`,
    [req.params.personneId, proposition, poste_propose || null, commentaire || null]);
  res.json(row);
});

/** Avis budgétaire : réservé au DG Finances & Logistique (étape 2 du plan de recrutement). */
r.post('/decisions/:personneId/avis', requireRole('DAF'), async (req, res) => {
  const avis = req.body?.avis === 'DEFAVORABLE' ? 'DEFAVORABLE' : 'FAVORABLE';
  const row = await one('UPDATE decisions SET avis_budget = $2, updated_at = now() WHERE personne_id = $1 RETURNING *', [req.params.personneId, avis]);
  const p = await one('SELECT nom, prenom FROM personnes WHERE id = $1', [req.params.personneId]);
  await journal('Recrutement', `Avis budgétaire ${avis.toLowerCase()} pour ${p.prenom} ${p.nom}`, req.user.nom);
  res.json(row);
});

/** Décision finale (validation conjointe : nécessite un avis budgétaire favorable pour un recrutement). */
r.post('/decisions/:personneId/statut', requireRole('DRH'), async (req, res) => {
  const statut = req.body?.statut === 'REJETEE' ? 'REJETEE' : 'VALIDEE';
  const d = await one('SELECT * FROM decisions WHERE personne_id = $1', [req.params.personneId]);
  if (!d) return res.status(404).json({ error: 'Aucune proposition' });
  if (statut === 'VALIDEE' && d.proposition === 'Recruter' && d.avis_budget !== 'FAVORABLE')
    return res.status(409).json({ error: "Avis budgétaire favorable de la Direction Finances requis avant de valider un recrutement" });
  const row = await one('UPDATE decisions SET statut = $2, updated_at = now() WHERE personne_id = $1 RETURNING *', [req.params.personneId, statut]);
  const p = await one('SELECT nom, prenom FROM personnes WHERE id = $1', [req.params.personneId]);
  await journal('Recrutement', `Décision ${statut === 'VALIDEE' ? 'validée' : 'rejetée'} : ${d.proposition} – ${p.prenom} ${p.nom}`, req.user.nom);
  res.json(row);
});

export default r;
