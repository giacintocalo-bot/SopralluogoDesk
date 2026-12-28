import type { MailAttachmentMeta, MailFolder, MailMessage } from '../types';

const GMAIL_API = 'https://gmail.googleapis.com/gmail/v1/users/me';

export class GmailAuthError extends Error {
  constructor(message = 'Sessione Gmail scaduta. Accedi nuovamente con Google.') {
    super(message);
    this.name = 'GmailAuthError';
  }
}

interface GmailHeader {
  name: string;
  value: string;
}

interface GmailPart {
  partId?: string;
  mimeType?: string;
  filename?: string;
  headers?: GmailHeader[];
  body?: { size?: number; data?: string; attachmentId?: string };
  parts?: GmailPart[];
}

interface GmailRawMessage {
  id: string;
  threadId: string;
  labelIds?: string[];
  snippet?: string;
  internalDate?: string;
  payload?: GmailPart;
}

function decodeBase64UrlToUtf8(input: string): string {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(input.length / 4) * 4, '=');
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder('utf-8', { fatal: false }).decode(bytes);
}

function encodeUtf8ToBase64Url(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function encodeHeaderUtf8(value: string): string {
  const clean = value.replace(/[\r\n]+/g, ' ').trim();
  if (/^[\x20-\x7E]*$/.test(clean)) return clean;
  const bytes = new TextEncoder().encode(clean);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return `=?UTF-8?B?${btoa(binary)}?=`;
}

function wrapBase64(b64: string): string {
  const clean = b64.replace(/\s+/g, '');
  const lines: string[] = [];
  for (let i = 0; i < clean.length; i += 76) {
    lines.push(clean.slice(i, i + 76));
  }
  return lines.join('\r\n');
}

function getHeader(headers: GmailHeader[] | undefined, name: string): string {
  if (!headers) return '';
  const lower = name.toLowerCase();
  return headers.find((h) => h.name.toLowerCase() === lower)?.value ?? '';
}

function parseSender(fromRaw: string): { name: string; email: string } {
  const match = fromRaw.match(/^\s*"?([^"<]+?)"?\s*<([^>]+)>\s*$/);
  if (match) {
    return { name: match[1].trim(), email: match[2].trim() };
  }
  const emailOnly = fromRaw.match(/<([^>]+)>/);
  if (emailOnly) {
    return { name: emailOnly[1].trim(), email: emailOnly[1].trim() };
  }
  return { name: fromRaw.trim(), email: fromRaw.trim() };
}

function extractBodyAndAttachments(payload: GmailPart | undefined): {
  html: string;
  text: string;
  attachments: MailAttachmentMeta[];
} {
  let html = '';
  let text = '';
  const attachments: MailAttachmentMeta[] = [];

  const walk = (part: GmailPart | undefined) => {
    if (!part) return;
    const mime = (part.mimeType || '').toLowerCase();
    const filename = part.filename || '';

    if (filename && (part.body?.attachmentId || (part.body?.size ?? 0) > 0)) {
      attachments.push({
        id: part.body?.attachmentId || part.partId || filename,
        name: filename,
        contentType: part.mimeType || 'application/octet-stream',
        size: part.body?.size ?? 0,
      });
    } else if (mime === 'text/html' && part.body?.data && !html) {
      html = decodeBase64UrlToUtf8(part.body.data);
    } else if (mime === 'text/plain' && part.body?.data && !text) {
      text = decodeBase64UrlToUtf8(part.body.data);
    }

    if (part.parts) {
      for (const child of part.parts) {
        walk(child);
      }
    }
  };

  walk(payload);
  return { html, text, attachments };
}

function normalizeMessage(raw: GmailRawMessage): MailMessage {
  const headers = raw.payload?.headers;
  const fromParsed = parseSender(getHeader(headers, 'From'));
  const subject = getHeader(headers, 'Subject');
  const toHeader = getHeader(headers, 'To');
  const dateHeader = getHeader(headers, 'Date');
  const messageIdHeader = getHeader(headers, 'Message-ID') || getHeader(headers, 'Message-Id');
  const referencesHeader = getHeader(headers, 'References');

  const extracted = extractBodyAndAttachments(raw.payload);
  const internalMs = raw.internalDate ? Number(raw.internalDate) : NaN;
  const dateIso = Number.isFinite(internalMs)
    ? new Date(internalMs).toISOString()
    : dateHeader && !Number.isNaN(Date.parse(dateHeader))
      ? new Date(dateHeader).toISOString()
      : new Date().toISOString();

  return {
    id: raw.id,
    threadId: raw.threadId,
    subject,
    fromName: fromParsed.name,
    fromEmail: fromParsed.email,
    toHeader,
    dateIso,
    snippet: raw.snippet || '',
    bodyHtml: extracted.html,
    bodyText: extracted.text,
    isRead: !(raw.labelIds?.includes('UNREAD') ?? false),
    hasAttachments: extracted.attachments.length > 0,
    attachments: extracted.attachments,
    messageIdHeader: messageIdHeader || undefined,
    referencesHeader: referencesHeader || undefined,
  };
}

async function gmailFetch(accessToken: string, path: string, init: RequestInit = {}): Promise<Response> {
  const resp = await fetch(`${GMAIL_API}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(init.headers || {}),
    },
  });
  if (resp.status === 401) {
    throw new GmailAuthError();
  }
  return resp;
}

export async function listGmailMessages(params: {
  accessToken: string;
  folder: MailFolder;
  query?: string;
  maxResults?: number;
}): Promise<MailMessage[]> {
  const { accessToken, folder, query = '', maxResults = 25 } = params;
  const qs = new URLSearchParams({ maxResults: String(maxResults) });

  if (folder === 'inbox') qs.set('labelIds', 'INBOX');
  if (folder === 'sent') qs.set('labelIds', 'SENT');
  if (folder === 'drafts') qs.set('labelIds', 'DRAFT');
  if (query.trim()) qs.set('q', query.trim());

  const listResp = await gmailFetch(accessToken, `/messages?${qs.toString()}`);
  if (!listResp.ok) {
    throw new Error('Impossibile leggere l’elenco email da Gmail.');
  }

  const listData = (await listResp.json()) as { messages?: Array<{ id: string }> };
  const ids = (listData.messages ?? []).map((m) => m.id).slice(0, maxResults);
  if (ids.length === 0) return [];

  const detailed = await Promise.all(
    ids.map(async (id) => {
      const r = await gmailFetch(
        accessToken,
        `/messages/${encodeURIComponent(id)}?format=metadata&metadataHeaders=From&metadataHeaders=To&metadataHeaders=Subject&metadataHeaders=Date&metadataHeaders=Message-ID&metadataHeaders=References`,
      );
      if (!r.ok) return null;
      return normalizeMessage((await r.json()) as GmailRawMessage);
    }),
  );

  return detailed.filter((m): m is MailMessage => m !== null);
}

export async function getGmailMessage(accessToken: string, messageId: string): Promise<MailMessage> {
  const resp = await gmailFetch(accessToken, `/messages/${encodeURIComponent(messageId)}?format=full`);
  if (!resp.ok) {
    throw new Error('Impossibile caricare il contenuto del messaggio.');
  }
  return normalizeMessage((await resp.json()) as GmailRawMessage);
}

export async function setGmailMessageReadState(
  accessToken: string,
  messageId: string,
  isRead: boolean,
): Promise<void> {
  const resp = await gmailFetch(accessToken, `/messages/${encodeURIComponent(messageId)}/modify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(
      isRead
        ? { removeLabelIds: ['UNREAD'] }
        : { addLabelIds: ['UNREAD'] },
    ),
  });
  if (!resp.ok) {
    throw new Error('Impossibile aggiornare lo stato di lettura del messaggio.');
  }
}

export interface OutgoingAttachment {
  name: string;
  contentType: string;
  base64: string;
}

function buildRawMime(params: {
  to: string;
  cc?: string;
  subject: string;
  bodyText: string;
  inReplyTo?: string;
  references?: string;
  attachments: OutgoingAttachment[];
}): string {
  const boundary = `=_SopralluogoDesk_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  const sanitizeAddrList = (raw: string) =>
    raw
      .split(/[,;]+/)
      .map((s) => s.replace(/[\r\n]/g, '').trim())
      .filter((s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s))
      .join(', ');

  const headers: string[] = [];
  const toClean = sanitizeAddrList(params.to);
  if (toClean) headers.push(`To: ${toClean}`);
  const ccClean = params.cc ? sanitizeAddrList(params.cc) : '';
  if (ccClean) headers.push(`Cc: ${ccClean}`);
  headers.push(`Subject: ${encodeHeaderUtf8(params.subject || 'Scheda di sopralluogo')}`);
  if (params.inReplyTo) headers.push(`In-Reply-To: ${params.inReplyTo.replace(/[\r\n]/g, '').trim()}`);
  if (params.references) {
    headers.push(`References: ${params.references.replace(/[\r\n]/g, '').trim()}`);
  } else if (params.inReplyTo) {
    headers.push(`References: ${params.inReplyTo.replace(/[\r\n]/g, '').trim()}`);
  }
  headers.push('MIME-Version: 1.0');

  if (params.attachments.length === 0) {
    headers.push('Content-Type: text/plain; charset="UTF-8"');
    headers.push('Content-Transfer-Encoding: base64');
    const rawStd = encodeUtf8ToBase64Url(params.bodyText).replace(/-/g, '+').replace(/_/g, '/');
    const padded = rawStd.padEnd(Math.ceil(rawStd.length / 4) * 4, '=');
    return encodeUtf8ToBase64Url(`${headers.join('\r\n')}\r\n\r\n${wrapBase64(padded)}\r\n`);
  }

  headers.push(`Content-Type: multipart/mixed; boundary="${boundary}"`);

  const textEncodedRaw = encodeUtf8ToBase64Url(params.bodyText).replace(/-/g, '+').replace(/_/g, '/');
  const textPadded = textEncodedRaw.padEnd(Math.ceil(textEncodedRaw.length / 4) * 4, '=');

  const parts: string[] = [
    `--${boundary}`,
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    wrapBase64(textPadded),
  ];

  for (const att of params.attachments) {
    const safeName = att.name.replace(/["\\\r\n]/g, '_');
    const cleanB64 = att.base64.replace(/^data:[^;]+;base64,/, '').replace(/\s+/g, '');
    parts.push(
      `--${boundary}`,
      `Content-Type: ${att.contentType}; name="${encodeHeaderUtf8(safeName)}"`,
      'Content-Transfer-Encoding: base64',
      `Content-Disposition: attachment; filename="${encodeHeaderUtf8(safeName)}"`,
      '',
      wrapBase64(cleanB64),
    );
  }

  parts.push(`--${boundary}--`, '');
  const fullMime = `${headers.join('\r\n')}\r\n\r\n${parts.join('\r\n')}`;
  return encodeUtf8ToBase64Url(fullMime);
}

export async function createGmailDraft(params: {
  accessToken: string;
  threadId?: string | null;
  to: string;
  cc?: string;
  subject: string;
  bodyText: string;
  inReplyTo?: string;
  references?: string;
  attachments: OutgoingAttachment[];
}): Promise<{ id: string }> {
  const raw = buildRawMime(params);
  const message: { raw: string; threadId?: string } = { raw };
  if (params.threadId) message.threadId = params.threadId;

  const resp = await gmailFetch(params.accessToken, '/drafts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message }),
  });
  if (!resp.ok) {
    throw new Error('Impossibile salvare la bozza su Gmail.');
  }
  return (await resp.json()) as { id: string };
}

export async function sendGmailMessage(params: {
  accessToken: string;
  threadId?: string | null;
  to: string;
  cc?: string;
  subject: string;
  bodyText: string;
  inReplyTo?: string;
  references?: string;
  attachments: OutgoingAttachment[];
}): Promise<{ id: string }> {
  const raw = buildRawMime(params);
  const payload: { raw: string; threadId?: string } = { raw };
  if (params.threadId) payload.threadId = params.threadId;

  const resp = await gmailFetch(params.accessToken, '/messages/send', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!resp.ok) {
    throw new Error('Impossibile inviare il messaggio tramite Gmail.');
  }
  return (await resp.json()) as { id: string };
}
