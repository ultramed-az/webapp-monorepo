import type { MetadataRoute } from 'next';
import { getSiteUrl } from '@/lib/seo';

export const dynamic = 'force-dynamic';

export default function robots(): MetadataRoute.Robots {
    const siteUrl = getSiteUrl();
    return {
        rules: [
            {
                userAgent: '*',
                allow: '/',
                // Admin lives under /<locale>/admin; /health is an internal status page.
                disallow: ['/admin', '/*/admin', '/health', '/*/health'],
            },
        ],
        sitemap: `${siteUrl}/sitemap.xml`,
        host: siteUrl,
    };
}
