import { BadRequestException } from '@nestjs/common';
import {
  ensureAtLeastOneField,
  ensureNoUnknownKeys,
  ensureObject,
  readBoolean,
  readString,
  readStringArray,
  toNullableString,
} from '../../../common/validation/validation.util';
import { SLUG_MAX_LENGTH, SLUG_PATTERN } from '../../../common/seo/slug.util';
import { SEO_LIMITS } from '../seo.constants';

const LOCALIZED = ['Az', 'En', 'Ru'] as const;
const ID_MAX = 64;
// Search Console / Yandex tokens are opaque strings of these characters.
const VERIFICATION_PATTERN = /^[A-Za-z0-9_\-]+$/;

function fail(message: string): never {
  throw new BadRequestException({ code: 'VALIDATION_ERROR', message: `Validation failed: ${message}`, details: null });
}

/** Optional text: '' or null clears the field (stored as null); undefined leaves it unchanged. */
function readOptionalText(record: Record<string, unknown>, key: string, maxLength: number) {
  return toNullableString(readString(record, key, { nullable: true, maxLength }));
}

export type UpdateSeoEntryDto = {
  metaTitleAz?: string | null;
  metaTitleEn?: string | null;
  metaTitleRu?: string | null;
  metaDescriptionAz?: string | null;
  metaDescriptionEn?: string | null;
  metaDescriptionRu?: string | null;
  ogImageMediaId?: string | null;
  noindex?: boolean;
  /** Only for doctor/service/blog keys. */
  slug?: string;
};

const ENTRY_KEYS = [
  ...LOCALIZED.flatMap((l) => [`metaTitle${l}`, `metaDescription${l}`]),
  'ogImageMediaId',
  'noindex',
  'slug',
];

export function parseUpdateSeoEntryDto(body: unknown): UpdateSeoEntryDto {
  const record = ensureObject(body, 'seo entry payload');
  ensureNoUnknownKeys(record, ENTRY_KEYS, 'seo entry payload');
  ensureAtLeastOneField(record, ENTRY_KEYS, 'seo entry payload');

  const dto: UpdateSeoEntryDto = {};
  for (const l of LOCALIZED) {
    const title = readOptionalText(record, `metaTitle${l}`, SEO_LIMITS.metaTitle);
    const description = readOptionalText(record, `metaDescription${l}`, SEO_LIMITS.metaDescription);
    if (title !== undefined) dto[`metaTitle${l}`] = title;
    if (description !== undefined) dto[`metaDescription${l}`] = description;
  }

  const ogImageMediaId = readString(record, 'ogImageMediaId', { nullable: true, minLength: 1, maxLength: ID_MAX });
  if (ogImageMediaId !== undefined) dto.ogImageMediaId = ogImageMediaId;

  const noindex = readBoolean(record, 'noindex');
  if (noindex !== undefined && noindex !== null) dto.noindex = noindex;

  const slug = readString(record, 'slug', { minLength: 1, maxLength: SLUG_MAX_LENGTH });
  if (slug !== undefined && slug !== null) {
    if (!SLUG_PATTERN.test(slug)) {
      fail('"slug" may only contain lowercase latin letters, digits and single hyphens');
    }
    dto.slug = slug;
  }

  return dto;
}

export type UpdateSeoSettingsDto = {
  siteNameAz?: string | null;
  siteNameEn?: string | null;
  siteNameRu?: string | null;
  defaultDescriptionAz?: string | null;
  defaultDescriptionEn?: string | null;
  defaultDescriptionRu?: string | null;
  defaultOgImageMediaId?: string | null;
  googleVerification?: string | null;
  yandexVerification?: string | null;
  socialProfiles?: string[];
};

const SETTINGS_KEYS = [
  ...LOCALIZED.flatMap((l) => [`siteName${l}`, `defaultDescription${l}`]),
  'defaultOgImageMediaId',
  'googleVerification',
  'yandexVerification',
  'socialProfiles',
];

function readVerification(record: Record<string, unknown>, key: string) {
  const value = readOptionalText(record, key, SEO_LIMITS.verification);
  if (value && !VERIFICATION_PATTERN.test(value)) {
    fail(`"${key}" must be the verification token only (letters, digits, "-" and "_"), not the whole meta tag`);
  }
  return value;
}

export function parseUpdateSeoSettingsDto(body: unknown): UpdateSeoSettingsDto {
  const record = ensureObject(body, 'seo settings payload');
  ensureNoUnknownKeys(record, SETTINGS_KEYS, 'seo settings payload');
  ensureAtLeastOneField(record, SETTINGS_KEYS, 'seo settings payload');

  const dto: UpdateSeoSettingsDto = {};
  for (const l of LOCALIZED) {
    const name = readOptionalText(record, `siteName${l}`, SEO_LIMITS.siteName);
    const description = readOptionalText(record, `defaultDescription${l}`, SEO_LIMITS.defaultDescription);
    if (name !== undefined) dto[`siteName${l}`] = name;
    if (description !== undefined) dto[`defaultDescription${l}`] = description;
  }

  const image = readString(record, 'defaultOgImageMediaId', { nullable: true, minLength: 1, maxLength: ID_MAX });
  if (image !== undefined) dto.defaultOgImageMediaId = image;

  const google = readVerification(record, 'googleVerification');
  const yandex = readVerification(record, 'yandexVerification');
  if (google !== undefined) dto.googleVerification = google;
  if (yandex !== undefined) dto.yandexVerification = yandex;

  const profiles = readStringArray(record, 'socialProfiles', {
    maxItems: SEO_LIMITS.socialProfiles,
    itemMaxLength: 300,
  });
  if (profiles) {
    for (const url of profiles) {
      let parsed: URL;
      try {
        parsed = new URL(url);
      } catch {
        fail(`"socialProfiles" contains an invalid URL: ${url}`);
      }
      if (parsed.protocol !== 'https:') fail(`"socialProfiles" must use https: ${url}`);
    }
    dto.socialProfiles = profiles;
  }

  return dto;
}
