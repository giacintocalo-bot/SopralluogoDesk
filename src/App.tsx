import { useCallback, useEffect, useState } from 'react';
import {
  Building2,
  Camera,
  ClipboardCheck,
  ClipboardList,
  FolderOpen,
  LogOut,
  Mail,
  Menu,
  Scale,
  Send,
  X,
} from 'lucide-react';
import {
  INSPECTION_TYPE_SHORT,
  OPINION_LABELS,
  createDefaultArticoliViolati,
  createDefaultIntestazioneEnte,
  createDefaultRichiesta,
  createDefaultScheda,
  type AppNotification,
  type AppNotificationKind,
  type AppView,
  type ArticoloViolatoItem,
  type AuthUser,
  type FotoReportItem,
  type IntestazioneEnte,
  type MailMessage,
  type ReplyState,
  type RichiestaSopralluogo,
  type SchedaSopralluogo,
  type SopralluogoArchiviato,
} from './types';
import {
  deleteInspectionRecord,
  listSavedInspections,
  loadArticoliDraft,
  loadIntestazioneEnte,
  loadNotifications,
  loadPhotosDraft,
  loadReplyDraft,
  loadRichiestaDraft,
  loadSchedaDraft,
  saveArticoliDraft,
  saveInspectionRecord,
  saveIntestazioneEnte,
  saveNotifications,
  savePhotosDraft,
  saveReplyDraft,
  saveRichiestaDraft,
  saveSchedaDraft,
} from './lib/storage';
import {
  dispatchBrowserNotification,
  getBrowserNotificationPermission,
  loadDeviceNotificationPref,
  requestBrowserNotificationPermission,
  saveDeviceNotificationPref,
  type BrowserNotificationState,
} from './lib/notifications';
import {
  generateReportFotograficoPdf,
  generateSchedaSopralluogoPdf,
  triggerPdfDownload,
} from './lib/pdfGenerator';
import { buildInspectionFolderName, exportInspectionToLocalFolder } from './lib/localFolder';
import { buildReplyTemplate, buildRichiestaEmailSubject } from './lib/replyTemplate';
import { parseCoordPairOrUrl } from './lib/geoUtils';
import {
  clearGoogleAccessToken,
  initGoogleAuth,
  isAndroidWebView,
  signInWithGoogle,
  signOutGoogle,
} from './lib/googleAuth';
import { MailInboxView } from './components/MailInboxView';
import { RichiestaSopralluogoView } from './components/RichiestaSopralluogoView';
import { SchedaFormView } from './components/SchedaFormView';
import { ArchivioView } from './components/ArchivioView';
import { ArticoliViolatiView } from './components/ArticoliViolatiView';
import { PhotoReportView } from './components/PhotoReportView';
import { IntestazioneEnteView } from './components/IntestazioneEnteView';
import { NotificationsMenu } from './components/NotificationsMenu';
import { PWAInstallButton } from './components/PWAInstallButton';
import { ReplyComposerView } from './components/ReplyComposerView';

const NAV_ITEMS: Array<{ id: AppView; label: string; icon: typeof Mail }> = [
  { id: 'mail', label: 'Posta Gmail', icon: Mail },
  { id: 'richiesta', label: 'Richiesta sopralluogo', icon: ClipboardList },
  { id: 'scheda', label: 'Scheda sopralluogo', icon: ClipboardCheck },
  { id: 'foto', label: 'Report fotografico', icon: Camera },
  { id: 'archivio', label: 'Archivio salvati', icon: FolderOpen },
  { id: 'articoli', label: 'Articoli violati', icon: Scale },
  { id: 'ente', label: 'Intestazione ente', icon: Building2 },
  { id: 'risposta', label: 'Prepara risposta', icon: Send },
];

const VIEW_TITLES: Record<AppView, string> = {
  mail: 'Posta Gmail',
  richiesta: 'Richiesta di sopralluogo',
  scheda: 'Scheda di sopralluogo',
  foto: 'Report fotografico',
  archivio: 'Archivio sopralluoghi',
  articoli: 'Articoli violati',
  ente: 'Intestazione ente',
  risposta: 'Prepara risposta',
};

function createDefaultReply(scheda: SchedaSopralluogo): ReplyState {
  return {
    linkedMessageId: null,
    linkedThreadId: null,
    linkedMessageIdHeader: '',
    linkedReferencesHeader: '',
    linkedMessageSubject: '',
    linkedSenderName: '',
    linkedSenderEmail: '',
    to: '',
    cc: '',
    subject: '',
    bodyText: buildReplyTemplate({
      scheda,
      includeScheda: true,
      includeFotoReport: false,
      photoCount: 0,
    }),
    includeScheda: true,
    includeFotoReport: true,
    photoLayout: '2up',
  };
}

export default function App() {
  const [view, setView] = useState<AppView>('mail');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const [toast, setToast] = useState<{ kind: 'ok' | 'info' | 'error'; text: string } | null>(null);

  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);

  const [scheda, setScheda] = useState<SchedaSopralluogo>(() => createDefaultScheda());
  const [articoliViolati, setArticoliViolati] = useState<ArticoloViolatoItem[]>(() =>
    createDefaultArticoliViolati(),
  );
  const [photos, setPhotos] = useState<FotoReportItem[]>([]);
  const [reply, setReply] = useState<ReplyState>(() => createDefaultReply(createDefaultScheda()));
  const [savedRecords, setSavedRecords] = useState<SopralluogoArchiviato[]>([]);
  const [activeRecordId, setActiveRecordId] = useState<string | null>(null);
  const [ente, setEnte] = useState<IntestazioneEnte>(() => createDefaultIntestazioneEnte());
  const [richiesta, setRichiesta] = useState<RichiestaSopralluogo>(() => createDefaultRichiesta());
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [deviceNotifEnabled, setDeviceNotifEnabled] = useState<boolean>(() => loadDeviceNotificationPref());
  const [devicePermission, setDevicePermission] = useState<BrowserNotificationState>(() =>
    getBrowserNotificationPermission(),
  );

  const showToast = useCallback((kind: 'ok' | 'info' | 'error', text: string) => {
    setToast({ kind, text });
    window.setTimeout(() => {
      setToast((curr) => (curr?.text === text ? null : curr));
    }, 4200);
  }, []);

  const pushNotification = useCallback(
    (payload: {
      kind: AppNotificationKind;
      title: string;
      message: string;
      targetView?: AppView;
      toastKind?: 'ok' | 'info';
    }) => {
      const entry: AppNotification = {
        id: `ntf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        kind: payload.kind,
        title: payload.title,
        message: payload.message,
        createdAt: new Date().toISOString(),
        read: false,
        targetView: payload.targetView,
      };
      setNotifications((prev) => [entry, ...prev].slice(0, 50));
      showToast(payload.toastKind ?? 'ok', `${payload.title}: ${payload.message}`);
      if (deviceNotifEnabled && getBrowserNotificationPermission() === 'granted') {
        dispatchBrowserNotification(payload.title, payload.message);
      }
    },
    [deviceNotifEnabled, showToast],
  );

  const handleToggleDeviceNotif = async () => {
    const currentPerm = getBrowserNotificationPermission();
    setDevicePermission(currentPerm);
    if (currentPerm === 'unsupported') return;

    if (deviceNotifEnabled && currentPerm === 'granted') {
      setDeviceNotifEnabled(false);
      saveDeviceNotificationPref(false);
      showToast('info', 'Avvisi di sistema disattivati (le notifiche in-app restano attive).');
      return;
    }

    if (currentPerm === 'granted') {
      setDeviceNotifEnabled(true);
      saveDeviceNotificationPref(true);
      dispatchBrowserNotification(
        'SopralluogoDesk',
        'Avvisi del dispositivo attivati per richieste e sopralluoghi.',
      );
      showToast('ok', 'Avvisi del dispositivo attivati.');
      return;
    }

    const nextPerm = await requestBrowserNotificationPermission();
    setDevicePermission(nextPerm);
    if (nextPerm === 'granted') {
      setDeviceNotifEnabled(true);
      saveDeviceNotificationPref(true);
      dispatchBrowserNotification(
        'SopralluogoDesk',
        'Avvisi del dispositivo attivati per richieste e sopralluoghi.',
      );
      showToast('ok', 'Avvisi del dispositivo attivati.');
    } else {
      setDeviceNotifEnabled(false);
      saveDeviceNotificationPref(false);
      showToast('info', 'Permesso non concesso. Le notifiche resteranno visibili dentro l’app.');
    }
  };

  useEffect(() => {
    const unsubscribe = initGoogleAuth(
      (signedInUser, token) => {
        setUser({
          name: signedInUser.displayName || signedInUser.email || 'Utente Google',
          email: signedInUser.email || '',
          photoURL: signedInUser.photoURL,
        });
        setAccessToken(token);
        setIsCheckingAuth(false);
      },
      () => {
        setUser(null);
        setAccessToken(null);
        setIsCheckingAuth(false);
      },
    );
    return unsubscribe;
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      const [
        savedScheda,
        savedArticoli,
        savedPhotos,
        savedReply,
        archiveList,
        savedEnte,
        savedRichiesta,
        savedNotifications,
      ] = await Promise.all([
        loadSchedaDraft(),
        loadArticoliDraft(),
        loadPhotosDraft(),
        loadReplyDraft(),
        listSavedInspections(),
        loadIntestazioneEnte(),
        loadRichiestaDraft(),
        loadNotifications(),
      ]);
      if (!active) return;
      const nextScheda = savedScheda ?? createDefaultScheda();
      setScheda(nextScheda);
      setArticoliViolati(savedArticoli && savedArticoli.length > 0 ? savedArticoli : createDefaultArticoliViolati());
      setPhotos(savedPhotos);
      setReply(savedReply ?? createDefaultReply(nextScheda));
      setSavedRecords(archiveList);
      if (savedEnte) setEnte(savedEnte);
      if (savedRichiesta) setRichiesta(savedRichiesta);
      setNotifications(savedNotifications);
      setHydrated(true);
    })();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    const t = window.setTimeout(() => {
      saveSchedaDraft(scheda);
    }, 300);
    return () => window.clearTimeout(t);
  }, [hydrated, scheda]);

  useEffect(() => {
    if (!hydrated) return;
    const t = window.setTimeout(() => {
      saveArticoliDraft(articoliViolati);
    }, 300);
    return () => window.clearTimeout(t);
  }, [hydrated, articoliViolati]);

  useEffect(() => {
    if (!hydrated) return;
    const t = window.setTimeout(() => {
      savePhotosDraft(photos);
    }, 300);
    return () => window.clearTimeout(t);
  }, [hydrated, photos]);

  useEffect(() => {
    if (!hydrated) return;
    const t = window.setTimeout(() => {
      saveReplyDraft(reply);
    }, 300);
    return () => window.clearTimeout(t);
  }, [hydrated, reply]);

  useEffect(() => {
    if (!hydrated) return;
    const t = window.setTimeout(() => {
      saveIntestazioneEnte(ente);
    }, 300);
    return () => window.clearTimeout(t);
  }, [hydrated, ente]);

  useEffect(() => {
    if (!hydrated) return;
    const t = window.setTimeout(() => {
      saveRichiestaDraft(richiesta);
    }, 300);
    return () => window.clearTimeout(t);
  }, [hydrated, richiesta]);

  useEffect(() => {
    if (!hydrated) return;
    saveNotifications(notifications);
  }, [hydrated, notifications]);

  const handleGoogleSignIn = async () => {
    if (isAndroidWebView()) {
      setAuthNotice(
        'Google blocca il login dentro la WebView dell’APK Android (disallowed_useragent). Usa i pulsanti «Apri nell’app Gmail» per inviare le email, oppure apri e installa SopralluogoDesk da Chrome sul telefono per collegare la posta in arrivo.',
      );
      return;
    }
    setIsSigningIn(true);
    setAuthNotice(null);
    try {
      const result = await signInWithGoogle();
      setUser({
        name: result.user.displayName || result.user.email || 'Utente Google',
        email: result.user.email || '',
        photoURL: result.user.photoURL,
      });
      setAccessToken(result.accessToken);
    } catch (err) {
      console.error('Google Sign-In error:', err);
      setAuthNotice(
        'Accesso annullato o popup bloccato. Consenti i popup nel browser e riprova.',
      );
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleAuthExpired = useCallback(() => {
    clearGoogleAccessToken();
    setAccessToken(null);
    setAuthNotice('La sessione Gmail è scaduta. Accedi nuovamente con Google per continuare.');
    setView('mail');
  }, []);

  const handleLogout = async () => {
    await signOutGoogle();
    setUser(null);
    setAccessToken(null);
    setAuthNotice(null);
  };

  const upsertCurrentToArchive = async (extraPath?: string): Promise<SopralluogoArchiviato> => {
    const now = new Date().toISOString();
    const existing = activeRecordId ? savedRecords.find((r) => r.id === activeRecordId) : undefined;
    const id = existing?.id ?? `sop-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const record: SopralluogoArchiviato = {
      id,
      folderName: buildInspectionFolderName(scheda),
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
      scheda,
      photos,
      photoLayout: reply.photoLayout,
      lastSavedFolderPath: extraPath ?? existing?.lastSavedFolderPath,
    };
    await saveInspectionRecord(record);
    setActiveRecordId(record.id);
    setSavedRecords((prev) => {
      const others = prev.filter((r) => r.id !== record.id);
      return [record, ...others];
    });
    return record;
  };

  const handleSaveToArchive = async () => {
    const isUpdate = Boolean(activeRecordId && savedRecords.some((r) => r.id === activeRecordId));
    await upsertCurrentToArchive();
    const label = [
      scheda.numeroPratica.trim() ? `Pratica ${scheda.numeroPratica.trim()}` : INSPECTION_TYPE_SHORT[scheda.tipoIntervento],
      scheda.numeroStrada.trim() || null,
      `Parere ${OPINION_LABELS[scheda.parere].toUpperCase()}`,
    ]
      .filter(Boolean)
      .join(' · ');
    pushNotification({
      kind: 'sopralluogo_salvato',
      title: isUpdate ? 'Sopralluogo aggiornato' : 'Sopralluogo completato e salvato',
      message: `${label}. Salvato nell’archivio locale.`,
      targetView: 'archivio',
      toastKind: 'ok',
    });
  };

  const handleSaveRecordToFolder = async (record: SopralluogoArchiviato, forcePickFolder?: boolean) => {
    try {
      const res = await exportInspectionToLocalFolder({
        scheda: record.scheda,
        photos: record.photos,
        photoLayout: record.photoLayout,
        ente,
        forcePickFolder,
      });
      if (res.method === 'cancelled') return;

      const updated: SopralluogoArchiviato = {
        ...record,
        updatedAt: new Date().toISOString(),
        lastSavedFolderPath: res.folderLabel,
      };
      await saveInspectionRecord(updated);
      setSavedRecords((prev) => [updated, ...prev.filter((r) => r.id !== updated.id)]);

      if (res.method === 'folder') {
        pushNotification({
          kind: 'cartella_esportata',
          title: 'Cartella sopralluogo salvata',
          message: `${res.filesCount} file salvati in "${res.folderLabel}".`,
          targetView: 'archivio',
          toastKind: 'ok',
        });
      } else {
        pushNotification({
          kind: 'cartella_esportata',
          title: 'Cartella sopralluogo esportata',
          message: res.note || `Esportata come "${res.folderLabel}" (${res.filesCount} file).`,
          targetView: 'archivio',
          toastKind: 'info',
        });
      }
    } catch {
      showToast('error', 'Impossibile esportare la cartella locale. Riprova.');
    }
  };

  const handleSaveCurrentToLocalFolder = async () => {
    const record = await upsertCurrentToArchive();
    await handleSaveRecordToFolder(record);
  };

  const handleOpenRecord = (record: SopralluogoArchiviato) => {
    setScheda(record.scheda);
    setPhotos(record.photos);
    setActiveRecordId(record.id);
    setReply((prev) => ({
      ...prev,
      photoLayout: record.photoLayout,
      bodyText: buildReplyTemplate({
        senderName: prev.linkedSenderName || record.scheda.intestatario,
        scheda: record.scheda,
        includeScheda: prev.includeScheda,
        includeFotoReport: prev.includeFotoReport && record.photos.length > 0,
        photoCount: record.photos.length,
      }),
    }));
    setView('scheda');
    showToast(
      'info',
      record.scheda.numeroPratica
        ? `Aperta pratica ${record.scheda.numeroPratica}.`
        : 'Sopralluogo caricato in modifica.',
    );
  };

  const handleDeleteRecord = async (id: string) => {
    await deleteInspectionRecord(id);
    setSavedRecords((prev) => prev.filter((r) => r.id !== id));
    if (activeRecordId === id) {
      setActiveRecordId(null);
    }
    showToast('info', 'Sopralluogo rimosso dall’archivio locale.');
  };

  const handleStartNewInspection = () => {
    const fresh = createDefaultScheda();
    setScheda(fresh);
    setPhotos([]);
    setActiveRecordId(null);
    setReply((prev) => ({
      ...prev,
      bodyText: buildReplyTemplate({
        senderName: prev.linkedSenderName,
        scheda: fresh,
        includeScheda: prev.includeScheda,
        includeFotoReport: false,
        photoCount: 0,
      }),
    }));
    setView('scheda');
  };

  const handlePrepareReplyFromMail = (msg: MailMessage) => {
    const cleanSubject = (msg.subject || '').replace(/^(Re:\s*)+/i, '').trim();
    const nextScheda: SchedaSopralluogo = {
      ...scheda,
      intestatario: scheda.intestatario || msg.fromName || msg.fromEmail,
    };
    setScheda(nextScheda);

    setReply({
      ...reply,
      linkedMessageId: msg.id,
      linkedThreadId: msg.threadId,
      linkedMessageIdHeader: msg.messageIdHeader || '',
      linkedReferencesHeader: [msg.referencesHeader, msg.messageIdHeader].filter(Boolean).join(' ').trim(),
      linkedMessageSubject: msg.subject || '',
      linkedSenderName: msg.fromName,
      linkedSenderEmail: msg.fromEmail,
      to: msg.fromEmail,
      subject: msg.subject
        ? `Re: ${cleanSubject}`
        : `Sopralluogo pratica ${nextScheda.numeroPratica || nextScheda.numeroStrada || ''}`.trim(),
      bodyText: buildReplyTemplate({
        senderName: msg.fromName,
        scheda: nextScheda,
        includeScheda: reply.includeScheda,
        includeFotoReport: reply.includeFotoReport && photos.length > 0,
        photoCount: photos.length,
      }),
    });

    setView('scheda');
  };

  const handlePrepareRichiestaFromMail = (msg: MailMessage) => {
    const cleanSubject = (msg.subject || '').replace(/^(Re:\s*|Fwd:\s*)+/i, '').trim();
    const extractedCoords = parseCoordPairOrUrl(msg.bodyText || msg.snippet || '');
    const nextRichiesta: RichiestaSopralluogo = {
      ...richiesta,
      intestatario: richiesta.intestatario || msg.fromName || msg.fromEmail,
      latitudine: extractedCoords?.lat ?? richiesta.latitudine,
      longitudine: extractedCoords?.lon ?? richiesta.longitudine,
      gpsPrecisioneM: extractedCoords ? null : richiesta.gpsPrecisioneM,
      oggettoEmail: cleanSubject ? `Richiesta sopralluogo — ${cleanSubject}` : buildRichiestaEmailSubject(richiesta),
      noteOperative: richiesta.noteOperative || (msg.snippet ? `Rif. email: ${msg.snippet}` : ''),
    };
    setRichiesta(nextRichiesta);
    setView('richiesta');
    if (extractedCoords) {
      showToast('ok', `Coordinate rilevate automaticamente dal messaggio: ${extractedCoords.lat}, ${extractedCoords.lon}`);
    } else {
      showToast('info', 'Dati email riportati nella richiesta di sopralluogo.');
    }
  };

  const handleImportSchedaToRichiesta = () => {
    setRichiesta((prev) => ({
      ...prev,
      tipoIntervento: scheda.tipoIntervento,
      numeroPratica: scheda.numeroPratica || prev.numeroPratica,
      intestatario: scheda.intestatario || prev.intestatario,
      numeroStrada: scheda.numeroStrada || prev.numeroStrada,
      kilometrica: scheda.kilometrica || prev.kilometrica,
      lato: scheda.lato,
      latitudine: scheda.latitudine || prev.latitudine,
      longitudine: scheda.longitudine || prev.longitudine,
      gpsPrecisioneM: scheda.latitudine && scheda.longitudine ? scheda.gpsPrecisioneM : prev.gpsPrecisioneM,
      tecnicoAssegnato: scheda.tecnicoRilevatore || prev.tecnicoAssegnato,
    }));
    showToast('info', 'Dati importati dalla scheda di sopralluogo.');
  };

  const handleTransferRichiestaToScheda = () => {
    setScheda((prev) => ({
      ...prev,
      tipoIntervento: richiesta.tipoIntervento,
      numeroPratica: richiesta.numeroPratica || prev.numeroPratica,
      intestatario: richiesta.intestatario || prev.intestatario,
      numeroStrada: richiesta.numeroStrada || prev.numeroStrada,
      kilometrica: richiesta.kilometrica || prev.kilometrica,
      lato: richiesta.lato,
      latitudine: richiesta.latitudine || prev.latitudine,
      longitudine: richiesta.longitudine || prev.longitudine,
      gpsPrecisioneM: richiesta.latitudine && richiesta.longitudine ? richiesta.gpsPrecisioneM : prev.gpsPrecisioneM,
      tecnicoRilevatore: richiesta.tecnicoAssegnato || prev.tecnicoRilevatore,
      noteTecniche: prev.noteTecniche || richiesta.noteOperative,
    }));
    setView('scheda');
    showToast('ok', 'Dati della richiesta copiati nella scheda di sopralluogo.');
  };

  const handleRegenerateBody = () => {
    setReply((prev) => ({
      ...prev,
      bodyText: buildReplyTemplate({
        senderName: prev.linkedSenderName || scheda.intestatario,
        scheda,
        includeScheda: prev.includeScheda,
        includeFotoReport: prev.includeFotoReport && photos.length > 0,
        photoCount: photos.length,
      }),
    }));
  };

  const handleUseArticleInScheda = (art: ArticoloViolatoItem) => {
    const formatted = art.descrizione ? `${art.codice} (${art.descrizione})` : art.codice;
    setScheda((prev) => {
      const current = prev.articoloCodice.trim();
      const nextCode = !current
        ? formatted
        : current.includes(art.codice)
          ? current
          : `${current}; ${formatted}`;
      return {
        ...prev,
        parere: 'contrario',
        articoloCodice: nextCode,
      };
    });
    setView('scheda');
  };

  const handleDownloadSchedaPdf = () => {
    const pdf = generateSchedaSopralluogoPdf(scheda, ente);
    triggerPdfDownload(pdf);
  };

  const handleDownloadFotoPdf = () => {
    if (photos.length === 0) return;
    const pdf = generateReportFotograficoPdf(scheda, photos, reply.photoLayout, ente);
    triggerPdfDownload(pdf);
  };

  const navigate = (nextView: AppView) => {
    setView(nextView);
    setMobileMenuOpen(false);
  };

  const getCountForNav = (id: AppView): number | null => {
    if (id === 'foto' && photos.length > 0) return photos.length;
    if (id === 'archivio' && savedRecords.length > 0) return savedRecords.length;
    if (id === 'articoli') return articoliViolati.length;
    return null;
  };

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-white border-r border-slate-200 sticky top-0 h-screen">
        <div className="h-14 px-5 flex items-center border-b border-slate-200">
          <button
            type="button"
            onClick={() => navigate('mail')}
            className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            SopralluogoDesk
          </button>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = view === id;
            const count = getCountForNav(id);
            return (
              <button
                key={id}
                type="button"
                onClick={() => navigate(id)}
                className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active ? 'bg-blue-50 text-blue-800' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{label}</span>
                </span>
                {count !== null && <span className="text-xs font-mono tabular-nums text-slate-500">{count}</span>}
              </button>
            );
          })}
        </nav>

        <div className="px-4 py-4 border-t border-slate-200 space-y-2.5">
          <PWAInstallButton />
          {user && accessToken ? (
            <>
              <div className="flex items-center gap-2.5 min-w-0">
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={user.name}
                    referrerPolicy="no-referrer"
                    className="w-8 h-8 rounded-full object-cover shrink-0 bg-slate-100"
                  />
                ) : (
                  <div className="w-8 h-8 rounded-full bg-blue-100 text-blue-800 text-xs font-semibold flex items-center justify-center shrink-0">
                    {user.name.slice(0, 1).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-900 truncate">{user.name}</p>
                  <p className="text-xs text-slate-500 truncate">{user.email}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Esci da Google
              </button>
            </>
          ) : (
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-slate-700">Account Google</p>
              <p className="text-xs text-slate-500 leading-snug">
                Non collegato. Schede, archivio locale e PDF restano sempre disponibili.
              </p>
            </div>
          )}
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-900/30" onClick={() => setMobileMenuOpen(false)} />
          <aside className="relative w-64 max-w-[80vw] bg-white border-r border-slate-200 flex flex-col h-full z-50">
            <div className="h-14 px-5 flex items-center justify-between border-b border-slate-200">
              <span
                className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                SopralluogoDesk
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Chiudi menu"
                className="p-1.5 text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 px-3 py-4 space-y-1">
              {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
                const active = view === id;
                const count = getCountForNav(id);
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => navigate(id)}
                    className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium whitespace-nowrap cursor-pointer ${
                      active ? 'bg-blue-50 text-blue-800' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{label}</span>
                    </span>
                    {count !== null && <span className="text-xs font-mono tabular-nums text-slate-500">{count}</span>}
                  </button>
                );
              })}
            </nav>
            <div className="px-4 py-4 border-t border-slate-200 space-y-2">
              <PWAInstallButton />
              {user && accessToken && (
                <>
                  <p className="text-xs font-semibold text-slate-900 truncate">{user.name}</p>
                  <p className="text-xs text-slate-500 truncate">{user.email}</p>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Esci
                  </button>
                </>
              )}
            </div>
          </aside>
        </div>
      )}

      {/* Main */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-14 px-5 bg-white border-b border-slate-200 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Apri menu"
              className="lg:hidden p-1.5 -ml-1.5 text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-sm font-semibold text-slate-900 truncate whitespace-nowrap">
              {VIEW_TITLES[view]}
            </h1>
            <span className="hidden sm:inline text-xs text-slate-400 font-mono tabular-nums whitespace-nowrap shrink-0">
              / {scheda.numeroPratica ? `Prat. ${scheda.numeroPratica}` : INSPECTION_TYPE_SHORT[scheda.tipoIntervento]}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <NotificationsMenu
              notifications={notifications}
              deviceNotifEnabled={deviceNotifEnabled}
              devicePermission={devicePermission}
              onToggleDeviceNotif={handleToggleDeviceNotif}
              onMarkRead={(id) =>
                setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)))
              }
              onMarkAllRead={() =>
                setNotifications((prev) => prev.map((n) => (n.read ? n : { ...n, read: true })))
              }
              onRemove={(id) => setNotifications((prev) => prev.filter((n) => n.id !== id))}
              onClearAll={() => setNotifications([])}
              onNavigate={navigate}
            />
            {view !== 'risposta' && (
              <button
                type="button"
                onClick={() => navigate('risposta')}
                className="px-3.5 py-1.5 bg-blue-700 hover:bg-blue-800 text-white text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Prepara risposta
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 min-h-0">
          {view === 'mail' && (
            <MailInboxView
              user={user}
              accessToken={accessToken}
              isCheckingAuth={isCheckingAuth}
              isSigningIn={isSigningIn}
              authNotice={authNotice}
              onGoogleSignIn={handleGoogleSignIn}
              onAuthExpired={handleAuthExpired}
              onPrepareReplyFromMail={handlePrepareReplyFromMail}
              onPrepareRichiestaFromMail={handlePrepareRichiestaFromMail}
              onStartSchedaWithoutMail={() => navigate('scheda')}
            />
          )}

          {view === 'richiesta' && (
            <RichiestaSopralluogoView
              user={user}
              accessToken={accessToken}
              richiesta={richiesta}
              ente={ente}
              onChange={setRichiesta}
              onImportFromScheda={handleImportSchedaToRichiesta}
              onTransferToScheda={handleTransferRichiestaToScheda}
              onSentSuccess={({ to }) =>
                pushNotification({
                  kind: 'richiesta_inviata',
                  title: 'Richiesta sopralluogo inviata',
                  message: `${
                    richiesta.numeroPratica.trim()
                      ? `Pratica ${richiesta.numeroPratica.trim()}`
                      : INSPECTION_TYPE_SHORT[richiesta.tipoIntervento]
                  }${richiesta.numeroStrada.trim() ? ` (${richiesta.numeroStrada.trim()})` : ''} inviata a ${to}.`,
                  targetView: 'richiesta',
                  toastKind: 'ok',
                })
              }
              onAuthExpired={handleAuthExpired}
              onGoToMail={() => navigate('mail')}
            />
          )}

          {view === 'scheda' && (
            <SchedaFormView
              scheda={scheda}
              articoliViolati={articoliViolati}
              isEditingSavedRecord={Boolean(activeRecordId && savedRecords.some((r) => r.id === activeRecordId))}
              onChange={setScheda}
              onAddCustomArticle={(art) => setArticoliViolati((prev) => [art, ...prev])}
              onSaveToArchive={handleSaveToArchive}
              onSaveToLocalFolder={handleSaveCurrentToLocalFolder}
              onGoToArticoli={() => navigate('articoli')}
              onDownloadPdf={handleDownloadSchedaPdf}
              onGoToPhotos={() => navigate('foto')}
              onGoToReply={() => {
                handleRegenerateBody();
                navigate('risposta');
              }}
            />
          )}

          {view === 'archivio' && (
            <ArchivioView
              records={savedRecords}
              activeRecordId={activeRecordId}
              ente={ente}
              onOpenRecord={handleOpenRecord}
              onSaveRecordToFolder={handleSaveRecordToFolder}
              onDeleteRecord={handleDeleteRecord}
              onStartNew={handleStartNewInspection}
            />
          )}

          {view === 'articoli' && (
            <ArticoliViolatiView
              articoli={articoliViolati}
              onChange={setArticoliViolati}
              onUseArticleInScheda={handleUseArticleInScheda}
            />
          )}

          {view === 'foto' && (
            <PhotoReportView
              photos={photos}
              layout={reply.photoLayout}
              onLayoutChange={(layout) => setReply((prev) => ({ ...prev, photoLayout: layout }))}
              onChange={setPhotos}
              onDownloadPdf={handleDownloadFotoPdf}
              onGoToReply={() => {
                handleRegenerateBody();
                navigate('risposta');
              }}
            />
          )}

          {view === 'ente' && (
            <IntestazioneEnteView
              ente={ente}
              onChange={setEnte}
              onPreviewSchedaPdf={handleDownloadSchedaPdf}
              onPreviewFotoPdf={handleDownloadFotoPdf}
              hasPhotos={photos.length > 0}
            />
          )}

          {view === 'risposta' && (
            <ReplyComposerView
              user={user}
              accessToken={accessToken}
              scheda={scheda}
              photos={photos}
              reply={reply}
              ente={ente}
              onReplyChange={setReply}
              onRegenerateBody={handleRegenerateBody}
              onUnlinkMessage={() =>
                setReply((prev) => ({
                  ...prev,
                  linkedMessageId: null,
                  linkedThreadId: null,
                  linkedMessageIdHeader: '',
                  linkedReferencesHeader: '',
                  linkedMessageSubject: '',
                  linkedSenderName: '',
                  linkedSenderEmail: '',
                }))
              }
              onSentSuccess={({ to }) =>
                pushNotification({
                  kind: 'sopralluogo_inviato',
                  title: 'Esito sopralluogo inviato',
                  message: `${
                    scheda.numeroPratica.trim()
                      ? `Pratica ${scheda.numeroPratica.trim()}`
                      : INSPECTION_TYPE_SHORT[scheda.tipoIntervento]
                  } · Parere ${OPINION_LABELS[scheda.parere].toUpperCase()} inviato a ${to}.`,
                  targetView: 'archivio',
                  toastKind: 'ok',
                })
              }
              onAuthExpired={handleAuthExpired}
              onGoToMail={() => navigate('mail')}
            />
          )}
        </main>
      </div>

      {/* Transient feedback toast */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-50 max-w-sm px-4 py-3 text-xs font-medium rounded-lg border shadow-sm flex items-center justify-between gap-3 ${
            toast.kind === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : toast.kind === 'error'
                ? 'bg-red-50 border-red-200 text-red-900'
                : 'bg-white border-slate-300 text-slate-900'
          }`}
        >
          <span>{toast.text}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Chiudi avviso"
            className="text-slate-500 hover:text-slate-900 cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
