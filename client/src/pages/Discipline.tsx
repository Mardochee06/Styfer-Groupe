/**
 * Traitement d'une difficulté ou d'un manquement (guide missions RH 3.9 C) :
 * faits → demande d'explication → examen (vérifications, avis RH) → transmission à l'autorité
 * compétente → décision → notification. Dossier confidentiel, réservé à la Direction RH.
 */
import clsx from 'clsx';
import { motion } from 'motion/react';
import { ChevronRight, FilePen, Lock, Scale, ShieldAlert } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Avatar, Badge, Button, Card, CardTitle, Empty, Loader, Modal, PageHeader } from '../components/ui';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { fmtDate } from '../lib/constants';
import { C } from '../lib/theme';
import { useToast } from '../lib/toast';
import { useApi } from '../lib/useApi';

export const NATURES: Record<string, string> = { RETARDS: 'Retards répétés', ABSENCE: 'Absence injustifiée', COMPORTEMENT: 'Comportement', NEGLIGENCE: 'Négligence professionnelle', SECURITE: 'Manquement à la sécurité', AUTRE: 'Autre manquement' };
const VERIFS: [string, string][] = [
  ['reglement', 'Règlement intérieur consulté'], ['contrat', 'Contrat et fiche de poste vérifiés'], ['procedures', 'Procédures internes et droit applicable vérifiés'],
  ['antecedents', 'Antécédents et contexte examinés'], ['proportionnalite', 'Proportionnalité de la suite envisagée appréciée'],
];
export const DECISIONS: Record<string, string> = { SANS_SUITE: 'Classement sans suite', RAPPEL: "Rappel à l'ordre", AVERTISSEMENT: 'Avertissement', BLAME: 'Blâme', MISE_A_PIED: 'Mise à pied', LICENCIEMENT: 'Licenciement' };
const MODES: Record<string, string> = { MAIN_PROPRE: 'Remise en main propre contre décharge', LETTRE_RECOMMANDEE: 'Lettre recommandée', HUISSIER: 'Par huissier' };
const ETAPES: [string, string][] = [['OUVERTE', 'Faits'], ['EXPLICATIONS', 'Explications'], ['EXAMEN', 'Examen'], ['TRANSMISE', 'Transmis'], ['DECIDEE', 'Décision'], ['CLOSE', 'Notifiée']];
const PROCHAINE: Record<string, string> = { OUVERTE: "Demander des explications", EXPLICATIONS: 'Explications attendues', EXAMEN: 'Vérifier et transmettre', TRANSMISE: "Décision de l'autorité attendue", DECIDEE: 'Notifier la décision', CLOSE: 'Classé' };
const plus = (d: string, n: number) => new Date(Date.parse(d) + n * 86400000).toISOString().slice(0, 10);

type Proc = Record<string, any>;

function Etapes({ statut }: { statut: string }) {
  const i = ETAPES.findIndex((e) => e[0] === statut);
  return (
    <div className="flex items-center gap-1">
      {ETAPES.map(([k], j) => <span key={k} className={clsx('h-1.5 flex-1 rounded-full', j <= i ? 'bg-accent-400' : 'bg-white/10')} />)}
    </div>
  );
}

const courrier = (d: Proc, type: 'demande' | 'decision') => {
  const faits = `le ${fmtDate(d.date_faits)}${d.lieu ? ` (${d.lieu})` : ''} : ${d.faits}`;
  const objet = type === 'demande' ? "Demande d'explication" : `Notification de décision : ${DECISIONS[d.decision]?.toLowerCase()}`;
  const corps = type === 'demande'
    ? `Les faits suivants ont été constatés ${faits}\nAvant toute appréciation, nous vous invitons à nous communiquer par écrit vos explications au plus tard le ${fmtDate(d.date_limite)}.\nVous pouvez vous faire assister et produire tout élément utile à votre défense.`
    : `À la suite des faits constatés ${faits}\nAprès avoir recueilli ${d.sans_reponse ? 'votre position (aucune réponse ne nous est parvenue dans le délai imparti)' : 'vos explications'} et examiné le dossier, ${d.autorite} a décidé le ${fmtDate(d.decide_le)} : ${DECISIONS[d.decision]?.toLowerCase()}${d.decision === 'MISE_A_PIED' ? ` de ${d.jours_mise_a_pied} jour(s)` : ''}.\nMotifs : ${d.motifs_decision}\nUne copie de la présente est classée à votre dossier confidentiel.`;
  return `/documents?modele=CR&personne=${d.personne_id}&objet=${encodeURIComponent(objet)}&corps=${encodeURIComponent(corps)}`;
};

export default function Discipline() {
  const { user } = useAuth();
  const { data, reload } = useApi<{ today: string; procedures: Proc[] }>('/discipline');
  const [sel, setSel] = useState<number | null>(null);
  if (user?.role !== 'DRH') return <Card><Empty>Dossiers confidentiels : consultation réservée à la Direction RH.</Empty></Card>;
  if (!data) return <Loader />;
  const enCours = data.procedures.filter((d) => d.statut !== 'CLOSE');
  const clos = data.procedures.filter((d) => d.statut === 'CLOSE');
  const courant = data.procedures.find((d) => d.id === sel);

  return (
    <div className="space-y-5">
      <PageHeader title="Discipline" subtitle="Traitement d'un manquement · faits, explications, autorité compétente (guide 3.9 C)" />
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="flex gap-3 rounded-2xl border border-white/10 p-4 text-sm text-slate-300">
        <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0" style={{ color: C.accent }} />
        <p>Aucune sanction automatique : chaque situation est examinée individuellement. La Direction RH instruit le dossier et le transmet ; elle ne prononce pas la sanction sans pouvoir. Pour ouvrir un dossier, passez par la fiche de la personne.</p>
      </motion.div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card delay={0.05}>
          <CardTitle icon={<Scale className="h-4 w-4" />}>En cours · {enCours.length}</CardTitle>
          {!enCours.length ? <Empty>Aucun dossier en cours.</Empty> : <Liste items={enCours} today={data.today} onOpen={setSel} />}
        </Card>
        <Card delay={0.1}>
          <CardTitle icon={<Lock className="h-4 w-4" />}>Classés · {clos.length}</CardTitle>
          {!clos.length ? <Empty>Aucun dossier classé.</Empty> : <Liste items={clos} today={data.today} onOpen={setSel} />}
        </Card>
      </div>
      {courant && <DossierModal d={courant} today={data.today} onClose={() => setSel(null)} reload={reload} />}
    </div>
  );
}

export function Liste({ items, today, onOpen, sansNom }: { items: Proc[]; today: string; onOpen: (id: number) => void; sansNom?: boolean }) {
  return (
    <div className="space-y-2">
      {items.map((d) => {
        const echu = d.statut === 'EXPLICATIONS' && d.date_limite < today;
        return (
          <button key={d.id} onClick={() => onOpen(d.id)} className="w-full rounded-2xl border border-white/10 p-3 text-left transition hover:bg-white/5">
            <div className="flex items-center gap-3">
              {!sansNom && <Avatar prenom={d.prenom} nom={d.nom} brancheKey={d.branche} size={36} />}
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold text-white">{sansNom ? NATURES[d.nature] : `${d.prenom} ${d.nom}`}</div>
                <div className="text-xs text-slate-400">{sansNom ? '' : `${NATURES[d.nature]} · `}faits du {fmtDate(d.date_faits)}</div>
              </div>
              {echu ? <Badge color={C.red}>Délai échu</Badge> : null}
              <ChevronRight className="h-4 w-4 shrink-0 text-slate-500" />
            </div>
            <div className="mt-3"><Etapes statut={d.statut} /></div>
            <div className="mt-1.5 text-xs text-slate-500">{d.statut === 'EXPLICATIONS' && !echu ? `Réponse attendue avant le ${fmtDate(d.date_limite)}` : d.statut === 'CLOSE' ? `Classé · ${DECISIONS[d.decision] ?? ''}${d.notifie_le ? ` · notifié le ${fmtDate(d.notifie_le)}` : ''}` : PROCHAINE[d.statut]}</div>
          </button>
        );
      })}
    </div>
  );
}

function Bloc({ titre, children }: { titre: string; children: React.ReactNode }) {
  return <div><div className="mb-1 text-xs font-semibold uppercase tracking-wider text-slate-500">{titre}</div><div className="whitespace-pre-line text-sm text-slate-200">{children}</div></div>;
}

export function DossierModal({ d, today, onClose, reload }: { d: Proc; today: string; onClose: () => void; reload: () => void }) {
  const toast = useToast();
  const [f, setF] = useState<Record<string, any>>({
    date_limite: plus(today, 3), explications: '', verifications: d.verifications ?? {}, avis_rh: d.avis_rh ?? '', autorite: 'Direction générale de STYFER GROUPE',
    decision: 'AVERTISSEMENT', jours_mise_a_pied: 3, motifs_decision: '', decide_le: today, notifie_le: today, mode_notification: 'MAIN_PROPRE',
  });
  const set = (x: Record<string, any>) => setF({ ...f, ...x });
  const agir = async (action: string, body: Record<string, any>, msg: string) => {
    try { await api(`/discipline/${d.id}/${action}`, { method: 'POST', body }); toast(msg); reload(); } catch (e) { toast((e as Error).message, false); }
  };
  const echu = d.date_limite && d.date_limite < today;

  return (
    <Modal open onClose={onClose} title={`${d.prenom} ${d.nom}`} wide>
      <div className="space-y-5">
        <div>
          <div className="mb-2 flex flex-wrap items-center gap-2 text-xs text-slate-400"><Badge color={C.amber}>{NATURES[d.nature]}</Badge><span>{d.fonction}</span><Link to={`/personnel/${d.personne_id}`} className="text-accent-400 hover:underline">Dossier</Link></div>
          <Etapes statut={d.statut} />
          <div className="mt-1 grid grid-cols-6 text-center text-[10px] text-slate-500">{ETAPES.map(([k, l]) => <span key={k}>{l}</span>)}</div>
        </div>

        <Bloc titre={`Faits du ${fmtDate(d.date_faits)}${d.lieu ? ` · ${d.lieu}` : ''}`}>{d.faits}</Bloc>
        {d.elements && <Bloc titre="Éléments vérifiables">{d.elements}</Bloc>}
        <p className="text-xs text-slate-500">Signalé par {d.signale_par}</p>

        {d.statut === 'OUVERTE' && (
          <div className="space-y-3 rounded-2xl border border-white/10 p-4">
            <div className="text-sm font-semibold text-white">1. Demander des explications à la personne</div>
            <p className="text-xs text-slate-400">Écouter la personne avant toute appréciation. Laissez-lui un délai raisonnable (2 jours au moins).</p>
            <label className="label">Réponse attendue au plus tard le</label>
            <input type="date" className="input" min={plus(today, 2)} value={f.date_limite} onChange={(e) => set({ date_limite: e.target.value })} />
            <Button onClick={() => agir('demander', { date_limite: f.date_limite }, "Demande d'explication enregistrée")}>Enregistrer la demande</Button>
          </div>
        )}

        {d.demande_le && <Bloc titre="Demande d'explication">Adressée le {fmtDate(d.demande_le)} · réponse attendue avant le {fmtDate(d.date_limite)}</Bloc>}
        {d.statut === 'EXPLICATIONS' && (
          <Link to={courrier(d, 'demande')} className="inline-flex"><Button variant="secondary"><FilePen className="h-4 w-4" /> Préparer le courrier de demande</Button></Link>
        )}

        {d.statut === 'EXPLICATIONS' && (
          <div className="space-y-3 rounded-2xl border border-white/10 p-4">
            <div className="text-sm font-semibold text-white">2. Consigner les explications</div>
            <textarea rows={4} className="input" placeholder="Explications écrites ou orales de la personne, fidèlement résumées" value={f.explications} onChange={(e) => set({ explications: e.target.value })} />
            <div className="flex flex-wrap gap-2">
              <Button disabled={!f.explications.trim()} onClick={() => agir('explications', { explications: f.explications }, 'Explications consignées')}>Enregistrer les explications</Button>
              <Button variant="ghost" disabled={!echu} title={echu ? '' : 'Possible après la date limite'} onClick={() => agir('explications', { sans_reponse: true }, 'Absence de réponse constatée')}>Constater l'absence de réponse</Button>
            </div>
          </div>
        )}

        {d.explications_le && <Bloc titre={`Explications · ${fmtDate(d.explications_le)}`}>{d.sans_reponse ? 'Aucune réponse dans le délai imparti.' : d.explications}</Bloc>}

        {d.statut === 'EXAMEN' && (
          <div className="space-y-3 rounded-2xl border border-white/10 p-4">
            <div className="text-sm font-semibold text-white">3. Vérifier, puis transmettre à l'autorité compétente</div>
            <div className="space-y-1.5">
              {VERIFS.map(([k, l]) => (
                <label key={k} className="flex items-center gap-2 text-sm text-slate-300">
                  <input type="checkbox" className="h-4 w-4 accent-[var(--color-accent-500)]" checked={!!f.verifications[k]} onChange={(e) => set({ verifications: { ...f.verifications, [k]: e.target.checked } })} />{l}
                </label>
              ))}
            </div>
            <textarea rows={4} className="input" placeholder="Avis de la Direction RH : analyse des faits et des explications, suite proposée et justification" value={f.avis_rh} onChange={(e) => set({ avis_rh: e.target.value })} />
            <Button variant="secondary" onClick={() => agir('examen', { verifications: f.verifications, avis_rh: f.avis_rh }, 'Examen enregistré')}>Enregistrer l'examen</Button>
            <div className="border-t border-white/10 pt-3">
              <label className="label">Autorité compétente</label>
              <input className="input" value={f.autorite} onChange={(e) => set({ autorite: e.target.value })} />
              <Button className="mt-2" disabled={VERIFS.some(([k]) => !d.verifications?.[k]) || !d.avis_rh} onClick={() => agir('transmettre', { autorite: f.autorite }, 'Dossier transmis')}>Transmettre le dossier</Button>
              {(VERIFS.some(([k]) => !d.verifications?.[k]) || !d.avis_rh) && <p className="mt-1 text-xs text-slate-500">Enregistrez d'abord toutes les vérifications et l'avis RH.</p>}
            </div>
          </div>
        )}

        {d.avis_rh && d.statut !== 'EXAMEN' && <Bloc titre="Avis de la Direction RH">{d.avis_rh}</Bloc>}
        {d.transmis_le && <Bloc titre="Transmission">À {d.autorite}, le {fmtDate(d.transmis_le)}</Bloc>}

        {d.statut === 'TRANSMISE' && (
          <div className="space-y-3 rounded-2xl border border-white/10 p-4">
            <div className="text-sm font-semibold text-white">4. Consigner la décision de l'autorité</div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div><label className="label">Décision</label>
                <select className="input" value={f.decision} onChange={(e) => set({ decision: e.target.value })}>{Object.entries(DECISIONS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
              <div><label className="label">Date de la décision</label><input type="date" className="input" min={d.transmis_le} max={today} value={f.decide_le} onChange={(e) => set({ decide_le: e.target.value })} /></div>
              {f.decision === 'MISE_A_PIED' && <div><label className="label">Durée (jours)</label><input type="number" min={1} max={30} className="input" value={f.jours_mise_a_pied} onChange={(e) => set({ jours_mise_a_pied: Number(e.target.value) })} /></div>}
            </div>
            <textarea rows={3} className="input" placeholder="Motifs retenus par l'autorité" value={f.motifs_decision} onChange={(e) => set({ motifs_decision: e.target.value })} />
            {f.decision === 'LICENCIEMENT' && <p className="text-xs" style={{ color: C.amber }}>La sortie se prépare ensuite depuis la fiche de la personne (formalités, restitutions, documents de fin).</p>}
            <Button disabled={f.motifs_decision.trim().length < 10} onClick={() => agir('decision', { decision: f.decision, jours_mise_a_pied: f.decision === 'MISE_A_PIED' ? f.jours_mise_a_pied : null, motifs_decision: f.motifs_decision, decide_le: f.decide_le }, 'Décision consignée')}>Consigner la décision</Button>
          </div>
        )}

        {d.decision && <Bloc titre={`Décision · ${fmtDate(d.decide_le)}`}>{DECISIONS[d.decision]}{d.decision === 'MISE_A_PIED' ? ` de ${d.jours_mise_a_pied} jour(s)` : ''}{'\n'}{d.motifs_decision}</Bloc>}

        {d.statut === 'DECIDEE' && (
          <div className="space-y-3 rounded-2xl border border-white/10 p-4">
            <div className="text-sm font-semibold text-white">5. Notifier la décision</div>
            <Link to={courrier(d, 'decision')} className="inline-flex"><Button variant="secondary"><FilePen className="h-4 w-4" /> Préparer le courrier de notification</Button></Link>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div><label className="label">Notifiée le</label><input type="date" className="input" min={d.decide_le} max={today} value={f.notifie_le} onChange={(e) => set({ notifie_le: e.target.value })} /></div>
              <div><label className="label">Mode</label><select className="input" value={f.mode_notification} onChange={(e) => set({ mode_notification: e.target.value })}>{Object.entries(MODES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
            </div>
            <Button onClick={() => agir('notifier', { notifie_le: f.notifie_le, mode_notification: f.mode_notification }, 'Notification enregistrée, dossier classé')}>Enregistrer la notification</Button>
          </div>
        )}
        {d.notifie_le && <Bloc titre="Notification">{MODES[d.mode_notification]}, le {fmtDate(d.notifie_le)} · pièces classées au dossier confidentiel</Bloc>}
      </div>
    </Modal>
  );
}

/** Signalement de faits, depuis la fiche d'une personne (Direction RH ou Secrétariat). */
export function SignalerModal({ personne, today, onClose, onDone }: { personne: { id: number; prenom: string; nom: string }; today: string; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [f, setF] = useState({ nature: 'COMPORTEMENT', date_faits: today, lieu: '', faits: '', elements: '' });
  const envoyer = async () => {
    try { await api('/discipline', { method: 'POST', body: { personne_id: personne.id, ...f } }); toast('Faits signalés à la Direction RH'); onDone(); onClose(); } catch (e) { toast((e as Error).message, false); }
  };
  return (
    <Modal open onClose={onClose} title={`Signaler des faits · ${personne.prenom} ${personne.nom}`}>
      <div className="space-y-3">
        <p className="text-xs text-slate-400">Décrivez des faits précis, datés et vérifiables, sans conclure. Le dossier est confidentiel et instruit par la Direction RH.</p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div><label className="label">Nature</label><select className="input" value={f.nature} onChange={(e) => setF({ ...f, nature: e.target.value })}>{Object.entries(NATURES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
          <div><label className="label">Date des faits</label><input type="date" className="input" max={today} value={f.date_faits} onChange={(e) => setF({ ...f, date_faits: e.target.value })} /></div>
        </div>
        <div><label className="label">Lieu / circonstances</label><input className="input" value={f.lieu} onChange={(e) => setF({ ...f, lieu: e.target.value })} placeholder="Ex. : agence Auto, Poto-Poto" /></div>
        <div><label className="label">Faits constatés</label><textarea rows={4} className="input" value={f.faits} onChange={(e) => setF({ ...f, faits: e.target.value })} placeholder="Qui, quoi, quand, comment : ce qui a été vu ou constaté" /></div>
        <div><label className="label">Éléments vérifiables (facultatif)</label><textarea rows={2} className="input" value={f.elements} onChange={(e) => setF({ ...f, elements: e.target.value })} placeholder="Témoins, fiches de pointage, documents…" /></div>
        <Button className="w-full justify-center" disabled={f.faits.trim().length < 20} onClick={envoyer}>Transmettre à la Direction RH</Button>
      </div>
    </Modal>
  );
}

/** Carte de la fiche personne : dossiers disciplinaires (DRH) et signalement (DRH, Secrétariat). */
export function DisciplineCard({ personne, today, delay }: { personne: { id: number; prenom: string; nom: string; situation: string }; today: string; delay?: number }) {
  const { user } = useAuth();
  const drh = user?.role === 'DRH';
  const { data, reload } = useApi<{ today: string; procedures: Proc[] }>(drh ? `/discipline/personne/${personne.id}` : null);
  const [sel, setSel] = useState<number | null>(null);
  const [signaler, setSignaler] = useState(false);
  if (user?.role === 'DAF' || personne.situation === 'Sorti') return null;
  const procs = drh ? data?.procedures ?? [] : [];
  const courant = procs.find((d) => d.id === sel);
  return (
    <Card delay={delay}>
      <CardTitle icon={<Scale className="h-4 w-4" />}>Discipline</CardTitle>
      {drh && (procs.length ? <Liste items={procs} today={today} onOpen={setSel} sansNom /> : <p className="mb-3 text-sm text-slate-400">Aucun dossier.</p>)}
      {!drh && <p className="mb-3 text-sm text-slate-400">Dossiers confidentiels, instruits par la Direction RH.</p>}
      <Button variant="ghost" className="mt-3" onClick={() => setSignaler(true)}><ShieldAlert className="h-4 w-4" /> Signaler des faits</Button>
      {signaler && <SignalerModal personne={personne} today={today} onClose={() => setSignaler(false)} onDone={reload} />}
      {courant && <DossierModal d={courant} today={today} onClose={() => setSel(null)} reload={reload} />}
    </Card>
  );
}
