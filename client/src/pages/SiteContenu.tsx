/**
 * Contenu du site (Service informatique) : coordonnées de l'agence et tarifs affichés sur la vitrine
 * (STYFER Service, formules Online, offres web, publicité). Les biens, véhicules et affiches se gèrent dans « Publications ».
 */
import { lienVitrine } from '../lib/mode';
import { ExternalLink, Globe, ImagePlus, Megaphone, MessageCircle, Plus, RotateCcw, Save, ShieldCheck, Smartphone, Trash2 } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { Button, Card, CardTitle, Loader, PageHeader } from '../components/ui';
import { media } from '../client/vitrine';
import { api } from '../lib/api';
import { fmtDate } from '../lib/constants';
import { C } from '../lib/theme';
import { useToast } from '../lib/toast';
import { useApi } from '../lib/useApi';

type Tarifs = { jour: number; semaine: number; mois: number };
type Site = {
  whatsapp: string; ville: string; adresse: string; horaires: string;
  prestations: { SECURITE: { JOUR: Tarifs; NUIT: Tarifs }; MENAGE: { JOUR: Tarifs } };
  reseaux: { reseau: string; offres: [string, number][] }[];
  web: { titre: string; prix: number; detail: string; delai: string }[];
  annonces: { duree: string; prix: number; detail: string }[];
  photos?: Record<string, string>;
};

const PHOTOS_VITRINE: { cle: string; label: string; defaut: string }[] = [
  { cle: 'IMMOBILIER', label: 'Accueil · Immobilier', defaut: '/client/apt-salon.jpg' },
  { cle: 'AUTO', label: 'Accueil · Auto', defaut: '/client/4x4.jpg' },
  { cle: 'ENERGIE', label: 'Accueil · Énergie', defaut: '/branches/energie.jpg' },
  { cle: 'SERVICE', label: 'Accueil · Service', defaut: '/client/securite.jpg' },
  { cle: 'ONLINE', label: 'Accueil · Online', defaut: '/client/online.jpg' },
  { cle: 'FINANCE', label: 'Accueil · Finance', defaut: '/client/finance.jpg' },
  { cle: 'SECURITE', label: 'STYFER Service · Sécurité', defaut: '/client/securite.jpg' },
  { cle: 'MENAGE', label: 'STYFER Service · Ménage', defaut: '/client/menage.jpg' },
];
const BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
async function envoyerPhotoVitrine(f: File): Promise<string> {
  const img = await createImageBitmap(f);
  const k = Math.min(1, 1600 / Math.max(img.width, img.height));
  const cv = document.createElement('canvas');
  cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k);
  cv.getContext('2d')!.drawImage(img, 0, 0, cv.width, cv.height);
  const blob: Blob = await new Promise((ok) => cv.toBlob((b) => ok(b ?? f), 'image/jpeg', 0.84));
  const res = await fetch(`${BASE}/api/publications/media`, {
    method: 'PUT', body: blob,
    headers: { 'Content-Type': blob.type || 'image/jpeg', 'X-Nom-Fichier': encodeURIComponent(f.name), Authorization: `Bearer ${localStorage.getItem('styfer_token')}` },
  });
  const d = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(d.error || 'Envoi impossible');
  return d.url;
}

/** Champ de montant en FCFA (séparateurs de milliers à l'affichage). */
function Montant({ value, onChange, className }: { value: number; onChange: (n: number) => void; className?: string }) {
  return <input inputMode="numeric" className={`input ${className ?? ''}`} value={value ? value.toLocaleString('fr-FR') : ''} onChange={(e) => onChange(Number(e.target.value.replace(/\D/g, '')) || 0)} placeholder="0" />;
}
function Supprimer({ onClick }: { onClick: () => void }) {
  return <button title="Retirer" onClick={onClick} className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-white/10 text-slate-400 hover:text-white"><Trash2 className="h-4 w-4" style={{ color: C.red }} /></button>;
}
function Ajouter({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return <button onClick={onClick} className="flex items-center gap-1.5 text-sm text-slate-300 hover:text-white"><Plus className="h-4 w-4 text-accent-400" />{children}</button>;
}

export default function SiteContenu() {
  const toast = useToast();
  const { data } = useApi<{ site: Site; maj: { maj_le: string; maj_par: string } | null }>('/site');
  const [s, setS] = useState<Site | null>(null);
  const [busy, setBusy] = useState(false);
  const [uploadCle, setUploadCle] = useState<string | null>(null);
  useEffect(() => { if (data) setS({ photos: {}, ...structuredClone(data.site) }); }, [data]);
  if (!data || !s) return <Loader />;
  const m = (x: Partial<Site>) => setS({ ...s, ...x });
  const changerPhoto = async (cle: string, f?: File) => {
    if (!f) return;
    setUploadCle(cle);
    try {
      const url = await envoyerPhotoVitrine(f);
      m({ photos: { ...(s.photos ?? {}), [cle]: url } });
      toast('Photo prête : pensez à cliquer sur Enregistrer');
    } catch (e) { toast((e as Error).message, false); } finally { setUploadCle(null); }
  };
  const resetPhoto = (cle: string) => {
    const next = { ...(s.photos ?? {}) };
    delete next[cle];
    m({ photos: next });
  };
  const enregistrer = async () => {
    setBusy(true);
    try { await api('/site', { method: 'PUT', body: s }); toast('Contenu du site enregistré : la vitrine est à jour'); }
    catch (e) { toast((e as Error).message, false); } finally { setBusy(false); }
  };
  const tarifLigne = (titre: string, t: Tarifs, maj: (t: Tarifs) => void) => (
    <div>
      <div className="mb-1 text-sm font-medium text-white">{titre}</div>
      <div className="grid grid-cols-3 gap-2">
        {(['jour', 'semaine', 'mois'] as const).map((k) => <div key={k}><label className="label">/ {k}</label><Montant value={t[k]} onChange={(n) => maj({ ...t, [k]: n })} /></div>)}
      </div>
    </div>
  );
  const P = s.prestations;
  return (
    <div className="pb-20">
      <PageHeader title="Contenu du site" subtitle={data.maj ? `Dernière mise à jour le ${fmtDate(data.maj.maj_le)} par ${data.maj.maj_par}` : 'Coordonnées et tarifs affichés sur la vitrine STYFER'}>
        <a href={lienVitrine()} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-xl border border-white/10 px-4 py-2 text-sm text-slate-300 hover:text-white"><ExternalLink className="h-4 w-4" />Voir la vitrine</a>
      </PageHeader>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardTitle icon={<MessageCircle className="h-4 w-4" />}>Agence et contact</CardTitle>
          <div className="space-y-3">
            <div>
              <label className="label">Numéro WhatsApp de l'agence (avec l'indicatif, sans +)</label>
              <div className="flex gap-2">
                <input inputMode="numeric" className="input" value={s.whatsapp} onChange={(e) => m({ whatsapp: e.target.value.replace(/\D/g, '') })} placeholder="242061234567" />
                {s.whatsapp && <a href={`https://wa.me/${s.whatsapp}`} target="_blank" rel="noreferrer" className="grid h-10 shrink-0 place-items-center rounded-xl border border-white/10 px-3 text-xs text-slate-300 hover:text-white">Tester</a>}
              </div>
              <p className="mt-1 text-xs text-slate-500">{s.whatsapp ? 'Tous les boutons WhatsApp de la vitrine ouvriront une conversation avec ce numéro.' : 'Sans numéro, WhatsApp laisse le client choisir le contact.'}</p>
            </div>
            <div><label className="label">Ville</label><input className="input" value={s.ville} onChange={(e) => m({ ville: e.target.value })} /></div>
            <div><label className="label">Adresse de l'agence</label><input className="input" value={s.adresse} onChange={(e) => m({ adresse: e.target.value })} placeholder="Ex. avenue Amilcar Cabral, centre-ville" /></div>
            <div><label className="label">Horaires</label><input className="input" value={s.horaires} onChange={(e) => m({ horaires: e.target.value })} /></div>
          </div>
        </Card>

        <Card>
          <CardTitle icon={<ShieldCheck className="h-4 w-4" />}>STYFER Service · tarifs par personne</CardTitle>
          <div className="space-y-4">
            {tarifLigne('Agent de sécurité · jour', P.SECURITE.JOUR, (t) => m({ prestations: { ...P, SECURITE: { ...P.SECURITE, JOUR: t } } }))}
            {tarifLigne('Agent de sécurité · nuit', P.SECURITE.NUIT, (t) => m({ prestations: { ...P, SECURITE: { ...P.SECURITE, NUIT: t } } }))}
            {tarifLigne('Dame de ménage', P.MENAGE.JOUR, (t) => m({ prestations: { ...P, MENAGE: { JOUR: t } } }))}
          </div>
        </Card>

        <Card>
          <CardTitle icon={<Smartphone className="h-4 w-4" />}>STYFER Online · réseaux sociaux</CardTitle>
          <div className="space-y-5">
            {s.reseaux.map((r, i) => (
              <div key={i} className="space-y-2">
                <div className="flex gap-2">
                  <input className="input font-semibold" value={r.reseau} onChange={(e) => m({ reseaux: s.reseaux.map((x, j) => (j === i ? { ...x, reseau: e.target.value } : x)) })} placeholder="Réseau" />
                  <Supprimer onClick={() => m({ reseaux: s.reseaux.filter((_, j) => j !== i) })} />
                </div>
                {r.offres.map(([l, p], k) => (
                  <div key={k} className="flex gap-2 pl-3">
                    <input className="input min-w-0 flex-1" value={l} onChange={(e) => m({ reseaux: s.reseaux.map((x, j) => (j === i ? { ...x, offres: x.offres.map((o, n) => (n === k ? [e.target.value, o[1]] : o)) as [string, number][] } : x)) })} placeholder="1 000 abonnés" />
                    <Montant className="!w-28 shrink-0" value={p} onChange={(v) => m({ reseaux: s.reseaux.map((x, j) => (j === i ? { ...x, offres: x.offres.map((o, n) => (n === k ? [o[0], v] : o)) as [string, number][] } : x)) })} />
                    <Supprimer onClick={() => m({ reseaux: s.reseaux.map((x, j) => (j === i ? { ...x, offres: x.offres.filter((_, n) => n !== k) } : x)) })} />
                  </div>
                ))}
                {r.offres.length < 8 && <div className="pl-3"><Ajouter onClick={() => m({ reseaux: s.reseaux.map((x, j) => (j === i ? { ...x, offres: [...x.offres, ['', 0]] } : x)) })}>Ajouter une formule</Ajouter></div>}
              </div>
            ))}
            {s.reseaux.length < 8 && <Ajouter onClick={() => m({ reseaux: [...s.reseaux, { reseau: '', offres: [['', 0]] }] })}>Ajouter un réseau</Ajouter>}
          </div>
        </Card>

        <Card>
          <CardTitle icon={<Globe className="h-4 w-4" />}>STYFER Online · sites et applications</CardTitle>
          <div className="space-y-4">
            {s.web.map((w, i) => (
              <div key={i} className="space-y-2 rounded-2xl border border-white/10 p-3">
                <div className="flex gap-2"><input className="input font-semibold" value={w.titre} onChange={(e) => m({ web: s.web.map((x, j) => (j === i ? { ...x, titre: e.target.value } : x)) })} placeholder="Site vitrine" /><Supprimer onClick={() => m({ web: s.web.filter((_, j) => j !== i) })} /></div>
                <div className="grid grid-cols-2 gap-2">
                  <div><label className="label">Prix (FCFA)</label><Montant value={w.prix} onChange={(v) => m({ web: s.web.map((x, j) => (j === i ? { ...x, prix: v } : x)) })} /></div>
                  <div><label className="label">Délai</label><input className="input" value={w.delai} onChange={(e) => m({ web: s.web.map((x, j) => (j === i ? { ...x, delai: e.target.value } : x)) })} /></div>
                </div>
                <textarea rows={2} className="input" value={w.detail} onChange={(e) => m({ web: s.web.map((x, j) => (j === i ? { ...x, detail: e.target.value } : x)) })} placeholder="Ce qui est compris" />
              </div>
            ))}
            {s.web.length < 8 && <Ajouter onClick={() => m({ web: [...s.web, { titre: '', prix: 0, detail: '', delai: '' }] })}>Ajouter une offre</Ajouter>}
          </div>
        </Card>

        <Card>
          <CardTitle icon={<Megaphone className="h-4 w-4" />}>Publicité · tarifs des annonceurs</CardTitle>
          <div className="space-y-3">
            {s.annonces.map((a, i) => (
              <div key={i} className="flex flex-wrap gap-2 sm:flex-nowrap">
                <input className="input w-full sm:!w-32" value={a.duree} onChange={(e) => m({ annonces: s.annonces.map((x, j) => (j === i ? { ...x, duree: e.target.value } : x)) })} placeholder="1 semaine" />
                <Montant className="min-w-0 flex-1 sm:!w-32 sm:flex-none" value={a.prix} onChange={(v) => m({ annonces: s.annonces.map((x, j) => (j === i ? { ...x, prix: v } : x)) })} />
                <Supprimer onClick={() => m({ annonces: s.annonces.filter((_, j) => j !== i) })} />
                <input className="input w-full sm:flex-1" value={a.detail} onChange={(e) => m({ annonces: s.annonces.map((x, j) => (j === i ? { ...x, detail: e.target.value } : x)) })} placeholder="Pour qui ?" />
              </div>
            ))}
            {s.annonces.length < 6 && <Ajouter onClick={() => m({ annonces: [...s.annonces, { duree: '', prix: 0, detail: '' }] })}>Ajouter une durée</Ajouter>}
          </div>
        </Card>

        <Card className="lg:col-span-2">
          <CardTitle icon={<ImagePlus className="h-4 w-4" />}>Photos de la vitrine (accueil & STYFER Service)</CardTitle>
          <p className="mb-4 text-xs text-slate-400">Remplacez en un clic les photos d’illustration des branches sur l’accueil et des prestations Sécurité / Ménage. Pour présenter des profils individuels d’agents ou dames de ménage, utilisez l’onglet <b>Personnel Service</b> dans <b>Publications</b>.</p>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {PHOTOS_VITRINE.map((item) => {
              const custom = s.photos?.[item.cle];
              const src = custom ? media(custom) : item.defaut;
              return (
                <div key={item.cle} className="overflow-hidden rounded-2xl border border-white/10 bg-white/[.02]">
                  <div className="relative h-28 bg-black/20">
                    <img src={src} alt={item.label} className="h-full w-full object-cover" />
                    {uploadCle === item.cle && <div className="absolute inset-0 grid place-items-center bg-black/60 text-xs text-white">Envoi…</div>}
                  </div>
                  <div className="p-2.5">
                    <div className="truncate text-xs font-medium text-white">{item.label}</div>
                    <div className="mt-2 flex items-center gap-1.5">
                      <label className="flex flex-1 cursor-pointer items-center justify-center gap-1 rounded-lg border border-white/10 px-2 py-1 text-[11px] text-slate-300 transition hover:bg-white/5 hover:text-white">
                        <ImagePlus className="h-3 w-3 text-accent-400" />Changer
                        <input type="file" accept="image/*" className="hidden" disabled={!!uploadCle} onChange={(e) => changerPhoto(item.cle, e.target.files?.[0])} />
                      </label>
                      {custom && (
                        <button type="button" title="Revenir à l'image par défaut" onClick={() => resetPhoto(item.cle)} className="grid h-6 w-6 place-items-center rounded-lg border border-white/10 text-slate-400 hover:text-white">
                          <RotateCcw className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      </div>

      <div className="fixed inset-x-0 bottom-24 z-20 flex justify-center px-4 lg:bottom-6 lg:left-auto lg:right-8 lg:justify-end">
        <Button disabled={busy} onClick={enregistrer} className="rounded-full px-6 py-3 shadow-lg"><Save className="h-4 w-4" />{busy ? 'Enregistrement…' : 'Enregistrer'}</Button>
      </div>
    </div>
  );
}
