/** Briques communes de la vitrine client : galerie photo + vidéo, bouton WhatsApp, coordonnées du client. */
import { MotDePasse } from '../components/ui';
import clsx from 'clsx';
import { Building2, CheckCircle2, MessageCircle, Play, Send, UserRound } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { C } from '../lib/theme';
import { wa } from './data';
import { media } from './vitrine';
import { acceder, ecrireSession, espace, lireSession, type Session } from './espace';

export function WhatsAppButton({ message, children, variant = 'primary', className }: { message: string; children: ReactNode; variant?: 'primary' | 'ghost'; className?: string }) {
  return (
    <a href={wa(message)} target="_blank" rel="noreferrer"
      className={clsx('inline-flex items-center justify-center gap-2 rounded-full px-5 py-3 text-sm font-semibold transition active:scale-[.97]',
        variant === 'primary' ? 'bg-accent-500 text-on-accent hover:bg-accent-600' : 'border border-white/15 text-white hover:bg-white/5', className)}>
      <MessageCircle className="h-4 w-4" /> {children}
    </a>
  );
}

/** Rappel : l'application facilite, l'agence conclut (paiement, signature, remise des clés). */
export function NoteAgence({ children }: { children: ReactNode }) {
  return (
    <div className="flex gap-3 rounded-2xl border border-white/10 p-3.5 text-xs leading-relaxed text-slate-400">
      <Building2 className="h-4 w-4 shrink-0 text-accent-400" /><p>{children}</p>
    </div>
  );
}

/** Galerie : la vidéo de visite en premier quand elle existe, puis les photos. */
export function Galerie({ photos: brutes, video: v, titre }: { photos: string[]; video?: string | null; titre: string }) {
  const photos = brutes.map(media); const video = v ? media(v) : null;
  const medias = [...(video ? [{ t: 'video' as const, src: video }] : []), ...photos.map((src) => ({ t: 'photo' as const, src }))];
  const [i, setI] = useState(0);
  const m = medias[i];
  return (
    <div>
      <div className="relative aspect-[4/3] overflow-hidden rounded-[24px] bg-black sm:aspect-video">
        {m.t === 'video'
          ? <video key={m.src} src={m.src} poster={photos[0]} controls playsInline preload="metadata" className="h-full w-full object-contain" />
          : <img src={m.src} alt={titre} className="h-full w-full object-cover" />}
      </div>
      {medias.length > 1 && (
        <div className="mt-2 flex gap-2 overflow-x-auto pb-1">
          {medias.map((x, j) => (
            <button key={j} onClick={() => setI(j)} className={clsx('relative h-16 w-24 shrink-0 overflow-hidden rounded-xl ring-2 transition', j === i ? 'ring-accent-400' : 'ring-transparent opacity-70 hover:opacity-100')}>
              <img src={x.t === 'video' ? photos[0] : x.src} alt="" className="h-full w-full object-cover" />
              {x.t === 'video' && <span className="on-photo absolute inset-0 grid place-items-center bg-black/40"><span className="flex items-center gap-1 text-[10px] font-semibold"><Play className="h-3.5 w-3.5 fill-current" />Visite</span></span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

const CLE = 'styfer_client_contact';
/** Session client partagée par tous les écrans (mise à jour à la connexion et à la déconnexion). */
export function useSession() {
  const [s, setS] = useState<Session | null>(lireSession);
  useEffect(() => { const f = () => setS(lireSession()); window.addEventListener('styfer-session', f); return () => window.removeEventListener('styfer-session', f); }, []);
  return s;
}
/** Coordonnées du client : son compte s'il est connecté, sinon nom, téléphone et code (création ou connexion à l'envoi). */
export function useContact() {
  const session = useSession();
  const [c, setC] = useState<{ nom: string; tel: string; code: string }>(() => { try { return { code: '', ...JSON.parse(localStorage.getItem(CLE) ?? ''), }; } catch { return { nom: '', tel: '', code: '' }; } });
  const maj = (x: Partial<typeof c>) => { const n = { ...c, ...x }; setC(n); localStorage.setItem(CLE, JSON.stringify({ nom: n.nom, tel: n.tel })); };
  const contact = session ? { nom: session.client.nom, tel: session.client.telephone } : { nom: c.nom, tel: c.tel };
  const ok = !!session || (c.nom.trim().length >= 2 && c.tel.replace(/\D/g, '').length >= 9 && /^\d{4}$/.test(c.code));
  return { contact, saisie: c, maj, ok, session };
}
export function ChampsContact({ saisie, maj, session }: ReturnType<typeof useContact>) {
  if (session) return (
    <div className="flex items-center gap-3 rounded-2xl border border-white/10 p-3 text-sm">
      <UserRound className="h-4 w-4 shrink-0 text-accent-400" />
      <div className="min-w-0 flex-1"><div className="truncate font-medium text-white">{session.client.nom}</div><div className="text-xs text-slate-400">{session.client.telephone}</div></div>
      <button onClick={() => ecrireSession(null)} className="shrink-0 text-xs text-slate-400 underline-offset-2 hover:underline">Changer</button>
    </div>
  );
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div><label className="label">Votre nom</label><input className="input" autoComplete="name" value={saisie.nom} onChange={(e) => maj({ nom: e.target.value })} placeholder="Prénom et nom" /></div>
        <div><label className="label">Téléphone</label><input className="input" inputMode="tel" autoComplete="tel" value={saisie.tel} onChange={(e) => maj({ tel: e.target.value })} placeholder="06 123 45 67" /></div>
      </div>
      <div>
        <label className="label">Code personnel (4 chiffres)</label>
        <MotDePasse className="tracking-[0.5em]" inputMode="numeric" autoComplete="current-password" maxLength={4} value={saisie.code} onChange={(e) => maj({ code: e.target.value.replace(/\D/g, '').slice(0, 4) })} placeholder="••••" />
        <p className="mt-1 text-xs text-slate-500">Première fois : choisissez un code. Il protège « Mon espace », où vous suivez vos demandes.</p>
      </div>
    </div>
  );
}
export const signature = (c: { nom: string; tel: string }) => `\n\n${c.nom} · ${c.tel}`;

type Demande = { branche: 'IMMOBILIER' | 'AUTO' | 'ENERGIE' | 'SERVICE' | 'ONLINE' | 'FINANCE'; type: 'VISITE' | 'RESERVATION' | 'LOCATION' | 'ESSAI' | 'DEVIS' | 'COMMANDE' | 'RENDEZ_VOUS'; objet: string; montant_estime?: number | null; date_souhaitee?: string | null };
/**
 * Envoi d'une demande : crée le compte (ou connecte) au besoin, enregistre la demande chez STYFER,
 * puis propose de prévenir aussi un conseiller sur WhatsApp.
 */
export function Envoyer({ c, demande, message, disabled, children, className }: { c: ReturnType<typeof useContact>; demande: Demande; message: string; disabled?: boolean; children: ReactNode; className?: string }) {
  const [etat, setEtat] = useState<'' | 'envoi' | string>('');
  const [err, setErr] = useState('');
  if (etat && etat !== 'envoi') return (
    <div className="rounded-2xl border p-4 text-center" style={{ borderColor: `${C.green}55` }}>
      <CheckCircle2 className="mx-auto h-8 w-8" style={{ color: C.green }} />
      <div className="mt-2 font-display text-lg font-semibold text-white">Demande envoyée</div>
      <div className="font-mono text-xs text-slate-400">{etat}</div>
      <p className="mt-1 text-sm text-slate-400">Un conseiller vous répond et fixe le rendez-vous. Suivez tout dans Mon espace.</p>
      <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:justify-center">
        <Link to="/client/espace" className="inline-flex items-center justify-center gap-2 rounded-full bg-accent-500 px-5 py-3 text-sm font-semibold text-on-accent">Voir Mon espace</Link>
        <WhatsAppButton variant="ghost" message={`${message}\nRéf. ${etat}`}>Prévenir sur WhatsApp</WhatsAppButton>
      </div>
    </div>
  );
  const envoyer = async () => {
    setErr(''); setEtat('envoi');
    try {
      if (!c.session) await acceder(c.saisie.nom.trim(), c.saisie.tel, c.saisie.code);
      const r = await espace<{ ref: string }>('/demandes', { method: 'POST', body: { ...demande, details: message } });
      setEtat(r.ref);
    } catch (e) { setErr((e as Error).message); setEtat(''); }
  };
  return (
    <div>
      <button disabled={!c.ok || disabled || etat === 'envoi'} onClick={envoyer}
        className={clsx('inline-flex w-full items-center justify-center gap-2 rounded-full bg-accent-500 px-5 py-3 text-sm font-semibold text-on-accent transition hover:bg-accent-600 active:scale-[.97] disabled:opacity-40', className)}>
        <Send className="h-4 w-4" /> {etat === 'envoi' ? 'Envoi…' : children}
      </button>
      {err && <p className="mt-2 text-center text-sm" style={{ color: C.red }}>{err}</p>}
    </div>
  );
}

/** Attente du contenu de la vitrine. */
export function Chargement() {
  return <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">{[0, 1, 2].map((i) => <div key={i} className="h-72 animate-pulse rounded-[22px] bg-white/5" />)}</div>;
}
export function ErreurVitrine() {
  return <p className="rounded-2xl border border-white/10 p-4 text-sm text-slate-400">Le catalogue n'a pas pu être chargé. Vérifiez votre connexion puis rechargez la page.</p>;
}

export function Titre({ surtitre, titre, children }: { surtitre?: string; titre: string; children?: ReactNode }) {
  return (
    <div className="mb-5">
      {surtitre && <div className="text-xs font-semibold uppercase tracking-[0.2em] text-accent-400">{surtitre}</div>}
      <h1 className="mt-1 font-display text-3xl font-bold leading-tight text-white md:text-4xl">{titre}</h1>
      {children && <p className="mt-2 max-w-2xl text-sm text-slate-400 md:text-base">{children}</p>}
    </div>
  );
}
