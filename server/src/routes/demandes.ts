/**
 * Demandes internes (guide missions RH 3.7 : circuit général et fiche de demande interne).
 * Demande écrite → analyse RH → avis finances/logistique si la demande a un coût → décision de
 * l'autorité habilitée → exécution, notification et archivage. Chaque étape est datée et tracée.
 */
import { Router } from 'express';
import { z } from 'zod';
import { requireRole } from '../auth.js';
import { journal, one, q, today } from '../db.js';

const r = Router();
export const CATEGORIES = ['ATTESTATION', 'MATERIEL', 'AVANCE', 'HORAIRES', 'MUTATION', 'FORMATION', 'AUTRE'] as const;
/** Catégories qui engagent une dépense : avis finances obligatoire, même sans montant saisi. */
const FINANCIERES = ['MATERIEL', 'AVANCE', 'FORMATION'];
const SERVICES = ['DIRECTION', 'IMMOBILIER', 'AUTO', 'ENERGIE', 'SERVICE'] as const;
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const SELECT = `SELECT d.*, 'STYFER-RH-DI-' || lpad(d.id::text, 4, '0') AS ref, d.date_demande::text date_demande, d.analyse_le::text analyse_le,
                       d.avis_daf_le::text avis_daf_le, d.decide_le::text decide_le, d.notifie_le::text notifie_le,
                       p.nom, p.prenom, p.branche, p.fonction
                FROM demandes_internes d LEFT JOIN personnes p ON p.id = d.personne_id`;
const charger = (id: unknown) => one(`${SELECT} WHERE d.id = $1`, [id]);

r.get('/', async (_req, res) => {
  res.json({ today: today(), demandes: await q(`${SELECT} ORDER BY (d.statut = 'CLOSE'), d.date_demande DESC, d.id DESC`) });
});

/** Saisie de la demande écrite (au nom du service demandeur). */
r.post('/', requireRole('DRH', 'SECRETARIAT'), async (req, res) => {
  const d = z.object({
    service: z.enum(SERVICES), demandeur: z.string().trim().min(3).max(150), personne_id: z.number().int().nullable().optional(),
    categorie: z.enum(CATEGORIES), objet: z.string().trim().min(5).max(200), motif: z.string().trim().min(10).max(4000),
    pieces: z.string().trim().max(1000).optional().nullable(), cout: z.number().min(0).max(1e9).nullable().optional(),
  }).parse(req.body);
  if (d.personne_id && !(await one("SELECT 1 FROM personnes WHERE id = $1 AND situation <> 'Sorti'", [d.personne_id]))) return res.status(409).json({ error: 'Personne concernée introuvable ou sortie' });
  const row = await one(`INSERT INTO demandes_internes (date_demande, service, demandeur, personne_id, categorie, objet, motif, pieces, cout, saisi_par)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id, 'STYFER-RH-DI-' || lpad(id::text, 4, '0') AS ref`,
    [today(), d.service, d.demandeur, d.personne_id ?? null, d.categorie, d.objet, d.motif, d.pieces || null, d.cout || null, req.user.nom]);
  await journal('Demandes', `Demande interne enregistrée : ${row.ref} · ${d.objet}`, req.user.nom);
  res.status(201).json(row);
});

r.post('/:id/:action', async (req, res) => {
  const d = await charger(req.params.id);
  if (!d) return res.status(404).json({ error: 'Demande introuvable' });
  const t = today(); const b = req.body ?? {}; const role = req.user.role;
  const refus = (msg: string, code = 409) => res.status(code).json({ error: msg });
  const seul = (...roles: string[]) => !roles.includes(role) && refus('Action non autorisée pour votre rôle', 403);

  switch (req.params.action) {
    case 'analyser': {
      if (seul('DRH')) return;
      if (d.statut !== 'SOUMISE') return refus('Demande déjà analysée');
      const avis = z.string().trim().min(10, 'Rédigez l\u2019avis RH').max(4000).parse(b.avis_rh);
      const cout = z.number().min(0).max(1e9).nullable().optional().parse(b.cout);
      const montant = cout ?? (d.cout === null ? null : Number(d.cout));
      const financier = (montant ?? 0) > 0 || FINANCIERES.includes(d.categorie);
      if (FINANCIERES.includes(d.categorie) && !montant) return refus('Chiffrez le coût de la demande : il sera soumis à l\u2019avis Finances');
      await q(`UPDATE demandes_internes SET statut = $2, avis_rh = $3, cout = $4, analyse_par = $5, analyse_le = $6 WHERE id = $1`,
        [d.id, financier ? 'AVIS_DAF' : 'A_DECIDER', avis, montant || null, req.user.nom, t]);
      await journal('Demandes', `${d.ref} analysée${financier ? ' · transmise pour avis Finances' : ''}`, req.user.nom);
      break;
    }
    case 'avis': {
      if (seul('DAF')) return;
      if (d.statut !== 'AVIS_DAF') return refus('Aucun avis attendu sur cette demande');
      const x = z.object({ avis: z.enum(['FAVORABLE', 'DEFAVORABLE']), motif: z.string().trim().max(2000).optional().nullable() }).parse(b);
      if (x.avis === 'DEFAVORABLE' && !x.motif?.trim()) return refus('Motivez l\u2019avis défavorable', 400);
      await q(`UPDATE demandes_internes SET statut = 'A_DECIDER', avis_daf = $2, avis_daf_motif = $3, avis_daf_le = $4 WHERE id = $1`, [d.id, x.avis, x.motif || null, t]);
      await journal('Demandes', `${d.ref} : avis Finances ${x.avis === 'FAVORABLE' ? 'favorable' : 'défavorable'}`, req.user.nom);
      break;
    }
    case 'decider': {
      if (seul('DRH')) return;
      if (d.statut !== 'A_DECIDER') return refus('La demande n\u2019est pas prête pour la décision');
      const x = z.object({ decision: z.enum(['ACCORDEE', 'REFUSEE']), autorite: z.string().trim().min(3).max(200), motif: z.string().trim().max(2000).optional().nullable(),
        concertation: z.string().trim().max(2000).optional().nullable(), decide_le: date }).parse(b);
      if (x.decide_le < d.analyse_le || x.decide_le > t) return refus('Date de décision incohérente', 400);
      if (x.decision === 'REFUSEE' && !x.motif?.trim()) return refus('Motivez le refus', 400);
      // Désaccord entre directeurs : la concertation doit être tracée avant d'accorder (règle 3.7 C)
      if (x.decision === 'ACCORDEE' && d.avis_daf === 'DEFAVORABLE' && !x.concertation?.trim()) return refus('Avis Finances défavorable : consignez la concertation entre directeurs avant d\u2019accorder');
      await q(`UPDATE demandes_internes SET statut = $2, decision = $2, autorite = $3, decision_motif = $4, concertation = $5, decide_le = $6 WHERE id = $1`,
        [d.id, x.decision, x.autorite, x.motif || null, x.concertation || null, x.decide_le]);
      await journal('Demandes', `${d.ref} ${x.decision === 'ACCORDEE' ? 'accordée' : 'refusée'} par ${x.autorite}`, req.user.nom);
      break;
    }
    case 'cloturer': {
      if (seul('DRH', 'SECRETARIAT')) return;
      if (!['ACCORDEE', 'REFUSEE'].includes(d.statut)) return refus('La décision n\u2019est pas encore rendue');
      const x = z.object({ execution: z.string().trim().max(2000).optional().nullable(), notifie_le: date }).parse(b);
      if (d.statut === 'ACCORDEE' && !x.execution?.trim()) return refus('Décrivez la mise en œuvre (document préparé, matériel remis…)', 400);
      if (x.notifie_le < d.decide_le || x.notifie_le > t) return refus('Date de notification incohérente', 400);
      await q(`UPDATE demandes_internes SET statut = 'CLOSE', execution = $2, notifie_le = $3, archive_par = $4 WHERE id = $1`, [d.id, x.execution || null, x.notifie_le, req.user.nom]);
      await journal('Demandes', `${d.ref} notifiée et archivée`, req.user.nom);
      break;
    }
    default: return refus('Action inconnue', 404);
  }
  res.json(await charger(req.params.id));
});

export default r;
