import { Router } from 'express';
import { z } from 'zod';
import { requireRole } from '../auth.js';
import { q, today } from '../db.js';

const r = Router();

/** Feuille de pointage d'une journée : toutes les personnes actives, avec leur statut si déjà pointé. */
r.get('/', async (req, res) => {
  const jour = (req.query.jour as string) || today();
  const rows = await q(
    `SELECT p.id, p.ref, p.nom, p.prenom, p.branche, p.fonction, p.statut AS categorie,
            pr.statut, to_char(pr.heure_arrivee, 'HH24:MI') AS heure_arrivee, to_char(pr.heure_depart, 'HH24:MI') AS heure_depart, pr.motif
     FROM personnes p LEFT JOIN presences pr ON pr.personne_id = p.id AND pr.jour = $1
     WHERE p.situation <> 'Sorti' AND p.date_entree <= $1
     ORDER BY p.branche, p.nom`, [jour]);
  res.json({ jour, today: today(), lignes: rows });
});

const Pointage = z.object({
  personne_id: z.number(),
  jour: z.string(),
  statut: z.enum(['PRESENT', 'RETARD', 'ABSENT', 'CONGE']),
  heure_arrivee: z.string().optional().nullable(),
  heure_depart: z.string().optional().nullable(),
  motif: z.string().optional().nullable(),
});

r.put('/', requireRole('DRH', 'SECRETARIAT'), async (req, res) => {
  const d = Pointage.parse(req.body);
  // Retard automatique si arrivée après 08:00 (horaire de référence à paramétrer)
  let statut = d.statut;
  if (statut === 'PRESENT' && d.heure_arrivee && d.heure_arrivee > '08:00') statut = 'RETARD';
  const [row] = await q(
    `INSERT INTO presences (personne_id, jour, statut, heure_arrivee, heure_depart, motif) VALUES ($1,$2,$3,$4,$5,$6)
     ON CONFLICT (personne_id, jour) DO UPDATE SET statut = $3, heure_arrivee = $4, heure_depart = $5, motif = $6 RETURNING *`,
    [d.personne_id, d.jour, statut, statut === 'ABSENT' || statut === 'CONGE' ? null : d.heure_arrivee || null, d.heure_depart || null, d.motif || null]);
  res.json(row);
});

/** Synthèse mensuelle par personne (remplace l'onglet "Suivi mensuel" Excel). */
r.get('/mensuel', async (req, res) => {
  const mois = (req.query.mois as string) || today().slice(0, 7);
  const rows = await q(
    `SELECT p.id, p.nom, p.prenom, p.branche,
            count(*) FILTER (WHERE pr.statut = 'PRESENT')::int presents,
            count(*) FILTER (WHERE pr.statut = 'RETARD')::int retards,
            count(*) FILTER (WHERE pr.statut = 'ABSENT')::int absents,
            count(*) FILTER (WHERE pr.statut = 'CONGE')::int conges,
            count(pr.id)::int jours
     FROM personnes p LEFT JOIN presences pr ON pr.personne_id = p.id AND to_char(pr.jour, 'YYYY-MM') = $1
     WHERE p.situation <> 'Sorti' GROUP BY p.id ORDER BY absents DESC, retards DESC`, [mois]);
  res.json({ mois, lignes: rows });
});

export default r;
