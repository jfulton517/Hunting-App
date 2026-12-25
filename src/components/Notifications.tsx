import { useState } from 'react';
import { createPortal } from 'react-dom';
import { unreadCount, type NotifItem } from '../lib/notifications';
import { load, save } from '../lib/storage';
import { IconBell } from './Icons';

const SEEN_KEY = 'notif:seen';

/**
 * Bell icon with an unread badge and a dropdown of recent notifications (good days coming up,
 * daylight bucks, partner RSVPs). Opening it marks everything read; items new since you last
 * opened stay highlighted for that view.
 */
export function Notifications({ items }: { items: NotifItem[] }) {
  const [open, setOpen] = useState(false);
  const [seen, setSeen] = useState<string[]>(() => load<string[]>(SEEN_KEY, []));
  const [snapshot, setSnapshot] = useState<Set<string>>(new Set());
  const unread = unreadCount(items, seen);

  const openPanel = () => {
    setSnapshot(new Set(seen)); // remember what was unread so we can highlight it this view
    if (items.length) {
      const next = [...new Set([...seen, ...items.map((i) => i.id)])].slice(-500);
      setSeen(next);
      save(SEEN_KEY, next);
    }
    setOpen(true);
  };

  return (
    <div className="notif">
      <button
        className="btn ghost icon notif-btn"
        aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'}
        title="Notifications"
        onClick={() => (open ? setOpen(false) : openPanel())}
      >
        <IconBell size={20} />
        {unread > 0 && <span className="notif-badge">{unread > 9 ? '9+' : unread}</span>}
      </button>
      {open &&
        createPortal(
          <>
            <div className="notif-scrim" onClick={() => setOpen(false)} aria-hidden />
            <div className="notif-panel" role="dialog" aria-label="Notifications">
              <div className="notif-head">
                <strong>Notifications</strong>
                <button className="btn ghost icon" aria-label="Close" onClick={() => setOpen(false)}>
                  ×
                </button>
              </div>
              {items.length === 0 ? (
                <p className="small muted notif-empty">You're all caught up.</p>
              ) : (
                <ul className="notif-list">
                  {items.map((i) => (
                    <li key={i.id} className={`notif-item${snapshot.has(i.id) ? '' : ' unread'}`}>
                      <span className="notif-ic" aria-hidden>
                        {i.icon}
                      </span>
                      <div className="notif-text">
                        <div className="notif-title">{i.title}</div>
                        <div className="small muted">{i.body}</div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </>,
          document.body,
        )}
    </div>
  );
}
