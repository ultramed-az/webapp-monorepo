import {
  UnknownRecord,
  ensureNoUnknownKeys,
  ensureObject,
  readObjectArray,
  readString,
} from '../../../common/validation/validation.util';
import { readNestedObject, requiredText } from './about.dto';

export const HOME_PAGE_SLUG = 'home';

// Per-field limits keep admin text inside the existing layout (sized against the shipped copy,
// which is roughly half of each limit). Mirrored in apps/web/src/lib/home-content.ts.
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
const ID_MAX = 64;

type TitledSection = { title: string; description: string };

export type HomeStatDto = { value: string; label: string };

export type HomeContentDto = {
  hero: {
    badge: string;
    title: string;
    description: string;
    ctaLabel: string;
  };
  stats: HomeStatDto[];
  checkupCard: TitledSection;
  services: { title: string };
  doctors: TitledSection;
  checkups: TitledSection;
  appointment: TitledSection;
};

/** Stored in ContentPage.blocksXx; the hero title/description live in the title/description columns. */
export type HomeBlocksDto = Omit<HomeContentDto, 'hero'> & {
  hero: Pick<HomeContentDto['hero'], 'badge' | 'ctaLabel'>;
};

export type UpdateHomePageDto = {
  az: HomeContentDto;
  en: HomeContentDto;
  ru: HomeContentDto;
  /** null removes the custom banner and falls back to the bundled image. */
  heroImageMediaId: string | null;
};

function parseTitledSection(
  record: UnknownRecord,
  key: string,
  context: string,
  limits: { title: number; description: number } = {
    title: HOME_LIMITS.sectionTitle,
    description: HOME_LIMITS.sectionDescription,
  },
): TitledSection {
  const value = readNestedObject(record, key, context);
  ensureNoUnknownKeys(value, ['title', 'description'], `${context}.${key}`);
  return {
    title: requiredText(value, 'title', limits.title),
    description: requiredText(value, 'description', limits.description),
  };
}

export function parseHomeContent(body: unknown, context: string): HomeContentDto {
  const record = ensureObject(body, context);
  ensureNoUnknownKeys(
    record,
    ['hero', 'stats', 'checkupCard', 'services', 'doctors', 'checkups', 'appointment'],
    context,
  );

  const hero = readNestedObject(record, 'hero', context);
  ensureNoUnknownKeys(hero, ['badge', 'title', 'description', 'ctaLabel'], `${context}.hero`);

  const services = readNestedObject(record, 'services', context);
  ensureNoUnknownKeys(services, ['title'], `${context}.services`);

  const stats = readObjectArray(record, 'stats', {
    required: true,
    minItems: HOME_STATS_COUNT,
    maxItems: HOME_STATS_COUNT,
  })!;

  return {
    hero: {
      badge: requiredText(hero, 'badge', HOME_LIMITS.badge),
      title: requiredText(hero, 'title', HOME_LIMITS.heroTitle),
      description: requiredText(hero, 'description', HOME_LIMITS.heroDescription),
      ctaLabel: requiredText(hero, 'ctaLabel', HOME_LIMITS.button),
    },
    stats: stats.map((item, index) => {
      ensureNoUnknownKeys(item, ['value', 'label'], `${context}.stats[${index}]`);
      return {
        value: requiredText(item, 'value', HOME_LIMITS.statValue),
        label: requiredText(item, 'label', HOME_LIMITS.statLabel),
      };
    }),
    checkupCard: parseTitledSection(record, 'checkupCard', context, {
      title: HOME_LIMITS.cardTitle,
      description: HOME_LIMITS.cardDescription,
    }),
    services: { title: requiredText(services, 'title', HOME_LIMITS.sectionTitle) },
    doctors: parseTitledSection(record, 'doctors', context),
    checkups: parseTitledSection(record, 'checkups', context),
    appointment: parseTitledSection(record, 'appointment', context),
  };
}

export function parseUpdateHomePageDto(body: unknown): UpdateHomePageDto {
  const record = ensureObject(body, 'home page payload');
  ensureNoUnknownKeys(record, ['az', 'en', 'ru', 'heroImageMediaId'], 'home page payload');

  const heroImageMediaId = readString(record, 'heroImageMediaId', {
    nullable: true,
    minLength: 1,
    maxLength: ID_MAX,
  });

  return {
    az: parseHomeContent(readNestedObject(record, 'az', 'home page payload'), 'az'),
    en: parseHomeContent(readNestedObject(record, 'en', 'home page payload'), 'en'),
    ru: parseHomeContent(readNestedObject(record, 'ru', 'home page payload'), 'ru'),
    heroImageMediaId: heroImageMediaId ?? null,
  };
}

/** Re-validates stored blocks; malformed or outdated data yields null so the web falls back to defaults. */
export function readStoredHomeContent(
  title: string,
  description: string,
  blocks: unknown,
): HomeContentDto | null {
  if (!blocks || typeof blocks !== 'object' || Array.isArray(blocks)) {
    return null;
  }

  const stored = blocks as UnknownRecord;
  const hero = stored.hero && typeof stored.hero === 'object' ? (stored.hero as UnknownRecord) : {};

  try {
    return parseHomeContent({ ...stored, hero: { ...hero, title, description } }, 'stored');
  } catch {
    return null;
  }
}

export function splitHomeContent(content: HomeContentDto): {
  title: string;
  description: string;
  blocks: HomeBlocksDto;
} {
  const { hero, ...rest } = content;
  return {
    title: hero.title,
    description: hero.description,
    blocks: { ...rest, hero: { badge: hero.badge, ctaLabel: hero.ctaLabel } },
  };
}
