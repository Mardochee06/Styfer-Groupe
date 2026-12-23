-- Tables ajoutées après la mise en ligne : créées sans toucher aux données existantes.
-- Fiche de suivi hebdomadaire du stagiaire (guide missions RH 3.11 C).
CREATE TABLE IF NOT EXISTS suivis_hebdo (
  id SERIAL PRIMARY KEY,
  personne_id INT NOT NULL REFERENCES personnes(id) ON DELETE CASCADE,
  semaine DATE NOT NULL, -- lundi de la semaine suivie
  appreciation TEXT NOT NULL CHECK (appreciation IN ('BONNE','CORRECTE','DIFFICILE')),
  activites TEXT, competences TEXT, points_positifs TEXT, difficultes TEXT, objectifs TEXT,
  tuteur TEXT, saisi_par TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (personne_id, semaine)
);

-- Recrutement (guide missions RH 3.10) : postes autorisés puis registre des candidatures.
CREATE TABLE IF NOT EXISTS postes (
  id SERIAL PRIMARY KEY,
  branche TEXT NOT NULL,
  intitule TEXT NOT NULL,
  nombre INT NOT NULL DEFAULT 1 CHECK (nombre > 0),
  motif TEXT,
  date_souhaitee DATE,
  avis_budget TEXT NOT NULL DEFAULT 'EN_ATTENTE' CHECK (avis_budget IN ('EN_ATTENTE','FAVORABLE','DEFAVORABLE')),
  cloture BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS candidatures (
  id SERIAL PRIMARY KEY,
  poste_id INT NOT NULL REFERENCES postes(id) ON DELETE CASCADE,
  nom TEXT NOT NULL, prenom TEXT NOT NULL, telephone TEXT, email TEXT,
  personne_id INT REFERENCES personnes(id) ON DELETE SET NULL, -- stagiaire 2027 qui postule
  date_reception DATE NOT NULL,
  pieces_verifiees BOOLEAN NOT NULL DEFAULT false,
  etape TEXT NOT NULL DEFAULT 'RECUE' CHECK (etape IN ('RECUE','PRESELECTIONNEE','ENTRETIEN','RETENUE','NON_RETENUE')),
  entretien JSONB, -- notes de la grille d'entretien (0 à 5) + commentaire
  date_entretien DATE,
  observation TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Bilan mensuel RH (Tableau de bord mensuel) : préparé par le DG RH, visé par le DG Finances.
CREATE TABLE IF NOT EXISTS bilans (
  mois TEXT PRIMARY KEY CHECK (mois ~ '^\d{4}-\d{2}$'), -- AAAA-MM
  actions TEXT, difficultes TEXT, mesures TEXT, priorites TEXT,
  commentaires JSONB NOT NULL DEFAULT '{}', -- commentaire par indicateur
  statut TEXT NOT NULL DEFAULT 'BROUILLON' CHECK (statut IN ('BROUILLON','TRANSMIS','VISE')),
  prepare_par TEXT, transmis_le DATE, vise_par TEXT, vise_le DATE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Formations (guide missions RH 3.8) : plan, autorisation du coût, émargement, évaluation.
CREATE TABLE IF NOT EXISTS formations (
  id SERIAL PRIMARY KEY,
  intitule TEXT NOT NULL,
  objectif TEXT,                         -- objectif opérationnel
  public_cible TEXT,
  branche TEXT,                          -- NULL : toutes les branches
  priorite TEXT NOT NULL DEFAULT 'NORMALE' CHECK (priorite IN ('SECURITE','HAUTE','NORMALE')),
  formateur TEXT, lieu TEXT,
  date_debut DATE NOT NULL,
  duree TEXT,                            -- ex. « 2 jours »
  cout INT NOT NULL DEFAULT 0,           -- FCFA
  avis_budget TEXT NOT NULL DEFAULT 'EN_ATTENTE' CHECK (avis_budget IN ('EN_ATTENTE','FAVORABLE','DEFAVORABLE')),
  statut TEXT NOT NULL DEFAULT 'PLANIFIEE' CHECK (statut IN ('PLANIFIEE','REALISEE','ANNULEE')),
  bilan TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS formation_participants (
  formation_id INT NOT NULL REFERENCES formations(id) ON DELETE CASCADE,
  personne_id INT NOT NULL REFERENCES personnes(id) ON DELETE CASCADE,
  present BOOLEAN,                       -- feuille d'émargement
  objectifs TEXT CHECK (objectifs IN ('OUI','PARTIEL','NON')), -- objectifs atteints ?
  commentaire TEXT,
  PRIMARY KEY (formation_id, personne_id)
);

-- Dossier individuel, fiche 9 : mouvements et changements (poste, affectation, sortie…).
CREATE TABLE IF NOT EXISTS mouvements (
  id SERIAL PRIMARY KEY,
  personne_id INT NOT NULL REFERENCES personnes(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('CHANGEMENT_POSTE','AFFECTATION','SORTIE','AUTRE')),
  ancienne TEXT, nouvelle TEXT, justificatif TEXT, auteur TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- Fiches 9 (clôture du dossier) et 10 (contrôle final) : une sortie par personne.
CREATE TABLE IF NOT EXISTS sorties (
  personne_id INT PRIMARY KEY REFERENCES personnes(id) ON DELETE CASCADE,
  date_sortie DATE NOT NULL,
  motif TEXT NOT NULL,                   -- formulation administrative neutre
  entretien_fin BOOLEAN NOT NULL DEFAULT false,
  documents_remis TEXT,
  materiel_restitue BOOLEAN NOT NULL DEFAULT false,
  archive TEXT,                          -- emplacement d'archivage
  controle JSONB NOT NULL DEFAULT '{}',  -- contrôle final (fiche 10)
  observations TEXT,
  statut TEXT NOT NULL DEFAULT 'EN_COURS' CHECK (statut IN ('EN_COURS','CLOTURE')),
  prepare_par TEXT, cloture_par TEXT, cloture_le DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Fiche de signalement de retard (classeur « Suivi des présences ») : constat factuel, explications, suite.
CREATE TABLE IF NOT EXISTS signalements_retard (
  id SERIAL PRIMARY KEY,
  personne_id INT NOT NULL REFERENCES personnes(id) ON DELETE CASCADE,
  jour DATE NOT NULL,
  horaire_prevu TIME NOT NULL DEFAULT '08:00',
  heure_constatee TIME NOT NULL,
  prevenu BOOLEAN NOT NULL DEFAULT false,  -- information donnée à l'avance ?
  explication TEXT, observation TEXT, suite TEXT,
  statut TEXT NOT NULL DEFAULT 'OUVERT' CHECK (statut IN ('OUVERT','CLOS')),
  redige_par TEXT, clos_par TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (personne_id, jour)
);
-- Fiche journalière : transmise par le responsable du pointage, visée par la Direction RH.
CREATE TABLE IF NOT EXISTS feuilles_jour (
  jour DATE PRIMARY KEY,
  observations TEXT,
  transmis_par TEXT, transmis_le TIMESTAMPTZ,
  vise_par TEXT, vise_le DATE
);

-- Entretiens périodiques d'évaluation des salariés (guide missions RH 3.9).
CREATE TABLE IF NOT EXISTS entretiens (
  id SERIAL PRIMARY KEY,
  personne_id INT NOT NULL REFERENCES personnes(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('PERIODIQUE','FIN_ESSAI','AVANT_RENOUVELLEMENT')),
  periode TEXT NOT NULL,                 -- période évaluée
  date_entretien DATE NOT NULL,
  evaluateur TEXT NOT NULL,              -- responsable évaluateur
  criteres JSONB NOT NULL DEFAULT '{}',  -- { cle: { niveau, faits } }
  reussites TEXT, difficultes TEXT, besoins_formation TEXT, objectifs TEXT,
  prochain_point DATE,
  statut TEXT NOT NULL DEFAULT 'PLANIFIE' CHECK (statut IN ('PLANIFIE','REALISE','SIGNE','VISE')),
  connaissance_le DATE, commentaire_collab TEXT,   -- prise de connaissance du collaborateur
  vise_par TEXT, vise_le DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Parcours d'intégration d'une personne recrutée (guide missions RH 3.12 C-D, gouvernance 3.8).
CREATE TABLE IF NOT EXISTS integrations (
  personne_id INT PRIMARY KEY REFERENCES personnes(id) ON DELETE CASCADE,
  date_prise_fonction DATE NOT NULL,
  responsable_accueil TEXT,
  controle JSONB NOT NULL DEFAULT '{}',  -- liste de contrôle avant intégration
  etapes JSONB NOT NULL DEFAULT '{}',    -- { J1|S1|S2|S3|S4: { le, par, note } }
  points_forts TEXT, competences TEXT, difficultes TEXT, actions TEXT,
  appreciation TEXT CHECK (appreciation IN ('TRES_SATISFAISANT','SATISFAISANT','A_RENFORCER','NON_EVALUE')),
  observations_personne TEXT, prochain_point DATE,
  statut TEXT NOT NULL DEFAULT 'EN_COURS' CHECK (statut IN ('EN_COURS','TERMINE')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Photo de profil des comptes (image JPEG 256 px en data URL ; NULL = avatar par défaut).
ALTER TABLE utilisateurs ADD COLUMN IF NOT EXISTS photo TEXT;

-- Pièces justificatives numérisées (une par pièce de la check-list ; PDF ou image, 4 Mo max).
CREATE TABLE IF NOT EXISTS pieces_fichiers (
  piece_id INT PRIMARY KEY REFERENCES pieces(id) ON DELETE CASCADE,
  nom TEXT NOT NULL,
  type TEXT NOT NULL,
  taille INT NOT NULL,
  contenu BYTEA NOT NULL,
  depose_par TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Traitement d'un manquement (guide missions RH 3.9 C) : faits, explications, vérifications,
-- transmission à l'autorité compétente, décision, notification. Dossier confidentiel (Direction RH).
CREATE TABLE IF NOT EXISTS procedures_disciplinaires (
  id SERIAL PRIMARY KEY,
  personne_id INT NOT NULL REFERENCES personnes(id) ON DELETE CASCADE,
  nature TEXT NOT NULL,
  date_faits DATE NOT NULL,
  lieu TEXT,
  faits TEXT NOT NULL,
  elements TEXT,
  signale_par TEXT NOT NULL,
  statut TEXT NOT NULL DEFAULT 'OUVERTE' CHECK (statut IN ('OUVERTE','EXPLICATIONS','EXAMEN','TRANSMISE','DECIDEE','CLOSE')),
  demande_le DATE, date_limite DATE,
  explications TEXT, explications_le DATE, sans_reponse BOOLEAN NOT NULL DEFAULT false,
  verifications JSONB NOT NULL DEFAULT '{}',
  avis_rh TEXT, transmis_le DATE, autorite TEXT,
  decision TEXT CHECK (decision IN ('SANS_SUITE','RAPPEL','AVERTISSEMENT','BLAME','MISE_A_PIED','LICENCIEMENT')),
  jours_mise_a_pied INT, motifs_decision TEXT, decide_le DATE,
  notifie_le DATE, mode_notification TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Demandes internes (guide missions RH 3.7 A et D) : demande écrite, analyse RH, avis
-- finances/logistique si la demande a un coût, décision de l'autorité habilitée, exécution et archivage.
CREATE TABLE IF NOT EXISTS demandes_internes (
  id SERIAL PRIMARY KEY,
  date_demande DATE NOT NULL,
  service TEXT NOT NULL,
  demandeur TEXT NOT NULL,
  personne_id INT REFERENCES personnes(id) ON DELETE SET NULL,
  categorie TEXT NOT NULL,
  objet TEXT NOT NULL,
  motif TEXT NOT NULL,
  pieces TEXT,
  cout NUMERIC,
  statut TEXT NOT NULL DEFAULT 'SOUMISE' CHECK (statut IN ('SOUMISE','AVIS_DAF','A_DECIDER','ACCORDEE','REFUSEE','CLOSE')),
  saisi_par TEXT NOT NULL,
  avis_rh TEXT, analyse_par TEXT, analyse_le DATE,
  avis_daf TEXT CHECK (avis_daf IN ('FAVORABLE','DEFAVORABLE')), avis_daf_motif TEXT, avis_daf_le DATE,
  decision TEXT CHECK (decision IN ('ACCORDEE','REFUSEE')), autorite TEXT, decision_motif TEXT, concertation TEXT, decide_le DATE,
  execution TEXT, notifie_le DATE, archive_par TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Suivi des carrières (guide missions RH 3.9 B) : proposition d'évolution motivée, fondée sur un
-- poste existant et des compétences vérifiées en entretien, soumise à validation. Jamais automatique.
CREATE TABLE IF NOT EXISTS propositions_evolution (
  id SERIAL PRIMARY KEY,
  personne_id INT NOT NULL REFERENCES personnes(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('PROMOTION','REVALORISATION')),
  poste_id INT REFERENCES postes(id) ON DELETE SET NULL,
  entretien_id INT REFERENCES entretiens(id) ON DELETE SET NULL,
  fonction_actuelle TEXT, branche_actuelle TEXT, salaire_actuel INT,
  fonction_proposee TEXT, branche_proposee TEXT, salaire_propose INT,
  motivation TEXT NOT NULL,
  date_effet DATE NOT NULL,
  statut TEXT NOT NULL DEFAULT 'A_DECIDER' CHECK (statut IN ('AVIS_DAF','A_DECIDER','ACCEPTEE','REFUSEE')),
  propose_par TEXT NOT NULL, propose_le DATE NOT NULL,
  avis_daf TEXT CHECK (avis_daf IN ('FAVORABLE','DEFAVORABLE')), avis_daf_motif TEXT, avis_daf_le DATE,
  autorite TEXT, decision_motif TEXT, concertation TEXT, decide_le DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Plan prévisionnel de recrutement (guide 3.10 D) : budget mensuel prévu par poste (FCFA brut par personne).
ALTER TABLE postes ADD COLUMN IF NOT EXISTS budget_mensuel INT;

-- Espace client, étape 2 : comptes clients (téléphone + code à 4 chiffres) et demandes des clients
-- (visites, réservations, locations, essais, devis, commandes, rendez-vous), reçues par l'équipe STYFER.
CREATE TABLE IF NOT EXISTS clients (
  id SERIAL PRIMARY KEY,
  nom TEXT NOT NULL,
  telephone TEXT NOT NULL UNIQUE,
  code_hash TEXT NOT NULL,
  essais_echoues INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS demandes_clients (
  id SERIAL PRIMARY KEY,
  client_id INT NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  date_demande DATE NOT NULL,
  branche TEXT NOT NULL CHECK (branche IN ('IMMOBILIER','AUTO','SERVICE','ONLINE','FINANCE')),
  type TEXT NOT NULL CHECK (type IN ('VISITE','RESERVATION','LOCATION','ESSAI','DEVIS','COMMANDE','RENDEZ_VOUS')),
  objet TEXT NOT NULL,
  details TEXT NOT NULL,
  montant_estime INT,
  date_souhaitee DATE,
  statut TEXT NOT NULL DEFAULT 'NOUVELLE' CHECK (statut IN ('NOUVELLE','EN_COURS','CONFIRMEE','TERMINEE','ANNULEE')),
  pris_par TEXT,
  rdv_le DATE,
  rdv_heure TEXT,
  montant_confirme INT,
  message_staff TEXT,
  annule_par TEXT,
  motif_annulation TEXT,
  paye_le DATE,
  paiement_operateur TEXT,
  paiement_ref TEXT,
  maj_le DATE
);
CREATE INDEX IF NOT EXISTS demandes_clients_client ON demandes_clients(client_id);

-- Publications de la vitrine client (gérées par l'équipe) : biens immobiliers, véhicules et affiches
-- publicitaires. Le contenu suit le format affiché par la vitrine (JSONB) ; photos et vidéos envoyées
-- depuis l'application sont rangées dans vitrine_medias.
CREATE TABLE IF NOT EXISTS vitrine_elements (
  id SERIAL PRIMARY KEY,
  genre TEXT NOT NULL CHECK (genre IN ('BIEN','VEHICULE','AFFICHE')),
  contenu JSONB NOT NULL,
  publie BOOLEAN NOT NULL DEFAULT true,
  ordre INT NOT NULL DEFAULT 0,
  debut DATE,
  fin DATE,
  maj_le DATE,
  maj_par TEXT
);
CREATE TABLE IF NOT EXISTS vitrine_medias (
  id SERIAL PRIMARY KEY,
  mime TEXT NOT NULL,
  nom TEXT NOT NULL,
  taille INT NOT NULL,
  data BYTEA NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Espace client, étape 3 : STYFER Finance. Dossier de prêt (demande en ligne, étude en agence, décision
-- du DG Finances, signature et décaissement en agence) et échéancier des remboursements.
CREATE TABLE IF NOT EXISTS prets (
  id SERIAL PRIMARY KEY,
  client_id INT NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  date_demande DATE NOT NULL,
  montant INT NOT NULL,
  duree INT NOT NULL,
  taux_mensuel NUMERIC(5,4) NOT NULL,
  frais_dossier INT NOT NULL,
  mensualite INT NOT NULL,
  projet TEXT NOT NULL,
  activite TEXT NOT NULL,
  employeur TEXT,
  revenus INT NOT NULL,
  charges INT NOT NULL DEFAULT 0,
  statut TEXT NOT NULL DEFAULT 'DEMANDE' CHECK (statut IN ('DEMANDE','ETUDE','A_DECIDER','ACCORDE','EN_COURS','SOLDE','REFUSE','ANNULE')),
  suivi_par TEXT,
  rdv_le DATE,
  rdv_heure TEXT,
  pieces JSONB NOT NULL DEFAULT '{}',
  avis_etude TEXT,
  decide_par TEXT,
  decide_le DATE,
  motif TEXT,
  signe_le DATE,
  decaisse_mode TEXT,
  annule_par TEXT,
  maj_le DATE
);
CREATE TABLE IF NOT EXISTS echeances_pret (
  id SERIAL PRIMARY KEY,
  pret_id INT NOT NULL REFERENCES prets(id) ON DELETE CASCADE,
  numero INT NOT NULL,
  date_echeance DATE NOT NULL,
  montant INT NOT NULL,
  capital INT NOT NULL,
  interets INT NOT NULL,
  paye_le DATE,
  mode TEXT,
  encaisse_par TEXT,
  UNIQUE (pret_id, numero)
);

-- Notifications WhatsApp aux clients : confirmations, rappels de rendez-vous, échéances de prêt et retards.
-- Envoi automatique par l'API WhatsApp Business si elle est configurée, sinon envoi en un geste par l'équipe.
CREATE TABLE IF NOT EXISTS notifications (
  id SERIAL PRIMARY KEY,
  cle TEXT NOT NULL UNIQUE,
  client_id INT NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  ref TEXT,
  lien TEXT,
  message TEXT NOT NULL,
  cree_le DATE NOT NULL,
  statut TEXT NOT NULL DEFAULT 'A_ENVOYER' CHECK (statut IN ('A_ENVOYER','ENVOYEE','ECHEC','IGNOREE')),
  canal TEXT,
  envoye_le TIMESTAMPTZ,
  envoye_par TEXT,
  erreur TEXT
);
CREATE INDEX IF NOT EXISTS notifications_statut ON notifications(statut);

-- Finances & Logistique (interne, DG Finances & Logistique) : dépenses avec budget mensuel par branche,
-- flotte de véhicules de l'entreprise, inventaire du matériel.
CREATE TABLE IF NOT EXISTS depenses (
  id SERIAL PRIMARY KEY,
  date_demande DATE NOT NULL,
  branche TEXT NOT NULL,
  categorie TEXT NOT NULL CHECK (categorie IN ('FOURNITURES','CARBURANT','ENTRETIEN','LOYER','EQUIPEMENT','TRANSPORT','SERVICES','AUTRE')),
  objet TEXT NOT NULL,
  fournisseur TEXT,
  montant INT NOT NULL CHECK (montant > 0),
  statut TEXT NOT NULL DEFAULT 'DEMANDEE' CHECK (statut IN ('DEMANDEE','APPROUVEE','PAYEE','REJETEE')),
  demande_par TEXT NOT NULL,
  decide_par TEXT, decide_le DATE, motif TEXT,
  paye_le DATE, mode_paiement TEXT, piece_ref TEXT,
  vehicule_id INT
);
CREATE TABLE IF NOT EXISTS budgets (
  branche TEXT NOT NULL,
  mois TEXT NOT NULL,            -- AAAA-MM
  montant INT NOT NULL CHECK (montant >= 0),
  PRIMARY KEY (branche, mois)
);
CREATE TABLE IF NOT EXISTS flotte (
  id SERIAL PRIMARY KEY,
  immatriculation TEXT NOT NULL UNIQUE,
  modele TEXT NOT NULL,
  branche TEXT NOT NULL,
  chauffeur_id INT REFERENCES personnes(id) ON DELETE SET NULL,
  kilometrage INT NOT NULL DEFAULT 0,
  assurance_fin DATE,
  controle_fin DATE,
  vidange_km INT,
  etat TEXT NOT NULL DEFAULT 'EN_SERVICE' CHECK (etat IN ('EN_SERVICE','AU_GARAGE','HORS_SERVICE')),
  note TEXT
);
CREATE TABLE IF NOT EXISTS materiels (
  id SERIAL PRIMARY KEY,
  designation TEXT NOT NULL,
  categorie TEXT NOT NULL,
  branche TEXT NOT NULL,
  affecte_a INT REFERENCES personnes(id) ON DELETE SET NULL,
  numero_serie TEXT,
  valeur INT,
  date_acquisition DATE,
  etat TEXT NOT NULL DEFAULT 'BON' CHECK (etat IN ('BON','USE','EN_PANNE','REFORME'))
);

-- Rôle « Service informatique » (contenu du site et publications de la vitrine) et paramètres réglables :
-- 'pret' (conditions des prêts, DG Finances) et 'site' (coordonnées et tarifs affichés, Service informatique).
ALTER TABLE utilisateurs DROP CONSTRAINT IF EXISTS utilisateurs_role_check;
ALTER TABLE utilisateurs ADD CONSTRAINT utilisateurs_role_check CHECK (role IN ('DRH','DAF','SECRETARIAT','INFORMATIQUE'));
CREATE TABLE IF NOT EXISTS parametres (
  cle TEXT PRIMARY KEY,
  valeur JSONB NOT NULL,
  maj_le DATE,
  maj_par TEXT
);

-- Comptes de l'équipe gérés par le Service informatique : compte actif ou désactivé, mot de passe
-- provisoire à changer à la première connexion, dernière connexion.
ALTER TABLE utilisateurs ADD COLUMN IF NOT EXISTS actif BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE utilisateurs ADD COLUMN IF NOT EXISTS doit_changer BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE utilisateurs ADD COLUMN IF NOT EXISTS derniere_connexion TIMESTAMPTZ;

-- Photo du personnel (image réduite par le navigateur, en data URL) et rôle « Personnel STYFER » :
-- un compte de collaborateur est rattaché à sa fiche du registre et ne voit que ses propres informations.
ALTER TABLE personnes ADD COLUMN IF NOT EXISTS photo TEXT;
ALTER TABLE utilisateurs ADD COLUMN IF NOT EXISTS personne_id INT REFERENCES personnes(id) ON DELETE SET NULL;
CREATE UNIQUE INDEX IF NOT EXISTS utilisateurs_personne ON utilisateurs(personne_id) WHERE personne_id IS NOT NULL;
ALTER TABLE utilisateurs DROP CONSTRAINT IF EXISTS utilisateurs_role_check;
ALTER TABLE utilisateurs ADD CONSTRAINT utilisateurs_role_check CHECK (role IN ('DRH','DAF','SECRETARIAT','INFORMATIQUE','EMPLOYE'));
ALTER TABLE personnes ADD COLUMN IF NOT EXISTS photo_mini TEXT;  -- vignette ~96 px pour les listes

-- STYFER Énergie : vente et livraison de carburant au litre, approvisionnement sur mesure, stock et mouvements.
ALTER TABLE demandes_clients DROP CONSTRAINT IF EXISTS demandes_clients_branche_check;
ALTER TABLE demandes_clients ADD CONSTRAINT demandes_clients_branche_check CHECK (branche IN ('IMMOBILIER','AUTO','ENERGIE','SERVICE','ONLINE','FINANCE'));

CREATE TABLE IF NOT EXISTS energie_carburants (
  code TEXT PRIMARY KEY,
  nom TEXT NOT NULL,
  prix_litre INT NOT NULL CHECK (prix_litre >= 0),
  stock_litres NUMERIC(10,1) NOT NULL DEFAULT 0 CHECK (stock_litres >= 0),
  seuil_alerte INT NOT NULL DEFAULT 200 CHECK (seuil_alerte >= 0),
  actif BOOLEAN NOT NULL DEFAULT true,
  ordre INT NOT NULL DEFAULT 0,
  maj_le DATE,
  maj_par TEXT
);
INSERT INTO energie_carburants (code, nom, prix_litre, stock_litres, seuil_alerte, actif, ordre) VALUES
  ('ESSENCE', 'Super (Essence)', 775, 0, 250, true, 1),
  ('GASOIL', 'Gasoil (Diesel)', 625, 0, 300, true, 2),
  ('PETROLE', 'Pétrole lampant', 550, 0, 150, true, 3)
ON CONFLICT (code) DO NOTHING;

CREATE TABLE IF NOT EXISTS commandes_energie (
  id SERIAL PRIMARY KEY,
  client_id INT REFERENCES clients(id) ON DELETE SET NULL,
  client_nom TEXT NOT NULL,
  client_tel TEXT NOT NULL,
  date_commande DATE NOT NULL,
  carburant_code TEXT NOT NULL REFERENCES energie_carburants(code),
  carburant_nom TEXT NOT NULL,
  litres NUMERIC(10,1) NOT NULL CHECK (litres > 0),
  prix_litre INT NOT NULL CHECK (prix_litre >= 0),
  sous_total INT NOT NULL CHECK (sous_total >= 0),
  mode TEXT NOT NULL CHECK (mode IN ('LIVRAISON','RETRAIT')),
  frais_livraison INT NOT NULL DEFAULT 0 CHECK (frais_livraison >= 0),
  total INT NOT NULL CHECK (total >= 0),
  adresse TEXT,
  creneau TEXT,
  notes TEXT,
  statut TEXT NOT NULL DEFAULT 'NOUVELLE' CHECK (statut IN ('NOUVELLE','CONFIRMEE','EN_LIVRAISON','PRETE','LIVREE','ANNULEE')),
  livreur TEXT,
  mode_paiement TEXT CHECK (mode_paiement IN ('ESPECES','MOBILE_MONEY','VIREMENT')),
  paye_le DATE,
  message_staff TEXT,
  annule_par TEXT,
  motif_annulation TEXT,
  traite_par TEXT,
  maj_le DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS commandes_energie_client ON commandes_energie(client_id);

CREATE TABLE IF NOT EXISTS energie_mouvements (
  id SERIAL PRIMARY KEY,
  date_mvt DATE NOT NULL,
  carburant_code TEXT NOT NULL REFERENCES energie_carburants(code),
  type TEXT NOT NULL CHECK (type IN ('ENTREE','SORTIE_COMMANDE','SORTIE_INTERNE','AJUSTEMENT')),
  litres NUMERIC(10,1) NOT NULL,
  cout_unitaire INT,
  montant_total INT,
  fournisseur TEXT,
  reference TEXT,
  commande_id INT REFERENCES commandes_energie(id) ON DELETE SET NULL,
  note TEXT,
  auteur TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Notifications internes entre collaborateurs et directions (consignes de travail, rappels, accusé de lecture).
CREATE TABLE IF NOT EXISTS notifications_internes (
  id SERIAL PRIMARY KEY,
  expediteur_id INT NOT NULL REFERENCES utilisateurs(id) ON DELETE CASCADE,
  destinataire_id INT NOT NULL REFERENCES utilisateurs(id) ON DELETE CASCADE,
  objet TEXT NOT NULL,
  message TEXT NOT NULL,
  priorite TEXT NOT NULL DEFAULT 'NORMALE' CHECK (priorite IN ('NORMALE','URGENTE')),
  lu_le TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS notifs_internes_dest ON notifications_internes(destinataire_id, lu_le);

-- Rapports journaliers de fin de journée : soumis par le personnel (EMPLOYE), visés/commentés par DRH et Secrétariat.
CREATE TABLE IF NOT EXISTS rapports_journaliers (
  id SERIAL PRIMARY KEY,
  personne_id INT NOT NULL REFERENCES personnes(id) ON DELETE CASCADE,
  jour DATE NOT NULL,
  activites TEXT NOT NULL,
  difficultes TEXT,
  priorites_demain TEXT,
  piece_nom TEXT,
  piece_type TEXT,
  piece_contenu BYTEA,
  statut TEXT NOT NULL DEFAULT 'SOUMIS' CHECK (statut IN ('SOUMIS','A_COMPLETER','VISE')),
  commentaire_direction TEXT,
  vise_par TEXT,
  vise_le DATE,
  soumis_le TIMESTAMPTZ NOT NULL DEFAULT now(),
  maj_le TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (personne_id, jour)
);
CREATE INDEX IF NOT EXISTS rapports_jour_idx ON rapports_journaliers(jour);

-- Publications de profils STYFER Service (agents de sécurité et dames de ménage) sur la vitrine client.
ALTER TABLE vitrine_elements DROP CONSTRAINT IF EXISTS vitrine_elements_genre_check;
ALTER TABLE vitrine_elements ADD CONSTRAINT vitrine_elements_genre_check CHECK (genre IN ('BIEN','VEHICULE','AFFICHE','AGENT'));
