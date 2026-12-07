/**
 * Bilan mensuel RH (modèle « Tableau de bord mensuel RH ») : indicateurs du mois comparés au mois
 * précédent, calculés à partir des données de l'application, et bilan rédigé par le DG RH puis visé
 * par le DG Finances & Logistique.
 */
import { Router } from 'express';
import { z } from 'zod';
import { requireRole } from '../auth.js';
import { journal, one, q, today } from '../db.js';

const r = Router();
const PREMIER_MOIS = '2027-06';
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const nomMois = (m: string) => `${MOIS[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`;

const decaler = (m: string, k: number) => {
  const d = new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1 + k, 1));
  return d.toISOString().slice(0, 7);
};
/** Premier et dernier jour du mois ; le mois en cours s'arrête à la date du jour. */
const bornes = (m: string, t: string) => {
  const fin = new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 0)).toISOString().slice(0, 10);
  return { debut: `${m}-01`, fin: fin < t ? fin : t };
};

type Indic = { key: string; label: string; groupe: string; unite?: string; sur?: boolean };
const INDICATEURS: Indic[] = [
  { key: 'effectif', label: 'Effectif total', groupe: 'Effectifs' },
  { key: 'salaries', label: 'Salariés actifs', groupe: 'Effectifs' },
  { key: 'stagiaires', label: 'Stagiaires actifs', groupe: 'Effectifs' },
  { key: 'dossiers', label: 'Dossiers individuels complets', groupe: 'Effectifs', sur: true },
  { key: 'presence', label: 'Taux de présence', groupe: 'Présences', unite: '%' },
  { key: 'absences', label: 'Absences enregistrées', groupe: 'Présences' },
  { key: 'retards', label: 'Retards enregistrés', groupe: 'Présences' },
  { key: 'postes', label: 'Recrutements lancés', groupe: 'Recrutement' },
  { key: 'candidatures', label: 'Candidatures reçues', groupe: 'Recrutement' },
  { key: 'entretiens', label: 'Entretiens réalisés', groupe: 'Recrutement' },
  { key: 'stagesDebut', label: 'Stages commencés', groupe: 'Stage' },
  { key: 'stagesFin', label: 'Stages terminés', groupe: 'Stage' },
  { key: 'evaluations', label: 'Évaluations réalisées', groupe: 'Stage' },
  { key: 'suivis', label: 'Fiches de suivi hebdomadaire', groupe: 'Stage' },
  { key: 'echeances', label: 'Échéances du mois traitées / prévues', groupe: 'Suivi administratif', sur: true },
  { key: 'formations', label: 'Actions de formation réalisées', groupe: 'Suivi administratif' },
  { key: 'documents', label: 'Documents RH émis', groupe: 'Suivi administratif' },
];

/** Valeurs d'un mois : { valeur, total? } par indicateur. Les dossiers complets n'ont pas d'historique. */
async function mesurer(m: string, t: string, courant: boolean) {
  const { debut, fin } = bornes(m, t);
  const n = async (sql: string, p: unknown[] = [debut, fin]) => (await one(sql, p)).n as number;
  const [eff, pres, ech, dossiers] = await Promise.all([
    q(`SELECT statut, count(*)::int n FROM personnes
       WHERE date_entree <= $1 AND (date_fin IS NULL OR date_fin >= $1) AND NOT (situation = 'Sorti' AND date_fin IS NULL) GROUP BY statut`, [fin]),
    one(`SELECT count(*) FILTER (WHERE statut IN ('PRESENT','RETARD'))::int p, count(*)::int t, count(*) FILTER (WHERE statut = 'RETARD')::int r
         FROM presences WHERE jour BETWEEN $1 AND $2`, [debut, fin]),
    // Échéances prévues sur tout le mois (y compris les jours à venir du mois en cours)
    one(`SELECT count(*) FILTER (WHERE fait)::int f, count(*)::int t FROM echeances WHERE to_char(date_prevue, 'YYYY-MM') = $1`, [m]),
    courant ? one(`SELECT count(*) FILTER (WHERE ok)::int f, count(*)::int t FROM (SELECT bool_and(pi.recu) ok FROM pieces pi GROUP BY pi.personne_id) x`) : null,
  ]);
  const v = (valeur: number | null, total?: number) => ({ valeur, total });
  const effectif = eff.reduce((a, x) => a + x.n, 0);
  return {
    effectif: v(effectif || null),
    salaries: v(effectif ? eff.find((x) => x.statut === 'Salarié')?.n ?? 0 : null),
    stagiaires: v(effectif ? eff.find((x) => x.statut === 'Stagiaire')?.n ?? 0 : null),
    dossiers: dossiers ? v(dossiers.f, dossiers.t) : v(null),
    presence: v(pres.t ? Math.round((pres.p / pres.t) * 1000) / 10 : null),
    absences: v(await n(`SELECT count(*)::int n FROM absences WHERE date_debut BETWEEN $1 AND $2 AND statut <> 'REFUSEE'`)),
    retards: v(pres.t ? pres.r : null),
    postes: v(await n(`SELECT count(*)::int n FROM postes WHERE created_at::date BETWEEN $1 AND $2`)),
    candidatures: v(await n(`SELECT count(*)::int n FROM candidatures WHERE date_reception BETWEEN $1 AND $2`)),
    entretiens: v(await n(`SELECT count(*)::int n FROM candidatures WHERE date_entretien BETWEEN $1 AND $2`)),
    stagesDebut: v(await n(`SELECT count(*)::int n FROM personnes WHERE statut = 'Stagiaire' AND date_entree BETWEEN $1 AND $2`)),
    stagesFin: v(await n(`SELECT count(*)::int n FROM personnes WHERE statut = 'Stagiaire' AND date_fin BETWEEN $1 AND $2`)),
    evaluations: v(await n(`SELECT count(*)::int n FROM evaluations WHERE date_eval BETWEEN $1 AND $2`)),
    suivis: v(await n(`SELECT count(*)::int n FROM suivis_hebdo WHERE semaine BETWEEN $1 AND $2`)),
    echeances: v(ech.t ? ech.f : null, ech.t || undefined),
    formations: v(await n(`SELECT count(*)::int n FROM journal WHERE domaine = 'Formation' AND created_at::date BETWEEN $1 AND $2`)),
    documents: v(await n(`SELECT count(*)::int n FROM documents WHERE created_at::date BETWEEN $1 AND $2`)),
  } as Record<string, { valeur: number | null; total?: number }>;
}

r.get('/', async (req, res) => {
  const t = today();
  const courant = t.slice(0, 7);
  const mois = typeof req.query.mois === 'string' && /^\d{4}-\d{2}$/.test(req.query.mois) && req.query.mois >= PREMIER_MOIS && req.query.mois <= courant ? req.query.mois : courant;
  const prec = decaler(mois, -1);
  const { debut, fin } = bornes(mois, t);
  const [actuel, precedent, bilan, activites, bilans] = await Promise.all([
    mesurer(mois, t, mois === courant),
    prec >= decaler(PREMIER_MOIS, -1) ? mesurer(prec, t, false) : null,
    one('SELECT * FROM bilans WHERE mois = $1', [mois]),
    q(`SELECT * FROM journal WHERE created_at::date BETWEEN $1 AND $2 ORDER BY created_at`, [debut, fin]),
    q('SELECT mois, statut FROM bilans'),
  ]);
  const liste: { mois: string; label: string; statut: string }[] = [];
  for (let m = PREMIER_MOIS; m <= courant; m = decaler(m, 1)) liste.push({ mois: m, label: nomMois(m), statut: bilans.find((b) => b.mois === m)?.statut ?? 'BROUILLON' });
  res.json({
    today: t, mois, label: nomMois(mois), precedentLabel: nomMois(prec), enCours: mois === courant, periode: { debut, fin },
    mois_disponibles: liste,
    indicateurs: INDICATEURS.map((i) => ({ ...i, actuel: actuel[i.key], precedent: precedent?.[i.key] ?? { valeur: null } })),
    bilan: bilan ?? { mois, actions: '', difficultes: '', mesures: '', priorites: '', commentaires: {}, statut: 'BROUILLON' },
    activites,
  });
});

const texte = z.string().max(5000).optional().nullable();
const Bilan = z.object({ actions: texte, difficultes: texte, mesures: texte, priorites: texte, commentaires: z.record(z.string(), z.string().max(300)).optional() });

r.put('/:mois', requireRole('DRH'), async (req, res) => {
  const mois = z.string().regex(/^\d{4}-\d{2}$/).parse(req.params.mois);
  const d = Bilan.parse(req.body);
  const ex = await one('SELECT statut FROM bilans WHERE mois = $1', [mois]);
  if (ex?.statut === 'VISE') return res.status(409).json({ error: 'Ce bilan a été visé : il ne peut plus être modifié' });
  const row = await one(
    `INSERT INTO bilans (mois, actions, difficultes, mesures, priorites, commentaires, prepare_par, updated_at) VALUES ($1,$2,$3,$4,$5,$6,$7, now())
     ON CONFLICT (mois) DO UPDATE SET actions = $2, difficultes = $3, mesures = $4, priorites = $5, commentaires = $6, prepare_par = $7, updated_at = now() RETURNING *`,
    [mois, d.actions ?? '', d.difficultes ?? '', d.mesures ?? '', d.priorites ?? '', JSON.stringify(d.commentaires ?? {}), req.user.nom]);
  res.json(row);
});

r.post('/:mois/transmettre', requireRole('DRH'), async (req, res) => {
  const b = await one('SELECT * FROM bilans WHERE mois = $1', [req.params.mois]);
  if (!b || !b.actions?.trim()) return res.status(409).json({ error: 'Rédigez au moins les actions réalisées avant de transmettre le bilan' });
  if (b.statut === 'VISE') return res.status(409).json({ error: 'Ce bilan est déjà visé' });
  const row = await one(`UPDATE bilans SET statut = 'TRANSMIS', transmis_le = $2 WHERE mois = $1 RETURNING *`, [req.params.mois, today()]);
  await journal('Pilotage', `Bilan mensuel RH de ${nomMois(String(req.params.mois))} transmis au DG Finances & Logistique`, req.user.nom);
  res.json(row);
});

r.post('/:mois/viser', requireRole('DAF'), async (req, res) => {
  const b = await one('SELECT * FROM bilans WHERE mois = $1', [req.params.mois]);
  if (b?.statut !== 'TRANSMIS') return res.status(409).json({ error: 'Seul un bilan transmis peut être visé' });
  const row = await one(`UPDATE bilans SET statut = 'VISE', vise_par = $2, vise_le = $3 WHERE mois = $1 RETURNING *`, [req.params.mois, req.user.nom, today()]);
  await journal('Pilotage', `Bilan mensuel RH de ${nomMois(String(req.params.mois))} visé`, req.user.nom);
  res.json(row);
});

export default r;
