import type { Metadata } from 'next';
import { NextIntlClientProvider } from 'next-intl';
import { getMessages } from 'next-intl/server';
import { Inter } from 'next/font/google';
import '../globals.css';
import { routing } from '@/i18n/routing';
import RouteFrame from '@/components/layout/RouteFrame';
import JsonLd from '@/components/seo/JsonLd';
import {
    buildClinicJsonLd,
    getContactForSeo,
    getSeoSettings,
    getSiteUrl,
    seoCopy,
    siteNameFor,
    toSeoLocale,
    type SeoLocale,
} from '@/lib/seo';
import { Suspense } from 'react';

const inter = Inter({ subsets: ['latin'] });

export async function generateMetadata({
    params,
}: {
    params: Promise<{ locale: string }>;
}): Promise<Metadata> {
    const locale = toSeoLocale((await params).locale);
    const settings = await getSeoSettings(locale);
    const siteName = siteNameFor(locale, settings);

    // Page-specific title/description/canonical/hreflang come from each route's own metadata
    // (lib/seo.ts). Only site-wide values live here, so no page can inherit another page's canonical.
    return {
        metadataBase: new URL(getSiteUrl()),
        applicationName: siteName,
        title: { default: siteName, template: `%s | ${siteName}` },
        description: settings?.defaultDescription || seoCopy(locale).defaultDescription,
        icons: {
            icon: '/favicon.ico',
            shortcut: '/favicon.ico',
            apple: '/favicon.ico',
        },
        verification: {
            ...(settings?.googleVerification ? { google: settings.googleVerification } : {}),
            ...(settings?.yandexVerification ? { yandex: settings.yandexVerification } : {}),
        },
    };
}

async function ClinicJsonLd({ locale }: { locale: SeoLocale }) {
    const [settings, contact] = await Promise.all([getSeoSettings(locale), getContactForSeo(locale)]);
    return <JsonLd data={buildClinicJsonLd(locale, settings, contact)} />;
}

export function generateStaticParams() {
    return routing.locales.map((locale) => ({ locale }));
}

export default async function LocaleLayout({
    children,
    params
}: {
    children: React.ReactNode;
    params: Promise<{ locale: string }>;
}) {
    const { locale } = await params;
    const messages = await getMessages();

    return (
        <html lang={locale}>
            <body className={inter.className}>
                {/* Streams in after the shell so the API never delays first byte on any route. */}
                <Suspense fallback={null}>
                    <ClinicJsonLd locale={toSeoLocale(locale)} />
                </Suspense>
                <NextIntlClientProvider messages={messages}>
                    <RouteFrame>{children}</RouteFrame>
                </NextIntlClientProvider>
            </body>
        </html>
    );
}
