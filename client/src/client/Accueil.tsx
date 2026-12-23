/** Accueil de la vitrine : accroche, carrousel d'affiches, branches, engagements. */
import clsx from 'clsx';
import { motion } from 'motion/react';
import { ArrowRight, Building2, ChevronLeft, ChevronRight, MessageCircle, PlayCircle, ShieldCheck } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { C } from '../lib/theme';
import { BRANCHES_CLIENT, wa } from './data';
import { media, useReglages, useVitrine } from './vitrine';

function Affiches() {
  const AFFICHES = useVitrine().vitrine?.affiches ?? [];
  const ref = useRef<HTMLDivElement>(null);
  const [i, setI] = useState(0);
  const pause = useRef(false);
  const aller = (n: number) => {
    const el = ref.current; if (!el || !AFFICHES.length) return;
    const cible = (n + AFFICHES.length) % AFFICHES.length;
    const enfant = el.children[cible] as HTMLElement | undefined;
    if (enfant) el.scrollTo({ left: enfant.offsetLeft - el.offsetLeft, behavior: 'smooth' });
    setI(cible);
  };
  // Défilement automatique toutes les 5 s (suspendu quand la personne fait glisser)
  useEffect(() => {
    const t = setInterval(() => {
      if (pause.current || AFFICHES.length < 2) return;
      aller(i + 1);
    }, 5000);
    return () => clearInterval(t);
  }, [i, AFFICHES.length]);
  const surScroll = () => {
    const el = ref.current; if (!el || !el.children.length) return;
    const w = (el.children[0] as HTMLElement).offsetWidth + 12;
    if (w > 0) setI(Math.min(AFFICHES.length - 1, Math.max(0, Math.round(el.scrollLeft / w))));
  };
  if (!AFFICHES.length) return null; // pas d'affiche en cours : rubrique masquée
  return (
    <section className="mt-6">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="font-display text-xl font-bold text-white">À l'affiche</h2>
        <div className="flex items-center gap-2">
          <Link to="/client/annonceurs" className="text-xs text-slate-400 hover:text-white">Diffuser ma pub</Link>
          {AFFICHES.length > 1 && (
            <div className="hidden items-center gap-1 sm:flex">
              <button type="button" aria-label="Affiche précédente" onClick={() => aller(i - 1)} className="grid h-8 w-8 place-items-center rounded-full border border-white/10 text-slate-300 transition hover:bg-white/5 hover:text-white"><ChevronLeft className="h-4 w-4" /></button>
              <button type="button" aria-label="Affiche suivante" onClick={() => aller(i + 1)} className="grid h-8 w-8 place-items-center rounded-full border border-white/10 text-slate-300 transition hover:bg-white/5 hover:text-white"><ChevronRight className="h-4 w-4" /></button>
            </div>
          )}
        </div>
      </div>
      <div ref={ref} onScroll={surScroll} onPointerDown={() => (pause.current = true)} onPointerUp={() => setTimeout(() => (pause.current = false), 4000)}
        className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 [scrollbar-width:none] sm:mx-0 sm:px-0">
        {AFFICHES.map((a) => {
          const contenu = (
            <>
              <img src={media(a.photo)} alt="" className="absolute inset-0 h-full w-full object-cover transition duration-700 group-hover:scale-105" />
              <div className="absolute inset-x-0 bottom-0 z-10 p-5">
                <span className="rounded-full bg-white/15 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider backdrop-blur">{a.type}</span>
                <div className="mt-2 font-display text-2xl font-bold leading-tight">{a.titre}</div>
                <div className="text-sm opacity-85">{a.sousTitre}</div>
                <div className="mt-1 text-xs opacity-70">{a.quand} · {a.lieu}</div>
                {a.annonceur && <div className="mt-0.5 text-[10px] uppercase tracking-wider opacity-60">{a.annonceur}</div>}
                <span className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold">{a.cta} <ArrowRight className="h-4 w-4" /></span>
              </div>
            </>
          );
          const cls = 'photo-tile group relative block h-64 w-[86%] shrink-0 snap-start overflow-hidden rounded-[26px] sm:w-[58%] lg:w-[40%]';
          return a.lien
            ? <Link key={a.id} to={a.lien} className={cls}>{contenu}</Link>
            : <a key={a.id} href={wa(`Bonjour STYFER, je suis intéressé(e) par « ${a.titre} » (${a.quand}). Pouvez-vous me donner plus d'informations ?`)} target="_blank" rel="noreferrer" className={cls}>{contenu}</a>;
        })}
      </div>
      <div className="mt-2 flex justify-center gap-1.5">
        {AFFICHES.map((a, j) => <span key={a.id} className={clsx('h-1.5 rounded-full transition-all', j === i ? 'w-5 bg-accent-400' : 'w-1.5 bg-white/20')} />)}
      </div>
    </section>
  );
}

const ENGAGEMENTS = [
  { icon: PlayCircle, titre: 'Visitez avant de vous déplacer', texte: 'Vidéos des biens et des véhicules, visite en direct sur WhatsApp.' },
  { icon: MessageCircle, titre: 'Réponse rapide', texte: 'Votre demande arrive déjà rédigée à nos conseillers sur WhatsApp.' },
  { icon: ShieldCheck, titre: 'Personnel vérifié STYFER', texte: 'Agents et dames de ménage contrôlés, formés et remplacés si besoin.' },
  { icon: Building2, titre: 'Tout se conclut en agence', texte: 'Paiement, signature et remise des clés en face à face, en toute confiance.' },
];

export default function Accueil() {
  const { site } = useReglages();
  return (
    <div>
      <motion.section initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }} className="hero-gradient relative overflow-hidden rounded-[28px] p-6 md:p-10">
        <div className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full border border-white/15" />
        <div className="pointer-events-none absolute -right-4 top-10 h-40 w-40 rounded-full border border-white/10" />
        <div className="relative max-w-xl">
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.06, duration: 0.35 }} className="hero-muted text-xs font-semibold uppercase tracking-[0.25em]">STYFER GROUPE · Brazzaville</motion.div>
          <motion.h1 initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.12, duration: 0.4 }} className="mt-3 font-display text-[1.9rem] font-bold leading-[1.1] md:text-5xl">Se loger, rouler, être&nbsp;servi.<br /><span className="hero-accent">Au même endroit.</span></motion.h1>
          <motion.p initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.18, duration: 0.35 }} className="hero-muted mt-3 text-sm md:text-base">Appartements et terrains, véhicules, carburant au litre, sécurité et ménage, visibilité en ligne et financement de vos projets.</motion.p>
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.24, duration: 0.35 }} className="mt-5 flex flex-wrap gap-2">
            <a href="#services" className="hero-btn inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold">Découvrir nos services <ArrowRight className="h-4 w-4" /></a>
            <a href={wa('Bonjour STYFER, je souhaite être conseillé(e).')} target="_blank" rel="noreferrer" className="hero-btn-ghost inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold"><MessageCircle className="h-4 w-4" /> WhatsApp</a>
          </motion.div>
        </div>
      </motion.section>

      <Affiches />

      <section id="services" className="mt-10 scroll-mt-20">
        <motion.h2 initial={{ opacity: 0, y: 10 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: 0.4 }} transition={{ duration: 0.35 }} className="mb-3 font-display text-xl font-bold text-white">Nos services</motion.h2>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
          {BRANCHES_CLIENT.map((b, i) => (
            <motion.div key={b.key} initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: 0.15 }} transition={{ delay: i * 0.05, duration: 0.38, ease: [0.22, 1, 0.36, 1] }} whileHover={{ y: -4 }} whileTap={{ scale: 0.98 }}>
              <Link to={b.lien} className="photo-tile group relative block h-44 overflow-hidden rounded-[24px] lg:h-56">
                <img src={site.photos?.[b.key] ? media(site.photos[b.key]) : b.photo} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover transition duration-700 group-hover:scale-105" />
                <div className="absolute inset-x-0 bottom-0 z-10 p-4">
                  <div className="mb-2 flex items-center gap-2 text-[11px] font-semibold tracking-[0.2em] opacity-75"><span>0{i + 1}</span><span className="h-[3px] w-6 rounded-full transition-all duration-300 group-hover:w-9" style={{ background: C.branche(b.key) }} /></div>
                  <div className="font-display text-lg font-bold uppercase leading-tight tracking-wide">STYFER<br />{b.nom}</div>
                  <div className="mt-1 text-xs opacity-80">{b.accroche}</div>
                </div>
              </Link>
            </motion.div>
          ))}
        </div>
      </section>

      <section className="mt-10">
        <motion.h2 initial={{ opacity: 0, y: 10 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: 0.4 }} transition={{ duration: 0.35 }} className="mb-3 font-display text-xl font-bold text-white">Nos engagements</motion.h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {ENGAGEMENTS.map((e, i) => (
            <motion.div key={e.titre} initial={{ opacity: 0, y: 14 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: 0.2 }} transition={{ delay: i * 0.06, duration: 0.35 }} whileHover={{ y: -2 }} className="glass p-5 transition-colors hover:border-white/15">
              <e.icon className="h-6 w-6" style={{ color: C.accent }} />
              <div className="mt-3 font-semibold text-white">{e.titre}</div>
              <p className="mt-1 text-sm text-slate-400">{e.texte}</p>
            </motion.div>
          ))}
        </div>
      </section>
    </div>
  );
}
