import { resolveWebsiteContentBackground } from '../data/websiteBackgroundTemplates';

export function WebsiteContentBackdrop({ templateId }: { templateId?: unknown }) {
  const template = resolveWebsiteContentBackground(templateId);
  if (!template) return null;
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 select-none overflow-hidden rounded-[inherit]">
      <img src={template.imagePath} alt="" className="h-full w-full object-cover object-[72%_center]" loading="lazy"
        decoding="async" data-website-background={template.id} />
      <div className="absolute inset-0 bg-slate-950/85" />
    </div>
  );
}
