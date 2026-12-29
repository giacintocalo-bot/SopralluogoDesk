export type AppView = 'richiesta' | 'scheda' | 'articoli' | 'foto' | 'risposta' | 'archivio' | 'ente';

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
  to: string;
  cc: string;
  subject: string;
  bodyText: string;
  includeScheda: boolean;
  includeFotoReport: boolean;
  unifiedPdf?: boolean;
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
    // Accessi (da file Articoli_violati_Accessi)
    {
      id: 'art-acc-26-c4-b',
      codice: 'Art. 26 Comma 4 Lett. B)',
      descrizione: 'Realizzazione a meno di mt. 3 dalle pertinenze stradali.',
      categoria: 'accesso',
    },
    {
      id: 'art-acc-45-c3',
      codice: 'Art. 45 Comma 3',
      descrizione: 'Distanza inferiore di mt. 100 da altri accessi esistenti.',
      categoria: 'accesso',
    },
    {
      id: 'art-acc-45-c6',
      codice: 'Art. 45 Comma 6',
      descrizione:
        'Scarsa visibilità della zona di svincolo in quanto il tratto di strada presenta un andamento curvilineo.',
      categoria: 'accesso',
    },
    // Pubblicità (da file Articoli_Violati_Pubblicita)
    {
      id: 'art-pub-51-c2-a',
      codice: 'Art. 51 Comma 2 Lettera a)',
      descrizione: '3 m dal limite della carreggiata.',
      categoria: 'pubblicita_extraurbana',
    },
    {
      id: 'art-pub-51-c2-b',
      codice: 'Art. 51 Comma 2 Lettera b)',
      descrizione: '100 m dagli altri cartelli e mezzi pubblicitari.',
      categoria: 'pubblicita_extraurbana',
    },
    {
      id: 'art-pub-51-c2-c',
      codice: 'Art. 51 Comma 2 Lettera c)',
      descrizione: '250 m prima dei segnali stradali di pericolo e di prescrizione.',
      categoria: 'pubblicita_extraurbana',
    },
    {
      id: 'art-pub-51-c2-d',
      codice: 'Art. 51 Comma 2 Lettera d)',
      descrizione: '150 m dopo i segnali stradali di pericolo e di prescrizione.',
      categoria: 'pubblicita_extraurbana',
    },
    {
      id: 'art-pub-51-c2-e',
      codice: 'Art. 51 Comma 2 Lettera e)',
      descrizione: '150 m prima dei segnali di indicazione.',
      categoria: 'pubblicita_extraurbana',
    },
    {
      id: 'art-pub-51-c2-f',
      codice: 'Art. 51 Comma 2 Lettera f)',
      descrizione: '100 m dopo i segnali di indicazione.',
      categoria: 'pubblicita_extraurbana',
    },
    {
      id: 'art-pub-51-c2-g',
      codice: 'Art. 51 Comma 2 Lettera g)',
      descrizione:
        "100 m dal punto di tangenza delle curve come definite all'articolo 3, comma 1, punto 20), del codice.",
      categoria: 'pubblicita_extraurbana',
    },
    {
      id: 'art-pub-51-c2-h',
      codice: 'Art. 51 Comma 2 Lettera h)',
      descrizione: '250 m prima delle intersezioni.',
      categoria: 'pubblicita_extraurbana',
    },
    {
      id: 'art-pub-51-c2-i',
      codice: 'Art. 51 Comma 2 Lettera i)',
      descrizione: '100 m dopo le intersezioni.',
      categoria: 'pubblicita_extraurbana',
    },
    {
      id: 'art-pub-51-c2-l',
      codice: 'Art. 51 Comma 2 Lettera l)',
      descrizione: '200 m dagli imbocchi delle gallerie.',
      categoria: 'pubblicita_extraurbana',
    },
    {
      id: 'art-pub-51-c3-a',
      codice: 'Art. 51 Comma 3 Lettera a)',
      descrizione:
        'Sulle corsie esterne alle carreggiate, sulle cunette e sulle pertinenze di esercizio delle strade che risultano comprese tra carreggiate contigue.',
      categoria: 'pubblicita_extraurbana',
    },
    {
      id: 'art-pub-51-c3-b',
      codice: 'Art. 51 Comma 3 Lettera b)',
      descrizione: 'In corrispondenza delle intersezioni.',
      categoria: 'pubblicita_extraurbana',
    },
    {
      id: 'art-pub-51-c3-c',
      codice: 'Art. 51 Comma 3 Lettera c)',
      descrizione:
        "Lungo le curve come definite all'articolo 3, comma 1, punto 20), del codice e su tutta l'area compresa tra la curva stessa e la corda tracciata tra i due punti di tangenza.",
      categoria: 'pubblicita_extraurbana',
    },
    {
      id: 'art-pub-51-c3-d',
      codice: 'Art. 51 Comma 3 Lettera d)',
      descrizione:
        'Sulle scarpate stradali sovrastanti la carreggiata in terreni di qualsiasi natura e pendenza superiore a 45°.',
      categoria: 'pubblicita_extraurbana',
    },
    {
      id: 'art-pub-51-c3-e',
      codice: 'Art. 51 Comma 3 Lettera e)',
      descrizione: 'In corrispondenza dei raccordi verticali concavi e convessi segnalati.',
      categoria: 'pubblicita_extraurbana',
    },
    {
      id: 'art-pub-51-c3-f',
      codice: 'Art. 51 Comma 3 Lettera f)',
      descrizione: 'Sui ponti e sottoponti non ferroviari.',
      categoria: 'pubblicita_extraurbana',
    },
    {
      id: 'art-pub-51-c3-g',
      codice: 'Art. 51 Comma 3 Lettera g)',
      descrizione: 'Sui cavalcavia stradali e loro rampe.',
      categoria: 'pubblicita_extraurbana',
    },
    {
      id: 'art-pub-51-c3-h',
      codice: 'Art. 51 Comma 3 Lettera h)',
      descrizione:
        'Sui parapetti stradali, sulle barriere di sicurezza e sugli altri dispositivi laterali di protezione e di segnalamento.',
      categoria: 'pubblicita_extraurbana',
    },
    {
      id: 'art-pub-51-c4-a',
      codice: 'Art. 51 Comma 4 Lettera a)',
      descrizione:
        '50 m, lungo le strade urbane di scorrimento e le strade urbane di quartiere, prima dei segnali stradali di pericolo e di prescrizione, degli impianti semaforici e delle intersezioni.',
      categoria: 'pubblicita_extraurbana',
    },
    {
      id: 'art-pub-51-c4-b',
      codice: 'Art. 51 Comma 4 Lettera b)',
      descrizione:
        '30 m, lungo le strade locali, prima dei segnali stradali di pericolo e di prescrizione, degli impianti semaforici e delle intersezioni.',
      categoria: 'pubblicita_extraurbana',
    },
    {
      id: 'art-pub-51-c4-c',
      codice: 'Art. 51 Comma 4 Lettera c)',
      descrizione:
        '25 m dagli altri cartelli e mezzi pubblicitari, dai segnali di indicazione e dopo i segnali stradali di pericolo e di prescrizione, gli impianti semaforici e le intersezioni.',
      categoria: 'pubblicita_extraurbana',
    },
    {
      id: 'art-pub-51-c4-d',
      codice: 'Art. 51 Comma 4 Lettera d)',
      descrizione: '100 m dagli imbocchi delle gallerie.',
      categoria: 'pubblicita_extraurbana',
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
