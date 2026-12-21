/** STYFER Immobilier : liste des biens, fiche avec visite vidéo, demande de visite et réservation. */
import clsx from 'clsx';
import { motion } from 'motion/react';
import { ArrowLeft, BedDouble, CalendarCheck, Check, Crown, Eye, MapPin, Maximize2, PlayCircle } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Button, Modal } from '../components/ui';
import { C } from '../lib/theme';
import { fcfa, type Bien } from './data';
import { media, useVitrine } from './vitrine';
import { Chargement, ChampsContact, ErreurVitrine, Envoyer, Galerie, NoteAgence, Titre, signature, useContact } from './ui';

const FILTRES = [['TOUS', 'Tous'], ['LOCATION', 'À louer'], ['VENTE', 'À vendre'], ['TERRAIN', 'Terrains']] as const;
const prix = (b: Bien) => b.offre === 'VENTE' ? fcfa(b.prixVente!) : b.prixNuit ? `${fcfa(b.prixNuit)} / nuit` : `${fcfa(b.prixMois!)} / mois`;

export function Immobilier() {
  const { vitrine, erreur } = useVitrine();
  const [f, setF] = useState<(typeof FILTRES)[number][0]>('TOUS');
  const liste = (vitrine?.biens ?? []).filter((b) => f === 'TOUS' || (f === 'TERRAIN' ? b.type === 'Terrain' : b.offre === f && b.type !== 'Terrain'));
  return (
    <div>
      <Titre surtitre="STYFER Immobilier" titre="Trouvez votre prochain chez-vous">Visitez en vidéo, demandez une visite ou réservez : suivez vos demandes dans Mon espace.</Titre>
      <div className="-mx-4 mb-5 flex gap-2 overflow-x-auto px-4 pb-1">
        {FILTRES.map(([k, l]) => (
          <button key={k} onClick={() => setF(k)} className={clsx('relative shrink-0 rounded-full border px-4 py-2 text-sm font-medium transition', f === k ? 'border-transparent text-white' : 'border-white/10 text-slate-400 hover:text-white')}>
            {f === k && <motion.span layoutId="immo-filtre" className="absolute inset-0 rounded-full border border-accent-400/50 bg-accent-400/12" transition={{ type: 'spring', stiffness: 450, damping: 34 }} />}
            <span className="relative">{l}</span>
          </button>
        ))}
      </div>
      {erreur ? <ErreurVitrine /> : !vitrine ? <Chargement /> : liste.length === 0 ? <p className="text-sm text-slate-400">Aucune offre dans cette catégorie pour le moment.</p> : (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {liste.map((b, i) => (
          <motion.div key={b.id} layout initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i * 0.04, 0.25), duration: 0.32 }} whileHover={{ y: -3 }}>
          <Link to={`/client/immobilier/${b.id}`} className="glass group block overflow-hidden !p-0">
            <div className="relative h-52 overflow-hidden">
              <img src={media(b.photos[0])} alt={b.titre} loading="lazy" className="h-full w-full object-cover transition duration-700 group-hover:scale-105" />
              <div className="on-photo absolute left-3 top-3 flex gap-1.5">
                <span className="rounded-full bg-black/55 px-2.5 py-1 text-[11px] font-semibold backdrop-blur">{b.offre === 'VENTE' ? 'À vendre' : 'À louer'}</span>
                {b.video && <span className="flex items-center gap-1 rounded-full bg-black/55 px-2.5 py-1 text-[11px] font-semibold backdrop-blur"><PlayCircle className="h-3.5 w-3.5" />Vidéo</span>}
                {(b.vipNuit || b.vipMois) && <span className="flex items-center gap-1 rounded-full bg-black/55 px-2.5 py-1 text-[11px] font-semibold backdrop-blur"><Crown className="h-3.5 w-3.5" />VIP</span>}
              </div>
            </div>
            <div className="p-4">
              <div className="flex items-center gap-1.5 text-xs text-slate-400"><MapPin className="h-3.5 w-3.5" style={{ color: C.branche('IMMOBILIER') }} />{b.quartier} · {b.type}</div>
              <div className="mt-1 font-display text-lg font-semibold text-white">{b.titre}</div>
              <div className="mt-1 flex gap-3 text-xs text-slate-400">
                {b.chambres ? <span className="flex items-center gap-1"><BedDouble className="h-3.5 w-3.5" />{b.chambres} ch.</span> : null}
                <span className="flex items-center gap-1"><Maximize2 className="h-3.5 w-3.5" />{b.surface} m²</span>
              </div>
              <div className="mt-3 font-display text-lg font-bold text-white">{prix(b)}</div>
            </div>
          </Link>
          </motion.div>
        ))}
      </div>
      )}
    </div>
  );
}

export function BienFiche() {
  const { id } = useParams();
  const { vitrine } = useVitrine();
  const b = vitrine?.biens.find((x) => x.id === id);
  const [visite, setVisite] = useState(false);
  const [resa, setResa] = useState(false);
  if (!vitrine) return <Chargement />;
  if (!b) return <p className="text-slate-400">Ce bien n'est plus disponible. <Link to="/client/immobilier" className="text-accent-400">Voir les biens</Link></p>;
  return (
    <div>
      <Link to="/client/immobilier" className="mb-4 inline-flex items-center gap-2 text-sm text-slate-400 hover:text-white"><ArrowLeft className="h-4 w-4" /> Tous les biens</Link>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Galerie photos={b.photos} video={b.video} titre={b.titre} />
        <div>
          <div className="flex items-center gap-1.5 text-sm text-slate-400"><MapPin className="h-4 w-4" style={{ color: C.branche('IMMOBILIER') }} />{b.quartier}, Brazzaville · {b.type}</div>
          <h1 className="mt-1 font-display text-3xl font-bold leading-tight text-white">{b.titre}</h1>
          <div className="mt-2 flex gap-4 text-sm text-slate-400">
            {b.chambres ? <span className="flex items-center gap-1.5"><BedDouble className="h-4 w-4" />{b.chambres} chambre{b.chambres > 1 ? 's' : ''}</span> : null}
            <span className="flex items-center gap-1.5"><Maximize2 className="h-4 w-4" />{b.surface} m²</span>
          </div>
          <div className="mt-4 space-y-1">
            {b.offre === 'VENTE' ? <div className="font-display text-3xl font-bold text-white">{fcfa(b.prixVente!)}</div> : <>
              {b.prixNuit && <div className="font-display text-2xl font-bold text-white">{fcfa(b.prixNuit)} <span className="text-base font-medium text-slate-400">/ nuit</span></div>}
              {b.prixMois && <div className={clsx('font-display font-bold text-white', b.prixNuit ? 'text-lg' : 'text-2xl')}>{fcfa(b.prixMois)} <span className="text-sm font-medium text-slate-400">/ mois</span></div>}
            </>}
          </div>
          {(b.vipNuit || b.vipMois) && (
            <div className="mt-4 flex gap-3 rounded-2xl border p-3.5 text-sm" style={{ borderColor: `${C.branche('IMMOBILIER')}55` }}>
              <Crown className="h-5 w-5 shrink-0" style={{ color: C.branche('IMMOBILIER') }} />
              <div><div className="font-semibold text-white">Formule VIP : ménagère incluse</div><div className="text-slate-400">Ménage et entretien pendant tout le séjour, {b.vipNuit ? `+ ${fcfa(b.vipNuit)} / nuit` : ''}{b.vipNuit && b.vipMois ? ' ou ' : ''}{b.vipMois ? `+ ${fcfa(b.vipMois)} / mois` : ''}.</div></div>
            </div>
          )}
          <div className="mt-5 flex flex-col gap-2 sm:flex-row lg:flex-col xl:flex-row">
            {b.offre === 'LOCATION' && <Button className="flex-1 justify-center rounded-full py-3" onClick={() => setResa(true)}><CalendarCheck className="h-4 w-4" /> Réserver</Button>}
            <Button variant={b.offre === 'LOCATION' ? 'secondary' : 'primary'} className="flex-1 justify-center rounded-full py-3" onClick={() => setVisite(true)}><Eye className="h-4 w-4" /> Demander une visite</Button>
          </div>
          <p className="mt-5 text-sm leading-relaxed text-slate-300">{b.description}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {b.atouts.map((a) => <span key={a} className="flex items-center gap-1 rounded-full border border-white/10 px-3 py-1 text-xs text-slate-300"><Check className="h-3.5 w-3.5 text-accent-400" />{a}</span>)}
          </div>
          <div className="mt-5"><NoteAgence>{b.offre === 'VENTE' ? 'La visite, la négociation et la signature se font avec un conseiller ; l’acte et le paiement sont conclus en agence.' : 'La réservation est confirmée par un conseiller. Le paiement et la remise des clés se font en agence.'}</NoteAgence></div>
        </div>
      </div>
      {visite && <VisiteSheet b={b} onClose={() => setVisite(false)} />}
      {resa && <ReservationSheet b={b} onClose={() => setResa(false)} />}
    </div>
  );
}

function VisiteSheet({ b, onClose }: { b: Bien; onClose: () => void }) {
  const c = useContact();
  const [f, setF] = useState({ date: '', creneau: 'Matin', mode: 'Sur place' });
  const msg = `Bonjour STYFER Immobilier, je souhaite visiter « ${b.titre} » (${b.quartier}).\nDate souhaitée : ${f.date ? f.date.split('-').reverse().join('/') : 'à convenir'} · ${f.creneau}\nVisite : ${f.mode}${signature(c.contact)}`;
  return (
    <Modal open onClose={onClose} title="Demander une visite">
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-2">
          {['Sur place', 'En vidéo (WhatsApp)'].map((m) => <button key={m} onClick={() => setF({ ...f, mode: m })} className={clsx('rounded-xl border px-3 py-2.5 text-sm font-medium transition', f.mode === m ? 'border-accent-400/50 bg-accent-400/10 text-white' : 'border-white/10 text-slate-400')}>{m}</button>)}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div><label className="label">Date souhaitée</label><input type="date" className="input" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></div>
          <div><label className="label">Créneau</label><select className="input" value={f.creneau} onChange={(e) => setF({ ...f, creneau: e.target.value })}><option>Matin</option><option>Après-midi</option><option>Fin de journée</option></select></div>
        </div>
        <ChampsContact {...c} />
        <Envoyer c={c} message={msg} demande={{ branche: 'IMMOBILIER', type: 'VISITE', objet: `Visite ${f.mode === 'Sur place' ? 'sur place' : 'en vidéo'} : ${b.titre}`, date_souhaitee: f.date || null }}>Envoyer la demande</Envoyer>
        <p className="text-center text-xs text-slate-500">Un conseiller vous confirme le rendez-vous.</p>
      </div>
    </Modal>
  );
}

function ReservationSheet({ b, onClose }: { b: Bien; onClose: () => void }) {
  const c = useContact();
  const [f, setF] = useState({ unite: b.prixNuit ? 'nuit' : 'mois', debut: '', n: 2, vip: false });
  const base = f.unite === 'nuit' ? b.prixNuit! : b.prixMois!;
  const vip = f.unite === 'nuit' ? b.vipNuit : b.vipMois;
  const total = (base + (f.vip && vip ? vip : 0)) * f.n;
  const msg = `Bonjour STYFER Immobilier, je souhaite réserver « ${b.titre} » (${b.quartier}).\nArrivée : ${f.debut ? f.debut.split('-').reverse().join('/') : 'à convenir'} · ${f.n} ${f.unite}${f.n > 1 ? 's' : ''}\nFormule : ${f.vip ? 'VIP (ménagère incluse)' : 'Standard'}\nMontant estimé : ${fcfa(total)}${signature(c.contact)}`;
  return (
    <Modal open onClose={onClose} title="Réserver">
      <div className="space-y-3">
        {b.prixNuit && b.prixMois && (
          <div className="grid grid-cols-2 gap-2">
            {(['nuit', 'mois'] as const).map((u) => <button key={u} onClick={() => setF({ ...f, unite: u, n: u === 'nuit' ? 2 : 1 })} className={clsx('rounded-xl border px-3 py-2.5 text-sm font-medium transition', f.unite === u ? 'border-accent-400/50 bg-accent-400/10 text-white' : 'border-white/10 text-slate-400')}>À la {u === 'nuit' ? 'nuitée' : 'mois'}</button>)}
          </div>
        )}
        <div className="grid grid-cols-2 gap-3">
          <div><label className="label">Arrivée</label><input type="date" className="input" value={f.debut} onChange={(e) => setF({ ...f, debut: e.target.value })} /></div>
          <div><label className="label">Nombre de {f.unite === 'nuit' ? 'nuits' : 'mois'}</label><input type="number" min={1} max={f.unite === 'nuit' ? 60 : 24} className="input" value={f.n} onChange={(e) => setF({ ...f, n: Math.max(1, Number(e.target.value) || 1) })} /></div>
        </div>
        {vip && (
          <div className="grid grid-cols-2 gap-2">
            {[false, true].map((v) => <button key={String(v)} onClick={() => setF({ ...f, vip: v })} className={clsx('rounded-xl border px-3 py-2.5 text-left text-sm transition', f.vip === v ? 'border-accent-400/50 bg-accent-400/10 text-white' : 'border-white/10 text-slate-400')}>
              <div className="font-medium">{v ? 'VIP' : 'Standard'}</div><div className="text-xs opacity-80">{v ? `Ménagère incluse · + ${fcfa(vip)}` : 'Logement seul'}</div></button>)}
          </div>
        )}
        <div className="flex items-baseline justify-between rounded-2xl border border-white/10 p-4">
          <span className="text-sm text-slate-400">Montant estimé</span>
          <span className="font-display text-2xl font-bold text-white">{fcfa(total)}</span>
        </div>
        <ChampsContact {...c} />
        <Envoyer c={c} message={msg} demande={{ branche: 'IMMOBILIER', type: 'RESERVATION', objet: `Réservation${f.vip ? ' VIP' : ''} : ${b.titre} · ${f.n} ${f.unite}${f.n > 1 ? 's' : ''}`, montant_estime: total, date_souhaitee: f.debut || null }}>Envoyer la réservation</Envoyer>
        <NoteAgence>Un conseiller confirme la disponibilité. Le paiement et la remise des clés se font en agence.</NoteAgence>
      </div>
    </Modal>
  );
}
