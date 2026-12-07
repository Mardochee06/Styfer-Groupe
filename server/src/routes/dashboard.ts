import { Router } from 'express';
import { q, today } from '../db.js';
import { scorePondere } from '../scoring.js';

const r = Router();

r.get('/', async (_req, res) => {
  const t = today();
  const [effBranche, effStatut, pres30, presJour, echeances, absAttente, incomplets, evals, journal, stagiairesCount, docsMois] = await Promise.all([
    q(`SELECT branche, statut, count(*)::int n FROM personnes WHERE situation <> 'Sorti' GROUP BY 1,2`),
    q(`SELECT statut, count(*)::int n FROM personnes WHERE situation <> 'Sorti' GROUP BY 1`),
    // taux de présence par jour sur les 30 derniers jours ouvrés
    q(`SELECT jour, count(*) FILTER (WHERE statut IN ('PRESENT','RETARD'))::int presents,
              count(*) FILTER (WHERE statut = 'RETARD')::int retards,
              count(*) FILTER (WHERE statut = 'ABSENT')::int absents,
              count(*)::int total
       FROM presences WHERE jour > $1::date - 45 AND jour <= $1::date GROUP BY jour ORDER BY jour`, [t]),
    q(`SELECT statut, count(*)::int n FROM presences WHERE jour = $1 GROUP BY 1`, [t]),
    q(`SELECT e.*, p.nom, p.prenom, p.branche, p.ref, (e.date_prevue - $1::date) AS jours
       FROM echeances e JOIN personnes p ON p.id = e.personne_id
       WHERE NOT e.fait AND e.date_prevue <= $1::date + 30 ORDER BY e.date_prevue LIMIT 12`, [t]),
    q(`SELECT count(*)::int n FROM absences WHERE statut IN ('SOUMISE','ANALYSE_RH','AVIS_DAF')`),
    q(`SELECT p.id, p.nom, p.prenom, p.branche, count(*) FILTER (WHERE NOT pi.recu)::int manquantes
       FROM personnes p JOIN pieces pi ON pi.personne_id = p.id GROUP BY p.id HAVING count(*) FILTER (WHERE NOT pi.recu) > 0 ORDER BY 5 DESC`),
    q(`SELECT e.*, p.branche FROM evaluations e JOIN personnes p ON p.id = e.personne_id WHERE e.type = 'FINALE'`),
    q(`SELECT * FROM journal ORDER BY created_at DESC LIMIT 6`),
    q(`SELECT count(*)::int n FROM personnes WHERE statut = 'Stagiaire'`),
    q(`SELECT count(*)::int n FROM documents`),
  ]);

  const actifs = effStatut.reduce((s, x) => s + x.n, 0);
  const totalPres = pres30.reduce((s, x) => s + x.total, 0);
  const presents = pres30.reduce((s, x) => s + x.presents, 0);
  const retards = pres30.reduce((s, x) => s + x.retards, 0);
  const moyBranche: Record<string, { somme: number; n: number }> = {};
  for (const e of evals) {
    const sc = scorePondere(e);
    if (sc == null) continue;
    moyBranche[e.branche] ??= { somme: 0, n: 0 };
    moyBranche[e.branche].somme += sc;
    moyBranche[e.branche].n++;
  }

  res.json({
    today: t,
    kpis: {
      effectif: actifs,
      salaries: effStatut.find((x) => x.statut === 'Salarié')?.n ?? 0,
      stagiaires: stagiairesCount[0].n,
      tauxPresence: totalPres ? Math.round((presents / totalPres) * 1000) / 10 : 0,
      retards30: retards,
      absencesEnAttente: absAttente[0].n,
      echeances30: echeances.length,
      dossiersIncomplets: incomplets.length,
      evaluationsFinales: evals.length,
      documents: docsMois[0].n,
    },
    effectifsParBranche: effBranche,
    presenceSerie: pres30.slice(-30).map((d) => ({ jour: d.jour, taux: Math.round((d.presents / d.total) * 1000) / 10, retards: d.retards, absents: d.absents })),
    pointageDuJour: Object.fromEntries(presJour.map((x) => [x.statut, x.n])),
    echeances,
    dossiersIncomplets: incomplets.slice(0, 6),
    moyennesStage: Object.entries(moyBranche).map(([branche, v]) => ({ branche, moyenne: Math.round((v.somme / v.n) * 10) / 10, n: v.n })),
    journal,
  });
});

export default r;
