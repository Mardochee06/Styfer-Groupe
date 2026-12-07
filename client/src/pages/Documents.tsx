import clsx from 'clsx';
import { motion } from 'motion/react';
import { CheckCircle2, Download, FileSignature, FileText, Printer, Search } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Avatar, Badge, BrancheBadge, Button, Card, CardTitle, Loader, PageHeader } from '../components/ui';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { fmtDate } from '../lib/constants';
import { MODELES, buildDoc, toDocx, type Doc } from '../lib/documents';
import { useToast } from '../lib/toast';
import { useApi } from '../lib/useApi';
import { C } from '../lib/theme';

export default function Documents() {
  const [params] = useSearchParams();
  const { user } = useAuth();
  const toast = useToast();
  const [code, setCode] = useState(params.get('modele') ?? 'CT');
  const [pid, setPid] = useState<number | null>(params.get('personne') ? Number(params.get('personne')) : null);
  const [search, setSearch] = useState('');
  const [emis, setEmis] = useState<string | null>(null);
  const { data: personnes } = useApi<any[]>('/personnes');
  const { data: historique, reload } = useApi<any[]>('/documents');
  const { data: dossier } = useApi<any>(pid ? `/personnes/${pid}` : null);
  const { data: meta } = useApi<any>('/presences');
  const modele = MODELES.find((m) => m.code === code)!;

  useEffect(() => setEmis(null), [code, pid]);

  const eligibles = useMemo(() => (personnes ?? []).filter((p) => (modele.pour === 'Tous' || p.statut === modele.pour) && `${p.nom} ${p.prenom}`.toLowerCase().includes(search.toLowerCase())), [personnes, modele, search]);
  useEffect(() => {
    if (personnes && pid && !personnes.find((p) => p.id === pid && (modele.pour === 'Tous' || p.statut === modele.pour))) setPid(null);
  }, [code, personnes]); // eslint-disable-line

  const nextNum = (historique?.length ?? 0) + 1;
  const ref = emis ?? `STYFER-RH-${code}-${String(nextNum).padStart(4, '0')}`;
  const doc: Doc | null = dossier && meta && dossier.id === pid ? buildDoc(code, dossier, ref, meta.today) : null;

  const emettre = async () => {
    if (!pid) return null;
    if (emis) return emis;
    const r = await api('/documents', { method: 'POST', body: { code, personne_id: pid } });
    setEmis(r.ref);
    reload();
    toast(`Document ${r.ref} enregistré dans le dossier`);
    return r.ref as string;
  };

  const imprimer = async () => {
    await emettre();
    setTimeout(() => window.print(), 150);
  };
  const word = async () => {
    const r = await emettre();
    if (!doc || !r) return;
    const blob = await toDocx({ ...doc, ref: r });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${r}_${dossier.nom}.docx`;
    a.click();
  };

  if (!personnes) return <Loader />;
  return (
    <>
      <PageHeader title="Documents RH" subtitle="Vos modèles de la bibliothèque RH, remplis en un clic à partir du dossier · référence unique et archivage automatique" />

      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-5">
        {MODELES.map((m, i) => (
          <motion.button key={m.code} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }} onClick={() => setCode(m.code)}
            className={clsx('glass glass-hover p-4 text-left', code === m.code && 'border-accent-400/60 bg-accent-400/10 shadow-[0_0_30px_-10px_rgba(var(--accent-rgb),.8)]')}>
            <FileSignature className={clsx('h-6 w-6', code === m.code ? 'text-accent-300' : 'text-slate-500')} />
            <div className="mt-3 text-sm font-semibold text-white">{m.label}</div>
            <div className="text-[11px] text-slate-500">{m.desc}</div>
          </motion.button>
        ))}
      </div>

      <div className="grid gap-6 xl:grid-cols-[340px_1fr]">
        <div className="space-y-6">
          <Card>
            <CardTitle>1 · Choisir la personne</CardTitle>
            <div className="relative mb-3"><Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-500" /><input className="input pl-9" placeholder="Rechercher…" value={search} onChange={(e) => setSearch(e.target.value)} /></div>
            <div className="max-h-[380px] space-y-1 overflow-y-auto pr-1">
              {eligibles.map((p) => (
                <button key={p.id} onClick={() => setPid(p.id)} className={clsx('flex w-full items-center gap-3 rounded-xl p-2 text-left transition', pid === p.id ? 'bg-accent-400/15 ring-1 ring-accent-400/40' : 'hover:bg-white/5')}>
                  <Avatar prenom={p.prenom} nom={p.nom} brancheKey={p.branche} size={32} />
                  <div className="min-w-0 flex-1"><div className="text-sm leading-tight text-white">{p.prenom} {p.nom}</div><div className="mt-0.5 line-clamp-2 text-[11px] text-slate-500">{p.fonction}</div></div>
                  {pid === p.id && <CheckCircle2 className="h-4 w-4 text-accent-400" />}
                </button>
              ))}
            </div>
          </Card>
          <Card>
            <CardTitle icon={<FileText className="h-4 w-4" />}>Registre des documents émis</CardTitle>
            <div className="max-h-72 space-y-2 overflow-y-auto">
              {historique?.map((d) => (
                <div key={d.id} className="rounded-xl border border-white/5 p-2.5 text-xs">
                  <div className="flex items-center justify-between"><span className="font-mono text-slate-300">{d.ref}</span><span className="text-slate-500">{fmtDate(d.created_at.slice(0, 10))}</span></div>
                  <div className="mt-1 flex items-center justify-between text-slate-300"><span>{d.modele} · {d.prenom} {d.nom}</span>{d.branche && <BrancheBadge value={d.branche} />}</div>
                </div>
              ))}
            </div>
          </Card>
        </div>

        <div>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm text-slate-400">2 · Aperçu {emis && <Badge color={C.green}>Émis · {emis}</Badge>}</div>
            <div className="flex gap-2">
              <Button variant="ghost" disabled={!doc || user?.role === 'DAF'} onClick={word}><Download className="h-4 w-4" /> Word (.docx)</Button>
              <Button disabled={!doc || user?.role === 'DAF'} onClick={imprimer}><Printer className="h-4 w-4" /> Imprimer / PDF</Button>
            </div>
          </div>
          {doc ? <Apercu doc={doc} /> : (
            <div className="glass grid h-[600px] place-items-center text-center text-slate-500">
              <div><FileText className="mx-auto mb-3 h-12 w-12 text-slate-700" />Sélectionnez une personne pour générer « {modele.label} ».</div>
            </div>
          )}
        </div>
      </div>
    </>
  );
}

function Apercu({ doc }: { doc: Doc }) {
  return (
    <motion.div key={doc.titre + doc.ref} initial={{ opacity: 0, rotateX: 8, y: 20 }} animate={{ opacity: 1, rotateX: 0, y: 0 }} transition={{ duration: 0.5 }}
      className="print-area mx-auto max-w-[800px] rounded-sm bg-[#fff] px-12 py-10 font-sans text-[13px] leading-relaxed text-[#1e293b] shadow-[0_30px_80px_-20px_rgba(0,0,0,.8),0_0_60px_-20px_rgba(var(--accent-rgb),.4)]">
      <div className="flex items-end justify-between border-b-2 border-[#1e3a8a] pb-3">
        <img src="/logo-styfer-light.png" className="h-14" />
        <div className="text-right text-[11px] text-[#64748b]"><div>Brazzaville – République du Congo</div><div>Réf. <b className="text-[#334155]">{doc.ref}</b> · {doc.date}</div></div>
      </div>
      <h2 className="mt-8 text-center font-display text-2xl font-bold tracking-wide text-[#0b1e3f]">{doc.titre}</h2>
      {doc.sousTitre && <div className="text-center text-sm italic text-[#1e3a8a]">{doc.sousTitre}</div>}
      <div className="mt-6 space-y-3">
        {doc.blocs.map((b, i) =>
          b.t === 'h' ? <h4 key={i} className="pt-2 font-semibold text-[#0b1e3f]">{b.text}</h4>
            : b.t === 'p' ? <p key={i} className="text-justify">{b.text}</p>
              : (
                <table key={i} className="w-full border-collapse text-[12.5px]">
                  <tbody>{b.rows.map(([k, v]) => <tr key={k}><td className="w-[38%] border border-[#e2e8f0] bg-[#f5efe1] px-3 py-1.5 font-semibold">{k}</td><td className="border border-[#e2e8f0] px-3 py-1.5">{v}</td></tr>)}</tbody>
                </table>
              ))}
      </div>
      <div className="mt-12 grid grid-cols-2 gap-8">
        {doc.signatures.map((s, i) => (
          <div key={i} className={s ? '' : 'invisible'}>
            <div className="font-semibold text-[#0b1e3f]">{s}</div>
            <div className="mt-14 border-t border-dashed border-[#cbd5e1] pt-1 text-[11px] text-[#94a3b8]">Nom, qualité, date et signature</div>
          </div>
        ))}
      </div>
      <div className="mt-10 border-t border-[#e2e8f0] pt-2 text-center text-[10px] text-[#94a3b8]">STYFER GROUPE · Document généré par la plateforme RH · Modèle à faire vérifier avant signature officielle</div>
    </motion.div>
  );
}
