// Test-only pure browser evidence contract. No runtime, process or network imports.
function requireCondition(condition, message = 'Hero evidence mismatch') {
  if (!condition) throw new Error(message);
}
function requireMatch(value, pattern, message = 'Hero structure mismatch') {
  requireCondition(pattern.test(value), message);
}
export const languages = {
  de: ['Finanzmärkte verstehen.', 'Daten nachvollziehbar einordnen.'],
  en: ['Understand financial markets.', 'Make sense of data.'],
  it: ['Comprendi i mercati finanziari.', 'Interpreta i dati con chiarezza.'],
  fr: ['Comprendre les marchés financiers.', 'Interpréter les données avec clarté.'],
  pt: ['Compreenda os mercados financeiros.', 'Interprete os dados com clareza.'],
  es: ['Comprende los mercados financieros.', 'Interpreta los datos con claridad.'],
};
export function assertLocalizedHero(html, lang) {
  requireCondition(Object.hasOwn(languages, lang), 'unknown locale');
  const [headline, subheading] = languages[lang];
  requireMatch(html,new RegExp(`<html[^>]+lang="${lang}"`));
  requireCondition(html.includes('id="header-language-switcher"'),lang+' language selector absent');
  const hero = html.match(/<section[^>]*class="[^"]*capital-ai-hero[\s\S]*?<\/section>/)?.[0] || '';
  requireCondition(hero.includes('id="public-hero-title"') && hero.includes(headline) && hero.includes(subheading),
    lang+' translated hero absent, hydration may have failed');
  // Both stable CTA IDs must still point to the intended public routes.
  requireMatch(hero, /<a\b[^>]*\bid="hero-open-learning-link"[^>]*\bhref="\/learning"/);
  requireMatch(hero, /<a\b[^>]*\bid="hero-start-analysis-btn"[^>]*\bhref="\/marketscreener"/);
  // The source HTML intentionally contains a hidden fallback even after successful React hydration.
  // A visible fallback, not the mere presence of its text, signals bootstrap failure.
  const fallback = html.match(/<main\b[^>]*\bid="capital-ai-bootstrap-fallback"[^>]*>/i)?.[0];
  if (fallback) requireMatch(fallback, /\bhidden(?:\s|=|>)/i, lang+' bootstrap fallback became visible');
}
