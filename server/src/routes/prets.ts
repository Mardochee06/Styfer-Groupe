/**
 * STYFER Finance côté équipe : dossiers de prêt des clients.
 * DEMANDE → ETUDE (rendez-vous d'étude en agence) → A_DECIDER (pièces vérifiées, avis d'étude)
 * → ACCORDE (décision du DG Finances, rendez-vous de signature) | REFUSE
 * → EN_COURS (contrat signé et fonds décaissés en agence : échéancier créé) → SOLDE.
 * Aucune signature ni aucun décaissement en ligne : tout se fait en agence.
 */
import { Router } from 'express';
import { z } from 'zod';
import { journal, one, q, today } from '../db.js';
import { PIECES_PRET, echeancier, mensualite } from '../finance.js';
import { ecrire, lire, majInfo, pretSchema } from '../parametres.js';
import { requireRole } from '../auth.js';
import { SELECT_PRET, echeancesDe } from './espace.js';
import { msg, notifier } from '../notifications.js';

const r = Router();
const SELECT = `${SELECT_PRET}, c.id client_id, c.nom client_nom, c.telephone client_tel FROM prets p JOIN clients c ON c.id = p.client_id`;
const jour = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date invalide');
const heure = z.string().regex(/^\d{2}:\d{2}$/, 'Heure invalide');

r.get('/', async (_req, res) => {
  const prets = await q(`${SELECT} ORDER BY CASE p.statut WHEN 'A_DECIDER' THEN 0 WHEN 'DEMANDE' THEN 1 WHEN 'ETUDE' THEN 2 WHEN 'ACCORDE' THEN 3 WHEN 'EN_COURS' THEN 4 ELSE 5 END, p.id DESC`);
  const ech = await echeancesDe(prets.map((p) => p.id));
  res.json({ today: today(), parametres: await lire('pret'), parametresMaj: await majInfo('pret'), prets: prets.map((p) => ({ ...p, echeances: ech.filter((e) => e.pret_id === p.id) })) });
});

/** Conditions des prêts (taux, frais, montants, durées) : réglées par le DG Finances, appliquées aux nouvelles demandes. */
r.put('/parametres', requireRole('DAF'), async (req, res) => {
  const p = pretSchema.parse(req.body);
  p.durees = [...new Set(p.durees)].sort((a, b) => a - b);
  await ecrire('pret', p, req.user.nom, `Conditions des prêts mises à jour : ${(p.tauxMensuel * 100).toLocaleString('fr-FR')} %/mois, frais ${(p.fraisDossier * 100).toLocaleString('fr-FR')} %, ${p.min.toLocaleString('fr-FR')} à ${p.max.toLocaleString('fr-FR')} FCFA`);
  res.json(p);
});

r.post('/:id/:action', async (req, res) => {
  const p = await one(`${SELECT} WHERE p.id = $1`, [req.params.id]);
  if (!p) return res.status(404).json({ error: 'Dossier introuvable' });
  const t = today(); const b = req.body ?? {}; const qui = req.user.nom; const role = req.user.role;
  const refus = (m: string, code = 409) => res.status(code).json({ error: m });
  const seul = (...roles: string[]) => !roles.includes(role) && refus(`Action réservée : ${roles.join(' / ')}`, 403);

  switch (req.params.action) {
    case 'etude': { // fixer (ou déplacer) le rendez-vous d'étude du dossier en agence
      if (seul('DRH', 'SECRETARIAT', 'DAF')) return;
      if (!['DEMANDE', 'ETUDE'].includes(p.statut)) return refus('Dossier déjà étudié');
      const x = z.object({ rdv_le: jour, rdv_heure: heure }).parse(b);
      if (x.rdv_le < t) return refus('Le rendez-vous ne peut pas être dans le passé');
      await q(`UPDATE prets SET statut = 'ETUDE', suivi_par = COALESCE(suivi_par, $2), rdv_le = $3, rdv_heure = $4, maj_le = $5 WHERE id = $1`, [p.id, qui, x.rdv_le, x.rdv_heure, t]);
      await journal('Finance', `${p.ref} : rendez-vous d'étude le ${x.rdv_le.split('-').reverse().join('/')} à ${x.rdv_heure}`, qui);
      await notifier({ cle: `etude-${p.id}-${x.rdv_le}-${x.rdv_heure}`, client_id: p.client_id, type: 'RDV_CONFIRME', ref: p.ref, lien: '/prets', message: msg.rdvEtude(p.client_nom, p.ref, x.rdv_le, x.rdv_heure) });
      break;
    }
    case 'pieces': { // cocher les pièces vues en original au rendez-vous
      if (seul('DRH', 'SECRETARIAT', 'DAF')) return;
      if (!['DEMANDE', 'ETUDE'].includes(p.statut)) return refus('Dossier déjà transmis');
      const x = z.record(z.enum(PIECES_PRET), z.boolean()).parse(b.pieces);
      await q('UPDATE prets SET pieces = $2, maj_le = $3 WHERE id = $1', [p.id, { ...p.pieces, ...x }, t]);
      break;
    }
    case 'transmettre': { // dossier complet : avis d'étude, transmis au DG Finances
      if (seul('DRH', 'SECRETARIAT', 'DAF')) return;
      if (p.statut !== 'ETUDE') return refus('Fixez d’abord le rendez-vous d’étude');
      if (PIECES_PRET.some((k) => !p.pieces?.[k])) return refus('Toutes les pièces doivent être vérifiées en original');
      const avis = z.string().trim().min(10, 'Rédigez l’avis d’étude (capacité de remboursement, garanties)').max(2000).parse(b.avis_etude);
      await q(`UPDATE prets SET statut = 'A_DECIDER', avis_etude = $2, maj_le = $3 WHERE id = $1`, [p.id, avis, t]);
      await journal('Finance', `${p.ref} transmis pour décision`, qui);
      break;
    }
    case 'decider': { // décision du DG Finances & Logistique ; montant et durée ajustables
      if (seul('DAF')) return;
      if (p.statut !== 'A_DECIDER') return refus('Le dossier n’est pas en attente de décision');
      const x = z.object({
        decision: z.enum(['ACCORDE', 'REFUSE']), motif: z.string().trim().max(1000).optional(),
        montant: z.number().int().min(1).max(1e10).optional(), duree: z.number().int().min(1).max(120).optional(),
        rdv_le: jour.optional(), rdv_heure: heure.optional(),
      }).parse(b);
      if (x.decision === 'REFUSE') {
        if (!x.motif || x.motif.length < 5) return refus('Indiquez le motif du refus (communiqué au client)');
        await q(`UPDATE prets SET statut = 'REFUSE', motif = $2, decide_par = $3, decide_le = $4, maj_le = $4 WHERE id = $1`, [p.id, x.motif, qui, t]);
        await journal('Finance', `${p.ref} refusé`, qui);
        await notifier({ cle: `refus-${p.id}`, client_id: p.client_id, type: 'PRET_REFUSE', ref: p.ref, lien: '/prets', message: msg.pretRefuse(p.client_nom, p.ref, x.motif) });
        break;
      }
      if (!x.rdv_le || !x.rdv_heure) return refus('Fixez le rendez-vous de signature en agence');
      if (x.rdv_le < t) return refus('Le rendez-vous ne peut pas être dans le passé');
      const montant = x.montant ?? p.montant; const duree = x.duree ?? p.duree;
      await q(`UPDATE prets SET statut = 'ACCORDE', montant = $2, duree = $3, mensualite = $4, frais_dossier = $5, motif = $6, decide_par = $7, decide_le = $8,
        rdv_le = $9, rdv_heure = $10, maj_le = $8 WHERE id = $1`,
        [p.id, montant, duree, mensualite(montant, duree, Number(p.taux_mensuel)), Math.round(p.frais_dossier * montant / p.montant), x.motif || null, qui, t, x.rdv_le, x.rdv_heure]);
      await journal('Finance', `${p.ref} accordé : ${montant.toLocaleString('fr-FR')} FCFA sur ${duree} mois`, qui);
      await notifier({ cle: `accord-${p.id}`, client_id: p.client_id, type: 'PRET_ACCORDE', ref: p.ref, lien: '/prets', message: msg.pretAccorde(p.client_nom, p.ref, montant, duree, mensualite(montant, duree, Number(p.taux_mensuel)), x.rdv_le, x.rdv_heure) });
      break;
    }
    case 'signer': { // signature du contrat et décaissement, en agence, le jour même
      if (seul('DRH', 'SECRETARIAT', 'DAF')) return;
      if (p.statut !== 'ACCORDE') return refus('Le prêt doit être accordé');
      const mode = z.enum(['ESPECES', 'VIREMENT', 'MOBILE_MONEY']).parse(b.mode);
      const lignes = echeancier(p.montant, p.duree, Number(p.taux_mensuel), t);
      await q(`UPDATE prets SET statut = 'EN_COURS', signe_le = $2, decaisse_mode = $3, maj_le = $2 WHERE id = $1`, [p.id, t, mode]);
      for (const l of lignes) await q('INSERT INTO echeances_pret (pret_id, numero, date_echeance, montant, capital, interets) VALUES ($1,$2,$3,$4,$5,$6)', [p.id, l.numero, l.date, l.montant, l.capital, l.interets]);
      await journal('Finance', `${p.ref} signé et décaissé en agence (${p.montant.toLocaleString('fr-FR')} FCFA)`, qui);
      await notifier({ cle: `signe-${p.id}`, client_id: p.client_id, type: 'PRET_SIGNE', ref: p.ref, lien: '/prets', message: msg.pretSigne(p.client_nom, p.ref, p.montant, lignes[0].date, lignes[0].montant) });
      break;
    }
    case 'encaisser': { // remboursement reçu en agence (ou Mobile Money vers le compte STYFER)
      if (seul('SECRETARIAT', 'DAF')) return;
      if (p.statut !== 'EN_COURS') return refus('Prêt non en cours');
      const mode = z.enum(['ESPECES', 'MOBILE_MONEY', 'VIREMENT']).parse(b.mode);
      const e = await one('SELECT id, numero, montant FROM echeances_pret WHERE pret_id = $1 AND paye_le IS NULL ORDER BY numero LIMIT 1', [p.id]);
      if (!e) return refus('Toutes les échéances sont réglées');
      await q('UPDATE echeances_pret SET paye_le = $2, mode = $3, encaisse_par = $4 WHERE id = $1', [e.id, t, mode, qui]);
      const reste = await one('SELECT count(*)::int n FROM echeances_pret WHERE pret_id = $1 AND paye_le IS NULL', [p.id]);
      if (!reste.n) await q(`UPDATE prets SET statut = 'SOLDE', maj_le = $2 WHERE id = $1`, [p.id, t]);
      await journal('Finance', `${p.ref} : échéance ${e.numero}/${p.duree} encaissée (${e.montant.toLocaleString('fr-FR')} FCFA)${reste.n ? '' : ' · prêt soldé'}`, qui);
      break;
    }
    case 'annuler': {
      if (seul('DRH', 'SECRETARIAT', 'DAF')) return;
      if (!['DEMANDE', 'ETUDE', 'A_DECIDER', 'ACCORDE'].includes(p.statut)) return refus('Dossier clos ou déjà décaissé');
      const motif = z.string().trim().min(5, 'Indiquez le motif (communiqué au client)').max(500).parse(b.motif);
      await q(`UPDATE prets SET statut = 'ANNULE', annule_par = 'STYFER', motif = $2, maj_le = $3 WHERE id = $1`, [p.id, motif, t]);
      await journal('Finance', `${p.ref} annulé : ${motif}`, qui);
      await notifier({ cle: `annul-fin-${p.id}`, client_id: p.client_id, type: 'ANNULATION', ref: p.ref, lien: '/prets', message: msg.annulationDemande(p.client_nom, p.ref, motif) });
      break;
    }
    default: return refus('Action inconnue', 404);
  }
  const maj = await one(`${SELECT} WHERE p.id = $1`, [p.id]);
  res.json({ ...maj, echeances: await echeancesDe([p.id]) });
});

export default r;
