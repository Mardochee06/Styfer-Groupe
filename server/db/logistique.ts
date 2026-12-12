/**
 * Données de démonstration Finances & Logistique : budgets mensuels, dépenses, flotte et matériel.
 * Ajoutées seulement si les tables sont vides (jamais d'écrasement en production).
 */
import type pg from 'pg';

const BUDGETS: Record<string, number> = { DIRECTION: 1500000, IMMOBILIER: 900000, AUTO: 1200000, ENERGIE: 1000000, SERVICE: 700000 };

const DEPENSES: [string, string, string, string, string | null, number, string, string | null][] = [
  // date, branche, catégorie, objet, fournisseur, montant, statut, mode
  ['2027-08-03', 'DIRECTION', 'LOYER', 'Loyer du siège · août', 'SCI Plateau', 850000, 'PAYEE', 'VIREMENT'],
  ['2027-08-06', 'AUTO', 'ENTRETIEN', 'Révision du Hilux BZ-482-AF', 'Garage Mbemba', 185000, 'PAYEE', 'ESPECES'],
  ['2027-08-11', 'ENERGIE', 'CARBURANT', 'Gasoil groupe électrogène · site Mpila', 'Station Total Poto-Poto', 240000, 'PAYEE', 'ESPECES'],
  ['2027-08-18', 'IMMOBILIER', 'SERVICES', 'Peinture appartement F3 centre-ville', 'Déco Brazza', 320000, 'PAYEE', 'MOBILE_MONEY'],
  ['2027-08-24', 'SERVICE', 'EQUIPEMENT', 'Tenues et gilets pour 6 agents', 'Textile Congo', 210000, 'PAYEE', 'ESPECES'],
  ['2027-09-02', 'DIRECTION', 'LOYER', 'Loyer du siège · septembre', 'SCI Plateau', 850000, 'PAYEE', 'VIREMENT'],
  ['2027-09-04', 'DIRECTION', 'FOURNITURES', 'Ramettes, cartouches et classeurs', 'Librairie Les Manguiers', 96000, 'PAYEE', 'ESPECES'],
  ['2027-09-08', 'AUTO', 'CARBURANT', 'Carburant véhicules de location · semaine 36', 'Station Puma Moungali', 175000, 'PAYEE', 'MOBILE_MONEY'],
  ['2027-09-10', 'ENERGIE', 'EQUIPEMENT', 'Batteries de remplacement onduleurs', 'Électro Kintélé', 460000, 'PAYEE', 'VIREMENT'],
  ['2027-09-14', 'AUTO', 'ENTRETIEN', 'Pneus avant SUV de prestige', 'Garage Mbemba', 290000, 'APPROUVEE', null],
  ['2027-09-15', 'SERVICE', 'TRANSPORT', 'Transport des agents de nuit · septembre', 'Taxis Bacongo', 120000, 'APPROUVEE', null],
  ['2027-09-16', 'IMMOBILIER', 'SERVICES', 'Plomberie villa Mpila', 'Plomberie Express', 145000, 'DEMANDEE', null],
  ['2027-09-17', 'ENERGIE', 'CARBURANT', 'Gasoil groupe électrogène · site Mpila', 'Station Total Poto-Poto', 260000, 'DEMANDEE', null],
  ['2027-09-18', 'DIRECTION', 'EQUIPEMENT', 'Climatiseur salle de réunion', 'Froid Service Congo', 520000, 'DEMANDEE', null],
  ['2027-09-12', 'AUTO', 'AUTRE', 'Habillage publicitaire des véhicules', 'Imprim’Art', 380000, 'REJETEE', null],
];

const FLOTTE: [string, string, string, number, string | null, string | null, number | null, string, string | null][] = [
  // immatriculation, modèle, branche, km, fin assurance, fin contrôle, prochaine vidange (km), état, note
  ['BZ-482-AF', 'Toyota Hilux double cabine', 'AUTO', 118400, '2027-12-31', '2028-03-15', 120000, 'EN_SERVICE', null],
  ['BZ-117-KC', 'Toyota Land Cruiser Prado', 'DIRECTION', 64200, '2027-10-05', '2028-01-20', 70000, 'EN_SERVICE', 'Véhicule de direction'],
  ['BZ-905-DM', 'Hyundai Tucson', 'AUTO', 41800, '2028-02-28', '2027-09-12', 45000, 'EN_SERVICE', 'Location courte durée'],
  ['BZ-330-PL', 'Mitsubishi L200', 'ENERGIE', 152300, '2027-11-30', '2027-12-10', 152000, 'AU_GARAGE', 'Embrayage à remplacer'],
  ['BZ-761-SG', 'Toyota Hiace (minibus)', 'SERVICE', 97600, '2028-05-31', '2028-04-30', 100000, 'EN_SERVICE', 'Transport des agents'],
];

const MATERIELS: [string, string, string, string | null, number, string, string][] = [
  // désignation, catégorie, branche, n° de série, valeur, acquisition, état
  ['Ordinateur portable HP ProBook', 'Informatique', 'DIRECTION', 'HP-5CG2041', 450000, '2026-11-15', 'BON'],
  ['Ordinateur portable Lenovo ThinkPad', 'Informatique', 'DIRECTION', 'LN-PF3K21', 520000, '2027-02-10', 'BON'],
  ['Imprimante multifonction Canon', 'Informatique', 'DIRECTION', 'CN-MF443', 380000, '2025-06-01', 'USE'],
  ['Téléphone Samsung A54', 'Téléphonie', 'IMMOBILIER', 'SM-A546E-01', 210000, '2027-01-08', 'BON'],
  ['Tablette état des lieux', 'Informatique', 'AUTO', 'TB-T505-02', 180000, '2027-03-20', 'BON'],
  ['Groupe électrogène 20 kVA', 'Énergie', 'ENERGIE', 'GE-20K-7741', 6500000, '2024-09-30', 'BON'],
  ['Onduleur 10 kVA', 'Énergie', 'ENERGIE', 'OND-10K-118', 1900000, '2025-04-12', 'EN_PANNE'],
  ['Talkies-walkies (lot de 6)', 'Sécurité', 'SERVICE', 'MTR-LOT6', 360000, '2026-08-01', 'BON'],
  ['Détecteur de métaux portatif', 'Sécurité', 'SERVICE', 'DM-GP140', 95000, '2026-08-01', 'BON'],
  ['Vidéoprojecteur Epson', 'Informatique', 'DIRECTION', 'EP-X49-33', 320000, '2024-05-15', 'REFORME'],
  ['Climatiseur split 18 000 BTU', 'Mobilier et confort', 'IMMOBILIER', 'LG-S18-901', 420000, '2026-03-02', 'BON'],
];

export async function seedLogistique(pool: pg.Pool) {
  const pers = async (branche: string, rang = 0) => (await pool.query(`SELECT id FROM personnes WHERE branche = $1 AND statut = 'Salarié' AND situation <> 'Sorti' ORDER BY id OFFSET $2 LIMIT 1`, [branche, rang])).rows[0]?.id ?? null;
  for (const mois of ['2027-08', '2027-09', '2027-10'])
    for (const [b, m] of Object.entries(BUDGETS)) await pool.query('INSERT INTO budgets (branche, mois, montant) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING', [b, mois, m]);
  for (const [d, b, cat, objet, f, montant, statut, mode] of DEPENSES) {
    const decide = statut !== 'DEMANDEE';
    await pool.query(`INSERT INTO depenses (date_demande, branche, categorie, objet, fournisseur, montant, statut, demande_par, decide_par, decide_le, motif, paye_le, mode_paiement, piece_ref)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
      [d, b, cat, objet, f, montant, statut, b === 'DIRECTION' ? 'Secrétariat' : 'Direction RH', decide ? 'Direction Finances' : null, decide ? d : null,
        statut === 'REJETEE' ? 'Non prioritaire ce trimestre ; à revoir au budget 2028.' : null, statut === 'PAYEE' ? d : null, mode, statut === 'PAYEE' ? `FAC-${d.slice(2, 4)}${d.slice(5, 7)}-${montant % 997}` : null]);
  }
  for (const [i, [imm, modele, b, km, ass, ctl, vid, etat, note]] of FLOTTE.entries())
    await pool.query('INSERT INTO flotte (immatriculation, modele, branche, chauffeur_id, kilometrage, assurance_fin, controle_fin, vidange_km, etat, note) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',
      [imm, modele, b, await pers(b, i % 2), km, ass, ctl, vid, etat, note]);
  for (const [i, [des, cat, b, serie, valeur, acq, etat]] of MATERIELS.entries())
    await pool.query('INSERT INTO materiels (designation, categorie, branche, affecte_a, numero_serie, valeur, date_acquisition, etat) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)',
      [des, cat, b, etat === 'REFORME' ? null : await pers(b, i % 3), serie, valeur, acq, etat]);
  return DEPENSES.length + FLOTTE.length + MATERIELS.length;
}
