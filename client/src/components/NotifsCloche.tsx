/**
 * Notifications internes entre collègues et directions :
 *  - Cloche dans l'en-tête (tous les rôles) avec pastille du nombre de non lues (alerte rouge si urgente).
 *  - Reçues (lecture, réponse en un clic, « Tout marquer comme lu »), Envoyées (accusé de lecture), Envoyer (personne, branche ou toute l'équipe).
 */
import clsx from 'clsx';
import { Bell, CheckCheck, Reply, Send, Users } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { BRANCHES, BRANCH_KEYS, ROLES } from '../lib/constants';
import { C } from '../lib/theme';
import { useToast } from '../lib/toast';
import { Badge, Button, Empty, Modal } from './ui';

type NotifRecue = { id: number; expediteur_id: number; expediteur_nom: string; expediteur_role: keyof typeof ROLES; expediteur_titre: string; objet: string; message: string; priorite: 'NORMALE' | 'URGENTE'; lu_le: string | null; created_at: string };
type NotifEnvoyee = { id: number; destinataire_id: number; destinataire_nom: string; destinataire_role: keyof typeof ROLES; destinataire_titre: string; objet: string; message: string; priorite: 'NORMALE' | 'URGENTE'; lu_le: string | null; created_at: string };
type Dest = { id: number; nom: string; role: keyof typeof ROLES; titre: string; branche: string | null };
type Data = { non_lues: number; urgentes: number; recues: NotifRecue[]; envoyees: NotifEnvoyee[]; destinataires: Dest[] };

const quand = (d: string) => new Date(d).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

export default function NotifsCloche({ echeancesCount = 0 }: { echeancesCount?: number }) {
  const { user } = useAuth();
  const toast = useToast();
  const loc = useLocation();
  const [open, setOpen] = useState(false);
  const [vue, setVue] = useState<'recues' | 'envoyees' | 'envoyer'>('recues');
  const [data, setData] = useState<Data | null>(null);
  const dernierId = useRef<number | null>(null);

  // Formulaire d'envoi
  const [cible, setCible] = useState<'PERSONNE' | 'BRANCHE' | 'TOUS'>('PERSONNE');
  const [destId, setDestId] = useState('');
  const [branche, setBranche] = useState('IMMOBILIER');
  const [objet, setObjet] = useState('');
  const [message, setMessage] = useState('');
  const [priorite, setPriorite] = useState<'NORMALE' | 'URGENTE'>('NORMALE');
  const [busy, setBusy] = useState(false);

  const charger = useCallback(async (silencieux = false) => {
    try {
      const r = await api<Data>('/notifs-internes');
      const top = r.recues.find((x) => !x.lu_le);
      if (silencieux && top && dernierId.current != null && top.id > dernierId.current) {
        toast(`Notification de ${top.expediteur_nom} : ${top.objet}`);
      }
      if (top) dernierId.current = Math.max(dernierId.current ?? 0, top.id);
      else if (dernierId.current == null) dernierId.current = r.recues[0]?.id ?? 0;
      setData(r);
    } catch { /* silencieux si déconnecté */ }
  }, [toast]);

  useEffect(() => { charger(false); }, [loc.pathname, charger]);
  useEffect(() => {
    const t = setInterval(() => charger(true), 30000);
    return () => clearInterval(t);
  }, [charger]);

  const peutDiffuser = !!user && ['DRH', 'DAF', 'SECRETARIAT'].includes(user.role);

  const lire = async (n: NotifRecue) => {
    if (n.lu_le) return;
    await api(`/notifs-internes/${n.id}/lire`, { method: 'POST' }).catch(() => {});
    charger(false);
  };

  const toutLire = async () => {
    await api('/notifs-internes/tout-lire', { method: 'POST' }).catch(() => {});
    toast('Toutes les notifications sont marquées comme lues');
    charger(false);
  };

  const repondre = (n: NotifRecue) => {
    lire(n);
    setCible('PERSONNE');
    setDestId(String(n.expediteur_id));
    setObjet(n.objet.startsWith('Re : ') ? n.objet : `Re : ${n.objet}`);
    setMessage('');
    setPriorite('NORMALE');
    setVue('envoyer');
  };

  const envoyer = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await api<{ envoyees: number }>('/notifs-internes', {
        method: 'POST',
        body: {
          cible,
          destinataire_id: cible === 'PERSONNE' ? Number(destId) || undefined : undefined,
          branche: cible === 'BRANCHE' ? branche : undefined,
          objet: objet.trim(),
          message: message.trim(),
          priorite,
        },
      });
      toast(r.envoyees > 1 ? `Notification envoyée à ${r.envoyees} personnes` : 'Notification envoyée');
      setObjet('');
      setMessage('');
      setPriorite('NORMALE');
      setVue('envoyees');
      charger(false);
    } catch (err) {
      toast((err as Error).message, false);
    } finally {
      setBusy(false);
    }
  };

  const nonLues = data?.non_lues ?? 0;
  const urgentes = data?.urgentes ?? 0;

  return (
    <>
      <button onClick={() => { setOpen(true); charger(false); }} title="Notifications internes"
        className="relative grid h-9 w-9 place-items-center rounded-lg text-slate-400 transition hover:bg-white/5 hover:text-white">
        <Bell className="h-5 w-5" />
        {nonLues > 0 && (
          <span className="absolute right-0.5 top-0.5 grid h-4 min-w-4 place-items-center rounded-full px-1 text-[9px] font-bold text-white"
            style={{ background: urgentes > 0 ? C.red : C.accent }}>
            {nonLues > 9 ? '9+' : nonLues}
          </span>
        )}
      </button>

      <Modal open={open} onClose={() => setOpen(false)} title="Notifications internes" wide>
        <div className="space-y-4">
          {/* Onglets + bouton Envoyer */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex gap-1.5">
              <button onClick={() => setVue('recues')} className={clsx('rounded-full border px-3.5 py-1.5 text-xs font-medium transition', vue === 'recues' ? 'border-accent-400/50 bg-accent-400/12 text-white' : 'border-white/10 text-slate-400 hover:text-white')}>
                Reçues {nonLues > 0 && <span className="ml-1 font-bold text-accent-300">({nonLues})</span>}
              </button>
              <button onClick={() => setVue('envoyees')} className={clsx('rounded-full border px-3.5 py-1.5 text-xs font-medium transition', vue === 'envoyees' ? 'border-accent-400/50 bg-accent-400/12 text-white' : 'border-white/10 text-slate-400 hover:text-white')}>
                Envoyées
              </button>
            </div>
            <div className="flex items-center gap-2">
              {vue === 'recues' && nonLues > 0 && (
                <button onClick={toutLire} className="text-xs text-slate-400 hover:text-white">Tout marquer comme lu</button>
              )}
              <Button className="!px-3.5 !py-1.5 text-xs" onClick={() => { setVue(vue === 'envoyer' ? 'recues' : 'envoyer'); }}>
                <Send className="h-3.5 w-3.5" />{vue === 'envoyer' ? 'Retour' : 'Envoyer'}
              </Button>
            </div>
          </div>

          {/* Rappel échéances pour les directions/secrétariat */}
          {peutDiffuser && echeancesCount > 0 && vue === 'recues' && (
            <Link to="/echeances" onClick={() => setOpen(false)} className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[.03] px-3.5 py-2.5 text-xs text-slate-300 transition hover:bg-white/[.06]">
              <span>Vous avez aussi <strong className="text-white">{echeancesCount}</strong> échéance{echeancesCount > 1 ? 's' : ''} ou absence{echeancesCount > 1 ? 's' : ''} à suivre.</span>
              <span className="font-semibold text-accent-400">Voir →</span>
            </Link>
          )}

          {/* Vue 1 : Reçues */}
          {vue === 'recues' && (
            <div className="max-h-[60dvh] space-y-2.5 overflow-y-auto pr-1">
              {!data || data.recues.length === 0 ? <Empty>Aucune notification reçue pour l’instant.</Empty> : data.recues.map((n) => (
                <div key={n.id} onClick={() => lire(n)}
                  className={clsx('cursor-pointer rounded-2xl border p-3.5 transition', !n.lu_le ? 'border-accent-400/35 bg-accent-400/[.06]' : 'border-white/10 bg-white/[.02] hover:bg-white/[.04]')}>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                    {!n.lu_le && <span className="h-2 w-2 rounded-full" style={{ background: n.priorite === 'URGENTE' ? C.red : C.accent }} />}
                    <span className="font-semibold text-white">{n.expediteur_nom}</span>
                    <span>· {ROLES[n.expediteur_role] ?? n.expediteur_role}</span>
                    {n.priorite === 'URGENTE' && <Badge color={C.red}>Urgent</Badge>}
                    <span className="ml-auto text-[11px] text-slate-500">{quand(n.created_at)}</span>
                  </div>
                  <div className={clsx('mt-1 text-sm', !n.lu_le ? 'font-semibold text-white' : 'font-medium text-slate-200')}>{n.objet}</div>
                  <p className="mt-1 whitespace-pre-line text-sm text-slate-300">{n.message}</p>
                  <div className="mt-2.5 flex items-center justify-between text-xs">
                    <span className="text-slate-500">{n.lu_le ? `Lu le ${quand(n.lu_le)}` : 'Non lu · touchez pour marquer lu'}</span>
                    <button type="button" onClick={(e) => { e.stopPropagation(); repondre(n); }} className="inline-flex items-center gap-1 rounded-full border border-white/10 px-2.5 py-1 text-slate-300 hover:bg-white/5 hover:text-white">
                      <Reply className="h-3 w-3" />Répondre
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Vue 2 : Envoyées (avec accusé de lecture) */}
          {vue === 'envoyees' && (
            <div className="max-h-[60dvh] space-y-2.5 overflow-y-auto pr-1">
              {!data || data.envoyees.length === 0 ? <Empty>Vous n’avez pas encore envoyé de notification.</Empty> : data.envoyees.map((n) => (
                <div key={n.id} className="rounded-2xl border border-white/10 bg-white/[.02] p-3.5">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                    <span>À <strong className="text-white">{n.destinataire_nom}</strong></span>
                    <span>· {ROLES[n.destinataire_role] ?? n.destinataire_role}</span>
                    {n.priorite === 'URGENTE' && <Badge color={C.red}>Urgent</Badge>}
                    <span className="ml-auto text-[11px] text-slate-500">{quand(n.created_at)}</span>
                  </div>
                  <div className="mt-1 text-sm font-medium text-white">{n.objet}</div>
                  <p className="mt-1 whitespace-pre-line text-sm text-slate-300">{n.message}</p>
                  <div className="mt-2 flex items-center gap-1.5 text-xs">
                    <CheckCheck className="h-3.5 w-3.5" style={{ color: n.lu_le ? C.green : C.slate }} />
                    <span style={{ color: n.lu_le ? C.green : C.slate }}>{n.lu_le ? `Lu le ${quand(n.lu_le)}` : 'Non encore lu'}</span>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Vue 3 : Formulaire d'envoi */}
          {vue === 'envoyer' && (
            <form onSubmit={envoyer} className="space-y-3.5">
              {peutDiffuser && (
                <div className="grid grid-cols-3 gap-2">
                  {([['PERSONNE', 'Une personne'], ['BRANCHE', 'Une branche'], ['TOUS', 'Toute l’équipe']] as const).map(([k, l]) => (
                    <button key={k} type="button" onClick={() => setCible(k)}
                      className={clsx('rounded-xl border px-2.5 py-2 text-xs font-medium transition', cible === k ? 'border-accent-400/50 bg-accent-400/12 text-white' : 'border-white/10 text-slate-400 hover:text-white')}>
                      {l}
                    </button>
                  ))}
                </div>
              )}

              {cible === 'PERSONNE' && (
                <div>
                  <label className="label">Destinataire</label>
                  <select required className="input" value={destId} onChange={(e) => setDestId(e.target.value)}>
                    <option value="">Choisir un collaborateur…</option>
                    {(data?.destinataires ?? []).map((d) => (
                      <option key={d.id} value={d.id}>{d.nom} · {ROLES[d.role] ?? d.role}{d.titre ? ` (${d.titre})` : ''}</option>
                    ))}
                  </select>
                </div>
              )}

              {cible === 'BRANCHE' && (
                <div>
                  <label className="label">Branche destinataire</label>
                  <select className="input" value={branche} onChange={(e) => setBranche(e.target.value)}>
                    {BRANCH_KEYS.map((b) => <option key={b} value={b}>{BRANCHES[b].label}</option>)}
                  </select>
                </div>
              )}

              {cible === 'TOUS' && (
                <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/[.03] p-3 text-xs text-slate-300">
                  <Users className="h-4 w-4 shrink-0 text-accent-400" />
                  <span>Cette notification sera envoyée à tous les comptes actifs de l’équipe ({data?.destinataires.length ?? 0} personnes).</span>
                </div>
              )}

              <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-[1fr_auto]">
                <div>
                  <label className="label">Objet</label>
                  <input required className="input" value={objet} onChange={(e) => setObjet(e.target.value)} placeholder="Ex. Point sur le dossier client, rappel de tâche…" />
                </div>
                <div className="flex gap-1.5">
                  {(['NORMALE', 'URGENTE'] as const).map((p) => (
                    <button key={p} type="button" onClick={() => setPriorite(p)}
                      className={clsx('rounded-xl border px-3 py-2.5 text-xs font-medium transition', priorite === p ? (p === 'URGENTE' ? 'border-red-400/50 bg-red-500/15 text-white' : 'border-accent-400/50 bg-accent-400/12 text-white') : 'border-white/10 text-slate-400')}>
                      {p === 'URGENTE' ? 'Urgent' : 'Normal'}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="label">Message</label>
                <textarea required rows={4} className="input" value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Écrivez votre consigne, retour ou rappel…" />
              </div>

              <div className="flex justify-end gap-2">
                <Button type="button" variant="ghost" onClick={() => setVue('recues')}>Annuler</Button>
                <Button disabled={busy || !objet.trim() || !message.trim() || (cible === 'PERSONNE' && !destId)}>
                  <Send className="h-4 w-4" />{busy ? 'Envoi…' : 'Envoyer la notification'}
                </Button>
              </div>
            </form>
          )}
        </div>
      </Modal>
    </>
  );
}
