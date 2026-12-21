/**
 * Espace client STYFER GROUPE (vitrine, étape 1) : public, sans connexion, mobile d'abord.
 * Les demandes partent par WhatsApp, déjà rédigées ; paiement, signature et remise des clés en agence.
 */
import { MODE } from '../lib/mode';
import clsx from 'clsx';
import { motion } from 'motion/react';
import { Car, Fuel, Home, KeyRound, Landmark, Lock, UserRound } from 'lucide-react';
import { useEffect } from 'react';
import { Link, NavLink, Route, Routes, useLocation } from 'react-router-dom';
import { ThemeToggle } from '../components/ui';
import { isLight, useTheme } from '../lib/theme';
import Accueil from './Accueil';
import { useReglages } from './vitrine';
import { Auto, VehiculeFiche } from './Auto';
import { Energie } from './Energie';
import { BienFiche, Immobilier } from './Immobilier';
import { Annonceurs, Finance, Online, Service } from './Autres';
import MonEspace from './MonEspace';
import { WhatsAppButton, useSession } from './ui';

const TABS = [
  { to: '/client', label: 'Accueil', icon: Home },
  { to: '/client/immobilier', label: 'Immobilier', icon: KeyRound },
  { to: '/client/auto', label: 'Auto', icon: Car },
  { to: '/client/energie', label: 'Énergie', icon: Fuel },
  { to: '/client/finance', label: 'Finance', icon: Landmark },
];
const NAV = [
  { to: '/client/immobilier', label: 'Immobilier' },
  { to: '/client/auto', label: 'Auto' },
  { to: '/client/energie', label: 'Énergie' },
  { to: '/client/service', label: 'Service' },
  { to: '/client/online', label: 'Online' },
  { to: '/client/finance', label: 'Finance' },
];

export default function Site() {
  useTheme();
  const loc = useLocation();
  const session = useSession();
  const { site: AGENCE } = useReglages(); // charge aussi la vitrine (numéro WhatsApp de l'agence)
  useEffect(() => {
    window.scrollTo(0, 0);
    const p = loc.pathname.replace(/\/+$/, '');
    const titres: Record<string, string> = {
      '/client': 'STYFER GROUPE · Brazzaville',
      '/client/immobilier': 'STYFER Immobilier · STYFER GROUPE',
      '/client/auto': 'STYFER Auto · STYFER GROUPE',
      '/client/energie': 'STYFER Énergie · Carburant au litre',
      '/client/service': 'STYFER Service · STYFER GROUPE',
      '/client/online': 'STYFER Online · STYFER GROUPE',
      '/client/finance': 'STYFER Finance · STYFER GROUPE',
      '/client/espace': 'Mon espace · STYFER GROUPE',
    };
    document.title = titres[p] ?? 'STYFER GROUPE · Brazzaville';
  }, [loc.pathname]);
  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-30 border-b border-white/5 bg-ink-900/70 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3">
          <Link to="/client" className="shrink-0"><img src={isLight() ? '/logo-styfer-light.png' : '/logo-styfer.png'} alt="STYFER GROUPE" className="h-9 w-auto" /></Link>
          <nav className="ml-6 hidden gap-1 lg:flex">
            {NAV.map((n) => (
              <NavLink key={n.to} to={n.to} className={({ isActive }) => clsx('rounded-full px-4 py-2 text-sm font-medium transition', isActive ? 'bg-accent-400/15 text-white' : 'text-slate-400 hover:text-white')}>{n.label}</NavLink>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <ThemeToggle compact />
            <NavLink to="/client/espace" title="Mon espace" className={({ isActive }) => clsx('flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition', isActive ? 'border-accent-400/50 bg-accent-400/10 text-white' : 'border-white/10 text-slate-300 hover:text-white')}>
              <UserRound className="h-3.5 w-3.5 text-accent-400" /><span className="max-w-[7rem] truncate">{session ? session.client.nom.split(' ')[0] : 'Mon espace'}</span>
            </NavLink>
            {MODE === 'complet' && <Link to="/" title="Espace équipe STYFER" className="flex items-center gap-1.5 rounded-full border border-white/10 px-3 py-1.5 text-xs text-slate-400 transition hover:text-white"><Lock className="h-3.5 w-3.5" /><span className="hidden sm:inline">Espace équipe</span></Link>}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 pb-32 pt-5 lg:pb-16">
        <motion.div key={loc.pathname} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}>
          <Routes>
            <Route index element={<Accueil />} />
            <Route path="immobilier" element={<Immobilier />} />
            <Route path="immobilier/:id" element={<BienFiche />} />
            <Route path="auto" element={<Auto />} />
            <Route path="auto/:id" element={<VehiculeFiche />} />
            <Route path="energie" element={<Energie />} />
            <Route path="service" element={<Service />} />
            <Route path="online" element={<Online />} />
            <Route path="finance" element={<Finance />} />
            <Route path="annonceurs" element={<Annonceurs />} />
            <Route path="espace" element={<MonEspace />} />
            <Route path="*" element={<Accueil />} />
          </Routes>
        </motion.div>

        <footer className="mt-14 grid grid-cols-1 gap-5 border-t border-white/10 pt-8 text-sm text-slate-400 md:grid-cols-3">
          <div>
            <img src={isLight() ? '/logo-styfer-light.png' : '/logo-styfer.png'} alt="STYFER GROUPE" className="h-9 w-auto" />
            <p className="mt-3">Immobilier, Auto, Énergie, Service, Online et Finance : un seul interlocuteur à Brazzaville.</p>
          </div>
          <div>
            <div className="font-semibold text-white">Agence STYFER</div>
            <p className="mt-1">{AGENCE.adresse && <>{AGENCE.adresse}<br /></>}{AGENCE.ville}<br />{AGENCE.horaires}</p>
            <p className="mt-2 text-xs">Paiements, signatures et remises de clés se font en agence.</p>
          </div>
          <div className="flex flex-col items-start gap-3">
            <WhatsAppButton message="Bonjour STYFER, j'ai une question.">Écrire sur WhatsApp</WhatsAppButton>
            <span className="text-xs text-slate-500">© 2027 STYFER GROUPE · Développé par <span className="font-semibold text-slate-400">Chemardo Dev</span></span>
          </div>
        </footer>
      </main>

      <nav className="tabbar fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-30 mx-auto max-w-md rounded-full border border-white/10 bg-ink-900/80 p-1.5 backdrop-blur-xl lg:hidden">
        <div className="grid grid-cols-5">
          {TABS.map((t) => {
            const p = loc.pathname.replace(/\/+$/, '');
            const actif = t.to === '/client' ? p === '/client' : p === t.to || p.startsWith(t.to + '/');
            return (
              <NavLink key={t.to} to={t.to} end={t.to === '/client'}
                className={clsx('relative flex flex-col items-center gap-0.5 rounded-full py-2 text-[10px] font-medium transition', actif ? 'text-white' : 'text-slate-400')}>
                {actif && <motion.span layoutId="client-tab" className="absolute inset-0 rounded-full bg-accent-400/15 ring-1 ring-accent-400/25" transition={{ type: 'spring', stiffness: 450, damping: 34 }} />}
                <t.icon className={clsx('relative h-[22px] w-[22px]', actif && 'text-accent-400')} />
                <span className="relative">{t.label}</span>
              </NavLink>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
