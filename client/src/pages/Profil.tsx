/**
 * Profil du compte connecté : identité, préférences d'affichage, sécurité, activité récente,
 * déconnexion. Accessible depuis l'avatar (en-tête) ou la ligne du compte (menu).
 */
import clsx from 'clsx';
import { motion } from 'motion/react';
import { Camera, History, KeyRound, LogOut, Mail, Moon, Palette, ShieldCheck, Sun, Trash2, UserRound } from 'lucide-react';
import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, Card, CardTitle, Empty, Loader } from '../components/ui';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { ROLES } from '../lib/constants';
import { useTheme } from '../lib/theme';
import { useToast } from '../lib/toast';
import { useApi } from '../lib/useApi';

const PERIMETRE: Record<string, string> = {
  DRH: 'Pilote le personnel : dossiers, absences, stage, recrutement, formations, entretiens et bilan mensuel.',
  DAF: 'Rend les avis budgétaires (absences, recrutements, formations) et vise le bilan mensuel ; consultation du reste.',
  SECRETARIAT: 'Tient le pointage et les fiches journalières, les dossiers, les courriers et les suivis hebdomadaires.',
};
const quand = (d: string) => {
  const x = new Date(d);
  return `${String(x.getDate()).padStart(2, '0')}/${String(x.getMonth() + 1).padStart(2, '0')}/${x.getFullYear()} · ${String(x.getHours()).padStart(2, '0')}:${String(x.getMinutes()).padStart(2, '0')}`;
};

export default function Profil() {
  const { user, logout, setPhoto } = useAuth();
  const fichier = useRef<HTMLInputElement>(null);
  const { theme, toggle } = useTheme();
  const toast = useToast();
  const nav = useNavigate();
  const { data } = useApi<{ activite: { domaine: string; message: string; created_at: string }[]; actions: number; demo: boolean }>('/auth/profil');
  const [mdp, setMdp] = useState({ actuel: '', nouveau: '', confirm: '' });
  if (!user) return null;
  const sortir = () => { logout(); nav('/'); };

  /** Photo : recadrée au carré et réduite à 256 px dans le navigateur avant l'envoi. */
  const choisir = async (f?: File) => {
    if (!f) return;
    if (!f.type.startsWith('image/')) return toast('Choisissez une image (JPEG, PNG…)', false);
    try {
      const img = await createImageBitmap(f);
      const c = Math.min(img.width, img.height);
      const cv = document.createElement('canvas'); cv.width = cv.height = 256;
      cv.getContext('2d')!.drawImage(img, (img.width - c) / 2, (img.height - c) / 2, c, c, 0, 0, 256, 256);
      const photo = cv.toDataURL('image/jpeg', 0.85);
      await api('/auth/photo', { method: 'PUT', body: { photo } });
      setPhoto(photo); toast('Photo de profil mise à jour');
    } catch (e) { toast((e as Error).message || "Impossible de lire l'image", false); }
    if (fichier.current) fichier.current.value = '';
  };
  const retirer = async () => {
    try { await api('/auth/photo', { method: 'PUT', body: { photo: null } }); setPhoto(null); toast('Photo retirée'); } catch (e) { toast((e as Error).message, false); }
  };

  const changer = async () => {
    if (mdp.nouveau !== mdp.confirm) return toast('Les deux mots de passe ne correspondent pas', false);
    try {
      await api('/auth/mot-de-passe', { method: 'PUT', body: { actuel: mdp.actuel, nouveau: mdp.nouveau } });
      toast('Mot de passe modifié'); setMdp({ actuel: '', nouveau: '', confirm: '' });
    } catch (e) { toast((e as Error).message, false); }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      {/* Carte d'identité */}
      <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="hero-gradient relative overflow-hidden rounded-[28px] p-6 md:p-8">
        <div className="pointer-events-none absolute -right-20 -top-24 h-72 w-72 rounded-full border border-white/15" />
        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center">
          <div className="flex items-end gap-3">
            <button onClick={() => fichier.current?.click()} title="Changer la photo de profil" className="group relative grid h-24 w-24 shrink-0 place-items-center overflow-hidden rounded-full bg-white/15 ring-2 ring-white/40 backdrop-blur">
              {user.photo ? <img src={user.photo} alt="Photo de profil" className="h-full w-full object-cover" /> : <UserRound className="-mt-3 h-12 w-12" strokeWidth={1.6} />}
              <span className="absolute inset-x-0 bottom-0 flex items-center justify-center bg-black/45 py-1 text-[10px] font-semibold"><Camera className="mr-1 h-3 w-3" />{user.photo ? 'Changer' : 'Ajouter'}</span>
            </button>
            {user.photo && <button onClick={retirer} title="Retirer la photo" className="hero-btn-ghost grid h-8 w-8 place-items-center rounded-full"><Trash2 className="h-3.5 w-3.5" /></button>}
            <input ref={fichier} type="file" accept="image/*" className="hidden" onChange={(e) => choisir(e.target.files?.[0])} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="hero-muted text-xs font-semibold uppercase tracking-[0.25em]">Mon profil</div>
            <h1 className="mt-1 font-display text-3xl font-bold leading-tight md:text-4xl">{user.nom}</h1>
            <p className="hero-muted mt-1 text-sm">{user.titre}</p>
          </div>
          <button onClick={sortir} className="hero-btn inline-flex items-center justify-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold transition">
            <LogOut className="h-4 w-4" /> Se déconnecter
          </button>
        </div>
      </motion.div>

      <div className="grid gap-5 md:grid-cols-2">
        <Card delay={0.05}>
          <CardTitle icon={<UserRound className="h-4 w-4" />}>Compte</CardTitle>
          <dl className="space-y-3 text-sm">
            <div className="flex items-center justify-between gap-3"><dt className="text-slate-400">Rôle</dt><dd className="text-right font-medium text-white">{ROLES[user.role]}</dd></div>
            <div className="flex items-center justify-between gap-3"><dt className="flex items-center gap-1.5 text-slate-400"><Mail className="h-3.5 w-3.5" />E-mail</dt><dd className="truncate text-right font-medium text-white">{user.email}</dd></div>
            <div className="flex items-center justify-between gap-3"><dt className="text-slate-400">Actions au journal</dt><dd className="font-medium text-white">{data?.actions ?? '—'}</dd></div>
          </dl>
          <p className="mt-4 rounded-xl border border-white/10 p-3 text-xs leading-relaxed text-slate-400"><ShieldCheck className="mr-1 inline h-3.5 w-3.5 text-accent-400" />{PERIMETRE[user.role]}</p>
        </Card>

        <Card delay={0.1}>
          <CardTitle icon={<Palette className="h-4 w-4" />}>Affichage</CardTitle>
          <p className="mb-3 text-sm text-slate-400">Thème de l'application, mémorisé sur cet appareil.</p>
          <div className="grid grid-cols-2 gap-2">
            {([['light', 'Clair', Sun], ['dark', 'Sombre', Moon]] as const).map(([k, l, Icon]) => (
              <button key={k} onClick={() => theme !== k && toggle()}
                className={clsx('flex items-center justify-center gap-2 rounded-2xl border px-3 py-4 text-sm font-medium transition', theme === k ? 'border-accent-400/50 bg-accent-400/10 text-white' : 'border-white/10 text-slate-400 hover:text-white')}>
                <Icon className="h-4 w-4" /> {l}
              </button>
            ))}
          </div>
        </Card>

        <Card delay={0.15}>
          <CardTitle icon={<KeyRound className="h-4 w-4" />}>Sécurité</CardTitle>
          {data?.demo && <p className="mb-3 rounded-xl border border-white/10 p-3 text-xs text-slate-400">Démonstration : les comptes sont partagés, le changement de mot de passe est désactivé.</p>}
          <div className="space-y-2">
            <input type="password" className="input" placeholder="Mot de passe actuel" disabled={data?.demo} value={mdp.actuel} onChange={(e) => setMdp({ ...mdp, actuel: e.target.value })} />
            <input type="password" className="input" placeholder="Nouveau mot de passe (8 caractères min.)" disabled={data?.demo} value={mdp.nouveau} onChange={(e) => setMdp({ ...mdp, nouveau: e.target.value })} />
            <input type="password" className="input" placeholder="Confirmer le nouveau mot de passe" disabled={data?.demo} value={mdp.confirm} onChange={(e) => setMdp({ ...mdp, confirm: e.target.value })} />
            <Button className="w-full justify-center" disabled={data?.demo || !mdp.actuel || mdp.nouveau.length < 8 || !mdp.confirm} onClick={changer}>Changer le mot de passe</Button>
          </div>
        </Card>

        <Card delay={0.2}>
          <CardTitle icon={<History className="h-4 w-4" />}>Mon activité récente</CardTitle>
          {!data ? <Loader /> : data.activite.length === 0 ? <Empty>Aucune action enregistrée.</Empty> : (
            <ol className="space-y-3">
              {data.activite.map((a, i) => (
                <li key={i} className="flex gap-3">
                  <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-accent-400" />
                  <div className="min-w-0">
                    <div className="text-sm text-white">{a.message}</div>
                    <div className="text-xs text-slate-500">{a.domaine} · {quand(a.created_at)}</div>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </Card>
      </div>

      <button onClick={sortir} className="flex w-full items-center justify-center gap-2 rounded-2xl border border-white/10 py-3.5 text-sm font-medium text-slate-300 transition hover:bg-white/5 hover:text-white md:hidden">
        <LogOut className="h-4 w-4" /> Se déconnecter
      </button>
    </div>
  );
}
