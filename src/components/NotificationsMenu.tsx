import { useEffect, useRef, useState } from 'react';
import {
  Bell,
  CheckCheck,
  ClipboardCheck,
  FolderDown,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import type { AppNotification, AppNotificationKind, AppView } from '../types';
import type { BrowserNotificationState } from '../lib/notifications';
import { formatMailTimestamp } from '../lib/imageUtils';

interface NotificationsMenuProps {
  notifications: AppNotification[];
  deviceNotifEnabled: boolean;
  devicePermission: BrowserNotificationState;
  onToggleDeviceNotif: () => void;
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
  onRemove: (id: string) => void;
  onClearAll: () => void;
  onNavigate: (view: AppView) => void;
}

function getKindIcon(kind: AppNotificationKind) {
  switch (kind) {
    case 'richiesta_inviata':
      return { Icon: Send, cls: 'text-blue-700 bg-blue-50' };
    case 'sopralluogo_inviato':
      return { Icon: ClipboardCheck, cls: 'text-emerald-700 bg-emerald-50' };
    case 'sopralluogo_salvato':
      return { Icon: ClipboardCheck, cls: 'text-slate-700 bg-slate-100' };
    case 'cartella_esportata':
      return { Icon: FolderDown, cls: 'text-slate-700 bg-slate-100' };
  }
}

export function NotificationsMenu({
  notifications,
  deviceNotifEnabled,
  devicePermission,
  onToggleDeviceNotif,
  onMarkRead,
  onMarkAllRead,
  onRemove,
  onClearAll,
  onNavigate,
}: NotificationsMenuProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const unreadCount = notifications.filter((n) => !n.read).length;

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const handleItemClick = (item: AppNotification) => {
    if (!item.read) onMarkRead(item.id);
    if (item.targetView) {
      onNavigate(item.targetView);
      setOpen(false);
    }
  };

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={unreadCount > 0 ? `Notifiche (${unreadCount} non lette)` : 'Notifiche'}
        aria-expanded={open}
        className="relative p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
      >
        <Bell className="w-4.5 h-4.5" />
        {unreadCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-[17px] h-[17px] px-1 flex items-center justify-center rounded-full bg-blue-700 text-white text-[10px] font-mono font-semibold tabular-nums leading-none">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Centro notifiche"
          className="fixed sm:absolute right-3 sm:right-0 top-14 sm:top-full sm:mt-2 w-[calc(100vw-1.5rem)] sm:w-96 max-h-[75vh] bg-white border border-slate-200 rounded-xl shadow-lg flex flex-col overflow-hidden z-50"
        >
          {/* Header */}
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2">
            <div className="flex items-baseline gap-2 min-w-0">
              <h2 className="text-sm font-semibold text-slate-900">Notifiche</h2>
              {unreadCount > 0 && (
                <span className="text-xs text-blue-700 font-mono tabular-nums">
                  {unreadCount} {unreadCount === 1 ? 'nuova' : 'nuove'}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={onMarkAllRead}
                  title="Segna tutte come lette"
                  className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-900 cursor-pointer"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  Letto
                </button>
              )}
              {notifications.length > 0 && (
                <button
                  type="button"
                  onClick={onClearAll}
                  title="Svuota cronologia notifiche"
                  className="p-1 text-slate-400 hover:text-red-600 rounded cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Chiudi notifiche"
                className="p-1 text-slate-400 hover:text-slate-700 rounded cursor-pointer sm:hidden"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Optional device notification toggle */}
          <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-medium text-slate-800">Avvisi del dispositivo</p>
              <p className="text-[11px] text-slate-500 leading-snug">
                {devicePermission === 'unsupported'
                  ? 'Non supportati da questo browser (attivi solo nell’app).'
                  : devicePermission === 'denied'
                    ? 'Permesso negato nel browser. Riabilitalo dalle impostazioni.'
                    : deviceNotifEnabled && devicePermission === 'granted'
                      ? 'Attivi anche come notifica di sistema.'
                      : 'Mostra avvisi di sistema all’invio e al salvataggio.'}
              </p>
            </div>
            {devicePermission !== 'unsupported' && devicePermission !== 'denied' && (
              <button
                type="button"
                onClick={onToggleDeviceNotif}
                role="switch"
                aria-checked={deviceNotifEnabled && devicePermission === 'granted'}
                className={`relative inline-flex h-5 w-9 shrink-0 rounded-full border-2 border-transparent transition-colors cursor-pointer ${
                  deviceNotifEnabled && devicePermission === 'granted' ? 'bg-blue-700' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-4 w-4 rounded-full bg-white shadow-xs transition-transform ${
                    deviceNotifEnabled && devicePermission === 'granted' ? 'translate-x-4' : 'translate-x-0'
                  }`}
                />
              </button>
            )}
          </div>

          {/* List */}
          <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
            {notifications.length === 0 ? (
              <div className="px-5 py-10 text-center space-y-1.5">
                <Bell className="w-7 h-7 text-slate-300 mx-auto" />
                <p className="text-xs font-medium text-slate-700">Nessuna notifica</p>
                <p className="text-[11px] text-slate-500 max-w-[230px] mx-auto leading-relaxed">
                  Qui compariranno gli avvisi quando invii una richiesta o registri/invii un sopralluogo.
                </p>
              </div>
            ) : (
              notifications.map((item) => {
                const { Icon, cls } = getKindIcon(item.kind);
                return (
                  <div
                    key={item.id}
                    className={`px-4 py-3 flex items-start gap-3 transition-colors ${
                      item.read ? 'bg-white' : 'bg-blue-50/40'
                    }`}
                  >
                    <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${cls}`}>
                      <Icon className="w-3.5 h-3.5" />
                    </div>
                    <button
                      type="button"
                      onClick={() => handleItemClick(item)}
                      className="flex-1 min-w-0 text-left cursor-pointer"
                    >
                      <div className="flex items-baseline justify-between gap-2">
                        <p
                          className={`text-xs truncate ${
                            item.read ? 'font-medium text-slate-800' : 'font-semibold text-slate-900'
                          }`}
                        >
                          {item.title}
                        </p>
                        <span className="text-[11px] text-slate-400 font-mono tabular-nums whitespace-nowrap shrink-0">
                          {formatMailTimestamp(item.createdAt)}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 mt-0.5 leading-snug">{item.message}</p>
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemove(item.id)}
                      aria-label="Rimuovi notifica"
                      className="p-1 text-slate-300 hover:text-slate-600 rounded cursor-pointer shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
