import type { MetadataRoute } from 'next';
import { SEO_LOCALES, getSiteUrl } from '@/lib/seo';

// Built per request so new doctors/services/posts and SEO "noindex" changes show up immediately.
export const dynamic = 'force-dynamic';

type SitemapData = {
    pages: string[];
    doctors: { slug: string; updatedAt: string }[];
    services: { slug: string; updatedAt: string }[];
    blog: { slug: string; updatedAt: string }[];
};

// Used when the API is unreachable, so search engines still get the core pages.
const FALLBACK_PAGES = ['', '/about', '/services', '/doctors', '/blog', '/testimonials', '/faq', '/contact', '/privacy-policy', '/terms-of-service'];

async function loadSitemapData(): Promise<SitemapData | null> {
    const apiUrl = (process.env.API_INTERNAL_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5555').replace(/\/$/, '');
    try {
        const response = await fetch(`${apiUrl}/seo/sitemap`, { cache: 'no-store', signal: AbortSignal.timeout(5000) });
        return response.ok ? ((await response.json()) as SitemapData) : null;
    } catch {
        return null;
    }
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
    const siteUrl = getSiteUrl();
    const data = await loadSitemapData();

    // One entry per locale, each listing every language version (hreflang) of the same page.
    const entry = (
        path: string,
        options: { lastModified?: string; changeFrequency: 'daily' | 'weekly' | 'monthly'; priority: number },
    ): MetadataRoute.Sitemap =>
        SEO_LOCALES.map((locale) => ({
            url: `${siteUrl}/${locale}${path}`,
            lastModified: options.lastModified ? new Date(options.lastModified) : new Date(),
            changeFrequency: options.changeFrequency,
            priority: options.priority,
            alternates: {
                languages: Object.fromEntries(SEO_LOCALES.map((l) => [l, `${siteUrl}/${l}${path}`])),
            },
        }));

    const pages = data?.pages ?? FALLBACK_PAGES;
    const legal = new Set(['/privacy-policy', '/terms-of-service']);

    return [
        ...pages.flatMap((path) =>
            entry(path, {
                changeFrequency: path === '' ? 'daily' : legal.has(path) ? 'monthly' : 'weekly',
                priority: path === '' ? 1 : legal.has(path) ? 0.3 : 0.8,
            }),
        ),
        ...(data?.services ?? []).flatMap((item) =>
            entry(`/services/${item.slug}`, { lastModified: item.updatedAt, changeFrequency: 'monthly', priority: 0.8 }),
        ),
        ...(data?.doctors ?? []).flatMap((item) =>
            entry(`/doctors/${item.slug}`, { lastModified: item.updatedAt, changeFrequency: 'monthly', priority: 0.7 }),
        ),
        ...(data?.blog ?? []).flatMap((item) =>
            entry(`/blog/${item.slug}`, { lastModified: item.updatedAt, changeFrequency: 'monthly', priority: 0.6 }),
        ),
    ];
}
