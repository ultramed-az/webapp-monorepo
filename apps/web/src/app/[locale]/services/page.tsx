'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import Image from 'next/image';
import { Link } from '@/i18n/routing';
import { ArrowRight } from 'lucide-react';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import TemporaryUnavailable from '@/components/feedback/TemporaryUnavailable';
import {
    getServices,
    isBackendUnavailableError,
    type ServiceListItem,
} from '@/lib/api';
import { shouldBypassImageOptimization } from '@/lib/image';
import { getServiceIcon } from '@/components/services/service-icons';


export default function ServicesPage() {
    const params = useParams<{ locale: string }>();
    const locale = params?.locale ?? 'az';
    const t = useTranslations('ServicesPage');

    const [refreshKey, setRefreshKey] = useState(0);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [isUnavailable, setIsUnavailable] = useState(false);
    const [services, setServices] = useState<ServiceListItem[]>([]);


    useEffect(() => {
        let isCancelled = false;

        async function loadServices() {
            setIsLoading(true);
            setError(null);
            setIsUnavailable(false);

            try {
                const data = await getServices(locale);
                if (!isCancelled) {
                    setServices(data);
                }
            } catch (fetchError) {
                if (!isCancelled) {
                    if (isBackendUnavailableError(fetchError)) {
                        setIsUnavailable(true);
                        return;
                    }
                    const message = fetchError instanceof Error ? fetchError.message : t('fetchFailedTitle');
                    setError(message);
                }
            } finally {
                if (!isCancelled) {
                    setIsLoading(false);
                }
            }
        }

        void loadServices();

        return () => {
            isCancelled = true;
        };
    }, [locale, refreshKey, t]);

    if (isUnavailable && services.length === 0) {
        return (
            <div className="min-h-[70vh] bg-brand-cream/60 px-6 py-12">
                <div className="container mx-auto max-w-4xl">
                    <TemporaryUnavailable onRetry={() => setRefreshKey((key) => key + 1)} />
                </div>
            </div>
        );
    }

    return (
        <div className="flex flex-col min-h-screen">
            <section className="bg-brand-blue-dark text-white py-16 md:py-20 lg:py-24 relative overflow-hidden">
                <div className="absolute inset-0 z-0 opacity-25 bg-[radial-gradient(circle_at_bottom_right,_var(--tw-gradient-stops))] from-brand-orange/40 via-transparent to-transparent"></div>
                <div className="container mx-auto px-6 relative z-10">
                    <div className="max-w-3xl">
                        <h1 className="text-4xl md:text-5xl font-extrabold mb-6 tracking-tight">{t('heroTitle')}</h1>
                        <p className="text-lg md:text-xl text-white/85 leading-relaxed">
                            {t('heroDescription')}
                        </p>
                    </div>
                </div>
            </section>

            <section className="py-20 bg-slate-50 flex-grow">
                <div className="container mx-auto px-6">
                    {isLoading && services.length === 0 ? (
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-8">
                            {Array.from({ length: 8 }).map((_, index) => (
                                <Card key={index} className="border-slate-100 bg-white">
                                    <CardHeader>
                                        <Skeleton className="mb-4 h-16 w-16 rounded-2xl" />
                                        <Skeleton className="h-6 w-3/4" />
                                    </CardHeader>
                                    <CardContent className="space-y-2">
                                        <Skeleton className="h-4 w-full" />
                                        <Skeleton className="h-4 w-[92%]" />
                                        <Skeleton className="h-4 w-[78%]" />
                                    </CardContent>
                                    <CardFooter className="border-t border-slate-100">
                                        <Skeleton className="h-4 w-24" />
                                    </CardFooter>
                                </Card>
                            ))}
                        </div>
                    ) : error && services.length === 0 ? (
                        <div className="text-center py-20 bg-white rounded-2xl border border-slate-100">
                            <h3 className="text-xl font-semibold text-slate-900 mb-2">{t('fetchFailedTitle')}</h3>
                            <p className="text-slate-500 mb-6">{t('fetchFailedDescription')}</p>
                            <Button
                                variant="outline"
                                className="border-brand-blue text-brand-blue hover:bg-brand-blue-soft"
                                onClick={() => setRefreshKey((key) => key + 1)}
                            >
                                {t('retry')}
                            </Button>
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-8">
                            {services.map((service) => {
                                const iconConfig = getServiceIcon(service.iconKey);
                                const ServiceIcon = iconConfig.Icon;
                                const hasImage = Boolean(service.image);
                                const imageSrc = service.image ?? '/logo.png';

                                return (
                                    <Card
                                        key={service.id}
                                        className="relative border-slate-200 hover:shadow-xl hover:-translate-y-1 transition-all duration-300 flex flex-col h-full bg-white group"
                                    >
                                        <CardHeader>
                                            {hasImage ? (
                                                <div className="-mx-6 -mt-6 mb-6 relative aspect-[16/10] overflow-hidden rounded-t-xl bg-slate-100">
                                                    <Image
                                                        src={imageSrc}
                                                        alt={service.title}
                                                        fill
                                                        unoptimized={shouldBypassImageOptimization(imageSrc)}
                                                        className="object-cover transition-transform duration-500 group-hover:scale-105"
                                                    />
                                                    <div className="absolute inset-0 bg-gradient-to-t from-slate-900/50 via-transparent to-transparent" />
                                                </div>
                                            ) : null}
                                            <div
                                                className={`${iconConfig.backgroundClassName} w-16 h-16 rounded-2xl flex items-center justify-center mb-6 group-hover:scale-110 transition-transform duration-300`}
                                            >
                                                <ServiceIcon className={`h-10 w-10 ${iconConfig.iconClassName}`} />
                                            </div>
                                            <CardTitle className="text-xl text-slate-900 group-hover:text-brand-blue transition-colors">
                                                {service.title}
                                            </CardTitle>
                                        </CardHeader>
                                        <CardContent className="flex-grow">
                                            <CardDescription className="text-base text-slate-600 leading-relaxed">
                                                {service.summary}
                                            </CardDescription>
                                        </CardContent>
                                        <CardFooter className="pt-4 border-t border-slate-50 mt-auto">
                                            <Link
                                                href={`/services/${service.slug}`}
                                                className="inline-flex items-center text-sm font-semibold text-brand-orange hover:text-brand-orange-dark transition-colors after:absolute after:inset-0"
                                            >
                                                {t('readMore')} <ArrowRight className="ml-1 w-4 h-4" />
                                            </Link>
                                        </CardFooter>
                                    </Card>
                                );
                            })}
                        </div>
                    )}
                </div>
            </section>

            <section className="py-20 bg-white border-t border-slate-100">
                <div className="container mx-auto px-6 text-center max-w-4xl">
                    <h2 className="text-3xl font-bold text-slate-900 mb-6">{t('ctaTitle')}</h2>
                    <p className="text-lg text-slate-600 mb-8">
                        {t('ctaDescription')}
                    </p>
                    <div className="flex flex-col sm:flex-row justify-center gap-4">
                        <Button
                            asChild
                            size="lg"
                            className="bg-brand-orange hover:bg-brand-orange-dark text-white rounded-full h-14 px-8 text-base"
                        >
                            <Link href="/contact">{t('ctaPrimaryButton')}</Link>
                        </Button>
                        <Button
                            asChild
                            size="lg"
                            variant="outline"
                            className="border-brand-blue text-brand-blue hover:bg-brand-blue-soft rounded-full h-14 px-8 text-base"
                        >
                            <Link href="/contact">{t('ctaSecondaryButton')}</Link>
                        </Button>
                    </div>
                </div>
            </section>

        </div>
    );
}
