import React, { useId, useState } from 'react';

export function YouTubePreview({ youtubeId, title, cover }: { youtubeId: string; title: string; cover?: { src: string; width: number; height: number } }) {
  const [playing, setPlaying] = useState(false);
  const disclosure = useId();
  if (!/^[\w-]{11}$/.test(youtubeId)) return null;
  return <div className="min-w-0">
    {playing ? <iframe className="aspect-video min-h-[200px] w-full rounded-xl bg-black" title={title}
      src={`https://www.youtube-nocookie.com/embed/${youtubeId}?autoplay=1&playsinline=1`}
      referrerPolicy="strict-origin-when-cross-origin" allow="autoplay; fullscreen; picture-in-picture" allowFullScreen />
      : <div>
        <button type="button" onClick={() => setPlaying(true)} aria-label={`Video abspielen: ${title}`} aria-describedby={disclosure} className="relative flex aspect-video min-h-[200px] w-full items-center justify-center overflow-hidden rounded-xl border border-slate-700 bg-slate-950 p-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-200">
          {cover && <img src={cover.src} width={cover.width} height={cover.height} alt="" decoding="async" className="pointer-events-none absolute inset-0 h-full w-full object-contain" />}
          <span className={`relative inline-flex min-h-11 items-center gap-2 rounded-lg bg-amber-400 px-4 py-2 font-semibold text-slate-950 shadow-lg ${cover ? 'ml-auto mt-auto' : ''}`}>
            <span aria-hidden="true">▶</span> Video abspielen
          </span>
        </button>
        <p id={disclosure} className="mt-2 text-sm text-slate-300">Erst mit Play verbindet sich dein Browser mit YouTube und übermittelt deine IP-Adresse.</p>
      </div>}
    <a href={`https://www.youtube.com/watch?v=${youtubeId}`} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex min-h-11 items-center text-sm text-amber-200 underline focus-visible:outline-2 focus-visible:outline-amber-200">Alternativ auf YouTube ansehen (externer Dienst)</a>
  </div>;
}
