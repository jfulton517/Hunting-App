// Partner sharing: invite a hunting partner to one of your places with a code (or link). They
// see its stands, map marks and who's sitting where, and can add stands and marks there.
import { publicUrl } from './native';
import { supabase } from './data/store';

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O or 1/I

export function newInviteCode(len = 8): string {
  const bytes = new Uint8Array(len);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join('');
}

export function inviteLink(code: string): string {
  return `${publicUrl()}?join=${encodeURIComponent(code)}`;
}

/** The code from a pasted link or a typed code. */
export function parseInvite(text: string): string | null {
  const t = text.trim();
  const m = t.match(/[?&]join=([A-Za-z0-9]+)/);
  const code = (m ? m[1] : t).toUpperCase().replace(/[^A-Z0-9]/g, '');
  return code.length >= 6 && code.length <= 16 ? code : null;
}

function client() {
  const sb = supabase();
  if (!sb) throw new Error('Sharing needs an account.');
  return sb;
}

export async function createInvite(placeId: string): Promise<string> {
  const sb = client();
  for (let i = 0; i < 3; i++) {
    const code = newInviteCode();
    const { error } = await sb.from('place_invites').insert({ code, place_id: placeId });
    if (!error) return code;
    if (!/duplicate/i.test(error.message)) throw new Error(error.message);
  }
  throw new Error('Could not create an invite. Try again.');
}

export async function acceptInvite(code: string): Promise<string> {
  const { data, error } = await client().rpc('accept_place_invite', { p_code: code });
  if (error) throw new Error(/not valid|expired/i.test(error.message) ? 'That invite code is not valid or has expired. Ask for a new one.' : error.message);
  return String(data ?? 'the place');
}

export interface Member {
  user_id: string;
  email: string | null;
  created_at: string;
}

export async function listMembers(placeId: string): Promise<Member[]> {
  const { data, error } = await client().from('place_members').select('user_id, email, created_at').eq('place_id', placeId).order('created_at');
  if (error) throw new Error(error.message);
  return (data ?? []) as Member[];
}

export async function removeMember(placeId: string, userId: string): Promise<void> {
  const { error } = await client().from('place_members').delete().eq('place_id', placeId).eq('user_id', userId);
  if (error) throw new Error(error.message);
}

/** Stands a partner is sitting in right now (a hunt started in the last 18 hours and not ended). */
export function occupiedStands(partnerHunts: { stand_id: string | null; started_at: string; ended_at: string | null }[], now = Date.now()): Map<string, number> {
  const out = new Map<string, number>();
  for (const h of partnerHunts)
    if (h.stand_id && !h.ended_at && now - Date.parse(h.started_at) < 18 * 3600e3) out.set(h.stand_id, Date.parse(h.started_at));
  return out;
}
