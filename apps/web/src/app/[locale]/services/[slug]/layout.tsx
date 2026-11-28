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
    fillTemplate,
    getServiceForSeo,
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
    const service = await getServiceForSeo(slug, locale);
    // Unknown record: the layout 404s; keep it out of the index either way.
    if (service === null) return { robots: { index: false, follow: false } };
    if (service === undefined) return detailFallbackMetadata(locale, `/services/${slug}`);

    return buildMetadata({
        locale,
        path: `/services/${service.slug}`,
        seoKey: `service:${service.id}`,
        fallbackTitle: service.title,
        fallbackDescription:
            service.summary || fillTemplate(seoCopy(locale).templates.serviceDescription, { title: service.title }),
        fallbackImage: service.image,
    });
}

export default async function ServiceLayout({ children, params }: Props) {
    const { locale: rawLocale, slug } = await params;
    const locale = toSeoLocale(rawLocale);
    const service = await getServiceForSeo(slug, locale);

    if (service === null) notFound();
    if (service === undefined) return children;
    if (service.slug !== slug) permanentRedirect(`/${rawLocale}/services/${service.slug}`);

    const url = absoluteUrl(locale, `/services/${service.slug}`);
    const breadcrumbs = seoCopy(locale).breadcrumbs;

    return (
        <>
            <JsonLd
                data={[
                    {
                        '@context': 'https://schema.org',
                        '@type': 'MedicalWebPage',
                        '@id': `${url}#page`,
                        url,
                        name: service.title,
                        description: toMetaDescription(service.summary || service.content, 300),
                        inLanguage: locale,
                        ...(service.image ? { image: service.image } : {}),
                        about: {
                            '@type': 'MedicalSpecialty',
                            name: service.title,
                        },
                        publisher: { '@id': clinicId() },
                    },
                    {
                        '@context': 'https://schema.org',
                        '@type': 'Service',
                        name: service.title,
                        description: toMetaDescription(service.summary || service.content, 300),
                        url,
                        serviceType: service.title,
                        provider: { '@id': clinicId() },
                    },
                    buildBreadcrumbJsonLd([
                        { name: breadcrumbs.home, url: absoluteUrl(locale, '') },
                        { name: breadcrumbs.services, url: absoluteUrl(locale, '/services') },
                        { name: service.title, url },
                    ]),
                ]}
            />
            {children}
        </>
    );
}
