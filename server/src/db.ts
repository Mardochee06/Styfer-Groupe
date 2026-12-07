import pg from 'pg';

// Les dates SQL (DATE) sont renvoyées en chaîne 'AAAA-MM-JJ' pour éviter les décalages de fuseau horaire
pg.types.setTypeParser(1082, (v) => v);
pg.types.setTypeParser(1700, (v) => (v === null ? null : Number(v))); // NUMERIC -> number

const url = process.env.DATABASE_URL;
export const pool = new pg.Pool({
  connectionString: url,
  ssl: url?.includes('sslmode=require') ? { rejectUnauthorized: false } : undefined,
  max: 5,
});

export const q = async <T = any>(text: string, params: unknown[] = []) => (await pool.query(text, params)).rows as T[];
export const one = async <T = any>(text: string, params: unknown[] = []) => (await q<T>(text, params))[0];

/** Date "du jour" : simulée en démo (DEMO_TODAY), sinon la vraie date. */
export const today = () => process.env.DEMO_TODAY || new Date().toISOString().slice(0, 10);

export const journal = (domaine: string, message: string, auteur: string) =>
  pool.query('INSERT INTO journal (domaine, message, auteur, created_at) VALUES ($1,$2,$3, $4::date + now()::time)', [domaine, message, auteur, today()]);
