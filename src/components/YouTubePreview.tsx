import React, { useState } from 'react';

export function YouTubePreview({ youtubeId, title }: { youtubeId: string; title: string }) {
  const [consent, setConsent] = useState(false);
  if (!/^[\w-]{11}$/.test(youtubeId)) return null;
  return <div className="min-w-0">
    {consent ? <iframe className="aspect-video w-full rounded-xl bg-black" title={title}
      src={`https://www.youtube-nocookie.com/embed/${youtubeId}`} loading="lazy"
      referrerPolicy="strict-origin-when-cross-origin" allow="fullscreen; picture-in-picture" allowFullScreen />
      : <div className="space-y-3 rounded-xl border border-slate-700 bg-slate-950 p-4 text-sm text-slate-300">
        <p>Beim Laden verbindet sich dein Browser mit YouTube. Dabei wird deine IP-Adresse übermittelt.</p>
        <button type="button" onClick={() => setConsent(true)} className="min-h-11 rounded-lg bg-amber-400 px-4 py-2 font-semibold text-slate-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-200">YouTube-Video laden</button>
      </div>}
    <a href={`https://www.youtube.com/watch?v=${youtubeId}`} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex min-h-11 items-center text-sm text-amber-200 underline focus-visible:outline-2 focus-visible:outline-amber-200">Alternativ auf YouTube ansehen (externer Dienst)</a>
  </div>;
}
