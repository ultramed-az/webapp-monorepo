import HomePageClient from '@/components/home/HomePageClient';
import { getHomePage, type HomePageResponse } from '@/lib/api';
import { getDefaultHomeContent } from '@/lib/home-content';
import { buildStaticPageMetadata } from '@/lib/seo';

type HomePageProps = {
    params: Promise<{ locale: string }>;
};

async function loadHomePage(locale: string): Promise<HomePageResponse | null> {
    try {
        return await getHomePage(locale);
    } catch {
        // Backend unavailable: render the bundled default copy; the client still retries its own data.
        return null;
    }
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
    return buildStaticPageMetadata('home', (await params).locale);
}

export default async function HomePage({ params }: HomePageProps) {
    const { locale } = await params;
    const data = await loadHomePage(locale);

    return (
        <HomePageClient
            content={data?.content ?? getDefaultHomeContent(locale)}
            heroImageUrl={data?.heroImageUrl ?? null}
            isCustomContent={Boolean(data?.content)}
        />
    );
}
