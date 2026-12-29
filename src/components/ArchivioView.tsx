import { useMemo, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Download,
  FilePlus2,
  FolderDown,
  FolderOpen,
  Search,
  Share2,
  Trash2,
  XCircle,
} from 'lucide-react';
import {
  INSPECTION_TYPE_SHORT,
  OPINION_LABELS,
  ROAD_SIDE_LABELS,
  type InspectionOpinion,
  type InspectionType,
  type IntestazioneEnte,
  type SopralluogoArchiviato,
} from '../types';
import { formatItalianDate } from '../lib/imageUtils';
import {
  generateFascicoloUnicoPdf,
  generateReportFotograficoPdf,
  generateSchedaSopralluogoPdf,
  triggerPdfDownload,
} from '../lib/pdfGenerator';
import { buildReplyTemplate } from '../lib/replyTemplate';
import { fromGeneratedPdf, shareDocumentsWithApp } from '../lib/shareUtils';

interface ArchivioViewProps {
  records: SopralluogoArchiviato[];
  activeRecordId: string | null;
  ente: IntestazioneEnte;
  onOpenRecord: (record: SopralluogoArchiviato) => void;
  onSaveRecordToFolder: (record: SopralluogoArchiviato, forcePickFolder?: boolean) => Promise<void>;
  onShareRecordFeedback?: (
    record: SopralluogoArchiviato,
    message: string,
    method: 'email_launcher' | 'capacitor' | 'webshare' | 'fallback',
  ) => void;
  onDeleteRecord: (id: string) => void;
  onStartNew: () => void;
}

export function ArchivioView({
  records,
  activeRecordId,
  ente,
  onOpenRecord,
  onSaveRecordToFolder,
  onShareRecordFeedback,
  onDeleteRecord,
  onStartNew,
}: ArchivioViewProps) {
  const [search, setSearch] = useState('');
  const [opinionFilter, setOpinionFilter] = useState<'tutti' | InspectionOpinion>('tutti');
  const [typeFilter, setTypeFilter] = useState<'tutte' | InspectionType>('tutte');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [exportingId, setExportingId] = useState<string | null>(null);
  const [sharingId, setSharingId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return records.filter((rec) => {
      const s = rec.scheda;
      if (opinionFilter !== 'tutti' && s.parere !== opinionFilter) return false;
      if (typeFilter !== 'tutte' && s.tipoIntervento !== typeFilter) return false;
      if (!q) return true;
      const haystack = [
        s.numeroPratica,
        s.intestatario,
        s.numeroStrada,
        s.kilometrica,
        s.articoloCodice,
        s.altriMotivi,
        s.noteTecniche,
        s.tecnicoRilevatore,
        rec.folderName,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [opinionFilter, records, search, typeFilter]);

  const handleExport = async (record: SopralluogoArchiviato) => {
    setExportingId(record.id);
    try {
      await onSaveRecordToFolder(record);
    } finally {
      setExportingId(null);
    }
  };

  const handleDownloadScheda = (record: SopralluogoArchiviato) => {
    triggerPdfDownload(generateSchedaSopralluogoPdf(record.scheda, ente));
  };

  const handleDownloadFoto = (record: SopralluogoArchiviato) => {
    if (record.photos.length === 0) return;
    triggerPdfDownload(generateReportFotograficoPdf(record.scheda, record.photos, record.photoLayout, ente));
  };

  const handleShareRecord = async (record: SopralluogoArchiviato) => {
    setSharingId(record.id);
    try {
      const pdf =
        record.photos.length > 0
          ? generateFascicoloUnicoPdf(record.scheda, record.photos, record.photoLayout, ente)
          : generateSchedaSopralluogoPdf(record.scheda, ente);
      const attachments = [fromGeneratedPdf(pdf)];
      const subject = `Scheda di sopralluogo ${record.scheda.numeroPratica || record.scheda.numeroStrada || 'Strada Provinciale'}`;
      const bodyText = buildReplyTemplate({
        senderName: record.scheda.intestatario,
        scheda: record.scheda,
        includeScheda: true,
        includeFotoReport: record.photos.length > 0,
        photoCount: record.photos.length,
      });
      const res = await shareDocumentsWithApp({
        subject,
        bodyText,
        attachments,
        preferGmail: false,
        dialogTitle: 'Trasmetti sopralluogo PDF',
      });
      if (res.method !== 'cancelled') {
        onShareRecordFeedback?.(record, res.message, res.method);
      }
    } finally {
      setSharingId(null);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-6 py-7 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div className="space-y-1">
          <h2 className="text-xl font-semibold text-slate-900 tracking-tight">Archivio sopralluoghi salvati</h2>
          <p className="text-sm text-slate-600">
            Elenco locale dei sopralluoghi salvati sul dispositivo. Puoi riaprirli, cercarli oppure esportare la
            cartella completa con scheda PDF e report fotografico.
          </p>
        </div>

        <button
          type="button"
          onClick={onStartNew}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
        >
          <FilePlus2 className="w-3.5 h-3.5" />
          Nuovo sopralluogo
        </button>
      </div>

      {/* Filters & Search */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(['tutti', 'favorevole', 'contrario'] as const).map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => setOpinionFilter(opt)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  opinionFilter === opt ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt === 'tutti' ? `Tutti (${records.length})` : opt === 'favorevole' ? 'Favorevoli' : 'Contrari'}
              </button>
            ))}
          </div>

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as 'tutte' | InspectionType)}
            aria-label="Filtra per tipologia"
            className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
          >
            <option value="tutte">Tutte le tipologie</option>
            <option value="accesso">Accesso stradale</option>
            <option value="recinzione">Recinzione</option>
            <option value="cartello">Cartello pubblicitario</option>
          </select>
        </div>

        <div className="relative w-full sm:w-80">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cerca pratica, intestatario, strada, Km..."
            className="w-full pl-8 pr-3 py-1.5 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
          />
        </div>
      </div>

      {/* Empty states */}
      {records.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl px-6 py-16 text-center space-y-3">
          <FolderOpen className="w-9 h-9 text-slate-300 mx-auto" />
          <div className="space-y-1">
            <p className="text-sm font-medium text-slate-800">Nessun sopralluogo ancora salvato</p>
            <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
              Compila una scheda e clicca «Salva in archivio» per conservarla sul dispositivo e poterla ritrovare o
              esportare in una cartella locale con il report fotografico.
            </p>
          </div>
          <button
            type="button"
            onClick={onStartNew}
            className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
          >
            <FilePlus2 className="w-3.5 h-3.5" />
            Compila primo sopralluogo
          </button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl px-6 py-12 text-center space-y-1">
          <p className="text-sm font-medium text-slate-700">Nessun risultato trovato</p>
          <p className="text-xs text-slate-500">Prova a cambiare testo di ricerca o filtri.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((rec) => {
            const s = rec.scheda;
            const isActive = activeRecordId === rec.id;
            const isConfirmingDelete = confirmDeleteId === rec.id;
            return (
              <div
                key={rec.id}
                className={`bg-white border rounded-xl p-5 transition-colors ${
                  isActive ? 'border-blue-300 bg-blue-50/20' : 'border-slate-200'
                }`}
              >
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                      <span className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                        {s.numeroPratica ? `Prat. ${s.numeroPratica}` : 'Senza numero pratica'}
                      </span>
                      <span aria-hidden="true" className="text-slate-300">
                        ·
                      </span>
                      <span className="text-sm font-medium text-slate-800 truncate">
                        {s.intestatario || 'Intestatario non indicato'}
                      </span>
                      <span aria-hidden="true" className="text-slate-300">
                        ·
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 text-xs font-semibold ${
                          s.parere === 'favorevole' ? 'text-emerald-700' : 'text-red-700'
                        }`}
                      >
                        {s.parere === 'favorevole' ? (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        ) : (
                          <XCircle className="w-3.5 h-3.5" />
                        )}
                        {OPINION_LABELS[s.parere]}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-600">
                      <span>{INSPECTION_TYPE_SHORT[s.tipoIntervento]}</span>
                      {s.numeroStrada && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">{s.numeroStrada}</span>
                        </>
                      )}
                      {s.kilometrica && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">Km {s.kilometrica}</span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span>Lato {ROAD_SIDE_LABELS[s.lato]}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{formatItalianDate(s.dataSopralluogo)}</span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                        <Camera className="w-3 h-3 text-slate-400" />
                        {rec.photos.length} foto
                      </span>
                    </div>

                    {(s.latitudine && s.longitudine) || rec.lastSavedFolderPath || s.articoloCodice ? (
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-500 pt-0.5">
                        {s.latitudine && s.longitudine && (
                          <span className="font-mono tabular-nums">
                            GPS: {s.latitudine}, {s.longitudine}
                          </span>
                        )}
                        {s.parere === 'contrario' && s.articoloCodice && (
                          <span className="text-red-700/90 truncate max-w-md">{s.articoloCodice}</span>
                        )}
                        {rec.lastSavedFolderPath && (
                          <span className="font-mono text-[11px] text-slate-500 truncate max-w-md">
                            Cartella: {rec.lastSavedFolderPath}
                          </span>
                        )}
                      </div>
                    ) : null}
                  </div>

                  {/* Actions */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onOpenRecord(rec)}
                      className="px-3.5 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Apri
                    </button>

                    <button
                      type="button"
                      onClick={() => handleShareRecord(rec)}
                      disabled={sharingId === rec.id}
                      title="Trasmetti fascicolo PDF unico (Scheda + Foto) tramite le app del dispositivo"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      {sharingId === rec.id ? 'Preparazione...' : 'Trasmetti'}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleExport(rec)}
                      disabled={exportingId === rec.id}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                    >
                      <FolderDown className="w-3.5 h-3.5" />
                      {exportingId === rec.id ? 'Salvataggio...' : 'Salva cartella'}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDownloadScheda(rec)}
                      title="Scarica PDF Scheda"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Scheda
                    </button>

                    {rec.photos.length > 0 && (
                      <button
                        type="button"
                        onClick={() => handleDownloadFoto(rec)}
                        title="Scarica PDF Report Fotografico"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Foto
                      </button>
                    )}

                    {isConfirmingDelete ? (
                      <div className="inline-flex items-center gap-1.5 pl-1">
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteRecord(rec.id);
                            setConfirmDeleteId(null);
                          }}
                          className="px-2.5 py-1.5 text-xs font-medium text-white bg-red-600 hover:bg-red-700 rounded-lg cursor-pointer"
                        >
                          Elimina
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                        >
                          Annulla
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(rec.id)}
                        title="Elimina sopralluogo"
                        className="p-1.5 text-slate-400 hover:text-red-600 rounded-lg cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
