import { useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FileText,
  Images,
  Mail,
  Paperclip,
  RefreshCw,
  Share2,
  Trash2,
} from 'lucide-react';
import type { FotoReportItem, IntestazioneEnte, ReplyState, SchedaSopralluogo } from '../types';
import { formatBytes } from '../lib/imageUtils';
import {
  generateFascicoloUnicoPdf,
  generateReportFotograficoPdf,
  generateSchedaSopralluogoPdf,
  triggerPdfDownload,
} from '../lib/pdfGenerator';
import {
  buildMailtoHref,
  fromGeneratedPdf,
  shareDocumentsWithApp,
  type ShareableAttachment,
} from '../lib/shareUtils';

interface ExtraAttachment {
  id: string;
  name: string;
  contentType: 'application/pdf' | 'image/jpeg' | 'image/png';
  blob: Blob;
  base64: string;
  sizeBytes: number;
}

interface ReplyComposerViewProps {
  scheda: SchedaSopralluogo;
  ente: IntestazioneEnte;
  photos: FotoReportItem[];
  reply: ReplyState;
  onReplyChange: (next: ReplyState) => void;
  onRegenerateBody: () => void;
  onSentSuccess?: (info: { to: string; subject: string }) => void;
}

const MAX_SINGLE_BYTES = 12 * 1024 * 1024;
const MAX_TOTAL_BYTES = 18 * 1024 * 1024;

export function ReplyComposerView({
  scheda,
  ente,
  photos,
  reply,
  onReplyChange,
  onRegenerateBody,
  onSentSuccess,
}: ReplyComposerViewProps) {
  const [sharing, setSharing] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'info' | 'error'; text: string } | null>(null);
  const [copiedBody, setCopiedBody] = useState(false);
  const [extraAttachments, setExtraAttachments] = useState<ExtraAttachment[]>([]);
  const extraInputRef = useRef<HTMLInputElement | null>(null);

  const useUnifiedPdf =
    Boolean(reply.unifiedPdf ?? true) && reply.includeScheda && reply.includeFotoReport && photos.length > 0;

  const generatedUnified = useMemo(() => {
    if (!useUnifiedPdf) return null;
    return generateFascicoloUnicoPdf(scheda, photos, reply.photoLayout, ente);
  }, [ente, photos, reply.photoLayout, scheda, useUnifiedPdf]);

  const generatedScheda = useMemo(() => {
    if (useUnifiedPdf || !reply.includeScheda) return null;
    return generateSchedaSopralluogoPdf(scheda, ente);
  }, [ente, reply.includeScheda, scheda, useUnifiedPdf]);

  const generatedFoto = useMemo(() => {
    if (useUnifiedPdf || !reply.includeFotoReport || photos.length === 0) return null;
    return generateReportFotograficoPdf(scheda, photos, reply.photoLayout, ente);
  }, [ente, reply.includeFotoReport, reply.photoLayout, photos, scheda, useUnifiedPdf]);

  const activeAttachments = useMemo<ShareableAttachment[]>(() => {
    const items: ShareableAttachment[] = [];
    if (generatedUnified) {
      items.push(fromGeneratedPdf(generatedUnified));
    }
    if (generatedScheda) {
      items.push(fromGeneratedPdf(generatedScheda));
    }
    if (generatedFoto) {
      items.push(fromGeneratedPdf(generatedFoto));
    }
    for (const extra of extraAttachments) {
      items.push({
        filename: extra.name,
        mimeType: extra.contentType,
        blob: extra.blob,
        base64: extra.base64,
      });
    }
    return items;
  }, [extraAttachments, generatedFoto, generatedScheda, generatedUnified]);

  const totalBytes = activeAttachments.reduce((acc, a) => acc + a.blob.size, 0);
  const isOverLimit = totalBytes > MAX_TOTAL_BYTES || activeAttachments.some((a) => a.blob.size > MAX_SINGLE_BYTES);
  const effectiveTo = reply.to.trim();
  const effectiveSubject =
    reply.subject.trim() || `Scheda di sopralluogo ${scheda.numeroPratica || 'Strada Provinciale'}`;

  const handleAddExtra = async (files: FileList | null) => {
    if (!files) return;
    setFeedback(null);
    const added: ExtraAttachment[] = [];
    for (const file of Array.from(files)) {
      if (!['application/pdf', 'image/jpeg', 'image/png'].includes(file.type)) {
        setFeedback({ kind: 'error', text: `Tipo file non supportato: ${file.name}. Usa PDF, JPG o PNG.` });
        continue;
      }
      if (file.size > MAX_SINGLE_BYTES) {
        setFeedback({ kind: 'error', text: `"${file.name}" supera il limite di 12 MB per singolo allegato.` });
        continue;
      }
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('read error'));
        reader.readAsDataURL(file);
      });
      added.push({
        id: `ext-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: file.name,
        contentType: file.type as ExtraAttachment['contentType'],
        blob: file,
        base64: dataUrl.split(',')[1] ?? '',
        sizeBytes: file.size,
      });
    }
    if (added.length > 0) {
      setExtraAttachments((prev) => [...prev, ...added]);
    }
    if (extraInputRef.current) extraInputRef.current.value = '';
  };

  const handleShareWithApp = async (preferGmail: boolean) => {
    setFeedback(null);
    if (!reply.bodyText.trim()) {
      setFeedback({ kind: 'error', text: 'Inserisci il testo del messaggio.' });
      return;
    }
    if (isOverLimit) {
      setFeedback({
        kind: 'error',
        text: 'La dimensione complessiva degli allegati supera i 18 MB consentiti. Riduci le foto o scarica i PDF manualmente.',
      });
      return;
    }

    setSharing(true);
    try {
      const res = await shareDocumentsWithApp({
        to: effectiveTo,
        cc: reply.cc.trim(),
        subject: effectiveSubject,
        bodyText: reply.bodyText,
        attachments: activeAttachments,
        preferGmail,
        dialogTitle: 'Invia scheda e report fotografico',
      });

      if (res.method === 'cancelled') return;

      setFeedback({
        kind: res.method === 'fallback' ? 'info' : 'ok',
        text: res.message,
      });
      onSentSuccess?.({ to: effectiveTo, subject: effectiveSubject });
    } catch (err) {
      setFeedback({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Impossibile aprire la condivisione con le app.',
      });
    } finally {
      setSharing(false);
    }
  };

  const handleCopyBody = async () => {
    try {
      await navigator.clipboard.writeText(reply.bodyText);
      setCopiedBody(true);
      setTimeout(() => setCopiedBody(false), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  const inputClass =
    'w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600';

  return (
    <div className="max-w-5xl mx-auto px-6 py-7 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div className="space-y-1">
          <h2 className="text-xl font-semibold text-slate-900 tracking-tight">Invia scheda e report fotografico</h2>
          <p className="text-sm text-slate-600">
            Rivedi il testo, scegli quali PDF allegare e condividi direttamente tramite Gmail, Email o WhatsApp con i file allegati.
          </p>
        </div>

        <button
          type="button"
          onClick={onRegenerateBody}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Rigenera testo dalla scheda
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">A (destinatario)</label>
            <input
              type="text"
              value={reply.to}
              onChange={(e) => onReplyChange({ ...reply, to: e.target.value })}
              placeholder="ufficio@esempio.it"
              className={inputClass}
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Oggetto</label>
            <input
              type="text"
              value={reply.subject}
              onChange={(e) => onReplyChange({ ...reply, subject: e.target.value })}
              placeholder={`Sopralluogo pratica ${scheda.numeroPratica || 'SP'}`}
              className={inputClass}
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Cc (facoltativo)</label>
            <input
              type="text"
              value={reply.cc}
              onChange={(e) => onReplyChange({ ...reply, cc: e.target.value })}
              placeholder="altri@esempio.it (separati da virgola)"
              className={inputClass}
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-xs font-medium text-slate-600">Testo della risposta</label>
              <button
                type="button"
                onClick={handleCopyBody}
                className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                {copiedBody ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedBody ? 'Testo copiato' : 'Copia testo'}
              </button>
            </div>
            <textarea
              rows={13}
              value={reply.bodyText}
              onChange={(e) => onReplyChange({ ...reply, bodyText: e.target.value })}
              className={`${inputClass} leading-relaxed`}
            />
          </div>

          {feedback && (
            <div
              role="alert"
              className={`px-4 py-3 text-sm rounded-lg border ${
                feedback.kind === 'ok'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : feedback.kind === 'info'
                    ? 'bg-blue-50 border-blue-200 text-blue-900'
                    : 'bg-red-50 border-red-200 text-red-700'
              }`}
            >
              {feedback.text}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => handleShareWithApp(true)}
              disabled={sharing}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              <Mail className="w-3.5 h-3.5" />
              {sharing ? 'Preparazione allegati...' : 'Invia con Gmail (allegati pronti)'}
            </button>
            <button
              type="button"
              onClick={() => handleShareWithApp(false)}
              disabled={sharing}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              <Share2 className="w-3.5 h-3.5" />
              Altra app
            </button>
            <a
              href={buildMailtoHref({
                to: effectiveTo,
                cc: reply.cc,
                subject: effectiveSubject,
                body: reply.bodyText,
              })}
              className="text-xs font-medium text-slate-500 hover:text-slate-800 underline underline-offset-2 px-1"
            >
              Solo testo (mailto)
            </a>
          </div>
          <p className="text-[11px] text-slate-500 leading-snug">
            Nell&apos;APK Android il pulsante blu apre direttamente <span className="font-medium text-slate-700">Gmail</span> con destinatario, Cc, oggetto, testo e allegati PDF già inseriti (senza login nell&apos;app).
          </p>
        </div>

        {/* Attachments Column */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">Allegati PDF inclusi</h3>
            <span className="text-xs font-mono tabular-nums text-slate-500">
              {activeAttachments.length} · {formatBytes(totalBytes)}
            </span>
          </div>

          <div className="divide-y divide-slate-100">
            {reply.includeScheda && reply.includeFotoReport && photos.length > 0 && (
              <div className="py-3 flex items-start justify-between gap-3 bg-blue-50/40 -mx-2 px-2 rounded-lg">
                <label className="flex items-start gap-2.5 cursor-pointer min-w-0">
                  <input
                    type="checkbox"
                    checked={Boolean(reply.unifiedPdf ?? true)}
                    onChange={(e) => onReplyChange({ ...reply, unifiedPdf: e.target.checked })}
                    className="mt-1 accent-blue-700"
                  />
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-blue-900">
                      PDF unico (Scheda + Report fotografico)
                    </div>
                    <p className="text-xs text-slate-600 mt-0.5 leading-snug">
                      {generatedUnified
                        ? `${generatedUnified.filename} · ${formatBytes(generatedUnified.sizeBytes)} — Consigliato: un solo allegato sicuro.`
                        : 'Disattivo: verranno allegati due PDF separati.'}
                    </p>
                  </div>
                </label>
                {generatedUnified && (
                  <button
                    type="button"
                    onClick={() => triggerPdfDownload(generatedUnified)}
                    title="Scarica fascicolo PDF unico"
                    className="p-1.5 text-blue-700 hover:text-blue-900 rounded cursor-pointer shrink-0"
                  >
                    <Download className="w-4 h-4" />
                  </button>
                )}
              </div>
            )}

            <div className="py-3 flex items-start justify-between gap-3">
              <label className="flex items-start gap-2.5 cursor-pointer min-w-0">
                <input
                  type="checkbox"
                  checked={reply.includeScheda}
                  onChange={(e) => onReplyChange({ ...reply, includeScheda: e.target.checked })}
                  className="mt-1 accent-blue-700"
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-sm font-medium text-slate-900">
                    <FileText className="w-4 h-4 text-slate-500 shrink-0" />
                    <span>Scheda di sopralluogo</span>
                  </div>
                  <p className="text-xs text-slate-500 font-mono tabular-nums truncate mt-0.5">
                    {useUnifiedPdf
                      ? 'Inclusa nel PDF unico'
                      : generatedScheda
                        ? `${generatedScheda.filename} · ${formatBytes(generatedScheda.sizeBytes)}`
                        : 'Non allegata'}
                  </p>
                </div>
              </label>
              {generatedScheda && (
                <button
                  type="button"
                  onClick={() => triggerPdfDownload(generatedScheda)}
                  title="Scarica scheda PDF"
                  className="p-1.5 text-slate-500 hover:text-slate-900 rounded cursor-pointer shrink-0"
                >
                  <Download className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="py-3 flex items-start justify-between gap-3">
              <label className="flex items-start gap-2.5 cursor-pointer min-w-0">
                <input
                  type="checkbox"
                  checked={reply.includeFotoReport}
                  onChange={(e) => onReplyChange({ ...reply, includeFotoReport: e.target.checked })}
                  className="mt-1 accent-blue-700"
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-sm font-medium text-slate-900">
                    <Images className="w-4 h-4 text-slate-500 shrink-0" />
                    <span>Report fotografico</span>
                  </div>
                  <p className="text-xs text-slate-500 font-mono tabular-nums truncate mt-0.5">
                    {photos.length === 0
                      ? 'Nessuna foto caricata (facoltativo)'
                      : useUnifiedPdf
                        ? `Incluso nel PDF unico (${photos.length} foto)`
                        : generatedFoto
                          ? `${generatedFoto.filename} · ${formatBytes(generatedFoto.sizeBytes)}`
                          : 'Non allegato'}
                  </p>
                </div>
              </label>
              {generatedFoto && (
                <button
                  type="button"
                  onClick={() => triggerPdfDownload(generatedFoto)}
                  title="Scarica report fotografico PDF"
                  className="p-1.5 text-slate-500 hover:text-slate-900 rounded cursor-pointer shrink-0"
                >
                  <Download className="w-4 h-4" />
                </button>
              )}
            </div>

            {extraAttachments.map((ext) => (
              <div key={ext.id} className="py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-sm font-medium text-slate-800 truncate">
                    <Paperclip className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span className="truncate">{ext.name}</span>
                  </div>
                  <p className="text-xs text-slate-500 font-mono tabular-nums">{formatBytes(ext.sizeBytes)}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setExtraAttachments((prev) => prev.filter((item) => item.id !== ext.id))}
                  className="p-1.5 text-slate-400 hover:text-red-600 rounded cursor-pointer shrink-0"
                  title="Rimuovi allegato"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>

          <input
            ref={extraInputRef}
            type="file"
            accept="application/pdf,image/jpeg,image/png"
            multiple
            className="hidden"
            onChange={(e) => handleAddExtra(e.target.files)}
          />
          <button
            type="button"
            onClick={() => extraInputRef.current?.click()}
            className="w-full py-2 px-3 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors cursor-pointer"
          >
            + Aggiungi altro file (PDF, JPG, PNG)
          </button>

          {isOverLimit && (
            <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-3 leading-relaxed">
              Gli allegati superano il limite consentito di 18 MB complessivi (12 MB per singolo file). Rimuovi
              qualche foto o scarica i PDF manualmente.
            </p>
          )}

          {(generatedUnified || generatedScheda || generatedFoto) && (
            <div className="pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => {
                  if (generatedUnified) {
                    triggerPdfDownload(generatedUnified);
                    return;
                  }
                  if (generatedScheda) triggerPdfDownload(generatedScheda);
                  if (generatedFoto) setTimeout(() => triggerPdfDownload(generatedFoto), 250);
                }}
                className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                {generatedUnified ? 'Scarica fascicolo PDF unico' : 'Scarica tutti i PDF generati'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
