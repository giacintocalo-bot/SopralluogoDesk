import { useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Camera,
  Download,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  OUTCOME_LABELS,
  type FotoReportItem,
  type InspectionOutcome,
} from '../types';
import { compressImageFile, formatBytes } from '../lib/imageUtils';
import { CameraCaptureModal } from './CameraCaptureModal';

interface PhotoReportViewProps {
  photos: FotoReportItem[];
  layout: '2up' | '1up';
  onLayoutChange: (layout: '2up' | '1up') => void;
  onChange: (photos: FotoReportItem[]) => void;
  onDownloadPdf: () => void;
  onGoToReply: () => void;
}

const OUTCOME_OPTIONS: InspectionOutcome[] = ['conforme', 'attenzione', 'non_conforme', 'na'];

function renumberPhotos(list: FotoReportItem[]): FotoReportItem[] {
  return list.map((p, idx) => ({
    ...p,
    codice: `F${String(idx + 1).padStart(2, '0')}`,
  }));
}

export function PhotoReportView({
  photos,
  layout,
  onLayoutChange,
  onChange,
  onDownloadPdf,
  onGoToReply,
}: PhotoReportViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const [processing, setProcessing] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const isMobileOrNative = () => {
    if (typeof window === 'undefined') return false;
    const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
    if (cap?.isNativePlatform?.()) return true;
    return /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '');
  };

  const handleOpenCamera = () => {
    setUploadError(null);
    if (isMobileOrNative()) {
      cameraInputRef.current?.click();
      return;
    }
    setCameraOpen(true);
  };

  const handleFiles = async (fileList: FileList | File[] | null) => {
    if (!fileList || fileList.length === 0) return;
    setProcessing(true);
    setUploadError(null);
    const today = new Date().toISOString().slice(0, 10);
    const added: FotoReportItem[] = [];
    const errors: string[] = [];

    for (const file of Array.from(fileList)) {
      if (!file.type.startsWith('image/')) {
        errors.push(`"${file.name}" non è un'immagine valida.`);
        continue;
      }
      try {
        const compressed = await compressImageFile(file, 1150, 0.72);
        added.push({
          id: `foto-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          codice: '',
          dataUrl: compressed.dataUrl,
          width: compressed.width,
          height: compressed.height,
          zona: '',
          didascalia: '',
          esito: 'attenzione',
          dataScatto: file.lastModified
            ? new Date(file.lastModified).toISOString().slice(0, 10)
            : today,
          originalSizeBytes: file.size,
          compressedSizeBytes: compressed.sizeBytes,
        });
      } catch {
        errors.push(`Impossibile elaborare "${file.name}".`);
      }
    }

    if (added.length > 0) {
      onChange(renumberPhotos([...photos, ...added]));
    }
    if (errors.length > 0) {
      setUploadError(errors.join(' '));
    }
    setProcessing(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    if (cameraInputRef.current) {
      cameraInputRef.current.value = '';
    }
  };

  const updatePhoto = (id: string, patch: Partial<FotoReportItem>) => {
    onChange(photos.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  };

  const removePhoto = (id: string) => {
    onChange(renumberPhotos(photos.filter((p) => p.id !== id)));
  };

  const movePhoto = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= photos.length) return;
    const next = [...photos];
    const [item] = next.splice(index, 1);
    next.splice(target, 0, item);
    onChange(renumberPhotos(next));
  };

  const totalCompressed = photos.reduce((acc, p) => acc + p.compressedSizeBytes, 0);

  return (
    <div className="max-w-5xl mx-auto px-6 py-7 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div className="space-y-1">
          <h2 className="text-xl font-semibold text-slate-900 tracking-tight">Report fotografico</h2>
          <p className="text-sm text-slate-600">
            Carica gli scatti del sopralluogo. Le immagini vengono ottimizzate automaticamente per restare entro il
            limite email.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => onLayoutChange('2up')}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                layout === '2up' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              4 foto / pag
            </button>
            <button
              type="button"
              onClick={() => onLayoutChange('1up')}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                layout === '1up' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              2 foto / pag
            </button>
          </div>

          <button
            type="button"
            onClick={onDownloadPdf}
            disabled={photos.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            Scarica PDF
          </button>

          <button
            type="button"
            onClick={onGoToReply}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
          >
            Trasmetti Sopralluogo
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Dropzone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          handleFiles(e.dataTransfer.files);
        }}
        className={`rounded-xl border border-dashed px-6 py-8 text-center transition-colors ${
          dragging ? 'border-blue-600 bg-blue-50/50' : 'border-slate-300 bg-white'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={(e) => handleFiles(e.target.files)}
        />
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => handleFiles(e.target.files)}
        />
        <Upload className="w-6 h-6 text-slate-400 mx-auto" />
        <p className="mt-2.5 text-sm font-medium text-slate-800">
          {processing ? 'Ottimizzazione foto in corso...' : 'Scatta direttamente con la fotocamera o carica dalla galleria'}
        </p>
        <p className="mt-1 text-xs text-slate-500">
          JPG, PNG o WebP · Compressione automatica per invio rapido tramite email e app
        </p>
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={handleOpenCamera}
            disabled={processing}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer disabled:opacity-50"
          >
            <Camera className="w-3.5 h-3.5" />
            Scatta foto
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={processing}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer disabled:opacity-50"
          >
            <Upload className="w-3.5 h-3.5" />
            Seleziona immagini
          </button>
        </div>
      </div>

      {uploadError && (
        <p role="alert" className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5">
          {uploadError}
        </p>
      )}

      {/* Summary line */}
      {photos.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
          <span className="font-mono tabular-nums">
            {photos.length} {photos.length === 1 ? 'fotografia inserita' : 'fotografie inserite'} · Peso stimato
            immagini: {formatBytes(totalCompressed)}
          </span>
          {totalCompressed > 15 * 1024 * 1024 && (
            <span className="text-amber-700 font-medium">
              Attenzione: avvicinandosi a 18 MB il PDF potrebbe superare il limite allegato delle app email.
            </span>
          )}
        </div>
      )}

      {/* Grid */}
      {photos.length === 0 ? (
        <div className="py-12 text-center space-y-2">
          <Camera className="w-8 h-8 text-slate-300 mx-auto" />
          <p className="text-sm font-medium text-slate-700">Nessuna foto aggiunta</p>
          <p className="text-xs text-slate-500">
            Il report fotografico è facoltativo: puoi preparare la risposta anche allegando la sola scheda tecnica.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {photos.map((photo, index) => (
            <div
              key={photo.id}
              className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col"
            >
              <div className="relative aspect-[4/3] bg-slate-100">
                <img
                  src={photo.dataUrl}
                  alt={photo.didascalia || `Foto ${photo.codice}`}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>

              <div className="p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs text-slate-600">
                    <span className="font-mono font-semibold text-slate-900 tabular-nums">{photo.codice}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{formatBytes(photo.compressedSizeBytes)}</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => movePhoto(index, -1)}
                      disabled={index === 0}
                      title="Sposta prima"
                      className="p-1.5 text-slate-500 hover:text-slate-900 rounded cursor-pointer disabled:opacity-30"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => movePhoto(index, 1)}
                      disabled={index === photos.length - 1}
                      title="Sposta dopo"
                      className="p-1.5 text-slate-500 hover:text-slate-900 rounded cursor-pointer disabled:opacity-30"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removePhoto(photo.id)}
                      title="Elimina foto"
                      className="p-1.5 text-slate-400 hover:text-red-600 rounded cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">Zona / Ambiente</label>
                    <input
                      type="text"
                      value={photo.zona}
                      onChange={(e) => updatePhoto(photo.id, { zona: e.target.value })}
                      placeholder="Es. Imbocco lato DX / Vista monte"
                      className="w-full px-2.5 py-1.5 text-xs text-slate-900 border border-slate-200 rounded-md focus:outline-none focus:border-blue-600"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">Stato rilevato</label>
                    <select
                      value={photo.esito}
                      onChange={(e) => updatePhoto(photo.id, { esito: e.target.value as InspectionOutcome })}
                      className="w-full px-2.5 py-1.5 text-xs text-slate-900 bg-white border border-slate-200 rounded-md focus:outline-none focus:border-blue-600"
                    >
                      {OUTCOME_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {OUTCOME_LABELS[opt]}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Didascalia tecnica</label>
                  <textarea
                    rows={2}
                    value={photo.didascalia}
                    onChange={(e) => updatePhoto(photo.id, { didascalia: e.target.value })}
                    placeholder="Descrivi il dettaglio fotografato, lesioni o conformità..."
                    className="w-full px-2.5 py-1.5 text-xs text-slate-900 border border-slate-200 rounded-md focus:outline-none focus:border-blue-600"
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {cameraOpen && (
        <CameraCaptureModal
          onCapture={(file) => {
            handleFiles([file]);
          }}
          onClose={() => setCameraOpen(false)}
        />
      )}
    </div>
  );
}
