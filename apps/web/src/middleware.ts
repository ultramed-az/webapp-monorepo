import createMiddleware from 'next-intl/middleware';
import { NextRequest, NextResponse } from 'next/server';
import { routing } from './i18n/routing';
import { ADMIN_AUTH_COOKIE } from './lib/admin-api';

const intlMiddleware = createMiddleware(routing);
const LOCALE_COOKIE_NAME = 'NEXT_LOCALE';
const API_BASE_URL = (
    process.env.API_INTERNAL_URL ??
    process.env.NEXT_PUBLIC_API_URL ??
    'http://localhost:5555'
).replace(/\/$/, '');
const AUTH_CHECK_TIMEOUT_MS = 2500;
const SLUG_RESOLVE_TIMEOUT_MS = 1500;
const MISS_CACHE_TTL_MS = 30_000;
const MISS_CACHE_MAX_ENTRIES = 500;

// /<locale>/<section>/<segment> detail URLs whose segment may be an old id or old slug.
const DETAIL_ROUTE = /^\/(az|en|ru)\/(doctors|services|blog)\/([^/]+)\/?$/;
const SECTION_TYPE: Record<string, string> = { doctors: 'doctor', services: 'service', blog: 'blog' };
// Only unknown segments are cached (briefly, bounded): it blunts scanners requesting random URLs.
// Found slugs are never cached so an admin slug change takes effect at once, with a single 308.
const missCache = new Map<string, number>();

function rememberMiss(key: string): void {
    const now = Date.now();
    for (const [cachedKey, expires] of missCache) {
        if (expires <= now) missCache.delete(cachedKey);
    }
    // Map keeps insertion order, so the first key is the oldest.
    while (missCache.size >= MISS_CACHE_MAX_ENTRIES) {
        const oldest = missCache.keys().next().value;
        if (oldest === undefined) break;
        missCache.delete(oldest);
    }
    missCache.set(key, now + MISS_CACHE_TTL_MS);
}

function stripLocalePrefix(pathname: string): string {
    return pathname.replace(/^\/(az|en|ru)(?=\/|$)/, '') || '/';
}

function getLocaleFromPathname(pathname: string): string {
    const locale = pathname.split('/')[1];
    if (routing.locales.includes(locale as 'az' | 'en' | 'ru')) {
        return locale;
    }
    return routing.defaultLocale;
}

async function hasValidAdminSession(token: string, request: NextRequest): Promise<boolean> {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), AUTH_CHECK_TIMEOUT_MS);
    const userAgent = request.headers.get('user-agent');

    try {
        const response = await fetch(`${API_BASE_URL}/admin/session`, {
            method: 'GET',
            headers: {
                cookie: `${ADMIN_AUTH_COOKIE}=${token}`,
                ...(userAgent ? { 'user-agent': userAgent } : {}),
                ...(userAgent
                    ? { 'x-ultramed-client-user-agent': userAgent }
                    : {}),
            },
            cache: 'no-store',
            signal: controller.signal,
        });

        return response.ok;
    } catch {
        return false;
    } finally {
        clearTimeout(timeoutId);
    }
}

/** Canonical slug for a detail URL segment; null when unknown, undefined when the API could not answer. */
async function resolveCanonicalSlug(type: string, segment: string): Promise<string | null | undefined> {
    const cacheKey = `${type}:${segment}`;
    const missExpires = missCache.get(cacheKey);
    if (missExpires && missExpires > Date.now()) return null;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), SLUG_RESOLVE_TIMEOUT_MS);
    try {
        const response = await fetch(
            `${API_BASE_URL}/seo/resolve?type=${type}&value=${encodeURIComponent(segment)}`,
            { cache: 'no-store', signal: controller.signal },
        );
        if (response.status !== 200 && response.status !== 404) return undefined;
        if (!response.ok) {
            rememberMiss(cacheKey);
            return null;
        }
        return ((await response.json()) as { slug: string }).slug;
    } catch {
        return undefined;
    } finally {
        clearTimeout(timeoutId);
    }
}

/**
 * Old URLs (raw ids, previous slugs, the /blogs alias) get a real HTTP 308 here: once the page
 * starts streaming, Next can only send a 200 with a meta refresh.
 */
async function redirectToCanonicalUrl(request: NextRequest): Promise<NextResponse | null> {
    const { pathname, search } = request.nextUrl;

    const alias = pathname.match(/^\/(az|en|ru)\/blogs(\/[^/]+)?\/?$/);
    if (alias) {
        return NextResponse.redirect(new URL(`/${alias[1]}/blog${alias[2] ?? ''}${search}`, request.url), 308);
    }

    const match = pathname.match(DETAIL_ROUTE);
    if (!match) return null;

    const [, locale, section, rawSegment] = match;
    let segment: string;
    try {
        segment = decodeURIComponent(rawSegment);
    } catch {
        return null;
    }

    const slug = await resolveCanonicalSlug(SECTION_TYPE[section], segment);
    if (!slug || slug === segment) return null;
    return NextResponse.redirect(new URL(`/${locale}/${section}/${slug}${search}`, request.url), 308);
}

function buildAdminLoginRedirect(request: NextRequest): NextResponse {
    const locale = getLocaleFromPathname(request.nextUrl.pathname);
    const loginUrl = new URL(`/${locale}/admin/login`, request.url);
    const returnPath = `${request.nextUrl.pathname}${request.nextUrl.search}`;
    loginUrl.searchParams.set('next', returnPath);
    return NextResponse.redirect(loginUrl);
}

export default async function middleware(request: NextRequest) {
    const pathname = request.nextUrl.pathname;

    if (pathname === '/') {
        const localeFromCookie = request.cookies.get(LOCALE_COOKIE_NAME)?.value;
        const locale =
            localeFromCookie && routing.locales.includes(localeFromCookie as 'az' | 'en' | 'ru')
                ? localeFromCookie
                : routing.defaultLocale;

        const redirectUrl = new URL(`/${locale}${request.nextUrl.search}`, request.url);
        return NextResponse.redirect(redirectUrl);
    }

    const normalizedPath = stripLocalePrefix(pathname);
    const isAdminRoute = normalizedPath === '/admin' || normalizedPath.startsWith('/admin/');
    const isAdminLoginRoute =
        normalizedPath === '/admin/login' || normalizedPath.startsWith('/admin/login/');

    if (isAdminRoute && !isAdminLoginRoute) {
        const authToken = request.cookies.get(ADMIN_AUTH_COOKIE)?.value;
        if (!authToken) {
            return buildAdminLoginRedirect(request);
        }

        const isValid = await hasValidAdminSession(authToken, request);
        if (!isValid) {
            return buildAdminLoginRedirect(request);
        }
    }

    const canonicalRedirect = await redirectToCanonicalUrl(request);
    if (canonicalRedirect) {
        return canonicalRedirect;
    }

    return intlMiddleware(request);
}

export const config = {
    matcher: ['/', '/admin/:path*', '/(az|en|ru)/:path*']
};
