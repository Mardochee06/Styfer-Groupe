/**
 * Entretiens périodiques d'évaluation des salariés (guide missions RH 3.9, partie A) :
 * planification, compte rendu sur 7 critères avec faits observables, prise de connaissance du
 * collaborateur, visa RH. Aucune conséquence automatique (promotion ou sanction) n'en découle.
 */
import { Router } from 'express';
import { z } from 'zod';
import { requireRole } from '../auth.js';
import { journal, one, q, today } from '../db.js';

const r = Router();
export const CRITERES = ['qualite', 'delais', 'assiduite', 'maitrise', 'equipe', 'procedures', 'initiative'] as const;
const NIVEAUX = ['A_AMELIORER', 'CONFORME', 'AU_DESSUS', 'REMARQUABLE'] as const;
const TYPES = { PERIODIQUE: 'Entretien périodique', FIN_ESSAI: "Bilan de fin de période d'essai", AVANT_RENOUVELLEMENT: 'Entretien avant renouvellement' } as const;
/** Ancienneté minimale avant un premier entretien (jours). */
const ANCIENNETE = 90;
const jj = (d: string) => d.split('-').reverse().join('/');

/** Assiduité factuelle sur les 90 jours précédant l'entretien (aide à l'évaluateur, jamais une note). */
const ASSIDUITE = `(SELECT json_build_object('jours', count(*), 'presents', count(*) FILTER (WHERE pr.statut IN ('PRESENT','RETARD')),
                     'retards', count(*) FILTER (WHERE pr.statut = 'RETARD'), 'absences', count(*) FILTER (WHERE pr.statut = 'ABSENT'))
                   FROM presences pr WHERE pr.personne_id = e.personne_id AND pr.jour BETWEEN LEAST(e.date_entretien, $1::date) - 90 AND LEAST(e.date_entretien, $1::date))`;

r.get('/', async (_req, res) => {
  const t = today();
  const [entretiens, aPlanifier] = await Promise.all([
    q(`SELECT e.*, e.date_entretien::text date_entretien, e.prochain_point::text prochain_point, e.connaissance_le::text connaissance_le, e.vise_le::text vise_le,
              p.nom, p.prenom, p.branche, p.fonction, p.ref, p.type_contrat, p.date_fin::text date_fin, ${ASSIDUITE} AS assiduite
       FROM entretiens e JOIN personnes p ON p.id = e.personne_id ORDER BY e.date_entretien DESC, e.id DESC`, [t]),
    // Salariés en activité, ancienneté suffisante, sans entretien depuis 12 mois ni entretien en cours
    q(`SELECT p.id, p.nom, p.prenom, p.branche, p.fonction, p.type_contrat, p.date_entree::text date_entree, p.date_fin::text date_fin,
              en.prenom || ' ' || en.nom AS encadreur
       FROM personnes p LEFT JOIN personnes en ON en.id = p.encadreur_id
       WHERE p.statut = 'Salarié' AND p.situation <> 'Sorti' AND p.fonction NOT ILIKE 'Directeur général%'
       ORDER BY p.nom`),
  ]);
  const libres = aPlanifier.filter((p) => p.date_entree <= new Date(Date.parse(t) - ANCIENNETE * 86400000).toISOString().slice(0, 10)
    && !entretiens.some((e) => e.personne_id === p.id && (e.statut !== 'VISE' || e.date_entretien > new Date(Date.parse(t) - 365 * 86400000).toISOString().slice(0, 10))));
  res.json({ today: t, entretiens, aPlanifier: libres });
});

/** Entretiens d'une personne (dossier individuel). */
r.get('/personne/:id', async (req, res) => {
  res.json(await q(`SELECT id, type, periode, date_entretien::text date_entretien, evaluateur, statut, prochain_point::text prochain_point, objectifs
                    FROM entretiens WHERE personne_id = $1 ORDER BY date_entretien DESC`, [req.params.id]));
});

const Planif = z.object({
  personne_id: z.number(), type: z.enum(['PERIODIQUE', 'FIN_ESSAI', 'AVANT_RENOUVELLEMENT']),
  periode: z.string().trim().min(3), date_entretien: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), evaluateur: z.string().trim().min(3),
});

r.post('/', requireRole('DRH'), async (req, res) => {
  const d = Planif.parse(req.body);
  const p = await one(`SELECT * FROM personnes WHERE id = $1`, [d.personne_id]);
  if (!p || p.statut !== 'Salarié' || p.situation === 'Sorti') return res.status(409).json({ error: 'Les entretiens concernent les salariés en activité' });
  const enCours = await one(`SELECT id FROM entretiens WHERE personne_id = $1 AND statut IN ('PLANIFIE','REALISE','SIGNE')`, [d.personne_id]);
  if (enCours) return res.status(409).json({ error: 'Un entretien est déjà en cours pour cette personne' });
  const row = await one(`INSERT INTO entretiens (personne_id, type, periode, date_entretien, evaluateur) VALUES ($1,$2,$3,$4,$5) RETURNING *`,
    [d.personne_id, d.type, d.periode, d.date_entretien, d.evaluateur]);
  await q(`INSERT INTO echeances (personne_id, nature, date_prevue, action, responsable) VALUES ($1,$2,$3,$4,$5)`,
    [d.personne_id, "Entretien d'évaluation", d.date_entretien, `${TYPES[d.type]} avec ${d.evaluateur}`, 'Direction RH']);
  await journal('Évaluation', `${TYPES[d.type]} planifié : ${p.prenom} ${p.nom}, le ${jj(d.date_entretien)}`, req.user.nom);
  res.status(201).json(row);
});

const texte = z.string().max(3000).optional().nullable();
const CompteRendu = z.object({
  date_entretien: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  evaluateur: z.string().trim().min(3).optional(),
  criteres: z.record(z.enum(CRITERES), z.object({ niveau: z.enum(NIVEAUX).nullable().optional(), faits: z.string().max(1000).optional().nullable() })).optional(),
  reussites: texte, difficultes: texte, besoins_formation: texte, objectifs: texte,
  prochain_point: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional().or(z.literal('')),
});

/** Compte rendu : modifiable jusqu'à la prise de connaissance du collaborateur. */
r.put('/:id', requireRole('DRH', 'SECRETARIAT'), async (req, res) => {
  const d = CompteRendu.parse(req.body);
  const e = await one('SELECT * FROM entretiens WHERE id = $1', [req.params.id]);
  if (!e) return res.status(404).json({ error: 'Entretien introuvable' });
  if (!['PLANIFIE', 'REALISE'].includes(e.statut)) return res.status(409).json({ error: 'Le collaborateur a pris connaissance du compte rendu : il ne peut plus être modifié' });
  const row = await one(
    `UPDATE entretiens SET date_entretien = COALESCE($2, date_entretien), evaluateur = COALESCE($3, evaluateur), criteres = COALESCE($4, criteres),
       reussites = $5, difficultes = $6, besoins_formation = $7, objectifs = $8, prochain_point = $9 WHERE id = $1 RETURNING *`,
    [e.id, d.date_entretien ?? null, d.evaluateur ?? null, d.criteres ? JSON.stringify(d.criteres) : null,
      d.reussites || null, d.difficultes || null, d.besoins_formation || null, d.objectifs || null, d.prochain_point || null]);
  res.json(row);
});

/** Entretien réalisé : date passée, 7 critères appréciés, objectifs et prochain point fixés. */
r.post('/:id/realiser', requireRole('DRH', 'SECRETARIAT'), async (req, res) => {
  const e = await one('SELECT *, date_entretien::text d, prochain_point::text pp FROM entretiens WHERE id = $1', [req.params.id]);
  if (!e) return res.status(404).json({ error: 'Entretien introuvable' });
  if (e.statut !== 'PLANIFIE') return res.status(409).json({ error: 'Entretien déjà réalisé' });
  const manque: string[] = [];
  if (e.d > today()) manque.push("date de l'entretien non atteinte");
  const n = CRITERES.filter((c) => !e.criteres?.[c]?.niveau).length;
  if (n) manque.push(`${n} critère${n > 1 ? 's' : ''} sans appréciation`);
  if (!e.objectifs?.trim()) manque.push('objectifs de la période suivante');
  if (!e.pp) manque.push('échéance du prochain point');
  if (manque.length) return res.status(409).json({ error: `Compte rendu incomplet : ${manque.join(', ')}` });
  const row = await one(`UPDATE entretiens SET statut = 'REALISE' WHERE id = $1 RETURNING *`, [e.id]);
  await q(`UPDATE echeances SET fait = true WHERE personne_id = $1 AND nature = $2 AND NOT fait`, [e.personne_id, "Entretien d'évaluation"]);
  await q(`INSERT INTO echeances (personne_id, nature, date_prevue, action, responsable) VALUES ($1,'Point de suivi',$2,'Faire le point sur les objectifs fixés en entretien',$3)`,
    [e.personne_id, e.pp, e.evaluateur]);
  const p = await one('SELECT nom, prenom FROM personnes WHERE id = $1', [e.personne_id]);
  await journal('Évaluation', `Compte rendu d'entretien saisi : ${p.prenom} ${p.nom}`, req.user.nom);
  res.json(row);
});

/** Prise de connaissance du collaborateur (ne vaut pas accord) avec son éventuel commentaire. */
r.post('/:id/connaissance', requireRole('DRH', 'SECRETARIAT'), async (req, res) => {
  const d = z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), commentaire: z.string().max(2000).optional().nullable() }).parse(req.body);
  const e = await one('SELECT *, date_entretien::text d FROM entretiens WHERE id = $1', [req.params.id]);
  if (!e) return res.status(404).json({ error: 'Entretien introuvable' });
  if (e.statut !== 'REALISE') return res.status(409).json({ error: "Le compte rendu doit d'abord être saisi" });
  if (d.date < e.d || d.date > today()) return res.status(400).json({ error: "La date doit être comprise entre l'entretien et aujourd'hui" });
  const row = await one(`UPDATE entretiens SET statut = 'SIGNE', connaissance_le = $2, commentaire_collab = $3 WHERE id = $1 RETURNING *`, [e.id, d.date, d.commentaire || null]);
  res.json(row);
});

r.post('/:id/viser', requireRole('DRH'), async (req, res) => {
  const e = await one('SELECT * FROM entretiens WHERE id = $1', [req.params.id]);
  if (!e) return res.status(404).json({ error: 'Entretien introuvable' });
  if (e.statut !== 'SIGNE') return res.status(409).json({ error: 'Visa possible après la prise de connaissance du collaborateur' });
  const row = await one(`UPDATE entretiens SET statut = 'VISE', vise_par = $2, vise_le = $3 WHERE id = $1 RETURNING *`, [e.id, req.user.nom, today()]);
  const p = await one('SELECT nom, prenom FROM personnes WHERE id = $1', [e.personne_id]);
  await journal('Évaluation', `Compte rendu d'entretien visé et classé : ${p.prenom} ${p.nom}`, req.user.nom);
  res.json(row);
});

/** Annulation d'un entretien planifié (absence, report). */
r.delete('/:id', requireRole('DRH'), async (req, res) => {
  const e = await one(`DELETE FROM entretiens WHERE id = $1 AND statut = 'PLANIFIE' RETURNING *`, [req.params.id]);
  if (!e) return res.status(409).json({ error: 'Seul un entretien planifié peut être annulé' });
  await q(`DELETE FROM echeances WHERE personne_id = $1 AND nature = $2 AND NOT fait`, [e.personne_id, "Entretien d'évaluation"]);
  res.json({ ok: true });
});

export default r;
