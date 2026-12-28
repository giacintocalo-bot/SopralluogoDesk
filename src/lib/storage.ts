import type {
  AppNotification,
  ArticoloViolatoItem,
  FotoReportItem,
  IntestazioneEnte,
  ReplyState,
  RichiestaSopralluogo,
  SchedaSopralluogo,
  SopralluogoArchiviato,
} from '../types';

const DB_NAME = 'sopralluogo_desk_db';
const DB_VERSION = 4;
const STORE_DRAFTS = 'drafts';
const STORE_ARCHIVIO = 'archivio';
const STORE_HANDLES = 'handles';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_DRAFTS)) {
        db.createObjectStore(STORE_DRAFTS);
      }
      if (!db.objectStoreNames.contains(STORE_ARCHIVIO)) {
        db.createObjectStore(STORE_ARCHIVIO, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_HANDLES)) {
        db.createObjectStore(STORE_HANDLES);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbGet<T>(store: string, key: string): Promise<T | null> {
  try {
    const db = await openDb();
    return await new Promise<T | null>((resolve, reject) => {
      const tx = db.transaction(store, 'readonly');
      const req = tx.objectStore(store).get(key);
      req.onsuccess = () => resolve((req.result as T | undefined) ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

async function idbSet<T>(store: string, key: string | null, value: T): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(store, 'readwrite');
      const os = tx.objectStore(store);
      const req = key !== null ? os.put(value, key) : os.put(value);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {
    // Ignore storage restrictions
  }
}

export async function loadSchedaDraft(): Promise<SchedaSopralluogo | null> {
  return idbGet<SchedaSopralluogo>(STORE_DRAFTS, 'scheda_v2');
}

export async function saveSchedaDraft(scheda: SchedaSopralluogo): Promise<void> {
  await idbSet(STORE_DRAFTS, 'scheda_v2', scheda);
}

export async function loadPhotosDraft(): Promise<FotoReportItem[]> {
  return (await idbGet<FotoReportItem[]>(STORE_DRAFTS, 'photos_v1')) ?? [];
}

export async function savePhotosDraft(photos: FotoReportItem[]): Promise<void> {
  await idbSet(STORE_DRAFTS, 'photos_v1', photos);
}

export async function loadReplyDraft(): Promise<ReplyState | null> {
  return idbGet<ReplyState>(STORE_DRAFTS, 'reply_v3');
}

export async function saveReplyDraft(reply: ReplyState): Promise<void> {
  await idbSet(STORE_DRAFTS, 'reply_v3', reply);
}

export async function loadArticoliDraft(): Promise<ArticoloViolatoItem[] | null> {
  return idbGet<ArticoloViolatoItem[]>(STORE_DRAFTS, 'articoli_violati_v1');
}

export async function saveArticoliDraft(articoli: ArticoloViolatoItem[]): Promise<void> {
  await idbSet(STORE_DRAFTS, 'articoli_violati_v1', articoli);
}

export async function loadIntestazioneEnte(): Promise<IntestazioneEnte | null> {
  return idbGet<IntestazioneEnte>(STORE_DRAFTS, 'intestazione_ente_v1');
}

export async function saveIntestazioneEnte(ente: IntestazioneEnte): Promise<void> {
  await idbSet(STORE_DRAFTS, 'intestazione_ente_v1', ente);
}

export async function loadRichiestaDraft(): Promise<RichiestaSopralluogo | null> {
  return idbGet<RichiestaSopralluogo>(STORE_DRAFTS, 'richiesta_v1');
}

export async function saveRichiestaDraft(richiesta: RichiestaSopralluogo): Promise<void> {
  await idbSet(STORE_DRAFTS, 'richiesta_v1', richiesta);
}

export async function loadNotifications(): Promise<AppNotification[]> {
  return (await idbGet<AppNotification[]>(STORE_DRAFTS, 'notifiche_v1')) ?? [];
}

export async function saveNotifications(items: AppNotification[]): Promise<void> {
  await idbSet(STORE_DRAFTS, 'notifiche_v1', items.slice(0, 50));
}

// Saved inspections archive
export async function listSavedInspections(): Promise<SopralluogoArchiviato[]> {
  try {
    const db = await openDb();
    const rows = await new Promise<SopralluogoArchiviato[]>((resolve, reject) => {
      const tx = db.transaction(STORE_ARCHIVIO, 'readonly');
      const req = tx.objectStore(STORE_ARCHIVIO).getAll();
      req.onsuccess = () => resolve((req.result as SopralluogoArchiviato[]) ?? []);
      req.onerror = () => reject(req.error);
    });
    return rows.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
  } catch {
    return [];
  }
}

export async function saveInspectionRecord(record: SopralluogoArchiviato): Promise<void> {
  await idbSet(STORE_ARCHIVIO, null, record);
}

export async function deleteInspectionRecord(id: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_ARCHIVIO, 'readwrite');
      const req = tx.objectStore(STORE_ARCHIVIO).delete(id);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {
    // Ignore storage errors
  }
}

// Optional cached FileSystemDirectoryHandle for desktop direct folder saving
export async function loadSavedDirectoryHandle(): Promise<FileSystemDirectoryHandle | null> {
  return idbGet<FileSystemDirectoryHandle>(STORE_HANDLES, 'base_folder');
}

export async function saveDirectoryHandle(handle: FileSystemDirectoryHandle): Promise<void> {
  await idbSet(STORE_HANDLES, 'base_folder', handle);
}
