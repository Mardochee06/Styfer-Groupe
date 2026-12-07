import { motion } from 'motion/react';
import { ArrowRight, Briefcase, Lock, Mail, ShieldCheck, Sparkles, Wallet } from 'lucide-react';
import { useState } from 'react';
import { Button, ThemeToggle } from '../components/ui';
import { useAuth } from '../lib/auth';
import { C, isLight } from '../lib/theme';

const COMPTES = [
  { email: 'rh@styfer.cg', label: 'DG RH & Communication', desc: 'Pilote le personnel, valide les absences', icon: Briefcase, get color() { return C.accent; } },
  { email: 'finances@styfer.cg', label: 'DG Finances & Logistique', desc: 'Donne les avis budgétaires', icon: Wallet, get color() { return C.accent; } },
  { email: 'secretariat@styfer.cg', label: 'Secrétariat', desc: 'Pointage, dossiers et courriers', icon: Mail, get color() { return C.accent; } },
];

export default function Login() {
  const { login } = useAuth();
  const [email, setEmail] = useState('rh@styfer.cg');
  const [password, setPassword] = useState('styfer2027');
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
      <div className="grid-bg pointer-events-none absolute inset-0" />
      {/* Orbes lumineux */}
      <div className="pointer-events-none absolute -left-40 top-10 h-[520px] w-[520px] rounded-full bg-accent-500/20 blur-[120px]" />
      <div className="pointer-events-none absolute -bottom-40 right-0 h-[520px] w-[520px] rounded-full bg-accent-500/15 blur-[120px]" />

      {/* Panneau vitrine */}
      <div className="relative hidden flex-col justify-between p-12 lg:flex">
        <motion.img initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} src={isLight() ? '/logo-styfer-light.png' : '/logo-styfer.png'} className="h-16 w-fit" />
        <div className="relative">
          <motion.div initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 1 }}
            className="absolute -left-10 -top-32 h-80 w-80 animate-spin-slow rounded-full border border-dashed border-accent-400/20">
            <span className="absolute left-1/2 top-0 h-3 w-3 -translate-x-1/2 rounded-full bg-accent-400 shadow-[0_0_20px_rgb(var(--accent-rgb))]" />
          </motion.div>
          <motion.h1 initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}
            className="relative font-display text-6xl font-bold leading-[1.05] tracking-tight text-white">
            Construire aujourd'hui,<br />réussir demain<span className="text-accent-400">.</span>
          </motion.h1>
          <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.4 }} className="mt-6 max-w-lg text-lg text-slate-400">
            Une seule plateforme pour piloter le personnel des quatre branches : registre, dossiers, présences, stage 2027 et documents RH.
          </motion.p>
          <div className="mt-10 grid max-w-xl grid-cols-4 gap-3">
            {[['Immobilier', C.branche('IMMOBILIER')], ['Auto', C.branche('AUTO')], ['Énergie', C.branche('ENERGIE')], ['Service', C.branche('SERVICE')]].map(([b, c], i) => (
              <motion.div key={b} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.5 + i * 0.1 }}
                className="glass animate-float px-3 py-4 text-center" style={{ /* flottement synchronisé : les tuiles restent alignées */ boxShadow: isLight() ? undefined : `0 0 30px -12px ${c}` }}>
                <div className="mx-auto mb-2 h-2 w-8 rounded-full" style={{ background: c, boxShadow: isLight() ? undefined : `0 0 12px ${c}` }} />
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-300">{b}</div>
              </motion.div>
            ))}
          </div>
        </div>
        <div className="flex items-center gap-2 text-xs text-slate-500"><ShieldCheck className="h-4 w-4" /> Brazzaville · République du Congo · Données de démonstration fictives</div>
      </div>

      <div className="absolute right-3 top-3 z-10 md:right-6 md:top-6"><ThemeToggle compact /></div>
      {/* Formulaire */}
      <div className="relative flex items-center justify-center px-4 pb-6 pt-14 md:p-6">
        <motion.div initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}
          className={`glass w-full max-w-md border-accent-400/20 p-6 md:p-8 ${isLight() ? '' : 'shadow-[0_0_80px_-20px_rgba(var(--accent-rgb),.35)]'}`}>
          <img src={isLight() ? '/logo-styfer-light.png' : '/logo-styfer.png'} className="mx-auto mb-6 h-14 lg:hidden" />
          <div className="mb-1 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.25em] text-slate-400"><Sparkles className="h-4 w-4 text-accent-400" /> Espace direction</div>
          <h2 className="font-display text-3xl font-bold text-white">Connexion</h2>
          <p className="mt-1 text-sm text-slate-400">Choisissez un profil de démonstration ou saisissez vos identifiants.</p>

          <div className="mt-6 space-y-2">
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

          <div className="my-6 flex items-center gap-3 text-xs text-slate-500"><span className="h-px flex-1 bg-white/10" />ou<span className="h-px flex-1 bg-white/10" /></div>
          <form onSubmit={submit} className="space-y-3">
            <div className="relative"><Mail className="absolute left-3 top-2.5 h-4 w-4 text-slate-500" /><input className="input pl-9" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="E-mail" /></div>
            <div className="relative"><Lock className="absolute left-3 top-2.5 h-4 w-4 text-slate-500" /><input className="input pl-9" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Mot de passe" /></div>
            {error && <p className="text-sm text-red-400">{error}</p>}
            <Button className="w-full py-2.5" disabled={busy}>{busy ? 'Connexion…' : 'Se connecter'}</Button>
          </form>
          <p className="mt-4 text-center text-xs text-slate-500">Mot de passe de démo : <code className="font-mono text-white">styfer2027</code></p>
        </motion.div>
      </div>
    </div>
  );
}
