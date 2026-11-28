'use client';

import { type FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import { useParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import {
    ArrowLeft,
    ArrowRight,
    AlertCircle,
    Baby,
    Brain,
    CheckCircle2,
    ClipboardList,
    Clock,
    HeartPulse,
    Loader2,
    MapPin,
    Microscope,
    Phone,
    ShieldCheck,
    Stethoscope,
    Syringe,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import TemporaryUnavailable from '@/components/feedback/TemporaryUnavailable';
import { Link } from '@/i18n/routing';
import {
    getCheckupPackages,
    getContactInfo,
    getDoctors,
    getHomeStats,
    getServices,
    isBackendUnavailableError,
    submitAppointmentRequest,
    type CheckupPackageItem,
    type ContactInfoResponse,
    type DoctorListItem,
    type HomeStatItem,
    type ServiceListItem,
} from '@/lib/api';
import { shouldBypassImageOptimization } from '@/lib/image';
import { DEFAULT_HERO_IMAGE, type HomePageContent } from '@/lib/home-content';

type HomePageClientProps = {
    content: HomePageContent;
    /** Admin-uploaded banner; null means the bundled default image. */
    heroImageUrl: string | null;
    /** False while the page shows default copy; stat values then still come from the legacy stats API. */
    isCustomContent: boolean;
};

type Locale = 'az' | 'en' | 'ru';

type AppointmentFormState = {
    fullName: string;
    email: string;
    phone: string;
    serviceId: string;
    serviceTitle: string;
    preferredDate: string;
    preferredTime: string;
    message: string;
};

const emptyAppointmentForm: AppointmentFormState = {
    fullName: '',
    email: '',
    phone: '',
    serviceId: '',
    serviceTitle: '',
    preferredDate: '',
    preferredTime: '',
    message: '',
};

function normalizeLocale(localeRaw: string | undefined): Locale {
    if (localeRaw === 'en' || localeRaw === 'ru') return localeRaw;
    return 'az';
}

const fallbackDoctors: DoctorListItem[] = [
    {
        id: 'fallback-doctor-1',
        slug: 'fallback-doctor-1',
        name: 'Dr. Esmira Gülmalıyeva',
        specialty: 'Terapevt',
        bio: 'Profilaktika və daxili xəstəliklər üzrə təcrübəli həkim.',
        experience: '15 il',
        education: '',
        tags: [],
        image: null,
    },
    {
        id: 'fallback-doctor-2',
        slug: 'fallback-doctor-2',
        name: 'Dr. Elşən Səfərov',
        specialty: 'Uroloq-androloq',
        bio: 'Uroloji müayinələr və fərdi müalicə planları.',
        experience: '12 il',
        education: '',
        tags: [],
        image: null,
    },
    {
        id: 'fallback-doctor-3',
        slug: 'fallback-doctor-3',
        name: 'Dr. Qalina Cəfərova',
        specialty: 'Pediatr',
        bio: 'Uşaq sağlamlığı və profilaktik baxım.',
        experience: '10 il',
        education: '',
        tags: [],
        image: null,
    },
];

const fallbackCheckups: CheckupPackageItem[] = [
    { id: 'fallback-checkup-1', title: 'Ginekoloji check up', subtitle: '4 May 2026', price: '64', currency: '₼' },
    { id: 'fallback-checkup-2', title: 'Yeni evlənənlər üçün check up', subtitle: '12 Aprel 2026', price: '99', currency: '₼' },
    { id: 'fallback-checkup-3', title: 'Terapevtik check up', subtitle: '12 Aprel 2026', price: '109', currency: '₼' },
];

const fallbackContact: ContactInfoResponse = {
    address: 'Xətai rayonu Nəsrəddin Tusi 55, Ultramed Clinic',
    map: {
        latitude: 40.3763297,
        longitude: 49.9628667,
        embedUrl: 'https://maps.google.com/maps?q=N%C9%99sr%C9%99ddin%20Tusi%2055%20Baku&z=15&output=embed',
    },
    phones: [
        { label: 'Telefon', value: '055/070-223-58-56' },
        { label: 'WhatsApp', value: 'https://wa.me/994552235856' },
    ],
    emails: [{ label: 'Email', value: 'ultramedclinics@gmail.com' }],
    workingHours: [
        { label: 'Bazar ertəsi - Cümə', value: '09:00 - 19:00' },
        { label: 'Şənbə', value: '10:00 - 16:00' },
    ],
};

function serviceIcon(iconKey: string | null) {
    const className = 'h-8 w-8';
    const normalized = iconKey?.toLowerCase() ?? '';

    if (normalized.includes('brain')) return <Brain className={className} />;
    if (normalized.includes('heart')) return <HeartPulse className={className} />;
    if (normalized.includes('shield')) return <ShieldCheck className={className} />;
    if (normalized.includes('baby') || normalized.includes('pedia')) return <Baby className={className} />;
    if (normalized.includes('micro') || normalized.includes('lab')) return <Microscope className={className} />;
    if (normalized.includes('syringe')) return <Syringe className={className} />;
    return <Stethoscope className={className} />;
}

function displayed<T>(items: T[], fallback: T[], limit: number): T[] {
    const source = items.length > 0 ? items : fallback;
    return source.slice(0, limit);
}

function useScrollReveal(refreshKey: string) {
    useEffect(() => {
        const elements = Array.from(document.querySelectorAll<HTMLElement>('[data-reveal]'));

        if (elements.length === 0) {
            return;
        }

        const shouldReduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

        if (shouldReduceMotion || !('IntersectionObserver' in window)) {
            elements.forEach((element) => {
                element.dataset.revealed = 'true';
            });
            return;
        }

        const observer = new IntersectionObserver(
            (entries) => {
                entries.forEach((entry) => {
                    if (!entry.isIntersecting) return;

                    const element = entry.target as HTMLElement;
                    element.dataset.revealed = 'true';
                    observer.unobserve(element);
                });
            },
            {
                rootMargin: '0px 0px -12% 0px',
                threshold: 0.14,
            },
        );

        elements.forEach((element) => observer.observe(element));

        return () => {
            observer.disconnect();
        };
    }, [refreshKey]);
}

export default function HomePageClient({ content, heroImageUrl, isCustomContent }: HomePageClientProps) {
    const params = useParams<{ locale: string }>();
    const locale = normalizeLocale(params?.locale);
    const t = useTranslations('HomePage.ui');

    const [services, setServices] = useState<ServiceListItem[]>([]);
    const [doctors, setDoctors] = useState<DoctorListItem[]>([]);
    const [checkups, setCheckups] = useState<CheckupPackageItem[]>([]);
    const [contactInfo, setContactInfo] = useState<ContactInfoResponse>(fallbackContact);
    const [stats, setStats] = useState<HomeStatItem[]>([]);
    const [isUnavailable, setIsUnavailable] = useState(false);
    const [refreshKey, setRefreshKey] = useState(0);
    const [appointmentForm, setAppointmentForm] = useState<AppointmentFormState>(emptyAppointmentForm);
    const [appointmentSubmitting, setAppointmentSubmitting] = useState(false);
    const [appointmentStatus, setAppointmentStatus] = useState<'idle' | 'success' | 'error'>('idle');
    const [appointmentMessage, setAppointmentMessage] = useState('');
    const doctorsTrackRef = useRef<HTMLDivElement | null>(null);
    const [doctorCarouselState, setDoctorCarouselState] = useState({
        atStart: true,
        atEnd: false,
        canScroll: false,
    });

    useEffect(() => {
        let isCancelled = false;

        async function loadHomeData() {
            setIsUnavailable(false);
            const results = await Promise.allSettled([
                getServices(locale),
                getDoctors(locale),
                getCheckupPackages(locale),
                getContactInfo(locale),
                getHomeStats(),
            ]);

            if (isCancelled) return;

            const [serviceResult, doctorResult, checkupResult, contactResult, statResult] = results;

            if (serviceResult.status === 'fulfilled') setServices(serviceResult.value);
            if (doctorResult.status === 'fulfilled') setDoctors(doctorResult.value);
            if (checkupResult.status === 'fulfilled') setCheckups(checkupResult.value);
            if (contactResult.status === 'fulfilled') setContactInfo(contactResult.value);
            if (statResult.status === 'fulfilled') setStats(statResult.value);

            if (results.some((result) => result.status === 'rejected' && isBackendUnavailableError(result.reason))) {
                setIsUnavailable(true);
            }
        }

        void loadHomeData();

        return () => {
            isCancelled = true;
        };
    }, [locale, refreshKey]);

    const statValues = useMemo(() => {
        if (isCustomContent) {
            return content.stats;
        }

        // Until the page is saved from admin, keep the previous behaviour: live values from the stats API.
        const values = stats.reduce<Record<string, string>>((acc, item) => {
            acc[item.id] = item.value;
            return acc;
        }, {});

        return [
            { value: values.patients ?? content.stats[0].value, label: content.stats[0].label },
            { value: values.doctors ?? content.stats[1].value, label: content.stats[1].label },
            content.stats[2],
        ];
    }, [content.stats, isCustomContent, stats]);

    const homeServices = services.slice(0, 8);
    const homeDoctors = doctors.length > 0 ? doctors : fallbackDoctors;
    const homeCheckups = displayed(checkups, fallbackCheckups, 3);
    const sectionCheckups = displayed(checkups, fallbackCheckups, 6);
    const primaryPhone = contactInfo.phones.find((item) => !item.value.includes('wa.me'))?.value ?? contactInfo.phones[0]?.value ?? '';
    const primaryEmail = contactInfo.emails[0]?.value ?? 'ultramedclinics@gmail.com';
    const revealRefreshKey = `${locale}-${homeServices.length}-${homeDoctors.length}-${homeCheckups.length}-${sectionCheckups.length}`;
    const isAppointmentFormValid =
        appointmentForm.fullName.trim().length >= 2 &&
        /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(appointmentForm.email.trim()) &&
        appointmentForm.phone.trim().length >= 7 &&
        appointmentForm.serviceTitle.trim().length > 0 &&
        appointmentForm.preferredDate.trim().length > 0 &&
        appointmentForm.preferredTime.trim().length > 0;

    const heroImage = heroImageUrl ?? DEFAULT_HERO_IMAGE;

    useScrollReveal(revealRefreshKey);

    const updateAppointmentForm = useCallback((patch: Partial<AppointmentFormState>) => {
        setAppointmentForm((current) => ({ ...current, ...patch }));
        setAppointmentStatus('idle');
        setAppointmentMessage('');
    }, []);

    const handleAppointmentSubmit = useCallback(async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();

        if (!isAppointmentFormValid) {
            setAppointmentStatus('error');
            setAppointmentMessage(t('form.invalid'));
            return;
        }

        setAppointmentSubmitting(true);
        setAppointmentStatus('idle');
        setAppointmentMessage('');

        try {
            await submitAppointmentRequest({
                fullName: appointmentForm.fullName.trim(),
                email: appointmentForm.email.trim(),
                phone: appointmentForm.phone.trim(),
                serviceId: appointmentForm.serviceId || null,
                serviceTitle: appointmentForm.serviceTitle.trim(),
                preferredDate: appointmentForm.preferredDate.trim(),
                preferredTime: appointmentForm.preferredTime.trim(),
                message: appointmentForm.message.trim() || null,
                locale,
                source: 'homepage',
            });

            setAppointmentForm(emptyAppointmentForm);
            setAppointmentStatus('success');
            setAppointmentMessage(t('form.success'));
        } catch {
            setAppointmentStatus('error');
            setAppointmentMessage(t('form.error'));
        } finally {
            setAppointmentSubmitting(false);
        }
    }, [appointmentForm, isAppointmentFormValid, locale, t]);

    const updateDoctorCarouselState = useCallback(() => {
        const track = doctorsTrackRef.current;
        if (!track) return;

        const maxScroll = Math.max(track.scrollWidth - track.clientWidth, 0);
        const currentScroll = track.scrollLeft;

        setDoctorCarouselState({
            atStart: currentScroll <= 4,
            atEnd: currentScroll >= maxScroll - 4,
            canScroll: maxScroll > 4,
        });
    }, []);

    const scrollDoctors = useCallback((direction: 'previous' | 'next') => {
        const track = doctorsTrackRef.current;
        if (!track) return;

        const firstCard = track.querySelector<HTMLElement>('[data-doctor-card]');
        const styles = window.getComputedStyle(track);
        const gap = Number.parseFloat(styles.columnGap || styles.gap || '20') || 20;
        const step = firstCard ? firstCard.offsetWidth + gap : Math.min(track.clientWidth * 0.85, 320);

        track.scrollBy({
            left: direction === 'next' ? step : -step,
            behavior: 'smooth',
        });

        window.setTimeout(updateDoctorCarouselState, 350);
    }, [updateDoctorCarouselState]);

    useEffect(() => {
        const track = doctorsTrackRef.current;
        if (!track) return;

        const refreshState = () => updateDoctorCarouselState();
        const animationFrame = window.requestAnimationFrame(refreshState);
        const resizeObserver = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(refreshState) : null;

        refreshState();
        resizeObserver?.observe(track);
        track.addEventListener('scroll', updateDoctorCarouselState, { passive: true });
        window.addEventListener('resize', updateDoctorCarouselState);

        return () => {
            window.cancelAnimationFrame(animationFrame);
            resizeObserver?.disconnect();
            track.removeEventListener('scroll', updateDoctorCarouselState);
            window.removeEventListener('resize', updateDoctorCarouselState);
        };
    }, [homeDoctors.length, updateDoctorCarouselState]);

    return (
        <div className="min-h-screen bg-white text-slate-950">
            {isUnavailable ? (
                <div className="container mx-auto px-5 pt-6">
                    <TemporaryUnavailable compact onRetry={() => setRefreshKey((key) => key + 1)} />
                </div>
            ) : null}

            <section className="bg-white px-4 pb-14 pt-5 sm:px-6 lg:pb-20">
                <div className="container mx-auto">
                    <div data-reveal="hero" className="relative overflow-hidden rounded-[1.75rem] bg-brand-blue-dark shadow-[0_28px_80px_rgba(16,55,114,0.18)]">
                        <div className="absolute inset-0">
                            <Image
                                src={heroImage}
                                alt={t('heroImageAlt')}
                                fill
                                priority
                                sizes="100vw"
                                unoptimized={shouldBypassImageOptimization(heroImage)}
                                className="object-cover object-[center_27%]"
                            />
                            <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(16,55,114,0.88),rgba(16,55,114,0.62)_44%,rgba(16,55,114,0.18))]" />
                        </div>

                        <div className="relative grid min-h-[610px] gap-8 px-5 py-8 sm:px-8 lg:grid-cols-[minmax(0,1fr)_440px] lg:items-center lg:px-12 lg:py-14">
                            <div className="max-w-2xl text-white">
                                <div data-reveal="slide-up" style={{ transitionDelay: '80ms' }} className="inline-flex items-center gap-2 rounded-full bg-white/95 px-4 py-2 text-sm font-bold text-brand-blue shadow-sm">
                                    <HeartPulse className="h-4 w-4" />
                                    {content.hero.badge}
                                </div>
                                <h1 data-reveal="slide-left" style={{ transitionDelay: '140ms' }} className="mt-6 max-w-xl text-4xl font-black leading-tight tracking-tight sm:text-5xl lg:text-6xl">
                                    {content.hero.title}
                                </h1>
                                <p data-reveal="slide-left" style={{ transitionDelay: '210ms' }} className="mt-5 max-w-lg text-base font-medium leading-8 text-white/90 sm:text-lg">
                                    {content.hero.description}
                                </p>

                                <div className="mt-7 grid max-w-lg grid-cols-3 gap-3">
                                    {statValues.map((stat, index) => (
                                        <div key={`${stat.label}-${index}`} data-reveal="pop" style={{ transitionDelay: `${260 + index * 70}ms` }} className="min-w-0 rounded-2xl bg-white/12 px-2.5 py-3 backdrop-blur sm:px-3">
                                            <div className="text-lg font-black sm:text-xl">{stat.value}</div>
                                            <div className="mt-1 text-xs font-semibold text-white/80">{stat.label}</div>
                                        </div>
                                    ))}
                                </div>

                                <div data-reveal="slide-up" style={{ transitionDelay: '480ms' }} className="mt-8 flex flex-col gap-3 sm:flex-row">
                                    <Button asChild className="h-12 rounded-full bg-brand-orange px-6 text-white hover:bg-brand-orange-dark">
                                        <Link href="/contact">
                                            {content.hero.ctaLabel}
                                            <ArrowRight className="ml-2 h-4 w-4" />
                                        </Link>
                                    </Button>
                                    <Button asChild className="h-12 rounded-full bg-white px-6 text-brand-blue hover:bg-white/90">
                                        <a href={`tel:${primaryPhone.replace(/[^\d+]/g, '')}`}>
                                            <Phone className="mr-2 h-4 w-4" />
                                            {primaryPhone}
                                        </a>
                                    </Button>
                                </div>
                            </div>

                            <div data-reveal="slide-right" style={{ transitionDelay: '180ms' }} className="relative mx-auto w-full max-w-[430px] lg:mx-0">
                                <div className="rounded-[2rem] border border-white/70 bg-white/95 p-5 shadow-[0_24px_70px_rgba(15,23,42,0.22)] backdrop-blur-xl sm:p-7">
                                    <div className="flex items-start justify-between gap-4">
                                        <div>
                                            <h2 className="text-2xl font-black tracking-tight text-slate-950">
                                                {content.checkupCard.title}
                                            </h2>
                                            <p className="mt-2 text-sm font-medium text-slate-500">
                                                {content.checkupCard.description}
                                            </p>
                                        </div>
                                        <ClipboardList className="h-8 w-8 shrink-0 text-brand-blue" />
                                    </div>

                                    <div className="mt-5 h-px bg-brand-blue-soft" />

                                    <div className="mt-5 flex flex-col gap-3">
                                        {homeCheckups.map((item, index) => (
                                            <Link
                                                key={item.id}
                                                href="/blog"
                                                data-reveal="checkup-card"
                                                style={{ transitionDelay: `${260 + index * 90}ms` }}
                                                className="group grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-3 rounded-2xl bg-white px-4 py-4 shadow-[0_12px_30px_rgba(21,72,158,0.12)] ring-1 ring-brand-blue-soft transition hover:-translate-y-0.5 hover:shadow-[0_16px_34px_rgba(21,72,158,0.18)]"
                                            >
                                                <div className="min-w-0">
                                                    <h3 className="text-sm font-black leading-5 text-slate-950 sm:text-base">
                                                        {item.title}
                                                    </h3>
                                                    <p className="mt-1 text-xs font-medium text-slate-500">
                                                        {item.subtitle || t('limitedOffer')}
                                                    </p>
                                                </div>
                                                <div className="rounded-full bg-brand-blue px-4 py-2 text-sm font-black text-white shadow-[0_10px_22px_rgba(21,72,158,0.32)]">
                                                    {item.price} {item.currency}
                                                </div>
                                                <ArrowRight className="h-5 w-5 text-brand-blue transition group-hover:translate-x-1" />
                                            </Link>
                                        ))}
                                    </div>

                                    <div className="mt-6 border-t border-brand-blue-soft pt-5 text-center">
                                        <Link href="/blog" className="inline-flex items-center gap-2 text-sm font-black text-brand-blue">
                                            {t('allCheckups')}
                                            <ArrowRight className="h-4 w-4" />
                                        </Link>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            <section className="bg-[#eefdff] px-4 py-16 sm:px-6 lg:py-20">
                <div className="container mx-auto">
                    <div data-reveal="slide-left" className="mb-10 max-w-xl">
                        <h2 className="text-3xl font-black leading-tight tracking-tight text-slate-950 sm:text-4xl">
                            {content.services.title}
                        </h2>
                    </div>
                    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
                        {homeServices.map((service, index) => (
                            <Link
                                key={service.id}
                                href="/services"
                                data-reveal="service-card"
                                style={{ transitionDelay: `${index * 70}ms` }}
                                className="group flex min-h-[150px] cursor-pointer flex-col justify-between rounded-xl bg-white p-5 shadow-sm ring-1 ring-brand-blue-soft transition hover:-translate-y-1 hover:shadow-[0_16px_34px_rgba(21,72,158,0.14)]"
                            >
                                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-blue-soft text-brand-blue">
                                    {serviceIcon(service.iconKey)}
                                </div>
                                <div className="mt-7 flex items-end justify-between gap-4 border-t border-slate-100 pt-4">
                                    <h3 className="text-base font-bold leading-6 text-slate-950 transition group-hover:text-brand-blue">{service.title}</h3>
                                </div>
                            </Link>
                        ))}
                    </div>
                    <div data-reveal="slide-up" className="mt-8">
                        <Button asChild variant="outline" className="h-11 rounded-full border-brand-blue px-6 font-bold text-brand-blue hover:bg-brand-blue hover:text-white">
                            <Link href="/services">
                                {t('moreServices')}
                                <ArrowRight className="ml-2 h-4 w-4" />
                            </Link>
                        </Button>
                    </div>
                </div>
            </section>

            <section className="bg-white px-4 py-16 sm:px-6 lg:py-24">
                <div className="container mx-auto grid gap-10 lg:grid-cols-[280px_minmax(0,1fr)] lg:items-center">
                    <div data-reveal="slide-left">
                        <h2 className="text-4xl font-black leading-tight tracking-tight text-slate-950">
                            {content.doctors.title}
                        </h2>
                        <p className="mt-5 text-sm leading-7 text-slate-500">
                            {content.doctors.description}
                        </p>
                        <div className="mt-7 flex gap-3">
                            <button
                                type="button"
                                data-testid="home-doctors-prev"
                                aria-label={t('previousDoctors')}
                                disabled={!doctorCarouselState.canScroll || doctorCarouselState.atStart}
                                onClick={() => scrollDoctors('previous')}
                                className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-brand-blue-soft text-brand-blue transition hover:border-brand-blue hover:bg-brand-blue-soft disabled:cursor-default disabled:opacity-40"
                            >
                                <ArrowLeft className="h-4 w-4" />
                            </button>
                            <button
                                type="button"
                                data-testid="home-doctors-next"
                                aria-label={t('nextDoctors')}
                                disabled={!doctorCarouselState.canScroll || doctorCarouselState.atEnd}
                                onClick={() => scrollDoctors('next')}
                                className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full bg-brand-blue text-white shadow-lg shadow-brand-blue/20 transition hover:bg-brand-blue-dark disabled:cursor-default disabled:opacity-40"
                            >
                                <ArrowRight className="h-4 w-4" />
                            </button>
                        </div>
                    </div>

                    <div ref={doctorsTrackRef} data-testid="home-doctors-track" className="scrollbar-hide -mx-4 flex scroll-px-4 gap-5 overflow-x-auto px-4 pb-4 lg:mx-0 lg:px-0">
                        {homeDoctors.map((doctor, index) => {
                            const doctorImage = doctor.image || '/logo.png';
                            return (
                                <Link
                                    key={doctor.id}
                                    href={`/doctors/${doctor.slug}`}
                                    data-doctor-card
                                    data-reveal="doctor-card"
                                    style={{ transitionDelay: `${index * 90}ms` }}
                                    className="group relative h-[330px] w-[245px] shrink-0 overflow-hidden rounded-2xl bg-white shadow-[0_16px_42px_rgba(15,23,42,0.12)] ring-1 ring-slate-100"
                                >
                                    <Image
                                        src={doctorImage}
                                        alt={doctor.name}
                                        fill
                                        unoptimized={shouldBypassImageOptimization(doctorImage)}
                                        sizes="245px"
                                        className="object-cover object-top"
                                    />
                                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-brand-blue/90 via-brand-blue/40 to-transparent p-5 pt-16 text-white">
                                        <h3 className="text-lg font-black leading-6">{doctor.name}</h3>
                                        <p className="mt-1 text-xs font-semibold text-white/80">{doctor.specialty}</p>
                                        <span className="mt-4 inline-flex rounded-full bg-brand-orange px-4 py-2 text-xs font-black text-white">
                                            {t('details')}
                                        </span>
                                    </div>
                                </Link>
                            );
                        })}
                    </div>
                </div>
            </section>

            <section className="bg-white px-4 py-16 sm:px-6 lg:py-24">
                <div className="container mx-auto">
                    <div className="mb-10 flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
                        <div data-reveal="slide-left" className="min-w-0">
                            <h2 className="text-4xl font-black tracking-tight text-slate-950">
                                {content.checkups.title}
                            </h2>
                            <p className="mt-4 max-w-xl text-sm leading-7 text-slate-500">
                                {content.checkups.description}
                            </p>
                        </div>
                        <Button asChild data-reveal="slide-right" className="w-fit shrink-0 rounded-full bg-brand-blue px-6 text-white hover:bg-brand-blue-dark">
                            <Link href="/blog">
                                {t('viewAll')}
                                <ArrowRight className="ml-2 h-4 w-4" />
                            </Link>
                        </Button>
                    </div>

                    <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                        {sectionCheckups.map((item, index) => (
                            <Link
                                key={item.id}
                                href="/blog"
                                data-reveal="news-card"
                                style={{ transitionDelay: `${index * 110}ms` }}
                                className="group flex flex-col rounded-2xl bg-white p-6 shadow-[0_14px_36px_rgba(15,23,42,0.10)] ring-1 ring-slate-100 transition hover:-translate-y-1 hover:shadow-[0_18px_42px_rgba(21,72,158,0.16)]"
                            >
                                <div className="flex items-start justify-between gap-4">
                                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-brand-blue-soft text-brand-blue">
                                        <ClipboardList className="h-6 w-6" />
                                    </div>
                                    <span className="rounded-full bg-emerald-500 px-4 py-1.5 text-base font-black text-white shadow-[0_10px_22px_rgba(16,185,129,0.28)]">
                                        {item.price} {item.currency}
                                    </span>
                                </div>
                                <h3 className="mt-6 text-lg font-black leading-6 text-slate-950 transition group-hover:text-brand-blue">
                                    {item.title}
                                </h3>
                                <p className="mt-2 flex-1 text-sm leading-6 text-slate-500">
                                    {item.subtitle || t('limitedOffer')}
                                </p>
                                <span className="mt-6 inline-flex items-center gap-2 border-t border-slate-100 pt-4 text-sm font-black text-brand-blue">
                                    {t('details')}
                                    <ArrowRight className="h-4 w-4 transition group-hover:translate-x-1" />
                                </span>
                            </Link>
                        ))}
                    </div>
                </div>
            </section>

            <section className="bg-white px-4 pb-20 sm:px-6 lg:pb-28">
                <div className="container mx-auto grid gap-8 lg:grid-cols-[minmax(0,1fr)_430px] lg:items-center">
                    <div data-reveal="slide-left">
                        <h2 className="text-3xl font-black tracking-tight text-slate-950 sm:text-4xl">
                            {content.appointment.title}
                        </h2>
                        <p className="mt-4 max-w-xl text-sm leading-7 text-slate-500">
                            {content.appointment.description}
                        </p>

                        <form
                            data-reveal="form-rise"
                            style={{ transitionDelay: '140ms' }}
                            className="mt-8 grid gap-3 rounded-2xl bg-white p-5 shadow-[0_18px_48px_rgba(15,23,42,0.10)] ring-1 ring-slate-100"
                            onSubmit={handleAppointmentSubmit}
                        >
                            <div className="grid gap-3 sm:grid-cols-2">
                                <input
                                    aria-label={t('form.fullName')}
                                    className="h-12 rounded-xl border border-slate-200 px-4 text-sm outline-none focus:border-brand-blue"
                                    placeholder={t('form.fullName')}
                                    value={appointmentForm.fullName}
                                    onChange={(event) => updateAppointmentForm({ fullName: event.target.value })}
                                    required
                                />
                                <input
                                    aria-label={t('form.email')}
                                    className="h-12 rounded-xl border border-slate-200 px-4 text-sm outline-none focus:border-brand-blue"
                                    placeholder={t('form.email')}
                                    type="email"
                                    value={appointmentForm.email}
                                    onChange={(event) => updateAppointmentForm({ email: event.target.value })}
                                    required
                                />
                            </div>
                            <div className="grid gap-3 sm:grid-cols-2">
                                <input
                                    aria-label={t('form.phone')}
                                    className="h-12 rounded-xl border border-slate-200 px-4 text-sm outline-none focus:border-brand-blue"
                                    placeholder={t('form.phone')}
                                    type="tel"
                                    value={appointmentForm.phone}
                                    onChange={(event) => updateAppointmentForm({ phone: event.target.value })}
                                    required
                                />
                                <select
                                    aria-label={t('form.service')}
                                    className="h-12 rounded-xl border border-slate-200 px-4 text-sm text-slate-500 outline-none focus:border-brand-blue"
                                    value={appointmentForm.serviceId}
                                    onChange={(event) => {
                                        const service = homeServices.find((item) => item.id === event.target.value);
                                        updateAppointmentForm({
                                            serviceId: service?.id ?? '',
                                            serviceTitle: service?.title ?? '',
                                        });
                                    }}
                                    required
                                >
                                    <option value="" disabled>{t('form.service')}</option>
                                    {homeServices.slice(0, 5).map((service) => (
                                        <option key={service.id} value={service.id}>{service.title}</option>
                                    ))}
                                </select>
                            </div>
                            <div className="grid gap-3 sm:grid-cols-2">
                                <input
                                    aria-label={t('form.date')}
                                    className="h-12 rounded-xl border border-slate-200 px-4 text-sm text-slate-500 outline-none focus:border-brand-blue"
                                    placeholder={t('form.date')}
                                    value={appointmentForm.preferredDate}
                                    onChange={(event) => updateAppointmentForm({ preferredDate: event.target.value })}
                                    required
                                />
                                <input
                                    aria-label={t('form.time')}
                                    className="h-12 rounded-xl border border-slate-200 px-4 text-sm text-slate-500 outline-none focus:border-brand-blue"
                                    placeholder={t('form.time')}
                                    value={appointmentForm.preferredTime}
                                    onChange={(event) => updateAppointmentForm({ preferredTime: event.target.value })}
                                    required
                                />
                            </div>
                            <textarea
                                aria-label={t('form.message')}
                                className="min-h-28 rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-brand-blue"
                                placeholder={t('form.messagePlaceholder')}
                                value={appointmentForm.message}
                                onChange={(event) => updateAppointmentForm({ message: event.target.value })}
                            />
                            {appointmentMessage ? (
                                <div
                                    role={appointmentStatus === 'error' ? 'alert' : 'status'}
                                    className={`flex items-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold ${appointmentStatus === 'success'
                                        ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-100'
                                        : 'bg-red-50 text-red-700 ring-1 ring-red-100'
                                        }`}
                                >
                                    {appointmentStatus === 'success' ? (
                                        <CheckCircle2 className="h-4 w-4" />
                                    ) : (
                                        <AlertCircle className="h-4 w-4" />
                                    )}
                                    {appointmentMessage}
                                </div>
                            ) : null}
                            <Button
                                type="submit"
                                disabled={!isAppointmentFormValid || appointmentSubmitting}
                                className="h-12 rounded-xl bg-brand-orange text-white hover:bg-brand-orange-dark disabled:bg-slate-200 disabled:text-slate-500"
                            >
                                {appointmentSubmitting ? (
                                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                ) : null}
                                {appointmentSubmitting ? t('form.submitting') : t('form.submit')}
                                {!appointmentSubmitting ? <ArrowRight className="ml-2 h-4 w-4" /> : null}
                            </Button>
                        </form>
                    </div>

                    <div data-reveal="contact-card" className="rounded-2xl bg-brand-blue p-7 text-white shadow-[0_24px_60px_rgba(21,72,158,0.28)]">
                        <div className="mb-8 flex justify-end">
                            <span className="rounded-full border border-white/30 px-4 py-2 text-xs font-black">{t('contact.badge')}</span>
                        </div>
                        <div className="grid gap-5">
                            <div className="flex gap-4 rounded-xl bg-white/10 p-4">
                                <Clock className="h-6 w-6 shrink-0 text-white" />
                                <div>
                                    <h3 className="font-black">{t('contact.hours')}</h3>
                                    {contactInfo.workingHours.map((item) => (
                                        <p key={`${item.label}-${item.value}`} className="mt-1 text-sm text-white/85">
                                            {item.label}: {item.value}
                                        </p>
                                    ))}
                                </div>
                            </div>
                            <div className="flex gap-4 rounded-xl bg-white/10 p-4">
                                <Phone className="h-6 w-6 shrink-0 text-white" />
                                <div>
                                    <h3 className="font-black">{t('contact.phone')}</h3>
                                    <p className="mt-1 text-sm text-white/85">{primaryPhone}</p>
                                    <p className="mt-1 text-sm text-white/85">{primaryEmail}</p>
                                </div>
                            </div>
                            <div className="flex gap-4 rounded-xl bg-white/10 p-4">
                                <MapPin className="h-6 w-6 shrink-0 text-white" />
                                <div>
                                    <h3 className="font-black">{t('contact.address')}</h3>
                                    <p className="mt-1 text-sm leading-6 text-white/85">{contactInfo.address}</p>
                                </div>
                            </div>
                            <Button asChild className="mt-2 rounded-xl bg-white text-brand-blue hover:bg-white/90">
                                <a href={contactInfo.map.embedUrl} target="_blank" rel="noreferrer">
                                    {t('contact.map')}
                                    <ArrowRight className="ml-2 h-4 w-4" />
                                </a>
                            </Button>
                        </div>
                    </div>
                </div>
            </section>
        </div>
    );
}
