/**
 * Suivi des carrières (guide missions RH 3.9 B) : parcours de chaque salarié (fonctions, formations,
 * entretiens, mouvements) et propositions d'évolution. Une évolution n'est proposée que vers un poste
 * existant et autorisé, avec des compétences vérifiées en entretien visé ; elle est motivée, soumise
 * à l'avis Finances si le salaire change, puis à la décision de l'autorité habilitée. Rien d'automatique.
 */
import { Router } from 'express';
import { z } from 'zod';
import { requireRole } from '../auth.js';
import { journal, one, pool, q, today } from '../db.js';

const r = Router();
/** Un entretien visé de moins de 12 mois atteste des compétences vérifiées. */
const VALIDITE_ENTRETIEN = 365;
const BRANCHE_LABEL: Record<string, string> = { DIRECTION: 'Direction / Admin', IMMOBILIER: 'STYFER Immobilier', AUTO: 'STYFER Auto', ENERGIE: 'STYFER Énergie', SERVICE: 'STYFER Service' };
const moins = (d: string, n: number) => new Date(Date.parse(d) - n * 86400000).toISOString().slice(0, 10);
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const PROP = `SELECT pe.*, pe.date_effet::text date_effet, pe.propose_le::text propose_le, pe.avis_daf_le::text avis_daf_le, pe.decide_le::text decide_le,
                     p.nom, p.prenom, p.branche, e.date_entretien::text entretien_date, e.periode entretien_periode
              FROM propositions_evolution pe JOIN personnes p ON p.id = pe.personne_id LEFT JOIN entretiens e ON e.id = pe.entretien_id`;
const charger = (id: unknown) => one(`${PROP} WHERE pe.id = $1`, [id]);

/** Vue d'ensemble : salariés en activité, repères de carrière, propositions et postes ouverts. */
r.get('/', async (_req, res) => {
  const t = today();
  const [salaries, propositions, postes] = await Promise.all([
    q(`SELECT p.id, p.nom, p.prenom, p.branche, p.fonction, p.type_contrat, p.date_entree::text date_entree, p.salaire,
              e.id entretien_id, e.date_entretien, e.forts, e.objectifs,
              (SELECT count(*)::int FROM formation_participants fp JOIN formations f ON f.id = fp.formation_id WHERE fp.personne_id = p.id AND f.statut = 'REALISEE' AND fp.present) formations,
              (SELECT max(m.date)::text FROM mouvements m WHERE m.personne_id = p.id AND m.type <> 'SORTIE') dernier_mouvement
       FROM personnes p
       LEFT JOIN LATERAL (SELECT en.id, en.date_entretien::text date_entretien, en.objectifs,
              (SELECT count(*)::int FROM jsonb_each(en.criteres) c WHERE c.value->>'niveau' IN ('AU_DESSUS','REMARQUABLE')) forts
            FROM entretiens en WHERE en.personne_id = p.id AND en.statut = 'VISE' ORDER BY en.date_entretien DESC LIMIT 1) e ON true
       WHERE p.statut = 'Salarié' AND p.situation <> 'Sorti' AND p.fonction NOT ILIKE 'Directeur général%'
       ORDER BY p.nom`),
    q(`${PROP} ORDER BY (pe.statut IN ('ACCEPTEE','REFUSEE')), pe.propose_le DESC, pe.id DESC`),
    q(`SELECT id, branche, intitule, nombre FROM postes WHERE avis_budget = 'FAVORABLE' AND NOT cloture ORDER BY branche, intitule`),
  ]);
  res.json({ today: t, limiteEntretien: moins(t, VALIDITE_ENTRETIEN), salaries, propositions, postes });
});

/** Parcours professionnel d'une personne, du plus récent au plus ancien. */
r.get('/personne/:id', async (req, res) => {
  const id = req.params.id;
  const p = await one('SELECT nom, prenom, fonction, date_entree::text date_entree, statut FROM personnes WHERE id = $1', [id]);
  if (!p) return res.status(404).json({ error: 'Personne introuvable' });
  const [mouv, forms, entr, props] = await Promise.all([
    q(`SELECT date::text date, type, ancienne, nouvelle FROM mouvements WHERE personne_id = $1`, [id]),
    q(`SELECT f.date_debut::text date, f.intitule, f.duree, fp.objectifs FROM formation_participants fp JOIN formations f ON f.id = fp.formation_id
       WHERE fp.personne_id = $1 AND f.statut = 'REALISEE' AND fp.present`, [id]),
    q(`SELECT date_entretien::text date, type, periode, statut, objectifs, besoins_formation FROM entretiens WHERE personne_id = $1 AND statut IN ('SIGNE','VISE')`, [id]),
    q(`SELECT propose_le::text date, type, statut, fonction_proposee, salaire_propose, decide_le::text decide_le FROM propositions_evolution WHERE personne_id = $1`, [id]),
  ]);
  const ev = [
    { date: p.date_entree, genre: 'ENTREE', titre: `Entrée chez STYFER GROUPE`, detail: p.statut },
    ...mouv.map((m) => ({ date: m.date, genre: 'MOUVEMENT', titre: m.type === 'CHANGEMENT_POSTE' ? 'Changement de poste' : m.type === 'AFFECTATION' ? 'Nouvelle affectation' : m.type === 'SORTIE' ? 'Sortie' : 'Évolution', detail: [m.ancienne, m.nouvelle].filter(Boolean).join(' → ') })),
    ...forms.map((f) => ({ date: f.date, genre: 'FORMATION', titre: f.intitule, detail: [f.duree, f.objectifs === 'OUI' ? 'objectifs atteints' : f.objectifs === 'PARTIEL' ? 'objectifs partiellement atteints' : f.objectifs === 'NON' ? 'objectifs non atteints' : null].filter(Boolean).join(' · ') })),
    ...entr.map((e) => ({ date: e.date, genre: 'ENTRETIEN', titre: `Entretien d'évaluation · ${e.periode ?? ''}`.trim(), detail: e.objectifs ? `Objectifs : ${e.objectifs}` : '' })),
    ...props.map((x) => ({ date: x.date, genre: 'PROPOSITION', titre: `Proposition de ${x.type === 'PROMOTION' ? 'promotion' : 'revalorisation'}`, detail: `${x.fonction_proposee ?? ''}${x.salaire_propose ? ` · ${x.salaire_propose.toLocaleString('fr-FR')} FCFA` : ''} · ${{ AVIS_DAF: 'avis Finances attendu', A_DECIDER: 'décision attendue', ACCEPTEE: 'acceptée', REFUSEE: 'refusée' }[x.statut as string]}` })),
  ].sort((a, b) => b.date.localeCompare(a.date));
  res.json({ today: today(), evenements: ev });
});

/** Proposition motivée (Direction RH). */
r.post('/propositions', requireRole('DRH'), async (req, res) => {
  const d = z.object({
    personne_id: z.number().int(), type: z.enum(['PROMOTION', 'REVALORISATION']), poste_id: z.number().int().nullable().optional(),
    salaire_propose: z.number().int().min(0).max(1e8).nullable().optional(),
    motivation: z.string().trim().min(30, 'Motivez la proposition (30 caractères au moins)').max(4000), date_effet: date,
  }).parse(req.body);
  const t = today();
  const p = await one(`SELECT * FROM personnes WHERE id = $1`, [d.personne_id]);
  if (!p || p.statut !== 'Salarié' || p.situation === 'Sorti') return res.status(409).json({ error: 'Les évolutions concernent les salariés en activité' });
  if (await one(`SELECT 1 FROM propositions_evolution WHERE personne_id = $1 AND statut IN ('AVIS_DAF','A_DECIDER')`, [p.id])) return res.status(409).json({ error: 'Une proposition est déjà en cours pour cette personne' });
  const e = await one(`SELECT id FROM entretiens WHERE personne_id = $1 AND statut = 'VISE' AND date_entretien >= $2 ORDER BY date_entretien DESC LIMIT 1`, [p.id, moins(t, VALIDITE_ENTRETIEN)]);
  if (!e) return res.status(409).json({ error: 'Compétences non vérifiées : il faut un entretien d\u2019évaluation visé de moins de 12 mois' });
  if (d.date_effet < t) return res.status(400).json({ error: 'La date d\u2019effet ne peut pas être passée' });
  let fonction = p.fonction, branche = p.branche;
  if (d.type === 'PROMOTION') {
    const poste = d.poste_id ? await one(`SELECT * FROM postes WHERE id = $1 AND avis_budget = 'FAVORABLE' AND NOT cloture`, [d.poste_id]) : null;
    if (!poste) return res.status(409).json({ error: 'Une promotion suppose un poste existant, autorisé et ouvert' });
    fonction = poste.intitule; branche = poste.branche;
  }
  const salaire = d.salaire_propose ?? p.salaire;
  if (d.type === 'REVALORISATION' && !(salaire > (p.salaire ?? 0))) return res.status(400).json({ error: 'Indiquez un salaire proposé supérieur au salaire actuel' });
  const avecCout = (salaire ?? 0) > (p.salaire ?? 0);
  const row = await one(`INSERT INTO propositions_evolution (personne_id, type, poste_id, entretien_id, fonction_actuelle, branche_actuelle, salaire_actuel,
      fonction_proposee, branche_proposee, salaire_propose, motivation, date_effet, statut, propose_par, propose_le)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) RETURNING id`,
    [p.id, d.type, d.type === 'PROMOTION' ? d.poste_id : null, e.id, p.fonction, p.branche, p.salaire, fonction, branche, salaire, d.motivation, d.date_effet,
      avecCout ? 'AVIS_DAF' : 'A_DECIDER', req.user.nom, t]);
  await journal('Carrières', `Proposition de ${d.type === 'PROMOTION' ? 'promotion' : 'revalorisation'} : ${p.prenom} ${p.nom}${avecCout ? ' · transmise pour avis Finances' : ''}`, req.user.nom);
  res.status(201).json(row);
});

r.post('/propositions/:id/avis', requireRole('DAF'), async (req, res) => {
  const pr = await charger(req.params.id);
  if (!pr) return res.status(404).json({ error: 'Proposition introuvable' });
  if (pr.statut !== 'AVIS_DAF') return res.status(409).json({ error: 'Aucun avis attendu sur cette proposition' });
  const x = z.object({ avis: z.enum(['FAVORABLE', 'DEFAVORABLE']), motif: z.string().trim().max(2000).optional().nullable() }).parse(req.body);
  if (x.avis === 'DEFAVORABLE' && !x.motif?.trim()) return res.status(400).json({ error: 'Motivez l\u2019avis défavorable' });
  await q(`UPDATE propositions_evolution SET statut = 'A_DECIDER', avis_daf = $2, avis_daf_motif = $3, avis_daf_le = $4 WHERE id = $1`, [pr.id, x.avis, x.motif || null, today()]);
  await journal('Carrières', `Avis Finances ${x.avis === 'FAVORABLE' ? 'favorable' : 'défavorable'} : évolution de ${pr.prenom} ${pr.nom}`, req.user.nom);
  res.json(await charger(pr.id));
});

/** Décision de l'autorité habilitée ; si elle est acceptée, le dossier est mis à jour et le mouvement tracé. */
r.post('/propositions/:id/decider', requireRole('DRH'), async (req, res) => {
  const pr = await charger(req.params.id);
  if (!pr) return res.status(404).json({ error: 'Proposition introuvable' });
  if (pr.statut !== 'A_DECIDER') return res.status(409).json({ error: 'La proposition n\u2019est pas prête pour la décision' });
  const x = z.object({ decision: z.enum(['ACCEPTEE', 'REFUSEE']), autorite: z.string().trim().min(3).max(200), motif: z.string().trim().max(2000).optional().nullable(),
    concertation: z.string().trim().max(2000).optional().nullable(), decide_le: date }).parse(req.body);
  const t = today();
  if (x.decide_le < pr.propose_le || x.decide_le > t) return res.status(400).json({ error: 'Date de décision incohérente' });
  if (x.decision === 'REFUSEE' && !x.motif?.trim()) return res.status(400).json({ error: 'Motivez le refus' });
  if (x.decision === 'ACCEPTEE' && pr.avis_daf === 'DEFAVORABLE' && !x.concertation?.trim()) return res.status(409).json({ error: 'Avis Finances défavorable : consignez la concertation entre directeurs avant d\u2019accepter' });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(`UPDATE propositions_evolution SET statut = $2, autorite = $3, decision_motif = $4, concertation = $5, decide_le = $6 WHERE id = $1`,
      [pr.id, x.decision, x.autorite, x.motif || null, x.concertation || null, x.decide_le]);
    if (x.decision === 'ACCEPTEE') {
      await client.query('UPDATE personnes SET fonction = $2, branche = $3, salaire = $4 WHERE id = $1', [pr.personne_id, pr.fonction_proposee, pr.branche_proposee, pr.salaire_propose]);
      const salaire = pr.salaire_propose !== pr.salaire_actuel ? ` · salaire ${pr.salaire_actuel?.toLocaleString('fr-FR') ?? '—'} → ${pr.salaire_propose?.toLocaleString('fr-FR')} FCFA` : '';
      if (pr.type === 'PROMOTION') {
        await client.query(`INSERT INTO mouvements (personne_id, date, type, ancienne, nouvelle, justificatif, auteur) VALUES ($1,$2,'CHANGEMENT_POSTE',$3,$4,$5,$6)`,
          [pr.personne_id, pr.date_effet, pr.fonction_actuelle, `${pr.fonction_proposee}${pr.branche_proposee !== pr.branche_actuelle ? ` (${BRANCHE_LABEL[pr.branche_proposee]})` : ''}${salaire}`, `Promotion décidée par ${x.autorite} le ${x.decide_le.split('-').reverse().join('/')}`, req.user.nom]);
        if (pr.poste_id) await client.query('UPDATE postes SET nombre = GREATEST(nombre - 1, 1), cloture = (nombre <= 1) WHERE id = $1 AND NOT cloture', [pr.poste_id]);
      } else {
        await client.query(`INSERT INTO mouvements (personne_id, date, type, ancienne, nouvelle, justificatif, auteur) VALUES ($1,$2,'AUTRE',$3,$4,$5,$6)`,
          [pr.personne_id, pr.date_effet, `${pr.salaire_actuel?.toLocaleString('fr-FR') ?? '—'} FCFA`, `Revalorisation : ${pr.salaire_propose?.toLocaleString('fr-FR')} FCFA`, `Décidée par ${x.autorite} le ${x.decide_le.split('-').reverse().join('/')}`, req.user.nom]);
      }
    }
    await client.query('COMMIT');
  } catch (e) { await client.query('ROLLBACK'); throw e; } finally { client.release(); }
  await journal('Carrières', `Évolution ${x.decision === 'ACCEPTEE' ? 'acceptée' : 'refusée'} : ${pr.prenom} ${pr.nom}`, req.user.nom);
  res.json(await charger(pr.id));
});

export default r;
