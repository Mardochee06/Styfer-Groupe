-- STYFER GROUPE · Module RH · schéma Postgres
DROP TABLE IF EXISTS parametres, depenses, budgets, flotte, materiels, notifications, echeances_pret, prets, vitrine_elements, vitrine_medias, demandes_clients, clients, propositions_evolution, demandes_internes, procedures_disciplinaires, pieces_fichiers, integrations, entretiens, feuilles_jour, signalements_retard, sorties, mouvements, formation_participants, formations, bilans, candidatures, postes, suivis_hebdo, journal, documents, decisions, evaluations, absences, presences, echeances, pieces, personnes, utilisateurs CASCADE;

CREATE TABLE utilisateurs (
  id SERIAL PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  mot_de_passe TEXT NOT NULL,
  nom TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('DRH','DAF','SECRETARIAT','INFORMATIQUE','EMPLOYE')),
  titre TEXT NOT NULL
);

-- Une personne = une fiche unique (registre + dossier individuel)
CREATE TABLE personnes (
  id SERIAL PRIMARY KEY,
  ref TEXT UNIQUE NOT NULL,              -- STYFER-RH-DIP-0001
  nom TEXT NOT NULL,
  prenom TEXT NOT NULL,
  sexe TEXT CHECK (sexe IN ('F','M')),
  date_naissance DATE,
  telephone TEXT,
  email TEXT,
  adresse TEXT,
  branche TEXT NOT NULL,                 -- DIRECTION, IMMOBILIER, AUTO, ENERGIE, SERVICE
  fonction TEXT NOT NULL,
  statut TEXT NOT NULL,                  -- Salarié, Stagiaire, Prestataire
  type_contrat TEXT NOT NULL,            -- CDI, CDD, Convention de stage, Prestation
  date_entree DATE NOT NULL,
  date_fin DATE,
  encadreur_id INT REFERENCES personnes(id),
  situation TEXT NOT NULL DEFAULT 'En activité',  -- En activité, Suspendu / absent, Sorti
  salaire INT,                           -- FCFA brut mensuel (ou gratification)
  etablissement TEXT,                    -- stagiaires
  formation TEXT,                        -- stagiaires
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Check-list d'ouverture du dossier (fiche 3 du dossier individuel)
CREATE TABLE pieces (
  id SERIAL PRIMARY KEY,
  personne_id INT NOT NULL REFERENCES personnes(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  libelle TEXT NOT NULL,
  recu BOOLEAN NOT NULL DEFAULT false,
  date_verif DATE,
  UNIQUE (personne_id, code)
);

CREATE TABLE presences (
  id SERIAL PRIMARY KEY,
  personne_id INT NOT NULL REFERENCES personnes(id) ON DELETE CASCADE,
  jour DATE NOT NULL,
  statut TEXT NOT NULL CHECK (statut IN ('PRESENT','RETARD','ABSENT','CONGE')),
  heure_arrivee TIME,
  heure_depart TIME,
  motif TEXT,
  UNIQUE (personne_id, jour)
);

-- Absences / congés avec circuit de validation (guide 3.7)
CREATE TABLE absences (
  id SERIAL PRIMARY KEY,
  personne_id INT NOT NULL REFERENCES personnes(id) ON DELETE CASCADE,
  type TEXT NOT NULL,                    -- Congé, Absence justifiée, Maladie, Autorisation
  date_debut DATE NOT NULL,
  date_fin DATE NOT NULL,
  motif TEXT,
  justificatif BOOLEAN DEFAULT false,
  impact_finances BOOLEAN DEFAULT false, -- si vrai : avis du DG finances requis
  statut TEXT NOT NULL DEFAULT 'SOUMISE', -- SOUMISE, ANALYSE_RH, AVIS_DAF, VALIDEE, REFUSEE
  historique JSONB NOT NULL DEFAULT '[]',
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE echeances (
  id SERIAL PRIMARY KEY,
  personne_id INT NOT NULL REFERENCES personnes(id) ON DELETE CASCADE,
  nature TEXT NOT NULL,
  date_prevue DATE NOT NULL,
  action TEXT,
  responsable TEXT,
  fait BOOLEAN NOT NULL DEFAULT false
);

-- Grille d'évaluation des stagiaires (section 8.3 du dossier de gouvernance), notes /20
CREATE TABLE evaluations (
  id SERIAL PRIMARY KEY,
  personne_id INT NOT NULL REFERENCES personnes(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('INTERMEDIAIRE','FINALE')),
  date_eval DATE NOT NULL,
  evaluateur TEXT,
  discipline NUMERIC(4,1), comportement NUMERIC(4,1), technique NUMERIC(4,1),
  apprentissage NUMERIC(4,1), equipe NUMERIC(4,1), initiative NUMERIC(4,1), qualite NUMERIC(4,1),
  commentaire TEXT,
  UNIQUE (personne_id, type)
);

CREATE TABLE decisions (
  id SERIAL PRIMARY KEY,
  personne_id INT UNIQUE NOT NULL REFERENCES personnes(id) ON DELETE CASCADE,
  proposition TEXT NOT NULL,             -- Recruter, Prolonger, Ne pas retenir
  poste_propose TEXT,
  avis_budget TEXT DEFAULT 'EN_ATTENTE', -- EN_ATTENTE, FAVORABLE, DEFAVORABLE
  statut TEXT NOT NULL DEFAULT 'PROPOSEE', -- PROPOSEE, VALIDEE, REJETEE
  commentaire TEXT,
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE documents (
  id SERIAL PRIMARY KEY,
  ref TEXT UNIQUE NOT NULL,              -- STYFER-RH-CT-0001
  modele TEXT NOT NULL,
  personne_id INT REFERENCES personnes(id) ON DELETE SET NULL,
  cree_par TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE journal (
  id SERIAL PRIMARY KEY,
  domaine TEXT NOT NULL,
  message TEXT NOT NULL,
  auteur TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);
