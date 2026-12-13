/**
 * Modèles de la « Bibliothèque des documents administratifs RH » de STYFER GROUPE,
 * remplis automatiquement à partir du dossier de la personne.
 */
import { AlignmentType, BorderStyle, Document, ImageRun, Packer, Paragraph, Table, TableCell, TableRow, TextRun, WidthType } from 'docx';
import { branche, fmtDate, fmtFCFA } from './constants';

export type Bloc = { t: 'h'; text: string } | { t: 'p'; text: string } | { t: 'kv'; rows: [string, string][] };
export type Doc = { titre: string; sousTitre?: string; ref: string; date: string; blocs: Bloc[]; signatures: [string, string] };

/** Champ libre à saisir avant l'émission (note de service, courrier). */
export type Champ = { k: string; label: string; long?: boolean; placeholder?: string };
export type Modele = { code: string; label: string; desc: string; pour: 'Salarié' | 'Stagiaire' | 'Tous'; champs?: Champ[] };

export const MODELES: Modele[] = [
  { code: 'CT', label: 'Contrat de travail', desc: 'Trame CDI / CDD · modèle 01', pour: 'Salarié' },
  { code: 'CS', label: 'Convention de stage', desc: 'Stage encadré · modèle 02', pour: 'Stagiaire' },
  { code: 'FP', label: 'Fiche de poste', desc: 'Missions et compétences · modèle 03', pour: 'Tous' },
  { code: 'DA', label: "Décision d'affectation", desc: 'Affectation en branche · modèle 04', pour: 'Tous' },
  {
    code: 'NS', label: 'Note de service', desc: 'Consignes internes · modèle 05', pour: 'Tous',
    champs: [
      { k: 'destinataires', label: 'Destinataires', placeholder: 'Par défaut : personnel de la branche' },
      { k: 'objet', label: 'Objet', placeholder: 'Ex. : horaires de la formation générale' },
      { k: 'contexte', label: 'Contexte et objectif', long: true },
      { k: 'consignes', label: 'Dispositions / consignes', long: true },
      { k: 'application', label: "Date d'application et modalités", placeholder: 'Ex. : à compter du 01/07/2027' },
    ],
  },
  { code: 'AT', label: 'Attestation de travail', desc: 'Délivrée à la demande · modèle 06', pour: 'Salarié' },
  { code: 'AS', label: 'Attestation de stage', desc: 'Fin de stage · modèle 07', pour: 'Stagiaire' },
  {
    code: 'CR', label: 'Courrier administratif', desc: 'Courrier RH nominatif · modèle 08', pour: 'Tous',
    champs: [
      { k: 'objet', label: 'Objet', placeholder: 'Ex. : convocation à un entretien' },
      { k: 'corps', label: 'Texte du courrier', long: true, placeholder: 'Exposé des faits, puis demande ou décision' },
    ],
  },
];

/** Missions types par branche, à ajuster sur la fiche de poste. */
const MISSIONS: Record<string, [string, string][]> = {
  DIRECTION: [['Coordonner les dossiers et les circuits de validation', 'Décisions préparées, datées et classées'], ['Préparer les rapports et tableaux de bord', 'Rapport mensuel remis à la direction'], ['Assurer le suivi administratif et le classement', 'Dossiers complets et à jour']],
  IMMOBILIER: [['Accueillir et orienter les clients et prospects', 'Demandes enregistrées et traitées'], ['Suivre les biens, visites et dossiers locatifs', 'Planning et dossiers à jour'], ['Rendre compte de l’activité au responsable', 'Point hebdomadaire réalisé']],
  AUTO: [['Accueillir les clients et enregistrer les demandes', 'Fiches de demande complètes'], ['Suivre les véhicules, entretiens et documents', 'État du parc tenu à jour'], ['Appliquer les consignes de sécurité', 'Aucun incident non signalé']],
  ENERGIE: [['Suivre les approvisionnements et les stocks', 'Écarts de stock signalés'], ['Appliquer strictement les règles de sécurité', 'Consignes respectées et contrôlées'], ['Rendre compte des opérations au responsable', 'Point hebdomadaire réalisé']],
  SERVICE: [['Exécuter les prestations confiées aux clients', 'Prestations réalisées dans les délais'], ['Assurer la relation et le suivi client', 'Réclamations traitées'], ['Rendre compte de l’activité au responsable', 'Point hebdomadaire réalisé']],
};

const EMPLOYEUR = 'STYFER GROUPE';
const SIGNATAIRE = 'Le Directeur général chargé des ressources humaines et de la communication';

export function buildDoc(code: string, p: any, ref: string, today: string, x: Record<string, string> = {}): Doc {
  const nom = `${p.sexe === 'F' ? 'Madame' : 'Monsieur'} ${p.prenom} ${p.nom}`;
  const br = branche(p.branche).label;
  const tuteur = p.encadreur_nom ? `${p.encadreur_prenom} ${p.encadreur_nom}` : '—';
  const base = { ref, date: fmtDate(today) };
  const v = (k: string, defaut = '—') => x[k]?.trim() || defaut;
  switch (code) {
    case 'FP':
      return {
        ...base, titre: 'FICHE DE POSTE', sousTitre: p.fonction,
        blocs: [
          { t: 'kv', rows: [['Intitulé du poste', p.fonction], ['Branche / service', br], ['Titulaire', `${p.prenom} ${p.nom}`], ['Supérieur direct', tuteur], ['Lieu de travail', 'Brazzaville'], ["Date d'effet", fmtDate(p.date_entree)]] },
          { t: 'h', text: '1. Finalité du poste' },
          { t: 'p', text: `Contribuer au bon fonctionnement de la branche ${br} de ${EMPLOYEUR} en exécutant les missions ci-dessous dans le respect des procédures, de la sécurité et de la confidentialité.` },
          { t: 'h', text: '2. Missions principales et résultats attendus' },
          { t: 'kv', rows: MISSIONS[p.branche] ?? MISSIONS.DIRECTION },
          { t: 'h', text: '3. Responsabilités et limites' },
          { t: 'p', text: p.statut === 'Stagiaire'
            ? "Activités d'observation et d'apprentissage encadrées par le tuteur. Le stagiaire ne se voit confier seul ni caisse, ni stock sensible, ni véhicule, ni mission à risque."
            : 'Le titulaire agit dans la limite des consignes reçues ; toute décision engageant l’entreprise est soumise à l’autorité habilitée.' },
          { t: 'h', text: '4. Relations de travail' },
          { t: 'kv', rows: [['Relations internes', `Responsable direct, équipe ${br}, Direction RH`], ['Relations externes', 'Clients, partenaires et fournisseurs de la branche, selon les consignes']] },
          { t: 'h', text: '5. Compétences requises' },
          { t: 'p', text: `${p.formation ? `Formation : ${p.formation}. ` : ''}Sens de l'organisation, communication professionnelle, ponctualité, respect des procédures et de la confidentialité.` },
          { t: 'h', text: '6. Conditions et moyens de travail' },
          { t: 'p', text: 'Horaires et moyens définis par le responsable de branche conformément au règlement intérieur. Le matériel remis reste la propriété de l’entreprise.' },
        ],
        signatures: ['Le responsable / la Direction RH', 'Le titulaire (prise de connaissance)'],
      };
    case 'NS':
      return {
        ...base, titre: 'NOTE DE SERVICE', sousTitre: `N° ${ref.split('-').pop()} / STYFER / ${today.slice(0, 4)}`,
        blocs: [
          { t: 'kv', rows: [['Émetteur', 'Direction des ressources humaines et de la communication'], ['Destinataires', v('destinataires', `Personnel de la branche ${br}`)], ['Objet', v('objet')]] },
          { t: 'h', text: '1. Contexte et objectif' },
          { t: 'p', text: v('contexte') },
          { t: 'h', text: '2. Dispositions / consignes' },
          { t: 'p', text: v('consignes') },
          { t: 'h', text: "3. Date d'application et modalités" },
          { t: 'p', text: v('application', `À compter du ${fmtDate(today)}.`) },
          { t: 'h', text: '4. Contact pour toute question' },
          { t: 'p', text: `Direction RH · ${p.prenom} ${p.nom} est désigné(e) comme personne relais (${p.telephone ?? '—'}).` },
          { t: 'p', text: 'La présente note ne peut déroger aux textes, contrats ou règles supérieures applicables.' },
        ],
        signatures: ["L'émetteur", 'Accusé de réception / diffusion'],
      };
    case 'CR':
      return {
        ...base, titre: 'COURRIER ADMINISTRATIF',
        blocs: [
          { t: 'p', text: `Brazzaville, le ${fmtDate(today)}` },
          { t: 'kv', rows: [["À l'attention de", nom], ['Fonction / service', `${p.fonction} · ${br}`], ['Adresse', p.adresse ?? '—'], ['Objet', v('objet')]] },
          { t: 'p', text: `${p.sexe === 'F' ? 'Madame' : 'Monsieur'},` },
          ...v('corps').split(/\n+/).map((text): Bloc => ({ t: 'p', text })),
          { t: 'p', text: `Nous vous prions d'agréer, ${p.sexe === 'F' ? 'Madame' : 'Monsieur'}, l'expression de nos salutations distinguées.` },
        ],
        signatures: ['', `${SIGNATAIRE}`],
      };
    case 'CT':
      return {
        ...base, titre: 'CONTRAT DE TRAVAIL', sousTitre: p.type_contrat === 'CDI' ? 'À durée indéterminée' : 'À durée déterminée',
        blocs: [
          { t: 'p', text: `Entre l'employeur ${EMPLOYEUR}, établi à Brazzaville (République du Congo), représenté par le Directeur général chargé des ressources humaines, d'une part,` },
          { t: 'p', text: `Et ${nom}, né(e) le ${fmtDate(p.date_naissance)}, demeurant ${p.adresse ?? '—'}, téléphone ${p.telephone ?? '—'}, d'autre part,` },
          { t: 'p', text: 'Il a été convenu ce qui suit :' },
          { t: 'h', text: 'Article 1 – Nature et objet du contrat' },
          { t: 'p', text: `Le présent contrat est conclu sous la forme d'un ${p.type_contrat}${p.date_fin ? ` prenant fin le ${fmtDate(p.date_fin)}` : ''}.` },
          { t: 'h', text: 'Article 2 – Emploi et classification' },
          { t: 'kv', rows: [['Fonction', p.fonction], ['Branche / service', br], ['Supérieur hiérarchique', tuteur]] },
          { t: 'h', text: "Article 3 – Lieu et date de prise d'effet" },
          { t: 'kv', rows: [['Lieu de travail', 'Brazzaville'], ['Date de début', fmtDate(p.date_entree)], ['Date de fin', p.date_fin ? fmtDate(p.date_fin) : 'Sans objet (CDI)']] },
          { t: 'h', text: 'Article 4 – Rémunération' },
          { t: 'p', text: `Le salarié percevra un salaire brut mensuel de ${p.salaire != null ? fmtFCFA(p.salaire) : '………………… FCFA (à compléter par la Direction RH)'}, payé mensuellement par virement.` },
          { t: 'h', text: 'Article 5 – Obligations professionnelles' },
          { t: 'p', text: 'Le salarié exerce ses fonctions avec diligence, respecte les consignes licites, les règles de santé et sécurité, la confidentialité et les procédures internes régulièrement portées à sa connaissance.' },
          { t: 'h', text: 'Article 6 – Congés, absences et fin du contrat' },
          { t: 'p', text: 'Les droits et formalités sont ceux prévus par le Code du travail de la République du Congo et la convention collective applicable. Toute modification substantielle est formalisée par écrit.' },
          { t: 'p', text: `Fait à Brazzaville, le ${fmtDate(today)}, en deux exemplaires.` },
        ],
        signatures: ["Pour l'employeur", 'Le salarié (lu et approuvé)'],
      };
    case 'CS':
      return {
        ...base, titre: 'CONVENTION DE STAGE', sousTitre: 'Stage vacances 2027 – juillet à septembre',
        blocs: [
          { t: 'kv', rows: [['Organisme d’accueil', `${EMPLOYEUR}, Brazzaville`], ['Stagiaire', nom], ['Établissement', p.etablissement ?? '—'], ['Formation', p.formation ?? '—']] },
          { t: 'h', text: 'Article 1 – Objet pédagogique' },
          { t: 'p', text: `Permettre au stagiaire de découvrir le fonctionnement de ${EMPLOYEUR} et de la branche ${br}, d'acquérir des compétences professionnelles et de faire l'objet d'une évaluation structurée. Le stage ne constitue pas une promesse d'embauche.` },
          { t: 'h', text: 'Article 2 – Durée et lieu' },
          { t: 'kv', rows: [['Date de début', fmtDate(p.date_entree)], ['Date de fin', fmtDate(p.date_fin)], ['Lieu', 'Brazzaville']] },
          { t: 'h', text: 'Article 3 – Encadrement et activités' },
          { t: 'kv', rows: [['Tuteur', tuteur], ['Branche / service', br], ['Activités', p.fonction]] },
          { t: 'h', text: 'Article 4 – Organisation et suivi' },
          { t: 'p', text: 'Formation générale commune en juillet, affectation en branche, évaluation intermédiaire en août et évaluation finale en septembre selon la grille communiquée au stagiaire.' },
          { t: 'h', text: 'Article 5 – Conditions matérielles' },
          { t: 'p', text: `Gratification mensuelle : ${p.salaire != null ? fmtFCFA(p.salaire) : '………………… FCFA (à compléter par la Direction RH)'}. Le stagiaire ne se voit confier seul ni caisse, ni stock sensible, ni véhicule, ni mission à risque.` },
          { t: 'h', text: 'Article 6 – Confidentialité et bilan' },
          { t: 'p', text: "Le stagiaire respecte les consignes de sécurité et la confidentialité. Une attestation de stage est délivrée après vérification des dates et activités réalisées." },
        ],
        signatures: ["Pour l'organisme d'accueil", 'Le stagiaire'],
      };
    case 'DA':
      return {
        ...base, titre: "DÉCISION D'AFFECTATION",
        blocs: [
          { t: 'p', text: `La Direction de ${EMPLOYEUR}, représentée par le Directeur général chargé des ressources humaines et de la communication, décide :` },
          { t: 'kv', rows: [['Article 1 – Identité', nom], ['Article 2 – Fonction / poste', p.fonction], ['Article 3 – Branche / service', br], ['Article 4 – Responsable direct', tuteur], ["Article 5 – Lieu d'affectation", 'Brazzaville'], ["Article 6 – Date de prise d'effet", fmtDate(p.date_entree)]] },
          { t: 'p', text: 'La présente décision ne modifie pas à elle seule les éléments essentiels du contrat. Toute modification contractuelle nécessaire est formalisée conformément aux règles applicables.' },
          { t: 'p', text: `Fait à Brazzaville, le ${fmtDate(today)}.` },
        ],
        signatures: ['Autorité habilitée', 'Personne concernée – accusé de réception'],
      };
    case 'AT':
      return {
        ...base, titre: 'ATTESTATION DE TRAVAIL',
        blocs: [
          { t: 'p', text: `Je soussigné, ${SIGNATAIRE.toLowerCase()}, agissant pour le compte de ${EMPLOYEUR}, atteste que :` },
          { t: 'kv', rows: [['Madame / Monsieur', `${p.prenom} ${p.nom}`], ['Exerce les fonctions de', p.fonction], ['Au sein de', br], ['Depuis le', `${fmtDate(p.date_entree)} à ce jour`]] },
          { t: 'p', text: "La présente attestation est délivrée à l'intéressé(e), à sa demande, pour servir et valoir ce que de droit." },
          { t: 'p', text: `Fait à Brazzaville, le ${fmtDate(today)}.` },
        ],
        signatures: ['', "Signature et cachet de l'employeur"],
      };
    default:
      return {
        ...base, titre: 'ATTESTATION DE STAGE',
        blocs: [
          { t: 'p', text: `Je soussigné, ${SIGNATAIRE.toLowerCase()}, agissant pour le compte de ${EMPLOYEUR}, atteste que :` },
          { t: 'kv', rows: [['Madame / Monsieur', `${p.prenom} ${p.nom}`], ['A effectué un stage au sein de', EMPLOYEUR], ['Branche / service', br], ['Période', `du ${fmtDate(p.date_entree)} au ${fmtDate(p.date_fin)}`], ["Sous l'encadrement de", tuteur]] },
          { t: 'h', text: 'Principales activités réalisées' },
          { t: 'p', text: `Formation générale commune (culture d'entreprise, relation client, sécurité), puis immersion pratique encadrée : ${p.fonction.replace('Stagiaire – ', '')}.` },
          { t: 'p', text: 'La présente attestation constate la période et les activités de stage indiquées ci-dessus.' },
          { t: 'p', text: `Fait à Brazzaville, le ${fmtDate(today)}.` },
        ],
        signatures: ['', "Signature et cachet de l'organisme"],
      };
  }
}

/** Génère un fichier Word (.docx) à partir du document rempli. */
export async function toDocx(doc: Doc): Promise<Blob> {
  const logo = await fetch('/logo-styfer-light.png').then((r) => r.arrayBuffer());
  const accent = '1E3A8A'; // bleu nuit de la marque
  const navy = '0B1E3F';
  const children: (Paragraph | Table)[] = [
    new Paragraph({ children: [new ImageRun({ data: logo, type: 'png', transformation: { width: 190, height: 54 } })] }),
    new Paragraph({ children: [new TextRun({ text: `Référence : ${doc.ref}     Date : ${doc.date}`, size: 18, color: '666666' })], spacing: { after: 300 }, border: { bottom: { style: BorderStyle.SINGLE, size: 8, color: accent } } }),
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 200 }, children: [new TextRun({ text: doc.titre, bold: true, size: 32, color: navy })] }),
  ];
  if (doc.sousTitre) children.push(new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: doc.sousTitre, italics: true, color: accent })] }));
  children.push(new Paragraph({ text: '' }));
  for (const b of doc.blocs) {
    if (b.t === 'h') children.push(new Paragraph({ spacing: { before: 200, after: 80 }, children: [new TextRun({ text: b.text, bold: true, color: navy })] }));
    else if (b.t === 'p') children.push(new Paragraph({ spacing: { after: 120 }, alignment: AlignmentType.JUSTIFIED, children: [new TextRun({ text: b.text, size: 21 })] }));
    else
      children.push(new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: b.rows.map(([k, v]) => new TableRow({
          children: [
            new TableCell({ width: { size: 35, type: WidthType.PERCENTAGE }, shading: { fill: 'F5EFE1' }, children: [new Paragraph({ children: [new TextRun({ text: k, bold: true, size: 20 })] })] }),
            new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: v ?? '—', size: 20 })] })] }),
          ],
        })),
      }));
  }
  children.push(new Paragraph({ text: '', spacing: { before: 400 } }));
  children.push(new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: { top: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' }, bottom: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' }, left: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' }, right: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' }, insideHorizontal: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' }, insideVertical: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' } },
    rows: [new TableRow({ children: doc.signatures.map((s) => new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: s, bold: true, size: 20 })] }), new Paragraph({ children: [new TextRun({ text: 'Nom, qualité, date et signature', size: 16, color: '888888' })] })] })) })],
  }));
  const d = new Document({ sections: [{ children }] });
  return Packer.toBlob(d);
}
