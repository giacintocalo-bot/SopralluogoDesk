import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  Copy,
  Download,
  ExternalLink,
  LocateFixed,
  Mail,
  MapPin,
  Navigation,
  RefreshCw,
  Send,
} from 'lucide-react';
import {
  INSPECTION_TYPE_LABELS,
  REQUEST_PRIORITY_LABELS,
  ROAD_SIDE_LABELS,
  type AuthUser,
  type InspectionType,
  type IntestazioneEnte,
  type RequestPriority,
  type RichiestaSopralluogo,
  type RoadSide,
} from '../types';
import {
  buildGoogleMapsNavUrl,
  buildGoogleMapsViewUrl,
  formatCoordPair,
  parseCoordPairOrUrl,
} from '../lib/geoUtils';
import { formatBytes, formatItalianDate } from '../lib/imageUtils';
import {
  buildRichiestaEmailBody,
  buildRichiestaEmailSubject,
} from '../lib/replyTemplate';
import {
  generateRichiestaSopralluogoPdf,
  triggerPdfDownload,
} from '../lib/pdfGenerator';
import {
  GmailAuthError,
  createGmailDraft,
  sendGmailMessage,
} from '../lib/gmailApi';
import { buildMailtoHref } from '../lib/googleAuth';

interface RichiestaSopralluogoViewProps {
  user: AuthUser | null;
  accessToken: string | null;
  richiesta: RichiestaSopralluogo;
  ente: IntestazioneEnte;
  onChange: (next: RichiestaSopralluogo) => void;
  onImportFromScheda: () => void;
  onTransferToScheda: () => void;
  onSentSuccess?: (info: { to: string; subject: string }) => void;
  onAuthExpired: () => void;
  onGoToMail: () => void;
}

const TYPE_OPTIONS: InspectionType[] = ['accesso', 'recinzione', 'cartello'];
const SIDE_OPTIONS: RoadSide[] = ['dx', 'sx', 'entrambi'];
const PRIORITY_OPTIONS: RequestPriority[] = ['normale', 'urgente'];

export function RichiestaSopralluogoView({
  user,
  accessToken,
  richiesta,
  ente,
  onChange,
  onImportFromScheda,
  onTransferToScheda,
  onSentSuccess,
  onAuthExpired,
  onGoToMail,
}: RichiestaSopralluogoViewProps) {
  const [locating, setLocating] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [pasteRaw, setPasteRaw] = useState('');
  const [pasteFeedback, setPasteFeedback] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [copiedCoords, setCopiedCoords] = useState(false);
  const [copiedBody, setCopiedBody] = useState(false);
  const [bodyTouched, setBodyTouched] = useState(false);
  const [emailBody, setEmailBody] = useState(() => buildRichiestaEmailBody(richiesta, ente));
  const [submitting, setSubmitting] = useState<'draft' | 'send' | null>(null);
  const [confirmSendOpen, setConfirmSendOpen] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  const generatedBody = useMemo(() => buildRichiestaEmailBody(richiesta, ente), [ente, richiesta]);
  const defaultSubject = useMemo(() => buildRichiestaEmailSubject(richiesta), [richiesta]);

  useEffect(() => {
    if (!bodyTouched) {
      setEmailBody(generatedBody);
    }
  }, [bodyTouched, generatedBody]);

  const coordsText = formatCoordPair(richiesta.latitudine, richiesta.longitudine);
  const navUrl = buildGoogleMapsNavUrl(richiesta.latitudine, richiesta.longitudine);
  const viewUrl = buildGoogleMapsViewUrl(richiesta.latitudine, richiesta.longitudine);

  const effectiveSubject = richiesta.oggettoEmail.trim() || defaultSubject;

  const generatedPdf = useMemo(() => {
    if (!richiesta.allegaPdf) return null;
    return generateRichiestaSopralluogoPdf(richiesta, ente);
  }, [ente, richiesta]);

  const update = <K extends keyof RichiestaSopralluogo>(key: K, value: RichiestaSopralluogo[K]) => {
    onChange({ ...richiesta, [key]: value });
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
        onChange({
          ...richiesta,
          latitudine: position.coords.latitude.toFixed(6),
          longitudine: position.coords.longitude.toFixed(6),
          gpsPrecisioneM: Number.isFinite(position.coords.accuracy) ? position.coords.accuracy : null,
        });
        setLocating(false);
      },
      (err) => {
        setLocating(false);
        if (err.code === err.PERMISSION_DENIED) {
          setGpsError('Permesso posizione negato. Inserisci Latitudine e Longitudine manualmente o incolla un link Google Maps.');
        } else if (err.code === err.TIMEOUT) {
          setGpsError('Tempo scaduto durante la rilevazione GPS. Riprova o inserisci le coordinate manualmente.');
        } else {
          setGpsError('Posizione GPS non disponibile al momento. Inserisci le coordinate manualmente.');
        }
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 },
    );
  };

  const handleParsePaste = () => {
    setPasteFeedback(null);
    const parsed = parseCoordPairOrUrl(pasteRaw);
    if (!parsed) {
      setPasteFeedback({
        kind: 'error',
        text: 'Formato non riconosciuto. Incolla "40.640123, 17.941234" oppure un link Google Maps.',
      });
      return;
    }
    onChange({
      ...richiesta,
      latitudine: parsed.lat,
      longitudine: parsed.lon,
      gpsPrecisioneM: null,
    });
    setPasteRaw('');
    setPasteFeedback({
      kind: 'ok',
      text: `Coordinate estratte: ${parsed.lat}, ${parsed.lon}`,
    });
    window.setTimeout(() => setPasteFeedback(null), 3000);
  };

  const handleCopyCoords = async () => {
    if (!coordsText) return;
    try {
      await navigator.clipboard.writeText(coordsText);
      setCopiedCoords(true);
      window.setTimeout(() => setCopiedCoords(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleCopyBody = async () => {
    try {
      await navigator.clipboard.writeText(emailBody);
      setCopiedBody(true);
      window.setTimeout(() => setCopiedBody(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleRegenerateBody = () => {
    setBodyTouched(false);
    setEmailBody(generatedBody);
  };

  const handleDownloadPdf = () => {
    const pdf = generateRichiestaSopralluogoPdf(richiesta, ente);
    triggerPdfDownload(pdf);
  };

  const validateBeforeGmail = (mode: 'draft' | 'send'): boolean => {
    setFeedback(null);
    if (!user || !accessToken) {
      setFeedback({
        kind: 'error',
        text: 'Accedi prima con il tuo account Google dalla sezione Posta Gmail per salvare o inviare.',
      });
      return false;
    }
    if (!emailBody.trim()) {
      setFeedback({ kind: 'error', text: 'Il testo della richiesta email è vuoto.' });
      return false;
    }
    if (mode === 'send' && !richiesta.destinatarioEmail.trim()) {
      setFeedback({ kind: 'error', text: 'Inserisci almeno un indirizzo email destinatario.' });
      return false;
    }
    return true;
  };

  const executeGmailAction = async (mode: 'draft' | 'send') => {
    if (!accessToken) return;
    setSubmitting(mode);
    setConfirmSendOpen(false);
    try {
      const attachments = generatedPdf
        ? [
            {
              name: generatedPdf.filename,
              contentType: 'application/pdf',
              base64: generatedPdf.base64,
            },
          ]
        : [];

      const payload = {
        accessToken,
        to: richiesta.destinatarioEmail.trim(),
        cc: richiesta.ccEmail.trim(),
        subject: effectiveSubject,
        bodyText: emailBody,
        attachments,
      };

      if (mode === 'draft') {
        await createGmailDraft(payload);
        setFeedback({
          kind: 'ok',
          text: 'Bozza della richiesta salvata nella cartella Bozze di Gmail.',
        });
      } else {
        await sendGmailMessage(payload);
        setFeedback({
          kind: 'ok',
          text: 'Richiesta di sopralluogo inviata tramite il tuo account Gmail.',
        });
        onSentSuccess?.({ to: payload.to, subject: payload.subject });
      }
    } catch (err) {
      if (err instanceof GmailAuthError) {
        onAuthExpired();
        return;
      }
      setFeedback({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Operazione su Gmail non riuscita.',
      });
    } finally {
      setSubmitting(null);
    }
  };

  const inputClass =
    'w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600';
  const labelClass = 'block text-xs font-medium text-slate-600 mb-1';

  return (
    <div className="max-w-6xl mx-auto px-6 py-7 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div className="space-y-1">
          <h2 className="text-xl font-semibold text-slate-900 tracking-tight">Richiesta di sopralluogo</h2>
          <p className="text-sm text-slate-600">
            Riepiloga pratica, ubicazione e coordinate GPS navigabili con Google Maps e invia la richiesta via Gmail.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onImportFromScheda}
            className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Importa da scheda
          </button>
          <button
            type="button"
            onClick={handleDownloadPdf}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Scarica PDF
          </button>
          <button
            type="button"
            onClick={onTransferToScheda}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
          >
            Compila scheda rilievo
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
        {/* Left: Request Form */}
        <div className="lg:col-span-7 space-y-6">
          {/* Tipologia & Priorità */}
          <section className="space-y-3">
            <h3 className="text-sm font-semibold text-slate-900">1. Tipologia e priorità</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 p-1 bg-slate-100 rounded-lg">
              {TYPE_OPTIONS.map((opt) => {
                const active = richiesta.tipoIntervento === opt;
                return (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => update('tipoIntervento', opt)}
                    className={`px-3 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {INSPECTION_TYPE_LABELS[opt]}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="text-xs font-medium text-slate-600 mr-1">Priorità:</span>
              {PRIORITY_OPTIONS.map((opt) => {
                const active = richiesta.priorita === opt;
                const isUrgent = opt === 'urgente';
                return (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => update('priorita', opt)}
                    className={`px-3.5 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                      active
                        ? isUrgent
                          ? 'bg-red-50 border-red-600 text-red-800'
                          : 'bg-blue-50 border-blue-600 text-blue-800'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {REQUEST_PRIORITY_LABELS[opt]}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Dati Pratica */}
          <section className="space-y-4 pt-5 border-t border-slate-200">
            <h3 className="text-sm font-semibold text-slate-900">2. Dati essenziali pratica</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className={labelClass}>Numero di pratica</label>
                <input
                  type="text"
                  value={richiesta.numeroPratica}
                  onChange={(e) => update('numeroPratica', e.target.value)}
                  placeholder="Es. 2026/148"
                  className={`${inputClass} font-mono tabular-nums`}
                />
              </div>
              <div>
                <label className={labelClass}>Intestatario della pratica</label>
                <input
                  type="text"
                  value={richiesta.intestatario}
                  onChange={(e) => update('intestatario', e.target.value)}
                  placeholder="Nome, cognome o ditta"
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>Data richiesta</label>
                <input
                  type="date"
                  value={richiesta.dataRichiesta}
                  onChange={(e) => update('dataRichiesta', e.target.value)}
                  className={`${inputClass} font-mono tabular-nums`}
                />
              </div>
              <div>
                <label className={labelClass}>Data prevista sopralluogo (facoltativa)</label>
                <input
                  type="date"
                  value={richiesta.dataPrevista}
                  onChange={(e) => update('dataPrevista', e.target.value)}
                  className={`${inputClass} font-mono tabular-nums`}
                />
              </div>
            </div>
          </section>

          {/* Ubicazione & Coordinate Google Maps */}
          <section className="space-y-4 pt-5 border-t border-slate-200">
            <h3 className="text-sm font-semibold text-slate-900">3. Ubicazione e coordinate per Google Maps</h3>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className={labelClass}>Numero di strada</label>
                <input
                  type="text"
                  value={richiesta.numeroStrada}
                  onChange={(e) => update('numeroStrada', e.target.value)}
                  placeholder="Es. SP 14"
                  className={`${inputClass} font-mono tabular-nums`}
                />
              </div>
              <div>
                <label className={labelClass}>Kilometrica (Km)</label>
                <input
                  type="text"
                  value={richiesta.kilometrica}
                  onChange={(e) => update('kilometrica', e.target.value)}
                  placeholder="Es. 12+450"
                  className={`${inputClass} font-mono tabular-nums`}
                />
              </div>
              <div>
                <label className={labelClass}>Lato</label>
                <select
                  value={richiesta.lato}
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

            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <p className="text-xs font-semibold text-slate-900">Coordinate GPS (WGS84)</p>
                  <p className="text-xs text-slate-500">
                    Verranno incluse nella mail e nel PDF come link pronti per avviare la navigazione su Google Maps.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleDetectGps}
                  disabled={locating}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                >
                  <LocateFixed className={`w-3.5 h-3.5 ${locating ? 'animate-pulse' : ''}`} />
                  {locating ? 'Rilevazione...' : 'Usa posizione attuale'}
                </button>
              </div>

              {/* Smart Paste box */}
              <div className="space-y-1.5">
                <label className={labelClass}>Incolla coordinate o link di Google Maps</label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={pasteRaw}
                    onChange={(e) => setPasteRaw(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleParsePaste();
                      }
                    }}
                    placeholder="Es. 40.640123, 17.941234 oppure https://www.google.com/maps/..."
                    className={`${inputClass} font-mono text-xs`}
                  />
                  <button
                    type="button"
                    onClick={handleParsePaste}
                    disabled={!pasteRaw.trim()}
                    className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40"
                  >
                    Estrai
                  </button>
                </div>
                {pasteFeedback && (
                  <p className={`text-xs ${pasteFeedback.kind === 'ok' ? 'text-emerald-700' : 'text-red-700'}`}>
                    {pasteFeedback.text}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className={labelClass}>Latitudine</label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={richiesta.latitudine}
                    onChange={(e) => onChange({ ...richiesta, latitudine: e.target.value, gpsPrecisioneM: null })}
                    placeholder="Es. 40.640123"
                    className={`${inputClass} font-mono tabular-nums`}
                  />
                </div>
                <div>
                  <label className={labelClass}>Longitudine</label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={richiesta.longitudine}
                    onChange={(e) => onChange({ ...richiesta, longitudine: e.target.value, gpsPrecisioneM: null })}
                    placeholder="Es. 17.941234"
                    className={`${inputClass} font-mono tabular-nums`}
                  />
                </div>
              </div>

              {gpsError && (
                <p role="alert" className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2">
                  {gpsError}
                </p>
              )}

              {coordsText && navUrl && viewUrl && (
                <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                  <div className="text-xs text-slate-600 font-mono tabular-nums">
                    {coordsText}
                    {richiesta.gpsPrecisioneM !== null ? ` · ±${Math.round(richiesta.gpsPrecisioneM)} m` : ''}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleCopyCoords}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                    >
                      {copiedCoords ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedCoords ? 'Copiate' : 'Copia'}
                    </button>
                    <a
                      href={viewUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
                    >
                      <MapPin className="w-3.5 h-3.5" />
                      Vedi mappa
                    </a>
                    <a
                      href={navUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg"
                    >
                      <Navigation className="w-3.5 h-3.5" />
                      Naviga con Google Maps
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* Assegnazione e note */}
          <section className="space-y-4 pt-5 border-t border-slate-200">
            <h3 className="text-sm font-semibold text-slate-900">4. Assegnazione e note operative</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className={labelClass}>Tecnico / squadra incaricata</label>
                <input
                  type="text"
                  value={richiesta.tecnicoAssegnato}
                  onChange={(e) => update('tecnicoAssegnato', e.target.value)}
                  placeholder="Nome e cognome o squadra"
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>Richiedente interno / ufficio</label>
                <input
                  type="text"
                  value={richiesta.richiedenteInterno}
                  onChange={(e) => update('richiedenteInterno', e.target.value)}
                  placeholder="Es. Ufficio Concessioni"
                  className={inputClass}
                />
              </div>
            </div>
            <div>
              <label className={labelClass}>Note operative per chi effettua il sopralluogo</label>
              <textarea
                rows={3}
                value={richiesta.noteOperative}
                onChange={(e) => update('noteOperative', e.target.value)}
                placeholder="Verifiche specifiche da eseguire, riferimenti chilometrici, fasce orarie consigliate..."
                className={inputClass}
              />
            </div>
          </section>
        </div>

        {/* Right: Summary & Gmail Send */}
        <div className="lg:col-span-5 space-y-4 lg:sticky lg:top-20">
          {/* Compact Summary Preview */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-slate-900">Riepilogo richiesta</h3>
                <p className="text-xs text-slate-500 mt-0.5 truncate">
                  {INSPECTION_TYPE_LABELS[richiesta.tipoIntervento]}
                </p>
              </div>
              <span
                className={`text-xs font-semibold whitespace-nowrap shrink-0 ${
                  richiesta.priorita === 'urgente' ? 'text-red-700' : 'text-slate-500'
                }`}
              >
                {REQUEST_PRIORITY_LABELS[richiesta.priorita]}
              </span>
            </div>

            <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-xs pt-2 border-t border-slate-100">
              <div>
                <dt className="text-slate-500">Pratica</dt>
                <dd className="font-mono font-medium text-slate-900 tabular-nums truncate">
                  {richiesta.numeroPratica || '—'}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Intestatario</dt>
                <dd className="font-medium text-slate-900 truncate">{richiesta.intestatario || '—'}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Strada / Km</dt>
                <dd className="font-mono text-slate-900 tabular-nums truncate">
                  {[richiesta.numeroStrada, richiesta.kilometrica ? `Km ${richiesta.kilometrica}` : null]
                    .filter(Boolean)
                    .join(' · ') || '—'}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Lato / Data</dt>
                <dd className="text-slate-900 truncate">
                  {ROAD_SIDE_LABELS[richiesta.lato]} · {formatItalianDate(richiesta.dataRichiesta)}
                </dd>
              </div>
              <div className="col-span-2">
                <dt className="text-slate-500">Coordinate Google Maps</dt>
                <dd className="font-mono text-slate-900 tabular-nums mt-0.5">
                  {coordsText || 'Non ancora inserite'}
                </dd>
              </div>
            </dl>
          </div>

          {/* Gmail Dispatch Panel */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900">Invio tramite Gmail</h3>
              {!user || !accessToken ? (
                <button
                  type="button"
                  onClick={onGoToMail}
                  className="text-xs font-medium text-blue-700 hover:text-blue-900 cursor-pointer"
                >
                  Accedi con Google
                </button>
              ) : (
                <span className="text-xs text-slate-500 truncate max-w-[180px]">{user.email}</span>
              )}
            </div>

            <div className="space-y-3">
              <div>
                <label className={labelClass}>A (destinatario email)</label>
                <input
                  type="text"
                  value={richiesta.destinatarioEmail}
                  onChange={(e) => update('destinatarioEmail', e.target.value)}
                  placeholder="tecnico@ente.it"
                  className={inputClass}
                />
              </div>

              <div>
                <label className={labelClass}>Cc (facoltativo)</label>
                <input
                  type="text"
                  value={richiesta.ccEmail}
                  onChange={(e) => update('ccEmail', e.target.value)}
                  placeholder="responsabile@ente.it"
                  className={inputClass}
                />
              </div>

              <div>
                <label className={labelClass}>Oggetto</label>
                <input
                  type="text"
                  value={richiesta.oggettoEmail}
                  onChange={(e) => update('oggettoEmail', e.target.value)}
                  placeholder={defaultSubject}
                  className={inputClass}
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-medium text-slate-600">Testo del riepilogo</label>
                  <div className="flex items-center gap-3">
                    {bodyTouched && (
                      <button
                        type="button"
                        onClick={handleRegenerateBody}
                        className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-900 cursor-pointer"
                      >
                        <RefreshCw className="w-3 h-3" />
                        Rigenera
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleCopyBody}
                      className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                    >
                      {copiedBody ? <Check className="w-3 h-3 text-emerald-700" /> : <Copy className="w-3 h-3" />}
                      {copiedBody ? 'Copiato' : 'Copia'}
                    </button>
                  </div>
                </div>
                <textarea
                  rows={10}
                  value={emailBody}
                  onChange={(e) => {
                    setBodyTouched(true);
                    setEmailBody(e.target.value);
                  }}
                  className={`${inputClass} text-xs leading-relaxed font-mono`}
                />
              </div>

              <label className="flex items-start gap-2.5 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={richiesta.allegaPdf}
                  onChange={(e) => update('allegaPdf', e.target.checked)}
                  className="mt-0.5 accent-blue-700"
                />
                <div className="text-xs min-w-0">
                  <span className="font-medium text-slate-900">Allega PDF «Richiesta di Sopralluogo»</span>
                  <p className="text-slate-500 font-mono tabular-nums truncate mt-0.5">
                    {generatedPdf
                      ? `${generatedPdf.filename} · ${formatBytes(generatedPdf.sizeBytes)}`
                      : 'Non allegato'}
                  </p>
                </div>
              </label>
            </div>

            {feedback && (
              <div
                role="alert"
                className={`px-3.5 py-2.5 text-xs rounded-lg border ${
                  feedback.kind === 'ok'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-red-50 border-red-200 text-red-700'
                }`}
              >
                {feedback.text}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  if (validateBeforeGmail('draft')) executeGmailAction('draft');
                }}
                disabled={submitting !== null}
                className="flex-1 px-3 py-2.5 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
              >
                {submitting === 'draft' ? 'Salvataggio...' : 'Salva bozza'}
              </button>
              <button
                type="button"
                onClick={() => {
                  if (validateBeforeGmail('send')) setConfirmSendOpen(true);
                }}
                disabled={submitting !== null}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
              >
                <Send className="w-3.5 h-3.5" />
                {submitting === 'send' ? 'Invio...' : 'Invia richiesta'}
              </button>
            </div>

            <a
              href={buildMailtoHref({
                to: richiesta.destinatarioEmail,
                cc: richiesta.ccEmail,
                subject: effectiveSubject,
                body: emailBody,
              })}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors"
            >
              <Mail className="w-3.5 h-3.5" />
              Apri nell&apos;app Gmail del telefono
            </a>
          </div>
        </div>
      </div>

      {/* Mandatory confirmation modal before sending emails */}
      {confirmSendOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-richiesta-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 px-4"
        >
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl shadow-lg p-6 space-y-4">
            <h3 id="confirm-richiesta-title" className="text-base font-semibold text-slate-900">
              Conferma invio richiesta di sopralluogo
            </h3>
            <div className="text-xs text-slate-700 space-y-1.5 bg-slate-50 border border-slate-200 rounded-lg p-3.5">
              <p>
                <span className="font-semibold text-slate-900">Destinatario:</span>{' '}
                {richiesta.destinatarioEmail.trim()}
              </p>
              {richiesta.ccEmail.trim() && (
                <p>
                  <span className="font-semibold text-slate-900">Cc:</span> {richiesta.ccEmail.trim()}
                </p>
              )}
              <p>
                <span className="font-semibold text-slate-900">Oggetto:</span> {effectiveSubject}
              </p>
              <p>
                <span className="font-semibold text-slate-900">Coordinate GPS:</span>{' '}
                <span className="font-mono">{coordsText || 'Non indicate'}</span>
              </p>
              <p>
                <span className="font-semibold text-slate-900">Allegato:</span>{' '}
                {generatedPdf ? generatedPdf.filename : 'Nessuno'}
              </p>
            </div>
            <p className="text-xs text-slate-600">
              L&apos;email verrà inviata immediatamente dal tuo account Gmail ({user?.email}).
            </p>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setConfirmSendOpen(false)}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                Annulla
              </button>
              <button
                type="button"
                onClick={() => executeGmailAction('send')}
                className="px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
              >
                Conferma e invia
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
