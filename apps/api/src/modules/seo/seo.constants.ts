import type { SlugEntityType } from '../../common/seo/slug.util';

/** Public static pages that get their own SEO entry. `path` is appended after `/<locale>`. */
export const STATIC_SEO_PAGES = [
  { name: 'home', path: '', label: 'Ana səhifə' },
  { name: 'about', path: '/about', label: 'Haqqımızda' },
  { name: 'services', path: '/services', label: 'Xidmətlər' },
  { name: 'doctors', path: '/doctors', label: 'Həkimlər' },
  { name: 'blog', path: '/blog', label: 'Check up / Bloq' },
  { name: 'testimonials', path: '/testimonials', label: 'Rəylər' },
  { name: 'faq', path: '/faq', label: 'Sual-Cavab' },
  { name: 'contact', path: '/contact', label: 'Əlaqə' },
  { name: 'privacy-policy', path: '/privacy-policy', label: 'Məxfilik siyasəti' },
  { name: 'terms-of-service', path: '/terms-of-service', label: 'İstifadə şərtləri' },
] as const;

export const ENTITY_SEO_TYPES: SlugEntityType[] = ['doctor', 'service', 'blog'];

export const ENTITY_PATH_PREFIX: Record<SlugEntityType, string> = {
  doctor: '/doctors',
  service: '/services',
  blog: '/blog',
};

// Hard limits; the admin UI separately shows Google's recommended lengths (title ≈ 60, description ≈ 160).
export const SEO_LIMITS = {
  metaTitle: 70,
  metaDescription: 200,
  siteName: 60,
  defaultDescription: 200,
  verification: 120,
  socialProfiles: 10,
} as const;

export type SeoKey =
  | { kind: 'page'; name: string }
  | { kind: 'entity'; type: SlugEntityType; id: string };

export function parseSeoKey(raw: string): SeoKey | null {
  const [prefix, ...rest] = raw.split(':');
  const value = rest.join(':');
  if (!value) return null;
  if (prefix === 'page') {
    return STATIC_SEO_PAGES.some((page) => page.name === value) ? { kind: 'page', name: value } : null;
  }
  if ((ENTITY_SEO_TYPES as string[]).includes(prefix)) {
    return { kind: 'entity', type: prefix as SlugEntityType, id: value };
  }
  return null;
}
