import clsx from 'clsx';
import { AnimatePresence, animate, motion, useMotionValue, useTransform } from 'motion/react';
import { Eye, EyeOff, Moon, Sun, UserRound, X } from 'lucide-react';
import { useEffect, useState, type InputHTMLAttributes, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { branche, initials } from '../lib/constants';
import { C, isLight, useTheme } from '../lib/theme';

export function Card({ className, children, delay = 0 }: { className?: string; children: ReactNode; delay?: number }) {
  return (
    <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, delay, ease: [0.22, 1, 0.36, 1] }}
      className={clsx('glass p-5 md:p-6', className)}>
      {children}
    </motion.div>
  );
}

export function CardTitle({ icon, children, action }: { icon?: ReactNode; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-4 flex items-center justify-between gap-2">
      <h3 className="flex items-center gap-2 font-display text-sm font-semibold uppercase tracking-wider text-slate-300">
        {icon && <span className="text-accent-400">{icon}</span>}
        {children}
      </h3>
      {action}
    </div>
  );
}

export function PageHeader({ title, subtitle, children }: { title: string; subtitle?: string; children?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-col gap-3 md:mb-6 md:flex-row md:items-end md:justify-between md:gap-4">
      <motion.div initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }}>
        <h1 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl md:text-4xl">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-slate-400">{subtitle}</p>}
      </motion.div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}

export function Button({ children, variant = 'primary', className, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'ghost' | 'danger' | 'secondary' }) {
  return (
    <button {...props}
      className={clsx('inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition active:scale-[.97] disabled:cursor-not-allowed disabled:opacity-40', {
        'bg-gradient-to-r from-accent-500 to-accent-600 text-on-accent shadow-[0_0_24px_-4px_rgba(var(--accent-rgb),.6)] hover:shadow-[0_0_32px_-2px_rgba(var(--accent-rgb),.8)]': variant === 'primary',
        'border border-white/10 bg-white/5 text-slate-200 hover:border-white/25 hover:bg-white/10': variant === 'ghost',
        'border border-red-400/30 bg-red-500/10 text-red-300 hover:bg-red-500/20': variant === 'danger',
        'border border-accent-400/40 bg-accent-400/10 text-white hover:bg-accent-400/20': variant === 'secondary',
      }, className)}>
      {children}
    </button>
  );
}

export function Badge({ children, color = C.slate, className }: { children: ReactNode; color?: string; className?: string }) {
  return (
    <span className={clsx('inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium', className)}
      style={{ color, backgroundColor: `${color}1f`, boxShadow: `inset 0 0 0 1px ${color}40` }}>
      {children}
    </span>
  );
}

export function BrancheBadge({ value }: { value: string }) {
  const b = branche(value);
  return <Badge color={b.color}><span className="h-1.5 w-1.5 rounded-full" style={{ background: b.color }} />{b.short}</Badge>;
}

export function Avatar({ prenom, nom, brancheKey, size = 40, photo }: { prenom: string; nom: string; brancheKey: string; size?: number; photo?: string | null }) {
  const c = branche(brancheKey).color;
  if (photo) return <img src={photo} alt={`${prenom} ${nom}`} className="shrink-0 rounded-full object-cover" style={{ width: size, height: size, boxShadow: `0 0 0 1.5px ${c}88` }} />;
  return (
    <div className="relative grid shrink-0 place-items-center rounded-full font-display font-semibold text-white"
      style={{
        width: size, height: size, fontSize: size * 0.36,
        // Thème clair : aplat léger + liseré fin, sans halo (le halo fait une tache grise sur le blanc)
        ...(isLight()
          ? { background: `${c}14`, boxShadow: `inset 0 0 0 1.5px ${c}59` }
          : { background: `radial-gradient(circle at 30% 30%, ${c}66, ${c}22 70%)`, boxShadow: `0 0 0 1.5px ${c}88, 0 0 18px -4px ${c}` }),
      }}>
      {initials(prenom, nom)}
    </div>
  );
}

/** Nombre animé (compteur qui défile au chargement). */
export function Counter({ value, decimals = 0, suffix = '' }: { value: number; decimals?: number; suffix?: string }) {
  const mv = useMotionValue(0);
  const txt = useTransform(mv, (v) => v.toLocaleString('fr-FR', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }) + suffix);
  useEffect(() => {
    const c = animate(mv, value, { duration: 1.4, ease: [0.22, 1, 0.36, 1] });
    return c.stop;
  }, [value, mv]);
  return <motion.span>{txt}</motion.span>;
}

/** Anneau de progression lumineux. */
export function Ring({ value, size = 56, stroke = 5, color = C.accent, children }: { value: number; size?: number; stroke?: number; color?: string; children?: ReactNode }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative grid place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} stroke={isLight() ? 'rgba(15,23,42,.07)' : 'rgba(255,255,255,.08)'} strokeWidth={stroke} fill="none" />
        <motion.circle cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth={stroke} fill="none" strokeLinecap="round"
          strokeDasharray={c} initial={{ strokeDashoffset: c }} animate={{ strokeDashoffset: c * (1 - Math.min(1, Math.max(0, value))) }}
          transition={{ duration: 0.9, ease: 'easeOut' }} />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-xs font-semibold">{children}</div>
    </div>
  );
}

export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-50 grid place-items-end overflow-y-auto bg-ink-950/70 backdrop-blur-sm sm:place-items-center sm:p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={onClose}>
          <motion.div initial={{ opacity: 0, scale: 0.97, y: 40 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, y: 30 }}
            onMouseDown={(e) => e.stopPropagation()}
            className={clsx('glass relative max-h-[92dvh] w-full overflow-y-auto rounded-b-none border-accent-400/20 bg-ink-800/95 p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:max-h-none sm:overflow-visible sm:rounded-2xl sm:p-6', wide ? 'max-w-3xl' : 'max-w-lg')}>
            <div className="mb-5 flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-white sm:text-xl">{title}</h2>
              <button onClick={onClose} className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"><X className="h-5 w-5" /></button>
            </div>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

export function Loader() {
  return (
    <div className="grid h-64 place-items-center">
      <div className="relative h-14 w-14">
        <div className="absolute inset-0 animate-spin rounded-full border-2 border-transparent border-t-accent-400 border-r-accent-600" />
        <img src={isLight() ? '/icon-styfer-light.png' : '/icon-styfer.png'} className="absolute inset-2 object-contain opacity-80" />
      </div>
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="rounded-xl border border-dashed border-white/10 p-6 text-center text-sm text-slate-500">{children}</div>;
}

export const chartTooltip = {
  get contentStyle() { return { background: C.tooltipBg, border: `1px solid ${C.grid}`, borderRadius: 12, color: C.tooltipText, fontSize: 12, boxShadow: '0 12px 30px -12px rgba(0,0,0,.35)' }; },
  get itemStyle() { return { color: C.tooltipText }; },
  labelStyle: { get color() { return C.slate; } },
};

/** Bascule thème clair / sombre (mémorisée dans le navigateur). */
export function ThemeToggle({ className, compact }: { className?: string; compact?: boolean }) {
  const { theme, toggle } = useTheme();
  const dark = theme === 'dark';
  // Variante compacte (en-tête) : simple bouton icône montrant le thème de destination
  if (compact) return (
    <button onClick={toggle} title={dark ? 'Passer au thème clair' : 'Passer au thème sombre'}
      className={clsx('grid h-9 w-9 place-items-center rounded-lg text-slate-400 transition hover:bg-white/5 hover:text-white', className)}>
      {dark ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
    </button>
  );
  return (
    <button onClick={toggle} title={dark ? 'Passer au thème clair' : 'Passer au thème sombre'}
      className={clsx('relative flex h-9 w-16 items-center rounded-full border border-white/10 bg-white/5 p-1 transition hover:border-accent-400/40', className)}>
      <motion.span layout transition={{ type: 'spring', stiffness: 500, damping: 30 }}
        className={clsx('grid h-7 w-7 place-items-center rounded-full bg-gradient-to-br from-accent-400 to-accent-600 text-on-accent shadow-[0_0_14px_rgba(var(--accent-rgb),.6)]', dark ? 'ml-0' : 'ml-auto')}>
        {dark ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
      </motion.span>
    </button>
  );
}

/** Avatar du compte connecté : sa photo si elle existe, sinon une silhouette sur fond d'accent. */
export function UserAvatar({ photo, size = 32, className }: { photo?: string | null; size?: number; className?: string }) {
  return (
    <span className={clsx('grid shrink-0 place-items-center overflow-hidden rounded-full bg-accent-500/15 text-accent-300 ring-1 ring-accent-400/30', className)} style={{ width: size, height: size }}>
      {photo ? <img src={photo} alt="Photo de profil" className="h-full w-full object-cover" />
        : <UserRound style={{ width: size * 0.55, height: size * 0.55 }} strokeWidth={1.8} />}
    </span>
  );
}

/** Champ de mot de passe avec un œil pour afficher ou masquer la saisie. */
export function MotDePasse({ className, ...props }: Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>) {
  const [voir, setVoir] = useState(false);
  return (
    <div className="relative">
      <input {...props} type={voir ? 'text' : 'password'} className={clsx('input pr-11', className)} />
      <button type="button" tabIndex={-1} onClick={() => setVoir(!voir)} disabled={props.disabled}
        aria-label={voir ? 'Masquer le mot de passe' : 'Afficher le mot de passe'} title={voir ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
        className="absolute right-1.5 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-lg text-slate-400 transition hover:text-white disabled:opacity-40">
        {voir ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  );
}

/** Signature du développeur, discrète, en pied d'écran. */
export function Signature({ className }: { className?: string }) {
  return <p className={clsx('text-center text-[11px] text-slate-500', className)}>Développé par <span className="font-semibold text-slate-400">Chemardo Dev</span></p>;
}
