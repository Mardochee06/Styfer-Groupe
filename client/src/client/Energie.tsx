/**
 * STYFER Énergie (côté client) :
 *  - Vente et livraison de carburant au litre : choix Livraison / Retrait en haut, sélection du carburant,
 *    ajustement de la quantité litre par litre (1 L, 2 L, 3 L… ou raccourcis) avec prix calculé en temps réel.
 *  - Approvisionnement sur mesure (groupes électrogènes, chantiers, flottes, besoins réguliers).
 *  - Composant MesCommandesEnergie pour le suivi dans « Mon espace ».
 */
import clsx from 'clsx';
import { AnimatePresence, motion } from 'motion/react';
import { Building2, CheckCircle2, Clock, Droplets, Fuel, MapPin, MessageCircle, Minus, Plus, Send, Store, Truck, X } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge } from '../components/ui';
import { C } from '../lib/theme';
import { fcfa, wa } from './data';
import { acceder, espace } from './espace';
import { ChampsContact, Envoyer, NoteAgence, Titre, signature, useContact } from './ui';
import { useReglages } from './vitrine';

const RACCOURCIS = [1, 5, 10, 20, 50, 100];
const CRENEAUX_LIVRAISON = ['Dès que possible', 'Matin (8 h – 12 h)', 'Après-midi (14 h – 18 h)'];
const CRENEAUX_RETRAIT = ["Aujourd'hui", 'Demain matin', 'Demain après-midi'];
const FREQUENCES = ['Ponctuel (une fois)', 'Hebdomadaire', 'Mensuel', 'Selon besoin (sur appel)'];

export function Energie() {
  const { energie } = useReglages();
  const c = useContact();
  const carburants = energie.carburants.length ? energie.carburants : [];
  const [onglet, setOnglet] = useState<'LITRE' | 'PRO'>('LITRE');
  const [mode, setMode] = useState<'LIVRAISON' | 'RETRAIT'>('LIVRAISON');
  const [code, setCode] = useState(carburants[0]?.code ?? 'ESSENCE');
  const [litres, setLitres] = useState(10);
  const [adresse, setAdresse] = useState('');
  const [creneau, setCreneau] = useState(CRENEAUX_LIVRAISON[0]);
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [ok, setOk] = useState<{ ref: string; total: number; msg: string } | null>(null);

  // Formulaire approvisionnement pro / sur mesure
  const [pro, setPro] = useState({ volume: '200', frequence: FREQUENCES[0], lieu: '', date: '', detail: '' });

  const carb = carburants.find((x) => x.code === code) ?? carburants[0];
  const prixLitre = carb?.prix_litre ?? 0;
  const minL = energie.litresMin || 1;
  const maxL = energie.litresMax || 1000;
  const qte = Math.min(maxL, Math.max(minL, litres));
  const sousTotal = Math.round(qte * prixLitre);
  const gratuite = energie.seuilLivraisonGratuite > 0 && qte >= energie.seuilLivraisonGratuite;
  const fraisLivraison = mode === 'LIVRAISON' && !gratuite ? energie.fraisLivraison : 0;
  const total = sousTotal + fraisLivraison;
  const manquePourGratuit = mode === 'LIVRAISON' && energie.seuilLivraisonGratuite > 0 && qte < energie.seuilLivraisonGratuite ? energie.seuilLivraisonGratuite - qte : 0;

  const changerMode = (m: 'LIVRAISON' | 'RETRAIT') => {
    setMode(m);
    setCreneau(m === 'LIVRAISON' ? CRENEAUX_LIVRAISON[0] : CRENEAUX_RETRAIT[0]);
  };

  const ajuster = (n: number) => {
    if (!Number.isFinite(n)) return;
    setLitres(Math.min(maxL, Math.max(minL, Math.round(n))));
  };

  const commander = async () => {
    if (!carb) return;
    setErr('');
    setBusy(true);
    try {
      if (!c.session) await acceder(c.saisie.nom.trim(), c.saisie.tel, c.saisie.code);
      const res = await espace('/energie', {
        method: 'POST',
        body: { carburant_code: carb.code, litres: qte, mode, adresse: mode === 'LIVRAISON' ? adresse.trim() : '', creneau, notes: notes.trim() },
      });
      const texteWa = `Bonjour STYFER Énergie, je viens de passer la commande ${res.ref} :\n• ${qte} L de ${carb.nom} (${fcfa(prixLitre)}/L)\n• ${mode === 'LIVRAISON' ? `Livraison : ${adresse.trim()}` : 'Retrait sur place en agence'}\n• Créneau : ${creneau}\n• Total estimé : ${fcfa(res.total ?? total)}${notes.trim() ? `\n• Précision : ${notes.trim()}` : ''}${signature(c.contact)}`;
      setOk({ ref: res.ref, total: res.total ?? total, msg: texteWa });
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const msgPro = `Bonjour STYFER Énergie, je souhaite un approvisionnement sur mesure :\n• Carburant : ${carb?.nom ?? code}\n• Volume estimé : ${pro.volume || '—'} litres\n• Fréquence : ${pro.frequence}\n• Site / quartier : ${pro.lieu || 'à préciser'}${pro.date ? `\n• Date souhaitée : ${pro.date.split('-').reverse().join('/')}` : ''}${pro.detail ? `\n• Besoin : ${pro.detail}` : ''}${signature(c.contact)}`;

  return (
    <div>
      <Titre surtitre="STYFER Énergie" titre="Votre carburant au litre, livré chez vous">
        Vente et livraison de carburant au litre · approvisionnement selon vos besoins à Brazzaville.
      </Titre>

      {/* Bascule Commande au litre / Approvisionnement sur mesure */}
      <div className="mb-5 flex gap-2">
        {([['LITRE', 'Commander au litre', Fuel], ['PRO', 'Approvisionnement pro', Building2]] as const).map(([k, l, I]) => (
          <button key={k} onClick={() => { setOnglet(k); if (k === 'LITRE') setOk(null); }}
            className={clsx('relative flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium transition', onglet === k ? 'border-transparent text-white' : 'border-white/10 text-slate-400 hover:text-white')}>
            {onglet === k && <motion.span layoutId="energie-onglet" className="absolute inset-0 rounded-full border border-accent-400/50 bg-accent-400/12" transition={{ type: 'spring', stiffness: 450, damping: 34 }} />}
            <I className="relative h-4 w-4" /><span className="relative">{l}</span>
          </button>
        ))}
      </div>

      <AnimatePresence mode="wait">
      {onglet === 'LITRE' ? (
        ok ? (
          <motion.div key="ok" initial={{ opacity: 0, scale: 0.96, y: 8 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.25 }} className="glass mx-auto max-w-xl space-y-4 !p-6">
            <div className="flex items-start gap-3">
              <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 400, damping: 20, delay: 0.08 }}>
                <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0" style={{ color: C.green }} />
              </motion.div>
              <div>
                <div className="font-display text-lg font-bold text-white">Commande enregistrée · {ok.ref}</div>
                <p className="mt-1 text-sm text-slate-300">
                  {qte} L de {carb?.nom} · {mode === 'LIVRAISON' ? `livraison à ${adresse}` : 'retrait en agence'} · <strong className="text-white">{fcfa(ok.total)}</strong>.
                </p>
                <p className="mt-1 text-xs text-slate-400">Notre équipe confirme votre commande très vite. Suivez l’avancement en direct dans Mon espace.</p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <a href={wa(ok.msg)} target="_blank" rel="noreferrer" className="inline-flex flex-1 items-center justify-center gap-2 rounded-full bg-accent-500 px-5 py-3 text-sm font-semibold text-on-accent transition hover:bg-accent-600">
                <MessageCircle className="h-4 w-4" />Prévenir sur WhatsApp
              </a>
              <Link to="/client/espace" className="inline-flex items-center justify-center rounded-full border border-white/15 px-5 py-3 text-sm font-semibold text-white hover:bg-white/5">
                Suivre dans Mon espace
              </Link>
            </div>
            <button onClick={() => { setOk(null); setNotes(''); }} className="w-full text-center text-xs text-slate-400 hover:text-white">Passer une autre commande</button>
          </motion.div>
        ) : (
          <motion.div key="litre" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.22 }} className="grid grid-cols-1 gap-5 lg:grid-cols-[1.05fr_1fr]">
            {/* Colonne gauche : Mode (Livraison / Retrait) + Choix carburant + Quantité au litre */}
            <div className="space-y-4">
              {/* 1. Mode de réception en haut : Livraison ou Retrait */}
              <div className="glass !p-4">
                <div className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-slate-400">1. Comment souhaitez-vous recevoir votre carburant ?</div>
                <div className="grid grid-cols-2 gap-2.5">
                  <button type="button" onClick={() => changerMode('LIVRAISON')}
                    className={clsx('flex flex-col items-start rounded-2xl border p-3.5 text-left transition', mode === 'LIVRAISON' ? 'border-accent-400/60 bg-accent-400/10 text-white' : 'border-white/10 text-slate-400 hover:text-white')}>
                    <Truck className="h-5 w-5" style={{ color: mode === 'LIVRAISON' ? C.accent : undefined }} />
                    <div className="mt-2 font-semibold text-white">Livraison</div>
                    <div className="text-xs text-slate-400">
                      {energie.fraisLivraison === 0 ? 'Offerte' : `${fcfa(energie.fraisLivraison)}${energie.seuilLivraisonGratuite > 0 ? ` · offerte dès ${energie.seuilLivraisonGratuite} L` : ''}`}
                    </div>
                  </button>
                  <button type="button" onClick={() => changerMode('RETRAIT')}
                    className={clsx('flex flex-col items-start rounded-2xl border p-3.5 text-left transition', mode === 'RETRAIT' ? 'border-accent-400/60 bg-accent-400/10 text-white' : 'border-white/10 text-slate-400 hover:text-white')}>
                    <Store className="h-5 w-5" style={{ color: mode === 'RETRAIT' ? C.accent : undefined }} />
                    <div className="mt-2 font-semibold text-white">Retrait sur place</div>
                    <div className="text-xs text-slate-400">Je récupère à l’agence · 0 FCFA</div>
                  </button>
                </div>
              </div>

              {/* 2. Choix du carburant */}
              <div className="glass !p-4">
                <div className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-slate-400">2. Choisissez votre carburant</div>
                <div className="space-y-2">
                  {carburants.map((x) => {
                    const sel = carb?.code === x.code;
                    return (
                      <button key={x.code} type="button" onClick={() => setCode(x.code)}
                        className={clsx('flex w-full items-center gap-3 rounded-2xl border p-3.5 text-left transition', sel ? 'border-accent-400/60 bg-accent-400/10' : 'border-white/10 hover:bg-white/[.03]')}>
                        <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white/5">
                          <Droplets className="h-5 w-5" style={{ color: sel ? C.branche('ENERGIE') : C.slate }} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="font-semibold text-white">{x.nom}</div>
                          <div className="text-xs text-slate-400">{x.stock_litres > 0 ? 'Disponible' : 'Sur commande'}</div>
                        </div>
                        <div className="text-right">
                          <div className="font-display text-lg font-bold text-white">{fcfa(x.prix_litre)}</div>
                          <div className="text-[11px] text-slate-500">par litre</div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 3. Quantité en litres (ajustement au litre avec prix en temps réel) */}
              <div className="glass space-y-4 !p-5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">3. Quantité (en litres)</span>
                  <span className="text-xs text-slate-400">{fcfa(prixLitre)} / L</span>
                </div>

                {/* Compteur litre par litre (- 1 L / saisie directe / + 1 L) */}
                <div className="flex items-center justify-between gap-3">
                  <button type="button" aria-label="Retirer 1 litre" onClick={() => ajuster(qte - 1)} disabled={qte <= minL}
                    className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl border border-white/15 text-white transition hover:bg-white/5 active:scale-95 disabled:opacity-35">
                    <Minus className="h-5 w-5" />
                  </button>
                  <div className="flex flex-1 items-baseline justify-center gap-1 rounded-2xl border border-white/10 bg-white/[.03] px-3 py-2">
                    <input
                      inputMode="numeric"
                      aria-label="Nombre de litres"
                      size={Math.max(2, String(litres).length)}
                      className="max-w-[5.5rem] bg-transparent text-right font-display text-3xl font-bold text-white outline-none"
                      value={litres}
                      onChange={(e) => {
                        const raw = e.target.value.replace(/\D/g, '');
                        setLitres(raw ? Math.min(maxL, Number(raw)) : 0);
                      }}
                      onBlur={() => ajuster(litres || minL)}
                    />
                    <span className="text-sm font-medium text-slate-400">litre{qte > 1 ? 's' : ''}</span>
                  </div>
                  <button type="button" aria-label="Ajouter 1 litre" onClick={() => ajuster(qte + 1)} disabled={qte >= maxL}
                    className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl border border-white/15 text-white transition hover:bg-white/5 active:scale-95 disabled:opacity-35">
                    <Plus className="h-5 w-5" />
                  </button>
                </div>

                {/* Raccourcis rapides */}
                <div className="flex flex-wrap gap-1.5">
                  {RACCOURCIS.filter((n) => n >= minL && n <= maxL).map((n) => (
                    <button key={n} type="button" onClick={() => setLitres(n)}
                      className={clsx('rounded-full border px-3 py-1 text-xs font-medium transition', qte === n ? 'border-accent-400/60 bg-accent-400/15 text-white' : 'border-white/10 text-slate-400 hover:text-white')}>
                      {n} L
                    </button>
                  ))}
                </div>

                {/* Récapitulatif prix en direct */}
                <div className="space-y-2 rounded-2xl border border-white/10 p-4">
                  <div className="flex justify-between text-sm text-slate-300">
                    <span>{qte} L × {fcfa(prixLitre)}</span>
                    <span className="font-medium text-white">{fcfa(sousTotal)}</span>
                  </div>
                  <div className="flex justify-between text-sm text-slate-400">
                    <span>{mode === 'LIVRAISON' ? 'Livraison' : 'Retrait sur place'}</span>
                    <span className={clsx('font-medium', fraisLivraison === 0 ? 'text-emerald-400' : 'text-white')}>
                      {fraisLivraison === 0 ? (mode === 'LIVRAISON' ? 'Offerte' : '0 FCFA') : fcfa(fraisLivraison)}
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between border-t border-white/10 pt-2.5">
                    <span className="text-sm font-medium text-slate-300">Total à régler</span>
                    <motion.span key={total} initial={{ opacity: 0.5, y: -4 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.18 }} className="font-display text-2xl font-bold text-white">
                      {fcfa(total)}
                    </motion.span>
                  </div>
                  {mode === 'LIVRAISON' && energie.seuilLivraisonGratuite > 0 && (
                    <div className="pt-1">
                      <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
                        <motion.div
                          className="h-full rounded-full"
                          animate={{ width: `${Math.min(100, Math.round((qte / energie.seuilLivraisonGratuite) * 100))}%` }}
                          transition={{ type: 'spring', stiffness: 280, damping: 28 }}
                          style={{ background: gratuite ? C.green : C.accent }}
                        />
                      </div>
                      <p className="mt-1.5 text-xs text-slate-400">
                        {gratuite
                          ? <span style={{ color: C.green }}>Livraison offerte débloquée (dès {energie.seuilLivraisonGratuite} L)</span>
                          : <>Ajoutez <strong className="text-white">{manquePourGratuit} L</strong> pour profiter de la livraison offerte (dès {energie.seuilLivraisonGratuite} L).</>}
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Colonne droite : Adresse / Créneau + Contact + Confirmation */}
            <div className="glass space-y-4 self-start !p-5">
              <div className="font-display text-lg font-semibold text-white">
                {mode === 'LIVRAISON' ? 'Coordonnées de livraison' : 'Retrait sur place'}
              </div>

              {mode === 'LIVRAISON' ? (
                <>
                  <div>
                    <label className="label">Quartier et adresse précise</label>
                    <input className="input" value={adresse} onChange={(e) => setAdresse(e.target.value)} placeholder="Ex. Poto-Poto, rue Mbochis, portail bleu…" />
                    <p className="mt-1 flex items-center gap-1 text-xs text-slate-500">
                      <MapPin className="h-3.5 w-3.5" />{energie.zonesLivraison} · {energie.delaiMoyen}
                    </p>
                  </div>
                </>
              ) : (
                <div className="flex items-center gap-2.5 rounded-2xl border border-white/10 bg-white/[.03] p-3.5 text-sm text-slate-300">
                  <Store className="h-4 w-4 shrink-0 text-accent-400" />
                  <span>Votre commande est préparée à l’agence STYFER Énergie. Nous vous prévenons dès qu’elle est prête.</span>
                </div>
              )}

              <div>
                <label className="label flex items-center gap-1.5"><Clock className="h-3.5 w-3.5" />Créneau souhaité</label>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {(mode === 'LIVRAISON' ? CRENEAUX_LIVRAISON : CRENEAUX_RETRAIT).map((cr) => (
                    <button key={cr} type="button" onClick={() => setCreneau(cr)}
                      className={clsx('rounded-xl border px-3 py-2 text-xs font-medium transition', creneau === cr ? 'border-accent-400/50 bg-accent-400/10 text-white' : 'border-white/10 text-slate-400 hover:text-white')}>
                      {cr}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="label">Précision (facultatif)</label>
                <input className="input" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Bidon sur place, groupe électrogène, repère…" />
              </div>

              <ChampsContact {...c} />

              {err && <p className="text-sm" style={{ color: C.red }}>{err}</p>}

              <button type="button" onClick={commander} disabled={busy || !c.ok || !carb || (mode === 'LIVRAISON' && adresse.trim().length < 3)}
                className="flex w-full items-center justify-center gap-2 rounded-full bg-accent-500 px-5 py-3.5 text-sm font-semibold text-on-accent transition hover:bg-accent-600 active:scale-[.98] disabled:cursor-not-allowed disabled:bg-slate-600/40 disabled:text-slate-300">
                <Send className="h-4 w-4" />{busy ? 'Enregistrement…' : `Commander · ${fcfa(total)}`}
              </button>

              <NoteAgence>
                Le règlement se fait en espèces ou Mobile Money à la livraison (ou au retrait en agence). Aucun paiement n’est débité en ligne.
              </NoteAgence>
            </div>
          </motion.div>
        )
      ) : (
        /* Onglet 2 : Approvisionnement pro / sur mesure */
        <motion.div key="pro" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.22 }} className="glass mx-auto max-w-2xl space-y-4 !p-5 md:!p-6">
          <div>
            <div className="font-display text-lg font-semibold text-white">Approvisionnement selon vos besoins</div>
            <p className="mt-1 text-sm text-slate-400">Entreprises, hôtels, chantiers, groupes électrogènes ou flottes : indiquez vos volumes et votre rythme, nous établissons un devis dédié.</p>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="label">Carburant</label>
              <select className="input" value={code} onChange={(e) => setCode(e.target.value)}>
                {carburants.map((x) => <option key={x.code} value={x.code}>{x.nom} ({fcfa(x.prix_litre)}/L)</option>)}
              </select>
            </div>
            <div>
              <label className="label">Volume estimé (litres)</label>
              <input inputMode="numeric" className="input" value={pro.volume} onChange={(e) => setPro({ ...pro, volume: e.target.value.replace(/\D/g, '') })} placeholder="Ex. 500" />
            </div>
            <div>
              <label className="label">Fréquence</label>
              <select className="input" value={pro.frequence} onChange={(e) => setPro({ ...pro, frequence: e.target.value })}>
                {FREQUENCES.map((fr) => <option key={fr} value={fr}>{fr}</option>)}
              </select>
            </div>
            <div>
              <label className="label">Date de début souhaitée</label>
              <input type="date" className="input" value={pro.date} onChange={(e) => setPro({ ...pro, date: e.target.value })} />
            </div>
          </div>
          <div>
            <label className="label">Site / quartier à approvisionner</label>
            <input className="input" value={pro.lieu} onChange={(e) => setPro({ ...pro, lieu: e.target.value })} placeholder="Ex. Centre-ville, Mpila, Kintélé…" />
          </div>
          <div>
            <label className="label">Détails du besoin (facultatif)</label>
            <textarea rows={3} className="input" value={pro.detail} onChange={(e) => setPro({ ...pro, detail: e.target.value })} placeholder="Capacité de cuve ou groupe électrogène, horaires d’accès, facturation entreprise…" />
          </div>
          <ChampsContact {...c} />
          <Envoyer
            c={c}
            disabled={!pro.volume || !pro.lieu.trim()}
            message={msgPro}
            demande={{
              branche: 'ENERGIE',
              type: 'DEVIS',
              objet: `Approvisionnement ${carb?.nom ?? code} · ${pro.volume} L (${pro.frequence.toLowerCase()})`,
              montant_estime: Number(pro.volume) && prixLitre ? Number(pro.volume) * prixLitre : null,
              date_souhaitee: pro.date || null,
            }}>
            Demander un devis d’approvisionnement
          </Envoyer>
          <NoteAgence>Un responsable STYFER Énergie vous recontacte pour convenir des tarifs gros volumes et du planning de livraison.</NoteAgence>
        </motion.div>
      )}
      </AnimatePresence>
    </div>
  );
}

// ---------- Suivi des commandes carburant dans « Mon espace » ----------
const ST_EN: Record<string, [string, () => string]> = {
  NOUVELLE: ['Envoyée', () => C.amber],
  CONFIRMEE: ['Confirmée', () => C.accent],
  EN_LIVRAISON: ['En livraison', () => C.branche('ENERGIE')],
  PRETE: ['Prête au retrait', () => C.green],
  LIVREE: ['Livrée', () => C.slate],
  ANNULEE: ['Annulée', () => C.red],
};
const dateFr = (s?: string) => (s ? s.split('-').reverse().join('/') : '');

export function MesCommandesEnergie({ commandes, onAnnuler }: { commandes: Record<string, any>[]; onAnnuler: (c: Record<string, any>) => void }) {
  if (!commandes.length) return null;
  return (
    <div className="mb-6">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="font-display text-lg font-semibold text-white">Mes commandes de carburant</h2>
        <Link to="/client/energie" className="text-xs text-accent-400 hover:underline">Commander</Link>
      </div>
      <div className="space-y-3">
        {commandes.map((c) => {
          const [lib, col] = ST_EN[c.statut] ?? [c.statut, () => C.slate];
          return (
            <div key={c.id} className="glass !p-4">
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: C.branche('ENERGIE') }} />
                <span className="truncate">Énergie · {c.mode === 'LIVRAISON' ? 'Livraison' : 'Retrait'} · {dateFr(c.date_commande)}</span>
                <span className="ml-auto shrink-0"><Badge color={col()}>{lib}</Badge></span>
              </div>
              <div className="mt-1.5 flex items-baseline justify-between gap-2">
                <div className="font-semibold text-white">{c.litres} L · {c.carburant_nom}</div>
                <div className="font-display font-bold text-white">{fcfa(c.total)}</div>
              </div>
              <div className="font-mono text-[11px] text-slate-500">{c.ref}</div>
              {c.mode === 'LIVRAISON' && c.adresse && <div className="mt-1.5 text-xs text-slate-400">Adresse : {c.adresse}{c.creneau ? ` · ${c.creneau}` : ''}</div>}
              {c.statut === 'EN_LIVRAISON' && c.livreur && (
                <div className="mt-2.5 flex items-center gap-2 rounded-2xl border p-3 text-sm" style={{ borderColor: `${C.branche('ENERGIE')}55` }}>
                  <Truck className="h-4 w-4 shrink-0" style={{ color: C.branche('ENERGIE') }} />
                  <span className="text-white">En route avec <strong>{c.livreur}</strong></span>
                </div>
              )}
              {c.statut === 'PRETE' && (
                <div className="mt-2.5 flex items-center gap-2 rounded-2xl border p-3 text-sm" style={{ borderColor: `${C.green}55` }}>
                  <Store className="h-4 w-4 shrink-0" style={{ color: C.green }} />
                  <span className="text-white">Prête à être retirée à l’agence STYFER Énergie.</span>
                </div>
              )}
              {c.message_staff && <p className="mt-2 text-xs text-slate-300">{c.message_staff}</p>}
              {c.statut === 'ANNULEE' && <p className="mt-2 text-xs text-slate-400">{c.annule_par === 'CLIENT' ? 'Vous avez annulé cette commande.' : `Motif : ${c.motif_annulation}`}</p>}
              {['NOUVELLE', 'CONFIRMEE'].includes(c.statut) && (
                <div className="mt-3 flex justify-end">
                  <button onClick={() => onAnnuler(c)} className="flex items-center gap-1 rounded-full border border-white/10 px-3 py-1.5 text-xs text-slate-400 hover:text-white">
                    <X className="h-3.5 w-3.5" />Annuler
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
