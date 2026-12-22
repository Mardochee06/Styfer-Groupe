/**
 * Espace du personnel STYFER (rôle EMPLOYE) : chaque collaborateur consulte sa fiche, ses présences, ses congés,
 * ses formations et entretiens, et fait ses démarches (congé, demande interne, prise de connaissance, correction de fiche).
 */
import clsx from 'clsx';
import { BookOpenCheck, Briefcase, Camera, CalendarDays, CheckCircle2, ClipboardCheck, FileText, Inbox, MessageSquareText, NotebookPen, Paperclip, Plus, Send, Trash2, TriangleAlert, UserRoundX } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Avatar, Badge, BrancheBadge, Button, Card, CardTitle, Empty, Loader, Modal, PageHeader } from '../components/ui';
import { api, apiBlob, apiUpload } from '../lib/api';
import { PRESENCE, fmtDate, fmtFCFA } from '../lib/constants';
import { photoDepuisFichier } from '../lib/photo';
import { C } from '../lib/theme';
import { useToast } from '../lib/toast';
import { useApi } from '../lib/useApi';

type R = Record<string, any>;
type Data = { today: string; personne: R; pieces: { libelle: string; recu: boolean }[]; presences: R[]; absences: R[]; demandes: R[]; formations: R[]; entretiens: R[]; mouvements: R[]; documents: R[]; echeances: R[]; congesPris: number };
export type VuePerso = 'accueil' | 'presences' | 'rapports' | 'conges' | 'demandes' | 'parcours' | 'fiche';
const ABS: Record<string, [string, () => string]> = {
  SOUMISE: ['Envoyée', () => C.amber], ANALYSE_RH: ['En étude RH', () => C.accent], AVIS_DAF: ['Avis Finances', () => C.accent], AVIS_FAVORABLE: ['En décision', () => C.accent],
  AVIS_DEFAVORABLE: ['En décision', () => C.accent], VALIDEE: ['Acceptée', () => C.green], REFUSEE: ['Refusée', () => C.red],
};
const DEM: Record<string, [string, () => string]> = {
  SOUMISE: ['Envoyée', () => C.amber], AVIS_DAF: ['Avis Finances', () => C.accent], A_DECIDER: ['En décision', () => C.accent], ACCORDEE: ['Accordée', () => C.green], REFUSEE: ['Refusée', () => C.red], CLOSE: ['Clôturée', () => C.slate],
};
const CATS: Record<string, string> = { ATTESTATION: 'Attestation / document', MATERIEL: 'Matériel ou équipement', AVANCE: 'Avance sur salaire', HORAIRES: "Changement d'horaires", MUTATION: 'Mutation / affectation', FORMATION: 'Formation', AUTRE: 'Autre demande' };
const TYPE_ENT: Record<string, string> = { PERIODIQUE: 'Entretien périodique', FIN_ESSAI: "Fin de période d'essai", AVANT_RENOUVELLEMENT: 'Avant renouvellement' };
const TITRES: Record<VuePerso, [string, string]> = {
  accueil: ['Mon espace', 'Vos informations et vos démarches STYFER'], presences: ['Mes présences', 'Pointage des deux derniers mois'],
  rapports: ['Rapports journaliers', 'Votre compte rendu de fin de journée'],
  conges: ['Congés et absences', 'Vos demandes et leur suivi'], demandes: ['Mes demandes', 'Attestations, matériel, avances, formations…'],
  parcours: ['Mon parcours', 'Formations, entretiens et évolution'], fiche: ['Ma fiche', 'Informations de votre dossier du personnel'],
};

export default function EspacePersonnel({ vue }: { vue: VuePerso }) {
  const { data, error, reload } = useApi<Data>('/moi');
  const [conge, setConge] = useState(false);
  const [demande, setDemande] = useState(false);
  if (error) return <div className="glass mx-auto mt-10 max-w-md !p-6 text-center text-sm text-slate-300"><TriangleAlert className="mx-auto mb-2 h-6 w-6" style={{ color: C.amber }} />{error}</div>;
  if (!data) return <Loader />;
  const [titre, sous] = TITRES[vue];
  const action = vue === 'conges' ? <Button onClick={() => setConge(true)}><Plus className="h-4 w-4" />Demander un congé</Button>
    : vue === 'demandes' ? <Button onClick={() => setDemande(true)}><Plus className="h-4 w-4" />Nouvelle demande</Button> : null;
  return (
    <div>
      <PageHeader title={titre} subtitle={sous}>{action}</PageHeader>
      {vue === 'accueil' && <Accueil d={data} reload={reload} conge={() => setConge(true)} demande={() => setDemande(true)} />}
      {vue === 'presences' && <Presences d={data} />}
      {vue === 'rapports' && <RapportsPerso today={data.today} />}
      {vue === 'conges' && <Conges d={data} />}
      {vue === 'demandes' && <Demandes d={data} />}
      {vue === 'parcours' && <Parcours d={data} reload={reload} />}
      {vue === 'fiche' && <Fiche d={data} reload={reload} />}
      {conge && <CongeModal today={data.today} onClose={() => setConge(false)} onDone={() => { setConge(false); reload(); }} />}
      {demande && <DemandeModal onClose={() => setDemande(false)} onDone={() => { setDemande(false); reload(); }} />}
    </div>
  );
}

function Tuile({ to, icon: I, label, valeur, sous, alerte }: { to: string; icon: typeof Inbox; label: string; valeur: ReactNode; sous?: string; alerte?: boolean }) {
  return (
    <Link to={to} className="glass block !p-4 transition hover:bg-white/[.04]">
      <div className="flex items-center gap-2 text-xs text-slate-400"><I className="h-4 w-4" style={{ color: alerte ? C.amber : C.accent }} />{label}</div>
      <div className="mt-1 font-display text-2xl font-bold text-white">{valeur}</div>
      {sous && <div className="truncate text-xs text-slate-500">{sous}</div>}
    </Link>
  );
}

function Accueil({ d, reload, conge, demande }: { d: Data; reload: () => void; conge: () => void; demande: () => void }) {
  const p = d.personne;
  const p30 = d.presences.filter((x) => Date.parse(x.jour) > Date.parse(d.today) - 30 * 86400000);
  const attendus = p30.filter((x) => x.statut !== 'CONGE').length;
  const taux = attendus ? Math.round((1000 * p30.filter((x) => ['PRESENT', 'RETARD'].includes(x.statut)).length) / attendus) / 10 : null;
  const aSigner = d.entretiens.filter((e) => e.statut === 'REALISE');
  const manquantes = d.pieces.filter((x) => !x.recu);
  const enCours = d.absences.filter((a) => !['VALIDEE', 'REFUSEE'].includes(a.statut)).length + d.demandes.filter((x) => ['SOUMISE', 'AVIS_DAF', 'A_DECIDER'].includes(x.statut)).length;
  return (
    <div className="space-y-4">
      <div className="hero-gradient relative overflow-hidden rounded-[26px] p-5 md:p-6">
        <div className="flex items-center gap-4">
          <Avatar prenom={p.prenom} nom={p.nom} brancheKey={p.branche} size={64} photo={p.photo} />
          <div className="min-w-0">
            <div className="text-xs uppercase tracking-[0.2em] opacity-80">Bonjour</div>
            <div className="truncate font-display text-2xl font-bold">{p.prenom} {p.nom}</div>
            <div className="truncate text-sm opacity-85">{p.fonction}</div>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <button onClick={conge} className="hero-btn inline-flex items-center gap-2 rounded-full px-4 py-2.5 text-sm font-semibold transition"><CalendarDays className="h-4 w-4" />Demander un congé</button>
          <button onClick={demande} className="hero-btn-ghost inline-flex items-center gap-2 rounded-full px-4 py-2.5 text-sm font-semibold transition"><Inbox className="h-4 w-4" />Faire une demande</button>
        </div>
      </div>

      {(aSigner.length > 0 || manquantes.length > 0) && (
        <Card>
          <CardTitle icon={<TriangleAlert className="h-4 w-4" />}>À faire</CardTitle>
          <ul className="space-y-2 text-sm">
            {aSigner.map((e) => <li key={e.id}><Link to="/parcours" className="flex items-center justify-between gap-2 text-slate-300 hover:text-white"><span>Lire et signer le compte rendu de votre entretien du {fmtDate(e.date_entretien)}</span><span className="shrink-0" style={{ color: C.amber }}>→</span></Link></li>)}
            {manquantes.length > 0 && <li><Link to="/fiche" className="flex items-center justify-between gap-2 text-slate-300 hover:text-white"><span>{manquantes.length} pièce{manquantes.length > 1 ? 's' : ''} à remettre à la RH pour compléter votre dossier</span><span className="shrink-0" style={{ color: C.amber }}>→</span></Link></li>}
          </ul>
        </Card>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tuile to="/presences" icon={ClipboardCheck} label="Présence 30 jours" valeur={taux != null ? `${taux.toLocaleString('fr-FR')} %` : '—'} sous={`${p30.filter((x) => x.statut === 'RETARD').length} retard(s)`} />
        <Tuile to="/conges" icon={CalendarDays} label={`Congés pris en ${d.today.slice(0, 4)}`} valeur={`${d.congesPris} j`} sous="congés acceptés" />
        <Tuile to="/demandes" icon={Inbox} label="Démarches en cours" valeur={enCours} sous="congés et demandes" />
        <Tuile to="/parcours" icon={BookOpenCheck} label="Formations suivies" valeur={d.formations.filter((f) => f.present).length} sous={`${d.entretiens.length} entretien(s)`} alerte={aSigner.length > 0} />
      </div>

      {d.echeances.length > 0 && (
        <Card>
          <CardTitle icon={<CalendarDays className="h-4 w-4" />}>Prochaines dates</CardTitle>
          <ul className="space-y-1.5 text-sm">{d.echeances.map((e, i) => <li key={i} className="flex justify-between gap-3 text-slate-300"><span>{e.nature}</span><span className="shrink-0 text-white">{fmtDate(e.date_prevue)}</span></li>)}</ul>
        </Card>
      )}
      <PhotoBloc p={p} reload={reload} />
    </div>
  );
}

function PhotoBloc({ p, reload }: { p: R; reload: () => void }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const envoyer = async (f?: File) => {
    if (!f) return; setBusy(true);
    try { await api('/moi/photo', { method: 'PUT', body: await photoDepuisFichier(f) }); toast('Photo enregistrée'); reload(); }
    catch (e) { toast((e as Error).message, false); } finally { setBusy(false); }
  };
  return (
    <label className={clsx('glass flex cursor-pointer items-center gap-3 !p-4 transition hover:bg-white/[.04]', busy && 'animate-pulse')}>
      <Camera className="h-5 w-5 text-accent-400" />
      <div className="flex-1"><div className="text-sm font-medium text-white">{p.photo ? 'Changer ma photo' : 'Ajouter ma photo'}</div><div className="text-xs text-slate-400">Elle apparaît sur votre fiche du personnel.</div></div>
      <input type="file" accept="image/*" className="hidden" disabled={busy} onChange={(e) => envoyer(e.target.files?.[0])} />
    </label>
  );
}

function Presences({ d }: { d: Data }) {
  if (!d.presences.length) return <Empty>Aucun pointage enregistré.</Empty>;
  const parMois = d.presences.reduce<Record<string, R[]>>((m, x) => { (m[x.jour.slice(0, 7)] ??= []).push(x); return m; }, {});
  return (
    <div className="space-y-4">
      {Object.entries(parMois).map(([mois, l]) => (
        <Card key={mois}>
          <CardTitle icon={<ClipboardCheck className="h-4 w-4" />}>{new Date(`${mois}-01T00:00:00`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })}</CardTitle>
          <div className="mb-3 flex flex-wrap gap-2">
            {(Object.keys(PRESENCE) as (keyof typeof PRESENCE)[]).map((k) => <span key={k} className="flex items-center gap-1.5 rounded-full border border-white/10 px-3 py-1 text-xs text-slate-300"><span className="h-2 w-2 rounded-full" style={{ background: PRESENCE[k].color }} />{PRESENCE[k].label} · <span className="font-semibold text-white">{l.filter((x) => x.statut === k).length}</span></span>)}
          </div>
          <div className="divide-y divide-white/5 text-sm">
            {l.map((x) => (
              <div key={x.jour} className="flex items-center gap-3 py-2">
                <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: PRESENCE[x.statut as keyof typeof PRESENCE]?.color }} />
                <span className="flex-1 capitalize text-slate-300">{new Date(`${x.jour}T00:00:00`).toLocaleDateString('fr-FR', { weekday: 'short', day: '2-digit', month: '2-digit' })}</span>
                <span className="text-xs text-slate-400">{x.heure_arrivee ? `${x.heure_arrivee.slice(0, 5)}${x.heure_depart ? ` – ${x.heure_depart.slice(0, 5)}` : ''}` : ''}</span>
                <span className="w-16 text-right text-xs text-white">{PRESENCE[x.statut as keyof typeof PRESENCE]?.label}</span>
              </div>
            ))}
          </div>
        </Card>
      ))}
    </div>
  );
}

function Conges({ d }: { d: Data }) {
  if (!d.absences.length) return <Empty>Aucune demande. Utilisez « Demander un congé ».</Empty>;
  return (
    <div className="space-y-3">
      {d.absences.map((a) => (
        <div key={a.id} className="glass !p-4">
          <div className="flex items-start justify-between gap-2">
            <div><div className="font-semibold text-white">{a.type} · {a.jours} jour{a.jours > 1 ? 's' : ''}</div><div className="text-sm text-slate-400">du {fmtDate(a.date_debut)} au {fmtDate(a.date_fin)}</div></div>
            <Badge color={ABS[a.statut]?.[1]() ?? C.slate}>{ABS[a.statut]?.[0] ?? a.statut}</Badge>
          </div>
          {a.motif && <p className="mt-1 text-sm text-slate-400">{a.motif}</p>}
        </div>
      ))}
    </div>
  );
}

function Demandes({ d }: { d: Data }) {
  if (!d.demandes.length) return <Empty>Aucune demande. Utilisez « Nouvelle demande ».</Empty>;
  return (
    <div className="space-y-3">
      {d.demandes.map((x) => (
        <div key={x.id} className="glass !p-4">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0"><div className="font-semibold text-white">{x.objet}</div><div className="text-xs text-slate-400">{CATS[x.categorie]} · {fmtDate(x.date_demande)} · <span className="font-mono">{x.ref}</span></div></div>
            <Badge color={DEM[x.statut]?.[1]() ?? C.slate}>{DEM[x.statut]?.[0] ?? x.statut}</Badge>
          </div>
          {x.decision_motif && <p className="mt-1 text-sm text-slate-400">{x.decision_motif}</p>}
        </div>
      ))}
    </div>
  );
}

function Parcours({ d, reload }: { d: Data; reload: () => void }) {
  const toast = useToast();
  const [lire, setLire] = useState<R | null>(null);
  const [commentaire, setCommentaire] = useState('');
  const signer = async () => {
    try { await api(`/moi/entretiens/${lire!.id}/connaissance`, { method: 'POST', body: { commentaire } }); toast('Prise de connaissance enregistrée'); setLire(null); reload(); }
    catch (e) { toast((e as Error).message, false); }
  };
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <Card>
        <CardTitle icon={<MessageSquareText className="h-4 w-4" />}>Entretiens d'évaluation</CardTitle>
        {d.entretiens.length === 0 ? <Empty>Aucun entretien.</Empty> : (
          <div className="space-y-2">
            {d.entretiens.map((e) => (
              <div key={e.id} className="rounded-2xl border border-white/10 p-3">
                <div className="flex items-start justify-between gap-2 text-sm">
                  <div><div className="font-medium text-white">{TYPE_ENT[e.type]} · {e.periode}</div><div className="text-xs text-slate-400">{fmtDate(e.date_entretien)} avec {e.evaluateur}</div></div>
                  <Badge color={e.statut === 'REALISE' ? C.amber : e.statut === 'PLANIFIE' ? C.accent : C.green}>{e.statut === 'PLANIFIE' ? 'Prévu' : e.statut === 'REALISE' ? 'À signer' : 'Signé'}</Badge>
                </div>
                {e.statut !== 'PLANIFIE' && <button onClick={() => { setLire(e); setCommentaire(''); }} className="mt-2 text-sm text-accent-400 hover:underline">{e.statut === 'REALISE' ? 'Lire et signer le compte rendu' : 'Relire le compte rendu'}</button>}
              </div>
            ))}
          </div>
        )}
      </Card>
      <Card>
        <CardTitle icon={<BookOpenCheck className="h-4 w-4" />}>Formations</CardTitle>
        {d.formations.length === 0 ? <Empty>Aucune formation.</Empty> : (
          <ul className="divide-y divide-white/5 text-sm">
            {d.formations.map((f, i) => <li key={i} className="flex items-start justify-between gap-2 py-2"><div><div className="text-white">{f.intitule}</div><div className="text-xs text-slate-400">{fmtDate(f.date_debut)}{f.duree ? ` · ${f.duree}` : ''}</div></div>
              <span className="shrink-0 text-xs text-slate-400">{f.present === false ? 'Absent' : f.objectifs === 'OUI' ? 'Objectifs atteints' : f.objectifs === 'PARTIEL' ? 'Partiellement atteints' : f.statut === 'REALISEE' ? 'Suivie' : 'Prévue'}</span></li>)}
          </ul>
        )}
      </Card>
      <Card>
        <CardTitle icon={<Briefcase className="h-4 w-4" />}>Évolution</CardTitle>
        <ul className="space-y-2 text-sm">
          <li className="flex gap-3"><span className="w-24 shrink-0 text-slate-400">{fmtDate(d.personne.date_entree)}</span><span className="text-white">Entrée chez STYFER GROUPE</span></li>
          {d.mouvements.map((m, i) => <li key={i} className="flex gap-3"><span className="w-24 shrink-0 text-slate-400">{fmtDate(m.date)}</span><span className="text-slate-300">{[m.ancienne, m.nouvelle].filter(Boolean).join(' → ')}</span></li>)}
        </ul>
      </Card>
      <Card>
        <CardTitle icon={<FileText className="h-4 w-4" />}>Documents établis</CardTitle>
        {d.documents.length === 0 ? <Empty>Aucun document.</Empty> : <ul className="space-y-1.5 text-sm">{d.documents.map((x) => <li key={x.ref} className="flex justify-between gap-2"><span className="font-mono text-xs text-slate-300">{x.ref}</span><span className="text-xs text-slate-400">{new Date(x.created_at).toLocaleDateString('fr-FR')}</span></li>)}</ul>}
        <p className="mt-2 text-xs text-slate-500">Les originaux signés vous sont remis par la RH ; pour un nouveau document (attestation…), faites une demande.</p>
      </Card>
      {lire && (
        <Modal open onClose={() => setLire(null)} title={`Compte rendu · ${fmtDate(lire.date_entretien)}`}>
          <div className="space-y-3 text-sm">
            {[['Réussites', lire.reussites], ['Difficultés', lire.difficultes], ['Besoins de formation', lire.besoins_formation], ['Objectifs', lire.objectifs]].filter(([, v]) => v).map(([k, v]) => (
              <div key={k}><div className="text-xs font-semibold uppercase tracking-wider text-slate-500">{k}</div><p className="whitespace-pre-line text-slate-300">{v}</p></div>
            ))}
            {lire.prochain_point && <p className="text-slate-400">Prochain point : {fmtDate(lire.prochain_point)}</p>}
            {lire.statut === 'REALISE' ? (
              <div className="space-y-2 border-t border-white/10 pt-3">
                <label className="label">Votre commentaire (facultatif)</label>
                <textarea rows={3} className="input" value={commentaire} onChange={(e) => setCommentaire(e.target.value)} />
                <p className="text-xs text-slate-500">Signer atteste que vous avez pris connaissance du compte rendu ; cela ne vaut pas accord.</p>
                <Button onClick={signer}><CheckCircle2 className="h-4 w-4" />J'ai pris connaissance</Button>
              </div>
            ) : <p className="border-t border-white/10 pt-3 text-xs text-slate-500">Pris connaissance le {fmtDate(lire.connaissance_le)}{lire.commentaire_collab ? ` · votre commentaire : ${lire.commentaire_collab}` : ''}</p>}
          </div>
        </Modal>
      )}
    </div>
  );
}

function Fiche({ d, reload }: { d: Data; reload: () => void }) {
  const toast = useToast();
  const p = d.personne;
  const [corr, setCorr] = useState(false);
  const [texte, setTexte] = useState('');
  const envoyer = async () => {
    try { await api('/moi/correction', { method: 'POST', body: { texte } }); toast('Transmis à la RH'); setCorr(false); setTexte(''); reload(); } catch (e) { toast((e as Error).message, false); }
  };
  const lignes: [string, ReactNode][] = [['Référence', <span className="font-mono">{p.ref}</span>], ['Fonction', p.fonction], ['Branche', <BrancheBadge value={p.branche} />], ['Statut', `${p.statut} · ${p.type_contrat}`],
    ['Entrée', fmtDate(p.date_entree)], ...(p.date_fin ? [['Fin prévue', fmtDate(p.date_fin)]] as [string, ReactNode][] : []), ['Responsable', p.responsable ?? '—'],
    [p.statut === 'Stagiaire' ? 'Gratification' : 'Salaire brut', fmtFCFA(p.salaire)], ['Téléphone', p.telephone ?? '—'], ['E-mail', p.email ?? '—'], ['Adresse', p.adresse ?? '—'], ['Date de naissance', fmtDate(p.date_naissance)]];
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <Card>
        <CardTitle icon={<UserRoundX className="h-4 w-4" />}>Mon dossier</CardTitle>
        <dl className="divide-y divide-white/5 text-sm">{lignes.map(([k, v]) => <div key={k} className="flex justify-between gap-3 py-2"><dt className="text-slate-400">{k}</dt><dd className="text-right text-white">{v}</dd></div>)}</dl>
        <button onClick={() => setCorr(true)} className="mt-3 flex items-center gap-1.5 text-sm text-accent-400 hover:underline"><Send className="h-4 w-4" />Signaler une erreur sur ma fiche</button>
      </Card>
      <Card>
        <CardTitle icon={<ClipboardCheck className="h-4 w-4" />}>Pièces du dossier</CardTitle>
        <ul className="space-y-1.5 text-sm">{d.pieces.map((x) => <li key={x.libelle} className="flex items-center justify-between gap-2"><span className="text-slate-300">{x.libelle}</span>{x.recu ? <CheckCircle2 className="h-4 w-4 shrink-0" style={{ color: C.green }} /> : <span className="shrink-0 text-xs" style={{ color: C.amber }}>à remettre</span>}</li>)}</ul>
        <p className="mt-2 text-xs text-slate-500">Remettez les pièces manquantes en original à la RH.</p>
      </Card>
      {corr && (
        <Modal open onClose={() => setCorr(false)} title="Signaler une erreur">
          <div className="space-y-3">
            <textarea rows={4} className="input" value={texte} onChange={(e) => setTexte(e.target.value)} placeholder="Ex. mon numéro de téléphone a changé : +242 06 …" />
            <p className="text-xs text-slate-500">La RH vérifie et corrige votre fiche ; vous suivez la demande dans « Mes demandes ».</p>
            <Button onClick={envoyer}><Send className="h-4 w-4" />Envoyer à la RH</Button>
          </div>
        </Modal>
      )}
    </div>
  );
}

function CongeModal({ today, onClose, onDone }: { today: string; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [f, setF] = useState({ type: 'Congé', date_debut: today, date_fin: today, motif: '' });
  const [busy, setBusy] = useState(false);
  const jours = f.date_fin >= f.date_debut ? Math.round((Date.parse(f.date_fin) - Date.parse(f.date_debut)) / 86400000) + 1 : 0;
  const go = async () => {
    setBusy(true);
    try { await api('/moi/absences', { method: 'POST', body: f }); toast('Demande envoyée à la RH'); onDone(); } catch (e) { toast((e as Error).message, false); } finally { setBusy(false); }
  };
  return (
    <Modal open onClose={onClose} title="Demander un congé ou une absence">
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-2">{['Congé', 'Absence justifiée', 'Maladie', 'Autorisation'].map((t) => <button key={t} onClick={() => setF({ ...f, type: t })} className={clsx('rounded-xl border px-3 py-2.5 text-sm transition', f.type === t ? 'border-accent-400/50 bg-accent-400/10 text-white' : 'border-white/10 text-slate-400')}>{t}</button>)}</div>
        <div className="grid grid-cols-2 gap-3">
          <div><label className="label">Du</label><input type="date" className="input" value={f.date_debut} onChange={(e) => setF({ ...f, date_debut: e.target.value, date_fin: e.target.value > f.date_fin ? e.target.value : f.date_fin })} /></div>
          <div><label className="label">Au</label><input type="date" className="input" min={f.date_debut} value={f.date_fin} onChange={(e) => setF({ ...f, date_fin: e.target.value })} /></div>
        </div>
        <p className="text-sm text-slate-400">{jours} jour{jours > 1 ? 's' : ''}</p>
        <div><label className="label">Motif</label><textarea rows={2} className="input" value={f.motif} onChange={(e) => setF({ ...f, motif: e.target.value })} placeholder="Ex. congé annuel, rendez-vous médical…" /></div>
        <p className="text-xs text-slate-500">La demande suit le circuit habituel : étude par la RH, avis Finances si nécessaire, puis décision. Pour une maladie, remettez le certificat à la RH.</p>
        <Button disabled={busy} onClick={go}><Send className="h-4 w-4" />Envoyer la demande</Button>
      </div>
    </Modal>
  );
}

function DemandeModal({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [f, setF] = useState({ categorie: 'ATTESTATION', objet: '', motif: '' });
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    try { const r = await api<{ ref: string }>('/moi/demandes', { method: 'POST', body: f }); toast(`Demande ${r.ref} envoyée`); onDone(); } catch (e) { toast((e as Error).message, false); } finally { setBusy(false); }
  };
  return (
    <Modal open onClose={onClose} title="Nouvelle demande">
      <div className="space-y-3">
        <div><label className="label">Type de demande</label><select className="input" value={f.categorie} onChange={(e) => setF({ ...f, categorie: e.target.value })}>{Object.entries(CATS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
        <div><label className="label">Objet</label><input className="input" value={f.objet} onChange={(e) => setF({ ...f, objet: e.target.value })} placeholder="Ex. attestation de travail pour la banque" /></div>
        <div><label className="label">Explications</label><textarea rows={4} className="input" value={f.motif} onChange={(e) => setF({ ...f, motif: e.target.value })} /></div>
        <Button disabled={busy} onClick={go}><Send className="h-4 w-4" />Envoyer</Button>
      </div>
    </Modal>
  );
}

const RAP_ST: Record<string, [string, () => string]> = {
  SOUMIS: ['Soumis', () => C.amber],
  A_COMPLETER: ['À compléter', () => C.red],
  VISE: ['Visé', () => C.green],
};

function RapportsPerso({ today }: { today: string }) {
  const toast = useToast();
  const { data, reload } = useApi<{ today: string; rapports: R[] }>('/moi/rapports');
  const [jour, setJour] = useState(today);
  const [activites, setActivites] = useState('');
  const [difficultes, setDifficultes] = useState('');
  const [priorites, setPriorites] = useState('');
  const [fichier, setFichier] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);

  if (!data) return <Loader />;

  const chargerPourEdition = (r: R) => {
    setJour(r.jour);
    setActivites(r.activites ?? '');
    setDifficultes(r.difficultes ?? '');
    setPriorites(r.priorites_demain ?? '');
    setFichier(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const soumettre = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await api<{ id: number }>('/moi/rapports', {
        method: 'POST',
        body: { jour, activites, difficultes, priorites_demain: priorites },
      });
      if (fichier) {
        await apiUpload(`/moi/rapports/${r.id}/piece`, fichier, fichier.name);
      }
      toast('Rapport journalier envoyé à la direction');
      setActivites('');
      setDifficultes('');
      setPriorites('');
      setFichier(null);
      reload();
    } catch (err) {
      toast((err as Error).message, false);
    } finally {
      setBusy(false);
    }
  };

  const ouvrirPiece = async (id: number) => {
    try {
      const blob = await apiBlob(`/moi/rapports/${id}/piece`);
      window.open(URL.createObjectURL(blob), '_blank', 'noopener');
    } catch (e) { toast((e as Error).message, false); }
  };

  const retirerPiece = async (id: number) => {
    try { await api(`/moi/rapports/${id}/piece`, { method: 'DELETE' }); toast('Pièce retirée'); reload(); }
    catch (e) { toast((e as Error).message, false); }
  };

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.05fr_1fr]">
      <Card>
        <CardTitle icon={<NotebookPen className="h-4 w-4" />}>Envoyer mon rapport de fin de journée</CardTitle>
        <form onSubmit={soumettre} className="space-y-3.5">
          <div>
            <label className="label">Date du rapport</label>
            <input type="date" required max={today} className="input" value={jour} onChange={(e) => setJour(e.target.value)} />
          </div>
          <div>
            <label className="label">Activités réalisées aujourd’hui</label>
            <textarea required rows={4} className="input" value={activites} onChange={(e) => setActivites(e.target.value)} placeholder="Ce que vous avez accompli aujourd’hui…" />
          </div>
          <div>
            <label className="label">Difficultés / points de blocage (facultatif)</label>
            <textarea rows={2} className="input" value={difficultes} onChange={(e) => setDifficultes(e.target.value)} placeholder="Matériel, attente client, besoin d’appui…" />
          </div>
          <div>
            <label className="label">Priorités pour demain (facultatif)</label>
            <textarea rows={2} className="input" value={priorites} onChange={(e) => setPriorites(e.target.value)} placeholder="Ce qui est prévu demain…" />
          </div>
          <div>
            <label className="label">Photo ou justificatif (facultatif · 4 Mo max, PDF ou image)</label>
            <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-white/15 px-3.5 py-2.5 text-xs text-slate-300 transition hover:bg-white/[.03]">
              <Paperclip className="h-4 w-4 text-accent-400" />
              <span className="min-w-0 flex-1 truncate">{fichier ? fichier.name : 'Joindre une photo ou un PDF (facultatif)'}</span>
              <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="hidden" onChange={(e) => setFichier(e.target.files?.[0] ?? null)} />
            </label>
          </div>
          <Button disabled={busy || activites.trim().length < 5}><Send className="h-4 w-4" />{busy ? 'Envoi…' : 'Envoyer mon rapport'}</Button>
        </form>
      </Card>

      <Card>
        <CardTitle icon={<FileText className="h-4 w-4" />}>Mes rapports envoyés</CardTitle>
        {data.rapports.length === 0 ? <Empty>Aucun rapport envoyé pour l’instant.</Empty> : (
          <div className="space-y-3">
            {data.rapports.map((r) => {
              const [lib, col] = RAP_ST[r.statut] ?? [r.statut, () => C.slate];
              return (
                <div key={r.id} className="rounded-2xl border border-white/10 bg-white/[.02] p-3.5 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-white">{fmtDate(r.jour)}</span>
                    <Badge color={col()}>{lib}</Badge>
                  </div>
                  <p className="mt-1.5 whitespace-pre-line text-slate-300">{r.activites}</p>
                  {r.difficultes && <p className="mt-1 text-xs text-slate-400"><strong>Difficultés :</strong> {r.difficultes}</p>}
                  {r.priorites_demain && <p className="mt-1 text-xs text-slate-400"><strong>Demain :</strong> {r.priorites_demain}</p>}
                  {r.has_piece && (
                    <div className="mt-2 flex items-center gap-2 text-xs">
                      <button type="button" onClick={() => ouvrirPiece(r.id)} className="inline-flex items-center gap-1 text-accent-400 hover:underline"><Paperclip className="h-3.5 w-3.5" />{r.piece_nom || 'Pièce jointe'}</button>
                      {r.statut !== 'VISE' && <button type="button" onClick={() => retirerPiece(r.id)} className="text-slate-500 hover:text-white"><Trash2 className="h-3.5 w-3.5" /></button>}
                    </div>
                  )}
                  {r.commentaire_direction && (
                    <div className="mt-2.5 rounded-xl border p-2.5 text-xs" style={{ borderColor: `${r.statut === 'A_COMPLETER' ? C.red : C.green}44` }}>
                      <div className="font-semibold text-white">Retour de {r.vise_par}</div>
                      <p className="mt-0.5 text-slate-300">{r.commentaire_direction}</p>
                    </div>
                  )}
                  {r.statut !== 'VISE' && (
                    <div className="mt-2 flex justify-end">
                      <button type="button" onClick={() => chargerPourEdition(r)} className="text-xs text-accent-400 hover:underline">
                        {r.statut === 'A_COMPLETER' ? 'Compléter et renvoyer' : 'Modifier'}
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}
