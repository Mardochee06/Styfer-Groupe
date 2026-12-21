/**
 * Données de démonstration STYFER Énergie : stocks initiaux, approvisionnements et commandes carburant.
 * Ajoutées uniquement si aucune commande ni mouvement n'existe (jamais d'écrasement en production).
 */
import type pg from 'pg';

export async function seedEnergie(pool: pg.Pool) {
  const { rows } = await pool.query('SELECT count(*)::int n FROM energie_mouvements');
  if (rows[0].n > 0) return;

  // Stocks de démonstration (litres)
  await pool.query(`UPDATE energie_carburants SET stock_litres = 1450, maj_le = '2027-09-18', maj_par = 'Direction Finances' WHERE code = 'ESSENCE'`);
  await pool.query(`UPDATE energie_carburants SET stock_litres = 2200, maj_le = '2027-09-18', maj_par = 'Direction Finances' WHERE code = 'GASOIL'`);
  await pool.query(`UPDATE energie_carburants SET stock_litres = 120, maj_le = '2027-09-18', maj_par = 'Direction Finances' WHERE code = 'PETROLE'`);

  // Approvisionnements initiaux
  const mvts: [string, string, string, number, number | null, number | null, string | null, string | null, string, string][] = [
    ['2027-09-02', 'ESSENCE', 'ENTREE', 2000, 690, 1380000, 'Dépôt SNPC Mpila', 'BL-EN-2701', 'Approvisionnement cuve Super', 'Direction Finances'],
    ['2027-09-02', 'GASOIL', 'ENTREE', 3000, 550, 1650000, 'Dépôt SNPC Mpila', 'BL-EN-2702', 'Approvisionnement cuve Gasoil', 'Direction Finances'],
    ['2027-09-05', 'PETROLE', 'ENTREE', 300, 480, 144000, 'Dépôt SNPC Mpila', 'BL-EN-2703', 'Stock pétrole lampant', 'Secrétariat'],
    ['2027-09-12', 'GASOIL', 'SORTIE_INTERNE', -120, null, null, null, 'INT-GE-09', 'Groupe électrogène siège STYFER', 'Secrétariat'],
  ];
  for (const m of mvts) {
    await pool.query(`INSERT INTO energie_mouvements (date_mvt, carburant_code, type, litres, cout_unitaire, montant_total, fournisseur, reference, note, auteur)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`, m);
  }

  // Commandes d'exemple (livrée, en livraison, nouvelle)
  const client = (await pool.query('SELECT id, nom, telephone FROM clients ORDER BY id LIMIT 1')).rows[0];
  const cmds: [number | null, string, string, string, string, string, number, number, number, string, number, number, string | null, string, string, string | null, string | null, string | null][] = [
    [client?.id ?? null, client?.nom ?? 'Brice MOUKALA', client?.telephone ?? '+242 06 612 34 56', '2027-09-16', 'GASOIL', 'Gasoil (Diesel)', 60, 625, 37500, 'LIVRAISON', 0, 37500, 'Poto-Poto, rue Mbochis', 'Matin (9 h – 12 h)', 'LIVREE', 'Patrick NGOMA', 'ESPECES', '2027-09-16'],
    [null, 'Hôtel Le Fleuve', '+242 05 510 22 18', '2027-09-19', 'GASOIL', 'Gasoil (Diesel)', 150, 625, 93750, 'LIVRAISON', 0, 93750, 'Centre-ville, avenue Foch', 'Dès que possible', 'EN_LIVRAISON', 'Patrick NGOMA', null, null],
    [client?.id ?? null, client?.nom ?? 'Chancelle OKO', client?.telephone ?? '+242 06 845 11 09', '2027-09-20', 'ESSENCE', 'Super (Essence)', 20, 775, 15500, 'LIVRAISON', 2000, 17500, 'Bacongo, près du marché Total', 'Après-midi (14 h – 17 h)', 'NOUVELLE', null, null, null],
    [null, 'Garage Mbemba', '+242 06 401 77 32', '2027-09-20', 'ESSENCE', 'Super (Essence)', 10, 775, 7750, 'RETRAIT', 0, 7750, null, 'Aujourd’hui · 16 h', 'CONFIRMEE', null, null, null],
  ];
  for (const c of cmds) {
    await pool.query(`INSERT INTO commandes_energie (client_id, client_nom, client_tel, date_commande, carburant_code, carburant_nom, litres, prix_litre, sous_total, mode, frais_livraison, total, adresse, creneau, statut, livreur, mode_paiement, paye_le, traite_par, maj_le)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,'Secrétariat',$4)`, c);
  }
}
