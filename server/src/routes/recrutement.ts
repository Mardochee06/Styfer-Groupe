/**
 * Recrutement (guide missions RH 3.10) : un poste n'est ouvert aux candidatures qu'après un avis
 * budgétaire favorable du DG Finances & Logistique ; chaque candidature est enregistrée, ses pièces
 * vérifiées, puis présélectionnée, reçue en entretien (grille commune) et tranchée.
 */
import { Router } from 'express';
import { z } from 'zod';
import { requireRole } from '../auth.js';
import { journal, one, q, today } from '../db.js';

const r = Router();

/** Grille d'entretien (guide 3.10 C) : chaque critère noté de 0 à 5. */
export const CRITERES_ENTRETIEN = [
  { key: 'comprehension', label: 'Compréhension du poste' },
  { key: 'technique', label: 'Compétences techniques utiles' },
  { key: 'experience', label: 'Expérience / pratique pertinente' },
  { key: 'communication', label: 'Communication et comportement professionnel' },
  { key: 'disponibilite', label: 'Disponibilité compatible avec le poste' },
  { key: 'motivation', label: 'Motivation et compréhension de STYFER GROUPE' },
] as const;

/** Note d'entretien ramenée sur 20 (6 critères notés sur 5). */
const noteEntretien = (e: any) => (e ? Math.round((CRITERES_ENTRETIEN.reduce((a, c) => a + Number(e[c.key] ?? 0), 0) / 30) * 200) / 10 : null);
const ETAPE_LABEL: Record<string, string> = { RECUE: 'reçue', PRESELECTIONNEE: 'présélectionnée', ENTRETIEN: 'entretien réalisé', RETENUE: 'retenue', NON_RETENUE: 'non retenue' };

r.get('/', async (_req, res) => {
  const [postes, candidatures] = await Promise.all([
    q(`SELECT * FROM postes ORDER BY cloture, (avis_budget = 'DEFAVORABLE'), id`),
    q(`SELECT c.*, 'STYFER-RH-CAND-' || lpad(c.id::text, 4, '0') AS ref FROM candidatures c ORDER BY c.date_reception DESC, c.id DESC`),
  ]);
  res.json({
    today: today(),
    criteres: CRITERES_ENTRETIEN,
    postes,
    candidatures: candidatures.map((c) => ({ ...c, note: noteEntretien(c.entretien) })),
  });
});

/**
 * Plan prévisionnel de l'année (guide 3.10 D) : besoins par branche et par trimestre, budget, avis
 * budgétaire et réalisation (candidatures retenues et promotions internes acceptées sur le poste).
 */
r.get('/plan', async (req, res) => {
  const t = today();
  const annee = /^\d{4}$/.test(String(req.query.annee)) ? Number(req.query.annee) : Number(t.slice(0, 4));
  const [postes, annees, effectifs] = await Promise.all([
    q(`SELECT p.*, p.date_souhaitee::text date_souhaitee,
              (SELECT count(*)::int FROM candidatures c WHERE c.poste_id = p.id AND c.etape = 'RETENUE')
              + (SELECT count(*)::int FROM propositions_evolution pe WHERE pe.poste_id = p.id AND pe.statut = 'ACCEPTEE') AS pourvus
       FROM postes p WHERE extract(year FROM COALESCE(p.date_souhaitee, p.created_at::date)) = $1
       ORDER BY p.branche, p.date_souhaitee NULLS LAST, p.id`, [annee]),
    q(`SELECT DISTINCT extract(year FROM COALESCE(date_souhaitee, created_at::date))::int a FROM postes`),
    q(`SELECT branche, count(*)::int n FROM personnes WHERE statut = 'Salarié' AND situation <> 'Sorti' GROUP BY branche`),
  ]);
  const liste = [...new Set([...annees.map((x) => x.a), Number(t.slice(0, 4)), Number(t.slice(0, 4)) + 1])].sort();
  res.json({ today: t, annee, annees: liste, postes, effectifs: Object.fromEntries(effectifs.map((e) => [e.branche, e.n])) });
});

const Poste = z.object({
  branche: z.enum(['DIRECTION', 'IMMOBILIER', 'AUTO', 'ENERGIE', 'SERVICE']),
  intitule: z.string().trim().min(3), nombre: z.coerce.number().int().min(1).max(20),
  motif: z.string().trim().optional(), date_souhaitee: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal('')),
  budget_mensuel: z.coerce.number().int().min(0).max(1e8).optional().or(z.literal('')),
});

/** Expression d'un besoin : le poste attend l'avis budgétaire avant toute publication. */
r.post('/postes', requireRole('DRH'), async (req, res) => {
  const d = Poste.parse(req.body);
  const row = await one(`INSERT INTO postes (branche, intitule, nombre, motif, date_souhaitee, budget_mensuel, created_at) VALUES ($1,$2,$3,$4,$5,$6,$7::date + now()::time) RETURNING *`,
    [d.branche, d.intitule, d.nombre, d.motif || null, d.date_souhaitee || null, d.budget_mensuel || null, today()]);
  await journal('Recrutement', `Poste à pourvoir soumis à avis budgétaire : ${d.intitule}`, req.user.nom);
  res.status(201).json(row);
});

r.post('/postes/:id/avis', requireRole('DAF'), async (req, res) => {
  const avis = req.body?.avis === 'DEFAVORABLE' ? 'DEFAVORABLE' : 'FAVORABLE';
  const row = await one('UPDATE postes SET avis_budget = $2 WHERE id = $1 RETURNING *', [req.params.id, avis]);
  if (!row) return res.status(404).json({ error: 'Poste introuvable' });
  await journal('Recrutement', `Avis budgétaire ${avis.toLowerCase()} pour le poste « ${row.intitule} »`, req.user.nom);
  res.json(row);
});

r.post('/postes/:id/cloture', requireRole('DRH'), async (req, res) => {
  const cloture = req.body?.cloture !== false;
  const row = await one('UPDATE postes SET cloture = $2 WHERE id = $1 RETURNING *', [req.params.id, cloture]);
  if (!row) return res.status(404).json({ error: 'Poste introuvable' });
  await journal('Recrutement', `Poste « ${row.intitule} » ${cloture ? 'clôturé' : 'rouvert'}`, req.user.nom);
  res.json(row);
});

const Candidature = z.object({
  poste_id: z.number(), nom: z.string().trim().min(1), prenom: z.string().trim().min(1),
  telephone: z.string().trim().optional(), email: z.string().trim().optional(),
  date_reception: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), personne_id: z.number().nullable().optional(),
});

/** Enregistrement d'une candidature au registre (secrétariat ou RH). */
r.post('/candidatures', requireRole('DRH', 'SECRETARIAT'), async (req, res) => {
  const d = Candidature.parse(req.body);
  const poste = await one('SELECT * FROM postes WHERE id = $1', [d.poste_id]);
  if (!poste) return res.status(404).json({ error: 'Poste introuvable' });
  if (poste.avis_budget !== 'FAVORABLE' || poste.cloture)
    return res.status(409).json({ error: 'Ce poste n’est pas ouvert : un avis budgétaire favorable est requis avant de recevoir des candidatures' });
  const row = await one(
    `INSERT INTO candidatures (poste_id, nom, prenom, telephone, email, personne_id, date_reception, created_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8::date + now()::time) RETURNING *, 'STYFER-RH-CAND-' || lpad(id::text, 4, '0') AS ref`,
    [d.poste_id, d.nom.toUpperCase(), d.prenom, d.telephone || null, d.email || null, d.personne_id ?? null, d.date_reception || today(), today()]);
  await journal('Recrutement', `Candidature ${row.ref} enregistrée : ${d.prenom} ${d.nom.toUpperCase()} (${poste.intitule})`, req.user.nom);
  res.status(201).json(row);
});

r.patch('/candidatures/:id/pieces', requireRole('DRH', 'SECRETARIAT'), async (req, res) => {
  const row = await one('UPDATE candidatures SET pieces_verifiees = $2 WHERE id = $1 RETURNING *', [req.params.id, Boolean(req.body?.pieces_verifiees)]);
  if (!row) return res.status(404).json({ error: 'Candidature introuvable' });
  res.json(row);
});

/** Avancement dans le registre ; les règles du guide sont vérifiées ici et non seulement à l'écran. */
r.post('/candidatures/:id/etape', requireRole('DRH'), async (req, res) => {
  const { etape, observation } = z.object({ etape: z.enum(['RECUE', 'PRESELECTIONNEE', 'RETENUE', 'NON_RETENUE']), observation: z.string().trim().optional() }).parse(req.body);
  const c = await one('SELECT * FROM candidatures WHERE id = $1', [req.params.id]);
  if (!c) return res.status(404).json({ error: 'Candidature introuvable' });
  if (etape === 'PRESELECTIONNEE' && !c.pieces_verifiees) return res.status(409).json({ error: 'Vérifiez les pièces du dossier avant de présélectionner' });
  if (etape === 'RETENUE' && !c.entretien) return res.status(409).json({ error: 'Un entretien documenté est requis avant de retenir une candidature' });
  const row = await one('UPDATE candidatures SET etape = $2, observation = COALESCE($3, observation) WHERE id = $1 RETURNING *', [c.id, etape, observation || null]);
  await journal('Recrutement', `Candidature de ${c.prenom} ${c.nom} ${ETAPE_LABEL[etape]}`, req.user.nom);
  res.json(row);
});

const n05 = z.coerce.number().min(0).max(5);
r.put('/candidatures/:id/entretien', requireRole('DRH'), async (req, res) => {
  const d = z.object({ comprehension: n05, technique: n05, experience: n05, communication: n05, disponibilite: n05, motivation: n05, commentaire: z.string().trim().optional() }).parse(req.body);
  const c = await one('SELECT * FROM candidatures WHERE id = $1', [req.params.id]);
  if (!c) return res.status(404).json({ error: 'Candidature introuvable' });
  if (!['PRESELECTIONNEE', 'ENTRETIEN'].includes(c.etape)) return res.status(409).json({ error: 'Seule une candidature présélectionnée peut passer en entretien' });
  const row = await one(`UPDATE candidatures SET entretien = $2, date_entretien = $3, etape = 'ENTRETIEN' WHERE id = $1 RETURNING *`, [c.id, JSON.stringify(d), today()]);
  await journal('Recrutement', `Entretien de ${c.prenom} ${c.nom} : ${String(noteEntretien(d)).replace('.', ',')}/20`, req.user.nom);
  res.json({ ...row, note: noteEntretien(d) });
});

export default r;
