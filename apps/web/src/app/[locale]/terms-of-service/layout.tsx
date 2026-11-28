import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { buildStaticPageMetadata } from '@/lib/seo';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
    return buildStaticPageMetadata('terms-of-service', (await params).locale);
}

export default function Layout({ children }: { children: ReactNode }) {
    return children;
}
