/**
 * Suivi des présences : fiches journalières transmises et visées, et fiches de signalement
 * pour les personnes ayant des retards répétés (3 ou plus sur le mois).
 */
import type pg from 'pg';

const EXPLICATIONS = ['Embouteillages sur le trajet habituel.', 'Panne du bus de ligne, information donnée par téléphone.', 'Accompagnement d’un enfant malade le matin.', 'Pluies et route inondée.'];
const SUITES = ['Rappel des horaires et échange sur le trajet ; point de suivi dans un mois.', 'Aménagement d’horaire étudié avec le responsable.', 'Aucune suite : situation ponctuelle expliquée.'];

export async function seedPresencesSuivi(pool: pg.Pool, today: string) {
  // Fiches journalières : visées jusqu'à J-3 ouvré, les deux derniers jours transmis, le jour même en cours
  const { rows: jours } = await pool.query(`SELECT DISTINCT jour::text FROM presences WHERE jour < $1 ORDER BY 1`, [today]);
  for (let i = 0; i < jours.length; i++) {
    const vise = i < jours.length - 2;
    await pool.query(`INSERT INTO feuilles_jour (jour, observations, transmis_par, transmis_le, vise_par, vise_le) VALUES ($1,$2,'Secrétariat',$1::date + time '17:45',$3,$4) ON CONFLICT DO NOTHING`,
      [jours[i].jour, null, vise ? 'Direction RH' : null, vise ? jours[Math.min(i + 1, jours.length - 1)].jour : null]);
  }
  // Retards répétés : une fiche sur le dernier retard du mois
  const { rows: rep } = await pool.query(
    `SELECT personne_id, to_char(jour, 'YYYY-MM') mois, max(jour)::text jour, count(*)::int n FROM presences
     WHERE statut = 'RETARD' AND jour < $1 GROUP BY 1, 2 HAVING count(*) >= 3 ORDER BY 2, 1`, [today]);
  let n = 0;
  for (const r of rep) {
    const p = (await pool.query(`SELECT to_char(heure_arrivee, 'HH24:MI') h FROM presences WHERE personne_id = $1 AND jour = $2`, [r.personne_id, r.jour])).rows[0];
    const clos = r.mois < today.slice(0, 7);
    await pool.query(
      `INSERT INTO signalements_retard (personne_id, jour, heure_constatee, prevenu, explication, observation, suite, statut, redige_par, clos_par, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'Direction RH',$9,$2::date + time '10:00') ON CONFLICT DO NOTHING`,
      [r.personne_id, r.jour, p?.h ?? '08:20', n % EXPLICATIONS.length === 1, EXPLICATIONS[n % EXPLICATIONS.length], `${r.n} retards constatés sur le mois.`,
        clos ? SUITES[n % SUITES.length] : null, clos ? 'CLOS' : 'OUVERT', clos ? 'Direction RH' : null]);
    n++;
  }
  return { feuilles: jours.length, fiches: n };
}
