/**
 * Copilote : assistant d'aide intégré. Il explique comment utiliser l'application selon le rôle de la personne
 * connectée et l'aide à prioriser ses tâches du jour. Il ne voit pas les données de l'entreprise et ne modifie rien.
 *
 * Moteur : Google Gemini (niveau gratuit) si GEMINI_API_KEY est défini (modèle : GEMINI_MODEL, par défaut
 * l'alias « dernier Flash »). Sinon, ou si Gemini ne répond pas (quota gratuit atteint…), l'aide intégrée
 * retrouve dans le guide la rubrique qui correspond à la question : gratuit, et rien ne sort de l'application.
 * Niveau gratuit de Gemini : nombre de questions limité par jour, et Google peut utiliser les questions
 * pour améliorer ses produits ; ne jamais y saisir de données personnelles.
 */
import { Router } from 'express';
import { z } from 'zod';
import { today } from '../db.js';
import { GUIDE, SUGGESTIONS } from '../guide.js';

const r = Router();
const cle = () => process.env.GEMINI_API_KEY;
const modele = () => process.env.GEMINI_MODEL || 'gemini-flash-latest';
const ROLES: Record<string, string> = { DRH: 'DG RH & Communication', DAF: 'DG Finances & Logistique', SECRETARIAT: 'Secrétariat', INFORMATIQUE: 'Service informatique', EMPLOYE: 'Personnel STYFER (collaborateur)' };

const CONSIGNES = `Tu es le Copilote de l'application de gestion de STYFER GROUPE. Tu aides la direction et l'équipe à utiliser l'application, à comprendre les circuits de validation et à organiser leur travail.

Règles :
- Réponds toujours en français, avec des phrases simples, comme à quelqu'un qui n'a pas été formé à l'informatique. Vouvoie.
- Sois bref : quelques lignes, ou des étapes numérotées (« 1. Ouvrez… 2. Touchez… »), en citant le nom exact des menus et des boutons du guide. Pas de tableau, pas de titres.
- Ne réponds que sur la base du guide ci-dessous et du contexte fourni. Si une fonction n'existe pas dans le guide, dis-le simplement et propose la façon la plus proche de faire, ou de demander au Service informatique.
- Tiens compte du rôle de la personne : si une action est réservée à un autre rôle, dis qui doit la faire.
- Tu ne vois pas les données de l'entreprise (noms, salaires, dossiers) et tu ne peux rien modifier : explique où le faire.
- Rappelle, quand c'est utile, que paiements, signatures et remises de fonds ou de clés se font en agence.
- N'invente jamais de chiffres, de règles juridiques ni de procédures qui ne sont pas dans le guide.

${GUIDE}`;

// ---------- Aide intégrée (sans IA) : la rubrique du guide la plus proche de la question ----------
const normaliser = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]/g, ' ');
const VIDES = new Set('le la les un une des de du d l et ou a au aux en dans pour par sur avec que qui quoi comment est sont mon ma mes ce cette je j il on nous vous faire fait peut puis dois doit quel quelle quels quelles y ne pas plus ses son sa leur'.split(' '));
const mots = (s: string) => normaliser(s).split(/\s+/).filter((m) => m.length > 2 && !VIDES.has(m)).map((m) => m.replace(/s$/, ''));
/** Unités de recherche : chaque paragraphe ou point de liste du guide, avec le titre de sa rubrique. */
const UNITES = GUIDE.split('\n## ').slice(1).flatMap((bloc) => {
  const [titre, ...lignes] = bloc.split('\n');
  const t = titre.trim();
  const morceaux: string[] = [];
  for (const l of lignes) { if (!l.trim()) continue; if (l.startsWith('- ') || !morceaux.length) morceaux.push(l.trim()); else morceaux[morceaux.length - 1] += ' ' + l.trim(); }
  return morceaux.filter((m) => !m.endsWith(':')).map((texte) => ({ titre: t, texte: texte.replace(/^- /, ''), mots: new Set(mots(texte)), motsTitre: new Set(mots(t)), general: t.startsWith('Qui fait quoi') }));
});
function aideIntegree(question: string, aFaire?: { titre: string; n: number }[]) {
  const n = normaliser(question);
  if (/(priorit|a traiter|aujourd|a faire|que dois)/.test(n)) {
    if (!aFaire?.length) return 'Rien n’est en attente pour vous aujourd’hui. Les nouvelles tâches apparaîtront dans « À traiter aujourd’hui », en haut du tableau de bord.';
    return `Voici ce qui vous attend aujourd’hui (le plus urgent d’abord) :\n${aFaire.map((t, i) => `${i + 1}. ${t.titre} : ${t.n}`).join('\n')}\n\nTouchez la ligne correspondante dans « À traiter aujourd’hui » (tableau de bord) pour l’ouvrir directement.`;
  }
  const q = mots(question);
  const tri = UNITES.map((u) => ({ u, s: q.reduce((s, m) => s + (u.mots.has(m) ? 2 : 0) + (u.motsTitre.has(m) ? 1 : 0), 0) * (u.general ? 0.5 : 1) }))
    .filter((x) => x.s > 0).sort((a, b) => b.s - a.s);
  if (!tri.length) return 'Je n’ai pas trouvé de rubrique correspondante. Essayez avec un mot du menu (congé, pointage, dépense, prêt, compte…) ou demandez au Service informatique.';
  const retenues = tri.filter((x) => x.s >= tri[0].s * 0.75).slice(0, 2);
  return retenues.map((x) => `${x.u.titre} : ${x.u.texte}`).join('\n\n');
}

// Limite d'usage par personne : 40 questions par heure (le niveau gratuit de Gemini est limité)
const usage = new Map<number, { n: number; depuis: number }>();
function quota(id: number) {
  const u = usage.get(id);
  if (!u || Date.now() - u.depuis > 3600_000) { usage.set(id, { n: 1, depuis: Date.now() }); return true; }
  return ++u.n <= 40;
}

r.get('/', (req, res) => res.json({ ia: !!cle(), suggestions: SUGGESTIONS[req.user.role] ?? [] }));

r.post('/', async (req, res) => {
  const d = z.object({
    messages: z.array(z.object({ role: z.enum(['user', 'assistant']), content: z.string().trim().min(1).max(2000) })).min(1).max(16),
    page: z.string().max(80).optional(),
    aFaire: z.array(z.object({ titre: z.string().max(120), n: z.number().int().min(0).max(100000) })).max(30).optional(),
  }).parse(req.body);
  const question = d.messages[d.messages.length - 1];
  if (question.role !== 'user') return res.status(400).json({ error: 'Question manquante' });
  if (!quota(req.user.id)) return res.status(429).json({ error: 'Vous avez beaucoup sollicité le Copilote : réessayez dans une heure.' });
  if (!cle()) return res.json({ texte: aideIntegree(question.content, d.aFaire), source: 'guide' });

  const contexte = [
    `Personne connectée : rôle ${ROLES[req.user.role] ?? req.user.role}.`, // pas de nom : rien de personnel n'est envoyé
    `Date du jour : ${today().split('-').reverse().join('/')}.`,
    d.page ? `Page ouverte : ${d.page}.` : '',
    d.aFaire?.length ? `Ses tâches « À traiter aujourd'hui » : ${d.aFaire.map((t) => `${t.titre} (${t.n})`).join(' ; ')}.` : '',
  ].filter(Boolean).join('\n');

  try {
    const rep = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modele())}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': cle()! },
      signal: AbortSignal.timeout(60_000),
      body: JSON.stringify({
        system_instruction: { parts: [{ text: `${CONSIGNES}\n\n# Contexte\n${contexte}` }] },
        contents: d.messages.map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] })),
        generationConfig: { maxOutputTokens: 2048, temperature: 0.3 },
      }),
    });
    const j = await rep.json().catch(() => ({}));
    if (!rep.ok) throw new Error(`Gemini ${rep.status} : ${j?.error?.message ?? 'erreur'}`);
    // Texte brut : on retire la mise en forme Markdown (gras, titres) que l'interface n'affiche pas
    const texte = (j?.candidates?.[0]?.content?.parts ?? []).filter((p: { thought?: boolean }) => !p.thought).map((p: { text?: string }) => p.text ?? '').join('')
      .replace(/\*\*(.+?)\*\*/g, '$1').replace(/^#{1,6}\s+/gm, '').replace(/^\s*[*]\s+/gm, '• ').trim();
    if (!texte) throw new Error(`Gemini : réponse vide (${j?.candidates?.[0]?.finishReason ?? j?.promptFeedback?.blockReason ?? '?'})`);
    res.json({ texte, source: 'ia' });
  } catch (e) {
    // Quota gratuit atteint, modèle retiré, réseau… : l'aide intégrée prend le relais
    console.error('Copilote :', (e as Error).message);
    res.json({ texte: aideIntegree(question.content, d.aFaire), source: 'guide', note: 'Le Copilote IA est indisponible pour le moment : voici la rubrique du guide.' });
  }
});

export default r;
