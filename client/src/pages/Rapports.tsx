/**
 * Rapports journaliers de fin de journée (côté direction) :
 *  - Suivi par jour et par branche des comptes rendus soumis par le personnel.
 *  - Liste des collaborateurs en attente avec bouton « Relancer » en 1 clic (notification interne).
 *  - Lecture, pièce jointe facultative, commentaire et visa (DRH et Secrétariat / assistant).
 */
import clsx from 'clsx';
import { BellRing, CheckCircle2, Clock, FileCheck2, Paperclip, RotateCcw, Send } from 'lucide-react';
import { useState } from 'react';
import { Avatar, Badge, BrancheBadge, Button, Card, CardTitle, Empty, Loader, Modal, PageHeader } from '../components/ui';
import { api, apiBlob } from '../lib/api';
import { useAuth } from '../lib/auth';
import { BRANCHES, BRANCH_KEYS, fmtDate } from '../lib/constants';
import { C } from '../lib/theme';
import { useToast } from '../lib/toast';
import { useApi } from '../lib/useApi';

type Rapport = {
  id: number; personne_id: number; jour: string; activites: string; difficultes: string | null; priorites_demain: string | null;
  piece_nom: string | null; piece_type: string | null; has_piece: boolean; statut: 'SOUMIS' | 'A_COMPLETER' | 'VISE';
  commentaire_direction: string | null; vise_par: string | null; vise_le: string | null; soumis_le: string;
  ref: string; nom: string; prenom: string; branche: string; fonction: string; photo_mini: string | null; user_id: number | null;
};
type Manquant = { id: number; ref: string; nom: string; prenom: string; branche: string; fonction: string; photo_mini: string | null; user_id: number };
type Data = { today: string; jour: string; rapports: Rapport[]; manquants: Manquant[]; stats: { total: number; a_viser: number; a_completer: number; vises: number; manquants: number } };

const ST: Record<string, [string, () => string]> = {
  SOUMIS: ['À viser', () => C.amber],
  A_COMPLETER: ['À compléter', () => C.red],
  VISE: ['Visé', () => C.green],
};

export default function Rapports() {
  const { user } = useAuth();
  const toast = useToast();
  const [jour, setJour] = useState('');
  const [tous, setTous] = useState(false);
  const [branche, setBranche] = useState('');
  const [sel, setSel] = useState<Rapport | null>(null);
  const [relanceBusy, setRelanceBusy] = useState<number | null>(null);

  const qs = new URLSearchParams();
  if (tous) qs.set('jour', 'TOUS');
  else if (jour) qs.set('jour', jour);
  if (branche) qs.set('branche', branche);
  const { data, reload } = useApi<Data>(`/rapports${qs.toString() ? `?${qs.toString()}` : ''}`);

  if (!data) return <Loader />;
  const peutViser = user?.role === 'DRH' || user?.role === 'SECRETARIAT';
  const jourActif = tous ? data.today : (jour || data.today);

  const relancer = async (m: Manquant) => {
    setRelanceBusy(m.id);
    try {
      await api('/rapports/relancer', { method: 'POST', body: { personne_id: m.id, jour: jourActif } });
      toast(`Relance envoyée à ${m.prenom} ${m.nom}`);
    } catch (e) {
      toast((e as Error).message, false);
    } finally {
      setRelanceBusy(null);
    }
  };

  const ouvrirPiece = async (id: number) => {
    try {
      const blob = await apiBlob(`/rapports/${id}/piece`);
      window.open(URL.createObjectURL(blob), '_blank', 'noopener');
    } catch (e) {
      toast((e as Error).message, false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader title="Rapports journaliers" subtitle="Comptes rendus de fin de journée du personnel · suivi, relance et visa">
        <div className="flex flex-wrap items-center gap-2">
          {!tous && <input type="date" className="input !w-auto" value={jour || data.today} onChange={(e) => setJour(e.target.value)} />}
          <Button variant={tous ? 'primary' : 'secondary'} onClick={() => setTous((v) => !v)}>
            {tous ? 'Vue du jour' : 'Historique récent'}
          </Button>
        </div>
      </PageHeader>

      {/* KPI */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="glass !p-4">
          <div className="flex items-center gap-2 text-xs text-slate-400"><FileCheck2 className="h-4 w-4" style={{ color: C.accent }} />Reçus</div>
          <div className="mt-1 font-display text-2xl font-bold text-white">{data.stats.total}</div>
          <div className="text-xs text-slate-500">{tous ? 'Récents' : fmtDate(jourActif)}</div>
        </div>
        <div className="glass !p-4">
          <div className="flex items-center gap-2 text-xs text-slate-400"><Clock className="h-4 w-4" style={{ color: data.stats.a_viser ? C.amber : C.accent }} />À viser</div>
          <div className="mt-1 font-display text-2xl font-bold text-white">{data.stats.a_viser}</div>
          <div className="text-xs text-slate-500">{data.stats.a_completer ? `${data.stats.a_completer} à compléter` : 'En attente de lecture'}</div>
        </div>
        <div className="glass !p-4">
          <div className="flex items-center gap-2 text-xs text-slate-400"><CheckCircle2 className="h-4 w-4" style={{ color: C.green }} />Visés</div>
          <div className="mt-1 font-display text-2xl font-bold text-white">{data.stats.vises}</div>
          <div className="text-xs text-slate-500">Validés par la direction</div>
        </div>
        <div className="glass !p-4">
          <div className="flex items-center gap-2 text-xs text-slate-400"><BellRing className="h-4 w-4" style={{ color: data.stats.manquants ? C.amber : C.green }} />Non envoyés</div>
          <div className="mt-1 font-display text-2xl font-bold text-white">{data.stats.manquants}</div>
          <div className="text-xs text-slate-500">Comptes personnel · {fmtDate(jourActif)}</div>
        </div>
      </div>

      {/* Filtre par branche */}
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
        <button onClick={() => setBranche('')} className={clsx('shrink-0 rounded-full border px-3.5 py-1 text-xs transition', !branche ? 'border-accent-400/50 bg-accent-400/12 text-white' : 'border-white/10 text-slate-400')}>Toutes les branches</button>
        {BRANCH_KEYS.map((b) => (
          <button key={b} onClick={() => setBranche(b)} className={clsx('flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-xs transition', branche === b ? 'border-white/25 bg-white/5 text-white' : 'border-white/10 text-slate-400')}>
            <span className="h-2 w-2 rounded-full" style={{ background: C.branche(b) }} />{BRANCHES[b].short}
          </button>
        ))}
      </div>

      {/* Collaborateurs n'ayant pas encore envoyé leur rapport du jour */}
      {!tous && data.manquants.length > 0 && (
        <Card>
          <CardTitle icon={<BellRing className="h-4 w-4" />}>En attente du rapport du {fmtDate(jourActif)} ({data.manquants.length})</CardTitle>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {data.manquants.map((m) => (
              <div key={m.id} className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[.02] p-2.5">
                <Avatar prenom={m.prenom} nom={m.nom} brancheKey={m.branche} size={34} photo={m.photo_mini} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium text-white">{m.prenom} {m.nom}</div>
                  <div className="truncate text-xs text-slate-400">{m.fonction}</div>
                </div>
                {peutViser && (
                  <Button variant="secondary" className="!px-2.5 !py-1 text-xs" disabled={relanceBusy === m.id} onClick={() => relancer(m)}>
                    <Send className="h-3 w-3" />Relancer
                  </Button>
                )}
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Liste des rapports soumis */}
      {data.rapports.length === 0 ? (
        <Empty>Aucun rapport soumis pour cette sélection.</Empty>
      ) : (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {data.rapports.map((r) => {
            const [lib, col] = ST[r.statut];
            return (
              <button key={r.id} onClick={() => setSel(r)} className="glass block w-full !p-4 text-left transition hover:bg-white/[.04]">
                <div className="flex items-center gap-3">
                  <Avatar prenom={r.prenom} nom={r.nom} brancheKey={r.branche} size={38} photo={r.photo_mini} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate font-semibold text-white">{r.prenom} {r.nom}</span>
                      <BrancheBadge value={r.branche} />
                    </div>
                    <div className="text-xs text-slate-400">{r.fonction} · {fmtDate(r.jour)}</div>
                  </div>
                  <Badge color={col()}>{lib}</Badge>
                </div>
                <p className="mt-2.5 line-clamp-3 whitespace-pre-line text-sm text-slate-300">{r.activites}</p>
                <div className="mt-2.5 flex flex-wrap items-center gap-3 text-xs text-slate-500">
                  <span>Envoyé à {new Date(r.soumis_le).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</span>
                  {r.has_piece && <span className="inline-flex items-center gap-1 text-accent-400"><Paperclip className="h-3 w-3" />{r.piece_nom || 'Pièce jointe'}</span>}
                  {r.vise_par && <span className="ml-auto text-slate-400">Par {r.vise_par}</span>}
                </div>
              </button>
            );
          })}
        </div>
      )}

      {sel && <DetailRapport r={sel} peutViser={peutViser} onOuvrirPiece={() => ouvrirPiece(sel.id)} onClose={() => setSel(null)} onDone={() => { setSel(null); reload(); }} />}
    </div>
  );
}

function DetailRapport({ r, peutViser, onOuvrirPiece, onClose, onDone }: { r: Rapport; peutViser: boolean; onOuvrirPiece: () => void; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [commentaire, setCommentaire] = useState(r.commentaire_direction ?? '');
  const [busy, setBusy] = useState(false);

  const agir = async (statut: 'VISE' | 'A_COMPLETER') => {
    setBusy(true);
    try {
      await api(`/rapports/${r.id}/viser`, { method: 'POST', body: { statut, commentaire_direction: commentaire } });
      toast(statut === 'VISE' ? 'Rapport visé (collaborateur notifié)' : 'Demande de complément envoyée');
      onDone();
    } catch (e) {
      toast((e as Error).message, false);
    } finally {
      setBusy(false);
    }
  };

  const [lib, col] = ST[r.statut];
  return (
    <Modal open onClose={onClose} title={`Rapport · ${fmtDate(r.jour)}`} wide>
      <div className="space-y-4 text-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <Avatar prenom={r.prenom} nom={r.nom} brancheKey={r.branche} size={42} photo={r.photo_mini} />
            <div>
              <div className="font-semibold text-white">{r.prenom} {r.nom}</div>
              <div className="text-xs text-slate-400">{r.fonction} · {r.ref}</div>
            </div>
          </div>
          <Badge color={col()}>{lib}</Badge>
        </div>

        <div className="space-y-3 rounded-2xl border border-white/10 bg-white/[.02] p-4">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">Activités réalisées</div>
            <p className="mt-1 whitespace-pre-line text-slate-200">{r.activites}</p>
          </div>
          {r.difficultes && (
            <div className="border-t border-white/5 pt-3">
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">Difficultés / points de blocage</div>
              <p className="mt-1 whitespace-pre-line text-slate-300">{r.difficultes}</p>
            </div>
          )}
          {r.priorites_demain && (
            <div className="border-t border-white/5 pt-3">
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">Priorités pour demain</div>
              <p className="mt-1 whitespace-pre-line text-slate-300">{r.priorites_demain}</p>
            </div>
          )}
        </div>

        {r.has_piece && (
          <div className="flex items-center justify-between rounded-xl border border-white/10 p-3">
            <span className="flex items-center gap-2 text-xs text-slate-300"><Paperclip className="h-4 w-4 text-accent-400" />{r.piece_nom || 'Pièce jointe'}</span>
            <Button variant="secondary" className="!px-3 !py-1 text-xs" onClick={onOuvrirPiece}>Ouvrir</Button>
          </div>
        )}

        {peutViser ? (
          <div className="space-y-3 border-t border-white/10 pt-4">
            <div>
              <label className="label">Commentaire / retour au collaborateur (envoyé par notification)</label>
              <textarea rows={3} className="input" value={commentaire} onChange={(e) => setCommentaire(e.target.value)} placeholder="Appréciation, consigne pour demain, ou précision demandée…" />
            </div>
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="secondary" disabled={busy} onClick={() => agir('A_COMPLETER')}><RotateCcw className="h-4 w-4" />À compléter</Button>
              <Button disabled={busy} onClick={() => agir('VISE')}><CheckCircle2 className="h-4 w-4" />Viser le rapport</Button>
            </div>
          </div>
        ) : r.commentaire_direction ? (
          <div className="rounded-xl border border-white/10 p-3">
            <div className="text-xs text-slate-400">Retour de {r.vise_par}</div>
            <p className="mt-1 text-slate-200">{r.commentaire_direction}</p>
          </div>
        ) : null}
      </div>
    </Modal>
  );
}
