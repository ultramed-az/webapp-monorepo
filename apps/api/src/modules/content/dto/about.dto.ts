import { BadRequestException } from '@nestjs/common';
import {
  UnknownRecord,
  ensureNoUnknownKeys,
  ensureObject,
  readObjectArray,
  readString,
  readStringArray,
} from '../../../common/validation/validation.util';

export const ABOUT_PAGE_SLUG = 'about';

// Fixed counts keep the public page layout intact (3-column values grid, 4-column stats row).
export const ABOUT_CORE_VALUES_COUNT = 3;
export const ABOUT_STATS_COUNT = 4;
export const ABOUT_MISSION_POINTS_MAX = 8;
export const ABOUT_TIMELINE_ITEMS_MAX = 12;
// Stat values render in a large display font (2 columns on mobile); 5 characters is the most that stays on one line.
export const ABOUT_STAT_VALUE_MAX = 5;

const SHORT_TEXT_MAX = 255;
const LONG_TEXT_MAX = 5000;

export type AboutCoreValueDto = {
  title: string;
  description: string;
};

export type AboutTimelineItemDto = {
  year: string;
  title: string;
  description: string;
};

export type AboutStatDto = {
  value: string;
  label: string;
};

export type AboutContentDto = {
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
    items: AboutCoreValueDto[];
  };
  timeline: {
    title: string;
    description: string;
    items: AboutTimelineItemDto[];
  };
  stats: AboutStatDto[];
  /** Optional so content saved before the certificates section existed stays valid. */
  certificates?: {
    title: string;
    description: string;
  };
};

/** Everything except the hero, which is stored in ContentPage title/description columns. */
export type AboutBlocksDto = Omit<AboutContentDto, 'heroTitle' | 'heroDescription'>;

export type UpdateAboutPageDto = {
  az: AboutContentDto;
  en: AboutContentDto;
  ru: AboutContentDto;
};

function fail(message: string): never {
  throw new BadRequestException({
    code: 'VALIDATION_ERROR',
    message: `Validation failed: ${message}`,
    details: null,
  });
}

export function requiredText(record: UnknownRecord, key: string, maxLength: number): string {
  return readString(record, key, { required: true, minLength: 1, maxLength })!;
}

export function readNestedObject(record: UnknownRecord, key: string, context: string): UnknownRecord {
  if (!Object.prototype.hasOwnProperty.call(record, key)) {
    fail(`"${context}.${key}" is required`);
  }
  return ensureObject(record[key], `${context}.${key}`);
}

function parseMission(value: UnknownRecord, context: string): AboutContentDto['mission'] {
  ensureNoUnknownKeys(value, ['badge', 'title', 'description', 'points'], context);
  return {
    badge: requiredText(value, 'badge', SHORT_TEXT_MAX),
    title: requiredText(value, 'title', SHORT_TEXT_MAX),
    description: requiredText(value, 'description', LONG_TEXT_MAX),
    points: readStringArray(value, 'points', {
      required: true,
      minItems: 1,
      maxItems: ABOUT_MISSION_POINTS_MAX,
      itemMaxLength: 500,
    })!,
  };
}

function parseCoreValues(value: UnknownRecord, context: string): AboutContentDto['coreValues'] {
  ensureNoUnknownKeys(value, ['title', 'description', 'items'], context);
  const items = readObjectArray(value, 'items', {
    required: true,
    minItems: ABOUT_CORE_VALUES_COUNT,
    maxItems: ABOUT_CORE_VALUES_COUNT,
  })!;

  return {
    title: requiredText(value, 'title', SHORT_TEXT_MAX),
    description: requiredText(value, 'description', LONG_TEXT_MAX),
    items: items.map((item, index) => {
      ensureNoUnknownKeys(item, ['title', 'description'], `${context}.items[${index}]`);
      return {
        title: requiredText(item, 'title', SHORT_TEXT_MAX),
        description: requiredText(item, 'description', LONG_TEXT_MAX),
      };
    }),
  };
}

function parseTimeline(value: UnknownRecord, context: string): AboutContentDto['timeline'] {
  ensureNoUnknownKeys(value, ['title', 'description', 'items'], context);
  const items = readObjectArray(value, 'items', {
    required: true,
    minItems: 1,
    maxItems: ABOUT_TIMELINE_ITEMS_MAX,
  })!;

  return {
    title: requiredText(value, 'title', SHORT_TEXT_MAX),
    description: requiredText(value, 'description', LONG_TEXT_MAX),
    items: items.map((item, index) => {
      ensureNoUnknownKeys(item, ['year', 'title', 'description'], `${context}.items[${index}]`);
      return {
        year: requiredText(item, 'year', 100),
        title: requiredText(item, 'title', SHORT_TEXT_MAX),
        description: requiredText(item, 'description', LONG_TEXT_MAX),
      };
    }),
  };
}

function parseCertificatesSection(
  record: UnknownRecord,
  context: string,
): AboutContentDto['certificates'] {
  if (!Object.prototype.hasOwnProperty.call(record, 'certificates')) {
    return undefined;
  }
  const value = readNestedObject(record, 'certificates', context);
  ensureNoUnknownKeys(value, ['title', 'description'], `${context}.certificates`);
  return {
    title: requiredText(value, 'title', SHORT_TEXT_MAX),
    description: requiredText(value, 'description', LONG_TEXT_MAX),
  };
}

function parseStats(record: UnknownRecord, context: string): AboutStatDto[] {
  const items = readObjectArray(record, 'stats', {
    required: true,
    minItems: ABOUT_STATS_COUNT,
    maxItems: ABOUT_STATS_COUNT,
  })!;

  return items.map((item, index) => {
    ensureNoUnknownKeys(item, ['value', 'label'], `${context}.stats[${index}]`);
    return {
      value: requiredText(item, 'value', ABOUT_STAT_VALUE_MAX),
      label: requiredText(item, 'label', SHORT_TEXT_MAX),
    };
  });
}

export function parseAboutContent(body: unknown, context: string): AboutContentDto {
  const record = ensureObject(body, context);
  ensureNoUnknownKeys(
    record,
    ['heroTitle', 'heroDescription', 'mission', 'coreValues', 'timeline', 'stats', 'certificates'],
    context,
  );

  return {
    heroTitle: requiredText(record, 'heroTitle', SHORT_TEXT_MAX),
    heroDescription: requiredText(record, 'heroDescription', LONG_TEXT_MAX),
    mission: parseMission(readNestedObject(record, 'mission', context), `${context}.mission`),
    coreValues: parseCoreValues(readNestedObject(record, 'coreValues', context), `${context}.coreValues`),
    timeline: parseTimeline(readNestedObject(record, 'timeline', context), `${context}.timeline`),
    stats: parseStats(record, context),
    certificates: parseCertificatesSection(record, context),
  };
}

export function parseUpdateAboutPageDto(body: unknown): UpdateAboutPageDto {
  const record = ensureObject(body, 'about page payload');
  ensureNoUnknownKeys(record, ['az', 'en', 'ru'], 'about page payload');

  return {
    az: parseAboutContent(readNestedObject(record, 'az', 'about page payload'), 'az'),
    en: parseAboutContent(readNestedObject(record, 'en', 'about page payload'), 'en'),
    ru: parseAboutContent(readNestedObject(record, 'ru', 'about page payload'), 'ru'),
  };
}

/**
 * Re-validates blocks read back from the database. Returns null for missing or
 * malformed data so callers can fall back to default content instead of failing.
 */
export function readStoredAboutContent(
  heroTitle: string,
  heroDescription: string,
  blocks: unknown,
): AboutContentDto | null {
  if (!blocks || typeof blocks !== 'object' || Array.isArray(blocks)) {
    return null;
  }

  try {
    return parseAboutContent({ ...(blocks as UnknownRecord), heroTitle, heroDescription }, 'stored');
  } catch {
    return null;
  }
}

export function splitAboutContent(content: AboutContentDto): {
  title: string;
  description: string;
  blocks: AboutBlocksDto;
} {
  const { heroTitle, heroDescription, ...blocks } = content;
  return { title: heroTitle, description: heroDescription, blocks };
}
