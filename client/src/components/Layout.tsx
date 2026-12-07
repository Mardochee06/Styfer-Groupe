import clsx from 'clsx';
import { AnimatePresence, motion } from 'motion/react';
import { Bell, CalendarClock, CalendarDays, ClipboardCheck, FileText, GraduationCap, LayoutDashboard, LogOut, Menu, UserRoundX, Users, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { ThemeToggle } from './ui';
import { ROLES, fmtLong } from '../lib/constants';
import { isLight } from '../lib/theme';

const NAV = [
  { to: '/', label: 'Tableau de bord', icon: LayoutDashboard },
  { to: '/personnel', label: 'Personnel', icon: Users },
  { to: '/pointage', label: 'Pointage', icon: ClipboardCheck },
  { to: '/absences', label: 'Absences & congés', icon: UserRoundX, badge: 'absences' },
  { to: '/stage', label: 'Stage 2027', icon: GraduationCap },
  { to: '/echeances', label: 'Échéances', icon: CalendarClock, badge: 'echeances' },
  { to: '/documents', label: 'Documents RH', icon: FileText },
];

export default function Layout() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const [meta, setMeta] = useState<{ today: string; absences: number; echeances: number } | null>(null);
  const loc = useLocation();
  const nav = useNavigate();

  useEffect(() => setOpen(false), [loc.pathname]);
  useEffect(() => {
    api('/dashboard').then((d) => setMeta({ today: d.today, absences: d.kpis.absencesEnAttente, echeances: d.kpis.echeances30 })).catch(() => {});
  }, [loc.pathname]);

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="px-5 pb-6 pt-6">
        <img src={isLight() ? '/logo-styfer-light.png' : '/logo-styfer.png'} alt="STYFER GROUPE" className="h-12 w-auto" />
        <div className="mt-3 flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.25em] text-slate-400">
          <span className="h-px flex-1 bg-gradient-to-r from-gold-400/60 to-transparent" /> Plateforme RH
        </div>
      </div>
      <nav className="flex-1 space-y-1 px-3">
        {NAV.map((n) => {
          const count = n.badge === 'absences' ? meta?.absences : n.badge === 'echeances' ? meta?.echeances : 0;
          return (
            <NavLink key={n.to} to={n.to} end={n.to === '/'}
              className={({ isActive }) => clsx('group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition',
                isActive ? 'text-white' : 'text-slate-400 hover:bg-white/5 hover:text-slate-100')}>
              {({ isActive }) => (
                <>
                  {isActive && (
                    <motion.span layoutId="nav-active" className="absolute inset-0 rounded-xl border border-gold-400/30 bg-gradient-to-r from-gold-400/15 to-neon-cyan/5"
                      style={{ boxShadow: '0 0 24px -8px rgba(236,195,95,.6)' }} transition={{ type: 'spring', stiffness: 400, damping: 32 }} />
                  )}
                  <n.icon className={clsx('relative h-[18px] w-[18px]', isActive && 'text-gold-400')} />
                  <span className="relative flex-1">{n.label}</span>
                  {!!count && <span className="relative rounded-full bg-gold-400/20 px-2 text-xs font-semibold text-gold-300">{count}</span>}
                </>
              )}
            </NavLink>
          );
        })}
      </nav>
      <div className="m-3 rounded-2xl border border-white/10 bg-gradient-to-br from-white/[0.06] to-transparent p-4">
        <div className="text-sm font-semibold text-white">{user?.nom}</div>
        <div className="text-xs text-slate-400">{user && ROLES[user.role]}</div>
        <button onClick={() => { logout(); nav('/'); }} className="mt-3 flex items-center gap-2 text-xs text-slate-400 transition hover:text-gold-300">
          <LogOut className="h-3.5 w-3.5" /> Changer de compte
        </button>
      </div>
    </div>
  );

  return (
    <div className="relative min-h-full">
      <div className="grid-bg pointer-events-none fixed inset-0" />
      {/* Sidebar desktop */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 border-r border-white/5 bg-ink-900/60 backdrop-blur-xl lg:block">{sidebar}</aside>
      {/* Sidebar mobile */}
      <AnimatePresence>
        {open && (
          <>
            <motion.div className="fixed inset-0 z-40 bg-black/60 lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(false)} />
            <motion.aside className="fixed inset-y-0 left-0 z-50 w-72 border-r border-white/10 bg-ink-900/95 backdrop-blur-xl lg:hidden" initial={{ x: -300 }} animate={{ x: 0 }} exit={{ x: -300 }}>
              <button onClick={() => setOpen(false)} className="absolute right-3 top-3 p-2 text-slate-400"><X /></button>
              {sidebar}
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      <div className="relative lg:pl-64">
        <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-white/5 bg-ink-900/60 px-4 py-3 backdrop-blur-xl md:px-8">
          <button onClick={() => setOpen(true)} className="rounded-lg p-2 text-slate-300 hover:bg-white/10 lg:hidden"><Menu className="h-5 w-5" /></button>
          <img src={isLight() ? '/icon-styfer-light.png' : '/icon-styfer.png'} className="h-8 lg:hidden" />
          <div className="flex-1" />
          {meta && (
            <div className="hidden items-center gap-2 rounded-full border border-cyan-400/20 bg-cyan-400/5 px-3 py-1.5 text-xs text-slate-300 sm:flex">
              <span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-cyan-400 opacity-75" /><span className="relative inline-flex h-2 w-2 rounded-full bg-cyan-400" /></span>
              <CalendarDays className="h-3.5 w-3.5 text-cyan-400" /> Simulation au <b className="font-semibold capitalize text-white">{fmtLong(meta.today)}</b>
            </div>
          )}
          <ThemeToggle />
          <button onClick={() => nav('/echeances')} className="relative rounded-xl border border-white/10 bg-white/5 p-2 text-slate-300 transition hover:text-gold-300">
            <Bell className="h-5 w-5" />
            {!!meta && meta.absences + meta.echeances > 0 && (
              <span className="absolute -right-1.5 -top-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-gold-400 px-1 text-[10px] font-bold text-ink-900 shadow-[0_0_12px_rgba(236,195,95,.8)]">
                {meta.absences + meta.echeances}
              </span>
            )}
          </button>
          <div className="hidden items-center gap-3 rounded-xl border border-white/10 bg-white/5 py-1 pl-1 pr-3 md:flex">
            <div className="grid h-8 w-8 place-items-center rounded-lg bg-gradient-to-br from-gold-400 to-gold-600 text-xs font-bold text-ink-900">{user?.role === 'DRH' ? 'RH' : user?.role === 'DAF' ? 'FL' : 'SC'}</div>
            <div className="leading-tight">
              <div className="text-xs font-semibold text-white">{user?.nom}</div>
              <div className="text-[10px] text-slate-400">{user && ROLES[user.role]}</div>
            </div>
          </div>
        </header>
        <main className="relative mx-auto max-w-[1500px] px-4 py-6 md:px-8 md:py-8">
          <AnimatePresence mode="wait">
            <motion.div key={loc.pathname} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.25 }}>
              <Outlet />
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
    </div>
  );
}
