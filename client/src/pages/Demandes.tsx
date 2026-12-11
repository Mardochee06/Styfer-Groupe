/**
 * Demandes internes (guide missions RH 3.7) : fiche de demande, analyse RH, avis Finances si la
 * demande a un coût, décision de l'autorité habilitée, notification et archivage. Export de la fiche (.docx).
 */
import clsx from 'clsx';
import { ChevronRight, Download, FilePlus2, Inbox, Lock } from 'lucide-react';
import { useState } from 'react';
import { BrancheBadge, Badge, Button, Card, CardTitle, Empty, Loader, Modal, PageHeader } from '../components/ui';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { BRANCHES, BRANCH_KEYS, fmtDate, fmtFCFA } from '../lib/constants';
import { toDocx, type Bloc as DocBloc } from '../lib/documents';
import { C } from '../lib/theme';
import { useToast } from '../lib/toast';
import { useApi } from '../lib/useApi';

const CATEGORIES: Record<string, string> = { ATTESTATION: 'Attestation / document', MATERIEL: 'Matériel ou équipement', AVANCE: 'Avance sur salaire', HORAIRES: "Changement d'horaires", MUTATION: 'Mutation / affectation', FORMATION: 'Formation', AUTRE: 'Autre demande' };
const FINANCIERES = ['MATERIEL', 'AVANCE', 'FORMATION'];
const ETAPES: [string, string][] = [['SOUMISE', 'Demande'], ['AVIS_DAF', 'Avis'], ['A_DECIDER', 'Décision'], ['DECIDEE', 'Exécution'], ['CLOSE', 'Archivée']];
const rang = (s: string) => ({ SOUMISE: 0, AVIS_DAF: 1, A_DECIDER: 2, ACCORDEE: 3, REFUSEE: 3, CLOSE: 4 } as Record<string, number>)[s];
const LIBELLE: Record<string, string> = { SOUMISE: 'À analyser par la RH', AVIS_DAF: 'Avis Finances attendu', A_DECIDER: 'Décision attendue', ACCORDEE: 'Accordée · à exécuter et notifier', REFUSEE: 'Refusée · à notifier', CLOSE: 'Archivée' };
type D = Record<string, any>;

function Etapes({ statut }: { statut: string }) {
  const i = rang(statut);
  return <div className="flex gap-1">{ETAPES.map(([k], j) => <span key={k} className={clsx('h-1.5 flex-1 rounded-full', j <= i ? (statut === 'REFUSEE' && j === 3 ? 'bg-red-400' : 'bg-accent-400') : 'bg-white/10')} />)}</div>;
}
function Bloc({ titre, children }: { titre: string; children: React.ReactNode }) {
  return <div><div className="mb-1 text-xs font-semibold uppercase tracking-wider text-slate-500">{titre}</div><div className="whitespace-pre-line text-sm text-slate-200">{children}</div></div>;
}

export default function Demandes() {
  const { user } = useAuth();
  const { data, reload } = useApi<{ today: string; demandes: D[] }>('/demandes');
  const [sel, setSel] = useState<number | null>(null);
  const [nouvelle, setNouvelle] = useState(false);
  const [voirArchives, setVoirArchives] = useState(false);
  if (!data) return <Loader />;
  const enCours = data.demandes.filter((d) => d.statut !== 'CLOSE');
  const archives = data.demandes.filter((d) => d.statut === 'CLOSE');
  const courant = data.demandes.find((d) => d.id === sel);
  const peutSaisir = user?.role !== 'DAF';

  return (
    <div className="space-y-5">
      <PageHeader title="Demandes internes" subtitle="Demande écrite · analyse RH · avis Finances si coût · décision · archivage (guide 3.7)">
        {peutSaisir && <Button onClick={() => setNouvelle(true)}><FilePlus2 className="h-4 w-4" /> Nouvelle demande</Button>}
      </PageHeader>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card delay={0.05}>
          <CardTitle icon={<Inbox className="h-4 w-4" />}>En cours · {enCours.length}</CardTitle>
          {!enCours.length ? <Empty>Aucune demande en cours.</Empty> : <Liste items={enCours} onOpen={setSel} />}
        </Card>
        <Card delay={0.1}>
          <CardTitle icon={<Lock className="h-4 w-4" />}>Archivées · {archives.length}</CardTitle>
          {!archives.length ? <Empty>Aucune demande archivée.</Empty> : <>
            <Liste items={voirArchives ? archives : archives.slice(0, 4)} onOpen={setSel} />
            {archives.length > 4 && <button onClick={() => setVoirArchives(!voirArchives)} className="mt-3 text-sm text-accent-400 hover:underline">{voirArchives ? 'Réduire' : `Voir les ${archives.length} demandes archivées`}</button>}
          </>}
        </Card>
      </div>
      {nouvelle && <NouvelleModal onClose={() => setNouvelle(false)} onDone={reload} />}
      {courant && <DemandeModal d={courant} today={data.today} onClose={() => setSel(null)} reload={reload} />}
    </div>
  );
}

function Liste({ items, onOpen }: { items: D[]; onOpen: (id: number) => void }) {
  return (
    <div className="space-y-2">
      {items.map((d) => (
        <button key={d.id} onClick={() => onOpen(d.id)} className="w-full rounded-2xl border border-white/10 p-3 text-left transition hover:bg-white/5">
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <div className="text-sm font-semibold text-white">{d.objet}</div>
              <div className="mt-0.5 text-xs text-slate-400">{CATEGORIES[d.categorie]} · {d.demandeur} · {fmtDate(d.date_demande)}</div>
            </div>
            <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <BrancheBadge value={d.service} />
            {d.cout ? <span className="text-xs text-slate-400">{fmtFCFA(Number(d.cout))}</span> : null}
            {d.statut === 'CLOSE' && <Badge color={d.decision === 'ACCORDEE' ? C.green : C.red}>{d.decision === 'ACCORDEE' ? 'Accordée' : 'Refusée'}</Badge>}
          </div>
          <div className="mt-3"><Etapes statut={d.statut} /></div>
          <div className="mt-1.5 text-xs text-slate-500">{d.ref} · {LIBELLE[d.statut]}</div>
        </button>
      ))}
    </div>
  );
}

function NouvelleModal({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const { data: ps } = useApi<any>('/personnes');
  const personnes: any[] = (ps?.personnes ?? ps ?? []).filter((p: any) => p.situation !== 'Sorti');
  const [f, setF] = useState({ service: 'DIRECTION', demandeur: '', personne_id: '', categorie: 'ATTESTATION', objet: '', motif: '', pieces: '', cout: '' });
  const set = (x: Partial<typeof f>) => setF({ ...f, ...x });
  const financiere = FINANCIERES.includes(f.categorie);
  const ok = f.demandeur.trim().length >= 3 && f.objet.trim().length >= 5 && f.motif.trim().length >= 10;
  const envoyer = async () => {
    try {
      const r = await api('/demandes', { method: 'POST', body: { ...f, personne_id: f.personne_id ? Number(f.personne_id) : null, cout: f.cout ? Number(f.cout) : null } });
      toast(`Demande ${r.ref} enregistrée`); onDone(); onClose();
    } catch (e) { toast((e as Error).message, false); }
  };
  return (
    <Modal open onClose={onClose} title="Fiche de demande interne">
      <div className="space-y-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div><label className="label">Service demandeur</label><select className="input" value={f.service} onChange={(e) => set({ service: e.target.value })}>{BRANCH_KEYS.map((k) => <option key={k} value={k}>{BRANCHES[k].label}</option>)}</select></div>
          <div><label className="label">Demandeur</label><input className="input" placeholder="Nom et fonction" value={f.demandeur} onChange={(e) => set({ demandeur: e.target.value })} /></div>
          <div><label className="label">Nature</label><select className="input" value={f.categorie} onChange={(e) => set({ categorie: e.target.value })}>{Object.entries(CATEGORIES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
          <div><label className="label">Personne concernée (facultatif)</label>
            <select className="input" value={f.personne_id} onChange={(e) => set({ personne_id: e.target.value })}>
              <option value="">—</option>{personnes.map((p) => <option key={p.id} value={p.id}>{p.prenom} {p.nom}</option>)}
            </select></div>
        </div>
        <div><label className="label">Objet</label><input className="input" placeholder="Ex. : attestation de travail pour un dossier bancaire" value={f.objet} onChange={(e) => set({ objet: e.target.value })} /></div>
        <div><label className="label">Motif et faits</label><textarea rows={3} className="input" value={f.motif} onChange={(e) => set({ motif: e.target.value })} /></div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div><label className="label">Pièces jointes</label><input className="input" placeholder="Ex. : devis du fournisseur" value={f.pieces} onChange={(e) => set({ pieces: e.target.value })} /></div>
          <div><label className="label">Coût estimé (FCFA){financiere ? '' : ' · facultatif'}</label><input type="number" min={0} className="input" value={f.cout} onChange={(e) => set({ cout: e.target.value })} /></div>
        </div>
        {financiere && <p className="text-xs text-slate-400">Cette demande engage une dépense : elle sera soumise à l'avis du DG Finances & Logistique.</p>}
        <Button className="w-full justify-center" disabled={!ok} onClick={envoyer}>Enregistrer la demande</Button>
      </div>
    </Modal>
  );
}

function DemandeModal({ d, today, onClose, reload }: { d: D; today: string; onClose: () => void; reload: () => void }) {
  const { user } = useAuth();
  const toast = useToast();
  const role = user?.role;
  const [f, setF] = useState<Record<string, any>>({ avis_rh: '', cout: d.cout ?? '', avis: 'FAVORABLE', motif_daf: '', decision: 'ACCORDEE', autorite: 'Direction générale de STYFER GROUPE', motif: '', concertation: '', decide_le: today, execution: '', notifie_le: today });
  const set = (x: Record<string, any>) => setF({ ...f, ...x });
  const agir = async (action: string, body: Record<string, any>, msg: string) => {
    try { await api(`/demandes/${d.id}/${action}`, { method: 'POST', body }); toast(msg); reload(); } catch (e) { toast((e as Error).message, false); }
  };
  const fiche = async () => {
    const blocs: DocBloc[] = [
      { t: 'kv', rows: [['Référence', d.ref], ['Date', fmtDate(d.date_demande)], ['Service demandeur', BRANCHES[d.service as keyof typeof BRANCHES]?.label ?? d.service], ['Demandeur', d.demandeur],
        ['Personne concernée', d.nom ? `${d.prenom} ${d.nom}` : '—'], ['Objet', `${CATEGORIES[d.categorie]} · ${d.objet}`], ['Coût estimé', d.cout ? fmtFCFA(Number(d.cout)) : '—']] },
      { t: 'h', text: 'Motif et faits' }, { t: 'p', text: d.motif },
      { t: 'kv', rows: [['Pièces jointes', d.pieces || '—']] },
      { t: 'h', text: 'Avis RH' }, { t: 'p', text: d.avis_rh ? `${d.avis_rh} (${d.analyse_par}, ${fmtDate(d.analyse_le)})` : '—' },
      { t: 'h', text: 'Avis finances / logistique' }, { t: 'p', text: d.avis_daf ? `${d.avis_daf === 'FAVORABLE' ? 'Favorable' : 'Défavorable'}${d.avis_daf_motif ? ` : ${d.avis_daf_motif}` : ''} (${fmtDate(d.avis_daf_le)})` : 'Non requis' },
      { t: 'h', text: "Décision de l'autorité habilitée" }, { t: 'p', text: d.decision ? `${d.decision === 'ACCORDEE' ? 'Accordée' : 'Refusée'} par ${d.autorite} le ${fmtDate(d.decide_le)}${d.decision_motif ? ` · ${d.decision_motif}` : ''}${d.concertation ? `\nConcertation : ${d.concertation}` : ''}` : '—' },
      { t: 'kv', rows: [['Mise en œuvre', d.execution || '—'], ['Date de notification', fmtDate(d.notifie_le)]] },
    ];
    const blob = await toDocx({ titre: 'FICHE DE DEMANDE INTERNE', sousTitre: 'Guide missions RH 3.7 D', ref: d.ref, date: fmtDate(today), blocs, signatures: ['Demandeur · RH', 'Autorité habilitée'] });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `${d.ref}.docx`; a.click();
  };
  const financiere = FINANCIERES.includes(d.categorie);

  return (
    <Modal open onClose={onClose} title={d.objet} wide>
      <div className="space-y-5">
        <div>
          <div className="mb-2 flex flex-wrap items-center gap-2 text-xs text-slate-400"><span className="font-mono">{d.ref}</span><BrancheBadge value={d.service} /><span>{CATEGORIES[d.categorie]}</span></div>
          <Etapes statut={d.statut} />
          <div className="mt-1 grid grid-cols-5 text-center text-[10px] text-slate-500">{ETAPES.map(([k, l]) => <span key={k}>{l}</span>)}</div>
        </div>
        <Bloc titre={`Demande du ${fmtDate(d.date_demande)} · ${d.demandeur}`}>{d.motif}</Bloc>
        <div className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-3">
          <Bloc titre="Personne concernée">{d.nom ? `${d.prenom} ${d.nom}` : '—'}</Bloc>
          <Bloc titre="Pièces jointes">{d.pieces || '—'}</Bloc>
          <Bloc titre="Coût estimé">{d.cout ? fmtFCFA(Number(d.cout)) : '—'}</Bloc>
        </div>

        {d.statut === 'SOUMISE' && (role === 'DRH' ? (
          <div className="space-y-3 rounded-2xl border border-white/10 p-4">
            <div className="text-sm font-semibold text-white">Analyse RH</div>
            <p className="text-xs text-slate-400">Vérifier le dossier, les règles internes, les pièces et les conséquences RH.{financiere ? ' Cette demande engage une dépense : elle partira pour avis Finances.' : ' Si elle a un coût, elle partira pour avis Finances.'}</p>
            <textarea rows={3} className="input" placeholder="Avis RH" value={f.avis_rh} onChange={(e) => set({ avis_rh: e.target.value })} />
            <div><label className="label">Coût retenu (FCFA)</label><input type="number" min={0} className="input" value={f.cout} onChange={(e) => set({ cout: e.target.value })} /></div>
            <Button disabled={f.avis_rh.trim().length < 10} onClick={() => agir('analyser', { avis_rh: f.avis_rh, cout: f.cout === '' ? null : Number(f.cout) }, 'Analyse enregistrée')}>Enregistrer l'analyse</Button>
          </div>
        ) : <p className="text-sm text-slate-400">En attente de l'analyse de la Direction RH.</p>)}

        {d.avis_rh && <Bloc titre={`Avis RH · ${d.analyse_par} · ${fmtDate(d.analyse_le)}`}>{d.avis_rh}</Bloc>}

        {d.statut === 'AVIS_DAF' && (role === 'DAF' ? (
          <div className="space-y-3 rounded-2xl border border-white/10 p-4">
            <div className="text-sm font-semibold text-white">Avis finances / logistique</div>
            <div className="grid grid-cols-2 gap-2">
              {(['FAVORABLE', 'DEFAVORABLE'] as const).map((k) => (
                <button key={k} onClick={() => set({ avis: k })} className={clsx('rounded-xl border px-3 py-2.5 text-sm font-medium transition', f.avis === k ? 'border-accent-400/50 bg-accent-400/10 text-white' : 'border-white/10 text-slate-400')}>{k === 'FAVORABLE' ? 'Favorable' : 'Défavorable'}</button>
              ))}
            </div>
            <textarea rows={2} className="input" placeholder={f.avis === 'DEFAVORABLE' ? 'Motif (obligatoire)' : 'Observation (facultatif)'} value={f.motif_daf} onChange={(e) => set({ motif_daf: e.target.value })} />
            <Button disabled={f.avis === 'DEFAVORABLE' && !f.motif_daf.trim()} onClick={() => agir('avis', { avis: f.avis, motif: f.motif_daf }, 'Avis rendu')}>Rendre l'avis</Button>
          </div>
        ) : <p className="text-sm text-slate-400">En attente de l'avis du DG Finances & Logistique.</p>)}

        {d.avis_daf && <Bloc titre={`Avis Finances · ${fmtDate(d.avis_daf_le)}`}><span style={{ color: d.avis_daf === 'FAVORABLE' ? C.green : C.red }}>{d.avis_daf === 'FAVORABLE' ? 'Favorable' : 'Défavorable'}</span>{d.avis_daf_motif ? ` · ${d.avis_daf_motif}` : ''}</Bloc>}

        {d.statut === 'A_DECIDER' && (role === 'DRH' ? (
          <div className="space-y-3 rounded-2xl border border-white/10 p-4">
            <div className="text-sm font-semibold text-white">Décision de l'autorité habilitée</div>
            <div className="grid grid-cols-2 gap-2">
              {(['ACCORDEE', 'REFUSEE'] as const).map((k) => (
                <button key={k} onClick={() => set({ decision: k })} className={clsx('rounded-xl border px-3 py-2.5 text-sm font-medium transition', f.decision === k ? 'border-accent-400/50 bg-accent-400/10 text-white' : 'border-white/10 text-slate-400')}>{k === 'ACCORDEE' ? 'Accordée' : 'Refusée'}</button>
              ))}
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div><label className="label">Autorité</label><input className="input" value={f.autorite} onChange={(e) => set({ autorite: e.target.value })} /></div>
              <div><label className="label">Date de la décision</label><input type="date" className="input" min={d.analyse_le} max={today} value={f.decide_le} onChange={(e) => set({ decide_le: e.target.value })} /></div>
            </div>
            <textarea rows={2} className="input" placeholder={f.decision === 'REFUSEE' ? 'Motif du refus (obligatoire)' : 'Conditions ou observations (facultatif)'} value={f.motif} onChange={(e) => set({ motif: e.target.value })} />
            {d.avis_daf === 'DEFAVORABLE' && f.decision === 'ACCORDEE' && (
              <textarea rows={2} className="input" placeholder="Avis Finances défavorable : résultat de la concertation entre les deux directeurs (obligatoire)" value={f.concertation} onChange={(e) => set({ concertation: e.target.value })} />
            )}
            <Button onClick={() => agir('decider', { decision: f.decision, autorite: f.autorite, motif: f.motif, concertation: f.concertation, decide_le: f.decide_le }, 'Décision enregistrée')}>Enregistrer la décision</Button>
          </div>
        ) : <p className="text-sm text-slate-400">En attente de la décision.</p>)}

        {d.decision && <Bloc titre={`Décision · ${fmtDate(d.decide_le)}`}><span style={{ color: d.decision === 'ACCORDEE' ? C.green : C.red }}>{d.decision === 'ACCORDEE' ? 'Accordée' : 'Refusée'}</span> par {d.autorite}{d.decision_motif ? `\n${d.decision_motif}` : ''}{d.concertation ? `\nConcertation : ${d.concertation}` : ''}</Bloc>}

        {['ACCORDEE', 'REFUSEE'].includes(d.statut) && role !== 'DAF' && (
          <div className="space-y-3 rounded-2xl border border-white/10 p-4">
            <div className="text-sm font-semibold text-white">{d.statut === 'ACCORDEE' ? 'Exécution, notification et archivage' : 'Notification et archivage'}</div>
            {d.statut === 'ACCORDEE' && <textarea rows={2} className="input" placeholder="Mise en œuvre : document préparé, matériel remis, personnes informées…" value={f.execution} onChange={(e) => set({ execution: e.target.value })} />}
            <div><label className="label">Notifiée au demandeur le</label><input type="date" className="input" min={d.decide_le} max={today} value={f.notifie_le} onChange={(e) => set({ notifie_le: e.target.value })} /></div>
            <Button disabled={d.statut === 'ACCORDEE' && !f.execution.trim()} onClick={() => agir('cloturer', { execution: f.execution, notifie_le: f.notifie_le }, 'Demande archivée')}>Archiver la demande</Button>
          </div>
        )}
        {d.statut === 'CLOSE' && <Bloc titre={`Archivée · notifiée le ${fmtDate(d.notifie_le)}`}>{d.execution || 'Refus notifié au demandeur.'}</Bloc>}

        <Button variant="secondary" onClick={fiche}><Download className="h-4 w-4" /> Fiche de demande (.docx)</Button>
      </div>
    </Modal>
  );
}
