import azMessages from '../../messages/az.json';
import enMessages from '../../messages/en.json';
import ruMessages from '../../messages/ru.json';

export type HomeLocale = 'az' | 'en' | 'ru';

export const HOME_LOCALES: HomeLocale[] = ['az', 'en', 'ru'];

// Must match HOME_LIMITS in apps/api/src/modules/content/dto/home.dto.ts — keeps text inside the layout.
export const HOME_STATS_COUNT = 3;
export const HOME_LIMITS = {
    badge: 30,
    button: 24,
    heroTitle: 60,
    heroDescription: 200,
    cardTitle: 40,
    cardDescription: 100,
    sectionTitle: 70,
    sectionDescription: 240,
    statValue: 7,
    statLabel: 20,
} as const;

// Shipped banner used until an admin uploads one.
export const DEFAULT_HERO_IMAGE = '/main_banner.png';

type TitledSection = { title: string; description: string };

export type HomeStat = { value: string; label: string };

export type HomePageContent = {
    hero: {
        badge: string;
        title: string;
        description: string;
        ctaLabel: string;
    };
    stats: HomeStat[];
    checkupCard: TitledSection;
    services: { title: string };
    doctors: TitledSection;
    checkups: TitledSection;
    appointment: TitledSection;
};

const MESSAGES = {
    az: azMessages.HomePage.content,
    en: enMessages.HomePage.content,
    ru: ruMessages.HomePage.content,
} satisfies Record<HomeLocale, HomePageContent>;

export function toHomeLocale(locale: string | undefined): HomeLocale {
    return locale === 'en' || locale === 'ru' ? locale : 'az';
}

/** Copy from the translation files; shown until an admin saves the page and as an API fallback. */
export function getDefaultHomeContent(locale: string | undefined): HomePageContent {
    // structuredClone so callers can mutate (e.g. admin drafts) without touching the imported JSON.
    return structuredClone(MESSAGES[toHomeLocale(locale)]);
}
