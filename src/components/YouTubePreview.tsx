import React, { useId, useState } from 'react';

export function YouTubePreview({ youtubeId, title }: { youtubeId: string; title: string }) {
  const [playing, setPlaying] = useState(false);
  const disclosure = useId();
  if (!/^[\w-]{11}$/.test(youtubeId)) return null;
  return <div className="min-w-0">
    {playing ? <iframe className="aspect-video min-h-[200px] w-full rounded-xl bg-black" title={title}
      src={`https://www.youtube-nocookie.com/embed/${youtubeId}?autoplay=1&playsinline=1`}
      referrerPolicy="strict-origin-when-cross-origin" allow="autoplay; fullscreen; picture-in-picture" allowFullScreen />
      : <div className="flex aspect-video min-h-[200px] flex-col items-center justify-center gap-3 rounded-xl border border-slate-700 bg-slate-950 p-4 text-center text-sm text-slate-300">
        <button type="button" onClick={() => setPlaying(true)} aria-label={`Video abspielen: ${title}`} aria-describedby={disclosure} className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-amber-400 px-4 py-2 font-semibold text-slate-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-200">
          <span aria-hidden="true">▶</span> Video abspielen
        </button>
        <p id={disclosure}>Erst mit Play verbindet sich dein Browser mit YouTube und übermittelt deine IP-Adresse.</p>
      </div>}
    <a href={`https://www.youtube.com/watch?v=${youtubeId}`} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex min-h-11 items-center text-sm text-amber-200 underline focus-visible:outline-2 focus-visible:outline-amber-200">Alternativ auf YouTube ansehen (externer Dienst)</a>
  </div>;
}
