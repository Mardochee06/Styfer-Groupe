/** Première connexion (ou mot de passe réinitialisé) : le mot de passe provisoire doit être remplacé avant tout accès. */
import { KeyRound, LogOut } from 'lucide-react';
import { useState } from 'react';
import { Button, ThemeToggle } from '../components/ui';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { isLight } from '../lib/theme';

export default function MotDePasseProvisoire() {
  const { user, logout, motDePasseChange } = useAuth();
  const [f, setF] = useState({ actuel: '', nouveau: '', confirm: '' });
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const regles = [['8 caractères au moins', f.nouveau.length >= 8], ['une lettre', /[A-Za-z]/.test(f.nouveau)], ['un chiffre', /\d/.test(f.nouveau)]] as const;
  const ok = regles.every(([, v]) => v) && f.nouveau === f.confirm && !!f.actuel;
  const go = async () => {
    setErr(''); setBusy(true);
    try { await api('/auth/mot-de-passe', { method: 'PUT', body: { actuel: f.actuel, nouveau: f.nouveau } }); motDePasseChange(); }
    catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <div className="grid min-h-dvh place-items-center px-4 py-10">
      <div className="absolute right-4 top-4"><ThemeToggle compact /></div>
      <div className="glass w-full max-w-md space-y-4 !p-6">
        <img src={isLight() ? '/logo-styfer-light.png' : '/logo-styfer.png'} alt="STYFER GROUPE" className="h-10 w-auto" />
        <div>
          <h1 className="flex items-center gap-2 font-display text-2xl font-bold text-white"><KeyRound className="h-6 w-6 text-accent-400" />Choisissez votre mot de passe</h1>
          <p className="mt-1 text-sm text-slate-400">Bonjour {user?.nom}. Votre compte a été ouvert avec un mot de passe provisoire : remplacez-le par un mot de passe personnel que vous seul connaissez.</p>
        </div>
        <input type="password" autoComplete="current-password" className="input" placeholder="Mot de passe provisoire" value={f.actuel} onChange={(e) => setF({ ...f, actuel: e.target.value })} />
        <input type="password" autoComplete="new-password" className="input" placeholder="Nouveau mot de passe" value={f.nouveau} onChange={(e) => setF({ ...f, nouveau: e.target.value })} />
        <input type="password" autoComplete="new-password" className="input" placeholder="Confirmer le nouveau mot de passe" value={f.confirm} onChange={(e) => setF({ ...f, confirm: e.target.value })} />
        <ul className="space-y-1 text-xs">
          {regles.map(([l, v]) => <li key={l} className={v ? 'text-slate-300' : 'text-slate-500'}>{v ? '✓' : '·'} {l}</li>)}
          {f.confirm && f.nouveau !== f.confirm && <li className="text-slate-400">Les deux saisies ne correspondent pas</li>}
        </ul>
        {err && <p className="text-sm text-red-400">{err}</p>}
        <Button className="w-full justify-center py-3" disabled={!ok || busy} onClick={go}>{busy ? 'Enregistrement…' : 'Enregistrer et continuer'}</Button>
        <button onClick={logout} className="flex w-full items-center justify-center gap-1.5 text-sm text-slate-400 hover:text-white"><LogOut className="h-4 w-4" />Se déconnecter</button>
      </div>
    </div>
  );
}
