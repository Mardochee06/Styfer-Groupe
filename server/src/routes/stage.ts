import { Router } from 'express';
import { z } from 'zod';
import { requireRole } from '../auth.js';
import { journal, one, q, today } from '../db.js';
import { CRITERES, scorePondere } from '../scoring.js';

const r = Router();

r.get('/', async (_req, res) => {
  const t = today();
  const due = semaineDue(t);
  const [stagiaires, evals, decisions, pres, suivis] = await Promise.all([
    q(`SELECT p.*, e.nom AS tuteur_nom, e.prenom AS tuteur_prenom FROM personnes p LEFT JOIN personnes e ON e.id = p.encadreur_id WHERE p.statut = 'Stagiaire' ORDER BY p.branche, p.nom`),
    q(`SELECT ev.* FROM evaluations ev JOIN personnes p ON p.id = ev.personne_id WHERE p.statut = 'Stagiaire'`),
    q(`SELECT * FROM decisions`),
    q(`SELECT personne_id, round(100.0 * count(*) FILTER (WHERE statut IN ('PRESENT','RETARD')) / nullif(count(*),0), 1)::float AS taux
       FROM presences GROUP BY personne_id`),
    q(`SELECT personne_id, semaine, appreciation FROM suivis_hebdo ORDER BY semaine`),
  ]);
  const list = stagiaires.map(({ photo: _ph, ...s }) => {
    const inter = evals.find((e) => e.personne_id === s.id && e.type === 'INTERMEDIAIRE');
    const finale = evals.find((e) => e.personne_id === s.id && e.type === 'FINALE');
    return {
      ...s,
      intermediaire: inter ? { ...inter, score: scorePondere(inter) } : null,
      finale: finale ? { ...finale, score: scorePondere(finale) } : null,
      decision: decisions.find((d) => d.personne_id === s.id) ?? null,
      assiduite: pres.find((p) => p.personne_id === s.id)?.taux ?? null,
      suivis: suivis.filter((x) => x.personne_id === s.id).map(({ semaine, appreciation }) => ({ semaine, appreciation })),
    };
  });
  res.json({
    today: t,
    semaineDue: due,
    semaines: semainesDuStage(due),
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

/** Lundi de la dernière semaine écoulée : c'est la fiche attendue du tuteur. */
function semaineDue(t: string) {
  const d = new Date(`${t}T00:00:00Z`);
  const lundi = new Date(d.getTime() - ((d.getUTCDay() + 6) % 7) * 86400000 - 7 * 86400000);
  return lundi.toISOString().slice(0, 10);
}
/** Lundis du stage, du 5 juillet à la semaine attendue (au plus tard fin septembre). */
function semainesDuStage(due: string) {
  const out: string[] = [];
  for (let d = new Date('2027-07-05T00:00:00Z'); d.toISOString().slice(0, 10) <= due && d <= new Date('2027-09-27T00:00:00Z'); d = new Date(d.getTime() + 7 * 86400000)) out.push(d.toISOString().slice(0, 10));
  return out;
}

/** Fiches de suivi hebdomadaire d'un stagiaire (guide missions RH 3.11 C). */
r.get('/suivis/:personneId', async (req, res) => {
  res.json(await q('SELECT * FROM suivis_hebdo WHERE personne_id = $1 ORDER BY semaine DESC', [req.params.personneId]));
});

const texte = z.string().trim().max(2000).optional().nullable();
const Suivi = z.object({
  personne_id: z.number(), semaine: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  appreciation: z.enum(['BONNE', 'CORRECTE', 'DIFFICILE']),
  activites: texte, competences: texte, points_positifs: texte, difficultes: texte, objectifs: texte,
});

/** Saisie (ou correction) de la fiche d'une semaine, à partir de la fiche papier du tuteur. */
r.put('/suivis', requireRole('DRH', 'SECRETARIAT'), async (req, res) => {
  const d = Suivi.parse(req.body);
  const p = await one(`SELECT p.nom, p.prenom, e.prenom || ' ' || e.nom AS tuteur FROM personnes p LEFT JOIN personnes e ON e.id = p.encadreur_id WHERE p.id = $1 AND p.statut = 'Stagiaire'`, [d.personne_id]);
  if (!p) return res.status(404).json({ error: 'Stagiaire introuvable' });
  const row = await one(
    `INSERT INTO suivis_hebdo (personne_id, semaine, appreciation, activites, competences, points_positifs, difficultes, objectifs, tuteur, saisi_par, created_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::date + now()::time)
     ON CONFLICT (personne_id, semaine) DO UPDATE SET appreciation = $3, activites = $4, competences = $5, points_positifs = $6,
       difficultes = $7, objectifs = $8, saisi_par = $10 RETURNING *`,
    [d.personne_id, d.semaine, d.appreciation, d.activites || null, d.competences || null, d.points_positifs || null, d.difficultes || null, d.objectifs || null, p.tuteur, req.user.nom, today()]);
  const [a, m, j] = d.semaine.split('-');
  await journal('Stage', `Suivi hebdomadaire du ${j}/${m}/${a} enregistré : ${p.prenom} ${p.nom}${d.appreciation === 'DIFFICILE' ? ' (semaine difficile)' : ''}`, req.user.nom);
  res.json(row);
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
