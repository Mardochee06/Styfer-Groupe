/**
 * Suivi des présences (classeur « Suivi des présences, absences et retards ») : fiche journalière
 * avec heures d'arrivée et de départ, transmise puis visée par la Direction RH ; fiche de
 * signalement de retard ; synthèse mensuelle. Aucune sanction ne découle de la seule inscription.
 */
import { Router } from 'express';
import { z } from 'zod';
import { requireRole } from '../auth.js';
import { journal, one, q, today } from '../db.js';

const r = Router();
/** Horaire de référence (à paramétrer par service). */
export const HORAIRE = '08:00';
const SEUIL_REPETES = 3;
const nomJour = (j: string) => j.split('-').reverse().join('/');

/** Feuille de pointage d'une journée : toutes les personnes actives, avec leur statut si déjà pointé. */
r.get('/', async (req, res) => {
  const jour = typeof req.query.jour === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.jour) ? req.query.jour : today();
  const [lignes, feuille] = await Promise.all([
    q(`SELECT p.id, p.ref, p.nom, p.prenom, p.branche, p.fonction, p.statut AS categorie,
              pr.statut, to_char(pr.heure_arrivee, 'HH24:MI') AS heure_arrivee, to_char(pr.heure_depart, 'HH24:MI') AS heure_depart, pr.motif,
              sr.id AS signalement_id, sr.statut AS signalement_statut,
              (SELECT count(*)::int FROM presences x WHERE x.personne_id = p.id AND x.statut = 'RETARD' AND to_char(x.jour, 'YYYY-MM') = to_char($1::date, 'YYYY-MM') AND x.jour <= $1) AS retards_mois
       FROM personnes p
       LEFT JOIN presences pr ON pr.personne_id = p.id AND pr.jour = $1
       LEFT JOIN signalements_retard sr ON sr.personne_id = p.id AND sr.jour = $1
       WHERE p.date_entree <= $1 AND (p.situation <> 'Sorti' OR p.date_fin >= $1)
       ORDER BY p.branche, p.nom`, [jour]),
    one(`SELECT jour::text, observations, transmis_par, to_char(transmis_le, 'HH24:MI') AS transmis_a, vise_par, vise_le FROM feuilles_jour WHERE jour = $1`, [jour]),
  ]);
  res.json({ jour, today: today(), horaire: HORAIRE, seuil: SEUIL_REPETES, lignes, feuille });
});

const fiche = async (jour: string) => one('SELECT * FROM feuilles_jour WHERE jour = $1', [jour]);
const verrou = async (jour: string) => ((await fiche(jour))?.vise_par ? 'Fiche du jour visée par la Direction RH : elle ne peut plus être modifiée' : null);

const Pointage = z.object({
  personne_id: z.number(),
  jour: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  statut: z.enum(['PRESENT', 'RETARD', 'ABSENT', 'CONGE']),
  heure_arrivee: z.string().optional().nullable(),
  heure_depart: z.string().optional().nullable(),
  motif: z.string().optional().nullable(),
});

r.put('/', requireRole('DRH', 'SECRETARIAT'), async (req, res) => {
  const d = Pointage.parse(req.body);
  if (d.jour > today()) return res.status(409).json({ error: 'On ne pointe pas une journée à venir' });
  const v = await verrou(d.jour); if (v) return res.status(409).json({ error: v });
  // Retard automatique si arrivée après l'horaire de référence
  let statut = d.statut;
  if (statut === 'PRESENT' && d.heure_arrivee && d.heure_arrivee > HORAIRE) statut = 'RETARD';
  const absent = statut === 'ABSENT' || statut === 'CONGE';
  // Heure de départ et motif conservés s'ils ne sont pas transmis
  const [row] = await q(
    `INSERT INTO presences (personne_id, jour, statut, heure_arrivee, heure_depart, motif) VALUES ($1,$2,$3,$4,$5,$6)
     ON CONFLICT (personne_id, jour) DO UPDATE SET statut = $3, heure_arrivee = $4,
       heure_depart = CASE WHEN $7 THEN NULL WHEN $8 THEN $5::time ELSE presences.heure_depart END,
       motif = CASE WHEN $9 THEN $6 ELSE presences.motif END
     RETURNING *, to_char(heure_arrivee, 'HH24:MI') AS arrivee, to_char(heure_depart, 'HH24:MI') AS depart`,
    [d.personne_id, d.jour, statut, absent ? null : d.heure_arrivee || null, absent ? null : d.heure_depart || null, d.motif || null,
      absent, d.heure_depart !== undefined, d.motif !== undefined]);
  res.json({ ...row, heure_arrivee: row.arrivee, heure_depart: row.depart });
});

/** Heure de départ (pointage de fin de journée). */
r.patch('/depart', requireRole('DRH', 'SECRETARIAT'), async (req, res) => {
  const d = z.object({ personne_id: z.number(), jour: z.string(), heure_depart: z.string().regex(/^\d{2}:\d{2}$/).nullable() }).parse(req.body);
  const v = await verrou(d.jour); if (v) return res.status(409).json({ error: v });
  const p = await one('SELECT * FROM presences WHERE personne_id = $1 AND jour = $2', [d.personne_id, d.jour]);
  if (!p || !['PRESENT', 'RETARD'].includes(p.statut)) return res.status(409).json({ error: "Pointez d'abord l'arrivée de la personne" });
  if (d.heure_depart && p.heure_arrivee && d.heure_depart <= String(p.heure_arrivee).slice(0, 5)) return res.status(400).json({ error: "L'heure de départ doit suivre l'heure d'arrivée" });
  await q('UPDATE presences SET heure_depart = $3 WHERE personne_id = $1 AND jour = $2', [d.personne_id, d.jour, d.heure_depart]);
  res.json({ ok: true });
});

/** Transmission de la fiche journalière à la Direction RH (tout le monde doit être pointé). */
r.post('/feuille/:jour/transmettre', requireRole('DRH', 'SECRETARIAT'), async (req, res) => {
  const jour = String(req.params.jour);
  const obs = z.string().max(1000).optional().nullable().parse(req.body?.observations);
  const v = await verrou(jour); if (v) return res.status(409).json({ error: v });
  const { n } = await one(
    `SELECT count(*)::int n FROM personnes p WHERE p.date_entree <= $1 AND (p.situation <> 'Sorti' OR p.date_fin >= $1)
       AND NOT EXISTS (SELECT 1 FROM presences x WHERE x.personne_id = p.id AND x.jour = $1)`, [jour]);
  if (n) return res.status(409).json({ error: `Fiche incomplète : ${n} personne${n > 1 ? 's' : ''} à pointer` });
  const row = await one(
    `INSERT INTO feuilles_jour (jour, observations, transmis_par, transmis_le) VALUES ($1,$2,$3, now())
     ON CONFLICT (jour) DO UPDATE SET observations = $2, transmis_par = $3, transmis_le = now() RETURNING *`, [jour, obs || null, req.user.nom]);
  await journal('Présences', `Fiche journalière du ${nomJour(jour)} transmise à la Direction RH`, req.user.nom);
  res.json(row);
});

r.post('/feuille/:jour/viser', requireRole('DRH'), async (req, res) => {
  const jour = String(req.params.jour);
  const f = await fiche(jour);
  if (!f?.transmis_par) return res.status(409).json({ error: "La fiche doit d'abord être transmise" });
  if (f.vise_par) return res.status(409).json({ error: 'Fiche déjà visée' });
  const row = await one('UPDATE feuilles_jour SET vise_par = $2, vise_le = $3 WHERE jour = $1 RETURNING *', [jour, req.user.nom, today()]);
  await journal('Présences', `Fiche journalière du ${nomJour(jour)} visée`, req.user.nom);
  res.json(row);
});

/** Fiches de signalement de retard du mois et retards répétés sans fiche. */
r.get('/retards', async (req, res) => {
  const mois = typeof req.query.mois === 'string' && /^\d{4}-\d{2}$/.test(req.query.mois) ? req.query.mois : today().slice(0, 7);
  const [fiches, repetes] = await Promise.all([
    q(`SELECT sr.*, sr.jour::text AS jour, to_char(sr.horaire_prevu, 'HH24:MI') horaire_prevu, to_char(sr.heure_constatee, 'HH24:MI') heure_constatee,
              p.nom, p.prenom, p.branche, p.fonction, p.ref
       FROM signalements_retard sr JOIN personnes p ON p.id = sr.personne_id WHERE to_char(sr.jour, 'YYYY-MM') = $1 ORDER BY sr.jour DESC`, [mois]),
    q(`SELECT p.id, p.nom, p.prenom, p.branche, count(*)::int n, max(pr.jour)::text dernier
       FROM presences pr JOIN personnes p ON p.id = pr.personne_id
       WHERE pr.statut = 'RETARD' AND to_char(pr.jour, 'YYYY-MM') = $1
         AND NOT EXISTS (SELECT 1 FROM signalements_retard sr WHERE sr.personne_id = p.id AND to_char(sr.jour, 'YYYY-MM') = $1)
       GROUP BY p.id HAVING count(*) >= $2 ORDER BY n DESC`, [mois, SEUIL_REPETES]),
  ]);
  res.json({ mois, fiches, repetes, seuil: SEUIL_REPETES });
});

const Signalement = z.object({
  personne_id: z.number(), jour: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  prevenu: z.boolean().default(false),
  explication: z.string().trim().max(2000).optional().nullable(),
  observation: z.string().trim().max(2000).optional().nullable(),
  suite: z.string().trim().max(2000).optional().nullable(),
});

/** Fiche de signalement : rédigée sur un retard constaté ; modifiable tant qu'elle n'est pas close. */
r.put('/retards', requireRole('DRH', 'SECRETARIAT'), async (req, res) => {
  const d = Signalement.parse(req.body);
  const p = await one(`SELECT statut, to_char(heure_arrivee, 'HH24:MI') h FROM presences WHERE personne_id = $1 AND jour = $2`, [d.personne_id, d.jour]);
  if (p?.statut !== 'RETARD' || !p.h) return res.status(409).json({ error: 'Aucun retard constaté ce jour-là' });
  const ex = await one('SELECT * FROM signalements_retard WHERE personne_id = $1 AND jour = $2', [d.personne_id, d.jour]);
  if (ex?.statut === 'CLOS') return res.status(409).json({ error: 'Fiche close : elle ne peut plus être modifiée' });
  const row = await one(
    `INSERT INTO signalements_retard (personne_id, jour, horaire_prevu, heure_constatee, prevenu, explication, observation, suite, redige_par)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
     ON CONFLICT (personne_id, jour) DO UPDATE SET heure_constatee = $4, prevenu = $5, explication = $6, observation = $7, suite = $8 RETURNING *`,
    [d.personne_id, d.jour, HORAIRE, p.h, d.prevenu, d.explication || null, d.observation || null, d.suite || null, req.user.nom]);
  if (!ex) {
    const n = await one('SELECT nom, prenom FROM personnes WHERE id = $1', [d.personne_id]);
    await journal('Présences', `Fiche de signalement de retard : ${n.prenom} ${n.nom}, le ${nomJour(d.jour)}`, req.user.nom);
  }
  res.status(ex ? 200 : 201).json(row);
});

/** Clôture par la Direction RH : la suite donnée doit être consignée (y compris « aucune suite »). */
r.post('/retards/:id/clore', requireRole('DRH'), async (req, res) => {
  const f = await one('SELECT * FROM signalements_retard WHERE id = $1', [req.params.id]);
  if (!f) return res.status(404).json({ error: 'Fiche introuvable' });
  if (f.statut === 'CLOS') return res.status(409).json({ error: 'Fiche déjà close' });
  if (!f.explication?.trim() || !f.suite?.trim()) return res.status(409).json({ error: 'Consignez les explications de la personne et la suite donnée avant de clore' });
  const row = await one(`UPDATE signalements_retard SET statut = 'CLOS', clos_par = $2 WHERE id = $1 RETURNING *`, [f.id, req.user.nom]);
  res.json(row);
});

/** Synthèse mensuelle par personne (remplace l'onglet "Suivi mensuel" Excel). */
r.get('/mensuel', async (req, res) => {
  const mois = typeof req.query.mois === 'string' && /^\d{4}-\d{2}$/.test(req.query.mois) ? req.query.mois : today().slice(0, 7);
  const rows = await q(
    `SELECT p.id, p.nom, p.prenom, p.branche,
            count(*) FILTER (WHERE pr.statut = 'PRESENT')::int presents,
            count(*) FILTER (WHERE pr.statut = 'RETARD')::int retards,
            count(*) FILTER (WHERE pr.statut = 'ABSENT')::int absents,
            count(*) FILTER (WHERE pr.statut = 'CONGE')::int conges,
            count(pr.id)::int jours,
            coalesce(sum(GREATEST(0, extract(epoch FROM pr.heure_arrivee - $2::time) / 60)) FILTER (WHERE pr.statut = 'RETARD'), 0)::int minutes_retard,
            (SELECT count(*)::int FROM signalements_retard sr WHERE sr.personne_id = p.id AND to_char(sr.jour, 'YYYY-MM') = $1) fiches
     FROM personnes p LEFT JOIN presences pr ON pr.personne_id = p.id AND to_char(pr.jour, 'YYYY-MM') = $1
     WHERE p.situation <> 'Sorti' GROUP BY p.id ORDER BY absents DESC, retards DESC`, [mois, HORAIRE]);
  res.json({ mois, seuil: SEUIL_REPETES, lignes: rows });
});

export default r;
