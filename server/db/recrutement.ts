/**
 * Postes et candidatures fictifs (guide missions RH 3.10), à la date de la démo (20/09/2027).
 * Les stagiaires proposés au recrutement deviennent des candidats internes sur le poste de leur branche.
 */
import type pg from 'pg';

const POSTES = [
  { branche: 'AUTO', intitule: 'Assistant(e) de réservation – CDD 6 mois', nombre: 2, motif: 'Hausse des locations de la flotte ; besoin écrit de STYFER Auto du 15/09/2027', date: '2027-11-02', avis: 'FAVORABLE' },
  { branche: 'IMMOBILIER', intitule: 'Assistant(e) commercial(e) – CDD 6 mois', nombre: 1, motif: 'Suivi des nouveaux programmes de location', date: '2027-11-02', avis: 'FAVORABLE' },
  { branche: 'SERVICE', intitule: "Chargé(e) d'exploitation – CDI", nombre: 1, motif: 'Remplacement d’un départ prévu en décembre', date: '2027-12-01', avis: 'FAVORABLE' },
  { branche: 'ENERGIE', intitule: 'Agent de suivi des stocks – CDD 12 mois', nombre: 1, motif: 'Contrôle des approvisionnements en carburant', date: '2027-12-01', avis: 'EN_ATTENTE' },
];

// [poste (index), prénom, nom, date de réception, pièces vérifiées, étape, notes d'entretien]
type C = [number, string, string, string, boolean, string, number[]?];
const EXTERNES: C[] = [
  [0, 'Bienvenu', 'MALONGA', '2027-09-06', true, 'ENTRETIEN', [4, 3, 3, 4, 5, 4]],
  [0, 'Ruth', 'NGOMA-LOEMBA', '2027-09-07', true, 'PRESELECTIONNEE'],
  [0, 'Dieudonné', 'MAKAYA', '2027-09-09', true, 'NON_RETENUE'],
  [0, 'Prisca', 'TCHICAYA', '2027-09-15', true, 'RECUE'],
  [0, 'Exaucé', 'MOUKALA', '2027-09-17', false, 'RECUE'],
  [1, 'Grâce', 'NKOUKA', '2027-09-08', true, 'ENTRETIEN', [3, 3, 2, 4, 4, 3]],
  [1, 'Aimé', 'BOUKAKA', '2027-09-10', true, 'PRESELECTIONNEE'],
  [1, 'Laetitia', 'MIAKASSISSA', '2027-09-16', false, 'RECUE'],
  [2, 'Jean-Marie', 'LOUZOLO', '2027-09-03', true, 'RETENUE', [5, 4, 5, 4, 4, 5]],
  [2, 'Nadia', 'ITOUA', '2027-09-05', true, 'ENTRETIEN', [4, 4, 3, 3, 4, 4]],
  [2, 'Hervé', 'SAMBOU', '2027-09-12', true, 'NON_RETENUE'],
  [2, 'Carine', 'MBOUNGOU', '2027-09-18', false, 'RECUE'],
];
const tel = (i: number) => `+242 06 ${String(400 + i * 37).padStart(3, '0')} ${String(10 + i * 7).slice(-2)} ${String(20 + i * 3).slice(-2)}`;

export async function seedRecrutement(pool: pg.Pool) {
  const ids: number[] = [];
  for (const p of POSTES) {
    const { rows } = await pool.query(
      `INSERT INTO postes (branche, intitule, nombre, motif, date_souhaitee, avis_budget, created_at) VALUES ($1,$2,$3,$4,$5,$6,'2027-09-15T09:00:00Z') RETURNING id`,
      [p.branche, p.intitule, p.nombre, p.motif, p.date, p.avis]);
    ids.push(rows[0].id);
  }
  let n = 0;
  const ajouter = async (poste: number, prenom: string, nom: string, recu: string, pieces: boolean, etape: string, notes?: number[], personne?: number, contact?: { telephone?: string; email?: string }) => {
    const entretien = notes ? { comprehension: notes[0], technique: notes[1], experience: notes[2], communication: notes[3], disponibilite: notes[4], motivation: notes[5], commentaire: notes.reduce((a, b) => a + b, 0) >= 24 ? 'Profil solide, opérationnel rapidement.' : 'Profil intéressant, quelques points à confirmer.' } : null;
    await pool.query(
      `INSERT INTO candidatures (poste_id, nom, prenom, telephone, email, personne_id, date_reception, pieces_verifiees, etape, entretien, date_entretien, observation, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$7::date + time '10:00')`,
      [ids[poste], nom, prenom, contact?.telephone ?? tel(n), contact?.email ?? `${prenom.toLowerCase().normalize('NFD').replace(/[^a-z]/g, '')}.${nom.toLowerCase().replace(/[^a-z]/g, '')}@gmail.com`,
        personne ?? null, recu, pieces, etape, entretien ? JSON.stringify(entretien) : null, notes ? '2027-09-16' : null,
        etape === 'NON_RETENUE' ? 'Profil éloigné des critères du poste' : etape === 'RETENUE' ? "Proposé à l'autorité habilitée" : null]);
    n++;
  };
  // Stagiaires proposés au recrutement : candidats internes sur le poste de leur branche
  const { rows: internes } = await pool.query(
    `SELECT p.id, p.nom, p.prenom, p.branche, p.telephone, p.email FROM decisions d JOIN personnes p ON p.id = d.personne_id
     WHERE d.proposition = 'Recruter' ORDER BY p.id`);
  for (const s of internes) {
    const k = POSTES.findIndex((p) => p.branche === s.branche);
    await ajouter(k >= 0 ? k : 0, s.prenom, s.nom, '2027-09-17', true, 'PRESELECTIONNEE', undefined, s.id, { telephone: s.telephone, email: s.email });
  }
  for (const c of EXTERNES) await ajouter(...c);
  return n;
}
