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
