import type { GeneratedPdfResult } from '../types';
import { triggerPdfDownload } from './pdfGenerator';

export interface ShareableAttachment {
  filename: string;
  mimeType: string;
  blob: Blob;
  base64: string;
}

export interface ShareOutcome {
  method: 'capacitor' | 'webshare' | 'fallback' | 'cancelled';
  message: string;
  attachedCount: number;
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
  const cleanAddr = (raw?: string) =>
    (raw || '')
      .split(/[,;]+/)
      .map((s) => s.trim())
      .filter(Boolean)
      .join(',');

  const to = cleanAddr(params.to);
  const queryParts: string[] = [];
  const cc = cleanAddr(params.cc);
  if (cc) queryParts.push(`cc=${encodeURIComponent(cc)}`);
  if (params.subject) queryParts.push(`subject=${encodeURIComponent(params.subject)}`);
  if (params.body) queryParts.push(`body=${encodeURIComponent(params.body)}`);

  const qs = queryParts.length > 0 ? `?${queryParts.join('&')}` : '';
  return `mailto:${to}${qs}`;
}

export function getCapacitorNativeShareAvailable(): boolean {
  if (typeof window === 'undefined') return false;
  const cap = (window as unknown as { Capacitor?: CapacitorGlobal }).Capacitor;
  const isNative = Boolean(cap?.isNativePlatform?.());
  return isNative && Boolean(cap?.Plugins?.Filesystem) && Boolean(cap?.Plugins?.Share);
}

/**
 * Condivide testo e allegati PDF reali usando:
 * 1. Plugin nativi Capacitor (Filesystem + Share) dentro l'APK Android — allega i veri file PDF su Gmail/Email/WhatsApp.
 * 2. Web Share API con files (Chrome Android, Safari iOS, browser mobili).
 * 3. Fallback desktop: scarica automaticamente i PDF, copia il testo negli appunti e apre il client mailto.
 */
export async function shareDocumentsWithApp(params: {
  to?: string;
  cc?: string;
  subject: string;
  bodyText: string;
  attachments: ShareableAttachment[];
  dialogTitle?: string;
}): Promise<ShareOutcome> {
  const { to, cc, subject, bodyText, attachments, dialogTitle } = params;
  const headerPrefix =
    to?.trim() || cc?.trim()
      ? [
          to?.trim() ? `A: ${to.trim()}` : null,
          cc?.trim() ? `Cc: ${cc.trim()}` : null,
          '',
        ]
          .filter((l) => l !== null)
          .join('\n')
      : '';
  const shareText = `${headerPrefix}${bodyText}`.trim();

  // 1. Native Capacitor APK path (attaches real PDF URIs from app cache directory)
  const cap =
    typeof window !== 'undefined'
      ? (window as unknown as { Capacitor?: CapacitorGlobal }).Capacitor
      : undefined;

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

      // Copy recipient email quickly if provided (Android Share doesn't auto-fill To field on all apps)
      if (to?.trim() && navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(to.trim()).catch(() => {});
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
                to?.trim() ? ' Indirizzo destinatario copiato negli appunti.' : ''
              }`
            : 'Contenuto condiviso tramite le app del dispositivo.',
      };
    } catch (err) {
      if (isAbortError(err)) {
        return { method: 'cancelled', attachedCount: 0, message: '' };
      }
      // Fall through to Web Share / fallback if plugin throws unexpectedly
    }
  }

  // 2. Web Share API with files (Android Chrome, iOS Safari, modern browsers)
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

  // 3. Desktop / unsupported fallback: download PDFs, copy text, open mailto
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
        ? `Il browser non supporta l'allegato diretto: ${attachments.length === 1 ? 'il PDF è stato scaricato' : `i ${attachments.length} PDF sono stati scaricati`}. Allegali nell'email che si sta aprendo.`
        : "Client email aperto con il testo precompilato.",
  };
}
