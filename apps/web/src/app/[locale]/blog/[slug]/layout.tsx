import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { notFound, permanentRedirect } from 'next/navigation';
import JsonLd from '@/components/seo/JsonLd';
import {
    absoluteUrl,
    buildBreadcrumbJsonLd,
    buildMetadata,
    clinicId,
    detailFallbackMetadata,
    getBlogPostForSeo,
    seoCopy,
    toMetaDescription,
    toSeoLocale,
} from '@/lib/seo';

type Props = {
    children: ReactNode;
    params: Promise<{ locale: string; slug: string }>;
};

export async function generateMetadata({ params }: Omit<Props, 'children'>): Promise<Metadata> {
    const { locale: rawLocale, slug } = await params;
    const locale = toSeoLocale(rawLocale);
    const post = await getBlogPostForSeo(slug, locale);
    // Unknown record: the layout 404s; keep it out of the index either way.
    if (post === null) return { robots: { index: false, follow: false } };
    if (post === undefined) return detailFallbackMetadata(locale, `/blog/${slug}`);

    return buildMetadata({
        locale,
        path: `/blog/${post.slug}`,
        seoKey: `blog:${post.id}`,
        fallbackTitle: post.title,
        fallbackDescription: post.excerpt || post.content,
        fallbackImage: post.image,
        type: 'article',
        publishedTime: post.date,
    });
}

export default async function BlogPostLayout({ children, params }: Props) {
    const { locale: rawLocale, slug } = await params;
    const locale = toSeoLocale(rawLocale);
    const post = await getBlogPostForSeo(slug, locale);

    if (post === null) notFound();
    if (post === undefined) return children;
    if (post.slug !== slug) permanentRedirect(`/${rawLocale}/blog/${post.slug}`);

    const url = absoluteUrl(locale, `/blog/${post.slug}`);
    const breadcrumbs = seoCopy(locale).breadcrumbs;

    return (
        <>
            <JsonLd
                data={[
                    {
                        '@context': 'https://schema.org',
                        '@type': 'BlogPosting',
                        '@id': `${url}#article`,
                        headline: post.title,
                        description: toMetaDescription(post.excerpt || post.content, 300),
                        url,
                        mainEntityOfPage: url,
                        datePublished: post.date,
                        inLanguage: locale,
                        ...(post.image ? { image: post.image } : {}),
                        author: { '@type': 'Organization', name: post.author || 'Ultramed' },
                        publisher: { '@id': clinicId() },
                    },
                    buildBreadcrumbJsonLd([
                        { name: breadcrumbs.home, url: absoluteUrl(locale, '') },
                        { name: breadcrumbs.blog, url: absoluteUrl(locale, '/blog') },
                        { name: post.title, url },
                    ]),
                ]}
            />
            {children}
        </>
    );
}
