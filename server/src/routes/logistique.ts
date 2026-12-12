/**
 * Finances & Logistique (interne) : dépenses par branche avec budget mensuel, flotte de véhicules, inventaire du matériel.
 * Dépenses : DEMANDEE (toute l'équipe) → APPROUVEE | REJETEE (DG Finances & Logistique) → PAYEE (DG Finances ou Secrétariat, pièce justificative).
 * Flotte et matériel : tenus par le DG Finances et le Secrétariat ; alertes d'assurance, de contrôle technique et de vidange.
 */
import { Router } from 'express';
import { z } from 'zod';
import { requireRole } from '../auth.js';
import { journal, one, q, today } from '../db.js';

const r = Router();
const BRANCHES = ['DIRECTION', 'IMMOBILIER', 'AUTO', 'ENERGIE', 'SERVICE'] as const;
export const CATEGORIES = ['FOURNITURES', 'CARBURANT', 'ENTRETIEN', 'LOYER', 'EQUIPEMENT', 'TRANSPORT', 'SERVICES', 'AUTRE'] as const;
const jour = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const fcfa = (n: number) => `${n.toLocaleString('fr-FR')} FCFA`;
const logistique = requireRole('DAF', 'SECRETARIAT');

/** Vue d'ensemble du mois : dépenses, budgets, flotte, matériel, alertes. */
r.get('/', async (req, res) => {
  const t = today();
  const mois = z.string().regex(/^\d{4}-\d{2}$/).catch(t.slice(0, 7)).parse(req.query.mois);
  const [depenses, budgets, flotte, materiels, personnes, serie] = await Promise.all([
    q(`SELECT d.*, d.date_demande::text date_demande, d.decide_le::text decide_le, d.paye_le::text paye_le, 'STYFER-FL-' || lpad(d.id::text, 4, '0') ref, f.immatriculation
       FROM depenses d LEFT JOIN flotte f ON f.id = d.vehicule_id
       WHERE to_char(d.date_demande, 'YYYY-MM') = $1 OR d.statut IN ('DEMANDEE','APPROUVEE') ORDER BY (d.statut = 'DEMANDEE') DESC, d.date_demande DESC, d.id DESC`, [mois]),
    q('SELECT branche, montant FROM budgets WHERE mois = $1', [mois]),
    q(`SELECT f.*, f.assurance_fin::text assurance_fin, f.controle_fin::text controle_fin, p.prenom || ' ' || p.nom chauffeur
       FROM flotte f LEFT JOIN personnes p ON p.id = f.chauffeur_id ORDER BY f.branche, f.immatriculation`),
    q(`SELECT m.*, m.date_acquisition::text date_acquisition, p.prenom || ' ' || p.nom affecte_nom FROM materiels m LEFT JOIN personnes p ON p.id = m.affecte_a ORDER BY m.branche, m.designation`),
    q(`SELECT id, prenom || ' ' || nom nom, branche FROM personnes WHERE situation <> 'Sorti' AND statut = 'Salarié' ORDER BY nom`),
    q(`SELECT to_char(paye_le, 'YYYY-MM') mois, sum(montant)::bigint total FROM depenses WHERE statut = 'PAYEE' AND paye_le > $1::date - 190 GROUP BY 1 ORDER BY 1`, [t]),
  ]);
  res.json({ today: t, mois, categories: CATEGORIES, depenses, budgets, flotte, materiels, personnes, serie: serie.map((s) => ({ mois: s.mois, total: Number(s.total) })) });
});

// ---------- Dépenses ----------
r.post('/depenses', async (req, res) => {
  const d = z.object({
    branche: z.enum(BRANCHES), categorie: z.enum(CATEGORIES), objet: z.string().trim().min(4, 'Précisez l’objet de la dépense').max(200),
    fournisseur: z.string().trim().max(120).nullable().optional(), montant: z.number().int().min(1, 'Indiquez le montant').max(1e10), vehicule_id: z.number().int().nullable().optional(),
  }).parse(req.body);
  const row = await one(`INSERT INTO depenses (date_demande, branche, categorie, objet, fournisseur, montant, demande_par, vehicule_id) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
    RETURNING id, 'STYFER-FL-' || lpad(id::text, 4, '0') ref`, [today(), d.branche, d.categorie, d.objet, d.fournisseur || null, d.montant, req.user.nom, d.vehicule_id ?? null]);
  await journal('Finances', `Dépense demandée ${row.ref} : ${d.objet} (${fcfa(d.montant)})`, req.user.nom);
  res.status(201).json(row);
});

r.post('/depenses/:id/:action', async (req, res) => {
  const d = await one(`SELECT *, 'STYFER-FL-' || lpad(id::text, 4, '0') ref FROM depenses WHERE id = $1`, [req.params.id]);
  if (!d) return res.status(404).json({ error: 'Dépense introuvable' });
  const t = today(); const b = req.body ?? {}; const qui = req.user.nom; const role = req.user.role;
  const refus = (m: string, code = 409) => res.status(code).json({ error: m });
  switch (req.params.action) {
    case 'approuver':
    case 'rejeter': {
      if (role !== 'DAF') return refus('Décision réservée au DG Finances & Logistique', 403);
      if (d.statut !== 'DEMANDEE') return refus('Dépense déjà décidée');
      const motif = z.string().trim().max(500).optional().parse(b.motif);
      if (req.params.action === 'rejeter' && (!motif || motif.length < 5)) return refus('Indiquez le motif du rejet');
      await q('UPDATE depenses SET statut = $2, decide_par = $3, decide_le = $4, motif = $5 WHERE id = $1', [d.id, req.params.action === 'approuver' ? 'APPROUVEE' : 'REJETEE', qui, t, motif || null]);
      await journal('Finances', `${d.ref} ${req.params.action === 'approuver' ? 'approuvée' : 'rejetée'} : ${d.objet}`, qui);
      break;
    }
    case 'payer': {
      if (role === 'DRH') return refus('Paiement réservé au DG Finances ou au Secrétariat', 403);
      if (d.statut !== 'APPROUVEE') return refus('La dépense doit d’abord être approuvée');
      const x = z.object({ mode: z.enum(['ESPECES', 'VIREMENT', 'MOBILE_MONEY', 'CHEQUE']), piece_ref: z.string().trim().min(2, 'Indiquez la référence de la facture ou du reçu').max(60) }).parse(b);
      await q(`UPDATE depenses SET statut = 'PAYEE', paye_le = $2, mode_paiement = $3, piece_ref = $4 WHERE id = $1`, [d.id, t, x.mode, x.piece_ref]);
      await journal('Finances', `${d.ref} payée (${fcfa(d.montant)}, facture ${x.piece_ref})`, qui);
      break;
    }
    default: return refus('Action inconnue', 404);
  }
  res.json({ ok: true });
});

r.put('/budgets/:mois', requireRole('DAF'), async (req, res) => {
  const mois = z.string().regex(/^\d{4}-\d{2}$/).parse(req.params.mois);
  const x = z.record(z.enum(BRANCHES), z.number().int().min(0).max(1e11)).parse(req.body);
  for (const [b, m] of Object.entries(x)) await q('INSERT INTO budgets (branche, mois, montant) VALUES ($1,$2,$3) ON CONFLICT (branche, mois) DO UPDATE SET montant = EXCLUDED.montant', [b, mois, m]);
  await journal('Finances', `Budgets de ${mois.split('-').reverse().join('/')} mis à jour`, req.user.nom);
  res.json({ ok: true });
});

// ---------- Flotte ----------
const vehicule = z.object({
  immatriculation: z.string().trim().toUpperCase().min(4).max(20), modele: z.string().trim().min(2).max(80), branche: z.enum(BRANCHES),
  chauffeur_id: z.number().int().nullable().optional(), kilometrage: z.number().int().min(0).max(2e6), assurance_fin: jour.nullable().optional(),
  controle_fin: jour.nullable().optional(), vidange_km: z.number().int().min(0).max(2e6).nullable().optional(),
  etat: z.enum(['EN_SERVICE', 'AU_GARAGE', 'HORS_SERVICE']), note: z.string().trim().max(300).nullable().optional(),
});
const valsV = (v: z.infer<typeof vehicule>) => [v.immatriculation, v.modele, v.branche, v.chauffeur_id ?? null, v.kilometrage, v.assurance_fin || null, v.controle_fin || null, v.vidange_km ?? null, v.etat, v.note || null];
r.post('/flotte', logistique, async (req, res) => {
  const v = vehicule.parse(req.body);
  if (await one('SELECT 1 FROM flotte WHERE immatriculation = $1', [v.immatriculation])) return res.status(409).json({ error: 'Cette immatriculation existe déjà' });
  await q('INSERT INTO flotte (immatriculation, modele, branche, chauffeur_id, kilometrage, assurance_fin, controle_fin, vidange_km, etat, note) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)', valsV(v));
  await journal('Logistique', `Véhicule ajouté à la flotte : ${v.modele} ${v.immatriculation}`, req.user.nom);
  res.status(201).json({ ok: true });
});
r.put('/flotte/:id', logistique, async (req, res) => {
  const v = vehicule.parse(req.body);
  const avant = await one('SELECT kilometrage FROM flotte WHERE id = $1', [req.params.id]);
  if (!avant) return res.status(404).json({ error: 'Véhicule introuvable' });
  if (v.kilometrage < avant.kilometrage) return res.status(409).json({ error: `Le kilométrage ne peut pas baisser (dernier relevé : ${avant.kilometrage.toLocaleString('fr-FR')} km)` });
  await q(`UPDATE flotte SET immatriculation = $2, modele = $3, branche = $4, chauffeur_id = $5, kilometrage = $6, assurance_fin = $7, controle_fin = $8, vidange_km = $9, etat = $10, note = $11 WHERE id = $1`, [req.params.id, ...valsV(v)]);
  await journal('Logistique', `Véhicule mis à jour : ${v.immatriculation}`, req.user.nom);
  res.json({ ok: true });
});

// ---------- Matériel ----------
const materiel = z.object({
  designation: z.string().trim().min(2).max(120), categorie: z.string().trim().min(2).max(60), branche: z.enum(BRANCHES), affecte_a: z.number().int().nullable().optional(),
  numero_serie: z.string().trim().max(60).nullable().optional(), valeur: z.number().int().min(0).max(1e11).nullable().optional(), date_acquisition: jour.nullable().optional(),
  etat: z.enum(['BON', 'USE', 'EN_PANNE', 'REFORME']),
});
const valsM = (m: z.infer<typeof materiel>) => [m.designation, m.categorie, m.branche, m.etat === 'REFORME' ? null : m.affecte_a ?? null, m.numero_serie || null, m.valeur ?? null, m.date_acquisition || null, m.etat];
r.post('/materiels', logistique, async (req, res) => {
  const m = materiel.parse(req.body);
  await q('INSERT INTO materiels (designation, categorie, branche, affecte_a, numero_serie, valeur, date_acquisition, etat) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)', valsM(m));
  await journal('Logistique', `Matériel inventorié : ${m.designation}`, req.user.nom);
  res.status(201).json({ ok: true });
});
r.put('/materiels/:id', logistique, async (req, res) => {
  const m = materiel.parse(req.body);
  const e = await one('UPDATE materiels SET designation = $2, categorie = $3, branche = $4, affecte_a = $5, numero_serie = $6, valeur = $7, date_acquisition = $8, etat = $9 WHERE id = $1 RETURNING id', [req.params.id, ...valsM(m)]);
  if (!e) return res.status(404).json({ error: 'Matériel introuvable' });
  await journal('Logistique', `Matériel mis à jour : ${m.designation}${m.etat === 'REFORME' ? ' (réformé)' : ''}`, req.user.nom);
  res.json({ ok: true });
});

export default r;
