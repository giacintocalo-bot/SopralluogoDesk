import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  INSPECTION_TYPE_LABELS,
  OPINION_LABELS,
  OUTCOME_LABELS,
  REQUEST_PRIORITY_LABELS,
  ROAD_SIDE_LABELS,
  type FotoReportItem,
  type GeneratedPdfResult,
  type InspectionOutcome,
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

const SLATE_900: [number, number, number] = [15, 23, 42];
const SLATE_700: [number, number, number] = [51, 65, 85];
const SLATE_500: [number, number, number] = [100, 116, 139];
const SLATE_200: [number, number, number] = [226, 232, 240];
const SLATE_50: [number, number, number] = [248, 250, 252];
const COBALT_700: [number, number, number] = [29, 78, 216];
const GREEN_700: [number, number, number] = [21, 128, 61];
const RED_700: [number, number, number] = [185, 28, 28];

function outcomeColor(outcome: InspectionOutcome): [number, number, number] {
  switch (outcome) {
    case 'conforme':
      return GREEN_700;
    case 'attenzione':
      return [180, 83, 9];
    case 'non_conforme':
      return RED_700;
    default:
      return SLATE_500;
  }
}

function slugifyCode(raw: string): string {
  const cleaned = raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return cleaned || 'PRATICA';
}

function hasEntityHeader(ente?: IntestazioneEnte): boolean {
  if (!ente) return false;
  return Boolean(
    ente.logoDataUrl || ente.nomeEnte.trim() || ente.settoreUfficio.trim() || ente.sottotitolo.trim(),
  );
}

function drawLogoFitted(
  doc: jsPDF,
  ente: IntestazioneEnte,
  x: number,
  y: number,
  boxW: number,
  boxH: number,
): number {
  if (!ente.logoDataUrl) return 0;
  const ratio = ente.logoWidth > 0 && ente.logoHeight > 0 ? ente.logoWidth / ente.logoHeight : 1;
  let drawW = boxW;
  let drawH = boxW / ratio;
  if (drawH > boxH) {
    drawH = boxH;
    drawW = boxH * ratio;
  }
  const offsetY = y + (boxH - drawH) / 2;
  try {
    doc.addImage(ente.logoDataUrl, ente.logoFormat, x, offsetY, drawW, drawH, undefined, 'FAST');
    return drawW;
  } catch {
    return 0;
  }
}

function drawEntityMasthead(
  doc: jsPDF,
  marginX: number,
  contentWidth: number,
  ente: IntestazioneEnte,
): number {
  const startY = 8.5;
  const logoMaxW = 24;
  const logoMaxH = 15;
  const drawnW = drawLogoFitted(doc, ente, marginX, startY, logoMaxW, logoMaxH);
  const textX = drawnW > 0 ? marginX + drawnW + 4 : marginX;

  let textY = startY + 4.8;
  if (ente.nomeEnte.trim()) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(...SLATE_900);
    doc.text(ente.nomeEnte.trim().slice(0, 80), textX, textY);
    textY += 4.3;
  }
  if (ente.settoreUfficio.trim()) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(...SLATE_700);
    doc.text(ente.settoreUfficio.trim().slice(0, 100), textX, textY);
    textY += 3.8;
  }
  if (ente.sottotitolo.trim()) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(...SLATE_500);
    doc.text(ente.sottotitolo.trim().slice(0, 100), textX, textY);
    textY += 3.4;
  }

  const dividerY = Math.max(startY + (drawnW > 0 ? logoMaxH + 2 : 0), textY + 1.2);
  doc.setDrawColor(...SLATE_200);
  doc.line(marginX, dividerY, marginX + contentWidth, dividerY);
  return dividerY + 4;
}

function finalizePdf(doc: jsPDF, filename: string, ente?: IntestazioneEnte): GeneratedPdfResult {
  const totalPages = doc.getNumberOfPages();
  const footerLeft = ente?.nomeEnte.trim()
    ? `${ente.nomeEnte.trim()} — Scheda uso interno ufficio`
    : 'Scheda uso interno ufficio — Strade Provinciali';
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...SLATE_500);
    doc.setDrawColor(...SLATE_200);
    doc.line(14, 284, 196, 284);
    doc.text(footerLeft, 14, 289);
    doc.text(`Pagina ${i} di ${totalPages}`, 196, 289, { align: 'right' });
  }

  const blob = doc.output('blob');
  const dataUri = doc.output('datauristring');
  const base64 = dataUri.split(',')[1] ?? '';
  return {
    blob,
    base64,
    filename,
    sizeBytes: blob.size,
  };
}

function drawSchedaPages(
  doc: jsPDF,
  sheet: SchedaSopralluogo,
  ente?: IntestazioneEnte,
): void {
  const marginX = 14;
  const contentWidth = 182;

  // Top accent bar
  doc.setFillColor(...COBALT_700);
  doc.rect(0, 0, 210, 4, 'F');

  const topY = hasEntityHeader(ente) && ente ? drawEntityMasthead(doc, marginX, contentWidth, ente) : 10;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(...SLATE_900);
  doc.text('SCHEDA DI SOPRALLUOGO', marginX, topY + 7);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(...SLATE_500);
  doc.text(INSPECTION_TYPE_LABELS[sheet.tipoIntervento], marginX, topY + 13);
  doc.text('Uso interno ufficio — Viabilità provinciale', marginX, topY + 18);

  // Practice box
  doc.setFillColor(...SLATE_50);
  doc.setDrawColor(...SLATE_200);
  doc.rect(140, topY + 0.5, 56, 19, 'FD');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(...SLATE_500);
  doc.text('NUMERO PRATICA', 144, topY + 5.5);
  doc.setFont('courier', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(...SLATE_900);
  doc.text((sheet.numeroPratica || '—').slice(0, 20), 144, topY + 11.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...SLATE_700);
  doc.text(`${formatItalianDate(sheet.dataSopralluogo)} ${sheet.oraSopralluogo || ''}`.trim(), 144, topY + 16.5);

  let y = topY + 24;
  doc.setDrawColor(...SLATE_200);
  doc.line(marginX, y, marginX + contentWidth, y);
  y += 6;

  const gpsText =
    sheet.latitudine.trim() && sheet.longitudine.trim()
      ? `${sheet.latitudine.trim()}, ${sheet.longitudine.trim()}${
          sheet.gpsPrecisioneM !== null ? ` (±${Math.round(sheet.gpsPrecisioneM)} m)` : ''
        }`
      : 'Non rilevate';

  // Core metadata table (strictly no addresses!)
  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX },
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 9,
      cellPadding: 3,
      textColor: SLATE_900,
      lineColor: SLATE_200,
      lineWidth: 0.25,
    },
    columnStyles: {
      0: { fontStyle: 'bold', fillColor: SLATE_50, cellWidth: 36, textColor: SLATE_700 },
      1: { cellWidth: 55 },
      2: { fontStyle: 'bold', fillColor: SLATE_50, cellWidth: 36, textColor: SLATE_700 },
      3: { cellWidth: 55 },
    },
    body: [
      ['Intestatario pratica', sheet.intestatario || '—', 'Tipologia', INSPECTION_TYPE_LABELS[sheet.tipoIntervento]],
      ['Numero strada', sheet.numeroStrada || '—', 'Kilometrica', sheet.kilometrica ? `Km ${sheet.kilometrica}` : '—'],
      ['Lato strada', ROAD_SIDE_LABELS[sheet.lato], 'Coordinate GPS', { content: gpsText, styles: { font: 'courier', fontSize: 8.5 } }],
      [
        'Parere espresso',
        {
          content: OPINION_LABELS[sheet.parere].toUpperCase(),
          styles: {
            fontStyle: 'bold',
            textColor: sheet.parere === 'favorevole' ? GREEN_700 : RED_700,
          },
        },
        'Data / ora rilievo',
        `${formatItalianDate(sheet.dataSopralluogo)} ${sheet.oraSopralluogo || ''}`.trim(),
      ],
    ],
  });

  y = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y + 36) + 7;

  // Parere contrario details block
  if (sheet.parere === 'contrario') {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(...RED_700);
    doc.text('Motivazioni del parere contrario', marginX, y);
    y += 3;

    autoTable(doc, {
      startY: y,
      margin: { left: marginX, right: marginX },
      theme: 'grid',
      styles: {
        font: 'helvetica',
        fontSize: 9,
        cellPadding: 3,
        textColor: SLATE_900,
        lineColor: [254, 202, 202],
        lineWidth: 0.3,
      },
      columnStyles: {
        0: { fontStyle: 'bold', fillColor: [254, 242, 242], cellWidth: 46, textColor: RED_700 },
        1: { fillColor: [255, 255, 255], cellWidth: 136 },
      },
      body: [
        ['Articolo del Codice violato', sheet.articoloCodice.trim() || 'Non specificato'],
        ['Altri motivi', sheet.altriMotivi.trim() || 'Nessuno indicato'],
      ],
    });

    y = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y + 24) + 8;
  }

  // Checklist section
  if (sheet.checklist.length > 0) {
    if (y + 24 > 274) {
      doc.addPage();
      y = 18;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(...SLATE_900);
    doc.text('Verifiche del Sopralluogo', marginX, y);
    y += 3;

    autoTable(doc, {
      startY: y,
      margin: { left: marginX, right: marginX },
      head: [['Elemento verificato', 'Esito', 'Note']],
      body: sheet.checklist.map((item) => [
        item.voce || '—',
        {
          content: OUTCOME_LABELS[item.esito],
          styles: { fontStyle: 'bold', textColor: outcomeColor(item.esito) },
        },
        item.note || '—',
      ]),
      styles: {
        font: 'helvetica',
        fontSize: 8.5,
        cellPadding: 2.7,
        textColor: SLATE_900,
        lineColor: SLATE_200,
        lineWidth: 0.25,
        valign: 'top',
      },
      headStyles: {
        fillColor: SLATE_900,
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: 8.3,
      },
      columnStyles: {
        0: { cellWidth: 90 },
        1: { cellWidth: 28 },
        2: { cellWidth: 64 },
      },
    });

    y = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y + 40) + 8;
  }

  // Technical notes
  if (sheet.noteTecniche.trim()) {
    const lines = doc.splitTextToSize(sheet.noteTecniche.trim(), contentWidth - 6) as string[];
    const blockHeight = lines.length * 4.6 + 14;
    if (y + blockHeight > 274) {
      doc.addPage();
      y = 18;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(...SLATE_900);
    doc.text('Note tecniche del sopralluogo', marginX, y);
    y += 3;

    doc.setFillColor(...SLATE_50);
    doc.setDrawColor(...SLATE_200);
    doc.rect(marginX, y, contentWidth, lines.length * 4.6 + 7, 'FD');

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(...SLATE_700);
    doc.text(lines, marginX + 3, y + 5.5);
    y += lines.length * 4.6 + 13;
  }

  // Signature block
  if (y + 38 > 276) {
    doc.addPage();
    y = 20;
  } else {
    y += 4;
  }

  doc.setDrawColor(...SLATE_200);
  doc.line(marginX, y, marginX + contentWidth, y);
  y += 6;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...SLATE_700);
  doc.text('Firma del Tecnico rilevatore', marginX, y);
  doc.text('Data', 150, y);

  if (sheet.firmaTecnicoDataUrl) {
    try {
      doc.addImage(sheet.firmaTecnicoDataUrl, 'PNG', marginX, y + 2, 54, 18);
    } catch {
      // Skip invalid signature safely
    }
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...SLATE_900);
  doc.text(formatItalianDate(sheet.dataSopralluogo), 150, y + 10);

  doc.setDrawColor(...SLATE_500);
  doc.line(marginX, y + 22, marginX + 70, y + 22);
  doc.line(150, y + 22, 196, y + 22);

  doc.setFontSize(8);
  doc.setTextColor(...SLATE_500);
  doc.text(sheet.tecnicoRilevatore.trim() || 'Tecnico d’ufficio', marginX, y + 26.5);
}

export function generateSchedaSopralluogoPdf(
  sheet: SchedaSopralluogo,
  ente?: IntestazioneEnte,
): GeneratedPdfResult {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  drawSchedaPages(doc, sheet, ente);
  const filename = `Scheda_Sopralluogo_${slugifyCode(sheet.numeroPratica)}.pdf`;
  return finalizePdf(doc, filename, ente);
}

function drawFotoReportPages(
  doc: jsPDF,
  sheet: SchedaSopralluogo,
  photos: FotoReportItem[],
  layout: '2up' | '1up' = '2up',
  ente?: IntestazioneEnte,
  startOnNewPage = false,
): void {
  if (startOnNewPage) {
    doc.addPage();
  }
  const marginX = 14;
  const contentWidth = 182;
  const withMasthead = hasEntityHeader(ente) && Boolean(ente);

  const drawPageHeader = (pageNumber: number) => {
    doc.setFillColor(...COBALT_700);
    doc.rect(0, 0, 210, 4, 'F');

    let startY = 10;
    if (pageNumber === 1 && withMasthead && ente) {
      startY = drawEntityMasthead(doc, marginX, contentWidth, ente);
    } else if (pageNumber > 1 && withMasthead && ente?.nomeEnte.trim()) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(...SLATE_500);
      doc.text(ente.nomeEnte.trim().slice(0, 90), marginX, 9.5);
      startY = 11.5;
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(pageNumber === 1 ? 14.5 : 11);
    doc.setTextColor(...SLATE_900);
    doc.text('REPORT FOTOGRAFICO DI SOPRALLUOGO', marginX, pageNumber === 1 ? startY + 5.5 : startY + 3.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(...SLATE_500);
    const meta = [
      sheet.numeroPratica ? `Pratica ${sheet.numeroPratica}` : null,
      sheet.numeroStrada || null,
      sheet.kilometrica ? `Km ${sheet.kilometrica}` : null,
      ROAD_SIDE_LABELS[sheet.lato],
      formatItalianDate(sheet.dataSopralluogo),
    ]
      .filter(Boolean)
      .join(' · ');
    doc.text(meta, marginX, pageNumber === 1 ? startY + 11 : startY + 8);

    if (pageNumber === 1) {
      const gpsSub =
        sheet.latitudine.trim() && sheet.longitudine.trim()
          ? ` · GPS ${sheet.latitudine.trim()}, ${sheet.longitudine.trim()}`
          : '';
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.6);
      doc.setTextColor(...SLATE_700);
      doc.text(
        `${INSPECTION_TYPE_LABELS[sheet.tipoIntervento]}${sheet.intestatario ? ` — ${sheet.intestatario}` : ''}${gpsSub}`,
        marginX,
        startY + 16,
      );
    }

    const lineY = pageNumber === 1 ? startY + 19.5 : startY + 11;
    doc.setDrawColor(...SLATE_200);
    doc.line(marginX, lineY, marginX + contentWidth, lineY);
    return lineY + 5;
  };

  let pageNum = 1;
  let y = drawPageHeader(pageNum);

  if (photos.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(...SLATE_500);
    doc.text('Nessuna fotografia allegata al report.', marginX, y + 10);
    return;
  }

  const perPage = layout === '1up' ? 2 : 4;
  const imgBoxHeight = layout === '1up' ? 80 : 48;
  const cardGap = 6;
  const cardWidth = layout === '1up' ? contentWidth : (contentWidth - cardGap) / 2;
  const cardHeight = layout === '1up' ? 106 : 80;

  photos.forEach((photo, idx) => {
    const slotInPage = idx % perPage;
    if (idx > 0 && slotInPage === 0) {
      doc.addPage();
      pageNum += 1;
      y = drawPageHeader(pageNum);
    }

    let x = marginX;
    let cardY = y;
    if (layout === '2up') {
      const col = slotInPage % 2;
      const row = Math.floor(slotInPage / 2);
      x = marginX + col * (cardWidth + cardGap);
      cardY = y + row * (cardHeight + cardGap);
    } else {
      cardY = y + slotInPage * (cardHeight + cardGap);
    }

    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(...SLATE_200);
    doc.rect(x, cardY, cardWidth, cardHeight, 'FD');

    const pad = 2.5;
    const frameW = cardWidth - pad * 2;
    const frameH = imgBoxHeight;
    doc.setFillColor(...SLATE_50);
    doc.rect(x + pad, cardY + pad, frameW, frameH, 'F');

    const ratio = photo.width > 0 && photo.height > 0 ? photo.width / photo.height : 4 / 3;
    let drawW = frameW;
    let drawH = frameW / ratio;
    if (drawH > frameH) {
      drawH = frameH;
      drawW = frameH * ratio;
    }
    const offsetX = x + pad + (frameW - drawW) / 2;
    const offsetY = cardY + pad + (frameH - drawH) / 2;

    try {
      doc.addImage(photo.dataUrl, 'JPEG', offsetX, offsetY, drawW, drawH, undefined, 'FAST');
    } catch {
      // Skip invalid image safely
    }

    const textY = cardY + pad + frameH + 5;
    doc.setFont('courier', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(...SLATE_900);
    doc.text(photo.codice || `F${String(idx + 1).padStart(2, '0')}`, x + pad, textY);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(...outcomeColor(photo.esito));
    doc.text(OUTCOME_LABELS[photo.esito], x + cardWidth - pad, textY, { align: 'right' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(...SLATE_500);
    const locLine = [photo.zona || 'Posizione rilievo', photo.dataScatto ? formatItalianDate(photo.dataScatto) : null]
      .filter(Boolean)
      .join(' · ');
    doc.text(locLine.slice(0, layout === '1up' ? 95 : 48), x + pad, textY + 4.3);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(...SLATE_700);
    const caption = photo.didascalia.trim() || 'Nessuna didascalia inserita.';
    const wrapped = doc.splitTextToSize(caption, frameW) as string[];
    doc.text(wrapped.slice(0, 3), x + pad, textY + 9);
  });
}

export function generateReportFotograficoPdf(
  sheet: SchedaSopralluogo,
  photos: FotoReportItem[],
  layout: '2up' | '1up' = '2up',
  ente?: IntestazioneEnte,
): GeneratedPdfResult {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  drawFotoReportPages(doc, sheet, photos, layout, ente, false);
  const filename = `Report_Fotografico_${slugifyCode(sheet.numeroPratica)}.pdf`;
  return finalizePdf(doc, filename, ente);
}

export function generateFascicoloUnicoPdf(
  sheet: SchedaSopralluogo,
  photos: FotoReportItem[],
  layout: '2up' | '1up' = '2up',
  ente?: IntestazioneEnte,
): GeneratedPdfResult {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  drawSchedaPages(doc, sheet, ente);
  if (photos.length > 0) {
    drawFotoReportPages(doc, sheet, photos, layout, ente, true);
  }
  const filename = `Fascicolo_Sopralluogo_${slugifyCode(sheet.numeroPratica)}.pdf`;
  return finalizePdf(doc, filename, ente);
}

export function generateRichiestaSopralluogoPdf(
  richiesta: RichiestaSopralluogo,
  ente?: IntestazioneEnte,
): GeneratedPdfResult {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const marginX = 14;
  const contentWidth = 182;

  // Top accent bar
  doc.setFillColor(...COBALT_700);
  doc.rect(0, 0, 210, 4, 'F');

  const topY = hasEntityHeader(ente) && ente ? drawEntityMasthead(doc, marginX, contentWidth, ente) : 10;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(...SLATE_900);
  doc.text('RICHIESTA DI SOPRALLUOGO', marginX, topY + 7);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(...SLATE_500);
  doc.text(INSPECTION_TYPE_LABELS[richiesta.tipoIntervento], marginX, topY + 13);
  doc.text('Scheda riepilogativa per uscita tecnica — uso interno ufficio', marginX, topY + 18);

  // Practice box
  doc.setFillColor(...SLATE_50);
  doc.setDrawColor(...SLATE_200);
  doc.rect(140, topY + 0.5, 56, 19, 'FD');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(...SLATE_500);
  doc.text('NUMERO PRATICA', 144, topY + 5.5);
  doc.setFont('courier', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(...SLATE_900);
  doc.text((richiesta.numeroPratica || '—').slice(0, 20), 144, topY + 11.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...(richiesta.priorita === 'urgente' ? RED_700 : SLATE_700));
  doc.text(
    `Priorità: ${REQUEST_PRIORITY_LABELS[richiesta.priorita].toUpperCase()}`,
    144,
    topY + 16.5,
  );

  let y = topY + 24;
  doc.setDrawColor(...SLATE_200);
  doc.line(marginX, y, marginX + contentWidth, y);
  y += 6;

  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX },
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 9,
      cellPadding: 3.1,
      textColor: SLATE_900,
      lineColor: SLATE_200,
      lineWidth: 0.25,
    },
    columnStyles: {
      0: { fontStyle: 'bold', fillColor: SLATE_50, cellWidth: 38, textColor: SLATE_700 },
      1: { cellWidth: 53 },
      2: { fontStyle: 'bold', fillColor: SLATE_50, cellWidth: 38, textColor: SLATE_700 },
      3: { cellWidth: 53 },
    },
    body: [
      [
        'Intestatario pratica',
        richiesta.intestatario || '—',
        'Tipologia intervento',
        INSPECTION_TYPE_LABELS[richiesta.tipoIntervento],
      ],
      [
        'Data richiesta',
        formatItalianDate(richiesta.dataRichiesta),
        'Data prevista',
        richiesta.dataPrevista ? formatItalianDate(richiesta.dataPrevista) : 'Da definire',
      ],
      [
        'Numero strada',
        richiesta.numeroStrada || '—',
        'Kilometrica',
        richiesta.kilometrica ? `Km ${richiesta.kilometrica}` : '—',
      ],
      [
        'Lato strada',
        ROAD_SIDE_LABELS[richiesta.lato],
        'Priorità',
        {
          content: REQUEST_PRIORITY_LABELS[richiesta.priorita].toUpperCase(),
          styles: {
            fontStyle: 'bold',
            textColor: richiesta.priorita === 'urgente' ? RED_700 : SLATE_900,
          },
        },
      ],
      [
        'Tecnico assegnato',
        richiesta.tecnicoAssegnato || '—',
        'Richiedente interno',
        richiesta.richiedenteInterno || '—',
      ],
    ],
  });

  y = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y + 45) + 9;

  // Dedicated GPS & Google Maps navigation block
  const coordsText = formatCoordPair(richiesta.latitudine, richiesta.longitudine);
  const navUrl = buildGoogleMapsNavUrl(richiesta.latitudine, richiesta.longitudine);
  const viewUrl = buildGoogleMapsViewUrl(richiesta.latitudine, richiesta.longitudine);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(...SLATE_900);
  doc.text('Localizzazione GPS e navigazione Google Maps', marginX, y);
  y += 3.5;

  const boxH = coordsText && navUrl && viewUrl ? 34 : 18;
  doc.setFillColor(239, 246, 255);
  doc.setDrawColor(191, 219, 254);
  doc.rect(marginX, y, contentWidth, boxH, 'FD');

  if (coordsText && navUrl && viewUrl) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(...SLATE_700);
    doc.text('COORDINATE WGS84', marginX + 4, y + 6);

    doc.setFont('courier', 'bold');
    doc.setFontSize(12.5);
    doc.setTextColor(...SLATE_900);
    doc.text(
      `${coordsText}${richiesta.gpsPrecisioneM !== null ? `  (±${Math.round(richiesta.gpsPrecisioneM)} m)` : ''}`,
      marginX + 4,
      y + 12.5,
    );

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(...COBALT_700);
    doc.textWithLink('» Avvia navigazione diretta su Google Maps', marginX + 4, y + 20, { url: navUrl });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(...SLATE_700);
    doc.textWithLink('» Visualizza posizione sulla mappa', marginX + 98, y + 20, { url: viewUrl });

    doc.setFont('courier', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(...SLATE_500);
    doc.text(navUrl, marginX + 4, y + 26.5);
    doc.text(viewUrl, marginX + 4, y + 30.5);
  } else {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(...SLATE_700);
    doc.text('Coordinate GPS non ancora inserite per questa richiesta.', marginX + 4, y + 11);
  }

  y += boxH + 9;

  // Operational notes
  if (richiesta.noteOperative.trim()) {
    const lines = doc.splitTextToSize(richiesta.noteOperative.trim(), contentWidth - 8) as string[];
    const noteBoxH = lines.length * 4.8 + 8;
    if (y + noteBoxH + 14 > 274) {
      doc.addPage();
      y = 18;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(...SLATE_900);
    doc.text('Note operative e istruzioni per il sopralluogo', marginX, y);
    y += 3.5;

    doc.setFillColor(...SLATE_50);
    doc.setDrawColor(...SLATE_200);
    doc.rect(marginX, y, contentWidth, noteBoxH, 'FD');

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(...SLATE_700);
    doc.text(lines, marginX + 4, y + 6);
    y += noteBoxH + 9;
  }

  // Dispatch metadata footer note
  if (y + 20 < 276) {
    doc.setDrawColor(...SLATE_200);
    doc.line(marginX, y, marginX + contentWidth, y);
    y += 5.5;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(...SLATE_500);
    const destLine = richiesta.destinatarioEmail.trim()
      ? `Destinatario invio: ${richiesta.destinatarioEmail.trim()}${
          richiesta.ccEmail.trim() ? `  |  Cc: ${richiesta.ccEmail.trim()}` : ''
        }`
      : 'Documento riepilogativo predisposto per l’invio interno.';
    doc.text(destLine, marginX, y);
  }

  const filename = `Richiesta_Sopralluogo_${slugifyCode(richiesta.numeroPratica)}.pdf`;
  return finalizePdf(doc, filename, ente);
}

export function triggerPdfDownload(result: GeneratedPdfResult): void {
  const url = URL.createObjectURL(result.blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = result.filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
