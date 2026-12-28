import type { GeneratedPdfResult } from '../types';
import { triggerPdfDownload } from './pdfGenerator';

export interface ShareableAttachment {
  filename: string;
  mimeType: string;
  blob: Blob;
  base64: string;
}

export interface ShareOutcome {
  method: 'email_launcher' | 'capacitor' | 'webshare' | 'fallback' | 'cancelled';
  message: string;
  attachedCount: number;
  openedGmail?: boolean;
}

interface EmailLauncherPlugin {
  openEmail(options: {
    to: string[];
    cc: string[];
    subject: string;
    body: string;
    attachments: Array<{
      filename: string;
      mimeType: string;
      base64: string;
    }>;
    preferGmail?: boolean;
    dialogTitle?: string;
  }): Promise<{ openedGmail: boolean; attachedCount: number }>;
}

interface CapacitorFilesystemPlugin {
  writeFile(options: {
    path: string;
    data: string;
    directory: 'CACHE' | 'DOCUMENTS' | 'DATA';
    recursive?: boolean;
  }): Promise<{ uri: string }>;
}

interface CapacitorSharePlugin {
  canShare?: () => Promise<{ value: boolean }>;
  share(options: {
    title?: string;
    text?: string;
    url?: string;
    files?: string[];
    dialogTitle?: string;
  }): Promise<{ activityType?: string }>;
}

interface CapacitorGlobal {
  isNativePlatform?: () => boolean;
  Plugins?: {
    EmailLauncher?: EmailLauncherPlugin;
    Filesystem?: CapacitorFilesystemPlugin;
    Share?: CapacitorSharePlugin;
  };
}

function sanitizeFilename(name: string): string {
  const cleaned = name
    .trim()
    .replace(/[\\/:*?"<>|]+/g, '_')
    .replace(/\s+/g, '_');
  return cleaned || `documento_${Date.now()}.pdf`;
}

function stripDataUrlPrefix(base64: string): string {
  return base64.replace(/^data:[^;]+;base64,/, '').replace(/\s+/g, '');
}

function splitEmailList(raw?: string): string[] {
  return (raw || '')
    .split(/[,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function isAbortError(err: unknown): boolean {
  if (!err) return false;
  if (err instanceof DOMException && err.name === 'AbortError') return true;
  if (typeof err === 'object' && 'message' in err) {
    const msg = String((err as { message?: unknown }).message || '').toLowerCase();
    if (msg.includes('cancel') || msg.includes('abort') || msg.includes('dismiss')) return true;
  }
  return false;
}

export function fromGeneratedPdf(pdf: GeneratedPdfResult): ShareableAttachment {
  return {
    filename: sanitizeFilename(pdf.filename),
    mimeType: 'application/pdf',
    blob: pdf.blob,
    base64: stripDataUrlPrefix(pdf.base64),
  };
}

export function buildMailtoHref(params: {
  to?: string;
  cc?: string;
  subject?: string;
  body?: string;
}): string {
  const to = splitEmailList(params.to).join(',');
  const queryParts: string[] = [];
  const cc = splitEmailList(params.cc).join(',');
  if (cc) queryParts.push(`cc=${encodeURIComponent(cc)}`);
  if (params.subject) queryParts.push(`subject=${encodeURIComponent(params.subject)}`);
  if (params.body) queryParts.push(`body=${encodeURIComponent(params.body)}`);

  const qs = queryParts.length > 0 ? `?${queryParts.join('&')}` : '';
  return `mailto:${to}${qs}`;
}

export function getCapacitorNativeEmailAvailable(): boolean {
  if (typeof window === 'undefined') return false;
  const cap = (window as unknown as { Capacitor?: CapacitorGlobal }).Capacitor;
  return Boolean(cap?.isNativePlatform?.() && cap?.Plugins?.EmailLauncher);
}

export function getCapacitorNativeShareAvailable(): boolean {
  if (typeof window === 'undefined') return false;
  const cap = (window as unknown as { Capacitor?: CapacitorGlobal }).Capacitor;
  const isNative = Boolean(cap?.isNativePlatform?.());
  return (
    isNative &&
    (Boolean(cap?.Plugins?.EmailLauncher) ||
      (Boolean(cap?.Plugins?.Filesystem) && Boolean(cap?.Plugins?.Share)))
  );
}

/**
 * Invia testo, destinatari e allegati PDF reali usando la strategia migliore disponibile:
 * 1. Plugin nativo Android EmailLauncher (APK): ACTION_SEND / ACTION_SEND_MULTIPLE via FileProvider,
 *    apre Gmail (o app email scelta) con A, Cc, Oggetto, Testo e PDF già allegati.
 * 2. Fallback nativo Capacitor (Filesystem + Share).
 * 3. Web Share API con files (Chrome Android, Safari iOS).
 * 4. Fallback desktop: scarica automaticamente i PDF, copia il testo negli appunti e apre mailto.
 */
export async function shareDocumentsWithApp(params: {
  to?: string;
  cc?: string;
  subject: string;
  bodyText: string;
  attachments: ShareableAttachment[];
  preferGmail?: boolean;
  dialogTitle?: string;
}): Promise<ShareOutcome> {
  const {
    to,
    cc,
    subject,
    bodyText,
    attachments,
    preferGmail = true,
    dialogTitle,
  } = params;

  const toList = splitEmailList(to);
  const ccList = splitEmailList(cc);

  const cap =
    typeof window !== 'undefined'
      ? (window as unknown as { Capacitor?: CapacitorGlobal }).Capacitor
      : undefined;

  // 1. Native Android EmailLauncher plugin (pre-fills To, Cc, Subject, Body + REAL FileProvider PDF attachments)
  if (cap?.isNativePlatform?.() && cap.Plugins?.EmailLauncher) {
    try {
      const res = await cap.Plugins.EmailLauncher.openEmail({
        to: toList,
        cc: ccList,
        subject,
        body: bodyText,
        preferGmail,
        dialogTitle: dialogTitle || 'Invia email con allegati PDF',
        attachments: attachments.map((att) => ({
          filename: sanitizeFilename(att.filename),
          mimeType: att.mimeType || 'application/pdf',
          base64: stripDataUrlPrefix(att.base64),
        })),
      });

      const count = res?.attachedCount ?? attachments.length;
      const appLabel = res?.openedGmail ? 'Gmail' : "l'app email scelta";
      return {
        method: 'email_launcher',
        attachedCount: count,
        openedGmail: res?.openedGmail,
        message:
          count > 0
            ? `Aperta ${appLabel} con destinatario, oggetto, testo e ${count} ${
                count === 1 ? 'allegato PDF pronto' : 'allegati PDF pronti'
              }.`
            : `Aperta ${appLabel} con i dati del messaggio precompilati.`,
      };
    } catch (err) {
      if (isAbortError(err)) {
        return { method: 'cancelled', attachedCount: 0, message: '' };
      }
      // Fall through to generic Capacitor Share if needed
    }
  }

  const headerPrefix =
    toList.length > 0 || ccList.length > 0
      ? [
          toList.length > 0 ? `A: ${toList.join(', ')}` : null,
          ccList.length > 0 ? `Cc: ${ccList.join(', ')}` : null,
          '',
        ]
          .filter((l) => l !== null)
          .join('\n')
      : '';
  const shareText = `${headerPrefix}${bodyText}`.trim();

  // 2. Native Capacitor Share fallback (Filesystem + Share)
  if (cap?.isNativePlatform?.() && cap.Plugins?.Filesystem && cap.Plugins?.Share) {
    try {
      const uris: string[] = [];
      for (const att of attachments) {
        const cleanName = sanitizeFilename(att.filename);
        const written = await cap.Plugins.Filesystem.writeFile({
          path: `share/${cleanName}`,
          data: stripDataUrlPrefix(att.base64),
          directory: 'CACHE',
          recursive: true,
        });
        if (written?.uri) {
          uris.push(written.uri);
        }
      }

      if (toList.length > 0 && navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(toList.join(', ')).catch(() => {});
      }

      await cap.Plugins.Share.share({
        title: subject,
        text: bodyText,
        files: uris.length > 0 ? uris : undefined,
        dialogTitle: dialogTitle || 'Invia con app email o messaggistica',
      });

      return {
        method: 'capacitor',
        attachedCount: uris.length,
        message:
          uris.length > 0
            ? `Scheda aperta nell'app scelta con ${uris.length} ${uris.length === 1 ? 'allegato PDF' : 'allegati PDF'}.${
                toList.length > 0 ? ' Destinatario copiato negli appunti.' : ''
              }`
            : 'Contenuto condiviso tramite le app del dispositivo.',
      };
    } catch (err) {
      if (isAbortError(err)) {
        return { method: 'cancelled', attachedCount: 0, message: '' };
      }
    }
  }

  // 3. Web Share API with files (Android Chrome, iOS Safari, modern browsers)
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    const files = attachments.map(
      (att) => new File([att.blob], sanitizeFilename(att.filename), { type: att.mimeType }),
    );
    const canShareFiles =
      files.length > 0 &&
      typeof navigator.canShare === 'function' &&
      navigator.canShare({ files });

    if (canShareFiles) {
      try {
        await navigator.share({
          title: subject,
          text: shareText,
          files,
        });
        return {
          method: 'webshare',
          attachedCount: files.length,
          message: `Condiviso con ${files.length} ${files.length === 1 ? 'allegato PDF' : 'allegati PDF'}.`,
        };
      } catch (err) {
        if (isAbortError(err)) {
          return { method: 'cancelled', attachedCount: 0, message: '' };
        }
      }
    } else if (files.length === 0) {
      try {
        await navigator.share({ title: subject, text: shareText });
        return {
          method: 'webshare',
          attachedCount: 0,
          message: 'Testo condiviso tramite le app del dispositivo.',
        };
      } catch (err) {
        if (isAbortError(err)) {
          return { method: 'cancelled', attachedCount: 0, message: '' };
        }
      }
    }
  }

  // 4. Desktop / unsupported fallback: download PDFs, copy text, open mailto
  attachments.forEach((att, idx) => {
    window.setTimeout(() => {
      triggerPdfDownload({
        blob: att.blob,
        base64: att.base64,
        filename: att.filename,
        sizeBytes: att.blob.size,
      });
    }, idx * 300);
  });

  if (navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(bodyText).catch(() => {});
  }

  const href = buildMailtoHref({ to, cc, subject, body: bodyText });
  const a = document.createElement('a');
  a.href = href;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);

  return {
    method: 'fallback',
    attachedCount: 0,
    message:
      attachments.length > 0
        ? `Il browser desktop non allega file in automatico: ${
            attachments.length === 1 ? 'il PDF è stato scaricato' : `i ${attachments.length} PDF sono stati scaricati`
          }. Trascinalo nell'email che si sta aprendo.`
        : 'Client email aperto con il testo precompilato.',
  };
}
