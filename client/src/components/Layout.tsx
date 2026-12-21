import clsx from 'clsx';
import Copilote from './Copilote';
import { AnimatePresence, motion } from 'motion/react';
import { CalendarDays, Fuel, KeyRound, Globe, LayoutGrid, Wallet, Handshake, Landmark, Megaphone, MessageCircle, Bell, BookOpenCheck, MessageSquareText, Scale, Inbox, TrendingUp, BriefcaseBusiness, ChartNoAxesCombined, CalendarClock, ClipboardCheck, FileText, GraduationCap, LayoutDashboard, LogOut, MoreHorizontal, UserRoundX, Users, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { ThemeToggle, UserAvatar, Signature } from './ui';
import { ROLES, fmtLong } from '../lib/constants';
import { isLight, useTheme } from '../lib/theme';

// Barre d'onglets du téléphone : les 4 écrans les plus utilisés + « Plus » (menu complet)
const TABS = [
  { to: '/', label: 'Accueil', icon: LayoutDashboard },
  { to: '/personnel', label: 'Personnel', icon: Users },
  { to: '/pointage', label: 'Pointage', icon: ClipboardCheck },
  { to: '/absences', label: 'Absences', icon: UserRoundX, badge: 'absences' },
];

// Service informatique : uniquement le site (publications et contenu)
const TABS_INFO = [
  { to: '/publications', label: 'Publications', icon: Megaphone, badge: undefined },
  { to: '/site', label: 'Contenu', icon: Globe, badge: undefined },
  { to: '/comptes', label: 'Comptes', icon: KeyRound, badge: undefined },
];
const NAV_INFO = ['/publications', '/site', '/comptes'];
// Personnel STYFER : son espace uniquement
const TABS_EMP = [
  { to: '/', label: 'Accueil', icon: LayoutDashboard, badge: undefined },
  { to: '/presences', label: 'Présences', icon: ClipboardCheck, badge: undefined },
  { to: '/conges', label: 'Congés', icon: CalendarDays, badge: undefined },
  { to: '/demandes', label: 'Demandes', icon: Inbox, badge: undefined },
];
const NAV_EMP = [
  { to: '/', label: 'Mon espace', icon: LayoutDashboard },
  { to: '/presences', label: 'Mes présences', icon: ClipboardCheck },
  { to: '/conges', label: 'Congés et absences', icon: CalendarDays },
  { to: '/demandes', label: 'Mes demandes', icon: Inbox },
  { to: '/parcours', label: 'Mon parcours', icon: TrendingUp },
  { to: '/fiche', label: 'Ma fiche', icon: Users },
];

const NAV = [
  { to: '/', label: 'Tableau de bord', icon: LayoutDashboard, groupe: 'Pilotage' },
  { to: '/branches', label: 'Branches', icon: LayoutGrid, groupe: 'Pilotage' },
  { to: '/bilan', label: 'Bilan mensuel', icon: ChartNoAxesCombined, groupe: 'Pilotage' },
  { to: '/personnel', label: 'Personnel', icon: Users, groupe: 'Ressources humaines' },
  { to: '/pointage', label: 'Pointage', icon: ClipboardCheck, groupe: 'Ressources humaines' },
  { to: '/absences', label: 'Absences & congés', icon: UserRoundX, badge: 'absences', groupe: 'Ressources humaines' },
  { to: '/stage', label: 'Stage 2027', icon: GraduationCap, groupe: 'Ressources humaines' },
  { to: '/recrutement', label: 'Recrutement', icon: BriefcaseBusiness, groupe: 'Ressources humaines' },
  { to: '/formations', label: 'Formations', icon: BookOpenCheck, groupe: 'Ressources humaines' },
  { to: '/entretiens', label: 'Entretiens', icon: MessageSquareText, groupe: 'Ressources humaines' },
  { to: '/carrieres', label: 'Carrières', icon: TrendingUp, groupe: 'Ressources humaines' },
  { to: '/discipline', label: 'Discipline', icon: Scale, roles: ['DRH'], groupe: 'Ressources humaines' },
  { to: '/demandes', label: 'Demandes internes', icon: Inbox, groupe: 'Ressources humaines' },
  { to: '/echeances', label: 'Échéances', icon: CalendarClock, badge: 'echeances', groupe: 'Ressources humaines' },
  { to: '/documents', label: 'Documents RH', icon: FileText, groupe: 'Ressources humaines' },
  { to: '/energie', label: 'STYFER Énergie', icon: Fuel, groupe: 'Clients & Activités' },
  { to: '/clients', label: 'Demandes clients', icon: Handshake, groupe: 'Clients & Activités' },
  { to: '/prets', label: 'Prêts', icon: Landmark, groupe: 'Clients & Activités' },
  { to: '/messages', label: 'Messages clients', icon: MessageCircle, groupe: 'Clients & Activités' },
  { to: '/publications', label: 'Publications', icon: Megaphone, groupe: 'Clients & Activités' },
  { to: '/logistique', label: 'Finances & Logistique', icon: Wallet, groupe: 'Finances & Site' },
  { to: '/site', label: 'Contenu du site', icon: Globe, roles: ['INFORMATIQUE'], groupe: 'Finances & Site' },
  { to: '/comptes', label: 'Comptes', icon: KeyRound, roles: ['INFORMATIQUE'], groupe: 'Finances & Site' },
];

export default function Layout() {
  useTheme(); // mise à jour fluide du thème sans remontage complet
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const [meta, setMeta] = useState<{ today: string; absences: number; echeances: number } | null>(null);
  const loc = useLocation();
  const nav = useNavigate();

  useEffect(() => setOpen(false), [loc.pathname]);
  const info = user?.role === 'INFORMATIQUE';
  const emp = user?.role === 'EMPLOYE';
  useEffect(() => {
    if (info || emp) return;
    api('/dashboard').then((d) => setMeta({ today: d.today, absences: d.kpis.absencesEnAttente, echeances: d.kpis.echeances30 })).catch(() => {});
  }, [loc.pathname]);


  /** Menu latéral. `rail` : réduit aux icônes entre lg et xl (écrans moyens), complet à partir de xl. */
  const renderSidebar = (rail: boolean) => {
    const label = rail ? 'lg:hidden xl:inline' : ''; // texte masqué en mode rail
    return (
      <div className="flex h-full flex-col">
        <div className={clsx('px-5 pb-5 pt-6', rail && 'lg:px-3 xl:px-5')}>
          <img src={isLight() ? '/logo-styfer-light.png' : '/logo-styfer.png'} alt="STYFER GROUPE" className={clsx('h-10 w-auto', rail && 'lg:hidden xl:block')} />
          {rail && <img src={isLight() ? '/icon-styfer-light.png' : '/icon-styfer.png'} alt="STYFER" className="mx-auto hidden h-9 lg:block xl:hidden" />}
          <div className={clsx('mt-3 flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.25em] text-slate-400', rail && 'lg:hidden xl:flex')}>
            <span className="h-px flex-1 bg-gradient-to-r from-accent-400/60 to-transparent" /> Plateforme RH
          </div>
        </div>
        <nav className={clsx('min-h-0 flex-1 space-y-0.5 overflow-y-auto px-3', rail && 'lg:px-2 xl:px-3')}>
          {(() => {
            const items = emp ? NAV_EMP : NAV.filter((n) => info ? NAV_INFO.includes(n.to) : !('roles' in n) || (n.roles as string[]).includes(user?.role ?? ''));
            let dernierGroupe = '';
            return items.map((n: { to: string; label: string; icon: typeof Users; badge?: string; groupe?: string }) => {
              const count = n.badge === 'absences' ? meta?.absences : n.badge === 'echeances' ? meta?.echeances : 0;
              const nouveauGroupe = !emp && !info && n.groupe && n.groupe !== dernierGroupe;
              if (n.groupe) dernierGroupe = n.groupe;
              return (
                <div key={n.to}>
                  {nouveauGroupe && (
                    <div className={clsx('px-3 pb-1 pt-3.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-500 first:pt-1', rail && 'lg:hidden xl:block')}>
                      {n.groupe}
                    </div>
                  )}
                  <NavLink to={n.to} end={n.to === '/'} title={rail ? n.label : undefined}
                    className={({ isActive }) => clsx('group relative flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition',
                      rail && 'lg:justify-center lg:px-0 lg:py-2.5 xl:justify-start xl:px-3 xl:py-2',
                      isActive ? 'text-white' : 'text-slate-400 hover:bg-white/5 hover:text-slate-100')}>
                    {({ isActive }) => (
                      <>
                        {isActive && (
                          <motion.span layoutId={rail ? 'nav-active' : 'nav-active-drawer'} className="absolute inset-0 rounded-xl border border-accent-400/25 bg-accent-400/12"
                            transition={{ type: 'spring', stiffness: 420, damping: 34 }} />
                        )}
                        <span className="relative">
                          <n.icon className={clsx('h-[18px] w-[18px]', isActive && 'text-accent-400')} />
                          {!!count && rail && <span className="absolute -right-2 -top-1.5 hidden h-4 min-w-4 place-items-center rounded-full bg-accent-500 px-1 text-[9px] font-bold text-on-accent lg:grid xl:hidden">{count}</span>}
                        </span>
                        <span className={clsx('relative flex-1 truncate', label)}>{n.label}</span>
                        {!!count && <span className={clsx('relative rounded-full bg-accent-400/20 px-2 text-xs font-semibold text-accent-300', label)}>{count}</span>}
                      </>
                    )}
                  </NavLink>
                </div>
              );
            });
          })()}
        </nav>
        {/* Compte : une ligne (initiales, nom, déconnexion) */}
        <div className={clsx('m-3 mb-[max(0.75rem,env(safe-area-inset-bottom))] flex items-center gap-2.5 border-t border-white/5 pt-3', rail && 'lg:mx-2 lg:flex-col xl:mx-3 xl:flex-row')}>
          <NavLink to="/profil" title={user ? `Mon profil · ${user.nom}` : undefined}
            className={clsx('-m-1 flex min-w-0 flex-1 items-center gap-2.5 rounded-xl p-1 transition hover:bg-white/5', rail && 'lg:flex-none xl:flex-1')}>
            <UserAvatar photo={user?.photo} size={32} />
            <span className={clsx('min-w-0 flex-1 leading-tight', rail && 'lg:hidden xl:block')}>
              <span className="block truncate text-sm font-semibold text-white">{user?.nom}</span>
              <span className="block truncate text-[11px] text-slate-400">{user && ROLES[user.role]}</span>
            </span>
          </NavLink>
          <button onClick={() => { logout(); nav('/'); }} title="Se déconnecter"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-slate-400 transition hover:bg-white/5 hover:text-white">
            <LogOut className="h-4 w-4" />
          </button>
        </div>
        <Signature className={clsx('px-4 pb-3 pt-1', rail && 'lg:hidden xl:block')} />
      </div>
    );
  };

  return (
    <div className="relative min-h-full">
      <div className="grid-bg pointer-events-none fixed inset-0" />
      {/* Sidebar desktop */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[72px] border-r border-white/5 bg-ink-900/60 backdrop-blur-xl lg:block xl:w-64">{renderSidebar(true)}</aside>
      {/* Sidebar mobile */}
      <AnimatePresence>
        {open && (
          <>
            <motion.div className="fixed inset-0 z-40 bg-black/60 lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(false)} />
            <motion.aside className="fixed inset-y-0 left-0 z-50 w-72 border-r border-white/10 bg-ink-900/95 backdrop-blur-xl lg:hidden" initial={{ x: -300 }} animate={{ x: 0 }} exit={{ x: -300 }}>
              <button onClick={() => setOpen(false)} className="absolute right-3 top-3 p-2 text-slate-400"><X /></button>
              {renderSidebar(false)}
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      <div className="relative lg:pl-[72px] xl:pl-64">
        <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-white/5 bg-ink-900/60 px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] backdrop-blur-xl md:px-8">
          <img src={isLight() ? '/icon-styfer-light.png' : '/icon-styfer.png'} alt="STYFER" className="h-8 lg:hidden" />
          <div className="min-w-0 leading-tight lg:hidden">
            <div className="truncate font-display text-sm font-bold text-white">{(emp && ({ '': 'Mon espace', demandes: 'Mes demandes' } as Record<string, string>)[loc.pathname.split('/')[1] ?? '']) || TITRES[loc.pathname.split('/')[1] ?? ''] || 'STYFER RH'}</div>
            {meta && <div className="truncate text-[11px] capitalize text-slate-400">{fmtLong(meta.today)}</div>}
          </div>
          <div className="flex-1" />
          {meta && (
            <div className="hidden items-center gap-2 text-xs text-slate-400 sm:flex">
              <span className="relative flex h-1.5 w-1.5"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-accent-400 opacity-60" /><span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-accent-400" /></span>
              Simulation au <span className="font-semibold capitalize text-white">{fmtLong(meta.today)}</span>
            </div>
          )}
          <span className="mx-1 hidden h-5 w-px bg-white/10 sm:block" />
          {/* Actions : simples boutons icônes, sans cadre */}
          <div className="flex items-center gap-0.5">
            <ThemeToggle compact />
            {!info && !emp && <button onClick={() => nav('/echeances')} title="Échéances et demandes à traiter"
              className="relative grid h-9 w-9 place-items-center rounded-lg text-slate-400 transition hover:bg-white/5 hover:text-white">
              <Bell className="h-5 w-5" />
              {!!meta && meta.absences + meta.echeances > 0 && (
                <span className="absolute right-0.5 top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-accent-500 px-1 text-[9px] font-bold text-on-accent">
                  {meta.absences + meta.echeances}
                </span>
              )}
            </button>}
            {/* Profil (téléphone et tablette) : l'avatar ouvre la page Mon profil, d'où l'on se déconnecte */}
            <button onClick={() => nav('/profil')} title={user ? `Mon profil · ${user.nom}` : 'Mon profil'}
              className="ml-1 rounded-full transition hover:opacity-90 lg:hidden">
              <UserAvatar photo={user?.photo} size={34} />
            </button>
          </div>
        </header>
        <main className="relative mx-auto max-w-[1500px] px-4 pb-32 pt-5 md:px-8 md:py-8 lg:pb-8">
          <AnimatePresence mode="wait">
            <motion.div key={loc.pathname} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.25 }}>
              <Outlet />
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      <Copilote titrePage={TITRES[loc.pathname.split('/')[1] ?? ''] ?? ''} />

      {/* Barre d'onglets mobile : pilule flottante en verre dépoli */}
      <nav className="tabbar fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-30 mx-auto max-w-md rounded-full border border-white/10 bg-ink-900/80 p-1.5 backdrop-blur-xl lg:hidden">
        <div className="grid" style={{ gridTemplateColumns: `repeat(${(emp ? TABS_EMP : info ? TABS_INFO : TABS).length + 1}, minmax(0, 1fr))` }}>
          {(emp ? TABS_EMP : info ? TABS_INFO : TABS).map((t) => {
            const count = t.badge === 'absences' ? meta?.absences : 0;
            return (
              <NavLink key={t.to} to={t.to} end={t.to === '/'}
                className={({ isActive }) => clsx('relative flex flex-col items-center gap-0.5 rounded-full py-2 text-[10px] font-medium transition', isActive ? 'text-white' : 'text-slate-400')}>
                {({ isActive }) => (
                  <>
                    {isActive && <motion.span layoutId="tab-active" className="absolute inset-0 rounded-full bg-accent-400/15 ring-1 ring-accent-400/25" transition={{ type: 'spring', stiffness: 450, damping: 34 }} />}
                    <span className="relative">
                      <t.icon className={clsx('h-[22px] w-[22px]', isActive && 'text-accent-400')} />
                      {!!count && <span className="absolute -right-2.5 -top-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-accent-500 px-1 text-[9px] font-bold text-on-accent">{count}</span>}
                    </span>
                    <span className="relative">{t.label}</span>
                  </>
                )}
              </NavLink>
            );
          })}
          <button onClick={() => setOpen(true)} className={clsx('flex flex-col items-center gap-0.5 rounded-full py-2 text-[10px] font-medium', open ? 'text-white' : 'text-slate-400')}>
            <MoreHorizontal className="h-[22px] w-[22px]" /> Plus
          </button>
        </div>
      </nav>
    </div>
  );
}

const TITRES: Record<string, string> = {
  '': 'Tableau de bord', personnel: 'Personnel', pointage: 'Pointage', absences: 'Absences & congés',
  stage: 'Stage 2027', recrutement: 'Recrutement', formations: 'Formations', entretiens: "Entretiens d'évaluation", discipline: 'Discipline', demandes: 'Demandes internes', clients: 'Demandes clients', publications: 'Publications', prets: 'Prêts', messages: 'Messages clients', site: 'Contenu du site', comptes: 'Comptes', presences: 'Mes présences', conges: 'Congés et absences', parcours: 'Mon parcours', fiche: 'Ma fiche', branches: 'Branches', logistique: 'Finances & Logistique', carrieres: 'Carrières', echeances: 'Échéances', documents: 'Documents RH', bilan: 'Bilan mensuel', profil: 'Mon profil',
};
