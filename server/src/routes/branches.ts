/**
 * Tableau de bord par branche : personnel et présence (branches RH), activité clients, publications
 * de la vitrine et, pour STYFER Finance, portefeuille de prêts. Une seule requête pour toutes les branches.
 * La masse salariale n'est renvoyée qu'aux deux directeurs.
 */
import { Router } from 'express';
import { q, today } from '../db.js';

const r = Router();
const RH = ['DIRECTION', 'IMMOBILIER', 'AUTO', 'ENERGIE', 'SERVICE'];
const CLIENTS = ['IMMOBILIER', 'AUTO', 'ENERGIE', 'SERVICE', 'ONLINE']; // Finance : les demandes passent par les dossiers de prêt
const ORDRE = ['IMMOBILIER', 'AUTO', 'ENERGIE', 'SERVICE', 'ONLINE', 'FINANCE', 'DIRECTION'];

r.get('/', async (req, res) => {
  const t = today();
  const directeur = req.user.role === 'DRH' || req.user.role === 'DAF';
  const [eff, pres, jour, serie, abs, postes, pieces, dem, types, pubs, prets, ech, nrjCmd, nrjStock] = await Promise.all([
    q(`SELECT branche, statut, count(*)::int n, COALESCE(sum(salaire) FILTER (WHERE statut = 'Salarié'), 0)::bigint masse
       FROM personnes WHERE situation <> 'Sorti' GROUP BY 1, 2`),
    q(`SELECT p.branche, count(*) FILTER (WHERE pr.statut IN ('PRESENT','RETARD'))::int presents, count(*) FILTER (WHERE pr.statut = 'RETARD')::int retards,
              count(*) FILTER (WHERE pr.statut = 'ABSENT')::int absents, count(*) FILTER (WHERE pr.statut <> 'CONGE')::int attendus
       FROM presences pr JOIN personnes p ON p.id = pr.personne_id WHERE pr.jour > $1::date - 30 AND pr.jour <= $1 GROUP BY 1`, [t]),
    q(`SELECT p.branche, pr.statut, count(*)::int n FROM presences pr JOIN personnes p ON p.id = pr.personne_id WHERE pr.jour = $1 GROUP BY 1, 2`, [t]),
    q(`SELECT p.branche, date_trunc('week', pr.jour)::date::text semaine,
              round(100.0 * count(*) FILTER (WHERE pr.statut IN ('PRESENT','RETARD')) / NULLIF(count(*) FILTER (WHERE pr.statut <> 'CONGE'), 0), 1)::float taux
       FROM presences pr JOIN personnes p ON p.id = pr.personne_id WHERE pr.jour > $1::date - 56 AND pr.jour <= $1 GROUP BY 1, 2 ORDER BY 2`, [t]),
    q(`SELECT p.branche, count(*)::int n FROM absences a JOIN personnes p ON p.id = a.personne_id WHERE a.statut IN ('SOUMISE','ANALYSE_RH','AVIS_DAF') GROUP BY 1`),
    q(`SELECT branche, sum(nombre)::int n FROM postes WHERE NOT cloture GROUP BY 1`),
    q(`SELECT p.branche, count(DISTINCT p.id)::int n FROM personnes p JOIN pieces pi ON pi.personne_id = p.id WHERE NOT pi.recu AND p.situation <> 'Sorti' GROUP BY 1`),
    q(`SELECT branche, statut, count(*)::int n, count(*) FILTER (WHERE date_demande > $1::date - 30)::int recentes,
              COALESCE(sum(COALESCE(montant_confirme, 0)) FILTER (WHERE statut IN ('CONFIRMEE','TERMINEE')), 0)::bigint confirme
       FROM demandes_clients GROUP BY 1, 2`, [t]),
    q(`SELECT branche, type, count(*)::int n FROM demandes_clients GROUP BY 1, 2`),
    q(`SELECT genre, count(*) FILTER (WHERE publie)::int en_ligne, count(*)::int total FROM vitrine_elements GROUP BY 1`),
    q(`SELECT statut, count(*)::int n, COALESCE(sum(montant), 0)::bigint montant FROM prets GROUP BY 1`),
    q(`SELECT COALESCE(sum(e.capital) FILTER (WHERE e.paye_le IS NULL), 0)::bigint capital_restant,
              COALESCE(sum(e.interets) FILTER (WHERE e.paye_le IS NULL), 0)::bigint interets_attendus,
              COALESCE(sum(e.montant) FILTER (WHERE e.paye_le IS NOT NULL AND to_char(e.paye_le, 'YYYY-MM') = to_char($1::date, 'YYYY-MM')), 0)::bigint encaisse_mois,
              COALESCE(sum(e.montant) FILTER (WHERE e.paye_le IS NULL AND to_char(e.date_echeance, 'YYYY-MM') = to_char($1::date, 'YYYY-MM')), 0)::bigint attendu_mois,
              count(*) FILTER (WHERE e.paye_le IS NULL AND e.date_echeance < $1)::int retards,
              COALESCE(sum(e.montant) FILTER (WHERE e.paye_le IS NULL AND e.date_echeance < $1), 0)::bigint montant_retard
       FROM echeances_pret e JOIN prets p ON p.id = e.pret_id WHERE p.statut IN ('EN_COURS','SOLDE')`, [t]),
    q(`SELECT count(*) FILTER (WHERE statut IN ('NOUVELLE','CONFIRMEE','EN_LIVRAISON','PRETE'))::int actives,
              count(*) FILTER (WHERE statut = 'NOUVELLE')::int nouvelles,
              count(*) FILTER (WHERE statut = 'LIVREE' AND to_char(paye_le, 'YYYY-MM') = to_char($1::date, 'YYYY-MM'))::int livrees_mois,
              COALESCE(sum(litres) FILTER (WHERE statut = 'LIVREE' AND to_char(paye_le, 'YYYY-MM') = to_char($1::date, 'YYYY-MM')), 0)::float litres_mois,
              COALESCE(sum(total) FILTER (WHERE statut = 'LIVREE' AND to_char(paye_le, 'YYYY-MM') = to_char($1::date, 'YYYY-MM')), 0)::bigint ca_mois
       FROM commandes_energie`, [t]),
    q(`SELECT code, nom, prix_litre, stock_litres::float stock_litres, seuil_alerte FROM energie_carburants WHERE actif ORDER BY ordre, code`),
  ]);

  const pubParBranche: Record<string, string> = { BIEN: 'IMMOBILIER', VEHICULE: 'AUTO', AFFICHE: 'ONLINE' };
  const branches = ORDRE.map((b) => {
    const e = eff.filter((x) => x.branche === b);
    const p = pres.find((x) => x.branche === b);
    const rh = RH.includes(b) ? {
      effectif: e.reduce((s, x) => s + x.n, 0),
      parStatut: Object.fromEntries(e.map((x) => [x.statut, x.n])),
      masseSalariale: directeur ? e.reduce((s, x) => s + Number(x.masse), 0) : null,
      tauxPresence: p?.attendus ? Math.round((1000 * p.presents) / p.attendus) / 10 : null,
      retards30: p?.retards ?? 0, absences30: p?.absents ?? 0,
      aujourdhui: Object.fromEntries(jour.filter((x) => x.branche === b).map((x) => [x.statut, x.n])),
      absencesAttente: abs.find((x) => x.branche === b)?.n ?? 0,
      postesOuverts: postes.find((x) => x.branche === b)?.n ?? 0,
      dossiersIncomplets: pieces.find((x) => x.branche === b)?.n ?? 0,
      serie: serie.filter((x) => x.branche === b).map((x) => ({ semaine: x.semaine, taux: x.taux })),
    } : null;
    const d = dem.filter((x) => x.branche === b);
    const clients = CLIENTS.includes(b) ? {
      total: d.reduce((s, x) => s + x.n, 0),
      recentes: d.reduce((s, x) => s + x.recentes, 0),
      parStatut: Object.fromEntries(d.map((x) => [x.statut, x.n])),
      parType: Object.fromEntries(types.filter((x) => x.branche === b).map((x) => [x.type, x.n])),
      montantConfirme: d.reduce((s, x) => s + Number(x.confirme), 0),
      publications: pubs.filter((x) => pubParBranche[x.genre] === b).map((x) => ({ genre: x.genre, enLigne: x.en_ligne, total: x.total }))[0] ?? null,
    } : null;
    const finance = b === 'FINANCE' ? {
      parStatut: Object.fromEntries(prets.map((x) => [x.statut, { n: x.n, montant: Number(x.montant) }])),
      ...Object.fromEntries(Object.entries(ech[0]).map(([k, v]) => [k, Number(v)])),
    } : null;
    const energie = b === 'ENERGIE' ? {
      actives: nrjCmd[0].actives,
      nouvelles: nrjCmd[0].nouvelles,
      livrees_mois: nrjCmd[0].livrees_mois,
      litres_mois: Number(nrjCmd[0].litres_mois),
      ca_mois: Number(nrjCmd[0].ca_mois),
      stock_bas: nrjStock.filter((c) => c.stock_litres <= c.seuil_alerte).length,
      carburants: nrjStock,
    } : null;
    return { branche: b, rh, clients, finance, energie };
  });
  res.json({ today: t, branches });
});

export default r;
