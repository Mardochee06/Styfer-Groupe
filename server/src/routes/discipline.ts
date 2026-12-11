/**
 * Traitement d'une difficulté ou d'un manquement (guide missions RH 3.9, partie C).
 * La Direction RH instruit le dossier mais ne prononce pas la sanction : elle transmet à l'autorité
 * compétente, puis consigne la décision et sa notification. Aucune sanction automatique.
 * Dossier confidentiel : consultation réservée à la Direction RH ; le Secrétariat peut signaler des faits.
 */
import { Router } from 'express';
import { z } from 'zod';
import { requireRole } from '../auth.js';
import { journal, one, q, today } from '../db.js';

const r = Router();
export const NATURES = ['RETARDS', 'ABSENCE', 'COMPORTEMENT', 'NEGLIGENCE', 'SECURITE', 'AUTRE'] as const;
export const VERIFS = ['reglement', 'contrat', 'procedures', 'antecedents', 'proportionnalite'] as const;
export const DECISIONS = ['SANS_SUITE', 'RAPPEL', 'AVERTISSEMENT', 'BLAME', 'MISE_A_PIED', 'LICENCIEMENT'] as const;
const LIB: Record<string, string> = { SANS_SUITE: 'Classement sans suite', RAPPEL: "Rappel à l'ordre", AVERTISSEMENT: 'Avertissement', BLAME: 'Blâme', MISE_A_PIED: 'Mise à pied', LICENCIEMENT: 'Licenciement' };
/** Délai minimal laissé à la personne pour s'expliquer (jours). */
export const DELAI_MIN = 2;
const plus = (d: string, n: number) => new Date(Date.parse(d) + n * 86400000).toISOString().slice(0, 10);
const jj = (d: string) => d.split('-').reverse().join('/');
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const DATES = `d.date_faits::text date_faits, d.demande_le::text demande_le, d.date_limite::text date_limite, d.explications_le::text explications_le,
               d.transmis_le::text transmis_le, d.decide_le::text decide_le, d.notifie_le::text notifie_le`;
const SELECT = `SELECT d.*, ${DATES}, p.nom, p.prenom, p.sexe, p.branche, p.fonction, p.ref, p.statut statut_personne
                FROM procedures_disciplinaires d JOIN personnes p ON p.id = d.personne_id`;

r.get('/', requireRole('DRH'), async (_req, res) => {
  res.json({ today: today(), procedures: await q(`${SELECT} ORDER BY (d.statut = 'CLOSE'), d.date_faits DESC, d.id DESC`) });
});

r.get('/personne/:id', requireRole('DRH'), async (req, res) => {
  res.json({ today: today(), procedures: await q(`${SELECT} WHERE d.personne_id = $1 ORDER BY d.date_faits DESC`, [req.params.id]) });
});

/** Ouverture : faits précis, datés, vérifiables, sans conclusion. */
r.post('/', requireRole('DRH', 'SECRETARIAT'), async (req, res) => {
  const d = z.object({
    personne_id: z.number().int(), nature: z.enum(NATURES), date_faits: date, lieu: z.string().trim().max(200).optional().nullable(),
    faits: z.string().trim().min(20, 'Décrivez les faits précisément (20 caractères au moins)').max(4000), elements: z.string().trim().max(2000).optional().nullable(),
  }).parse(req.body);
  if (d.date_faits > today()) return res.status(400).json({ error: 'Les faits ne peuvent pas être postérieurs à aujourd\u2019hui' });
  const p = await one('SELECT nom, prenom, situation FROM personnes WHERE id = $1', [d.personne_id]);
  if (!p || p.situation === 'Sorti') return res.status(409).json({ error: 'Personne introuvable ou sortie des effectifs' });
  const row = await one(`INSERT INTO procedures_disciplinaires (personne_id, nature, date_faits, lieu, faits, elements, signale_par) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
    [d.personne_id, d.nature, d.date_faits, d.lieu || null, d.faits, d.elements || null, req.user.nom]);
  await journal('Discipline', `Faits signalés : ${p.prenom} ${p.nom}`, req.user.nom);
  res.status(201).json(row);
});

const charger = async (id: unknown) => one(`${SELECT} WHERE d.id = $1`, [id]);

/** Avancement du dossier, une étape à la fois. */
r.post('/:id/:action', requireRole('DRH'), async (req, res) => {
  const d = await charger(req.params.id);
  if (!d) return res.status(404).json({ error: 'Dossier introuvable' });
  const t = today(); const b = req.body ?? {};
  const nom = `${d.prenom} ${d.nom}`;
  const etape = (attendu: string) => d.statut !== attendu && res.status(409).json({ error: 'Cette étape ne correspond pas à l\u2019état du dossier' });

  switch (req.params.action) {
    case 'demander': {
      if (etape('OUVERTE')) return;
      const lim = date.parse(b.date_limite);
      if (lim < plus(t, DELAI_MIN)) return res.status(409).json({ error: `Laissez au moins ${DELAI_MIN} jours pour répondre (au plus tôt le ${jj(plus(t, DELAI_MIN))})` });
      await q(`UPDATE procedures_disciplinaires SET statut = 'EXPLICATIONS', demande_le = $2, date_limite = $3 WHERE id = $1`, [d.id, t, lim]);
      await journal('Discipline', `Demande d'explication adressée : ${nom}`, req.user.nom);
      break;
    }
    case 'explications': {
      if (etape('EXPLICATIONS')) return;
      const sans = Boolean(b.sans_reponse);
      const texte = z.string().trim().max(4000).optional().nullable().parse(b.explications);
      if (sans && d.date_limite >= t) return res.status(409).json({ error: `Le délai de réponse court jusqu'au ${jj(d.date_limite)}` });
      if (!sans && !texte) return res.status(400).json({ error: 'Consignez les explications de la personne' });
      await q(`UPDATE procedures_disciplinaires SET statut = 'EXAMEN', explications = $2, explications_le = $3, sans_reponse = $4 WHERE id = $1`, [d.id, sans ? null : texte, t, sans]);
      await journal('Discipline', sans ? `Absence de réponse constatée : ${nom}` : `Explications recueillies : ${nom}`, req.user.nom);
      break;
    }
    case 'examen': {
      if (etape('EXAMEN')) return;
      const v = z.record(z.enum(VERIFS), z.boolean()).parse(b.verifications ?? {});
      const avis = z.string().trim().max(4000).optional().nullable().parse(b.avis_rh);
      await q('UPDATE procedures_disciplinaires SET verifications = $2, avis_rh = $3 WHERE id = $1', [d.id, JSON.stringify(v), avis || null]);
      break;
    }
    case 'transmettre': {
      if (etape('EXAMEN')) return;
      const manque = VERIFS.filter((k) => !d.verifications?.[k]).length;
      if (manque) return res.status(409).json({ error: `Vérifications incomplètes : ${manque} point${manque > 1 ? 's' : ''}` });
      if (!d.avis_rh?.trim()) return res.status(409).json({ error: 'Rédigez l\u2019avis de la Direction RH avant de transmettre' });
      const autorite = z.string().trim().min(3).max(200).parse(b.autorite);
      await q(`UPDATE procedures_disciplinaires SET statut = 'TRANSMISE', transmis_le = $2, autorite = $3 WHERE id = $1`, [d.id, t, autorite]);
      await journal('Discipline', `Dossier transmis à ${autorite} : ${nom}`, req.user.nom);
      break;
    }
    case 'decision': {
      if (etape('TRANSMISE')) return;
      const x = z.object({ decision: z.enum(DECISIONS), jours_mise_a_pied: z.number().int().min(1).max(30).optional().nullable(),
        motifs_decision: z.string().trim().min(10, 'Motivez la décision').max(4000), decide_le: date }).parse(b);
      if (x.decision === 'MISE_A_PIED' && !x.jours_mise_a_pied) return res.status(400).json({ error: 'Indiquez la durée de la mise à pied' });
      if (x.decide_le < d.transmis_le || x.decide_le > t) return res.status(400).json({ error: 'Date de décision incohérente' });
      await q(`UPDATE procedures_disciplinaires SET statut = 'DECIDEE', decision = $2, jours_mise_a_pied = $3, motifs_decision = $4, decide_le = $5 WHERE id = $1`,
        [d.id, x.decision, x.decision === 'MISE_A_PIED' ? x.jours_mise_a_pied : null, x.motifs_decision, x.decide_le]);
      await journal('Discipline', `Décision consignée (${LIB[x.decision]}) : ${nom}`, req.user.nom);
      break;
    }
    case 'notifier': {
      if (etape('DECIDEE')) return;
      const x = z.object({ notifie_le: date, mode_notification: z.enum(['MAIN_PROPRE', 'LETTRE_RECOMMANDEE', 'HUISSIER']) }).parse(b);
      if (x.notifie_le < d.decide_le || x.notifie_le > t) return res.status(400).json({ error: 'Date de notification incohérente' });
      await q(`UPDATE procedures_disciplinaires SET statut = 'CLOSE', notifie_le = $2, mode_notification = $3 WHERE id = $1`, [d.id, x.notifie_le, x.mode_notification]);
      await journal('Discipline', `Décision notifiée, dossier classé : ${nom}`, req.user.nom);
      break;
    }
    default: return res.status(404).json({ error: 'Action inconnue' });
  }
  res.json(await charger(req.params.id));
});

export default r;
