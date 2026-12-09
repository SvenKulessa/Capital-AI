/** Public brand channels only; personal profiles are not company navigation.
 * Keep TikTok's supplied share URL intact; YouTube's share parameter is unnecessary.
 * Link-only integration: do not preload third-party widgets or tracking scripts.
 */
export const socialLinks = [
  { id: 'tiktok', label: 'TikTok', href: 'https://pro.tiktok.com/t/ZG9AvSuuWN7gg-3ymWr/' },
  { id: 'youtube', label: 'YouTube', href: 'https://youtube.com/@capital-ai.online' },
  { id: 'x', label: 'X', href: 'https://x.com/CapitalAIOnline' },
] as const;
