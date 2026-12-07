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
