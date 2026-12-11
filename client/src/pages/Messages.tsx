/**
 * Messages WhatsApp aux clients : confirmations, rappels de rendez-vous, échéances et retards de prêt.
 * Sans API WhatsApp Business configurée, l'équipe les envoie en un geste (WhatsApp s'ouvre, message déjà rédigé).
 */
import clsx from 'clsx';
import { BellRing, CheckCheck, EyeOff, MessageCircle, RotateCw, Zap } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge, Button, Empty, Loader, PageHeader } from '../components/ui';
import { api } from '../lib/api';
import { fmtDate } from '../lib/constants';
import { C } from '../lib/theme';
import { useToast } from '../lib/toast';
import { useApi } from '../lib/useApi';

type M = { id: number; type: string; ref: string | null; lien: string | null; message: string; cree_le: string; statut: string; canal: string | null; envoye_le: string | null; envoye_par: string | null; erreur: string | null; client_nom: string; client_tel: string };
const TYPES: Record<string, [string, () => string]> = {
  RDV_CONFIRME: ['Rendez-vous confirmé', () => C.accent], RAPPEL_RDV: ['Rappel de rendez-vous', () => C.accent], ANNULATION: ['Annulation', () => C.slate],
  PRET_ACCORDE: ['Prêt accordé', () => C.green], PRET_REFUSE: ['Prêt refusé', () => C.slate], PRET_SIGNE: ['Prêt en place', () => C.green],
  ECHEANCE_PROCHE: ['Échéance dans 3 jours', () => C.accent], ECHEANCE_JOUR: ['Échéance du jour', () => C.amber], ECHEANCE_RETARD: ['Échéance en retard', () => C.red],
};
const VUES = [['A_ENVOYER', 'À envoyer'], ['ENVOYEE', 'Envoyés'], ['IGNOREE', 'Ignorés']] as const;
const vueDe = (m: M) => (m.statut === 'ECHEC' ? 'A_ENVOYER' : m.statut);

export default function Messages() {
  const toast = useToast();
  const { data, reload, setData } = useApi<{ today: string; api: boolean; messages: M[] }>('/messages');
  const [v, setV] = useState<(typeof VUES)[number][0]>('A_ENVOYER');
  if (!data) return <Loader />;
  const liste = data.messages.filter((m) => vueDe(m) === v);
  const maj = (m: M) => setData({ ...data, messages: data.messages.map((x) => (x.id === m.id ? m : x)) });
  const agir = async (m: M, action: string, ok?: string) => {
    try { maj(await api<M>(`/messages/${m.id}/${action}`, { method: 'POST' })); if (ok) toast(ok); }
    catch (e) { toast((e as Error).message, false); reload(); }
  };
  return (
    <div>
      <PageHeader title="Messages clients" subtitle="WhatsApp · confirmations, rappels de rendez-vous et échéances de prêt" />
      <div className={clsx('mb-4 flex gap-3 rounded-2xl border p-4 text-sm')} style={{ borderColor: `${data.api ? C.green : C.accent}55` }}>
        {data.api ? <Zap className="h-5 w-5 shrink-0" style={{ color: C.green }} /> : <BellRing className="h-5 w-5 shrink-0 text-accent-400" />}
        <p className="text-slate-300">{data.api
          ? 'Envoi automatique activé (API WhatsApp Business) : les messages partent seuls ; seuls les échecs restent à traiter ici.'
          : 'Les messages sont préparés automatiquement (veille des rendez-vous, 3 jours avant chaque échéance, le jour même, puis en cas de retard). Touchez « Envoyer » : WhatsApp s’ouvre avec le numéro et le texte, il ne reste qu’à valider.'}</p>
      </div>
      <div className="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-1">
        {VUES.map(([k, l]) => <button key={k} onClick={() => setV(k)} className={clsx('shrink-0 rounded-full border px-4 py-1.5 text-sm transition', v === k ? 'border-accent-400/50 bg-accent-400/10 text-white' : 'border-white/10 text-slate-400')}>{l} <span className="text-slate-500">{data.messages.filter((m) => vueDe(m) === k).length}</span></button>)}
      </div>
      {liste.length === 0 ? <Empty>{v === 'A_ENVOYER' ? 'Aucun message en attente. Les rappels apparaissent ici automatiquement.' : 'Aucun message.'}</Empty> : (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {liste.map((m) => {
            const [lib, col] = TYPES[m.type] ?? [m.type, () => C.slate];
            const wa = `https://wa.me/${m.client_tel.replace(/\D/g, '')}?text=${encodeURIComponent(m.message)}`;
            return (
              <div key={m.id} className="glass flex flex-col !p-4">
                <div className="flex items-center gap-2">
                  <Badge color={col()}>{lib}</Badge>
                  {m.statut === 'ECHEC' && <Badge color={C.red}>Échec</Badge>}
                  <span className="ml-auto shrink-0 text-xs text-slate-500">{fmtDate(m.cree_le)}</span>
                </div>
                <div className="mt-2 flex items-baseline gap-2">
                  <span className="truncate font-semibold text-white">{m.client_nom}</span>
                  <span className="shrink-0 text-xs text-slate-400">{m.client_tel}</span>
                </div>
                {m.ref && <Link to={m.lien ?? '#'} className="font-mono text-[11px] text-slate-500 hover:text-accent-400">{m.ref}</Link>}
                <p className="mt-2 flex-1 whitespace-pre-line rounded-xl bg-white/[.03] p-3 text-sm text-slate-300">{m.message}</p>
                {m.erreur && <p className="mt-2 text-xs" style={{ color: C.red }}>{m.erreur}</p>}
                {vueDe(m) === 'A_ENVOYER' ? (
                  <div className="mt-3 flex flex-wrap gap-2">
                    <a href={wa} target="_blank" rel="noreferrer" onClick={() => agir(m, 'envoyee', 'Marqué comme envoyé')}
                      className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-accent-500 px-4 py-2 text-sm font-semibold text-on-accent transition hover:bg-accent-600 active:scale-[.97]"><MessageCircle className="h-4 w-4" />Envoyer sur WhatsApp</a>
                    {data.api && <Button variant="secondary" onClick={() => agir(m, 'renvoyer', 'Message envoyé')}><RotateCw className="h-4 w-4" />Réessayer</Button>}
                    <Button variant="ghost" title="Ne pas envoyer" onClick={() => agir(m, 'ignorer')}><EyeOff className="h-4 w-4" /></Button>
                  </div>
                ) : (
                  <p className="mt-2 flex items-center gap-1.5 text-xs text-slate-500">
                    {m.statut === 'ENVOYEE' ? <><CheckCheck className="h-3.5 w-3.5" style={{ color: C.green }} />Envoyé {m.canal === 'API' ? 'automatiquement' : `par ${m.envoye_par}`}{m.envoye_le ? ` le ${new Date(m.envoye_le).toLocaleDateString('fr-FR')}` : ''}</> : `Ignoré par ${m.envoye_par}`}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
