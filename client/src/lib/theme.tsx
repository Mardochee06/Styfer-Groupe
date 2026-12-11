import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

export type Theme = 'dark' | 'light';
let current: Theme = (localStorage.getItem('styfer_theme') as Theme) || 'dark';

/** Palette sombre (néon sur nuit) et claire (tons profonds sur blanc). Couleurs de branche validées pour le daltonisme. */
const PALETTES = {
  dark: {
    accent: '#5b9cff', cyan: '#22d3ee', green: '#34d399', amber: '#fbbf24', slate: '#94a3b8', red: '#f87171',
    violet: '#a78bfa', pink: '#f472b6', blue: '#60a5fa', orange: '#fb923c', light: '#e2e8f0', soft: '#cbd5e1',
    grid: 'rgba(255,255,255,.06)', surface: '#050b1a', tick: '#64748b', tooltipBg: 'rgba(10,22,48,.95)', tooltipText: '#e2e8f0',
    br: { DIRECTION: '#e2e8f0', IMMOBILIER: '#ecc35f', AUTO: '#22d3ee', ENERGIE: '#f472b6', SERVICE: '#a78bfa', ONLINE: '#fb923c', FINANCE: '#34d399' },
  },
  light: {
    accent: '#2563eb', cyan: '#0891b2', green: '#059669', amber: '#d97706', slate: '#64748b', red: '#dc2626',
    violet: '#7c3aed', pink: '#db2777', blue: '#2563eb', orange: '#ea580c', light: '#334155', soft: '#475569',
    grid: 'rgba(11,30,63,.08)', surface: '#ffffff', tick: '#64748b', tooltipBg: 'rgba(255,255,255,.97)', tooltipText: '#0b1e3f',
    br: { DIRECTION: '#1e293b', IMMOBILIER: '#b7791f', AUTO: '#0891b2', ENERGIE: '#db2777', SERVICE: '#7c3aed', ONLINE: '#ea580c', FINANCE: '#059669' },
  },
};

const pal = () => PALETTES[current];
/** Couleurs du thème courant (lues à chaque rendu). */
export const C = {
  get accent() { return pal().accent; }, get cyan() { return pal().cyan; }, get green() { return pal().green; },
  get amber() { return pal().amber; }, get slate() { return pal().slate; }, get red() { return pal().red; },
  get violet() { return pal().violet; }, get pink() { return pal().pink; }, get blue() { return pal().blue; },
  get orange() { return pal().orange; }, get light() { return pal().light; }, get soft() { return pal().soft; },
  get grid() { return pal().grid; }, get surface() { return pal().surface; }, get tick() { return pal().tick; },
  get tooltipBg() { return pal().tooltipBg; }, get tooltipText() { return pal().tooltipText; },
  branche: (k: string) => pal().br[k as keyof typeof PALETTES.dark.br] ?? pal().br.DIRECTION,
};
export const isLight = () => current === 'light';

const Ctx = createContext<{ theme: Theme; toggle: () => void }>({ theme: current, toggle: () => {} });

function apply(t: Theme) {
  document.documentElement.classList.toggle('light', t === 'light');
  document.documentElement.classList.toggle('dark', t === 'dark');
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t === 'light' ? '#ffffff' : '#050b1a');
}
apply(current);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>(current);
  useEffect(() => {
    current = theme;
    apply(theme);
    localStorage.setItem('styfer_theme', theme);
  }, [theme]);
  const toggle = () => {
    current = theme === 'dark' ? 'light' : 'dark'; // mis à jour avant le rendu suivant
    setTheme(current);
  };
  // La clé force un nouveau rendu complet (graphiques compris) avec la nouvelle palette
  return <Ctx.Provider value={{ theme, toggle }}><div key={theme} className="contents">{children}</div></Ctx.Provider>;
}
export const useTheme = () => useContext(Ctx);
