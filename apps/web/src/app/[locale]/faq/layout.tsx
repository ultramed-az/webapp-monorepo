import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import JsonLd from '@/components/seo/JsonLd';
import { buildStaticPageMetadata, getFaqsForSeo, toMetaDescription, toSeoLocale } from '@/lib/seo';

type Props = { children: ReactNode; params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Omit<Props, 'children'>): Promise<Metadata> {
    return buildStaticPageMetadata('faq', (await params).locale);
}

export default async function FaqLayout({ children, params }: Props) {
    const faqs = await getFaqsForSeo(toSeoLocale((await params).locale));

    return (
        <>
            {faqs && faqs.length > 0 ? (
                <JsonLd
                    data={{
                        '@context': 'https://schema.org',
                        '@type': 'FAQPage',
                        mainEntity: faqs.map((item) => ({
                            '@type': 'Question',
                            name: item.question,
                            acceptedAnswer: { '@type': 'Answer', text: toMetaDescription(item.answer, 1000) },
                        })),
                    }}
                />
            ) : null}
            {children}
        </>
    );
}
