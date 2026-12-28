import { useCallback, useEffect, useMemo, useState } from 'react';
import DOMPurify from 'dompurify';
import {
  ClipboardList,
  FilePlus2,
  Mail,
  MailOpen,
  Paperclip,
  RefreshCw,
  Reply,
  Search,
} from 'lucide-react';
import type { AuthUser, MailFolder, MailMessage } from '../types';
import { formatBytes, formatMailTimestamp } from '../lib/imageUtils';
import {
  GmailAuthError,
  getGmailMessage,
  listGmailMessages,
  setGmailMessageReadState,
} from '../lib/gmailApi';
import { isAndroidWebView } from '../lib/googleAuth';

interface MailInboxViewProps {
  user: AuthUser | null;
  accessToken: string | null;
  isCheckingAuth: boolean;
  isSigningIn: boolean;
  authNotice: string | null;
  onGoogleSignIn: () => void;
  onAuthExpired: () => void;
  onPrepareReplyFromMail: (msg: MailMessage) => void;
  onPrepareRichiestaFromMail: (msg: MailMessage) => void;
  onStartSchedaWithoutMail: () => void;
}

const FOLDER_LABELS: Record<MailFolder, string> = {
  inbox: 'In arrivo',
  sent: 'Inviata',
  drafts: 'Bozze',
};

export function MailInboxView({
  user,
  accessToken,
  isCheckingAuth,
  isSigningIn,
  authNotice,
  onGoogleSignIn,
  onAuthExpired,
  onPrepareReplyFromMail,
  onPrepareRichiestaFromMail,
  onStartSchedaWithoutMail,
}: MailInboxViewProps) {
  const [folder, setFolder] = useState<MailFolder>('inbox');
  const [searchInput, setSearchInput] = useState('');
  const [activeQuery, setActiveQuery] = useState('');
  const [messages, setMessages] = useState<MailMessage[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedDetail, setSelectedDetail] = useState<MailMessage | null>(null);
  const [loadingList, setLoadingList] = useState(false);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [mailError, setMailError] = useState<string | null>(null);

  const fetchMessages = useCallback(async () => {
    if (!accessToken) return;
    setLoadingList(true);
    setMailError(null);
    try {
      const list = await listGmailMessages({
        accessToken,
        folder,
        query: activeQuery,
        maxResults: 25,
      });
      setMessages(list);
    } catch (err) {
      if (err instanceof GmailAuthError) {
        onAuthExpired();
        return;
      }
      setMailError(err instanceof Error ? err.message : 'Errore durante la lettura delle email da Gmail.');
      setMessages([]);
    } finally {
      setLoadingList(false);
    }
  }, [accessToken, activeQuery, folder, onAuthExpired]);

  useEffect(() => {
    fetchMessages();
  }, [fetchMessages]);

  const handleSelectMessage = async (msg: MailMessage) => {
    if (!accessToken) return;
    setSelectedId(msg.id);
    setSelectedDetail(msg);
    setLoadingDetail(true);
    try {
      const full = await getGmailMessage(accessToken, msg.id);
      setSelectedDetail(full);
      if (!full.isRead) {
        await setGmailMessageReadState(accessToken, msg.id, true);
        setMessages((prev) => prev.map((m) => (m.id === msg.id ? { ...m, isRead: true } : m)));
        setSelectedDetail((prev) => (prev && prev.id === msg.id ? { ...prev, isRead: true } : prev));
      }
    } catch (err) {
      if (err instanceof GmailAuthError) {
        onAuthExpired();
      }
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleToggleRead = async (msg: MailMessage) => {
    if (!accessToken) return;
    const nextRead = !msg.isRead;
    try {
      await setGmailMessageReadState(accessToken, msg.id, nextRead);
      setMessages((prev) => prev.map((m) => (m.id === msg.id ? { ...m, isRead: nextRead } : m)));
      setSelectedDetail((prev) => (prev && prev.id === msg.id ? { ...prev, isRead: nextRead } : prev));
    } catch (err) {
      if (err instanceof GmailAuthError) {
        onAuthExpired();
      }
    }
  };

  const sanitizedSrcDoc = useMemo(() => {
    if (!selectedDetail) return '';
    const hasHtml = selectedDetail.bodyHtml.trim().length > 0;
    const bodyMarkup = hasHtml
      ? DOMPurify.sanitize(selectedDetail.bodyHtml, {
          FORBID_TAGS: ['script', 'iframe', 'object', 'embed', 'form'],
          FORBID_ATTR: ['onerror', 'onload', 'onclick', 'onmouseover'],
        })
      : `<pre style="white-space:pre-wrap;font-family:inherit;margin:0;">${(
          selectedDetail.bodyText ||
          selectedDetail.snippet ||
          ''
        )
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')}</pre>`;
    return `<!doctype html><html lang="it"><head><meta charset="utf-8"><style>body{margin:0;padding:16px 20px;font-family:'Segoe UI',system-ui,sans-serif;font-size:14px;line-height:1.55;color:#1e293b;background:#fff;word-break:break-word;}img{max-width:100%;height:auto;}a{color:#1d4ed8;}</style></head><body>${bodyMarkup}</body></html>`;
  }, [selectedDetail]);

  if (isCheckingAuth) {
    return (
      <div className="max-w-5xl mx-auto px-6 py-12">
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
          Verifica accesso Google in corso...
        </div>
      </div>
    );
  }

  if (!user || !accessToken) {
    return (
      <div className="max-w-5xl mx-auto px-6 py-8">
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-5 relative min-h-[260px] bg-slate-100">
            <img
              src="/src/assets/images/studio_sopralluogo_cover_1798449349765.jpg"
              alt="Scrivania ufficio tecnico con planimetrie e scheda di sopralluogo"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="lg:col-span-7 p-8 flex flex-col justify-center gap-6">
            <div className="space-y-2.5">
              <p className="text-xs font-medium text-blue-700">Integrazione Google Gmail</p>
              <h2 className="text-2xl font-semibold text-slate-900 tracking-tight" style={{ textWrap: 'balance' }}>
                Accedi con il tuo account Google per gestire email e sopralluoghi
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed max-w-xl">
                Collega la tua casella Gmail per leggere i messaggi dell&apos;ufficio, compilare la scheda di
                sopralluogo su strade provinciali e preparare risposte con scheda tecnica e report fotografico allegati.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onGoogleSignIn}
                disabled={isSigningIn}
                className="inline-flex items-center gap-3 px-4 py-2.5 bg-white hover:bg-slate-50 text-slate-900 border border-slate-300 text-sm font-medium rounded-lg shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
              >
                <svg className="w-4.5 h-4.5 shrink-0" viewBox="0 0 48 48" aria-hidden="true">
                  <path
                    fill="#EA4335"
                    d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                  />
                  <path
                    fill="#4285F4"
                    d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                  />
                  <path
                    fill="#34A853"
                    d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                  />
                </svg>
                <span>{isSigningIn ? 'Accesso in corso...' : 'Sign in with Google'}</span>
              </button>

              <button
                type="button"
                onClick={onStartSchedaWithoutMail}
                className="px-4 py-2.5 bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Compila subito una scheda
              </button>
            </div>

            {isAndroidWebView() && (
              <div className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-lg p-3.5 space-y-2 leading-relaxed">
                <p className="font-semibold">Accesso Google limitato dentro l&apos;APK</p>
                <p>
                  Per motivi di sicurezza Google blocca il login web all&apos;interno delle WebView Android. Puoi comunque
                  usare subito tutte le schede, GPS, Google Maps, PDF e notifiche, e inviare email con il pulsante{' '}
                  <strong>Apri nell&apos;app Gmail</strong> già presente in Richiesta e Risposta. Per leggere la posta
                  in arrivo, apri la versione web da <strong>Chrome</strong> e aggiungila alla schermata Home.
                </p>
                <a
                  href="https://ais-pre-fo3plhfcu454luezdbzrpv-726844236907.europe-west2.run.app"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center font-semibold text-blue-700 hover:text-blue-900 underline"
                >
                  Apri SopralluogoDesk in Chrome
                </a>
              </div>
            )}

            {authNotice && (
              <p role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5">
                {authNotice}
              </p>
            )}
          </div>
        </div>

        <div className="mt-6 grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="border-t border-slate-200 pt-4">
            <h3 className="text-sm font-semibold text-slate-900">1. Posta Gmail integrata</h3>
            <p className="mt-1 text-xs text-slate-600 leading-relaxed">
              Consulta Posta in arrivo, Inviata e Bozze, cerca le pratiche e leggi le email in anteprima isolata.
            </p>
          </div>
          <div className="border-t border-slate-200 pt-4">
            <h3 className="text-sm font-semibold text-slate-900">2. Scheda, GPS e articoli violati</h3>
            <p className="mt-1 text-xs text-slate-600 leading-relaxed">
              Rileva posizione GPS, esprimi parere favorevole o contrario e gestisci l&apos;archivio interno degli
              articoli violati.
            </p>
          </div>
          <div className="border-t border-slate-200 pt-4">
            <h3 className="text-sm font-semibold text-slate-900">3. Bozze e invio con conferma</h3>
            <p className="mt-1 text-xs text-slate-600 leading-relaxed">
              Salva la bozza nel thread Gmail o invia la risposta (sempre previa conferma) con scheda PDF e foto
              allegate.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="h-[calc(100vh-3.5rem)] flex flex-col">
      {/* Toolbar */}
      <div className="px-5 py-3 bg-white border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {(['inbox', 'sent', 'drafts'] as MailFolder[]).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => {
                setFolder(key);
                setSelectedId(null);
                setSelectedDetail(null);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                folder === key ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {FOLDER_LABELS[key]}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 flex-1 max-w-md justify-end">
          <form
            className="flex items-center gap-1.5 flex-1"
            onSubmit={(e) => {
              e.preventDefault();
              setActiveQuery(searchInput);
            }}
          >
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Cerca in Gmail..."
                className="w-full pl-8 pr-3 py-1.5 text-sm border border-slate-200 rounded-lg bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
            </div>
            <button
              type="submit"
              className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Cerca
            </button>
          </form>

          <button
            type="button"
            onClick={fetchMessages}
            disabled={loadingList}
            title="Aggiorna messaggi"
            className="p-2 text-slate-600 hover:text-slate-900 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${loadingList ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Split Inbox */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12">
        <div className="lg:col-span-5 border-r border-slate-200 bg-white overflow-y-auto">
          {mailError && (
            <div className="m-4 p-3 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg flex items-center justify-between gap-2">
              <span>{mailError}</span>
              <button type="button" onClick={fetchMessages} className="underline font-medium shrink-0 cursor-pointer">
                Riprova
              </button>
            </div>
          )}

          {loadingList ? (
            <div className="divide-y divide-slate-100">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="px-5 py-4 space-y-2 animate-pulse">
                  <div className="h-3.5 bg-slate-200 rounded w-1/3" />
                  <div className="h-4 bg-slate-100 rounded w-3/4" />
                  <div className="h-3 bg-slate-100 rounded w-full" />
                </div>
              ))}
            </div>
          ) : messages.length === 0 ? (
            <div className="px-6 py-16 text-center space-y-2">
              <Mail className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="text-sm font-medium text-slate-700">Nessun messaggio trovato</p>
              <p className="text-xs text-slate-500">
                {activeQuery ? 'Prova a modificare la ricerca.' : `La cartella ${FOLDER_LABELS[folder]} è vuota.`}
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {messages.map((msg) => {
                const isSelected = selectedId === msg.id;
                return (
                  <li key={msg.id}>
                    <button
                      type="button"
                      onClick={() => handleSelectMessage(msg)}
                      className={`w-full text-left px-5 py-3.5 transition-colors cursor-pointer ${
                        isSelected ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-baseline justify-between gap-3">
                        <span
                          className={`text-sm truncate ${
                            !msg.isRead ? 'font-semibold text-slate-900' : 'font-medium text-slate-700'
                          }`}
                        >
                          {msg.fromName || msg.fromEmail || 'Mittente sconosciuto'}
                        </span>
                        <span className="text-xs text-slate-500 font-mono tabular-nums whitespace-nowrap shrink-0">
                          {formatMailTimestamp(msg.dateIso)}
                        </span>
                      </div>
                      <div className="mt-0.5 flex items-center gap-1.5">
                        <span
                          className={`text-xs truncate flex-1 ${
                            !msg.isRead ? 'font-semibold text-slate-900' : 'text-slate-700'
                          }`}
                        >
                          {msg.subject || '(Senza oggetto)'}
                        </span>
                        {msg.hasAttachments && <Paperclip className="w-3.5 h-3.5 text-slate-400 shrink-0" />}
                      </div>
                      <p className="mt-1 text-xs text-slate-500 line-clamp-1">{msg.snippet}</p>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="lg:col-span-7 bg-slate-50 flex flex-col min-h-0 overflow-hidden">
          {!selectedDetail ? (
            <div className="flex-1 flex flex-col items-center justify-center p-10 text-center space-y-3">
              <MailOpen className="w-9 h-9 text-slate-300" />
              <div className="space-y-1">
                <p className="text-sm font-medium text-slate-800">Seleziona un&apos;email per leggerla</p>
                <p className="text-xs text-slate-500 max-w-sm">
                  Potrai preparare una risposta collegata al thread Gmail allegando la scheda di sopralluogo e il
                  report fotografico.
                </p>
              </div>
              <button
                type="button"
                onClick={onStartSchedaWithoutMail}
                className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                <FilePlus2 className="w-3.5 h-3.5" />
                Nuova scheda senza email
              </button>
            </div>
          ) : (
            <div className="flex-1 flex flex-col min-h-0 bg-white">
              <div className="px-6 py-4 border-b border-slate-200 space-y-3">
                <div className="min-w-0 space-y-1">
                  <h2 className="text-lg font-semibold text-slate-900 leading-snug">
                    {selectedDetail.subject || '(Senza oggetto)'}
                  </h2>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-600">
                    <span className="font-medium text-slate-800">
                      {selectedDetail.fromName || selectedDetail.fromEmail}
                    </span>
                    {selectedDetail.fromEmail && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{selectedDetail.fromEmail}</span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {new Date(selectedDetail.dateIso).toLocaleString('it-IT')}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onPrepareRichiestaFromMail(selectedDetail)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <ClipboardList className="w-3.5 h-3.5" />
                    Richiedi sopralluogo
                  </button>
                  <button
                    type="button"
                    onClick={() => onPrepareReplyFromMail(selectedDetail)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-700 hover:bg-blue-800 text-white text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Reply className="w-3.5 h-3.5" />
                    Prepara risposta con scheda
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleRead(selectedDetail)}
                    className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {selectedDetail.isRead ? 'Segna come non letto' : 'Segna come letto'}
                  </button>
                </div>

                {selectedDetail.attachments.length > 0 && (
                  <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                    {selectedDetail.attachments.map((att) => (
                      <span key={att.id} className="inline-flex items-center gap-1.5">
                        <Paperclip className="w-3 h-3 text-slate-400" />
                        <span>{att.name}</span>
                        <span className="text-slate-400 font-mono tabular-nums">({formatBytes(att.size)})</span>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex-1 min-h-0 bg-white">
                {loadingDetail && !selectedDetail.bodyHtml && !selectedDetail.bodyText ? (
                  <div className="p-6 text-xs text-slate-500">Caricamento contenuto del messaggio...</div>
                ) : (
                  <iframe
                    title="Anteprima messaggio Gmail"
                    sandbox=""
                    srcDoc={sanitizedSrcDoc}
                    className="w-full h-full border-0"
                  />
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
