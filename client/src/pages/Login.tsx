import { MODE } from '../lib/mode';
import { motion } from 'motion/react';
import { ArrowRight, Briefcase, Lock, Mail, ShieldCheck, Wallet, Globe } from 'lucide-react';
import { useState } from 'react';
import { Button, ThemeToggle, MotDePasse, Signature } from '../components/ui';
import { useAuth } from '../lib/auth';
import { C, isLight, useTheme } from '../lib/theme';

const BRANCHES_PHOTO: [string, string, string][] = [
  ['Immobilier', '/branches/immobilier.jpg', 'IMMOBILIER'], ['Auto', '/branches/auto.jpg', 'AUTO'],
  ['Énergie', '/branches/energie.jpg', 'ENERGIE'], ['Service', '/branches/service.jpg', 'SERVICE'],
];

/** Démonstration : profils de démo affichés (jamais dans l'application de gestion en production). */
const DEMO = MODE === 'complet';

const COMPTES = [
  { email: 'rh@styfer.cg', label: 'DG RH & Communication', desc: 'Pilote le personnel, valide les absences', icon: Briefcase, get color() { return C.accent; } },
  { email: 'finances@styfer.cg', label: 'DG Finances & Logistique', desc: 'Avis budgétaires, dépenses et prêts', icon: Wallet, get color() { return C.accent; } },
  { email: 'secretariat@styfer.cg', label: 'Secrétariat', desc: 'Pointage, dossiers et courriers', icon: Mail, get color() { return C.accent; } },
  { email: 'informatique@styfer.cg', label: 'Service informatique', desc: 'Publications et contenu du site', icon: Globe, get color() { return C.accent; } },
];

export default function Login() {
  useTheme();
  const { login } = useAuth();
  const [email, setEmail] = useState(DEMO ? 'rh@styfer.cg' : '');
  const [password, setPassword] = useState(DEMO ? 'styfer2027' : '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e?: React.FormEvent, mail = email) => {
    e?.preventDefault();
    setBusy(true);
    setError('');
    try {
      await login(mail, password);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="relative grid min-h-full overflow-hidden lg:grid-cols-[1.15fr_1fr]">
      <div className="grid-bg pointer-events-none absolute inset-0 lg:hidden" />

      {/* Panneau vitrine : photo plein cadre, accroche en deux tons, les quatre branches en vignettes */}
      <div className="relative hidden p-4 lg:block">
        <div className="login-photo relative flex h-full flex-col justify-between overflow-hidden rounded-[32px] p-12">
          <img src="/branches/direction.jpg" alt="" className="absolute inset-0 h-full w-full object-cover" />
          <motion.img initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} src="/logo-styfer.png" className="relative z-10 h-14 w-fit" />
          <div className="relative z-10">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mb-4 text-xs font-semibold uppercase tracking-[0.3em] opacity-80">Plateforme RH · STYFER GROUPE</motion.div>
            <motion.h1 initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }}
              className="font-display text-6xl font-bold leading-[1.05] tracking-tight">
              Construire aujourd'hui,<br /><span className="hero-accent">réussir demain.</span>
            </motion.h1>
            <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.3 }} className="mt-5 max-w-lg text-lg opacity-85">
              Une seule plateforme pour piloter le personnel des quatre branches : registre, dossiers, présences, stage 2027 et documents RH.
            </motion.p>
            <div className="mt-10 grid max-w-xl grid-cols-4 gap-3">
              {BRANCHES_PHOTO.map(([b, src, k], i) => (
                <motion.div key={b} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.45 + i * 0.08 }}
                  className="photo-tile relative h-28 overflow-hidden rounded-2xl ring-1 ring-white/20">
                  <img src={src} alt="" className="absolute inset-0 h-full w-full object-cover" />
                  <div className="absolute inset-x-0 bottom-0 z-10 p-2.5">
                    <div className="mb-1 h-[3px] w-5 rounded-full" style={{ background: C.branche(k) }} />
                    <div className="text-[11px] font-bold uppercase tracking-wider">{b}</div>
                  </div>
                </motion.div>
              ))}
            </div>
          </div>
          <div className="relative z-10 flex items-center gap-2 text-xs opacity-75"><ShieldCheck className="h-4 w-4" /> Brazzaville · République du Congo · Données de démonstration fictives</div>
        </div>
      </div>

      <div className="absolute right-3 top-3 z-10 md:right-6 md:top-6"><ThemeToggle compact /></div>
      {/* Formulaire */}
      <div className="relative flex items-center justify-center px-4 pb-6 pt-14 md:p-6">
        <motion.div initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}
          className={`glass w-full max-w-md border-accent-400/20 p-6 md:p-8 ${isLight() ? '' : 'shadow-[0_0_80px_-20px_rgba(var(--accent-rgb),.35)]'}`}>
          <div className="login-photo relative -mx-6 -mt-6 mb-6 overflow-hidden rounded-t-2xl p-5 pt-6 md:-mx-8 md:-mt-8 lg:hidden">
            <img src="/branches/direction.jpg" alt="" className="absolute inset-0 h-full w-full object-cover" />
            <img src="/logo-styfer.png" alt="STYFER GROUPE" className="relative z-10 h-11" />
            <div className="relative z-10 mt-8 font-display text-2xl font-bold leading-tight">Construire aujourd'hui,<br /><span className="hero-accent">réussir demain.</span></div>
          </div>
          <div className="mb-1 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.25em] text-slate-400">Espace équipe STYFER</div>
          <h2 className="font-display text-3xl font-bold text-white">Connexion</h2>
          <p className="mt-1 text-sm text-slate-400">{DEMO ? 'Choisissez un profil de démonstration ou saisissez vos identifiants.' : 'Saisissez vos identifiants STYFER.'}</p>

          {DEMO && <><div className="mt-6 space-y-2">
            {COMPTES.map((c) => (
              <button key={c.email} type="button" onClick={() => { setEmail(c.email); submit(undefined, c.email); }}
                className={`group flex w-full items-center gap-3 rounded-xl border p-3 text-left transition hover:bg-white/5 ${email === c.email ? 'border-accent-400/50 bg-accent-400/10' : 'border-white/10'}`}>
                <div className="grid h-10 w-10 shrink-0 place-items-center rounded-lg" style={{ background: `${c.color}22`, color: c.color, boxShadow: isLight() ? undefined : `0 0 16px -6px ${c.color}` }}><c.icon className="h-5 w-5" /></div>
                <div className="flex-1">
                  <div className="text-sm font-semibold text-white">{c.label}</div>
                  <div className="text-xs text-slate-400">{c.desc}</div>
                </div>
                <ArrowRight className="h-4 w-4 text-slate-500 transition group-hover:translate-x-1 group-hover:text-accent-400" />
              </button>
            ))}
          </div>

          <div className="my-6 flex items-center gap-3 text-xs text-slate-500"><span className="h-px flex-1 bg-white/10" />ou<span className="h-px flex-1 bg-white/10" /></div></>}
          {!DEMO && <div className="mt-6" />}
          <form onSubmit={submit} className="space-y-3">
            <div className="relative"><Mail className="absolute left-3 top-2.5 h-4 w-4 text-slate-500" /><input className="input pl-9" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="E-mail" /></div>
            <div className="relative"><Lock className="pointer-events-none absolute left-3 top-2.5 z-10 h-4 w-4 text-slate-500" /><MotDePasse className="pl-9" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Mot de passe" /></div>
            {error && <p className="text-sm text-red-400">{error}</p>}
            <Button className="w-full py-2.5" disabled={busy}>{busy ? 'Connexion…' : 'Se connecter'}</Button>
          </form>
          {DEMO && <p className="mt-4 text-center text-xs text-slate-500">Mot de passe de démo : <code className="font-mono text-white">styfer2027</code></p>}
          {MODE === 'complet' && <a href="/client" className="mt-5 flex items-center justify-center gap-2 rounded-2xl border border-white/10 py-3 text-sm font-medium text-slate-300 transition hover:bg-white/5 hover:text-white">Découvrir l'espace client <ArrowRight className="h-4 w-4" /></a>}
          <Signature className="mt-6" />
        </motion.div>
      </div>
    </div>
  );
}
