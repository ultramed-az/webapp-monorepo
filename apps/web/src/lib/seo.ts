import { cache } from 'react';
import type { Metadata } from 'next';
import azMessages from '../../messages/az.json';
import enMessages from '../../messages/en.json';
import ruMessages from '../../messages/ru.json';
import type {
    BlogListItem,
    ContactInfoResponse,
    DoctorDetailItem,
    FaqItem,
    ServiceDetailItem,
    ServiceListItem,
} from './api';

/**
 * Server-side SEO helpers: metadata (title, description, canonical, hreflang, Open Graph, robots)
 * and schema.org JSON-LD. Admin overrides come from the API's SEO module; anything left empty
 * falls back to the copy in messages/<locale>.json (`Seo`) or to the page's own content.
 */

export type SeoLocale = 'az' | 'en' | 'ru';
export const SEO_LOCALES: SeoLocale[] = ['az', 'en', 'ru'];
const DEFAULT_LOCALE: SeoLocale = 'az';

export type StaticSeoPage =
    | 'home'
    | 'about'
    | 'services'
    | 'doctors'
    | 'blog'
    | 'testimonials'
    | 'faq'
    | 'contact'
    | 'privacy-policy'
    | 'terms-of-service';

export const STATIC_PAGE_PATHS: Record<StaticSeoPage, string> = {
    home: '',
    about: '/about',
    services: '/services',
    doctors: '/doctors',
    blog: '/blog',
    testimonials: '/testimonials',
    faq: '/faq',
    contact: '/contact',
    'privacy-policy': '/privacy-policy',
    'terms-of-service': '/terms-of-service',
};

const SEO_COPY = { az: azMessages.Seo, en: enMessages.Seo, ru: ruMessages.Seo };
const OG_LOCALES: Record<SeoLocale, string> = { az: 'az_AZ', en: 'en_US', ru: 'ru_RU' };
const FETCH_TIMEOUT_MS = 4000;

export function toSeoLocale(locale: string | undefined): SeoLocale {
    return locale === 'en' || locale === 'ru' ? locale : DEFAULT_LOCALE;
}

export function seoCopy(locale: string | undefined) {
    return SEO_COPY[toSeoLocale(locale)];
}

/** Public origin of the site, e.g. https://ultramed.az (runtime SITE_URL first so one image serves every env). */
export function getSiteUrl(): string {
    return (process.env.SITE_URL || process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3333').replace(/\/$/, '');
}

export function absoluteUrl(locale: SeoLocale, path: string): string {
    return `${getSiteUrl()}/${locale}${path}`;
}

function apiBaseUrl(): string {
    return (process.env.API_INTERNAL_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5555').replace(/\/$/, '');
}

type FetchOptions = {
    timeoutMs?: number;
    /** Seconds to reuse the response across requests; omit for always-fresh data. */
    revalidate?: number;
};

/** GET from the API; null on any failure so SEO never breaks page rendering. */
async function fetchJson<T>(path: string, options: FetchOptions = {}): Promise<T | null> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), options.timeoutMs ?? FETCH_TIMEOUT_MS);
    try {
        const response = await fetch(`${apiBaseUrl()}${path}`, {
            ...(options.revalidate ? { next: { revalidate: options.revalidate } } : { cache: 'no-store' as const }),
            signal: controller.signal,
        });
        if (!response.ok) return null;
        return (await response.json()) as T;
    } catch {
        return null;
    } finally {
        clearTimeout(timeout);
    }
}

/**
 * Like fetchJson but tells "not found" (null: the API answered `null`) apart from "request failed"
 * (undefined), so detail pages only 404 when the record really does not exist.
 */
async function fetchEntityJson<T>(path: string): Promise<T | null | undefined> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    try {
        const response = await fetch(`${apiBaseUrl()}${path}`, { cache: 'no-store', signal: controller.signal });
        if (response.status === 404) return null;
        if (!response.ok) return undefined;
        const text = await response.text();
        return text ? (JSON.parse(text) as T | null) : null;
    } catch {
        return undefined;
    } finally {
        clearTimeout(timeout);
    }
}

export type SeoSettings = {
    siteName: string | null;
    defaultDescription: string | null;
    defaultOgImageUrl: string | null;
    googleVerification: string | null;
    yandexVerification: string | null;
    socialProfiles: string[];
};

export type SeoEntry = {
    title: string | null;
    description: string | null;
    ogImageUrl: string | null;
    noindex: boolean;
};

const q = (value: string) => encodeURIComponent(value);

// Site-wide data is read on every page (root layout), so it is cached briefly and fails fast:
// a slow API must not hold up every route. Admin changes show up within a minute.
const SITE_WIDE_FETCH: FetchOptions = { timeoutMs: 2000, revalidate: 60 };

// React cache() dedupes these per request (generateMetadata + layout + page share one fetch).
export const getSeoSettings = cache((locale: SeoLocale) =>
    fetchJson<SeoSettings>(`/seo/settings?locale=${locale}`, SITE_WIDE_FETCH),
);
export const getSeoEntry = cache((key: string, locale: SeoLocale) =>
    fetchJson<SeoEntry>(`/seo/entry?key=${q(key)}&locale=${locale}`),
);
// Detail lookups: null = no such (published) record, undefined = API unreachable.
export const getDoctorForSeo = cache((slug: string, locale: SeoLocale) =>
    fetchEntityJson<DoctorDetailItem>(`/doctors/${q(slug)}?locale=${locale}`),
);
export const getServiceForSeo = cache((slug: string, locale: SeoLocale) =>
    fetchEntityJson<ServiceDetailItem>(`/services/${q(slug)}?locale=${locale}`),
);
export const getBlogPostForSeo = cache((slug: string, locale: SeoLocale) =>
    fetchEntityJson<BlogListItem>(`/blog/${q(slug)}?locale=${locale}`),
);
export const getServicesForSeo = cache((locale: SeoLocale) => fetchJson<ServiceListItem[]>(`/services?locale=${locale}`));
export const getContactForSeo = cache((locale: SeoLocale) =>
    fetchJson<ContactInfoResponse>(`/contact?locale=${locale}`, SITE_WIDE_FETCH),
);
export const getFaqsForSeo = cache((locale: SeoLocale) => fetchJson<FaqItem[]>(`/faq?locale=${locale}`));

export function siteNameFor(locale: SeoLocale, settings: SeoSettings | null): string {
    return settings?.siteName || seoCopy(locale).siteName;
}

/** Plain text, collapsed whitespace, cut on a word boundary for meta descriptions. */
export function toMetaDescription(text: string | null | undefined, max = 160): string {
    const plain = (text ?? '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
    if (plain.length <= max) return plain;
    const cut = plain.slice(0, max - 1);
    const lastSpace = cut.lastIndexOf(' ');
    return `${(lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut).replace(/[\s,.;:–—-]+$/, '')}…`;
}

export function fillTemplate(template: string, values: Record<string, string>): string {
    return template.replace(/\{(\w+)\}/g, (_, key: string) => values[key] ?? '');
}

type BuildMetadataOptions = {
    locale: SeoLocale;
    /** Path after /<locale>, e.g. "/doctors/eli-veliyev" ("" for the home page). */
    path: string;
    /** SEO entry key: "page:about", "doctor:<id>", ... */
    seoKey: string;
    /** Page title without the site name. */
    fallbackTitle: string;
    /** When true the fallback title is used as-is (no " | Site name" suffix). */
    fallbackTitleIsAbsolute?: boolean;
    fallbackDescription?: string | null;
    fallbackImage?: string | null;
    type?: 'website' | 'article' | 'profile';
    /** Extra Open Graph fields for articles. */
    publishedTime?: string;
};

export async function buildMetadata(options: BuildMetadataOptions): Promise<Metadata> {
    const { locale, path, seoKey } = options;
    const [settings, entry] = await Promise.all([getSeoSettings(locale), getSeoEntry(seoKey, locale)]);
    const siteName = siteNameFor(locale, settings);

    const customTitle = entry?.title?.trim();
    const title = customTitle
        ? customTitle
        : options.fallbackTitleIsAbsolute
          ? options.fallbackTitle
          : `${options.fallbackTitle} | ${siteName}`;
    const description = toMetaDescription(
        entry?.description || options.fallbackDescription || settings?.defaultDescription || seoCopy(locale).defaultDescription,
    );
    const image = entry?.ogImageUrl || options.fallbackImage || settings?.defaultOgImageUrl || `${getSiteUrl()}/logo.png`;
    const canonical = absoluteUrl(locale, path);

    return {
        title: { absolute: title },
        description,
        alternates: {
            canonical,
            languages: {
                ...Object.fromEntries(SEO_LOCALES.map((l) => [l, absoluteUrl(l, path)])),
                'x-default': absoluteUrl(DEFAULT_LOCALE, path),
            },
        },
        openGraph: {
            type: options.type === 'article' ? 'article' : options.type === 'profile' ? 'profile' : 'website',
            url: canonical,
            siteName,
            title,
            description,
            locale: OG_LOCALES[locale],
            alternateLocale: SEO_LOCALES.filter((l) => l !== locale).map((l) => OG_LOCALES[l]),
            images: [{ url: image, alt: title }],
            ...(options.publishedTime ? { publishedTime: options.publishedTime } : {}),
        },
        twitter: {
            card: 'summary_large_image',
            title,
            description,
            images: [image],
        },
        robots: entry?.noindex ? { index: false, follow: true } : { index: true, follow: true },
    };
}

/**
 * Detail page metadata when the API could not be reached. Without it the route would inherit its
 * list page's canonical (e.g. /doctors) and search engines could fold the detail URL into the list.
 */
export function detailFallbackMetadata(locale: SeoLocale, path: string): Metadata {
    const canonical = absoluteUrl(locale, path);
    return {
        alternates: {
            canonical,
            languages: {
                ...Object.fromEntries(SEO_LOCALES.map((l) => [l, absoluteUrl(l, path)])),
                'x-default': absoluteUrl(DEFAULT_LOCALE, path),
            },
        },
        openGraph: { url: canonical },
    };
}

/** Metadata for one of the fixed public pages. */
export async function buildStaticPageMetadata(page: StaticSeoPage, localeRaw: string): Promise<Metadata> {
    const locale = toSeoLocale(localeRaw);
    const copy = seoCopy(locale).pages[page];
    return buildMetadata({
        locale,
        path: STATIC_PAGE_PATHS[page],
        seoKey: `page:${page}`,
        fallbackTitle: copy.title,
        fallbackTitleIsAbsolute: page === 'home',
        fallbackDescription: copy.description,
    });
}

// ---------- JSON-LD ----------

export type JsonLdObject = Record<string, unknown>;

export function clinicId(): string {
    return `${getSiteUrl()}/#clinic`;
}

export function buildClinicJsonLd(
    locale: SeoLocale,
    settings: SeoSettings | null,
    contact: ContactInfoResponse | null,
): JsonLdObject {
    const phone = contact?.phones.find((item) => !item.value.includes('wa.me'))?.value;
    return {
        '@context': 'https://schema.org',
        '@type': 'MedicalClinic',
        '@id': clinicId(),
        name: siteNameFor(locale, settings),
        url: absoluteUrl(locale, ''),
        logo: `${getSiteUrl()}/logo.png`,
        image: settings?.defaultOgImageUrl || `${getSiteUrl()}/main_banner.png`,
        description: settings?.defaultDescription || seoCopy(locale).defaultDescription,
        ...(phone ? { telephone: phone } : {}),
        ...(contact?.emails[0]?.value ? { email: contact.emails[0].value } : {}),
        ...(contact?.address
            ? {
                  address: {
                      '@type': 'PostalAddress',
                      streetAddress: contact.address,
                      addressLocality: locale === 'az' ? 'Bakı' : locale === 'ru' ? 'Баку' : 'Baku',
                      addressCountry: 'AZ',
                  },
              }
            : {}),
        ...(contact?.map?.latitude && contact.map.longitude
            ? { geo: { '@type': 'GeoCoordinates', latitude: contact.map.latitude, longitude: contact.map.longitude } }
            : {}),
        ...(settings?.socialProfiles.length ? { sameAs: settings.socialProfiles } : {}),
    };
}

export function buildBreadcrumbJsonLd(items: { name: string; url: string }[]): JsonLdObject {
    return {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: items.map((item, index) => ({
            '@type': 'ListItem',
            position: index + 1,
            name: item.name,
            item: item.url,
        })),
    };
}

/** Serialises JSON-LD for a <script> tag; escapes "<" so content can never close the tag. */
export function serializeJsonLd(data: JsonLdObject | JsonLdObject[]): string {
    return JSON.stringify(data).replace(/</g, '\\u003c');
}
