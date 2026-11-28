import { Card, CardContent } from '@/components/ui/card';
import { ShieldCheck, Target, Heart, Award, CheckCircle2 } from 'lucide-react';
import CertificatesGallery from '@/components/about/CertificatesGallery';
import { getAboutPage, getCertificates } from '@/lib/api';
import { getDefaultAboutContent, type AboutPageContent, type CertificateItem } from '@/lib/about-content';
import { buildStaticPageMetadata } from '@/lib/seo';

type AboutPageProps = {
    params: Promise<{ locale: string }>;
};

// Icon/colour per value card position; the admin edits text only, so the grid always has 3 cards.
const CORE_VALUE_STYLES = [
    {
        icon: <Heart className="h-6 w-6 text-brand-orange" />,
        color: 'bg-brand-orange/10 border-brand-orange/20'
    },
    {
        icon: <ShieldCheck className="h-6 w-6 text-brand-blue" />,
        color: 'bg-brand-blue-soft border-brand-blue/20'
    },
    {
        icon: <Award className="h-6 w-6 text-brand-orange" />,
        color: 'bg-brand-orange/10 border-brand-orange/20'
    }
];

async function loadAboutContent(locale: string): Promise<AboutPageContent> {
    try {
        const content = await getAboutPage(locale);
        if (content) {
            return content;
        }
    } catch {
        // Backend unavailable or content missing: render the bundled default copy instead.
    }
    return getDefaultAboutContent(locale);
}

async function loadCertificates(locale: string): Promise<CertificateItem[]> {
    try {
        return await getCertificates(locale);
    } catch {
        // The section is optional: hide it rather than fail the page.
        return [];
    }
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
    return buildStaticPageMetadata('about', (await params).locale);
}

export default async function AboutPage({ params }: AboutPageProps) {
    const { locale } = await params;
    const [content, certificates] = await Promise.all([loadAboutContent(locale), loadCertificates(locale)]);

    const coreValues = content.coreValues.items.map((item, idx) => ({
        ...CORE_VALUE_STYLES[idx % CORE_VALUE_STYLES.length],
        title: item.title,
        desc: item.description,
    }));

    const timeline = content.timeline.items.map((item) => ({
        year: item.year,
        title: item.title,
        desc: item.description,
    }));

    return (
        <div className="flex flex-col min-h-screen">
            {/* Hero Section */}
            <section className="bg-brand-cream py-16 lg:py-24 relative overflow-hidden">
                <div className="absolute inset-0 z-0 opacity-10 bg-[radial-gradient(circle_at_top_right,_var(--tw-gradient-stops))] from-brand-blue via-transparent to-transparent"></div>
                <div className="container mx-auto px-6 relative z-10 text-center">
                    <h1 className="text-4xl md:text-5xl font-extrabold text-slate-900 mb-6 tracking-tight">
                        {content.heroTitle}
                    </h1>
                    <p className="text-lg md:text-xl text-slate-600 max-w-2xl mx-auto leading-relaxed">
                        {content.heroDescription}
                    </p>
                </div>
            </section>

            {/* Mission & Vision */}
            <section className="py-20 bg-white">
                <div className="container mx-auto px-6">
                    <div className="mx-auto max-w-5xl text-center">
                        <div className="mx-auto max-w-3xl">
                            <div className="inline-flex items-center space-x-2 bg-brand-blue-soft text-brand-blue font-medium px-4 py-2 rounded-full text-sm mb-4">
                                <Target className="h-4 w-4" />
                                <span>{content.mission.badge}</span>
                            </div>
                            <h2 className="text-3xl font-bold text-slate-900 mb-4 md:text-4xl">{content.mission.title}</h2>
                            <p className="text-slate-600 text-lg leading-relaxed md:text-xl">
                                {content.mission.description}
                            </p>
                        </div>
                        <ul className="mx-auto mt-10 grid max-w-4xl grid-cols-1 gap-4 text-left md:grid-cols-2">
                            {content.mission.points.map((item, i) => (
                                <li key={i} className="flex items-start rounded-2xl border border-slate-100 bg-slate-50 px-5 py-4">
                                    <CheckCircle2 className="h-6 w-6 text-brand-orange mr-3 shrink-0" />
                                    <span className="text-slate-700">{item}</span>
                                </li>
                            ))}
                        </ul>
                    </div>
                </div>
            </section>

            {/* Core Values */}
            <section className="py-20 bg-slate-50 border-y border-slate-100">
                <div className="container mx-auto px-6">
                    <div className="text-center max-w-3xl mx-auto mb-16">
                        <h2 className="text-3xl font-bold text-slate-900 mb-4">{content.coreValues.title}</h2>
                        <p className="text-slate-600 text-lg">
                            {content.coreValues.description}
                        </p>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                        {coreValues.map((val, idx) => (
                            <Card key={idx} className={`border ${val.color} shadow-sm hover:shadow-md transition-shadow bg-white`}>
                                <CardContent className="pt-8 text-center px-6 pb-8">
                                    <div className={`w-14 h-14 mx-auto rounded-full flex items-center justify-center mb-6 bg-white shadow-sm border ${val.color}`}>
                                        {val.icon}
                                    </div>
                                    <h3 className="text-xl font-bold text-slate-900 mb-3">{val.title}</h3>
                                    <p className="text-slate-600">{val.desc}</p>
                                </CardContent>
                            </Card>
                        ))}
                    </div>
                </div>
            </section>

            {/* History Timeline */}
            <section className="py-20 bg-white">
                <div className="container mx-auto px-6">
                    <div className="text-center max-w-3xl mx-auto mb-16">
                        <h2 className="text-3xl font-bold text-slate-900 mb-4">{content.timeline.title}</h2>
                        <p className="text-slate-600 text-lg">
                            {content.timeline.description}
                        </p>
                    </div>

                    <div className="max-w-4xl mx-auto relative">
                        {/* Vertical line connecting events */}
                        <div className="absolute left-[15px] sm:left-1/2 top-0 bottom-0 w-0.5 bg-brand-blue-soft sm:-translate-x-1/2"></div>

                        <div className="space-y-12">
                            {timeline.map((item, idx) => (
                                <div key={idx} className={`relative flex flex-col sm:flex-row items-center ${idx % 2 === 0 ? 'sm:flex-row-reverse' : ''}`}>

                                    {/* Timeline Dot */}
                                    <div className="absolute left-0 sm:left-1/2 w-8 h-8 rounded-full bg-brand-blue border-4 border-white shadow-sm sm:-translate-x-1/2 flex items-center justify-center z-10">
                                        <div className="w-2 h-2 rounded-full bg-white"></div>
                                    </div>

                                    {/* Content Card */}
                                    <div className="w-full sm:w-1/2 pl-12 sm:pl-0 sm:px-12">
                                        <div className={`bg-slate-50 p-6 rounded-2xl border border-slate-100 ${idx % 2 === 0 ? 'sm:text-left' : 'sm:text-right'}`}>
                                            <span className="text-brand-blue font-bold text-xl mb-2 block">{item.year}</span>
                                            <h3 className="text-lg font-bold text-slate-900 mb-2">{item.title}</h3>
                                            <p className="text-slate-600">{item.desc}</p>
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            </section>

            {/* Certificates (rendered only when at least one is published) */}
            {certificates.length > 0 ? (
                <section className="py-20 bg-slate-50 border-t border-slate-100">
                    <div className="container mx-auto px-6">
                        <div className="text-center max-w-3xl mx-auto mb-16">
                            <h2 className="text-3xl font-bold text-slate-900 mb-4">{content.certificates.title}</h2>
                            <p className="text-slate-600 text-lg">
                                {content.certificates.description}
                            </p>
                        </div>

                        <CertificatesGallery certificates={certificates} />
                    </div>
                </section>
            ) : null}

            {/* Stats */}
            <section className="py-16 bg-brand-blue-dark text-white">
                <div className="container mx-auto px-6">
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-8 text-center divide-x divide-white/20">
                        {content.stats.map((stat, idx) => (
                            <div key={idx} className="px-4">
                                <div className="text-4xl md:text-5xl font-extrabold mb-2 text-brand-orange break-words">{stat.value}</div>
                                <div className="text-white/85 font-medium">{stat.label}</div>
                            </div>
                        ))}
                    </div>
                </div>
            </section>
        </div>
    );
}
