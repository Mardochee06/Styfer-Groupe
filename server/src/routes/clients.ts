/**
 * Demandes clients reçues par l'équipe STYFER (espace client, étape 2), classées par branche.
 * NOUVELLE → EN_COURS (un conseiller la prend) → CONFIRMEE (rendez-vous en agence, montant) → TERMINEE ; ANNULEE à tout moment.
 */
import { Router } from 'express';
import { z } from 'zod';
import { requireRole } from '../auth.js';
import { journal, one, q, today } from '../db.js';
import { msg, notifier } from '../notifications.js';

const r = Router();
const SELECT = `SELECT d.id, 'STYFER-CL-' || lpad(d.id::text, 5, '0') AS ref, d.date_demande::text date_demande, d.branche, d.type, d.objet, d.details,
  d.montant_estime, d.date_souhaitee::text date_souhaitee, d.statut, d.pris_par, d.rdv_le::text rdv_le, d.rdv_heure, d.montant_confirme, d.message_staff,
  d.annule_par, d.motif_annulation, d.paye_le::text paye_le, d.paiement_operateur, d.paiement_ref, d.maj_le::text maj_le,
  c.id client_id, c.nom client_nom, c.telephone client_tel, c.essais_echoues >= 5 AS client_bloque
  FROM demandes_clients d JOIN clients c ON c.id = d.client_id`;

r.get('/', async (_req, res) => {
  res.json({
    today: today(),
    demandes: await q(`${SELECT} ORDER BY CASE d.statut WHEN 'NOUVELLE' THEN 0 WHEN 'EN_COURS' THEN 1 WHEN 'CONFIRMEE' THEN 2 ELSE 3 END, d.id DESC`),
    clients: (await one('SELECT count(*)::int n FROM clients')).n,
  });
});

r.post('/demandes/:id/:action', requireRole('DRH', 'SECRETARIAT'), async (req, res) => {
  const d = await one(`${SELECT} WHERE d.id = $1`, [req.params.id]);
  if (!d) return res.status(404).json({ error: 'Demande introuvable' });
  const t = today(); const b = req.body ?? {}; const qui = req.user.nom;
  const refus = (m: string) => res.status(409).json({ error: m });
  switch (req.params.action) {
    case 'prendre':
      if (d.statut !== 'NOUVELLE') return refus('Demande déjà prise en charge');
      await q(`UPDATE demandes_clients SET statut = 'EN_COURS', pris_par = $2, maj_le = $3 WHERE id = $1`, [d.id, qui, t]);
      await journal('Clients', `${d.ref} prise en charge`, qui);
      break;
    case 'confirmer': {
      if (!['NOUVELLE', 'EN_COURS', 'CONFIRMEE'].includes(d.statut)) return refus('Demande close');
      const x = z.object({
        rdv_le: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Fixez la date du rendez-vous'), rdv_heure: z.string().regex(/^\d{2}:\d{2}$/, 'Indiquez l’heure'),
        montant_confirme: z.number().int().min(0).max(1e10).nullable().optional(), message_staff: z.string().trim().min(5, 'Écrivez un message au client').max(1000),
      }).parse(b);
      if (x.rdv_le < t) return refus('Le rendez-vous ne peut pas être dans le passé');
      if (d.branche === 'ONLINE' && !x.montant_confirme) return refus('Indiquez le montant à régler pour une commande Online');
      if (d.paye_le && x.montant_confirme !== d.montant_confirme) return refus('Commande déjà payée : le montant ne peut plus changer');
      await q(`UPDATE demandes_clients SET statut = 'CONFIRMEE', pris_par = COALESCE(pris_par, $2), rdv_le = $3, rdv_heure = $4, montant_confirme = $5, message_staff = $6, maj_le = $7 WHERE id = $1`,
        [d.id, qui, x.rdv_le, x.rdv_heure, x.montant_confirme ?? null, x.message_staff, t]);
      await journal('Clients', `${d.ref} confirmée : rendez-vous le ${x.rdv_le.split('-').reverse().join('/')} à ${x.rdv_heure}`, qui);
      await notifier({ cle: `conf-cl-${d.id}-${x.rdv_le}-${x.rdv_heure}`, client_id: d.client_id, type: 'RDV_CONFIRME', ref: d.ref, lien: '/clients', message: msg.rdvDemande(d.client_nom, d.ref, d.objet, x.rdv_le, x.rdv_heure, x.message_staff) });
      break;
    }
    case 'terminer':
      if (d.statut !== 'CONFIRMEE') return refus('Confirmez d’abord la demande');
      if (d.branche === 'ONLINE' && !d.paye_le) return refus('Commande Online non payée');
      await q(`UPDATE demandes_clients SET statut = 'TERMINEE', maj_le = $2 WHERE id = $1`, [d.id, t]);
      await journal('Clients', `${d.ref} terminée`, qui);
      break;
    case 'annuler': {
      if (['TERMINEE', 'ANNULEE'].includes(d.statut)) return refus('Demande déjà close');
      const motif = z.string().trim().min(5, 'Expliquez le motif au client').max(300).parse(b.motif);
      await q(`UPDATE demandes_clients SET statut = 'ANNULEE', annule_par = 'STYFER', motif_annulation = $2, maj_le = $3 WHERE id = $1`, [d.id, motif, t]);
      await journal('Clients', `${d.ref} annulée par STYFER : ${motif}`, qui);
      await notifier({ cle: `annul-cl-${d.id}`, client_id: d.client_id, type: 'ANNULATION', ref: d.ref, lien: '/clients', message: msg.annulationDemande(d.client_nom, d.ref, motif) });
      break;
    }
    case 'debloquer':
      await q('UPDATE clients SET essais_echoues = 0 WHERE id = $1', [d.client_id]);
      await journal('Clients', `Compte client débloqué : ${d.client_nom}`, qui);
      break;
    default: return res.status(404).json({ error: 'Action inconnue' });
  }
  res.json(await one(`${SELECT} WHERE d.id = $1`, [d.id]));
});

export default r;
