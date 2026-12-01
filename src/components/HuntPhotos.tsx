// Pictures on a hunt log entry: the sit, the view from the stand, the deer or bird you took.
import { useRef, useState } from 'react';
import { useData } from '../lib/data/store';
import { newId } from '../lib/data/types';
import { shrinkImage } from '../lib/photos';
import { Lightbox, Photo } from './Photo';

/** Add, view and remove pictures. Uploads right away; the parent decides what to keep. */
export function HuntPhotoPicker({ paths, onAdd, onRemove }: { paths: string[]; onAdd: (added: string[]) => void; onRemove: (path: string) => void }) {
  const { repo } = useData();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  const addFiles = async (files: File[]) => {
    setError(null);
    const images = files.filter((f) => f.type.startsWith('image/') || /\.(jpe?g|png|heic|heif|webp)$/i.test(f.name));
    if (!images.length) return;
    setBusy(images.length);
    const added: string[] = [];
    try {
      for (const f of images) {
        const blob = await shrinkImage(f, 1600, 0.82);
        added.push(await repo.uploadPhoto(`hunt-${newId()}`, blob));
        setBusy((n) => n - 1);
      }
    } catch {
      setError(navigator.onLine ? "Couldn't save that picture. Try again." : 'No signal. Add pictures when you have service.');
    } finally {
      if (added.length) onAdd(added);
      setBusy(0);
    }
  };

  return (
    <div className="hunt-photos">
      <div className="hunt-photo-grid">
        {paths.map((p) => (
          <div key={p} className="hunt-photo">
            <Photo path={p} alt="Hunt picture" onClick={() => setOpen(p)} />
            <button type="button" className="hunt-photo-x" aria-label="Remove picture" onClick={() => onRemove(p)}>
              ×
            </button>
          </div>
        ))}
        {busy > 0 && <div className="hunt-photo adding small muted">Saving…</div>}
        <button type="button" className="hunt-photo add" onClick={() => input.current?.click()} disabled={busy > 0}>
          <span aria-hidden>＋</span>
          <span className="small">Add pictures</span>
        </button>
      </div>
      <input
        ref={input}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = '';
          void addFiles(files);
        }}
      />
      {error && <p className="small warn-text">{error}</p>}
      {open && <Lightbox path={open} onClose={() => setOpen(null)} caption={`Picture ${paths.indexOf(open) + 1} of ${paths.length}`} />}
    </div>
  );
}

/** A small row of thumbnails for the hunt log list. */
export function HuntPhotoStrip({ paths }: { paths: string[] }) {
  const [open, setOpen] = useState<string | null>(null);
  if (!paths.length) return null;
  const shown = paths.slice(0, 4);
  return (
    <div className="hunt-photo-strip">
      {shown.map((p, i) => (
        <button key={p} type="button" className="hunt-thumb" onClick={() => setOpen(p)} aria-label={`Open picture ${i + 1}`}>
          <Photo path={p} alt="Hunt picture" />
          {i === shown.length - 1 && paths.length > shown.length && <span className="hunt-thumb-more">+{paths.length - shown.length}</span>}
        </button>
      ))}
      {open && <Lightbox path={open} onClose={() => setOpen(null)} caption={`Picture ${paths.indexOf(open) + 1} of ${paths.length}`} />}
    </div>
  );
}
