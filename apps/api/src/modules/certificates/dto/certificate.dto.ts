import {
  ensureAtLeastOneField,
  ensureNoUnknownKeys,
  ensureObject,
  readBoolean,
  readString,
  readStringArray,
  toOptionalBoolean,
  toOptionalString,
} from '../../../common/validation/validation.util';

const TITLE_MAX = 255;
const ID_MAX = 64;
export const CERTIFICATES_MAX = 200;

const CREATE_KEYS = ['titleAz', 'titleEn', 'titleRu', 'fileMediaId', 'previewMediaId', 'isPublished'] as const;
const UPDATE_KEYS = ['titleAz', 'titleEn', 'titleRu', 'previewMediaId', 'isPublished'] as const;

export type CreateCertificateDto = {
  titleAz: string;
  titleEn: string;
  titleRu: string;
  fileMediaId: string;
  previewMediaId: string | null;
  isPublished: boolean;
};

export type UpdateCertificateDto = {
  titleAz?: string;
  titleEn?: string;
  titleRu?: string;
  previewMediaId?: string | null;
  isPublished?: boolean;
};

export type ReorderCertificatesDto = {
  ids: string[];
};

export function parseCreateCertificateDto(body: unknown): CreateCertificateDto {
  const record = ensureObject(body, 'certificate payload');
  ensureNoUnknownKeys(record, CREATE_KEYS, 'certificate payload');

  const titleAz = readString(record, 'titleAz', { required: true, minLength: 1, maxLength: TITLE_MAX })!;

  return {
    titleAz,
    titleEn: readString(record, 'titleEn', { maxLength: TITLE_MAX }) || titleAz,
    titleRu: readString(record, 'titleRu', { maxLength: TITLE_MAX }) || titleAz,
    fileMediaId: readString(record, 'fileMediaId', { required: true, minLength: 1, maxLength: ID_MAX })!,
    previewMediaId: readString(record, 'previewMediaId', { nullable: true, minLength: 1, maxLength: ID_MAX }) ?? null,
    isPublished: readBoolean(record, 'isPublished') ?? true,
  };
}

export function parseUpdateCertificateDto(body: unknown): UpdateCertificateDto {
  const record = ensureObject(body, 'certificate payload');
  ensureNoUnknownKeys(record, UPDATE_KEYS, 'certificate payload');
  ensureAtLeastOneField(record, UPDATE_KEYS, 'certificate payload');

  return {
    titleAz: toOptionalString(readString(record, 'titleAz', { minLength: 1, maxLength: TITLE_MAX })),
    titleEn: toOptionalString(readString(record, 'titleEn', { minLength: 1, maxLength: TITLE_MAX })),
    titleRu: toOptionalString(readString(record, 'titleRu', { minLength: 1, maxLength: TITLE_MAX })),
    previewMediaId: readString(record, 'previewMediaId', { nullable: true, minLength: 1, maxLength: ID_MAX }),
    isPublished: toOptionalBoolean(readBoolean(record, 'isPublished')),
  };
}

export function parseReorderCertificatesDto(body: unknown): ReorderCertificatesDto {
  const record = ensureObject(body, 'certificate reorder payload');
  ensureNoUnknownKeys(record, ['ids'], 'certificate reorder payload');

  return {
    ids: readStringArray(record, 'ids', {
      required: true,
      minItems: 1,
      maxItems: CERTIFICATES_MAX,
      itemMaxLength: ID_MAX,
    })!,
  };
}
