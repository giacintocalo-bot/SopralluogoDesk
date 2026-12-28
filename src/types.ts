export type AppView = 'mail' | 'richiesta' | 'scheda' | 'articoli' | 'foto' | 'risposta' | 'archivio' | 'ente';

export type MailFolder = 'inbox' | 'sent' | 'drafts';

export type InspectionType = 'accesso' | 'recinzione' | 'cartello';

export type ArticleCategory = 'accesso' | 'recinzione' | 'pubblicita_extraurbana' | 'generale';

export type RoadSide = 'dx' | 'sx' | 'entrambi';

export type InspectionOpinion = 'favorevole' | 'contrario';

export type InspectionOutcome = 'conforme' | 'attenzione' | 'non_conforme' | 'na';

export type RequestPriority = 'normale' | 'urgente';

export type AppNotificationKind =
  | 'richiesta_inviata'
  | 'sopralluogo_salvato'
  | 'sopralluogo_inviato'
  | 'cartella_esportata';

export interface AuthUser {
  name: string;
  email: string;
  photoURL?: string | null;
}

export interface MailAttachmentMeta {
  id: string;
  name: string;
  contentType: string;
  size: number;
}

export interface MailMessage {
  id: string;
  threadId: string;
  subject: string;
  fromName: string;
  fromEmail: string;
  toHeader: string;
  dateIso: string;
  snippet: string;
  bodyHtml: string;
  bodyText: string;
  isRead: boolean;
  hasAttachments: boolean;
  attachments: MailAttachmentMeta[];
  messageIdHeader?: string;
  referencesHeader?: string;
}

export interface ArticoloViolatoItem {
  id: string;
  codice: string;
  descrizione: string;
  categoria: ArticleCategory;
}

export interface ChecklistItem {
  id: string;
  voce: string;
  esito: InspectionOutcome;
  note: string;
}

export interface SchedaSopralluogo {
  tipoIntervento: InspectionType;
  numeroPratica: string;
  intestatario: string;
  dataSopralluogo: string;
  oraSopralluogo: string;
  numeroStrada: string;
  kilometrica: string;
  lato: RoadSide;
  latitudine: string;
  longitudine: string;
  gpsPrecisioneM: number | null;
  gpsDataRilevazione: string;
  parere: InspectionOpinion;
  articoloCodice: string;
  altriMotivi: string;
  noteTecniche: string;
  checklist: ChecklistItem[];
  tecnicoRilevatore: string;
  firmaTecnicoDataUrl: string | null;
}

export interface FotoReportItem {
  id: string;
  codice: string;
  dataUrl: string;
  width: number;
  height: number;
  zona: string;
  didascalia: string;
  esito: InspectionOutcome;
  dataScatto: string;
  originalSizeBytes: number;
  compressedSizeBytes: number;
}

export interface ReplyState {
  linkedMessageId: string | null;
  linkedThreadId: string | null;
  linkedMessageIdHeader: string;
  linkedReferencesHeader: string;
  linkedMessageSubject: string;
  linkedSenderName: string;
  linkedSenderEmail: string;
  to: string;
  cc: string;
  subject: string;
  bodyText: string;
  includeScheda: boolean;
  includeFotoReport: boolean;
  photoLayout: '2up' | '1up';
}

export interface GeneratedPdfResult {
  blob: Blob;
  base64: string;
  filename: string;
  sizeBytes: number;
}

export interface SopralluogoArchiviato {
  id: string;
  folderName: string;
  createdAt: string;
  updatedAt: string;
  scheda: SchedaSopralluogo;
  photos: FotoReportItem[];
  photoLayout: '2up' | '1up';
  lastSavedFolderPath?: string;
}

export interface IntestazioneEnte {
  nomeEnte: string;
  settoreUfficio: string;
  sottotitolo: string;
  logoDataUrl: string | null;
  logoWidth: number;
  logoHeight: number;
  logoFormat: 'PNG' | 'JPEG';
}

export interface RichiestaSopralluogo {
  tipoIntervento: InspectionType;
  numeroPratica: string;
  intestatario: string;
  dataRichiesta: string;
  dataPrevista: string;
  priorita: RequestPriority;
  numeroStrada: string;
  kilometrica: string;
  lato: RoadSide;
  latitudine: string;
  longitudine: string;
  gpsPrecisioneM: number | null;
  tecnicoAssegnato: string;
  richiedenteInterno: string;
  noteOperative: string;
  destinatarioEmail: string;
  ccEmail: string;
  oggettoEmail: string;
  allegaPdf: boolean;
}

export interface AppNotification {
  id: string;
  kind: AppNotificationKind;
  title: string;
  message: string;
  createdAt: string;
  read: boolean;
  targetView?: AppView;
}

export function createDefaultIntestazioneEnte(): IntestazioneEnte {
  return {
    nomeEnte: '',
    settoreUfficio: '',
    sottotitolo: '',
    logoDataUrl: null,
    logoWidth: 0,
    logoHeight: 0,
    logoFormat: 'PNG',
  };
}

export const INSPECTION_TYPE_LABELS: Record<InspectionType, string> = {
  accesso: 'Accesso su strada provinciale',
  recinzione: 'Recinzione',
  cartello: 'Cartello pubblicitario',
};

export const INSPECTION_TYPE_SHORT: Record<InspectionType, string> = {
  accesso: 'Accesso stradale',
  recinzione: 'Recinzione',
  cartello: 'Cartello pubblicitario',
};

export const ARTICLE_CATEGORY_LABELS: Record<ArticleCategory, string> = {
  accesso: 'Accessi stradali',
  recinzione: 'Recinzioni e siepi',
  pubblicita_extraurbana: 'Pubblicità su strade extraurbane',
  generale: 'Generale / Altri sopralluoghi',
};

export const ROAD_SIDE_LABELS: Record<RoadSide, string> = {
  dx: 'Destro (DX)',
  sx: 'Sinistro (SX)',
  entrambi: 'Entrambi i lati',
};

export const OPINION_LABELS: Record<InspectionOpinion, string> = {
  favorevole: 'Favorevole',
  contrario: 'Contrario',
};

export const OUTCOME_LABELS: Record<InspectionOutcome, string> = {
  conforme: 'Conforme',
  attenzione: 'Da verificare',
  non_conforme: 'Non conforme',
  na: 'N/A',
};

export const REQUEST_PRIORITY_LABELS: Record<RequestPriority, string> = {
  normale: 'Normale',
  urgente: 'Urgente',
};

export function createDefaultArticoliViolati(): ArticoloViolatoItem[] {
  return [
    // Accessi
    {
      id: 'art-cds-22',
      codice: 'Art. 22 D.Lgs. 285/1992',
      descrizione: 'Accessi e diramazioni sulle strade pubbliche',
      categoria: 'accesso',
    },
    {
      id: 'art-reg-45',
      codice: 'Art. 45 D.P.R. 495/1992',
      descrizione: 'Accessi sulle strade extraurbane: distanze e requisiti geometrici',
      categoria: 'accesso',
    },
    {
      id: 'art-reg-46',
      codice: 'Art. 46 D.P.R. 495/1992',
      descrizione: 'Accessi nelle strade urbane e aree di visibilità',
      categoria: 'accesso',
    },
    // Recinzioni
    {
      id: 'art-cds-16',
      codice: 'Art. 16 D.Lgs. 285/1992',
      descrizione: 'Fasce di rispetto in rettilineo ed aree di visibilità fuori dai centri abitati',
      categoria: 'recinzione',
    },
    {
      id: 'art-cds-17',
      codice: 'Art. 17 D.Lgs. 285/1992',
      descrizione: 'Fasce di rispetto nelle curve fuori dai centri abitati',
      categoria: 'recinzione',
    },
    {
      id: 'art-reg-26',
      codice: 'Art. 26 D.P.R. 495/1992',
      descrizione: 'Distanze dal confine stradale per muri di cinta, recinzioni e siepi',
      categoria: 'recinzione',
    },
    {
      id: 'art-cds-29',
      codice: 'Art. 29 D.Lgs. 285/1992',
      descrizione: 'Piantagioni e siepi lungo le strade',
      categoria: 'recinzione',
    },
    // Pubblicità su strade extraurbane
    {
      id: 'art-cds-23',
      codice: 'Art. 23 D.Lgs. 285/1992',
      descrizione: 'Pubblicità sulle strade e sui veicoli: divieti generali e sicurezza',
      categoria: 'pubblicita_extraurbana',
    },
    {
      id: 'art-cds-23-c4',
      codice: 'Art. 23 c. 4 D.Lgs. 285/1992',
      descrizione: 'Obbligo di autorizzazione dell’ente proprietario sulle strade extraurbane',
      categoria: 'pubblicita_extraurbana',
    },
    {
      id: 'art-reg-47',
      codice: 'Art. 47 D.P.R. 495/1992',
      descrizione: 'Definizione dei mezzi pubblicitari (insegne, cartelli, preinsegne)',
      categoria: 'pubblicita_extraurbana',
    },
    {
      id: 'art-reg-48',
      codice: 'Art. 48 D.P.R. 495/1992',
      descrizione: 'Dimensioni dei cartelli pubblicitari fuori dai centri abitati',
      categoria: 'pubblicita_extraurbana',
    },
    {
      id: 'art-reg-49',
      codice: 'Art. 49 D.P.R. 495/1992',
      descrizione: 'Caratteristiche strutturali, cromatiche e di sicurezza dei cartelli',
      categoria: 'pubblicita_extraurbana',
    },
    {
      id: 'art-reg-50',
      codice: 'Art. 50 D.P.R. 495/1992',
      descrizione: 'Caratteristiche dei cartelli e mezzi pubblicitari luminosi o a messaggio variabile',
      categoria: 'pubblicita_extraurbana',
    },
    {
      id: 'art-reg-51-c2',
      codice: 'Art. 51 c. 2 D.P.R. 495/1992',
      descrizione: 'Distanze minime di ubicazione dei cartelli su strade extraurbane',
      categoria: 'pubblicita_extraurbana',
    },
    {
      id: 'art-reg-51-c3',
      codice: 'Art. 51 c. 3 D.P.R. 495/1992',
      descrizione: 'Divieti di posizionamento in curve, intersezioni, dossi e zone di visibilità',
      categoria: 'pubblicita_extraurbana',
    },
    {
      id: 'art-reg-52',
      codice: 'Art. 52 D.P.R. 495/1992',
      descrizione: 'Ubicazione dei mezzi pubblicitari lungo le strade e fasce di pertinenza',
      categoria: 'pubblicita_extraurbana',
    },
    {
      id: 'art-reg-53',
      codice: 'Art. 53 D.P.R. 495/1992',
      descrizione: 'Autorizzazioni, durata e obblighi del titolare per impianti pubblicitari',
      categoria: 'pubblicita_extraurbana',
    },
    // Generale
    {
      id: 'art-cds-20',
      codice: 'Art. 20 D.Lgs. 285/1992',
      descrizione: 'Occupazione della sede stradale',
      categoria: 'generale',
    },
    {
      id: 'art-cds-21',
      codice: 'Art. 21 D.Lgs. 285/1992',
      descrizione: 'Opere, depositi e cantieri stradali',
      categoria: 'generale',
    },
  ];
}

export function createChecklistForType(tipo: InspectionType): ChecklistItem[] {
  const stamp = Date.now();
  if (tipo === 'accesso') {
    return [
      { id: `chk-${stamp}-1`, voce: 'Distanza minima da intersezioni e curve', esito: 'conforme', note: '' },
      { id: `chk-${stamp}-2`, voce: 'Visibilità libera in entrata e uscita', esito: 'conforme', note: '' },
      { id: `chk-${stamp}-3`, voce: 'Distanza da altri accessi adiacenti', esito: 'conforme', note: '' },
      { id: `chk-${stamp}-4`, voce: 'Regimazione acque meteoriche e scarpate', esito: 'conforme', note: '' },
      { id: `chk-${stamp}-5`, voce: 'Pavimentazione, raggi di raccordo e larghezza imbocco', esito: 'conforme', note: '' },
    ];
  }
  if (tipo === 'recinzione') {
    return [
      { id: `chk-${stamp}-1`, voce: 'Rispetto distanza minima dal confine stradale', esito: 'conforme', note: '' },
      { id: `chk-${stamp}-2`, voce: 'Verifica altezza massima e tipologia costruttiva', esito: 'conforme', note: '' },
      { id: `chk-${stamp}-3`, voce: 'Mantenimento triangoli di visibilità in curva/incrocio', esito: 'conforme', note: '' },
      { id: `chk-${stamp}-4`, voce: 'Assenza interferenza con fossi e banchine stradali', esito: 'conforme', note: '' },
    ];
  }
  return [
    { id: `chk-${stamp}-1`, voce: 'Distanza minima dal limite della carreggiata / confine', esito: 'conforme', note: '' },
    { id: `chk-${stamp}-2`, voce: 'Distanza da altri cartelli, segnali stradali e incroci', esito: 'conforme', note: '' },
    { id: `chk-${stamp}-3`, voce: 'Dimensioni, altezza da terra e stabilità supporto', esito: 'conforme', note: '' },
    { id: `chk-${stamp}-4`, voce: 'Non confondibilità con segnaletica stradale e assenza abbagliamento', esito: 'conforme', note: '' },
  ];
}

export function createDefaultScheda(tipo: InspectionType = 'accesso'): SchedaSopralluogo {
  const today = new Date().toISOString().slice(0, 10);
  const nowTime = new Date().toTimeString().slice(0, 5);
  return {
    tipoIntervento: tipo,
    numeroPratica: '',
    intestatario: '',
    dataSopralluogo: today,
    oraSopralluogo: nowTime,
    numeroStrada: '',
    kilometrica: '',
    lato: 'dx',
    latitudine: '',
    longitudine: '',
    gpsPrecisioneM: null,
    gpsDataRilevazione: '',
    parere: 'favorevole',
    articoloCodice: '',
    altriMotivi: '',
    noteTecniche: '',
    checklist: createChecklistForType(tipo),
    tecnicoRilevatore: '',
    firmaTecnicoDataUrl: null,
  };
}

export function createDefaultRichiesta(fromScheda?: SchedaSopralluogo): RichiestaSopralluogo {
  const today = new Date().toISOString().slice(0, 10);
  return {
    tipoIntervento: fromScheda?.tipoIntervento ?? 'accesso',
    numeroPratica: fromScheda?.numeroPratica ?? '',
    intestatario: fromScheda?.intestatario ?? '',
    dataRichiesta: today,
    dataPrevista: '',
    priorita: 'normale',
    numeroStrada: fromScheda?.numeroStrada ?? '',
    kilometrica: fromScheda?.kilometrica ?? '',
    lato: fromScheda?.lato ?? 'dx',
    latitudine: fromScheda?.latitudine ?? '',
    longitudine: fromScheda?.longitudine ?? '',
    gpsPrecisioneM: fromScheda?.gpsPrecisioneM ?? null,
    tecnicoAssegnato: fromScheda?.tecnicoRilevatore ?? '',
    richiedenteInterno: '',
    noteOperative: '',
    destinatarioEmail: '',
    ccEmail: '',
    oggettoEmail: '',
    allegaPdf: true,
  };
}
