import JSZip from 'jszip';
import type { FotoReportItem, IntestazioneEnte, SchedaSopralluogo } from '../types';
import {
  generateReportFotograficoPdf,
  generateSchedaSopralluogoPdf,
} from './pdfGenerator';
import { loadSavedDirectoryHandle, saveDirectoryHandle } from './storage';

interface FileSystemPermissionDescriptorLike {
  mode?: 'read' | 'readwrite';
}

type DirectoryHandleWithPerm = FileSystemDirectoryHandle & {
  queryPermission?: (desc?: FileSystemPermissionDescriptorLike) => Promise<PermissionState>;
  requestPermission?: (desc?: FileSystemPermissionDescriptorLike) => Promise<PermissionState>;
};

type WindowWithPicker = Window & {
  showDirectoryPicker?: (opts?: { mode?: 'read' | 'readwrite' }) => Promise<FileSystemDirectoryHandle>;
};

export interface LocalExportResult {
  method: 'folder' | 'zip' | 'cancelled';
  folderLabel: string;
  filesCount: number;
  note?: string;
}

function sanitizeSegment(raw: string): string {
  return raw
    .trim()
    .replace(/[\\/:*?"<>|]+/g, '-')
    .replace(/\s+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^[-_]+|[-_]+$/g, '')
    .slice(0, 40);
}

export function buildInspectionFolderName(scheda: SchedaSopralluogo): string {
  const datePart = sanitizeSegment(scheda.dataSopralluogo || new Date().toISOString().slice(0, 10));
  const praticaPart = sanitizeSegment(scheda.numeroPratica);
  const stradaPart = sanitizeSegment(scheda.numeroStrada);
  const holderPart = sanitizeSegment(scheda.intestatario);

  const pieces = ['Sopralluogo', datePart];
  if (praticaPart) pieces.push(`Prat_${praticaPart}`);
  if (stradaPart) pieces.push(stradaPart);
  if (holderPart) pieces.push(holderPart.slice(0, 22));
  return pieces.join('_');
}

export function supportsDirectoryPicker(): boolean {
  return typeof window !== 'undefined' && typeof (window as WindowWithPicker).showDirectoryPicker === 'function';
}

async function ensureWritePermission(handle: FileSystemDirectoryHandle): Promise<boolean> {
  const h = handle as DirectoryHandleWithPerm;
  try {
    if (h.queryPermission) {
      const current = await h.queryPermission({ mode: 'readwrite' });
      if (current === 'granted') return true;
    }
    if (h.requestPermission) {
      const req = await h.requestPermission({ mode: 'readwrite' });
      return req === 'granted';
    }
    return true;
  } catch {
    return false;
  }
}

export async function pickBaseDirectory(): Promise<FileSystemDirectoryHandle | null> {
  const w = window as WindowWithPicker;
  if (!w.showDirectoryPicker) return null;
  const handle = await w.showDirectoryPicker({ mode: 'readwrite' });
  await saveDirectoryHandle(handle);
  return handle;
}

async function writeFileToDir(dir: FileSystemDirectoryHandle, filename: string, content: Blob | string): Promise<void> {
  const fileHandle = await dir.getFileHandle(filename, { create: true });
  const writable = await fileHandle.createWritable();
  await writable.write(content);
  await writable.close();
}

function buildFilesBundle(
  scheda: SchedaSopralluogo,
  photos: FotoReportItem[],
  photoLayout: '2up' | '1up',
  ente?: IntestazioneEnte,
) {
  const schedaPdf = generateSchedaSopralluogoPdf(scheda, ente);
  const fotoPdf = photos.length > 0 ? generateReportFotograficoPdf(scheda, photos, photoLayout, ente) : null;
  const jsonBackup = JSON.stringify(
    {
      esportatoIl: new Date().toISOString(),
      intestazioneEnte: ente
        ? {
            nomeEnte: ente.nomeEnte,
            settoreUfficio: ente.settoreUfficio,
            sottotitolo: ente.sottotitolo,
          }
        : undefined,
      scheda,
      numeroFoto: photos.length,
    },
    null,
    2,
  );
  return { schedaPdf, fotoPdf, jsonBackup };
}

export async function exportInspectionAsZip(params: {
  scheda: SchedaSopralluogo;
  photos: FotoReportItem[];
  photoLayout: '2up' | '1up';
  ente?: IntestazioneEnte;
}): Promise<LocalExportResult> {
  const folderName = buildInspectionFolderName(params.scheda);
  const { schedaPdf, fotoPdf, jsonBackup } = buildFilesBundle(
    params.scheda,
    params.photos,
    params.photoLayout,
    params.ente,
  );

  const zip = new JSZip();
  const folder = zip.folder(folderName);
  let filesCount = 0;

  if (folder) {
    folder.file(schedaPdf.filename, schedaPdf.blob);
    filesCount += 1;
    if (fotoPdf) {
      folder.file(fotoPdf.filename, fotoPdf.blob);
      filesCount += 1;
    }
    folder.file('dati_sopralluogo.json', jsonBackup);
    filesCount += 1;
  }

  const blob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${folderName}.zip`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);

  return {
    method: 'zip',
    folderLabel: `${folderName}.zip`,
    filesCount,
  };
}

export async function exportInspectionToLocalFolder(params: {
  scheda: SchedaSopralluogo;
  photos: FotoReportItem[];
  photoLayout: '2up' | '1up';
  ente?: IntestazioneEnte;
  forcePickFolder?: boolean;
}): Promise<LocalExportResult> {
  const folderName = buildInspectionFolderName(params.scheda);

  if (!supportsDirectoryPicker()) {
    const zipResult = await exportInspectionAsZip(params);
    return {
      ...zipResult,
      note: 'Cartella scaricata come archivio .zip pronto da estrarre sul dispositivo.',
    };
  }

  try {
    let baseHandle: FileSystemDirectoryHandle | null = null;
    if (!params.forcePickFolder) {
      const saved = await loadSavedDirectoryHandle();
      if (saved && (await ensureWritePermission(saved))) {
        baseHandle = saved;
      }
    }

    if (!baseHandle) {
      baseHandle = await pickBaseDirectory();
      if (!baseHandle) {
        return { method: 'cancelled', folderLabel: '', filesCount: 0 };
      }
    }

    const subDir = await baseHandle.getDirectoryHandle(folderName, { create: true });
    const { schedaPdf, fotoPdf, jsonBackup } = buildFilesBundle(
      params.scheda,
      params.photos,
      params.photoLayout,
      params.ente,
    );

    let filesCount = 0;
    await writeFileToDir(subDir, schedaPdf.filename, schedaPdf.blob);
    filesCount += 1;
    if (fotoPdf) {
      await writeFileToDir(subDir, fotoPdf.filename, fotoPdf.blob);
      filesCount += 1;
    }
    await writeFileToDir(subDir, 'dati_sopralluogo.json', jsonBackup);
    filesCount += 1;

    return {
      method: 'folder',
      folderLabel: `${baseHandle.name}/${folderName}`,
      filesCount,
    };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return { method: 'cancelled', folderLabel: '', filesCount: 0 };
    }
    // In cross-origin iframes (like preview) or restricted browsers, fall back seamlessly to structured .zip
    const zipResult = await exportInspectionAsZip(params);
    return {
      ...zipResult,
      note: 'Salvataggio diretto bloccato dal browser: scaricata la cartella completa in formato .zip.',
    };
  }
}
