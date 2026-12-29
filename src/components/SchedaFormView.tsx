import { useMemo, useState } from 'react';
import {
  ArrowRight,
  BookmarkPlus,
  CheckCircle2,
  Download,
  ExternalLink,
  FolderDown,
  LocateFixed,
  Plus,
  RotateCcw,
  Save,
  Settings2,
  Trash2,
  XCircle,
} from 'lucide-react';
import {
  INSPECTION_TYPE_LABELS,
  OUTCOME_LABELS,
  ROAD_SIDE_LABELS,
  createChecklistForType,
  type ArticleCategory,
  type ArticoloViolatoItem,
  type ChecklistItem,
  type InspectionOpinion,
  type InspectionOutcome,
  type InspectionType,
  type RoadSide,
  type SchedaSopralluogo,
} from '../types';
import { SignaturePad } from './SignaturePad';

interface SchedaFormViewProps {
  scheda: SchedaSopralluogo;
  articoliViolati: ArticoloViolatoItem[];
  isEditingSavedRecord: boolean;
  onChange: (next: SchedaSopralluogo) => void;
  onAddCustomArticle: (articolo: ArticoloViolatoItem) => void;
  onSaveToArchive: () => void;
  onSaveToLocalFolder: () => void;
  onGoToArticoli: () => void;
  onDownloadPdf: () => void;
  onGoToPhotos: () => void;
  onGoToReply: () => void;
}

const TYPE_OPTIONS: InspectionType[] = ['accesso', 'recinzione', 'cartello'];
const SIDE_OPTIONS: RoadSide[] = ['dx', 'sx', 'entrambi'];
const OUTCOME_OPTIONS: InspectionOutcome[] = ['conforme', 'attenzione', 'non_conforme', 'na'];

function parseCoord(raw: string): number | null {
  const normalized = raw.trim().replace(',', '.');
  if (!normalized) return null;
  const num = Number(normalized);
  return Number.isFinite(num) ? num : null;
}

export function SchedaFormView({
  scheda,
  articoliViolati,
  isEditingSavedRecord,
  onChange,
  onAddCustomArticle,
  onSaveToArchive,
  onSaveToLocalFolder,
  onGoToArticoli,
  onDownloadPdf,
  onGoToPhotos,
  onGoToReply,
}: SchedaFormViewProps) {
  const [locating, setLocating] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [showAllArticles, setShowAllArticles] = useState(false);
  const [savedArticleNotice, setSavedArticleNotice] = useState<string | null>(null);

  const update = <K extends keyof SchedaSopralluogo>(key: K, value: SchedaSopralluogo[K]) => {
    onChange({ ...scheda, [key]: value });
  };

  const handleTypeChange = (nextType: InspectionType) => {
    if (nextType === scheda.tipoIntervento) return;
    const hasCustomNotes = scheda.checklist.some((c) => c.note.trim().length > 0 || c.esito !== 'conforme');
    onChange({
      ...scheda,
      tipoIntervento: nextType,
      checklist: hasCustomNotes ? scheda.checklist : createChecklistForType(nextType),
    });
  };

  const handleOpinionChange = (nextOpinion: InspectionOpinion) => {
    onChange({ ...scheda, parere: nextOpinion });
  };

  const handleDetectGps = () => {
    setGpsError(null);
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsError('Geolocalizzazione non supportata da questo browser. Inserisci le coordinate manualmente.');
      return;
    }

    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const lat = position.coords.latitude.toFixed(6);
        const lon = position.coords.longitude.toFixed(6);
        onChange({
          ...scheda,
          latitudine: lat,
          longitudine: lon,
          gpsPrecisioneM: Number.isFinite(position.coords.accuracy) ? position.coords.accuracy : null,
          gpsDataRilevazione: new Date().toISOString(),
        });
        setLocating(false);
      },
      (err) => {
        setLocating(false);
        if (err.code === err.PERMISSION_DENIED) {
          setGpsError(
            'Permesso posizione negato. Abilita la geolocalizzazione oppure inserisci Latitudine e Longitudine manualmente.',
          );
        } else if (err.code === err.TIMEOUT) {
          setGpsError('Tempo scaduto durante la rilevazione GPS. Riprova o inserisci le coordinate manualmente.');
        } else {
          setGpsError('Posizione GPS non disponibile al momento. Inserisci le coordinate manualmente.');
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 12000,
        maximumAge: 0,
      },
    );
  };

  const updateChecklist = (id: string, patch: Partial<ChecklistItem>) => {
    onChange({
      ...scheda,
      checklist: scheda.checklist.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    });
  };

  const addChecklistRow = () => {
    const newItem: ChecklistItem = {
      id: `chk-${Date.now()}`,
      voce: '',
      esito: 'conforme',
      note: '',
    };
    onChange({ ...scheda, checklist: [...scheda.checklist, newItem] });
  };

  const removeChecklistRow = (id: string) => {
    onChange({ ...scheda, checklist: scheda.checklist.filter((item) => item.id !== id) });
  };

  const suggestedArticles = useMemo(() => {
    if (showAllArticles) return articoliViolati;
    if (scheda.tipoIntervento === 'cartello') {
      return articoliViolati.filter(
        (a) => a.categoria === 'pubblicita_extraurbana' || a.categoria === 'generale',
      );
    }
    if (scheda.tipoIntervento === 'recinzione') {
      return articoliViolati.filter(
        (a) => a.categoria === 'recinzione' || a.categoria === 'accesso' || a.categoria === 'generale',
      );
    }
    return articoliViolati.filter((a) => a.categoria === 'accesso' || a.categoria === 'generale');
  }, [articoliViolati, scheda.tipoIntervento, showAllArticles]);

  const appendArticleSuggestion = (art: ArticoloViolatoItem) => {
    const formatted = art.descrizione ? `${art.codice} (${art.descrizione})` : art.codice;
    const current = scheda.articoloCodice.trim();
    if (!current) {
      update('articoloCodice', formatted);
      return;
    }
    if (current.includes(art.codice)) return;
    update('articoloCodice', `${current}; ${formatted}`);
  };

  const handleSaveCurrentArticleToArchive = () => {
    const code = scheda.articoloCodice.trim();
    if (!code) return;
    const cat: ArticleCategory =
      scheda.tipoIntervento === 'cartello' ? 'pubblicita_extraurbana' : scheda.tipoIntervento;
    onAddCustomArticle({
      id: `art-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      codice: code.slice(0, 120),
      descrizione: '',
      categoria: cat,
    });
    setSavedArticleNotice('Salvato nell’archivio articoli violati.');
    setTimeout(() => setSavedArticleNotice(null), 2400);
  };

  const latNum = parseCoord(scheda.latitudine);
  const lonNum = parseCoord(scheda.longitudine);
  const hasValidCoords =
    latNum !== null && lonNum !== null && latNum >= -90 && latNum <= 90 && lonNum >= -180 && lonNum <= 180;
  const mapsHref = hasValidCoords
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${latNum.toFixed(6)},${lonNum.toFixed(6)}`)}`
    : null;
  const mapsNavHref = hasValidCoords
    ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${latNum.toFixed(6)},${lonNum.toFixed(6)}`)}`
    : null;

  const inputClass =
    'w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600';
  const labelClass = 'block text-xs font-medium text-slate-600 mb-1';

  return (
    <div className="max-w-5xl mx-auto px-6 py-7 space-y-8">
      <div className="border-b border-slate-200 pb-5">
        <div className="space-y-1">
          <h2 className="text-xl font-semibold text-slate-900 tracking-tight">Scheda di sopralluogo</h2>
          <p className="text-sm text-slate-600">
            Accessi su strade provinciali, recinzioni e cartelli pubblicitari — uso interno ufficio
            {isEditingSavedRecord ? ' · Modifica sopralluogo salvato' : ''}
          </p>
        </div>
      </div>

      {/* Tipologia */}
      <section className="space-y-3">
        <h3 className="text-sm font-semibold text-slate-900">1. Tipologia di sopralluogo</h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 p-1 bg-slate-100 rounded-lg">
          {TYPE_OPTIONS.map((opt) => {
            const active = scheda.tipoIntervento === opt;
            return (
              <button
                key={opt}
                type="button"
                onClick={() => handleTypeChange(opt)}
                className={`px-3 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {INSPECTION_TYPE_LABELS[opt]}
              </button>
            );
          })}
        </div>
      </section>

      {/* Pratica & Intestatario */}
      <section className="space-y-4 pt-6 border-t border-slate-200">
        <h3 className="text-sm font-semibold text-slate-900">2. Dati pratica</h3>
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
          <div className="md:col-span-4">
            <label className={labelClass}>Numero di pratica</label>
            <input
              type="text"
              value={scheda.numeroPratica}
              onChange={(e) => update('numeroPratica', e.target.value)}
              className={`${inputClass} font-mono tabular-nums`}
              placeholder="Es. 2026/148"
            />
          </div>
          <div className="md:col-span-4">
            <label className={labelClass}>Intestatario della pratica</label>
            <input
              type="text"
              value={scheda.intestatario}
              onChange={(e) => update('intestatario', e.target.value)}
              className={inputClass}
              placeholder="Nome, cognome o ditta"
            />
          </div>
          <div className="md:col-span-2">
            <label className={labelClass}>Data</label>
            <input
              type="date"
              value={scheda.dataSopralluogo}
              onChange={(e) => update('dataSopralluogo', e.target.value)}
              className={`${inputClass} font-mono tabular-nums`}
            />
          </div>
          <div className="md:col-span-2">
            <label className={labelClass}>Ora</label>
            <input
              type="time"
              value={scheda.oraSopralluogo}
              onChange={(e) => update('oraSopralluogo', e.target.value)}
              className={`${inputClass} font-mono tabular-nums`}
            />
          </div>
        </div>
      </section>

      {/* Strada, Kilometrica, Lato & GPS */}
      <section className="space-y-4 pt-6 border-t border-slate-200">
        <h3 className="text-sm font-semibold text-slate-900">3. Localizzazione stradale e coordinate GPS</h3>
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
          <div className="md:col-span-4">
            <label className={labelClass}>Numero di strada</label>
            <input
              type="text"
              value={scheda.numeroStrada}
              onChange={(e) => update('numeroStrada', e.target.value)}
              className={`${inputClass} font-mono tabular-nums`}
              placeholder="Es. SP 14"
            />
          </div>
          <div className="md:col-span-4">
            <label className={labelClass}>Kilometrica (Km)</label>
            <input
              type="text"
              value={scheda.kilometrica}
              onChange={(e) => update('kilometrica', e.target.value)}
              className={`${inputClass} font-mono tabular-nums`}
              placeholder="Es. 12+450"
            />
          </div>
          <div className="md:col-span-4">
            <label className={labelClass}>Lato</label>
            <select
              value={scheda.lato}
              onChange={(e) => update('lato', e.target.value as RoadSide)}
              className={inputClass}
            >
              {SIDE_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {ROAD_SIDE_LABELS[opt]}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <p className="text-xs font-medium text-slate-800">Coordinate GPS (WGS84)</p>
              <p className="text-xs text-slate-500">
                Rileva dalla posizione del dispositivo oppure inserisci Latitudine e Longitudine manualmente.
              </p>
            </div>
            <button
              type="button"
              onClick={handleDetectGps}
              disabled={locating}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              <LocateFixed className={`w-3.5 h-3.5 ${locating ? 'animate-pulse' : ''}`} />
              {locating ? 'Rilevazione GPS...' : 'Rileva posizione GPS'}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={labelClass}>Latitudine</label>
              <input
                type="text"
                inputMode="decimal"
                value={scheda.latitudine}
                onChange={(e) => onChange({ ...scheda, latitudine: e.target.value, gpsPrecisioneM: null })}
                className={`${inputClass} font-mono tabular-nums`}
                placeholder="Es. 40.640123"
              />
            </div>
            <div>
              <label className={labelClass}>Longitudine</label>
              <input
                type="text"
                inputMode="decimal"
                value={scheda.longitudine}
                onChange={(e) => onChange({ ...scheda, longitudine: e.target.value, gpsPrecisioneM: null })}
                className={`${inputClass} font-mono tabular-nums`}
                placeholder="Es. 17.941234"
              />
            </div>
          </div>

          {gpsError && (
            <p role="alert" className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2">
              {gpsError}
            </p>
          )}

          {(hasValidCoords || scheda.gpsPrecisioneM !== null) && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-slate-600">
              <span className="font-mono tabular-nums">
                {hasValidCoords ? `${latNum.toFixed(6)}, ${lonNum.toFixed(6)}` : ''}
                {scheda.gpsPrecisioneM !== null ? ` · Precisione stimata ±${Math.round(scheda.gpsPrecisioneM)} m` : ''}
              </span>
              <div className="flex items-center gap-4">
                {mapsNavHref && (
                  <a
                    href={mapsNavHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-blue-700 hover:text-blue-900"
                  >
                    Naviga con Google Maps
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
                {mapsHref && (
                  <a
                    href={mapsHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-slate-600 hover:text-slate-900"
                  >
                    Apri su mappa
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
                <button
                  type="button"
                  onClick={() =>
                    onChange({
                      ...scheda,
                      latitudine: '',
                      longitudine: '',
                      gpsPrecisioneM: null,
                      gpsDataRilevazione: '',
                    })
                  }
                  className="text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  Azzera
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Parere */}
      <section className="space-y-4 pt-6 border-t border-slate-200">
        <h3 className="text-sm font-semibold text-slate-900">4. Parere di sopralluogo</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-lg">
          <button
            type="button"
            onClick={() => handleOpinionChange('favorevole')}
            className={`flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold rounded-lg border transition-colors cursor-pointer ${
              scheda.parere === 'favorevole'
                ? 'bg-emerald-50 border-emerald-600 text-emerald-800'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <CheckCircle2 className="w-4 h-4" />
            Favorevole
          </button>
          <button
            type="button"
            onClick={() => handleOpinionChange('contrario')}
            className={`flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold rounded-lg border transition-colors cursor-pointer ${
              scheda.parere === 'contrario'
                ? 'bg-red-50 border-red-600 text-red-800'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <XCircle className="w-4 h-4" />
            Contrario
          </button>
        </div>

        {scheda.parere === 'contrario' && (
          <div className="bg-red-50/40 border border-red-200 rounded-lg p-4 space-y-4">
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-medium text-red-900">
                  Articolo del Codice della Strada / Regolamento violato
                </label>
                <button
                  type="button"
                  onClick={onGoToArticoli}
                  className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-900 cursor-pointer"
                >
                  <Settings2 className="w-3.5 h-3.5" />
                  Gestisci archivio articoli
                </button>
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={scheda.articoloCodice}
                  onChange={(e) => update('articoloCodice', e.target.value)}
                  className={inputClass}
                  placeholder="Es. Art. 23 D.Lgs. 285/1992 — Art. 51 c. 2 D.P.R. 495/1992"
                />
                <button
                  type="button"
                  onClick={handleSaveCurrentArticleToArchive}
                  disabled={!scheda.articoloCodice.trim()}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40"
                >
                  <BookmarkPlus className="w-3.5 h-3.5" />
                  Salva in archivio
                </button>
              </div>

              {savedArticleNotice && <p className="text-xs text-emerald-700 font-medium">{savedArticleNotice}</p>}

              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                {suggestedArticles.map((art) => (
                  <button
                    key={art.id}
                    type="button"
                    onClick={() => appendArticleSuggestion(art)}
                    title={art.descrizione || art.codice}
                    className="px-2.5 py-1 text-[11px] font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:border-red-300 hover:text-red-800 transition-colors cursor-pointer"
                  >
                    + {art.codice}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setShowAllArticles((v) => !v)}
                  className="px-2 py-1 text-[11px] font-medium text-blue-700 hover:underline cursor-pointer"
                >
                  {showAllArticles ? 'Mostra principali' : `Mostra tutti (${articoliViolati.length})`}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-red-900 mb-1">Altri motivi del parere contrario</label>
              <textarea
                rows={3}
                value={scheda.altriMotivi}
                onChange={(e) => update('altriMotivi', e.target.value)}
                className={inputClass}
                placeholder="Indica eventuali ulteriori motivi ostativi, carenze di visibilità, sicurezza, ecc."
              />
            </div>
          </div>
        )}
      </section>

      {/* Checklist - Generic Title as Requested */}
      <section className="space-y-3 pt-6 border-t border-slate-200">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-sm font-semibold text-slate-900">5. Verifiche del Sopralluogo</h3>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => update('checklist', createChecklistForType(scheda.tipoIntervento))}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Ripristina elenco
            </button>
            <button
              type="button"
              onClick={addChecklistRow}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Aggiungi voce
            </button>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
          <table className="w-full text-sm border-collapse min-w-[600px]">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-left text-xs font-medium text-slate-600">
                <th className="py-2.5 px-3">Elemento verificato</th>
                <th className="py-2.5 px-3 w-36">Esito</th>
                <th className="py-2.5 px-3 w-64">Note / Misure</th>
                <th className="py-2.5 px-2 w-10" aria-label="Azioni" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {scheda.checklist.map((item) => (
                <tr key={item.id} className="align-top">
                  <td className="p-2">
                    <input
                      type="text"
                      value={item.voce}
                      onChange={(e) => updateChecklist(item.id, { voce: e.target.value })}
                      placeholder="Descrivi la verifica eseguita"
                      className="w-full px-2 py-1.5 text-xs text-slate-900 border border-transparent hover:border-slate-200 focus:border-blue-600 focus:bg-white rounded focus:outline-none"
                    />
                  </td>
                  <td className="p-2">
                    <select
                      value={item.esito}
                      onChange={(e) => updateChecklist(item.id, { esito: e.target.value as InspectionOutcome })}
                      className={`w-full px-2 py-1.5 text-xs font-medium border border-slate-200 rounded focus:outline-none focus:border-blue-600 bg-white ${
                        item.esito === 'conforme'
                          ? 'text-emerald-700'
                          : item.esito === 'attenzione'
                            ? 'text-amber-700'
                            : item.esito === 'non_conforme'
                              ? 'text-red-700'
                              : 'text-slate-600'
                      }`}
                    >
                      {OUTCOME_OPTIONS.map((opt) => (
                        <option key={opt} value={opt} className="text-slate-900">
                          {OUTCOME_LABELS[opt]}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="p-2">
                    <input
                      type="text"
                      value={item.note}
                      onChange={(e) => updateChecklist(item.id, { note: e.target.value })}
                      placeholder="Es. distanza 18 m da incrocio"
                      className="w-full px-2 py-1.5 text-xs text-slate-700 border border-transparent hover:border-slate-200 focus:border-blue-600 focus:bg-white rounded focus:outline-none"
                    />
                  </td>
                  <td className="p-2 text-center">
                    <button
                      type="button"
                      onClick={() => removeChecklistRow(item.id)}
                      title="Rimuovi voce"
                      className="p-1.5 text-slate-400 hover:text-red-600 rounded cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
              {scheda.checklist.length === 0 && (
                <tr>
                  <td colSpan={4} className="py-6 text-center text-xs text-slate-500">
                    Nessuna verifica inserita.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Note tecniche & Tecnico rilevatore */}
      <section className="space-y-4 pt-6 border-t border-slate-200">
        <h3 className="text-sm font-semibold text-slate-900">6. Note tecniche e firma</h3>
        <div>
          <label className={labelClass}>Note / osservazioni del sopralluogo (facoltativo)</label>
          <textarea
            rows={3}
            value={scheda.noteTecniche}
            onChange={(e) => update('noteTecniche', e.target.value)}
            className={inputClass}
            placeholder="Annotazioni utili per l'istruttoria interna dell'ufficio..."
          />
        </div>

        <div className="max-w-md">
          <label className={labelClass}>Tecnico rilevatore</label>
          <input
            type="text"
            value={scheda.tecnicoRilevatore}
            onChange={(e) => update('tecnicoRilevatore', e.target.value)}
            className={inputClass}
            placeholder="Nome e cognome tecnico d'ufficio"
          />
        </div>

        <div className="pt-1 max-w-lg">
          <SignaturePad
            value={scheda.firmaTecnicoDataUrl}
            onChange={(url) => update('firmaTecnicoDataUrl', url)}
          />
        </div>
      </section>

      {/* Bottom Action Bar */}
      <section className="pt-6 border-t border-slate-200">
        <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onSaveToArchive}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              {isEditingSavedRecord ? 'Aggiorna archivio' : 'Salva in archivio'}
            </button>
            <button
              type="button"
              onClick={onSaveToLocalFolder}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FolderDown className="w-3.5 h-3.5" />
              Salva cartella
            </button>
            <button
              type="button"
              onClick={onDownloadPdf}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              PDF
            </button>
            <button
              type="button"
              onClick={onGoToPhotos}
              className="px-3.5 py-2.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Report foto
            </button>
          </div>
          <button
            type="button"
            onClick={onGoToReply}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
          >
            Trasmetti Sopralluogo
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </section>
    </div>
  );
}
