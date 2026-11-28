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
    getDoctorForSeo,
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
    const doctor = await getDoctorForSeo(slug, locale);
    // Unknown record: the layout 404s; keep it out of the index either way.
    if (doctor === null) return { robots: { index: false, follow: false } };
    if (doctor === undefined) return detailFallbackMetadata(locale, `/doctors/${slug}`);

    const templates = seoCopy(locale).templates;
    const values = { name: doctor.name, specialty: doctor.specialty };
    return buildMetadata({
        locale,
        path: `/doctors/${doctor.slug}`,
        seoKey: `doctor:${doctor.id}`,
        fallbackTitle: fillTemplate(templates.doctorTitle, values),
        fallbackDescription: doctor.bio || fillTemplate(templates.doctorDescription, values),
        fallbackImage: doctor.image,
        type: 'profile',
    });
}

export default async function DoctorLayout({ children, params }: Props) {
    const { locale: rawLocale, slug } = await params;
    const locale = toSeoLocale(rawLocale);
    const doctor = await getDoctorForSeo(slug, locale);

    if (doctor === null) notFound();
    // API unreachable: let the client page handle loading/errors as before.
    if (doctor === undefined) return children;
    // Old id or previous slug: send search engines and visitors to the canonical URL.
    if (doctor.slug !== slug) permanentRedirect(`/${rawLocale}/doctors/${doctor.slug}`);

    const url = absoluteUrl(locale, `/doctors/${doctor.slug}`);
    const breadcrumbs = seoCopy(locale).breadcrumbs;

    return (
        <>
            <JsonLd
                data={[
                    {
                        '@context': 'https://schema.org',
                        '@type': 'Physician',
                        '@id': `${url}#physician`,
                        name: doctor.name,
                        url,
                        medicalSpecialty: doctor.specialty,
                        description: toMetaDescription(doctor.bio || doctor.profile, 300),
                        ...(doctor.image ? { image: doctor.image } : {}),
                        memberOf: { '@id': clinicId() },
                    },
                    buildBreadcrumbJsonLd([
                        { name: breadcrumbs.home, url: absoluteUrl(locale, '') },
                        { name: breadcrumbs.doctors, url: absoluteUrl(locale, '/doctors') },
                        { name: doctor.name, url },
                    ]),
                ]}
            />
            {children}
        </>
    );
}
