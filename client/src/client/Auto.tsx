/** STYFER Auto : véhicules à louer ou à acheter, fiche avec vidéo, location chiffrée, demande d'essai. */
import clsx from 'clsx';
import { motion } from 'motion/react';
import { ArrowLeft, CalendarCheck, Check, Fuel, Gauge, PlayCircle, Settings2, Users } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Button, Modal } from '../components/ui';
import { C } from '../lib/theme';
import { fcfa, type Vehicule } from './data';
import { media, useVitrine } from './vitrine';
import { Chargement, ChampsContact, ErreurVitrine, Envoyer, Galerie, NoteAgence, Titre, WhatsAppButton, signature, useContact } from './ui';

export function Auto() {
  const [offre, setOffre] = useState<'LOCATION' | 'ACHAT'>('LOCATION');
  const { vitrine, erreur } = useVitrine();
  const liste = (vitrine?.vehicules ?? []).filter((v) => v.offre === offre);
  return (
    <div>
      <Titre surtitre="STYFER Auto" titre="Louez ou achetez en confiance">Véhicules entretenus et contrôlés, avec ou sans chauffeur. Essai et remise des clés en agence.</Titre>
      <div className="mb-5 grid max-w-sm grid-cols-2 gap-1 rounded-full border border-white/10 p-1">
        {(['LOCATION', 'ACHAT'] as const).map((o) => (
          <button key={o} onClick={() => setOffre(o)} className={clsx('relative rounded-full py-2 text-sm font-medium transition', offre === o ? 'text-white' : 'text-slate-400 hover:text-white')}>
            {offre === o && <motion.span layoutId="auto-offre" className="absolute inset-0 rounded-full bg-accent-400/15 ring-1 ring-accent-400/30" transition={{ type: 'spring', stiffness: 450, damping: 34 }} />}
            <span className="relative">{o === 'LOCATION' ? 'Location' : 'Achat'}</span>
          </button>
        ))}
      </div>
      {erreur ? <ErreurVitrine /> : !vitrine ? <Chargement /> : liste.length === 0 ? <p className="text-sm text-slate-400">Aucune offre dans cette catégorie pour le moment.</p> : (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {liste.map((v, i) => (
          <motion.div key={v.id} layout initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i * 0.04, 0.25), duration: 0.32 }} whileHover={{ y: -3 }}>
          <Link to={`/client/auto/${v.id}`} className="glass group block overflow-hidden !p-0">
            <div className="relative h-48 overflow-hidden">
              <img src={media(v.photos[0])} alt={v.titre} loading="lazy" className="h-full w-full object-cover transition duration-700 group-hover:scale-105" />
              {v.video && <span className="on-photo absolute left-3 top-3 flex items-center gap-1 rounded-full bg-black/55 px-2.5 py-1 text-[11px] font-semibold backdrop-blur"><PlayCircle className="h-3.5 w-3.5" />Vidéo</span>}
            </div>
            <div className="p-4">
              <div className="text-xs text-slate-400"><span style={{ color: C.branche('AUTO') }}>●</span> {v.categorie} · {v.annee}</div>
              <div className="mt-1 font-display text-lg font-semibold text-white">{v.titre}</div>
              <div className="mt-1 flex flex-wrap gap-3 text-xs text-slate-400">
                <span className="flex items-center gap-1"><Users className="h-3.5 w-3.5" />{v.places} places</span>
                <span className="flex items-center gap-1"><Settings2 className="h-3.5 w-3.5" />{v.boite}</span>
                {v.km ? <span className="flex items-center gap-1"><Gauge className="h-3.5 w-3.5" />{v.km.toLocaleString('fr-FR')} km</span> : null}
              </div>
              <div className="mt-3 font-display text-lg font-bold text-white">{v.prix ? fcfa(v.prix) : `${fcfa(v.prixJour!)} / jour`}</div>
            </div>
          </Link>
          </motion.div>
        ))}
      </div>
      )}
    </div>
  );
}

export function VehiculeFiche() {
  const { id } = useParams();
  const { vitrine } = useVitrine();
  const v = vitrine?.vehicules.find((x) => x.id === id);
  const [sheet, setSheet] = useState(false);
  const c = useContact();
  if (!vitrine) return <Chargement />;
  if (!v) return <p className="text-slate-400">Ce véhicule n'est plus disponible. <Link to="/client/auto" className="text-accent-400">Voir les véhicules</Link></p>;
  const caract: [any, string][] = [[Fuel, v.carburant], [Settings2, v.boite], [Users, `${v.places} places`], ...(v.km ? [[Gauge, `${v.km.toLocaleString('fr-FR')} km`] as [any, string]] : [])];
  return (
    <div>
      <Link to="/client/auto" className="mb-4 inline-flex items-center gap-2 text-sm text-slate-400 hover:text-white"><ArrowLeft className="h-4 w-4" /> Tous les véhicules</Link>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Galerie photos={v.photos} video={v.video} titre={v.titre} />
        <div>
          <div className="text-sm text-slate-400"><span style={{ color: C.branche('AUTO') }}>●</span> {v.categorie} · {v.annee} · {v.offre === 'ACHAT' ? 'à vendre' : 'à louer'}</div>
          <h1 className="mt-1 font-display text-3xl font-bold leading-tight text-white">{v.titre}</h1>
          <div className="mt-3 font-display text-3xl font-bold text-white">{v.prix ? fcfa(v.prix) : <>{fcfa(v.prixJour!)} <span className="text-base font-medium text-slate-400">/ jour</span></>}</div>
          {v.chauffeurJour && <div className="mt-1 text-sm text-slate-400">Avec chauffeur : + {fcfa(v.chauffeurJour)} / jour</div>}
          <div className="mt-4 grid grid-cols-2 gap-2">
            {caract.map(([I, t]) => <div key={t} className="flex items-center gap-2 rounded-xl border border-white/10 px-3 py-2 text-sm text-slate-300"><I className="h-4 w-4 text-accent-400" />{t}</div>)}
          </div>
          <div className="mt-4 flex flex-wrap gap-2">{v.atouts.map((a) => <span key={a} className="flex items-center gap-1 rounded-full border border-white/10 px-3 py-1 text-xs text-slate-300"><Check className="h-3.5 w-3.5 text-accent-400" />{a}</span>)}</div>
          <div className="mt-5 flex flex-col gap-2 sm:flex-row lg:flex-col xl:flex-row">
            {v.offre === 'LOCATION'
              ? <Button className="flex-1 justify-center rounded-full py-3" onClick={() => setSheet(true)}><CalendarCheck className="h-4 w-4" /> Louer ce véhicule</Button>
              : <Button className="flex-1 justify-center rounded-full py-3" onClick={() => setSheet(true)}><CalendarCheck className="h-4 w-4" /> Demander un essai</Button>}
            <WhatsAppButton variant="ghost" className="flex-1" message={`Bonjour STYFER Auto, j'ai une question sur « ${v.titre} » (${v.annee}).${signature(c.contact)}`}>Poser une question</WhatsAppButton>
          </div>
          <div className="mt-5"><NoteAgence>{v.offre === 'ACHAT' ? 'Essai, paiement et transfert des documents du véhicule se font en agence.' : 'Caution, paiement et remise des clés en agence, sur présentation du permis et d’une pièce d’identité.'}</NoteAgence></div>
        </div>
      </div>
      {sheet && (v.offre === 'LOCATION' ? <LocationSheet v={v} onClose={() => setSheet(false)} /> : <EssaiSheet v={v} onClose={() => setSheet(false)} />)}
    </div>
  );
}

function LocationSheet({ v, onClose }: { v: Vehicule; onClose: () => void }) {
  const c = useContact();
  const [f, setF] = useState({ debut: '', jours: 2, chauffeur: !v.chauffeurJour });
  const total = (v.prixJour! + (f.chauffeur && v.chauffeurJour ? v.chauffeurJour : 0)) * f.jours;
  const msg = `Bonjour STYFER Auto, je souhaite louer « ${v.titre} ».\nDébut : ${f.debut ? f.debut.split('-').reverse().join('/') : 'à convenir'} · ${f.jours} jour${f.jours > 1 ? 's' : ''}\n${v.chauffeurJour ? `Chauffeur : ${f.chauffeur ? 'oui' : 'non'}\n` : ''}Montant estimé : ${fcfa(total)}${signature(c.contact)}`;
  return (
    <Modal open onClose={onClose} title="Louer ce véhicule">
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <div><label className="label">Premier jour</label><input type="date" className="input" value={f.debut} onChange={(e) => setF({ ...f, debut: e.target.value })} /></div>
          <div><label className="label">Nombre de jours</label><input type="number" min={1} max={60} className="input" value={f.jours} onChange={(e) => setF({ ...f, jours: Math.max(1, Number(e.target.value) || 1) })} /></div>
        </div>
        {v.chauffeurJour && (
          <div className="grid grid-cols-2 gap-2">
            {[false, true].map((x) => <button key={String(x)} onClick={() => setF({ ...f, chauffeur: x })} className={clsx('rounded-xl border px-3 py-2.5 text-left text-sm transition', f.chauffeur === x ? 'border-accent-400/50 bg-accent-400/10 text-white' : 'border-white/10 text-slate-400')}>
              <div className="font-medium">{x ? 'Avec chauffeur' : 'Sans chauffeur'}</div><div className="text-xs opacity-80">{x ? `+ ${fcfa(v.chauffeurJour!)} / jour` : 'Permis de 3 ans exigé'}</div></button>)}
          </div>
        )}
        <div className="flex items-baseline justify-between rounded-2xl border border-white/10 p-4"><span className="text-sm text-slate-400">Montant estimé</span><span className="font-display text-2xl font-bold text-white">{fcfa(total)}</span></div>
        <ChampsContact {...c} />
        <Envoyer c={c} message={msg} demande={{ branche: 'AUTO', type: 'LOCATION', objet: `Location : ${v.titre} · ${f.jours} jour${f.jours > 1 ? 's' : ''}${f.chauffeur && v.chauffeurJour ? ' avec chauffeur' : ''}`, montant_estime: total, date_souhaitee: f.debut || null }}>Envoyer la demande</Envoyer>
        <NoteAgence>Caution et paiement en agence à la remise des clés.</NoteAgence>
      </div>
    </Modal>
  );
}

function EssaiSheet({ v, onClose }: { v: Vehicule; onClose: () => void }) {
  const c = useContact();
  const [date, setDate] = useState('');
  const msg = `Bonjour STYFER Auto, je suis intéressé(e) par l'achat de « ${v.titre} » (${v.annee}, ${fcfa(v.prix!)}).\nJe souhaite un essai le ${date ? date.split('-').reverse().join('/') : 'jour qui vous convient'}.${signature(c.contact)}`;
  return (
    <Modal open onClose={onClose} title="Demander un essai">
      <div className="space-y-3">
        <div><label className="label">Date souhaitée</label><input type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} /></div>
        <ChampsContact {...c} />
        <Envoyer c={c} message={msg} demande={{ branche: 'AUTO', type: 'ESSAI', objet: `Essai avant achat : ${v.titre} (${v.annee})`, montant_estime: v.prix ?? null, date_souhaitee: date || null }}>Envoyer la demande</Envoyer>
        <NoteAgence>L'essai a lieu à l'agence, avec un conseiller ; munissez-vous de votre permis.</NoteAgence>
      </div>
    </Modal>
  );
}
