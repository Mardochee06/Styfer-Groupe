/** Briques communes de la vitrine client : galerie photo + vidéo, bouton WhatsApp, coordonnées du client. */
import clsx from 'clsx';
import { Building2, MessageCircle, Play } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { wa } from './data';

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
export function Galerie({ photos, video, titre }: { photos: string[]; video?: string; titre: string }) {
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
/** Nom et téléphone du client, mémorisés sur l'appareil pour ne pas les ressaisir. */
export function useContact() {
  const [c, setC] = useState<{ nom: string; tel: string }>(() => { try { return JSON.parse(localStorage.getItem(CLE) ?? '') } catch { return { nom: '', tel: '' }; } });
  const maj = (x: Partial<typeof c>) => { const n = { ...c, ...x }; setC(n); localStorage.setItem(CLE, JSON.stringify(n)); };
  return { contact: c, maj, ok: c.nom.trim().length >= 2 && c.tel.replace(/\D/g, '').length >= 9 };
}
export function ChampsContact({ contact, maj }: ReturnType<typeof useContact>) {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <div><label className="label">Votre nom</label><input className="input" value={contact.nom} onChange={(e) => maj({ nom: e.target.value })} placeholder="Prénom et nom" /></div>
      <div><label className="label">Téléphone</label><input className="input" inputMode="tel" value={contact.tel} onChange={(e) => maj({ tel: e.target.value })} placeholder="+242 06 …" /></div>
    </div>
  );
}
export const signature = (c: { nom: string; tel: string }) => `\n\n${c.nom} · ${c.tel}`;

export function Titre({ surtitre, titre, children }: { surtitre?: string; titre: string; children?: ReactNode }) {
  return (
    <div className="mb-5">
      {surtitre && <div className="text-xs font-semibold uppercase tracking-[0.2em] text-accent-400">{surtitre}</div>}
      <h1 className="mt-1 font-display text-3xl font-bold leading-tight text-white md:text-4xl">{titre}</h1>
      {children && <p className="mt-2 max-w-2xl text-sm text-slate-400 md:text-base">{children}</p>}
    </div>
  );
}
