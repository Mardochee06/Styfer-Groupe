/**
 * STYFER Énergie : vente et livraison de carburant au litre, vente comptoir, gestion des stocks,
 * approvisionnements et réglages des prix/frais de livraison.
 *
 * Cycle d'une commande :
 *   NOUVELLE → CONFIRMEE → EN_LIVRAISON (si livraison) | PRETE (si retrait) → LIVREE (déduit le stock) ; ANNULEE possible avant livraison.
 */
import { Router } from 'express';
import { z } from 'zod';
import { requireRole } from '../auth.js';
import { journal, one, pool, q, today } from '../db.js';
import { msg, notifier } from '../notifications.js';
import { ecrire as ecrireParam, energieSchema, lire, majInfo } from '../parametres.js';
import { normaliserTel } from './espace.js';

const r = Router();

const SELECT_CMD = `SELECT c.id, 'STYFER-EN-' || lpad(c.id::text, 4, '0') AS ref, c.client_id, c.client_nom, c.client_tel,
  c.date_commande::text date_commande, c.carburant_code, c.carburant_nom, c.litres::float litres, c.prix_litre, c.sous_total,
  c.mode, c.frais_livraison, c.total, c.adresse, c.creneau, c.notes, c.statut, c.livreur, c.mode_paiement,
  c.paye_le::text paye_le, c.message_staff, c.annule_par, c.motif_annulation, c.traite_par, c.maj_le::text maj_le
  FROM commandes_energie c`;

/** Calcule les montants d'une commande à partir du tarif du carburant et des paramètres de livraison. */
export function calculerCommande(prixLitre: number, litres: number, mode: 'LIVRAISON' | 'RETRAIT', p: { fraisLivraison: number; seuilLivraisonGratuite: number }) {
  const sous_total = Math.round(prixLitre * litres);
  const gratuite = p.seuilLivraisonGratuite > 0 && litres >= p.seuilLivraisonGratuite;
  const frais_livraison = mode === 'LIVRAISON' && !gratuite ? p.fraisLivraison : 0;
  return { sous_total, frais_livraison, total: sous_total + frais_livraison };
}

r.get('/', async (_req, res) => {
  const t = today();
  const mois = t.slice(0, 7);
  const [parametres, maj, carburants, commandes, mouvements, stats] = await Promise.all([
    lire('energie'),
    majInfo('energie'),
    q(`SELECT code, nom, prix_litre, stock_litres::float stock_litres, seuil_alerte, actif, ordre, maj_le::text maj_le, maj_par
       FROM energie_carburants ORDER BY ordre, code`),
    q(`${SELECT_CMD} ORDER BY CASE c.statut WHEN 'NOUVELLE' THEN 0 WHEN 'CONFIRMEE' THEN 1 WHEN 'EN_LIVRAISON' THEN 2 WHEN 'PRETE' THEN 2 ELSE 3 END, c.id DESC LIMIT 200`),
    q(`SELECT m.id, m.date_mvt::text date_mvt, m.carburant_code, e.nom carburant_nom, m.type, m.litres::float litres,
              m.cout_unitaire, m.montant_total, m.fournisseur, m.reference, m.commande_id, m.note, m.auteur
       FROM energie_mouvements m JOIN energie_carburants e ON e.code = m.carburant_code
       ORDER BY m.date_mvt DESC, m.id DESC LIMIT 120`),
    one(`SELECT
          count(*) FILTER (WHERE statut IN ('NOUVELLE','CONFIRMEE','EN_LIVRAISON','PRETE'))::int actives,
          count(*) FILTER (WHERE statut = 'NOUVELLE')::int nouvelles,
          COALESCE(sum(litres) FILTER (WHERE statut = 'LIVREE' AND to_char(paye_le, 'YYYY-MM') = $1), 0)::float litres_mois,
          COALESCE(sum(total) FILTER (WHERE statut = 'LIVREE' AND to_char(paye_le, 'YYYY-MM') = $1), 0)::bigint ca_mois,
          count(*) FILTER (WHERE statut = 'LIVREE' AND to_char(paye_le, 'YYYY-MM') = $1)::int livrees_mois
         FROM commandes_energie`, [mois]),
  ]);
  const stockBas = carburants.filter((c) => c.actif && c.stock_litres <= c.seuil_alerte).length;
  res.json({
    today: t,
    parametres,
    maj,
    carburants,
    commandes,
    mouvements,
    resume: { ...stats, ca_mois: Number(stats.ca_mois), stock_bas: stockBas },
  });
});

/** Saisie directe d'une commande ou vente au comptoir par l'équipe (DRH, DAF, Secrétariat). */
r.post('/commandes', requireRole('DRH', 'DAF', 'SECRETARIAT'), async (req, res) => {
  const p = await lire('energie');
  const d = z.object({
    client_nom: z.string().trim().min(2, 'Indiquez le nom du client').max(120),
    client_tel: z.string().trim().max(30).optional().default(''),
    carburant_code: z.string().trim().min(2),
    litres: z.number().min(0.5, 'Indiquez une quantité valide').max(50000),
    mode: z.enum(['LIVRAISON', 'RETRAIT']),
    adresse: z.string().trim().max(250).optional().default(''),
    creneau: z.string().trim().max(80).optional().default(''),
    notes: z.string().trim().max(500).optional().default(''),
    livree_immediatement: z.boolean().optional().default(false),
    mode_paiement: z.enum(['ESPECES', 'MOBILE_MONEY', 'VIREMENT']).optional(),
  }).parse(req.body);

  if (d.mode === 'LIVRAISON' && !d.adresse) return res.status(400).json({ error: 'Indiquez l’adresse ou le quartier de livraison' });
  if (d.livree_immediatement && !d.mode_paiement) return res.status(400).json({ error: 'Indiquez le mode de paiement pour une vente immédiate' });

  const carb = await one('SELECT * FROM energie_carburants WHERE code = $1', [d.carburant_code]);
  if (!carb || !carb.actif) return res.status(400).json({ error: 'Carburant indisponible' });

  const tel = d.client_tel ? (normaliserTel(d.client_tel) ?? d.client_tel) : 'Comptoir';
  const clientRow = tel !== 'Comptoir' ? await one('SELECT id FROM clients WHERE telephone = $1', [tel]) : null;
  const { sous_total, frais_livraison, total } = calculerCommande(carb.prix_litre, d.litres, d.mode, p);
  const t = today();
  const qui = req.user.nom;

  if (d.livree_immediatement) {
    const cx = await pool.connect();
    try {
      await cx.query('BEGIN');
      const cur = (await cx.query('SELECT stock_litres::float stock_litres FROM energie_carburants WHERE code = $1 FOR UPDATE', [carb.code])).rows[0];
      if (cur.stock_litres < d.litres) {
        await cx.query('ROLLBACK');
        return res.status(409).json({ error: `Stock insuffisant en ${carb.nom} (${cur.stock_litres} L disponibles pour ${d.litres} L demandés)` });
      }
      const row = (await cx.query(`INSERT INTO commandes_energie
        (client_id, client_nom, client_tel, date_commande, carburant_code, carburant_nom, litres, prix_litre, sous_total, mode, frais_livraison, total, adresse, creneau, notes, statut, mode_paiement, paye_le, traite_par, maj_le)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,'LIVREE',$16,$4,$17,$4) RETURNING id`,
        [clientRow?.id ?? null, d.client_nom, tel, t, carb.code, carb.nom, d.litres, carb.prix_litre, sous_total, d.mode, frais_livraison, total, d.adresse || null, d.creneau || null, d.notes || null, d.mode_paiement, qui])).rows[0];
      await cx.query('UPDATE energie_carburants SET stock_litres = stock_litres - $2, maj_le = $3, maj_par = $4 WHERE code = $1', [carb.code, d.litres, t, qui]);
      await cx.query(`INSERT INTO energie_mouvements (date_mvt, carburant_code, type, litres, cout_unitaire, montant_total, commande_id, note, auteur)
        VALUES ($1,$2,'SORTIE_COMMANDE',$3,$4,$5,$6,$7,$8)`,
        [t, carb.code, -d.litres, carb.prix_litre, total, row.id, `Vente directe · ${d.client_nom}`, qui]);
      await cx.query('COMMIT');
      const ref = `STYFER-EN-${String(row.id).padStart(4, '0')}`;
      await journal('Énergie', `Vente comptoir ${ref} : ${d.litres} L de ${carb.nom} (${total.toLocaleString('fr-FR')} FCFA) · ${d.client_nom}`, qui);
      return res.status(201).json(await one(`${SELECT_CMD} WHERE c.id = $1`, [row.id]));
    } catch (e) {
      await cx.query('ROLLBACK').catch(() => {});
      throw e;
    } finally {
      cx.release();
    }
  }

  const row = await one(`INSERT INTO commandes_energie
    (client_id, client_nom, client_tel, date_commande, carburant_code, carburant_nom, litres, prix_litre, sous_total, mode, frais_livraison, total, adresse, creneau, notes, statut, traite_par, maj_le)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,'CONFIRMEE',$16,$4) RETURNING id`,
    [clientRow?.id ?? null, d.client_nom, tel, t, carb.code, carb.nom, d.litres, carb.prix_litre, sous_total, d.mode, frais_livraison, total, d.adresse || null, d.creneau || null, d.notes || null, qui]);
  const ref = `STYFER-EN-${String(row.id).padStart(4, '0')}`;
  await journal('Énergie', `Commande ${ref} enregistrée : ${d.litres} L de ${carb.nom} (${d.mode === 'LIVRAISON' ? 'livraison' : 'retrait'}) · ${d.client_nom}`, qui);
  res.status(201).json(await one(`${SELECT_CMD} WHERE c.id = $1`, [row.id]));
});

/** Actions sur une commande : confirmer, livrer, prete, terminer (encaissement + sortie stock), annuler. */
r.post('/commandes/:id/:action', requireRole('DRH', 'DAF', 'SECRETARIAT'), async (req, res) => {
  const c = await one(`${SELECT_CMD} WHERE c.id = $1`, [req.params.id]);
  if (!c) return res.status(404).json({ error: 'Commande introuvable' });
  const t = today();
  const qui = req.user.nom;
  const b = req.body ?? {};
  const refus = (m: string) => res.status(409).json({ error: m });

  switch (req.params.action) {
    case 'confirmer': {
      if (!['NOUVELLE', 'CONFIRMEE'].includes(c.statut)) return refus('Cette commande ne peut plus être confirmée');
      const x = z.object({ creneau: z.string().trim().max(80).optional(), message_staff: z.string().trim().max(500).optional() }).parse(b);
      await q(`UPDATE commandes_energie SET statut = 'CONFIRMEE', creneau = COALESCE(NULLIF($2, ''), creneau), message_staff = $3, traite_par = COALESCE(traite_par, $4), maj_le = $5 WHERE id = $1`,
        [c.id, x.creneau ?? '', x.message_staff || null, qui, t]);
      await journal('Énergie', `${c.ref} confirmée (${c.litres} L ${c.carburant_nom})`, qui);
      if (c.client_id) {
        await notifier({
          cle: `en-conf-${c.id}-${t}`, client_id: c.client_id, type: 'COMMANDE_CONFIRMEE', ref: c.ref, lien: '/energie',
          message: msg.energieConfirmee(c.client_nom, c.ref, c.carburant_nom, c.litres, c.total, c.mode, x.creneau || c.creneau, x.message_staff),
        });
      }
      break;
    }
    case 'livrer': {
      if (c.mode !== 'LIVRAISON') return refus('Cette commande est prévue en retrait sur place');
      if (!['NOUVELLE', 'CONFIRMEE'].includes(c.statut)) return refus('Impossible de lancer la livraison à cette étape');
      const livreur = z.string().trim().min(2, 'Indiquez le nom du livreur ou chauffeur').max(80).parse(b.livreur);
      await q(`UPDATE commandes_energie SET statut = 'EN_LIVRAISON', livreur = $2, traite_par = COALESCE(traite_par, $3), maj_le = $4 WHERE id = $1`, [c.id, livreur, qui, t]);
      await journal('Énergie', `${c.ref} en cours de livraison (livreur : ${livreur})`, qui);
      if (c.client_id) {
        await notifier({
          cle: `en-livr-${c.id}`, client_id: c.client_id, type: 'EN_LIVRAISON', ref: c.ref, lien: '/energie',
          message: msg.energieEnRoute(c.client_nom, c.ref, c.carburant_nom, c.litres, livreur),
        });
      }
      break;
    }
    case 'prete': {
      if (c.mode !== 'RETRAIT') return refus('Cette commande est prévue en livraison');
      if (!['NOUVELLE', 'CONFIRMEE'].includes(c.statut)) return refus('Action impossible à cette étape');
      await q(`UPDATE commandes_energie SET statut = 'PRETE', traite_par = COALESCE(traite_par, $2), maj_le = $3 WHERE id = $1`, [c.id, qui, t]);
      await journal('Énergie', `${c.ref} prête pour retrait en agence`, qui);
      if (c.client_id) {
        await notifier({
          cle: `en-prete-${c.id}`, client_id: c.client_id, type: 'PRETE_RETRAIT', ref: c.ref, lien: '/energie',
          message: msg.energiePrete(c.client_nom, c.ref, c.carburant_nom, c.litres, c.total),
        });
      }
      break;
    }
    case 'terminer': {
      if (['LIVREE', 'ANNULEE'].includes(c.statut)) return refus('Commande déjà close');
      const x = z.object({ mode_paiement: z.enum(['ESPECES', 'MOBILE_MONEY', 'VIREMENT']) }).parse(b);
      const cx = await pool.connect();
      try {
        await cx.query('BEGIN');
        const cur = (await cx.query('SELECT stock_litres::float stock_litres, nom FROM energie_carburants WHERE code = $1 FOR UPDATE', [c.carburant_code])).rows[0];
        if (cur.stock_litres < c.litres) {
          await cx.query('ROLLBACK');
          return res.status(409).json({ error: `Stock insuffisant en ${cur.nom} (${cur.stock_litres} L disponibles pour ${c.litres} L) : enregistrez d’abord un approvisionnement` });
        }
        await cx.query(`UPDATE commandes_energie SET statut = 'LIVREE', mode_paiement = $2, paye_le = $3, traite_par = $4, maj_le = $3 WHERE id = $1`,
          [c.id, x.mode_paiement, t, qui]);
        await cx.query('UPDATE energie_carburants SET stock_litres = stock_litres - $2, maj_le = $3, maj_par = $4 WHERE code = $1', [c.carburant_code, c.litres, t, qui]);
        await cx.query(`INSERT INTO energie_mouvements (date_mvt, carburant_code, type, litres, cout_unitaire, montant_total, commande_id, note, auteur)
          VALUES ($1,$2,'SORTIE_COMMANDE',$3,$4,$5,$6,$7,$8)`,
          [t, c.carburant_code, -c.litres, c.prix_litre, c.total, c.id, `${c.ref} · ${c.client_nom}`, qui]);
        await cx.query('COMMIT');
      } catch (e) {
        await cx.query('ROLLBACK').catch(() => {});
        throw e;
      } finally {
        cx.release();
      }
      await journal('Énergie', `${c.ref} livrée et encaissée (${c.litres} L ${c.carburant_nom} · ${c.total.toLocaleString('fr-FR')} FCFA, ${x.mode_paiement})`, qui);
      break;
    }
    case 'annuler': {
      if (['LIVREE', 'ANNULEE'].includes(c.statut)) return refus('Commande déjà close');
      const motif = z.string().trim().min(4, 'Expliquez le motif de l’annulation').max(300).parse(b.motif);
      await q(`UPDATE commandes_energie SET statut = 'ANNULEE', annule_par = 'STYFER', motif_annulation = $2, maj_le = $3 WHERE id = $1`, [c.id, motif, t]);
      await journal('Énergie', `${c.ref} annulée : ${motif}`, qui);
      if (c.client_id) {
        await notifier({
          cle: `en-annul-${c.id}`, client_id: c.client_id, type: 'ANNULATION', ref: c.ref, lien: '/energie',
          message: msg.energieAnnulee(c.client_nom, c.ref, motif),
        });
      }
      break;
    }
    default:
      return res.status(404).json({ error: 'Action inconnue' });
  }
  res.json(await one(`${SELECT_CMD} WHERE c.id = $1`, [c.id]));
});

/** Mouvements de stock : ENTREE (approvisionnement), SORTIE_INTERNE (flotte/groupe), AJUSTEMENT (inventaire). */
r.post('/mouvements', requireRole('DRH', 'DAF', 'SECRETARIAT'), async (req, res) => {
  const d = z.object({
    carburant_code: z.string().trim().min(2),
    type: z.enum(['ENTREE', 'SORTIE_INTERNE', 'AJUSTEMENT']),
    litres: z.number().min(0, 'Quantité invalide').max(500000),
    cout_unitaire: z.number().int().min(0).max(100000).nullable().optional(),
    fournisseur: z.string().trim().max(120).optional().default(''),
    reference: z.string().trim().max(80).optional().default(''),
    note: z.string().trim().max(300).optional().default(''),
  }).parse(req.body);

  if (d.type !== 'AJUSTEMENT' && d.litres <= 0) return res.status(400).json({ error: 'Indiquez un nombre de litres supérieur à 0' });
  if (d.type === 'AJUSTEMENT' && d.note.length < 4) return res.status(400).json({ error: 'Indiquez le motif de l’ajustement d’inventaire' });

  const t = today();
  const qui = req.user.nom;
  const cx = await pool.connect();
  try {
    await cx.query('BEGIN');
    const cur = (await cx.query('SELECT code, nom, stock_litres::float stock_litres FROM energie_carburants WHERE code = $1 FOR UPDATE', [d.carburant_code])).rows[0];
    if (!cur) { await cx.query('ROLLBACK'); return res.status(404).json({ error: 'Carburant introuvable' }); }

    let delta = 0;
    let nouveau = cur.stock_litres;
    if (d.type === 'ENTREE') { delta = d.litres; nouveau = cur.stock_litres + d.litres; }
    else if (d.type === 'SORTIE_INTERNE') {
      if (cur.stock_litres < d.litres) {
        await cx.query('ROLLBACK');
        return res.status(409).json({ error: `Stock insuffisant (${cur.stock_litres} L disponibles)` });
      }
      delta = -d.litres; nouveau = cur.stock_litres - d.litres;
    } else {
      delta = Math.round((d.litres - cur.stock_litres) * 10) / 10;
      nouveau = d.litres;
    }

    const montant = d.type === 'ENTREE' && d.cout_unitaire ? Math.round(d.litres * d.cout_unitaire) : null;
    await cx.query('UPDATE energie_carburants SET stock_litres = $2, maj_le = $3, maj_par = $4 WHERE code = $1', [cur.code, nouveau, t, qui]);
    const mvt = (await cx.query(`INSERT INTO energie_mouvements (date_mvt, carburant_code, type, litres, cout_unitaire, montant_total, fournisseur, reference, note, auteur)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`,
      [t, cur.code, d.type, delta, d.cout_unitaire ?? null, montant, d.fournisseur || null, d.reference || null, d.note || null, qui])).rows[0];
    await cx.query('COMMIT');

    const lib = d.type === 'ENTREE' ? `Approvisionnement ${cur.nom} : +${d.litres} L${d.fournisseur ? ` (${d.fournisseur})` : ''}`
      : d.type === 'SORTIE_INTERNE' ? `Sortie interne ${cur.nom} : -${d.litres} L`
      : `Ajustement stock ${cur.nom} : ${cur.stock_litres} L → ${nouveau} L (${d.note})`;
    await journal('Énergie', lib, qui);
    res.status(201).json({ id: mvt.id, stock_litres: nouveau });
  } catch (e) {
    await cx.query('ROLLBACK').catch(() => {});
    throw e;
  } finally {
    cx.release();
  }
});

/** Modification d'un tarif ou seuil d'alerte d'un carburant (DAF ou DRH). */
r.put('/carburants/:code', requireRole('DAF', 'DRH'), async (req, res) => {
  const cur = await one('SELECT * FROM energie_carburants WHERE code = $1', [req.params.code]);
  if (!cur) return res.status(404).json({ error: 'Carburant introuvable' });
  const d = z.object({
    nom: z.string().trim().min(2, 'Nom trop court').max(60),
    prix_litre: z.number().int().min(1, 'Indiquez un prix au litre valide').max(100000),
    seuil_alerte: z.number().int().min(0).max(100000),
    actif: z.boolean(),
  }).parse(req.body);
  const t = today();
  const qui = req.user.nom;
  await q('UPDATE energie_carburants SET nom = $2, prix_litre = $3, seuil_alerte = $4, actif = $5, maj_le = $6, maj_par = $7 WHERE code = $1',
    [cur.code, d.nom, d.prix_litre, d.seuil_alerte, d.actif, t, qui]);
  await journal('Énergie', `Tarif ${d.nom} mis à jour : ${d.prix_litre.toLocaleString('fr-FR')} FCFA/L${d.actif ? '' : ' (désactivé)'}`, qui);
  res.json(await one('SELECT code, nom, prix_litre, stock_litres::float stock_litres, seuil_alerte, actif, ordre, maj_le::text maj_le, maj_par FROM energie_carburants WHERE code = $1', [cur.code]));
});

/** Réglages de livraison et limites de commande (DAF ou DRH). */
r.put('/parametres', requireRole('DAF', 'DRH'), async (req, res) => {
  const p = energieSchema.parse(req.body);
  await ecrireParam('energie', p, req.user.nom, `Paramètres STYFER Énergie mis à jour (livraison ${p.fraisLivraison.toLocaleString('fr-FR')} FCFA, offerte dès ${p.seuilLivraisonGratuite} L)`);
  res.json({ parametres: p, maj: await majInfo('energie') });
});

export default r;
