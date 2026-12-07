/**
 * Crée le schéma de la base.
 * npm run db:setup            → ne fait rien si les tables existent déjà (sans danger en production)
 * npm run db:setup -- --force → supprime et recrée toutes les tables
 */
import 'dotenv/config';
import { readFileSync } from 'node:fs';
import pg from 'pg';

const force = process.argv.includes('--force');
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, ssl: process.env.DATABASE_URL?.includes('sslmode=require') ? { rejectUnauthorized: false } : undefined });
const { rows } = await pool.query("SELECT to_regclass('public.personnes') AS t");
if (rows[0].t && !force) {
  console.log('ℹ Schéma déjà présent : rien à faire (utilisez --force pour tout recréer).');
} else {
  await pool.query(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'));
  console.log('✔ Schéma créé');
}
// Migrations idempotentes (CREATE … IF NOT EXISTS) : jouées à chaque déploiement
await pool.query(readFileSync(new URL('./migrations.sql', import.meta.url), 'utf8'));
console.log('✔ Migrations appliquées');
await pool.end();
