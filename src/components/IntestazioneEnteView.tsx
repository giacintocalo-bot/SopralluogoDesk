import { useRef, useState } from 'react';
import { Building2, Download, Trash2, Upload } from 'lucide-react';
import type { IntestazioneEnte } from '../types';
import { processLogoFile } from '../lib/imageUtils';

interface IntestazioneEnteViewProps {
  ente: IntestazioneEnte;
  onChange: (next: IntestazioneEnte) => void;
  onPreviewSchedaPdf: () => void;
  onPreviewFotoPdf: () => void;
  hasPhotos: boolean;
}

export function IntestazioneEnteView({
  ente,
  onChange,
  onPreviewSchedaPdf,
  onPreviewFotoPdf,
  hasPhotos,
}: IntestazioneEnteViewProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const handleLogoSelected = async (fileList: FileList | null) => {
    const file = fileList?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setUploadError('Seleziona un file immagine valido (PNG, JPG o WebP).');
      return;
    }
    setUploading(true);
    setUploadError(null);
    try {
      const processed = await processLogoFile(file, 600);
      onChange({
        ...ente,
        logoDataUrl: processed.dataUrl,
        logoWidth: processed.width,
        logoHeight: processed.height,
        logoFormat: processed.format,
      });
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Impossibile caricare il logo.');
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const handleRemoveLogo = () => {
    onChange({
      ...ente,
      logoDataUrl: null,
      logoWidth: 0,
      logoHeight: 0,
    });
  };

  const inputClass =
    'w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600';
  const labelClass = 'block text-xs font-medium text-slate-600 mb-1';

  return (
    <div className="max-w-5xl mx-auto px-6 py-7 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div className="space-y-1">
          <h2 className="text-xl font-semibold text-slate-900 tracking-tight">Logo e intestazione dell&apos;ente</h2>
          <p className="text-sm text-slate-600">
            Salvata una volta sul dispositivo, viene applicata automaticamente in cima alla Scheda di Sopralluogo e al
            Report Fotografico PDF.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onPreviewSchedaPdf}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Scarica PDF scheda
          </button>
          {hasPhotos && (
            <button
              type="button"
              onClick={onPreviewFotoPdf}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Scarica PDF report foto
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Form */}
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 space-y-5">
          <div className="space-y-3">
            <label className="block text-xs font-medium text-slate-700">Logo / Stemma dell&apos;ente</label>
            <div className="flex items-center gap-4">
              <div className="w-24 h-20 rounded-lg border border-slate-200 bg-slate-50 flex items-center justify-center p-2 shrink-0 overflow-hidden">
                {ente.logoDataUrl ? (
                  <img
                    src={ente.logoDataUrl}
                    alt="Logo ente"
                    referrerPolicy="no-referrer"
                    className="max-w-full max-h-full object-contain"
                  />
                ) : (
                  <Building2 className="w-7 h-7 text-slate-300" />
                )}
              </div>

              <div className="space-y-2 min-w-0">
                <input
                  ref={inputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(e) => handleLogoSelected(e.target.files)}
                />
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => inputRef.current?.click()}
                    disabled={uploading}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    {uploading ? 'Caricamento...' : ente.logoDataUrl ? 'Sostituisci logo' : 'Carica logo'}
                  </button>
                  {ente.logoDataUrl && (
                    <button
                      type="button"
                      onClick={handleRemoveLogo}
                      className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-slate-600 hover:text-red-700 rounded-lg cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Rimuovi
                    </button>
                  )}
                </div>
                <p className="text-[11px] text-slate-500">
                  PNG con sfondo trasparente consigliato (anche JPG o WebP). Proporzioni preservate automaticamente.
                </p>
              </div>
            </div>
            {uploadError && <p className="text-xs text-red-700">{uploadError}</p>}
          </div>

          <div className="space-y-4 pt-3 border-t border-slate-100">
            <div>
              <label className={labelClass}>Nome dell&apos;ente</label>
              <input
                type="text"
                value={ente.nomeEnte}
                onChange={(e) => onChange({ ...ente, nomeEnte: e.target.value })}
                placeholder="Es. Provincia di Brindisi"
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass}>Settore / Ufficio</label>
              <input
                type="text"
                value={ente.settoreUfficio}
                onChange={(e) => onChange({ ...ente, settoreUfficio: e.target.value })}
                placeholder="Es. Settore Viabilità e Mobilità — Ufficio Strade Provinciali"
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass}>Riga aggiuntiva (facoltativo)</label>
              <input
                type="text"
                value={ente.sottotitolo}
                onChange={(e) => onChange({ ...ente, sottotitolo: e.target.value })}
                placeholder="Es. Servizio Concessioni, Autorizzazioni e Vigilanza"
                className={inputClass}
              />
            </div>
          </div>
        </div>

        {/* Live PDF Masthead Preview */}
        <div className="lg:col-span-6 space-y-2.5">
          <p className="text-xs font-medium text-slate-600">Anteprima intestazione su foglio A4</p>
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
            <div className="h-1.5 bg-blue-700" />
            <div className="p-6 space-y-4">
              {(ente.logoDataUrl ||
                ente.nomeEnte.trim() ||
                ente.settoreUfficio.trim() ||
                ente.sottotitolo.trim()) && (
                <div className="flex items-center gap-4 pb-4 border-b border-slate-200">
                  {ente.logoDataUrl && (
                    <div className="w-16 h-12 flex items-center justify-center shrink-0">
                      <img
                        src={ente.logoDataUrl}
                        alt="Anteprima logo"
                        referrerPolicy="no-referrer"
                        className="max-w-full max-h-full object-contain"
                      />
                    </div>
                  )}
                  <div className="min-w-0 space-y-0.5">
                    {ente.nomeEnte.trim() && (
                      <p className="text-sm font-bold text-slate-900 leading-snug">{ente.nomeEnte.trim()}</p>
                    )}
                    {ente.settoreUfficio.trim() && (
                      <p className="text-xs text-slate-700 leading-snug">{ente.settoreUfficio.trim()}</p>
                    )}
                    {ente.sottotitolo.trim() && (
                      <p className="text-[11px] text-slate-500 leading-snug">{ente.sottotitolo.trim()}</p>
                    )}
                  </div>
                </div>
              )}

              <div className="flex items-start justify-between gap-4">
                <div className="space-y-0.5">
                  <p className="text-base font-bold text-slate-900 tracking-tight">REPORT FOTOGRAFICO DI SOPRALLUOGO</p>
                  <p className="text-[11px] text-slate-500">Pratica 2026/148 · SP 14 · Km 12+450 · Destro (DX)</p>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 grid grid-cols-2 gap-3">
                <div className="h-20 rounded bg-slate-50 border border-slate-200" />
                <div className="h-20 rounded bg-slate-50 border border-slate-200" />
              </div>
            </div>
          </div>
          <p className="text-[11px] text-slate-500">
            Le modifiche vengono salvate automaticamente sul dispositivo e applicate a tutti i PDF generati, agli
            allegati Gmail e alle cartelle esportate.
          </p>
        </div>
      </div>
    </div>
  );
}
