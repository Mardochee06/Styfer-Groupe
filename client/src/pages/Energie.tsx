/**
 * STYFER Énergie (gestion interne) :
 *  - Commandes clients & vente comptoir (calcul du prix en direct au litre, livraison ou retrait, encaissement et déduction auto du stock)
 *  - Stock & approvisionnements (jauges, entrées fournisseurs, sorties internes, ajustements d'inventaire, journal)
 *  - Tarifs & livraison (prix au litre, seuils d'alerte, frais de livraison — réglables par DAF et DRH)
 */
import clsx from 'clsx';
import { AlertTriangle, ArrowDownCircle, ArrowUpCircle, CheckCircle2, Droplets, Fuel, MessageCircle, Minus, Phone, Plus, Save, Settings, SlidersHorizontal, Store, Truck, Wallet } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Badge, Button, Card, CardTitle, Empty, Loader, Modal, PageHeader } from '../components/ui';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { fmtDate, fmtFCFA } from '../lib/constants';
import { C } from '../lib/theme';
import { useToast } from '../lib/toast';
import { useApi } from '../lib/useApi';

type Carburant = { code: string; nom: string; prix_litre: number; stock_litres: number; seuil_alerte: number; actif: boolean; maj_le: string | null; maj_par: string | null };
type Param = { fraisLivraison: number; seuilLivraisonGratuite: number; litresMin: number; litresMax: number; zonesLivraison: string; delaiMoyen: string };
type Cmd = Record<string, any>;
type Mvt = Record<string, any>;
type Data = {
  today: string;
  parametres: Param;
  maj: { maj_le: string; maj_par: string } | null;
  carburants: Carburant[];
  commandes: Cmd[];
  mouvements: Mvt[];
  resume: { actives: number; nouvelles: number; litres_mois: number; ca_mois: number; livrees_mois: number; stock_bas: number };
};

const STATUTS: Record<string, [string, () => string]> = {
  NOUVELLE: ['Nouvelle', () => C.amber],
  CONFIRMEE: ['Confirmée', () => C.accent],
  EN_LIVRAISON: ['En livraison', () => C.branche('ENERGIE')],
  PRETE: ['Prête', () => C.green],
  LIVREE: ['Livrée', () => C.slate],
  ANNULEE: ['Annulée', () => C.red],
};
const PAIEMENTS = [['ESPECES', 'Espèces'], ['MOBILE_MONEY', 'Mobile Money'], ['VIREMENT', 'Virement']] as const;
const MVT_TYPE: Record<string, [string, () => string]> = {
  ENTREE: ['Approvisionnement', () => C.green],
  SORTIE_COMMANDE: ['Vente / livraison', () => C.accent],
  SORTIE_INTERNE: ['Sortie interne', () => C.amber],
  AJUSTEMENT: ['Ajustement', () => C.slate],
};
const RACCOURCIS = [1, 5, 10, 20, 50, 100];

export default function Energie() {
  const { user } = useAuth();
  const { data, reload } = useApi<Data>('/energie');
  const [params, setParams] = useSearchParams();
  const [filtre, setFiltre] = useState<'ACTIVES' | 'CLOSES'>('ACTIVES');
  const [sel, setSel] = useState<number | null>(null);
  const [vente, setVente] = useState(false);
  const [mvtModal, setMvtModal] = useState<'ENTREE' | 'SORTIE_INTERNE' | 'AJUSTEMENT' | null>(null);

  if (!data) return <Loader />;
  const vue = (params.get('vue') as 'commandes' | 'stock' | 'tarifs') || 'commandes';
  const setVue = (v: string) => setParams(v === 'commandes' ? {} : { vue: v }, { replace: true });
  const peutTarif = user?.role === 'DAF' || user?.role === 'DRH';

  const actives = data.commandes.filter((c) => !['LIVREE', 'ANNULEE'].includes(c.statut));
  const closes = data.commandes.filter((c) => ['LIVREE', 'ANNULEE'].includes(c.statut));
  const liste = filtre === 'ACTIVES' ? actives : closes;
  const cmd = data.commandes.find((x) => x.id === sel);

  return (
    <div>
      <PageHeader title="STYFER Énergie" subtitle="Vente et livraison de carburant au litre, stocks et approvisionnements">
        <Button onClick={() => setVente(true)}><Plus className="h-4 w-4" />Vente / Commande</Button>
      </PageHeader>

      {/* Indicateurs clés */}
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="glass !p-4">
          <div className="flex items-center gap-2 text-xs text-slate-400"><Fuel className="h-4 w-4" style={{ color: data.resume.nouvelles ? C.amber : C.accent }} />Commandes actives</div>
          <div className="mt-1 font-display text-2xl font-bold text-white">{data.resume.actives}</div>
          <div className="text-xs text-slate-500">{data.resume.nouvelles} nouvelle{data.resume.nouvelles > 1 ? 's' : ''} à confirmer</div>
        </div>
        <div className="glass !p-4">
          <div className="flex items-center gap-2 text-xs text-slate-400"><Droplets className="h-4 w-4" style={{ color: C.accent }} />Volume du mois</div>
          <div className="mt-1 font-display text-2xl font-bold text-white">{data.resume.litres_mois.toLocaleString('fr-FR')} L</div>
          <div className="text-xs text-slate-500">{data.resume.livrees_mois} commande{data.resume.livrees_mois > 1 ? 's' : ''} livrée{data.resume.livrees_mois > 1 ? 's' : ''}</div>
        </div>
        <div className="glass !p-4">
          <div className="flex items-center gap-2 text-xs text-slate-400"><Wallet className="h-4 w-4" style={{ color: C.accent }} />Encaissé ce mois</div>
          <div className="mt-1 font-display text-2xl font-bold text-white">{fmtFCFA(data.resume.ca_mois)}</div>
          <div className="text-xs text-slate-500">Carburant + livraisons</div>
        </div>
        <button onClick={() => setVue('stock')} className="glass !p-4 text-left transition hover:bg-white/[.04]">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <AlertTriangle className="h-4 w-4" style={{ color: data.resume.stock_bas ? C.amber : C.green }} />Alertes stock
          </div>
          <div className="mt-1 font-display text-2xl font-bold text-white">{data.resume.stock_bas}</div>
          <div className="text-xs text-slate-500">{data.resume.stock_bas ? 'Approvisionnement conseillé' : 'Tous les stocks sont bons'}</div>
        </button>
      </div>

      {/* Navigation des 3 volets */}
      <div className="-mx-4 mb-5 flex gap-2 overflow-x-auto px-4 pb-1">
        {[
          ['commandes', `Commandes (${actives.length})`, `Commandes (${actives.length})`, Truck],
          ['stock', 'Stock', 'Stock & Approvisionnements', Droplets],
          ['tarifs', 'Tarifs', 'Tarifs & Livraison', Settings],
        ].map(([k, court, long, I]: any) => (
          <button key={k} onClick={() => setVue(k)}
            className={clsx('flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm transition sm:gap-2 sm:px-4', vue === k ? 'border-accent-400/50 bg-accent-400/10 text-white' : 'border-white/10 text-slate-400 hover:text-white')}>
            <I className="h-4 w-4" /><span className="sm:hidden">{court}</span><span className="hidden sm:inline">{long}</span>
          </button>
        ))}
      </div>

      {vue === 'commandes' && (
        <div>
          <div className="mb-4 flex gap-2">
            <button onClick={() => setFiltre('ACTIVES')} className={clsx('rounded-full border px-3.5 py-1 text-xs font-medium transition', filtre === 'ACTIVES' ? 'border-white/25 bg-white/5 text-white' : 'border-white/10 text-slate-400')}>
              À traiter ({actives.length})
            </button>
            <button onClick={() => setFiltre('CLOSES')} className={clsx('rounded-full border px-3.5 py-1 text-xs font-medium transition', filtre === 'CLOSES' ? 'border-white/25 bg-white/5 text-white' : 'border-white/10 text-slate-400')}>
              Livrées & closes ({closes.length})
            </button>
          </div>
          {liste.length === 0 ? <Empty>Aucune commande dans cette vue.</Empty> : (
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              {liste.map((c) => {
                const [lib, col] = STATUTS[c.statut] ?? [c.statut, () => C.slate];
                return (
                  <button key={c.id} onClick={() => setSel(c.id)} className="glass block w-full !p-4 text-left transition hover:bg-white/[.04]">
                    <div className="flex items-center gap-2 text-xs text-slate-400">
                      {c.mode === 'LIVRAISON' ? <Truck className="h-3.5 w-3.5 text-accent-400" /> : <Store className="h-3.5 w-3.5 text-accent-400" />}
                      <span className="font-mono">{c.ref}</span>
                      <span>· {c.mode === 'LIVRAISON' ? 'Livraison' : 'Retrait'}</span>
                      <span className="ml-auto shrink-0"><Badge color={col()}>{lib}</Badge></span>
                    </div>
                    <div className="mt-1.5 flex items-baseline justify-between gap-2">
                      <div className="truncate font-semibold text-white">{c.litres} L · {c.carburant_nom}</div>
                      <div className="shrink-0 font-display font-bold text-white">{fmtFCFA(c.total)}</div>
                    </div>
                    <div className="mt-1 flex flex-wrap gap-x-3 text-xs text-slate-400">
                      <span className="text-slate-300">{c.client_nom}</span>
                      <span>{fmtDate(c.date_commande)}</span>
                      {c.adresse && <span className="truncate">{c.adresse}</span>}
                      {c.livreur && <span style={{ color: C.branche('ENERGIE') }}>Livreur : {c.livreur}</span>}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {vue === 'stock' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {data.carburants.map((c) => {
              const bas = c.actif && c.stock_litres <= c.seuil_alerte;
              const pct = c.seuil_alerte > 0 ? Math.min(100, Math.round((c.stock_litres / (c.seuil_alerte * 4)) * 100)) : 100;
              return (
                <Card key={c.code}>
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-display font-semibold text-white">{c.nom}</div>
                    {!c.actif ? <Badge color={C.slate}>Désactivé</Badge> : bas ? <Badge color={C.amber}>Stock bas</Badge> : <Badge color={C.green}>Disponible</Badge>}
                  </div>
                  <div className="mt-2 font-display text-3xl font-bold text-white">{c.stock_litres.toLocaleString('fr-FR')} <span className="text-base font-normal text-slate-400">L</span></div>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/10">
                    <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, background: bas ? C.amber : C.branche('ENERGIE') }} />
                  </div>
                  <div className="mt-2 flex justify-between text-xs text-slate-400">
                    <span>{fmtFCFA(c.prix_litre)} / L</span>
                    <span>Seuil : {c.seuil_alerte} L</span>
                  </div>
                  <div className="mt-1 text-xs text-slate-500">Valeur estimée : {fmtFCFA(Math.round(c.stock_litres * c.prix_litre))}</div>
                </Card>
              );
            })}
          </div>

          <div className="flex flex-wrap gap-2">
            <Button onClick={() => setMvtModal('ENTREE')}><ArrowDownCircle className="h-4 w-4" />Approvisionnement (+)</Button>
            <Button variant="secondary" onClick={() => setMvtModal('SORTIE_INTERNE')}><ArrowUpCircle className="h-4 w-4" />Sortie interne (−)</Button>
            <Button variant="secondary" onClick={() => setMvtModal('AJUSTEMENT')}><SlidersHorizontal className="h-4 w-4" />Ajustement inventaire</Button>
          </div>

          <Card>
            <CardTitle icon={<Droplets className="h-4 w-4" />}>Mouvements de stock récents</CardTitle>
            {data.mouvements.length === 0 ? <Empty>Aucun mouvement enregistré.</Empty> : (
              <div className="divide-y divide-white/5">
                {data.mouvements.map((m) => {
                  const [lib, col] = MVT_TYPE[m.type] ?? [m.type, () => C.slate];
                  return (
                    <div key={m.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5 text-sm">
                      <span className="w-20 shrink-0 text-xs text-slate-500">{fmtDate(m.date_mvt)}</span>
                      <Badge color={col()}>{lib}</Badge>
                      <span className="font-medium text-white">{m.carburant_nom}</span>
                      <span className="font-display font-bold" style={{ color: m.litres >= 0 ? C.green : C.amber }}>
                        {m.litres > 0 ? `+${m.litres}` : m.litres} L
                      </span>
                      <span className="min-w-0 flex-1 truncate text-xs text-slate-400">
                        {[m.fournisseur, m.reference, m.note].filter(Boolean).join(' · ')}
                      </span>
                      {m.montant_total != null && <span className="text-xs font-medium text-slate-300">{fmtFCFA(m.montant_total)}</span>}
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </div>
      )}

      {vue === 'tarifs' && <TarifsVue data={data} peutEditer={peutTarif} onDone={reload} />}

      {cmd && <FicheCommande c={cmd} onClose={() => setSel(null)} onDone={reload} />}
      {vente && <VenteModal data={data} onClose={() => setVente(false)} onDone={() => { setVente(false); reload(); }} />}
      {mvtModal && <MouvementModal type={mvtModal} carburants={data.carburants} onClose={() => setMvtModal(null)} onDone={() => { setMvtModal(null); reload(); }} />}
    </div>
  );
}

/** Modale de saisie directe : vente au comptoir ou commande par téléphone avec calcul en temps réel au litre. */
function VenteModal({ data, onClose, onDone }: { data: Data; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const actifs = data.carburants.filter((c) => c.actif);
  const [mode, setMode] = useState<'LIVRAISON' | 'RETRAIT'>('RETRAIT');
  const [code, setCode] = useState(actifs[0]?.code ?? 'ESSENCE');
  const [litres, setLitres] = useState(5);
  const [nom, setNom] = useState('');
  const [tel, setTel] = useState('');
  const [adresse, setAdresse] = useState('');
  const [creneau, setCreneau] = useState('Dès que possible');
  const [notes, setNotes] = useState('');
  const [immediat, setImmediat] = useState(true);
  const [paiement, setPaiement] = useState<'ESPECES' | 'MOBILE_MONEY' | 'VIREMENT'>('ESPECES');
  const [busy, setBusy] = useState(false);

  const carb = actifs.find((c) => c.code === code) ?? actifs[0];
  const p = data.parametres;
  const qte = Math.max(1, litres || 0);
  const sousTotal = Math.round(qte * (carb?.prix_litre ?? 0));
  const gratuite = p.seuilLivraisonGratuite > 0 && qte >= p.seuilLivraisonGratuite;
  const frais = mode === 'LIVRAISON' && !gratuite ? p.fraisLivraison : 0;
  const total = sousTotal + frais;

  const soumettre = async () => {
    setBusy(true);
    try {
      await api('/energie/commandes', {
        method: 'POST',
        body: {
          client_nom: nom.trim(),
          client_tel: tel.trim(),
          carburant_code: carb.code,
          litres: qte,
          mode,
          adresse: mode === 'LIVRAISON' ? adresse.trim() : '',
          creneau,
          notes: notes.trim(),
          livree_immediatement: mode === 'RETRAIT' && immediat,
          mode_paiement: mode === 'RETRAIT' && immediat ? paiement : undefined,
        },
      });
      toast(mode === 'RETRAIT' && immediat ? 'Vente enregistrée et stock mis à jour' : 'Commande enregistrée');
      onDone();
    } catch (e) {
      toast((e as Error).message, false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open onClose={onClose} title="Nouvelle vente / commande">
      <div className="space-y-4">
        {/* Mode en haut : Livraison ou Retrait */}
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={() => { setMode('LIVRAISON'); setImmediat(false); }}
            className={clsx('flex items-center justify-center gap-2 rounded-xl border py-2.5 text-sm font-medium transition', mode === 'LIVRAISON' ? 'border-accent-400/60 bg-accent-400/10 text-white' : 'border-white/10 text-slate-400')}>
            <Truck className="h-4 w-4" />Livraison
          </button>
          <button type="button" onClick={() => setMode('RETRAIT')}
            className={clsx('flex items-center justify-center gap-2 rounded-xl border py-2.5 text-sm font-medium transition', mode === 'RETRAIT' ? 'border-accent-400/60 bg-accent-400/10 text-white' : 'border-white/10 text-slate-400')}>
            <Store className="h-4 w-4" />Retrait / Comptoir
          </button>
        </div>

        {/* Carburant */}
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {actifs.map((c) => (
            <button key={c.code} type="button" onClick={() => setCode(c.code)}
              className={clsx('rounded-xl border p-2.5 text-left transition', code === c.code ? 'border-accent-400/60 bg-accent-400/10 text-white' : 'border-white/10 text-slate-400')}>
              <div className="truncate text-sm font-semibold text-white">{c.nom}</div>
              <div className="text-xs text-slate-400">{fmtFCFA(c.prix_litre)}/L · {c.stock_litres} L</div>
            </button>
          ))}
        </div>

        {/* Quantité litre par litre + prix en direct */}
        <div className="space-y-2.5 rounded-2xl border border-white/10 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <button type="button" onClick={() => setLitres(Math.max(1, qte - 1))} className="grid h-10 w-10 place-items-center rounded-xl border border-white/15 text-white"><Minus className="h-4 w-4" /></button>
            <div className="flex items-baseline gap-1.5">
              <input inputMode="numeric" className="w-20 bg-transparent text-center font-display text-2xl font-bold text-white outline-none" value={litres} onChange={(e) => setLitres(Number(e.target.value.replace(/\D/g, '')) || 0)} />
              <span className="text-xs text-slate-400">L</span>
            </div>
            <button type="button" onClick={() => setLitres(qte + 1)} className="grid h-10 w-10 place-items-center rounded-xl border border-white/15 text-white"><Plus className="h-4 w-4" /></button>
          </div>
          <div className="flex flex-wrap justify-center gap-1.5">
            {RACCOURCIS.map((n) => (
              <button key={n} type="button" onClick={() => setLitres(n)} className={clsx('rounded-full border px-2.5 py-0.5 text-xs', qte === n ? 'border-accent-400/60 bg-accent-400/15 text-white' : 'border-white/10 text-slate-400')}>{n} L</button>
            ))}
          </div>
          <div className="flex items-baseline justify-between border-t border-white/10 pt-2.5 text-sm">
            <span className="text-slate-400">{qte} L × {fmtFCFA(carb?.prix_litre ?? 0)}{frais > 0 ? ` + ${fmtFCFA(frais)} livr.` : ''}</span>
            <span className="font-display text-xl font-bold text-white">{fmtFCFA(total)}</span>
          </div>
        </div>

        {/* Client */}
        <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2">
          <div><label className="label">Nom du client</label><input className="input" value={nom} onChange={(e) => setNom(e.target.value)} placeholder="Nom ou entreprise" /></div>
          <div><label className="label">Téléphone (facultatif)</label><input className="input" inputMode="tel" value={tel} onChange={(e) => setTel(e.target.value)} placeholder="06 123 45 67" /></div>
        </div>

        {mode === 'LIVRAISON' && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div><label className="label">Adresse de livraison</label><input className="input" value={adresse} onChange={(e) => setAdresse(e.target.value)} placeholder="Quartier, rue, repère" /></div>
            <div><label className="label">Créneau</label><input className="input" value={creneau} onChange={(e) => setCreneau(e.target.value)} /></div>
          </div>
        )}

        {mode === 'RETRAIT' && (
          <div className="space-y-2 rounded-2xl border border-white/10 p-3">
            <label className="flex cursor-pointer items-center gap-2 text-sm text-white">
              <input type="checkbox" checked={immediat} onChange={(e) => setImmediat(e.target.checked)} className="h-4 w-4 accent-[var(--color-accent-500)]" />
              Encaissée et servie immédiatement (déduit le stock tout de suite)
            </label>
            {immediat && (
              <div className="grid grid-cols-3 gap-2 pt-1">
                {PAIEMENTS.map(([k, l]) => (
                  <button key={k} type="button" onClick={() => setPaiement(k)} className={clsx('rounded-xl border py-1.5 text-xs font-medium', paiement === k ? 'border-accent-400/60 bg-accent-400/10 text-white' : 'border-white/10 text-slate-400')}>{l}</button>
                ))}
              </div>
            )}
          </div>
        )}

        <div><label className="label">Note (facultatif)</label><input className="input" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Précision…" /></div>

        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>Annuler</Button>
          <Button disabled={busy || !nom.trim() || !carb || (mode === 'LIVRAISON' && !adresse.trim())} onClick={soumettre}>
            {mode === 'RETRAIT' && immediat ? `Encaisser · ${fmtFCFA(total)}` : `Enregistrer · ${fmtFCFA(total)}`}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

/** Fiche détaillée d'une commande et actions du cycle de vie. */
function FicheCommande({ c, onClose, onDone }: { c: Cmd; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [action, setAction] = useState<'' | 'confirmer' | 'livrer' | 'terminer' | 'annuler'>('');
  const [creneau, setCreneau] = useState(c.creneau ?? '');
  const [msg, setMsg] = useState(c.message_staff ?? '');
  const [livreur, setLivreur] = useState(c.livreur ?? '');
  const [paiement, setPaiement] = useState<'ESPECES' | 'MOBILE_MONEY' | 'VIREMENT'>('ESPECES');
  const [motif, setMotif] = useState('');
  const [busy, setBusy] = useState(false);

  const agir = async (act: string, body: object = {}, ok = 'Commande mise à jour') => {
    setBusy(true);
    try { await api(`/energie/commandes/${c.id}/${act}`, { method: 'POST', body }); toast(ok); setAction(''); onDone(); }
    catch (e) { toast((e as Error).message, false); } finally { setBusy(false); }
  };

  const [lib, col] = STATUTS[c.statut] ?? [c.statut, () => C.slate];
  const tel = String(c.client_tel || '').replace(/\D/g, '');
  const ouverte = !['LIVREE', 'ANNULEE'].includes(c.statut);

  return (
    <Modal open onClose={onClose} title={c.ref}>
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
          <span>{c.mode === 'LIVRAISON' ? 'Livraison' : 'Retrait sur place'} · {fmtDate(c.date_commande)}</span>
          <Badge color={col()}>{lib}</Badge>
        </div>

        <div className="flex items-baseline justify-between gap-2 rounded-2xl border border-white/10 p-4">
          <div>
            <div className="font-display text-lg font-bold text-white">{c.litres} L · {c.carburant_nom}</div>
            <div className="text-xs text-slate-400">{fmtFCFA(c.prix_litre)}/L{c.frais_livraison ? ` + ${fmtFCFA(c.frais_livraison)} livraison` : ' · sans frais de livraison'}</div>
          </div>
          <div className="font-display text-2xl font-bold text-white">{fmtFCFA(c.total)}</div>
        </div>

        <div className="rounded-2xl border border-white/10 p-3.5">
          <div className="font-medium text-white">{c.client_nom}</div>
          <div className="text-sm text-slate-400">{c.client_tel}</div>
          {tel.length >= 9 && (
            <div className="mt-2 flex gap-2">
              <a href={`tel:+${tel}`} className="flex items-center gap-1.5 rounded-full border border-white/10 px-3 py-1.5 text-xs text-slate-300"><Phone className="h-3.5 w-3.5" />Appeler</a>
              <a href={`https://wa.me/${tel}`} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 rounded-full border border-white/10 px-3 py-1.5 text-xs text-slate-300"><MessageCircle className="h-3.5 w-3.5" />WhatsApp</a>
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3 text-sm">
          {c.adresse && <div className="col-span-2"><div className="text-xs text-slate-500">Adresse de livraison</div><div className="text-white">{c.adresse}</div></div>}
          {c.creneau && <div><div className="text-xs text-slate-500">Créneau</div><div className="text-white">{c.creneau}</div></div>}
          {c.livreur && <div><div className="text-xs text-slate-500">Livreur</div><div className="text-white">{c.livreur}</div></div>}
          {c.paye_le && <div><div className="text-xs text-slate-500">Encaissée le</div><div className="text-white">{fmtDate(c.paye_le)} · {c.mode_paiement}</div></div>}
          {c.notes && <div className="col-span-2"><div className="text-xs text-slate-500">Précision</div><div className="text-slate-300">{c.notes}</div></div>}
        </div>
        {c.statut === 'ANNULEE' && <p className="text-sm" style={{ color: C.red }}>Annulée ({c.annule_par === 'CLIENT' ? 'par le client' : 'par STYFER'}) : {c.motif_annulation}</p>}

        {ouverte && action === '' && (
          <div className="flex flex-wrap gap-2 border-t border-white/10 pt-4">
            {c.statut === 'NOUVELLE' && <Button disabled={busy} onClick={() => setAction('confirmer')}><CheckCircle2 className="h-4 w-4" />Confirmer</Button>}
            {c.mode === 'LIVRAISON' && ['NOUVELLE', 'CONFIRMEE'].includes(c.statut) && (
              <Button variant={c.statut === 'NOUVELLE' ? 'secondary' : 'primary'} disabled={busy} onClick={() => setAction('livrer')}><Truck className="h-4 w-4" />Lancer livraison</Button>
            )}
            {c.mode === 'RETRAIT' && ['NOUVELLE', 'CONFIRMEE'].includes(c.statut) && (
              <Button variant={c.statut === 'NOUVELLE' ? 'secondary' : 'primary'} disabled={busy} onClick={() => agir('prete', {}, 'Client prévenu : commande prête')}><Store className="h-4 w-4" />Marquer prête</Button>
            )}
            <Button variant="secondary" disabled={busy} onClick={() => setAction('terminer')}><Wallet className="h-4 w-4" />Encaisser & livrer</Button>
            <Button variant="ghost" disabled={busy} onClick={() => setAction('annuler')}>Annuler</Button>
          </div>
        )}

        {action === 'confirmer' && (
          <div className="space-y-3 border-t border-white/10 pt-4">
            <div><label className="label">Créneau confirmé</label><input className="input" value={creneau} onChange={(e) => setCreneau(e.target.value)} /></div>
            <div><label className="label">Message au client (facultatif)</label><textarea rows={2} className="input" value={msg} onChange={(e) => setMsg(e.target.value)} placeholder="Commande confirmée, notre livreur passe bientôt…" /></div>
            <div className="flex gap-2"><Button disabled={busy} onClick={() => agir('confirmer', { creneau, message_staff: msg }, 'Commande confirmée')}>Enregistrer</Button><Button variant="ghost" onClick={() => setAction('')}>Retour</Button></div>
          </div>
        )}

        {action === 'livrer' && (
          <div className="space-y-3 border-t border-white/10 pt-4">
            <div><label className="label">Livreur / chauffeur affecté</label><input className="input" value={livreur} onChange={(e) => setLivreur(e.target.value)} placeholder="Ex. Patrick NGOMA" /></div>
            <div className="flex gap-2"><Button disabled={busy || livreur.trim().length < 2} onClick={() => agir('livrer', { livreur: livreur.trim() }, 'Livraison lancée')}>Confirmer le départ</Button><Button variant="ghost" onClick={() => setAction('')}>Retour</Button></div>
          </div>
        )}

        {action === 'terminer' && (
          <div className="space-y-3 border-t border-white/10 pt-4">
            <p className="text-xs text-slate-400">Valider cette étape enregistre l’encaissement de <strong className="text-white">{fmtFCFA(c.total)}</strong> et déduit automatiquement <strong className="text-white">{c.litres} L</strong> du stock de {c.carburant_nom}.</p>
            <div className="grid grid-cols-3 gap-2">
              {PAIEMENTS.map(([k, l]) => (
                <button key={k} type="button" onClick={() => setPaiement(k)} className={clsx('rounded-xl border py-2 text-xs font-medium', paiement === k ? 'border-accent-400/60 bg-accent-400/10 text-white' : 'border-white/10 text-slate-400')}>{l}</button>
              ))}
            </div>
            <div className="flex gap-2"><Button disabled={busy} onClick={() => agir('terminer', { mode_paiement: paiement }, 'Commande livrée et stock mis à jour')}>Valider livraison & encaissement</Button><Button variant="ghost" onClick={() => setAction('')}>Retour</Button></div>
          </div>
        )}

        {action === 'annuler' && (
          <div className="space-y-3 border-t border-white/10 pt-4">
            <div><label className="label">Motif d’annulation (visible par le client)</label><textarea rows={2} className="input" value={motif} onChange={(e) => setMotif(e.target.value)} placeholder="Rupture temporaire, client injoignable…" /></div>
            <div className="flex gap-2"><Button variant="danger" disabled={busy || motif.trim().length < 4} onClick={() => agir('annuler', { motif: motif.trim() }, 'Commande annulée')}>Annuler la commande</Button><Button variant="ghost" onClick={() => setAction('')}>Retour</Button></div>
          </div>
        )}
      </div>
    </Modal>
  );
}

/** Modale d'entrée, sortie interne ou ajustement d'inventaire. */
function MouvementModal({ type, carburants, onClose, onDone }: { type: 'ENTREE' | 'SORTIE_INTERNE' | 'AJUSTEMENT'; carburants: Carburant[]; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [code, setCode] = useState(carburants[0]?.code ?? 'ESSENCE');
  const [litres, setLitres] = useState('');
  const [cout, setCout] = useState('');
  const [fournisseur, setFournisseur] = useState('');
  const [ref, setRef] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const cur = carburants.find((c) => c.code === code);
  const titres = { ENTREE: 'Approvisionnement (entrée stock)', SORTIE_INTERNE: 'Sortie interne (flotte / groupe)', AJUSTEMENT: 'Ajustement d’inventaire' };

  const enregistrer = async () => {
    setBusy(true);
    try {
      await api('/energie/mouvements', {
        method: 'POST',
        body: {
          carburant_code: code,
          type,
          litres: Number(litres) || 0,
          cout_unitaire: cout ? Number(cout) : null,
          fournisseur: fournisseur.trim(),
          reference: ref.trim(),
          note: note.trim(),
        },
      });
      toast('Stock mis à jour');
      onDone();
    } catch (e) {
      toast((e as Error).message, false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open onClose={onClose} title={titres[type]}>
      <div className="space-y-3">
        <div>
          <label className="label">Carburant</label>
          <select className="input" value={code} onChange={(e) => setCode(e.target.value)}>
            {carburants.map((c) => <option key={c.code} value={c.code}>{c.nom} (stock actuel : {c.stock_litres} L)</option>)}
          </select>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="label">{type === 'AJUSTEMENT' ? 'Nouveau stock réel (litres)' : 'Quantité (litres)'}</label>
            <input inputMode="decimal" className="input" value={litres} onChange={(e) => setLitres(e.target.value.replace(/[^0-9.]/g, ''))} placeholder={type === 'AJUSTEMENT' ? String(cur?.stock_litres ?? 0) : 'Ex. 1000'} />
          </div>
          {type === 'ENTREE' && (
            <div>
              <label className="label">Coût d’achat / L (FCFA, facultatif)</label>
              <input inputMode="numeric" className="input" value={cout} onChange={(e) => setCout(e.target.value.replace(/\D/g, ''))} placeholder="Ex. 680" />
            </div>
          )}
        </div>
        {type === 'ENTREE' && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div><label className="label">Fournisseur / dépôt</label><input className="input" value={fournisseur} onChange={(e) => setFournisseur(e.target.value)} placeholder="Ex. Dépôt SNPC Mpila" /></div>
            <div><label className="label">N° bon / facture</label><input className="input" value={ref} onChange={(e) => setRef(e.target.value)} placeholder="BL-..." /></div>
          </div>
        )}
        <div>
          <label className="label">{type === 'AJUSTEMENT' ? 'Motif de l’ajustement (obligatoire)' : 'Note / affectation'}</label>
          <input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder={type === 'SORTIE_INTERNE' ? 'Ex. Groupe électrogène siège' : type === 'AJUSTEMENT' ? 'Ex. Jaugeage mensuel cuve' : 'Observation…'} />
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="ghost" onClick={onClose}>Annuler</Button>
          <Button disabled={busy || !litres} onClick={enregistrer}>Enregistrer</Button>
        </div>
      </div>
    </Modal>
  );
}

/** Réglages des prix au litre et conditions de livraison (DAF et DRH). */
function TarifsVue({ data, peutEditer, onDone }: { data: Data; peutEditer: boolean; onDone: () => void }) {
  const toast = useToast();
  const [carbs, setCarbs] = useState<Carburant[]>(() => structuredClone(data.carburants));
  const [p, setP] = useState<Param>(() => structuredClone(data.parametres));
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => { setCarbs(structuredClone(data.carburants)); setP(structuredClone(data.parametres)); }, [data]);

  const sauverCarb = async (c: Carburant) => {
    setBusy(c.code);
    try { await api(`/energie/carburants/${c.code}`, { method: 'PUT', body: { nom: c.nom, prix_litre: c.prix_litre, seuil_alerte: c.seuil_alerte, actif: c.actif } }); toast(`Tarif ${c.nom} enregistré`); onDone(); }
    catch (e) { toast((e as Error).message, false); } finally { setBusy(null); }
  };

  const sauverParam = async () => {
    setBusy('param');
    try { await api('/energie/parametres', { method: 'PUT', body: p }); toast('Paramètres de livraison enregistrés'); onDone(); }
    catch (e) { toast((e as Error).message, false); } finally { setBusy(null); }
  };

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <Card>
        <CardTitle icon={<Fuel className="h-4 w-4" />}>Prix au litre et seuils d’alerte</CardTitle>
        <div className="space-y-4">
          {carbs.map((c, i) => (
            <div key={c.code} className="space-y-2.5 rounded-2xl border border-white/10 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <input disabled={!peutEditer} className="input font-semibold" value={c.nom} onChange={(e) => setCarbs(carbs.map((x, j) => (j === i ? { ...x, nom: e.target.value } : x)))} />
                <label className="flex shrink-0 items-center gap-1.5 text-xs text-slate-300">
                  <input type="checkbox" disabled={!peutEditer} checked={c.actif} onChange={(e) => setCarbs(carbs.map((x, j) => (j === i ? { ...x, actif: e.target.checked } : x)))} />Actif
                </label>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="label">Prix / litre (FCFA)</label>
                  <input disabled={!peutEditer} inputMode="numeric" className="input" value={c.prix_litre || ''} onChange={(e) => setCarbs(carbs.map((x, j) => (j === i ? { ...x, prix_litre: Number(e.target.value.replace(/\D/g, '')) || 0 } : x)))} />
                </div>
                <div>
                  <label className="label">Seuil d’alerte (L)</label>
                  <input disabled={!peutEditer} inputMode="numeric" className="input" value={c.seuil_alerte || ''} onChange={(e) => setCarbs(carbs.map((x, j) => (j === i ? { ...x, seuil_alerte: Number(e.target.value.replace(/\D/g, '')) || 0 } : x)))} />
                </div>
              </div>
              {peutEditer && (
                <div className="flex justify-end">
                  <Button variant="secondary" disabled={busy === c.code} onClick={() => sauverCarb(c)}><Save className="h-3.5 w-3.5" />Enregistrer</Button>
                </div>
              )}
            </div>
          ))}
        </div>
      </Card>

      <Card>
        <CardTitle icon={<Truck className="h-4 w-4" />}>Conditions de livraison</CardTitle>
        <div className="space-y-3">
          <div className="grid grid-cols-2 items-end gap-3">
            <div>
              <label className="label">Frais de livraison (FCFA)</label>
              <input disabled={!peutEditer} inputMode="numeric" className="input" value={p.fraisLivraison} onChange={(e) => setP({ ...p, fraisLivraison: Number(e.target.value.replace(/\D/g, '')) || 0 })} />
            </div>
            <div>
              <label className="label">Offerte dès (L · 0 = jamais)</label>
              <input disabled={!peutEditer} inputMode="numeric" className="input" value={p.seuilLivraisonGratuite} onChange={(e) => setP({ ...p, seuilLivraisonGratuite: Number(e.target.value.replace(/\D/g, '')) || 0 })} />
            </div>
          </div>
          <div className="grid grid-cols-2 items-end gap-3">
            <div>
              <label className="label">Min. en ligne (L)</label>
              <input disabled={!peutEditer} inputMode="numeric" className="input" value={p.litresMin} onChange={(e) => setP({ ...p, litresMin: Number(e.target.value.replace(/\D/g, '')) || 1 })} />
            </div>
            <div>
              <label className="label">Max. en ligne (L)</label>
              <input disabled={!peutEditer} inputMode="numeric" className="input" value={p.litresMax} onChange={(e) => setP({ ...p, litresMax: Number(e.target.value.replace(/\D/g, '')) || 1 })} />
            </div>
          </div>
          <div>
            <label className="label">Zone de livraison affichée</label>
            <input disabled={!peutEditer} className="input" value={p.zonesLivraison} onChange={(e) => setP({ ...p, zonesLivraison: e.target.value })} />
          </div>
          <div>
            <label className="label">Délai moyen affiché</label>
            <input disabled={!peutEditer} className="input" value={p.delaiMoyen} onChange={(e) => setP({ ...p, delaiMoyen: e.target.value })} />
          </div>
          {!peutEditer && <p className="text-xs text-slate-500">Seuls le DG Finances et le DG RH peuvent modifier les tarifs et frais de livraison.</p>}
          {peutEditer && (
            <div className="pt-2">
              <Button disabled={busy === 'param'} onClick={sauverParam}><Save className="h-4 w-4" />Enregistrer les conditions</Button>
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}
