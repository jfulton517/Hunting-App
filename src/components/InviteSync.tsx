import { useEffect, useMemo } from 'react';
import { useData } from '../lib/data/store';
import type { DayForecast } from '../lib/forecast';
import { inviteEvents, newShareToken } from '../lib/invites';
import { replaceInvites } from '../lib/inviteSync';
import type { Species } from '../lib/scoring';
import { load, save } from '../lib/storage';
import { useOnline } from '../lib/useOnline';

const SIG_KEY = 'invites:sig';

/**
 * Keeps this account's shared good-day invites up to date while the app is open, so the calendar
 * feed and the weekly email always reflect the latest forecast. Renders nothing.
 */
export function InviteSync({ days, species, placeName }: { days: DayForecast[]; species: Species; placeName: string }) {
  const { auth, settings, setSettings } = useData();
  const online = useOnline();
  const sharing = settings.inviteFeed || settings.inviteEmailWeekly;
  const active = auth === 'signed-in' && online && sharing;

  // Mint a sharing token the first time sharing is turned on.
  useEffect(() => {
    if (active && !settings.shareToken) setSettings({ ...settings, shareToken: newShareToken() });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, settings.shareToken]);

  const events = useMemo(() => (active ? inviteEvents(days, species, placeName) : []), [active, days, species, placeName]);

  useEffect(() => {
    if (auth !== 'signed-in' || !online) return;
    // When sharing is off, clear the published invites once.
    if (!sharing) {
      if (load<string | null>(SIG_KEY, null) !== null) {
        replaceInvites([], { placeName, species })
          .then(() => save(SIG_KEY, null))
          .catch(() => {});
      }
      return;
    }
    const sig = JSON.stringify(events.map((e) => [e.dayKey, e.startMs, e.endMs, e.score, e.title]));
    if (load<string | null>(SIG_KEY, null) === sig) return;
    replaceInvites(events, { placeName, species })
      .then(() => save(SIG_KEY, sig))
      .catch(() => {});
  }, [auth, online, sharing, events, placeName, species]);

  return null;
}
