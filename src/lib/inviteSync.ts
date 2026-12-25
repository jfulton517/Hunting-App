// Supabase reads/writes for automatic hunt invites. Kept out of invites.ts so that module stays
// pure and testable (this one touches the network and never runs in unit tests).
import { supabase } from './data/store';
import type { InviteEvent, RsvpRow } from './invites';

/** Replace this user's stored good-day invites with the current set (feed + weekly email read these). */
export async function replaceInvites(events: InviteEvent[], meta: { placeName: string; species: string }): Promise<void> {
  const sb = supabase();
  if (!sb) return;
  // RLS scopes every row to this user, so this clears only their own invites.
  await sb.from('hunt_invites').delete().not('day_key', 'is', null);
  if (!events.length) return;
  const rows = events.map((e) => ({
    day_key: e.dayKey,
    place_name: meta.placeName,
    species: meta.species,
    title: e.title,
    location: e.location,
    start_ms: e.startMs,
    end_ms: e.endMs,
    score: e.score,
    updated_at: new Date().toISOString(),
  }));
  const { error } = await sb.from('hunt_invites').upsert(rows, { onConflict: 'user_id,day_key', ignoreDuplicates: false });
  if (error) throw new Error(error.message);
}

/** The most recent partner RSVPs (for the notification bell). */
export async function fetchRsvps(limit = 20): Promise<RsvpRow[]> {
  const sb = supabase();
  if (!sb) return [];
  const { data } = await sb.from('invite_rsvps').select('id, responder, label, created_at').order('created_at', { ascending: false }).limit(limit);
  return (data as RsvpRow[] | null) ?? [];
}
