export function SkillSuiteVideoSection() {
  return (
    <section lang="de" aria-labelledby="skill-suite-video-title" className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <div className="grid items-center gap-8 rounded-3xl border border-slate-700 bg-slate-950 p-5 sm:p-8 md:grid-cols-[minmax(0,1fr)_minmax(240px,340px)]">
        <div>
          <p className="text-sm font-semibold text-amber-300">🤖 Neu für KI-Builder</p>
          <h2 id="skill-suite-video-title" className="mt-2 text-2xl font-bold text-white sm:text-3xl">
            CAPITAL-AI Agent Skill Suite
          </h2>
          <p className="mt-3 max-w-2xl text-base leading-7 text-slate-300">
            KI-Agenten ohne Regeln? Chaos ist kein Workflow. 30 Governance-first Workflows
            helfen dir zu prüfen ✅, freizugeben 🔐 und Entscheidungen zu belegen 📌 –
            ohne Security-Gate-Ausnahmen.
          </p>
          <p className="mt-4 text-lg font-semibold text-amber-200">19 € einmalig auf Gumroad</p>
          <div className="mt-6 flex flex-wrap gap-4">
            <a
              href="https://kulessa.gumroad.com/l/xehmrz"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center rounded-xl bg-amber-300 px-5 py-3 font-semibold text-slate-950 hover:bg-amber-200 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-amber-300"
            >
              Skill Suite kaufen – 19 €
            </a>
            <a
              href="https://www.producthunt.com/products/capital-ai-agent-skill-suite?launch=capital-ai-agent-skill-suite"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center rounded-xl border border-slate-600 px-5 py-3 font-semibold text-white hover:border-amber-300 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-amber-300"
            >
              Auf Product Hunt ansehen 🚀
            </a>
          </div>
          <p className="mt-4 text-sm leading-6 text-slate-400">
            Mehr verstehen statt raten: <a href="https://capital-ai.online" className="text-amber-200 underline underline-offset-4">capital-ai.online</a>.
            Keine Anlageberatung, nur bessere Workflows. Video: KI-generierter Inhalt.
          </p>
        </div>
        <video
          className="mx-auto aspect-[9/16] w-full max-w-[340px] rounded-2xl border border-slate-700 bg-black object-cover"
          src="/assets/capital-ai-skill-suite-video.mp4"
          poster="/assets/capital-ai-skill-suite-cover.jpg"
          controls
          preload="metadata"
          playsInline
          aria-label="Werbevideo zur CAPITAL-AI Agent Skill Suite, 24 Sekunden, KI-generierter Inhalt"
        />
      </div>
    </section>
  );
}
