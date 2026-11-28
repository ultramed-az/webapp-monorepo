import azMessages from '../../messages/az.json';
import enMessages from '../../messages/en.json';
import ruMessages from '../../messages/ru.json';

export type AboutLocale = 'az' | 'en' | 'ru';

export const ABOUT_LOCALES: AboutLocale[] = ['az', 'en', 'ru'];

// Must match apps/api/src/modules/content/dto/about.dto.ts — fixed counts keep the page grid intact.
export const ABOUT_CORE_VALUES_COUNT = 3;
export const ABOUT_STATS_COUNT = 4;
export const ABOUT_MISSION_POINTS_MAX = 8;
export const ABOUT_TIMELINE_ITEMS_MAX = 12;
// Stat values render in a large display font (2 columns on mobile); 5 characters is the most that stays on one line.
export const ABOUT_STAT_VALUE_MAX = 5;

export type AboutCoreValue = {
    title: string;
    description: string;
};

export type AboutTimelineItem = {
    year: string;
    title: string;
    description: string;
};

export type AboutStat = {
    value: string;
    label: string;
};

export type AboutPageContent = {
    heroTitle: string;
    heroDescription: string;
    mission: {
        badge: string;
        title: string;
        description: string;
        points: string[];
    };
    coreValues: {
        title: string;
        description: string;
        items: AboutCoreValue[];
    };
    timeline: {
        title: string;
        description: string;
        items: AboutTimelineItem[];
    };
    stats: AboutStat[];
    certificates: {
        title: string;
        description: string;
    };
};

/** Shape returned by the API: content saved before the certificates section existed lacks it. */
export type StoredAboutPageContent = Omit<AboutPageContent, 'certificates'> & {
    certificates?: AboutPageContent['certificates'];
};

export type CertificateItem = {
    id: string;
    title: string;
    fileUrl: string;
    previewUrl: string | null;
};

// ISO 216 A4 portrait (210 × 297 mm); certificate cards and generated previews use this ratio.
export const A4_ASPECT_RATIO = 210 / 297;

type AboutMessages = (typeof azMessages)['AboutPage'];

const MESSAGES: Record<AboutLocale, AboutMessages> = {
    az: azMessages.AboutPage,
    en: enMessages.AboutPage,
    ru: ruMessages.AboutPage,
};

// Values the page shipped with before the content became editable.
const DEFAULT_STAT_VALUES = ['14+', '15K+', '50+', '20+'];

function toAboutLocale(locale: string | undefined): AboutLocale {
    return locale === 'en' || locale === 'ru' ? locale : 'az';
}

/** Static content from the translation files; used until an admin saves the page and as a fallback. */
export function getDefaultAboutContent(locale: string | undefined): AboutPageContent {
    const m = MESSAGES[toAboutLocale(locale)];

    return {
        heroTitle: m.heroTitle,
        heroDescription: m.heroDescription,
        mission: {
            badge: m.mission.badge,
            title: m.mission.title,
            description: m.mission.description,
            points: [...m.mission.points],
        },
        coreValues: {
            title: m.coreValues.title,
            description: m.coreValues.description,
            items: m.coreValues.items.map((item) => ({ title: item.title, description: item.description })),
        },
        timeline: {
            title: m.timeline.title,
            description: m.timeline.description,
            items: m.timeline.items.map((item) => ({
                year: item.year,
                title: item.title,
                description: item.description,
            })),
        },
        stats: [
            { value: DEFAULT_STAT_VALUES[0], label: m.stats.experience },
            { value: DEFAULT_STAT_VALUES[1], label: m.stats.patients },
            { value: DEFAULT_STAT_VALUES[2], label: m.stats.doctors },
            { value: DEFAULT_STAT_VALUES[3], label: m.stats.departments },
        ],
        certificates: {
            title: m.certificates.title,
            description: m.certificates.description,
        },
    };
}

/** Fills sections that stored content may predate with the default copy. */
export function withAboutDefaults(content: StoredAboutPageContent, locale: string | undefined): AboutPageContent {
    return {
        ...content,
        certificates: content.certificates ?? getDefaultAboutContent(locale).certificates,
    };
}
