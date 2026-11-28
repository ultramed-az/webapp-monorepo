import Image from 'next/image';
import { getTranslations } from 'next-intl/server';
import { ArrowLeft, ArrowRight, CheckCircle2 } from 'lucide-react';
import { Link } from '@/i18n/routing';
import { Button } from '@/components/ui/button';
import { getServiceIcon } from '@/components/services/service-icons';
import { shouldBypassImageOptimization } from '@/lib/image';
import { getServiceForSeo, getServicesForSeo, toSeoLocale } from '@/lib/seo';

type ServiceDetailPageProps = {
    params: Promise<{ locale: string; slug: string }>;
};

const MAX_OTHER_SERVICES = 6;

export default async function ServiceDetailPage({ params }: ServiceDetailPageProps) {
    const { locale: rawLocale, slug } = await params;
    const locale = toSeoLocale(rawLocale);
    const [service, allServices, t] = await Promise.all([
        getServiceForSeo(slug, locale),
        getServicesForSeo(locale),
        getTranslations({ locale, namespace: 'ServicesPage' }),
    ]);

    // The layout already 404s/redirects; reaching here without data means the API is down.
    if (!service) {
        throw new Error('Service details are temporarily unavailable');
    }

    const { Icon, iconClassName, backgroundClassName } = getServiceIcon(service.iconKey);
    const paragraphs = service.content
        .split(/\n{2,}/)
        .map((paragraph) => paragraph.trim())
        .filter(Boolean);
    const otherServices = (allServices ?? []).filter((item) => item.id !== service.id).slice(0, MAX_OTHER_SERVICES);

    return (
        <div className="bg-white">
            <section className="border-b border-slate-100 bg-brand-cream py-10 lg:py-16">
                <div className="container mx-auto px-6">
                    <Link
                        href="/services"
                        className="mb-8 inline-flex items-center gap-2 text-sm font-semibold text-brand-blue hover:text-brand-blue-dark"
                    >
                        <ArrowLeft className="h-4 w-4" />
                        {t('backToServices')}
                    </Link>

                    <div className={`grid items-center gap-10 ${service.image ? 'lg:grid-cols-[minmax(0,1fr)_460px]' : ''}`}>
                        <div className="max-w-3xl">
                            <div className={`mb-6 flex h-16 w-16 items-center justify-center rounded-2xl ${backgroundClassName}`}>
                                <Icon className={`h-9 w-9 ${iconClassName}`} />
                            </div>
                            <h1 className="text-4xl font-extrabold tracking-tight text-slate-900 md:text-5xl">{service.title}</h1>
                            {service.summary ? (
                                <p className="mt-5 text-lg leading-relaxed text-slate-600 md:text-xl">{service.summary}</p>
                            ) : null}
                            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                                <Button
                                    asChild
                                    size="lg"
                                    className="h-12 rounded-full bg-brand-orange px-7 text-white hover:bg-brand-orange-dark"
                                >
                                    <Link href="/contact">
                                        {t('detailCtaButton')}
                                        <ArrowRight className="ml-2 h-4 w-4" />
                                    </Link>
                                </Button>
                                <Button
                                    asChild
                                    size="lg"
                                    variant="outline"
                                    className="h-12 rounded-full border-brand-blue px-7 text-brand-blue hover:bg-brand-blue-soft"
                                >
                                    <Link href="/contact">{t('ctaSecondaryButton')}</Link>
                                </Button>
                            </div>
                        </div>

                        {service.image ? (
                            <div className="relative aspect-[4/3] overflow-hidden rounded-3xl bg-slate-100 shadow-[0_24px_60px_-24px_rgba(15,23,42,0.35)]">
                                <Image
                                    src={service.image}
                                    alt={service.title}
                                    fill
                                    priority
                                    sizes="(min-width: 1024px) 460px, 100vw"
                                    unoptimized={shouldBypassImageOptimization(service.image)}
                                    className="object-cover"
                                />
                            </div>
                        ) : null}
                    </div>
                </div>
            </section>

            <section className="py-14 lg:py-20">
                <div className={`container mx-auto grid gap-12 px-6 ${otherServices.length > 0 ? 'lg:grid-cols-[minmax(0,1fr)_320px]' : 'max-w-4xl'}`}>
                    <article className="min-w-0">
                        {paragraphs.length > 0 ? (
                            <>
                                <h2 className="mb-5 text-2xl font-bold text-slate-900 md:text-3xl">{t('aboutService')}</h2>
                                <div className="space-y-4 text-base leading-relaxed text-slate-700 md:text-lg">
                                    {paragraphs.map((paragraph, index) => (
                                        <p key={index}>{paragraph}</p>
                                    ))}
                                </div>
                            </>
                        ) : null}

                        {service.highlights.length > 0 ? (
                            <div className={paragraphs.length > 0 ? 'mt-10' : ''}>
                                <h2 className="mb-5 text-2xl font-bold text-slate-900">{t('highlightsTitle')}</h2>
                                <ul className="grid gap-3 sm:grid-cols-2">
                                    {service.highlights.map((item) => (
                                        <li
                                            key={item}
                                            className="flex items-start gap-3 rounded-2xl border border-slate-100 bg-slate-50 px-4 py-3 text-slate-700"
                                        >
                                            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-brand-orange" />
                                            <span>{item}</span>
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        ) : null}
                    </article>

                    {otherServices.length > 0 ? (
                        <aside className="lg:sticky lg:top-40 lg:self-start">
                            <div className="rounded-3xl border border-slate-100 bg-white p-6 shadow-sm">
                                <h2 className="mb-4 text-lg font-bold text-slate-900">{t('otherServices')}</h2>
                                <ul className="space-y-1">
                                    {otherServices.map((item) => {
                                        const other = getServiceIcon(item.iconKey);
                                        return (
                                            <li key={item.id}>
                                                <Link
                                                    href={`/services/${item.slug}`}
                                                    className="group flex items-center gap-3 rounded-xl px-2 py-2.5 transition-colors hover:bg-slate-50"
                                                >
                                                    <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${other.backgroundClassName}`}>
                                                        <other.Icon className={`h-5 w-5 ${other.iconClassName}`} />
                                                    </span>
                                                    <span className="min-w-0 flex-1 truncate font-medium text-slate-700 group-hover:text-brand-blue">
                                                        {item.title}
                                                    </span>
                                                    <ArrowRight className="h-4 w-4 shrink-0 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-brand-blue" />
                                                </Link>
                                            </li>
                                        );
                                    })}
                                </ul>
                                <Link
                                    href="/services"
                                    className="mt-4 inline-flex items-center gap-1.5 px-2 text-sm font-semibold text-brand-orange hover:text-brand-orange-dark"
                                >
                                    {t('backToServices')}
                                    <ArrowRight className="h-4 w-4" />
                                </Link>
                            </div>
                        </aside>
                    ) : null}
                </div>
            </section>

            <section className="bg-brand-blue-dark py-14 text-white lg:py-16">
                <div className="container mx-auto max-w-3xl px-6 text-center">
                    <h2 className="text-3xl font-bold">{t('detailCtaTitle')}</h2>
                    <p className="mt-4 text-lg text-white/80">{t('detailCtaDescription')}</p>
                    <Button
                        asChild
                        size="lg"
                        className="mt-8 h-12 rounded-full bg-brand-orange px-8 text-white hover:bg-brand-orange-dark"
                    >
                        <Link href="/contact">
                            {t('detailCtaButton')}
                            <ArrowRight className="ml-2 h-4 w-4" />
                        </Link>
                    </Button>
                </div>
            </section>
        </div>
    );
}
