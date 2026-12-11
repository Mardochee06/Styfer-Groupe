/**
 * Check-list d'ouverture du dossier (fiche 3) avec les pièces justificatives numérisées :
 * photo prise au téléphone ou PDF, consultation dans l'application, remplacement et retrait.
 * Les photos sont réduites dans le navigateur (1 800 px, JPEG) avant l'envoi.
 */
import clsx from 'clsx';
import { CheckCircle2, Circle, Download, Eye, FolderLock, Loader2, Paperclip, RefreshCw, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { apiBlob, apiUpload, api } from '../lib/api';
import { fmtDate } from '../lib/constants';
import { C, isLight } from '../lib/theme';
import { useToast } from '../lib/toast';
import { Badge, Button, Card, CardTitle, Modal } from './ui';

type Piece = { id: number; libelle: string; recu: boolean; date_verif: string | null; fichier_nom: string | null; fichier_type: string | null; fichier_taille: number | null; fichier_par: string | null };

const taille = (n: number) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} Ko` : `${(n / 1024 / 1024).toFixed(1).replace('.', ',')} Mo`);

async function reduire(f: File): Promise<Blob> {
  if (!f.type.startsWith('image/')) return f;
  const img = await createImageBitmap(f);
  const k = Math.min(1, 1800 / Math.max(img.width, img.height));
  const cv = document.createElement('canvas');
  cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k);
  cv.getContext('2d')!.drawImage(img, 0, 0, cv.width, cv.height);
  return new Promise((ok) => cv.toBlob((b) => ok(b ?? f), 'image/jpeg', 0.85));
}

export function PiecesCard({ pieces, canEdit, closed, reload, delay }: { pieces: Piece[]; canEdit: boolean; closed: boolean; reload: () => void; delay?: number }) {
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const cible = useRef<Piece | null>(null);
  const [envoi, setEnvoi] = useState<number | null>(null);
  const [vue, setVue] = useState<{ p: Piece; url: string } | null>(null);
  const edit = canEdit && !closed;
  const scans = pieces.filter((x) => x.fichier_nom).length;

  useEffect(() => () => { if (vue) URL.revokeObjectURL(vue.url); }, [vue]);

  const toggle = async (x: Piece) => {
    if (!edit) return;
    if (x.recu && x.fichier_nom) return toast('Retirez d\u2019abord le scan pour marquer la pièce manquante', false);
    await api(`/personnes/pieces/${x.id}`, { method: 'PATCH', body: { recu: !x.recu } });
    toast(x.recu ? `« ${x.libelle} » marqué manquant` : `« ${x.libelle} » reçu ✓`);
    reload();
  };
  const choisir = (x: Piece) => { cible.current = x; input.current?.click(); };
  const envoyer = async (f?: File) => {
    const x = cible.current;
    if (input.current) input.current.value = '';
    if (!f || !x) return;
    if (!/^(image\/(jpeg|png|webp|heic|heif)|application\/pdf)$/.test(f.type)) return toast('Format accepté : photo (JPEG, PNG) ou PDF', false);
    setEnvoi(x.id);
    try {
      const b = await reduire(f);
      if (b.size > 4 * 1024 * 1024) throw new Error('Fichier trop lourd (4 Mo maximum)');
      const nom = b.type === 'image/jpeg' && f.type !== 'image/jpeg' ? f.name.replace(/\.\w+$/, '') + '.jpg' : f.name;
      await apiUpload(`/personnes/pieces/${x.id}/fichier`, b, nom);
      toast(`« ${x.libelle} » numérisé ✓`); reload();
    } catch (e) { toast((e as Error).message || 'Envoi impossible', false); }
    setEnvoi(null);
  };
  const voir = async (x: Piece) => {
    try { setVue({ p: x, url: URL.createObjectURL(await apiBlob(`/personnes/pieces/${x.id}/fichier`)) }); } catch (e) { toast((e as Error).message, false); }
  };
  const retirer = async (x: Piece) => {
    if (!confirm(`Retirer le scan « ${x.libelle} » ? La pièce redeviendra manquante.`)) return;
    try { await api(`/personnes/pieces/${x.id}/fichier`, { method: 'DELETE' }); setVue(null); toast('Scan retiré'); reload(); } catch (e) { toast((e as Error).message, false); }
  };

  return (
    <Card delay={delay}>
      <CardTitle icon={<FolderLock className="h-4 w-4" />}>Check-list d'ouverture</CardTitle>
      <p className="-mt-2 mb-3 text-xs text-slate-500">{scans}/{pieces.length} pièce{pieces.length > 1 ? 's' : ''} numérisée{scans > 1 ? 's' : ''} · l'original papier reste au dossier physique</p>
      <input ref={input} type="file" accept="image/*,application/pdf" className="hidden" onChange={(e) => envoyer(e.target.files?.[0])} />
      <div className="space-y-1">
        {pieces.map((x) => (
          <div key={x.id} className="flex items-center gap-2 rounded-xl p-2 text-sm transition hover:bg-white/5">
            <button onClick={() => toggle(x)} disabled={!edit} className="flex min-w-0 flex-1 items-center gap-3 text-left">
              {x.recu ? <CheckCircle2 className={clsx('h-5 w-5 shrink-0', !isLight() && 'drop-shadow-[0_0_6px_rgba(52,211,153,.7)]')} style={{ color: C.green }} /> : <Circle className="h-5 w-5 shrink-0 text-slate-600" />}
              <span className="min-w-0">
                <span className={clsx('block', x.recu ? 'text-slate-200' : 'text-slate-400')}>{x.libelle}</span>
                {x.recu && <span className="block text-xs text-slate-500">{x.fichier_nom ? `Scan · ${taille(x.fichier_taille!)} · ` : 'Original vu · '}{fmtDate(x.date_verif)}</span>}
              </span>
            </button>
            {!x.recu && !x.fichier_nom && <Badge color={C.amber}>Manquant</Badge>}
            {envoi === x.id ? <Loader2 className="h-4 w-4 shrink-0 animate-spin" style={{ color: C.accent }} />
              : x.fichier_nom ? (
                <button onClick={() => voir(x)} title="Voir le scan" className="shrink-0 rounded-lg p-2 transition hover:bg-white/10"><Eye className="h-4 w-4" style={{ color: C.accent }} /></button>
              ) : edit && (
                <button onClick={() => choisir(x)} title="Joindre le scan ou une photo" className="shrink-0 rounded-lg p-2 text-slate-400 transition hover:bg-white/10 hover:text-white"><Paperclip className="h-4 w-4" /></button>
              )}
          </div>
        ))}
      </div>

      <Modal open={!!vue} onClose={() => setVue(null)} title={vue?.p.libelle ?? ''} wide>
        {vue && (
          <div className="space-y-4">
            <div className="overflow-hidden rounded-xl border border-white/10 bg-white">
              {vue.p.fichier_type === 'application/pdf'
                ? <iframe src={vue.url} title={vue.p.libelle} className="h-[60dvh] w-full" />
                : <img src={vue.url} alt={vue.p.libelle} className="mx-auto max-h-[60dvh] object-contain" />}
            </div>
            <p className="text-xs text-slate-500">{vue.p.fichier_nom} · {taille(vue.p.fichier_taille!)} · déposé par {vue.p.fichier_par} le {fmtDate(vue.p.date_verif)}</p>
            <div className="flex flex-wrap gap-2">
              <a href={vue.url} download={vue.p.fichier_nom ?? 'piece'} className="inline-flex"><Button variant="secondary"><Download className="h-4 w-4" /> Télécharger</Button></a>
              {edit && <Button variant="ghost" onClick={() => { const p = vue.p; setVue(null); choisir(p); }}><RefreshCw className="h-4 w-4" /> Remplacer</Button>}
              {edit && <Button variant="danger" onClick={() => retirer(vue.p)}><Trash2 className="h-4 w-4" /> Retirer</Button>}
            </div>
          </div>
        )}
      </Modal>
    </Card>
  );
}
