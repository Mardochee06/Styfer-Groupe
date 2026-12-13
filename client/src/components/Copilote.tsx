/**
 * Copilote : bouton flottant présent sur tous les écrans de l'application de gestion.
 * Explique comment faire selon le rôle et aide à prioriser les tâches du jour (aide intégrée ou IA Gemini).
 */
import clsx from 'clsx';
import { Bot, Send, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';

type Msg = { role: 'user' | 'assistant'; content: string; source?: string; note?: string };

export default function Copilote({ titrePage }: { titrePage: string }) {
  const { user } = useAuth();
  const loc = useLocation();
  const [ouvert, setOuvert] = useState(false);
  const [info, setInfo] = useState<{ ia: boolean; suggestions: string[] } | null>(null);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [saisie, setSaisie] = useState('');
  const [busy, setBusy] = useState(false);
  const fin = useRef<HTMLDivElement>(null);
  const direction = user && !['EMPLOYE', 'INFORMATIQUE'].includes(user.role);

  useEffect(() => { if (ouvert && !info) api<{ ia: boolean; suggestions: string[] }>('/copilote').then(setInfo).catch(() => setInfo({ ia: false, suggestions: [] })); }, [ouvert, info]);
  useEffect(() => { fin.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }); }, [msgs, busy]);
  // Fermeture : touche Échap, et à chaque changement de page
  useEffect(() => {
    if (!ouvert) return;
    const f = (e: KeyboardEvent) => { if (e.key === 'Escape') setOuvert(false); };
    window.addEventListener('keydown', f);
    return () => window.removeEventListener('keydown', f);
  }, [ouvert]);
  useEffect(() => { setOuvert(false); }, [loc.pathname]);

  const envoyer = async (texte: string) => {
    const q = texte.trim();
    if (!q || busy) return;
    const histo: Msg[] = [...msgs, { role: 'user', content: q }];
    setMsgs(histo); setSaisie(''); setBusy(true);
    try {
      // Les tâches du jour (titres et nombres, sans nom) aident le Copilote à prioriser
      const aFaire = direction ? await api<{ aFaire: { titre: string; n: number; urgent?: boolean }[] }>('/dashboard').then((d) => [...d.aFaire].sort((a, b) => Number(!!b.urgent) - Number(!!a.urgent)).map(({ titre, n }) => ({ titre, n }))).catch(() => undefined) : undefined;
      const r = await api<{ texte: string; source: string; note?: string }>('/copilote', { method: 'POST', body: { messages: histo.slice(-12).map(({ role, content }) => ({ role, content })), page: titrePage || loc.pathname, aFaire } });
      setMsgs([...histo, { role: 'assistant', content: r.texte, source: r.source, note: r.note }]);
    } catch (e) {
      setMsgs([...histo, { role: 'assistant', content: (e as Error).message, source: 'erreur' }]);
    } finally { setBusy(false); }
  };

  return (
    <>
      <button onClick={() => setOuvert(true)} title="Copilote : besoin d'aide ?"
        className={clsx('fixed right-4 z-30 flex items-center gap-2 rounded-full bg-accent-500 py-3 pl-3.5 pr-4 text-sm font-semibold text-on-accent shadow-lg transition hover:bg-accent-600 active:scale-95',
          'bottom-[calc(max(0.75rem,env(safe-area-inset-bottom))+5rem)] lg:bottom-6 lg:right-6', ouvert && 'hidden')}>
        <Bot className="h-5 w-5" /><span className="hidden sm:inline">Copilote</span>
      </button>
      <AnimatePresence>
        {ouvert && (
          <motion.div key="fond" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOuvert(false)}
            className="fixed inset-0 z-40 bg-black/40 backdrop-blur-[2px]" aria-hidden />
        )}
        {ouvert && (
          <motion.div key="panneau" role="dialog" aria-label="Copilote STYFER" initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 24 }} transition={{ duration: 0.2 }}
            className="glass fixed inset-x-2 bottom-2 top-16 z-50 flex flex-col !bg-ink-900/95 !p-0 shadow-2xl backdrop-blur-2xl sm:inset-x-auto sm:right-6 sm:top-auto sm:h-[620px] sm:w-[400px] lg:bottom-6">
            <div className="flex items-center gap-2.5 border-b border-white/10 px-4 py-3">
              <span className="grid h-9 w-9 place-items-center rounded-full bg-accent-500 text-on-accent"><Bot className="h-5 w-5" /></span>
              <div className="min-w-0 flex-1"><div className="font-display font-semibold text-white">Copilote STYFER</div><div className="truncate text-[11px] text-slate-400">{info?.ia ? 'Assistant IA · réponses à vérifier' : 'Aide intégrée · guide de l’application'}</div></div>
              <button onClick={() => setOuvert(false)} title="Fermer le Copilote" className="flex shrink-0 items-center gap-1.5 rounded-full border border-white/15 px-3 py-2 text-sm font-medium text-slate-200 transition hover:bg-white/5 hover:text-white"><X className="h-4 w-4" />Fermer</button>
            </div>
            <div className="flex-1 space-y-3 overflow-y-auto px-4 py-3">
              {msgs.length === 0 && (
                <div className="space-y-3">
                  <p className="text-sm text-slate-300">Bonjour{user ? ` ${user.nom.split(' ')[0]}` : ''}. Je vous explique comment faire dans l'application, étape par étape. Posez votre question ou choisissez :</p>
                  <div className="flex flex-col gap-2">
                    {(info?.suggestions ?? []).map((s) => <button key={s} onClick={() => envoyer(s)} className="rounded-xl border border-white/10 px-3 py-2 text-left text-sm text-slate-300 transition hover:bg-white/5 hover:text-white">{s}</button>)}
                  </div>
                  {info?.ia && <p className="text-[11px] text-slate-500">Ne saisissez pas de données personnelles (noms, salaires, numéros) : les questions sont traitées par un service externe.</p>}
                </div>
              )}
              {msgs.map((m, i) => (
                <div key={i} className={clsx('flex', m.role === 'user' ? 'justify-end' : 'justify-start')}>
                  <div className={clsx('max-w-[88%] whitespace-pre-line rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed', m.role === 'user' ? 'bg-accent-500 text-on-accent' : 'border border-white/10 bg-white/[.04] text-slate-200')}>
                    {m.note && <div className="mb-1 text-[11px] text-slate-400">{m.note}</div>}
                    {m.content}
                  </div>
                </div>
              ))}
              {busy && <div className="flex gap-1 px-2">{[0, 1, 2].map((i) => <span key={i} className="h-2 w-2 animate-bounce rounded-full bg-accent-400" style={{ animationDelay: `${i * 120}ms` }} />)}</div>}
              <div ref={fin} />
            </div>
            <form onSubmit={(e) => { e.preventDefault(); envoyer(saisie); }} className="flex gap-2 border-t border-white/10 p-3">
              <input className="input flex-1" value={saisie} onChange={(e) => setSaisie(e.target.value)} placeholder="Ex. Comment valider un congé ?" maxLength={2000} />
              <button disabled={!saisie.trim() || busy} title="Envoyer" className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent-500 text-on-accent transition hover:bg-accent-600 disabled:opacity-40"><Send className="h-4 w-4" /></button>
            </form>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
