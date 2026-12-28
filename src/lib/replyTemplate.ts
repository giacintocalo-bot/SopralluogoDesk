import {
  INSPECTION_TYPE_LABELS,
  OPINION_LABELS,
  REQUEST_PRIORITY_LABELS,
  ROAD_SIDE_LABELS,
  type IntestazioneEnte,
  type RichiestaSopralluogo,
  type SchedaSopralluogo,
} from '../types';
import { formatItalianDate } from './imageUtils';
import {
  buildGoogleMapsNavUrl,
  buildGoogleMapsViewUrl,
  formatCoordPair,
} from './geoUtils';

export function buildReplyTemplate(params: {
  senderName?: string;
  scheda: SchedaSopralluogo;
  includeScheda: boolean;
  includeFotoReport: boolean;
  photoCount: number;
}): string {
  const { senderName, scheda, includeScheda, includeFotoReport, photoCount } = params;
  const greeting = senderName?.trim() ? `Gentile ${senderName.trim()},` : 'Buongiorno,';
  const dateLabel = formatItalianDate(scheda.dataSopralluogo);
  const typeLabel = INSPECTION_TYPE_LABELS[scheda.tipoIntervento];
  const practiceLabel = scheda.numeroPratica.trim() || 'non indicato';
  const holderLabel = scheda.intestatario.trim() || 'non indicato';

  const locationParts = [
    scheda.numeroStrada.trim() ? `Strada: ${scheda.numeroStrada.trim()}` : null,
    scheda.kilometrica.trim() ? `Km ${scheda.kilometrica.trim()}` : null,
    `Lato ${ROAD_SIDE_LABELS[scheda.lato]}`,
  ].filter(Boolean);

  const gpsLine =
    scheda.latitudine.trim() && scheda.longitudine.trim()
      ? `Coordinate GPS: ${scheda.latitudine.trim()}, ${scheda.longitudine.trim()}`
      : null;

  const lines: string[] = [
    greeting,
    '',
    `si trasmette la scheda di sopralluogo eseguita in data ${dateLabel} relativa alla pratica in oggetto:`,
    `- Numero pratica: ${practiceLabel}`,
    `- Intestatario: ${holderLabel}`,
    `- Tipologia: ${typeLabel}`,
    `- Ubicazione: ${locationParts.join(' · ')}`,
  ];

  if (gpsLine) {
    lines.push(`- ${gpsLine}`);
  }

  lines.push('', `Parere: ${OPINION_LABELS[scheda.parere].toUpperCase()}.`);

  if (scheda.parere === 'contrario') {
    if (scheda.articoloCodice.trim()) {
      lines.push(`Articolo del Codice della Strada violato: ${scheda.articoloCodice.trim()}`);
    }
    if (scheda.altriMotivi.trim()) {
      lines.push(`Altri motivi / osservazioni:\n${scheda.altriMotivi.trim()}`);
    }
  } else if (scheda.noteTecniche.trim()) {
    lines.push(`Note tecniche:\n${scheda.noteTecniche.trim()}`);
  }

  const attachmentsList: string[] = [];
  if (includeScheda) {
    attachmentsList.push('- Scheda di sopralluogo (PDF)');
  }
  if (includeFotoReport && photoCount > 0) {
    attachmentsList.push(`- Report fotografico (${photoCount} ${photoCount === 1 ? 'foto' : 'foto'}, PDF)`);
  }

  if (attachmentsList.length > 0) {
    lines.push('', 'Documenti allegati:', ...attachmentsList);
  }

  const signOff = [
    'Cordiali saluti,',
    scheda.tecnicoRilevatore.trim() || "L'Ufficio Tecnico",
  ].join('\n');

  lines.push('', signOff);
  return lines.join('\n');
}

export function buildRichiestaEmailSubject(richiesta: RichiestaSopralluogo): string {
  const prefix = richiesta.priorita === 'urgente' ? '[URGENTE] ' : '';
  const parts = [
    'Richiesta sopralluogo',
    richiesta.numeroPratica.trim() ? `Prat. ${richiesta.numeroPratica.trim()}` : null,
    richiesta.numeroStrada.trim() ? richiesta.numeroStrada.trim() : null,
    richiesta.kilometrica.trim() ? `Km ${richiesta.kilometrica.trim()}` : null,
  ].filter(Boolean);
  return `${prefix}${parts.join(' — ')}`;
}

export function buildRichiestaEmailBody(
  richiesta: RichiestaSopralluogo,
  ente?: IntestazioneEnte,
): string {
  const coordsFormatted = formatCoordPair(richiesta.latitudine, richiesta.longitudine);
  const navUrl = buildGoogleMapsNavUrl(richiesta.latitudine, richiesta.longitudine);
  const viewUrl = buildGoogleMapsViewUrl(richiesta.latitudine, richiesta.longitudine);

  const locationParts = [
    richiesta.numeroStrada.trim() ? `Strada: ${richiesta.numeroStrada.trim()}` : null,
    richiesta.kilometrica.trim() ? `Km ${richiesta.kilometrica.trim()}` : null,
    `Lato ${ROAD_SIDE_LABELS[richiesta.lato]}`,
  ].filter(Boolean);

  const headerOffice = [ente?.nomeEnte?.trim(), ente?.settoreUfficio?.trim()].filter(Boolean).join(' — ');
  const greeting = richiesta.tecnicoAssegnato.trim()
    ? `Gentile ${richiesta.tecnicoAssegnato.trim()},`
    : 'Buongiorno,';

  const lines: string[] = [
    ...(headerOffice ? [headerOffice, ''] : []),
    greeting,
    '',
    'si trasmette la scheda riepilogativa di richiesta sopralluogo:',
    `- Numero pratica: ${richiesta.numeroPratica.trim() || 'non indicato'}`,
    `- Intestatario: ${richiesta.intestatario.trim() || 'non indicato'}`,
    `- Tipologia: ${INSPECTION_TYPE_LABELS[richiesta.tipoIntervento]}`,
    `- Priorità: ${REQUEST_PRIORITY_LABELS[richiesta.priorita].toUpperCase()}`,
    `- Data richiesta: ${formatItalianDate(richiesta.dataRichiesta)}`,
  ];

  if (richiesta.dataPrevista) {
    lines.push(`- Data prevista sopralluogo: ${formatItalianDate(richiesta.dataPrevista)}`);
  }

  lines.push(`- Ubicazione: ${locationParts.join(' · ')}`);

  if (coordsFormatted && navUrl && viewUrl) {
    lines.push(
      '',
      'COORDINATE GPS E NAVIGAZIONE GOOGLE MAPS:',
      `- Coordinate (WGS84): ${coordsFormatted}`,
      `- Avvia navigazione Google Maps: ${navUrl}`,
      `- Visualizza posizione su mappa: ${viewUrl}`,
    );
  } else {
    lines.push('', 'Coordinate GPS: non ancora indicate.');
  }

  if (richiesta.noteOperative.trim()) {
    lines.push('', `Note operative:\n${richiesta.noteOperative.trim()}`);
  }

  if (richiesta.allegaPdf) {
    lines.push('', 'In allegato: Scheda di richiesta sopralluogo (PDF) con link diretto Google Maps.');
  }

  const signOff = [
    'Cordiali saluti,',
    richiesta.richiedenteInterno.trim() || ente?.settoreUfficio?.trim() || "L'Ufficio Tecnico",
  ].join('\n');

  lines.push('', signOff);
  return lines.join('\n');
}
