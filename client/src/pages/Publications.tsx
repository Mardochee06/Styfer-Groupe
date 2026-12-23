/**
 * Publications de la vitrine client : biens immobiliers, véhicules et affiches publicitaires.
 * Ajout, modification, photos et vidéo, mise en ligne ou retrait, ordre d'affichage, période de diffusion des affiches.
 */
import { lienVitrine } from '../lib/mode';
import clsx from 'clsx';
import { ArrowDown, ArrowUp, Car, ExternalLink, Eye, EyeOff, ImagePlus, KeyRound, Megaphone, Pencil, Plus, ShieldCheck, Star, Trash2, Video, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { Badge, Button, Empty, Loader, Modal, PageHeader } from '../components/ui';
import { ApiError, api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { fmtDate, fmtFCFA } from '../lib/constants';
import { C } from '../lib/theme';
import { useToast } from '../lib/toast';
import { useApi } from '../lib/useApi';
import { media } from '../client/vitrine';

type Genre = 'BIEN' | 'VEHICULE' | 'AFFICHE' | 'AGENT';
type El = { id: number; genre: Genre; contenu: Record<string, any>; publie: boolean; ordre: number; debut: string | null; fin: string | null; maj_le: string | null; maj_par: string | null };
const ONGLETS: { g: Genre; label: string; icon: typeof KeyRound; lien: string }[] = [
  { g: 'BIEN', label: 'Immobilier', icon: KeyRound, lien: '/client/immobilier' },
  { g: 'VEHICULE', label: 'Véhicules', icon: Car, lien: '/client/auto' },
  { g: 'AGENT', label: 'Personnel Service', icon: ShieldCheck, lien: '/client/service' },
  { g: 'AFFICHE', label: 'Affiches', icon: Megaphone, lien: '/client' },
];
const BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');

/** Réduit une photo à 1 600 px (JPEG) avant l'envoi : rapide sur le réseau mobile. */
async function reduire(f: File): Promise<Blob> {
  const img = await createImageBitmap(f);
  const k = Math.min(1, 1600 / Math.max(img.width, img.height));
  const cv = document.createElement('canvas');
  cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k);
  cv.getContext('2d')!.drawImage(img, 0, 0, cv.width, cv.height);
  return new Promise((ok) => cv.toBlob((b) => ok(b ?? f), 'image/jpeg', 0.84));
}
async function envoyer(f: File): Promise<string> {
  const corps = f.type.startsWith('image/') ? await reduire(f) : f;
  const res = await fetch(`${BASE}/api/publications/media`, {
    method: 'PUT', body: corps,
    headers: { 'Content-Type': corps.type || f.type, 'X-Nom-Fichier': encodeURIComponent(f.name), Authorization: `Bearer ${localStorage.getItem('styfer_token')}` },
  });
  const d = await res.json().catch(() => ({}));
  if (res.status === 413) throw new ApiError(413, f.type.startsWith('video/') ? 'Vidéo trop lourde (25 Mo maximum) : raccourcissez-la ou compressez-la' : 'Photo trop lourde');
  if (!res.ok) throw new ApiError(res.status, d.error || 'Envoi impossible');
  return d.url;
}

function etat(e: El, today: string): [string, string] {
  if (!e.publie) return ['Hors ligne', C.slate];
  if (e.genre === 'AFFICHE' && e.debut && e.debut > today) return [`Dès le ${fmtDate(e.debut)}`, C.amber];
  if (e.genre === 'AFFICHE' && e.fin && e.fin < today) return ['Diffusion terminée', C.slate];
  return ['En ligne', C.green];
}
function prixDe(e: El) {
  const c = e.contenu;
  if (e.genre === 'BIEN') return c.offre === 'VENTE' ? fmtFCFA(c.prixVente) : c.prixNuit ? `${fmtFCFA(c.prixNuit)} / nuit` : `${fmtFCFA(c.prixMois)} / mois`;
  if (e.genre === 'VEHICULE') return c.offre === 'ACHAT' ? fmtFCFA(c.prix) : `${fmtFCFA(c.prixJour)} / jour`;
  if (e.genre === 'AGENT') return c.experience || 'Profil vérifié STYFER';
  return [c.quand, e.fin ? `jusqu'au ${fmtDate(e.fin)}` : 'sans date de fin'].filter(Boolean).join(' · ');
}
function sousTitre(e: El) {
  const c = e.contenu;
  if (e.genre === 'BIEN') return `${c.type} · ${c.quartier} · ${c.offre === 'VENTE' ? 'à vendre' : 'à louer'}`;
  if (e.genre === 'VEHICULE') return `${c.categorie} · ${c.annee} · ${c.offre === 'ACHAT' ? 'à vendre' : 'location'}`;
  if (e.genre === 'AGENT') return `${c.metier === 'MENAGE' ? 'Dame de ménage' : 'Agent de sécurité'}${c.presentation ? ` · ${c.presentation}` : ''}`;
  return `${c.type} · ${c.lieu}${c.annonceur ? ` · ${c.annonceur}` : ''}`;
}

export default function Publications() {
  const { user } = useAuth();
  const toast = useToast();
  const { data, reload } = useApi<{ today: string; elements: El[] }>('/publications');
  const [g, setG] = useState<Genre>('BIEN');
  const [edit, setEdit] = useState<El | 'nouveau' | null>(null);
  if (!data) return <Loader />;
  const ecrit = user?.role === 'INFORMATIQUE'; // le contenu du site relève du Service informatique
  const liste = data.elements.filter((e) => e.genre === g);
  const onglet = ONGLETS.find((o) => o.g === g)!;
  const agir = async (e: El, action: string) => {
    try {
      if (action === 'supprimer') {
        if (!confirm(`Supprimer « ${e.contenu.titre} » de la vitrine ? Cette action est définitive.`)) return;
        await api(`/publications/${e.id}`, { method: 'DELETE' }); toast('Publication supprimée');
      } else { await api(`/publications/${e.id}/${action}`, { method: 'POST' }); if (action === 'basculer') toast(e.publie ? 'Retirée de la vitrine' : 'Mise en ligne'); }
      reload();
    } catch (x) { toast((x as Error).message, false); }
  };
  return (
    <div>
      <PageHeader title="Publications" subtitle="Ce que voient les clients sur la vitrine STYFER">
        <div className="flex gap-2">
          <a href={lienVitrine(onglet.lien)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-xl border border-white/10 px-4 py-2 text-sm text-slate-300 hover:text-white"><ExternalLink className="h-4 w-4" />Voir la vitrine</a>
          {ecrit && <Button onClick={() => setEdit('nouveau')}><Plus className="h-4 w-4" />Ajouter</Button>}
        </div>
      </PageHeader>
      <div className="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-1">
        {ONGLETS.map((o) => (
          <button key={o.g} onClick={() => setG(o.g)} className={clsx('flex shrink-0 items-center gap-2 rounded-full border px-4 py-1.5 text-sm transition', g === o.g ? 'border-accent-400/50 bg-accent-400/10 text-white' : 'border-white/10 text-slate-400')}>
            <o.icon className="h-4 w-4" />{o.label} <span className="text-slate-500">{data.elements.filter((e) => e.genre === o.g).length}</span>
          </button>
        ))}
      </div>
      {liste.length === 0 ? <Empty>Aucune publication. {ecrit && 'Ajoutez-en une avec le bouton « Ajouter ».'}</Empty> : (
        <div className="space-y-3">
          {liste.map((e, i) => {
            const [lib, col] = etat(e, data.today);
            const photo = e.genre === 'AFFICHE' || e.genre === 'AGENT' ? e.contenu.photo : e.contenu.photos?.[0];
            return (
              <div key={e.id} className={clsx('glass flex gap-3 !p-3 sm:items-center', !e.publie && 'opacity-60')}>
                <img src={media(photo)} alt="" className="h-20 w-24 shrink-0 rounded-xl object-cover sm:h-16 sm:w-24" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-start gap-2">
                    <div className="min-w-0 flex-1 truncate font-semibold text-white">{e.contenu.titre}</div>
                    <span className="shrink-0"><Badge color={col}>{lib}</Badge></span>
                  </div>
                  <div className="truncate text-xs text-slate-400">{sousTitre(e)}</div>
                  <div className="mt-0.5 flex items-center gap-2 truncate text-xs text-slate-300">{prixDe(e)}{e.contenu.video && <Video className="h-3.5 w-3.5 shrink-0 text-accent-400" />}</div>
                  {ecrit && (
                    <div className="mt-2 flex flex-wrap gap-1.5 sm:hidden"><Actions e={e} premier={i === 0} dernier={i === liste.length - 1} agir={agir} modifier={() => setEdit(e)} /></div>
                  )}
                </div>
                {ecrit && <div className="hidden shrink-0 gap-1.5 sm:flex"><Actions e={e} premier={i === 0} dernier={i === liste.length - 1} agir={agir} modifier={() => setEdit(e)} /></div>}
              </div>
            );
          })}
        </div>
      )}
      <p className="mt-4 text-xs text-slate-500">L'ordre de la liste est celui de la vitrine. Les affiches ne s'affichent que pendant leur période de diffusion.</p>
      {edit && <Editeur genre={edit === 'nouveau' ? g : edit.genre} el={edit === 'nouveau' ? null : edit} onClose={() => setEdit(null)} onDone={() => { setEdit(null); reload(); }} />}
    </div>
  );
}

function Actions({ e, premier, dernier, agir, modifier }: { e: El; premier: boolean; dernier: boolean; agir: (e: El, a: string) => void; modifier: () => void }) {
  const b = 'grid h-8 w-8 place-items-center rounded-lg border border-white/10 text-slate-300 transition hover:bg-white/5 hover:text-white disabled:opacity-30';
  return <>
    <button title="Monter" disabled={premier} onClick={() => agir(e, 'monter')} className={b}><ArrowUp className="h-4 w-4" /></button>
    <button title="Descendre" disabled={dernier} onClick={() => agir(e, 'descendre')} className={b}><ArrowDown className="h-4 w-4" /></button>
    <button title={e.publie ? 'Retirer de la vitrine' : 'Mettre en ligne'} onClick={() => agir(e, 'basculer')} className={b}>{e.publie ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button>
    <button title="Modifier" onClick={modifier} className={b}><Pencil className="h-4 w-4" /></button>
    <button title="Supprimer" onClick={() => agir(e, 'supprimer')} className={b}><Trash2 className="h-4 w-4" style={{ color: C.red }} /></button>
  </>;
}

const VIDES: Record<Genre, Record<string, any>> = {
  BIEN: { type: 'Appartement', offre: 'LOCATION', titre: '', quartier: '', prixNuit: null, prixMois: null, prixVente: null, vipNuit: null, vipMois: null, chambres: null, surface: null, atouts: [], description: '', photos: [], video: null },
  VEHICULE: { offre: 'LOCATION', titre: '', categorie: 'SUV', prix: null, prixJour: null, chauffeurJour: null, annee: 2022, km: null, carburant: 'Essence', boite: 'Automatique', places: 5, atouts: [], photos: [], video: null },
  AFFICHE: { type: 'Concert', titre: '', sousTitre: '', quand: '', lieu: 'Brazzaville', photo: '', lien: null, cta: 'Je suis intéressé(e)', annonceur: '', montant: null },
  AGENT: { metier: 'SECURITE', titre: '', experience: '', presentation: '', atouts: [], photo: '' },
};

function Editeur({ genre, el, onClose, onDone }: { genre: Genre; el: El | null; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [c, setC] = useState<Record<string, any>>(() => ({ ...VIDES[genre], ...(el?.contenu ?? {}) }));
  const [publie, setPublie] = useState(el?.publie ?? true);
  const [periode, setPeriode] = useState({ debut: el?.debut ?? '', fin: el?.fin ?? '' });
  const [atouts, setAtouts] = useState<string>((el?.contenu.atouts ?? []).join('\n'));
  const [envoi, setEnvoi] = useState('');
  const [busy, setBusy] = useState(false);
  const fichiers = useRef<HTMLInputElement>(null);
  const fVideo = useRef<HTMLInputElement>(null);
  const m = (x: Record<string, any>) => setC((p) => ({ ...p, ...x }));
  const num = (k: string) => ({ inputMode: 'numeric' as const, className: 'input', value: c[k] ?? '', onChange: (e: React.ChangeEvent<HTMLInputElement>) => m({ [k]: e.target.value === '' ? null : Number(e.target.value.replace(/\D/g, '')) }) });
  const txt = (k: string, ph = '') => ({ className: 'input', value: c[k] ?? '', placeholder: ph, onChange: (e: React.ChangeEvent<HTMLInputElement>) => m({ [k]: e.target.value }) });

  const ajouterPhotos = async (liste: FileList | null) => {
    if (!liste?.length) return;
    try {
      for (const [i, f] of [...liste].entries()) {
        if (!f.type.startsWith('image/')) throw new Error(`${f.name} n'est pas une photo`);
        setEnvoi(`Envoi de la photo ${i + 1} / ${liste.length}…`);
        const url = await envoyer(f);
        if (genre === 'AFFICHE' || genre === 'AGENT') m({ photo: url }); else setC((p) => ({ ...p, photos: [...p.photos, url] }));
      }
    } catch (e) { toast((e as Error).message, false); } finally { setEnvoi(''); if (fichiers.current) fichiers.current.value = ''; }
  };
  const ajouterVideo = async (f?: File) => {
    if (!f) return;
    if (f.size > 25 * 1024 * 1024) { toast('Vidéo trop lourde (25 Mo maximum) : environ 1 minute en qualité moyenne', false); return; }
    try { setEnvoi('Envoi de la vidéo…'); m({ video: await envoyer(f) }); } catch (e) { toast((e as Error).message, false); } finally { setEnvoi(''); if (fVideo.current) fVideo.current.value = ''; }
  };
  const unePhoto = genre === 'AFFICHE' || genre === 'AGENT';
  const photos: string[] = unePhoto ? (c.photo ? [c.photo] : []) : c.photos;
  const enregistrer = async () => {
    setBusy(true);
    const contenu = { ...c };
    if (genre !== 'AFFICHE') contenu.atouts = atouts.split('\n').map((s) => s.trim()).filter(Boolean);
    for (const k of Object.keys(contenu)) if (contenu[k] === '') contenu[k] = null;
    if (genre === 'AFFICHE') { contenu.sousTitre ??= ''; contenu.quand ??= ''; contenu.lieu ??= ''; }
    if (genre === 'AGENT') { contenu.experience ??= ''; contenu.presentation ??= ''; }
    if (genre === 'BIEN') contenu.description ??= '';
    const body = { genre, contenu, publie, debut: periode.debut || null, fin: periode.fin || null };
    try {
      if (el) await api(`/publications/${el.id}`, { method: 'PUT', body }); else await api('/publications', { method: 'POST', body });
      toast(el ? 'Publication mise à jour' : 'Publication ajoutée'); onDone();
    } catch (e) {
      const x = e as ApiError & { message: string };
      toast(x.message, false);
    } finally { setBusy(false); }
  };

  return (
    <Modal open onClose={onClose} title={el ? 'Modifier la publication' : genre === 'BIEN' ? 'Nouveau bien' : genre === 'VEHICULE' ? 'Nouveau véhicule' : genre === 'AGENT' ? 'Nouveau profil Service' : 'Nouvelle affiche'} wide>
      <div className="space-y-4">
        {/* Photos */}
        <div>
          <label className="label">{genre === 'AFFICHE' ? 'Image de l’affiche' : genre === 'AGENT' ? 'Photo du profil' : 'Photos (la première sert de couverture)'}</label>
          <div className="flex gap-2 overflow-x-auto pb-1">
            {photos.map((p, i) => (
              <div key={p + i} className="relative h-20 w-28 shrink-0 overflow-hidden rounded-xl">
                <img src={media(p)} alt="" className="h-full w-full object-cover" />
                {i === 0 && !unePhoto && <span className="on-photo absolute left-1 top-1 flex items-center gap-0.5 rounded-full bg-black/60 px-1.5 py-0.5 text-[9px] font-semibold"><Star className="h-2.5 w-2.5 fill-current" />Couverture</span>}
                <div className="on-photo absolute bottom-1 right-1 flex gap-1">
                  {i > 0 && !unePhoto && <button title="Mettre en couverture" onClick={() => m({ photos: [p, ...c.photos.filter((_: string, j: number) => j !== i)] })} className="grid h-6 w-6 place-items-center rounded-full bg-black/60"><Star className="h-3 w-3" /></button>}
                  <button title="Retirer" onClick={() => unePhoto ? m({ photo: '' }) : m({ photos: c.photos.filter((_: string, j: number) => j !== i) })} className="grid h-6 w-6 place-items-center rounded-full bg-black/60"><X className="h-3 w-3" /></button>
                </div>
              </div>
            ))}
            <button disabled={!!envoi} onClick={() => fichiers.current?.click()} className="grid h-20 w-28 shrink-0 place-items-center rounded-xl border border-dashed border-white/15 text-xs text-slate-400 hover:text-white">
              <span className="flex flex-col items-center gap-1"><ImagePlus className="h-5 w-5" />{unePhoto && photos.length ? 'Remplacer' : 'Ajouter'}</span>
            </button>
          </div>
          <input ref={fichiers} type="file" accept="image/*" multiple={!unePhoto} className="hidden" onChange={(e) => ajouterPhotos(e.target.files)} />
          {!unePhoto && (
            <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
              <Video className="h-4 w-4 text-accent-400" />
              {c.video ? <><span className="text-slate-300">Vidéo de visite ajoutée</span><button onClick={() => m({ video: null })} className="text-xs text-slate-400 underline">Retirer</button></>
                : <button disabled={!!envoi} onClick={() => fVideo.current?.click()} className="text-slate-300 underline-offset-2 hover:underline">Ajouter une vidéo (MP4, 25 Mo max, ~1 min)</button>}
              <input ref={fVideo} type="file" accept="video/mp4,video/webm,video/quicktime" className="hidden" onChange={(e) => ajouterVideo(e.target.files?.[0])} />
            </div>
          )}
          {envoi && <p className="mt-1 animate-pulse text-xs text-accent-400">{envoi}</p>}
        </div>

        {genre === 'BIEN' && <>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="label">Type</label><select className="input" value={c.type} onChange={(e) => m({ type: e.target.value })}>{['Appartement', 'Studio', 'Villa', 'Maison', 'Terrain', 'Bureau'].map((t) => <option key={t}>{t}</option>)}</select></div>
            <div><label className="label">Offre</label><select className="input" value={c.offre} onChange={(e) => m({ offre: e.target.value })}><option value="LOCATION">À louer</option><option value="VENTE">À vendre</option></select></div>
          </div>
          <div><label className="label">Titre</label><input {...txt('titre', 'Appartement F3 meublé')} /></div>
          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-3 sm:col-span-1"><label className="label">Quartier</label><input {...txt('quartier', 'Poto-Poto')} /></div>
            <div><label className="label">Surface (m²)</label><input {...num('surface')} /></div>
            <div><label className="label">Chambres</label><input {...num('chambres')} /></div>
          </div>
          {c.offre === 'VENTE'
            ? <div><label className="label">Prix de vente (FCFA)</label><input {...num('prixVente')} /></div>
            : <div className="grid grid-cols-2 gap-3">
              <div><label className="label">Prix / nuit</label><input {...num('prixNuit')} placeholder="vide si pas à la nuitée" /></div>
              <div><label className="label">Prix / mois</label><input {...num('prixMois')} /></div>
              <div><label className="label">Supplément VIP / nuit</label><input {...num('vipNuit')} placeholder="ménagère incluse" /></div>
              <div><label className="label">Supplément VIP / mois</label><input {...num('vipMois')} /></div>
            </div>}
          <div><label className="label">Description</label><textarea rows={3} className="input" value={c.description} onChange={(e) => m({ description: e.target.value })} /></div>
        </>}

        {genre === 'VEHICULE' && <>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="label">Offre</label><select className="input" value={c.offre} onChange={(e) => m({ offre: e.target.value })}><option value="LOCATION">Location</option><option value="ACHAT">À vendre</option></select></div>
            <div><label className="label">Catégorie</label><input {...txt('categorie', 'SUV, Berline, 4x4…')} /></div>
          </div>
          <div><label className="label">Titre</label><input {...txt('titre', 'Toyota Land Cruiser')} /></div>
          {c.offre === 'ACHAT'
            ? <div className="grid grid-cols-2 gap-3"><div><label className="label">Prix (FCFA)</label><input {...num('prix')} /></div><div><label className="label">Kilométrage</label><input {...num('km')} /></div></div>
            : <div className="grid grid-cols-2 gap-3"><div><label className="label">Prix / jour</label><input {...num('prixJour')} /></div><div><label className="label">Chauffeur / jour</label><input {...num('chauffeurJour')} placeholder="vide si sans option" /></div></div>}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div><label className="label">Année</label><input {...num('annee')} /></div>
            <div><label className="label">Places</label><input {...num('places')} /></div>
            <div><label className="label">Carburant</label><select className="input" value={c.carburant} onChange={(e) => m({ carburant: e.target.value })}>{['Essence', 'Diesel', 'Hybride', 'Électrique'].map((t) => <option key={t}>{t}</option>)}</select></div>
            <div><label className="label">Boîte</label><select className="input" value={c.boite} onChange={(e) => m({ boite: e.target.value })}>{['Automatique', 'Manuelle'].map((t) => <option key={t}>{t}</option>)}</select></div>
          </div>
        </>}

        {genre === 'AGENT' && <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div><label className="label">Métier</label><select className="input" value={c.metier} onChange={(e) => m({ metier: e.target.value })}><option value="SECURITE">Agent de sécurité</option><option value="MENAGE">Dame de ménage</option></select></div>
            <div><label className="label">Expérience</label><input {...txt('experience', 'Ex. 4 ans d’expérience')} /></div>
          </div>
          <div><label className="label">Prénom / nom affiché sur la vitrine</label><input {...txt('titre', 'Ex. Gédéon B. ou Clarisse M.')} /></div>
          <div><label className="label">Présentation courte</label><textarea rows={3} className="input" value={c.presentation} onChange={(e) => m({ presentation: e.target.value })} placeholder="Sérieux, ponctuel, formé aux consignes STYFER…" /></div>
        </>}

        {genre !== 'AFFICHE' && <div><label className="label">{genre === 'AGENT' ? 'Points forts / spécialités (un par ligne)' : 'Atouts (un par ligne)'}</label><textarea rows={3} className="input" value={atouts} onChange={(e) => setAtouts(e.target.value)} placeholder={genre === 'AGENT' ? 'Gardiennage jour & nuit\nContrôle d’accès\nPermis B' : 'Climatisation\nGroupe électrogène'} /></div>}

        {genre === 'AFFICHE' && <>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="label">Catégorie</label><input {...txt('type', 'Concert, Showcase, Promo…')} /></div>
            <div><label className="label">Annonceur</label><input {...txt('annonceur', 'Organisateur ou marque')} /></div>
          </div>
          <div><label className="label">Titre</label><input {...txt('titre', 'Nom de l’artiste ou de l’événement')} /></div>
          <div><label className="label">Sous-titre</label><input {...txt('sousTitre', 'En live, avec ses musiciens')} /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="label">Quand</label><input {...txt('quand', 'Samedi 16 octobre · 21 h')} /></div>
            <div><label className="label">Lieu</label><input {...txt('lieu', 'Palais des Congrès')} /></div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="label">Texte du bouton</label><input {...txt('cta')} /></div>
            <div><label className="label">Montant payé (FCFA)</label><input {...num('montant')} placeholder="facultatif" /></div>
          </div>
          <div><label className="label">Lien (page de l'application, facultatif)</label><input {...txt('lien', '/client/immobilier ; vide = contact WhatsApp')} /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="label">Diffusion à partir du</label><input type="date" className="input" value={periode.debut} onChange={(e) => setPeriode({ ...periode, debut: e.target.value })} /></div>
            <div><label className="label">Jusqu'au</label><input type="date" className="input" value={periode.fin} onChange={(e) => setPeriode({ ...periode, fin: e.target.value })} /></div>
          </div>
        </>}

        <label className="flex items-center gap-2 text-sm text-slate-300"><input type="checkbox" checked={publie} onChange={(e) => setPublie(e.target.checked)} className="h-4 w-4 accent-[var(--color-accent-500)]" />Visible sur la vitrine</label>
        <div className="flex gap-2 border-t border-white/10 pt-4">
          <Button disabled={busy || !!envoi} onClick={enregistrer}>{el ? 'Enregistrer' : 'Publier'}</Button>
          <Button variant="ghost" onClick={onClose}>Annuler</Button>
        </div>
      </div>
    </Modal>
  );
}
