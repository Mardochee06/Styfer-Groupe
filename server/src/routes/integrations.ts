/**
 * Parcours d'intégration d'une personne recrutée (guide missions RH, liste de contrôle C et plan D ;
 * dossier de gouvernance 3.8) : contrôle avant l'arrivée, Jour 1, semaines 1 à 4, bilan d'intégration.
 */
import { Router } from 'express';
import { z } from 'zod';
import { requireRole } from '../auth.js';
import { journal, one, q, today } from '../db.js';

const r = Router();
export const CONTROLE = ['poste', 'budget', 'decision', 'pieces', 'contrat', 'fiche_poste', 'accueil', 'regles', 'dossier'] as const;
export const ETAPES = [
  { k: 'J1', jours: 0, label: 'Jour 1' }, { k: 'S1', jours: 7, label: 'Semaine 1' }, { k: 'S2', jours: 14, label: 'Semaine 2' },
  { k: 'S3', jours: 21, label: 'Semaine 3' }, { k: 'S4', jours: 28, label: 'Semaine 4' },
] as const;
const plus = (d: string, n: number) => new Date(Date.parse(d) + n * 86400000).toISOString().slice(0, 10);

/** Étape attendue : première non validée, avec sa date prévue. */
export function prochaine(i: { date_prise_fonction: string; etapes: Record<string, unknown>; statut: string }) {
  if (i.statut === 'TERMINE') return null;
  const e = ETAPES.find((x) => !i.etapes?.[x.k]);
  return e ? { ...e, date: plus(i.date_prise_fonction, e.jours) } : null;
}

const SELECT = `SELECT i.*, i.date_prise_fonction::text date_prise_fonction, i.prochain_point::text prochain_point,
                       p.nom, p.prenom, p.branche, p.fonction, p.type_contrat, p.ref FROM integrations i JOIN personnes p ON p.id = i.personne_id`;

r.get('/', async (_req, res) => {
  const rows = await q(`${SELECT} WHERE p.situation <> 'Sorti' ORDER BY i.statut, i.date_prise_fonction DESC`);
  res.json({ today: today(), integrations: rows.map((i) => ({ ...i, prochaine: prochaine(i) })) });
});

r.get('/personne/:id', async (req, res) => {
  const i = await one(`${SELECT} WHERE i.personne_id = $1`, [req.params.id]);
  res.json({ today: today(), integration: i ? { ...i, prochaine: prochaine(i) } : null });
});

/** Ouverture manuelle (salarié déjà en poste, ou dossier ouvert avant la mise en place du module). */
r.post('/personne/:id', requireRole('DRH'), async (req, res) => {
  const d = z.object({ date_prise_fonction: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), responsable_accueil: z.string().trim().optional() }).parse(req.body);
  const p = await one('SELECT * FROM personnes WHERE id = $1', [req.params.id]);
  if (!p || p.statut !== 'Salarié' || p.situation === 'Sorti') return res.status(409).json({ error: "Le parcours d'intégration concerne les salariés recrutés" });
  const row = await one(`INSERT INTO integrations (personne_id, date_prise_fonction, responsable_accueil, controle) VALUES ($1,$2,$3,'{"dossier":true}')
                         ON CONFLICT DO NOTHING RETURNING *`, [p.id, d.date_prise_fonction, d.responsable_accueil || null]);
  if (!row) return res.status(409).json({ error: 'Un parcours existe déjà' });
  await journal('Intégration', `Parcours d'intégration ouvert : ${p.prenom} ${p.nom}`, req.user.nom);
  res.status(201).json(row);
});

const texte = z.string().max(2000).optional().nullable();
const Maj = z.object({
  date_prise_fonction: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  responsable_accueil: z.string().trim().optional().nullable(),
  controle: z.record(z.enum(CONTROLE), z.boolean()).optional(),
  points_forts: texte, competences: texte, difficultes: texte, actions: texte, observations_personne: texte,
  appreciation: z.enum(['TRES_SATISFAISANT', 'SATISFAISANT', 'A_RENFORCER', 'NON_EVALUE']).nullable().optional(),
  prochain_point: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional().or(z.literal('')),
});

r.put('/personne/:id', requireRole('DRH', 'SECRETARIAT'), async (req, res) => {
  const d = Maj.parse(req.body);
  const i = await one('SELECT * FROM integrations WHERE personne_id = $1', [req.params.id]);
  if (!i) return res.status(404).json({ error: 'Parcours introuvable' });
  if (i.statut === 'TERMINE') return res.status(409).json({ error: 'Parcours terminé : il ne peut plus être modifié' });
  if (d.date_prise_fonction && i.etapes?.J1) return res.status(409).json({ error: "La prise de fonction a eu lieu : sa date n'est plus modifiable" });
  const row = await one(
    `UPDATE integrations SET date_prise_fonction = COALESCE($2, date_prise_fonction), responsable_accueil = CASE WHEN $3 THEN $4 ELSE responsable_accueil END,
       controle = COALESCE($5, controle), points_forts = $6, competences = $7, difficultes = $8, actions = $9, observations_personne = $10, appreciation = $11, prochain_point = $12
     WHERE personne_id = $1 RETURNING *`,
    [i.personne_id, d.date_prise_fonction ?? null, d.responsable_accueil !== undefined, d.responsable_accueil || null, d.controle ? JSON.stringify(d.controle) : null,
      d.points_forts || null, d.competences || null, d.difficultes || null, d.actions || null, d.observations_personne || null, d.appreciation ?? null, d.prochain_point || null]);
  res.json(row);
});

/** Validation d'une étape du premier mois (dans l'ordre, à partir de sa date prévue). */
r.post('/personne/:id/etape/:k', requireRole('DRH', 'SECRETARIAT'), async (req, res) => {
  const note = z.string().max(1000).optional().nullable().parse(req.body?.note);
  const i = await one('SELECT *, date_prise_fonction::text dpf, prochain_point::text pp FROM integrations WHERE personne_id = $1', [req.params.id]);
  if (!i) return res.status(404).json({ error: 'Parcours introuvable' });
  if (i.statut === 'TERMINE') return res.status(409).json({ error: 'Parcours terminé' });
  const idx = ETAPES.findIndex((e) => e.k === req.params.k);
  if (idx < 0) return res.status(400).json({ error: 'Étape inconnue' });
  const e = ETAPES[idx];
  if (i.etapes?.[e.k]) return res.status(409).json({ error: 'Étape déjà validée' });
  if (idx > 0 && !i.etapes?.[ETAPES[idx - 1].k]) return res.status(409).json({ error: `Validez d'abord : ${ETAPES[idx - 1].label}` });
  if (plus(i.dpf, e.jours) > today()) return res.status(409).json({ error: `${e.label} prévue le ${plus(i.dpf, e.jours).split('-').reverse().join('/')}` });
  if (e.k === 'J1') {
    const n = CONTROLE.filter((c) => !i.controle?.[c]).length;
    if (n) return res.status(409).json({ error: `Liste de contrôle avant intégration incomplète : ${n} point${n > 1 ? 's' : ''}` });
  }
  const fin = e.k === 'S4';
  if (fin) {
    if (req.user.role !== 'DRH') return res.status(403).json({ error: "Le bilan d'intégration est arrêté par la Direction RH" });
    const manque = [!i.appreciation && 'appréciation', !i.points_forts?.trim() && 'points forts', !i.actions?.trim() && "actions d'accompagnement", !i.pp && 'date du prochain point'].filter(Boolean);
    if (manque.length) return res.status(409).json({ error: `Bilan d'intégration incomplet : ${manque.join(', ')}` });
  }
  const etapes = { ...i.etapes, [e.k]: { le: today(), par: req.user.nom, note: note || null } };
  const row = await one(`UPDATE integrations SET etapes = $2, statut = $3 WHERE personne_id = $1 RETURNING *`, [i.personne_id, JSON.stringify(etapes), fin ? 'TERMINE' : 'EN_COURS']);
  if (fin) {
    const p = await one('SELECT nom, prenom FROM personnes WHERE id = $1', [i.personne_id]);
    await q(`INSERT INTO echeances (personne_id, nature, date_prevue, action, responsable) VALUES ($1,'Point de suivi',$2,'Point de suivi après intégration',$3)`,
      [i.personne_id, i.pp, i.responsable_accueil ?? 'Direction RH']);
    await journal('Intégration', `Bilan d'intégration arrêté : ${p.prenom} ${p.nom}`, req.user.nom);
  }
  res.json(row);
});

export default r;
