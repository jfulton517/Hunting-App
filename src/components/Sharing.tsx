import { useEffect, useState } from 'react';
import { useData } from '../lib/data/store';
import type { SavedPlace } from '../lib/data/types';
import { acceptInvite, createInvite, inviteLink, listMembers, parseInvite, removeMember, type Member } from '../lib/sharing';

/** Owner's panel: invite partners to a place and see or remove who has access. */
export function SharePanel({ place, onClose }: { place: SavedPlace; onClose: () => void }) {
  const [code, setCode] = useState<string | null>(null);
  const [members, setMembers] = useState<Member[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const refresh = () => listMembers(place.id).then(setMembers, (e) => setErr(e.message));
  useEffect(() => {
    refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [place.id]);
  const link = code ? inviteLink(code) : null;

  return (
    <div className="card share-panel">
      <div className="section-head">
        <h3>Share {place.name}</h3>
        <button className="btn small ghost" onClick={onClose}>
          Close
        </button>
      </div>
      <p className="small muted">
        Partners see this place's stands and blinds, map marks (scrapes, roosts, blood trails) and who is sitting where, and can add stands and marks. Your trail-cam photos, bucks and settings stay private.
      </p>
      {!code ? (
        <button
          className="btn primary"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            setErr(null);
            try {
              setCode(await createInvite(place.id));
            } catch (e) {
              setErr((e as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy ? 'Creating…' : '+ Invite a partner'}
        </button>
      ) : (
        <div className="invite">
          <div className="invite-code">{code}</div>
          <p className="small muted">Send this code or link. It works for 14 days; each partner signs in to HuntCoach and enters it once.</p>
          <div className="row wrap">
            {'share' in navigator && (
              <button className="btn small primary" onClick={() => navigator.share({ title: 'Join my hunting spot on HuntCoach', text: `Join ${place.name} on HuntCoach with code ${code}`, url: link! }).catch(() => {})}>
                Share link
              </button>
            )}
            <button
              className="btn small"
              onClick={async () => {
                await navigator.clipboard?.writeText(`Join ${place.name} on HuntCoach: ${link} (code ${code})`).catch(() => {});
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
              }}
            >
              {copied ? 'Copied ✓' : 'Copy link'}
            </button>
          </div>
        </div>
      )}
      {err && <p className="small error">{err}</p>}
      <h4>Partners</h4>
      {members == null ? (
        <p className="small muted">Loading…</p>
      ) : members.length === 0 ? (
        <p className="small muted">No partners yet.</p>
      ) : (
        members.map((m) => (
          <div key={m.user_id} className="list-row">
            <span className="small">{m.email ?? 'Partner'}</span>
            <button
              className="btn small ghost danger"
              onClick={async () => {
                if (!confirm(`Remove ${m.email ?? 'this partner'} from ${place.name}?`)) return;
                await removeMember(place.id, m.user_id).catch((e) => setErr(e.message));
                refresh();
              }}
            >
              Remove
            </button>
          </div>
        ))
      )}
    </div>
  );
}

/** Join a partner's place with an invite code or link. */
export function JoinPlace() {
  const { auth } = useData();
  const [text, setText] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (auth !== 'signed-in') return <p className="small muted">Sign in to join a partner's hunting place.</p>;
  return (
    <form
      className="join-place"
      onSubmit={async (e) => {
        e.preventDefault();
        const code = parseInvite(text);
        if (!code) return setMsg('Enter the 8-letter code or paste the link.');
        setBusy(true);
        setMsg(null);
        try {
          const name = await acceptInvite(code);
          sessionStorage.setItem('huntcoach:joined', name);
          location.replace(location.pathname);
        } catch (err) {
          setMsg((err as Error).message);
          setBusy(false);
        }
      }}
    >
      <span className="small">Join a partner's place</span>
      <div className="row">
        <input className="input" placeholder="Invite code or link" value={text} onChange={(e) => setText(e.target.value)} autoCapitalize="characters" />
        <button className="btn" disabled={busy}>
          {busy ? 'Joining…' : 'Join'}
        </button>
      </div>
      {msg && <p className="small error">{msg}</p>}
    </form>
  );
}
