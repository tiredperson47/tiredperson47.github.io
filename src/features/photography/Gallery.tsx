import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, X } from 'lucide-react';
import './gallery.css';

export interface Photo {
  id: number;
  title: string;
  thumbnail: string;
  detail: string;
  camera: string;
  settings: string;
  description: string;
  tags: string[];
  width: number;
  height: number;
  rating: number;
}

function PhotoStage({ photo }: { photo: Photo }) {
  const [detailLoaded, setDetailLoaded] = useState(false);
  return (
    <div className="lightbox-stage">
      <img src={photo.thumbnail} width={photo.width} height={photo.height} alt={photo.title} />
      {photo.detail !== photo.thumbnail && <img
        className="lightbox-detail-image"
        data-loaded={detailLoaded}
        src={photo.detail}
        width={photo.width}
        height={photo.height}
        alt=""
        onLoad={() => setDetailLoaded(true)}
      />}
    </div>
  );
}

export default function Gallery({ photos }: { photos: Photo[] }) {
  const tags = [...new Set(photos.flatMap((photo) => photo.tags))].sort();
  const [tag, setTag] = useState('');
  const [rating, setRating] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const prefetched = useRef(new Set<string>());
  const visible = photos.filter((photo) => (!tag || photo.tags.includes(tag)) && (!rating || photo.rating === rating));
  const index = visible.findIndex((photo) => photo.id === selected);
  const current = visible[index];

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const requested = params.get('tag');
    const requestedRating = Number(params.get('rating'));
    if (requested && photos.some((photo) => photo.tags.includes(requested))) setTag(requested);
    if (Number.isInteger(requestedRating) && requestedRating >= 1 && requestedRating <= 5) setRating(requestedRating);
  }, [photos]);

  useEffect(() => {
    if (selected !== null && dialog.current && !dialog.current.open) dialog.current.showModal();
  }, [selected]);

  function filter(nextTag: string, nextRating: number) {
    setTag(nextTag);
    setRating(nextRating);
    const url = new URL(location.href);
    if (nextTag) url.searchParams.set('tag', nextTag);
    else url.searchParams.delete('tag');
    if (nextRating) url.searchParams.set('rating', String(nextRating));
    else url.searchParams.delete('rating');
    history.replaceState(history.state, '', url);
  }

  function preloadDetail(photo: Photo) {
    if (photo.thumbnail === photo.detail || prefetched.current.has(photo.detail)) return;
    prefetched.current.add(photo.detail);
    const image = new Image();
    image.fetchPriority = 'low';
    image.onerror = () => { prefetched.current.delete(photo.detail); };
    image.src = photo.detail;
  }

  function previousOrNext(step: number) {
    const next = (index + step + visible.length) % visible.length;
    setSelected(visible[next].id);
  }

  return <>
    <div className="row between">
      <div className="row tags" role="group" aria-label="Filter photographs by topic">
        <button type="button" className="tag" aria-pressed={!tag} onClick={() => filter('', rating)}>All</button>
        {tags.map((value) => <button key={value} type="button" className="tag" aria-pressed={value === tag}
          onClick={() => filter(value, rating)}>{value}</button>)}
      </div>
      <select aria-label="Photo rating" value={rating} onChange={(event) => filter(tag, Number(event.target.value))}>
        <option value={0}>Any rating</option>
        {[5, 4, 3, 2, 1].map((value) => <option key={value} value={value}>{value} / 5</option>)}
      </select>
    </div>
    {!visible.length && <div className="card">
      <p role="status">No photographs match your filters.</p>
      <button type="button" onClick={() => filter('', 0)}>Clear filters</button>
    </div>}
    <div className="gallery">
      {visible.map((photo) => (
        <button key={photo.id} type="button" className="photo" aria-label={`View ${photo.title}`}
          onPointerEnter={(event) => { if (event.pointerType === 'mouse') preloadDetail(photo); }}
          onFocus={() => preloadDetail(photo)}
          onClick={(event) => { trigger.current = event.currentTarget; setSelected(photo.id); }}>
          <img src={photo.thumbnail} width={photo.width} height={photo.height} loading="lazy" decoding="async" alt="" />
          <span className="photo-title">{photo.title}</span>
          <span className="photo-tags mono">{photo.tags.join(' / ')}</span>
        </button>
      ))}
    </div>
    <dialog ref={dialog} className="lightbox" aria-labelledby="photo-title"
      onClose={() => { setSelected(null); trigger.current?.focus(); }}
      onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close(); }}
      onKeyDown={(event) => {
        if (event.key === 'ArrowLeft') { event.preventDefault(); previousOrNext(-1); }
        else if (event.key === 'ArrowRight') { event.preventDefault(); previousOrNext(1); }
      }}>
      {current && <div className="lightbox-layout">
        <PhotoStage photo={current} key={current.id} />
        <aside className="photo-inspector" aria-label="Photo details">
          <div className="row between photo-inspector-header">
            <h2 id="photo-title">{current.title}</h2>
            <button type="button" className="icon-button" onClick={() => dialog.current?.close()} aria-label="Close photograph">
              <X size={18} aria-hidden="true" />
            </button>
          </div>
          <div className="photo-inspector-body">
            {current.description && <p className="photo-description">{current.description}</p>}
            <dl className="photo-facts">
              {current.camera && current.camera !== 'N/A' && <div><dt>Camera</dt><dd>{current.camera}</dd></div>}
              {current.settings && current.settings !== 'N/A' && <div><dt>Settings</dt><dd>{current.settings}</dd></div>}
              <div>
                <dt>Rating</dt>
                <dd className="photo-rating">
                  <span className="photo-rating-bar" aria-hidden="true">
                    {[1, 2, 3, 4, 5].map((value) => <span key={value} data-filled={value <= current.rating} />)}
                  </span>
                  <span>{current.rating} / 5</span>
                </dd>
              </div>
              {current.tags.length > 0 && <div>
                <dt>Tags</dt>
                <dd className="row tags">{current.tags.map((value) => <span className="tag" key={value}>{value}</span>)}</dd>
              </div>}
            </dl>
          </div>
          {visible.length > 1 && <div className="photo-navigation" role="group" aria-label="Photo navigation">
            <button type="button" className="icon-button" aria-label="Previous photo" onClick={() => previousOrNext(-1)}>
              <ArrowLeft size={17} aria-hidden="true" />
            </button>
            <span className="mono card-meta" aria-live="polite">{index + 1} / {visible.length}</span>
            <button type="button" className="icon-button" aria-label="Next photo" onClick={() => previousOrNext(1)}>
              <ArrowRight size={17} aria-hidden="true" />
            </button>
          </div>}
        </aside>
      </div>}
    </dialog>
  </>;
}
