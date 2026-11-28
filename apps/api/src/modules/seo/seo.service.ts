import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import {
  SlugEntityType,
  assignSlug,
  changeEntitySlug,
  isSlugAvailable,
  resolveEntityRef,
  slugSource,
} from '../../common/seo/slug.util';
import { UpdateSeoEntryDto, UpdateSeoSettingsDto } from './dto/seo.dto';
import {
  ENTITY_PATH_PREFIX,
  STATIC_SEO_PAGES,
  SeoKey,
  parseSeoKey,
} from './seo.constants';

type Locale = 'az' | 'en' | 'ru';

type SeoEntryRow = {
  key: string;
  metaTitleAz: string | null;
  metaTitleEn: string | null;
  metaTitleRu: string | null;
  metaDescriptionAz: string | null;
  metaDescriptionEn: string | null;
  metaDescriptionRu: string | null;
  noindex: boolean;
  ogImageMedia: { id: string; cdnUrl: string } | null;
  updatedAt: Date;
};

const SETTINGS_ID = 1;
// Share images must be rasters that social networks render.
const OG_IMAGE_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ENTRY_INCLUDE = { ogImageMedia: { select: { id: true, cdnUrl: true } } } as const;

function pick<T extends Record<string, unknown>>(row: T, field: string, locale: Locale): string | null {
  const suffix = locale === 'en' ? 'En' : locale === 'ru' ? 'Ru' : 'Az';
  const value = row[`${field}${suffix}`];
  return typeof value === 'string' && value.trim() ? value : null;
}

function normalizeLocale(raw: string | undefined): Locale {
  return raw === 'en' || raw === 'ru' ? raw : 'az';
}

@Injectable()
export class SeoService implements OnModuleInit {
  private readonly logger = new Logger(SeoService.name);

  constructor(private readonly prisma: PrismaService) {}

  /** Gives every existing doctor/service/blog post a slug (new rows get one on create). */
  async onModuleInit() {
    try {
      const created = await this.backfillSlugs();
      if (created > 0) this.logger.log(`Generated ${created} missing URL slug(s)`);
    } catch (error) {
      // Never block API start-up on this; public pages fall back to ids until the next start.
      this.logger.error(`Slug backfill failed: ${error instanceof Error ? error.message : error}`);
    }
  }

  async backfillSlugs(): Promise<number> {
    let created = 0;
    const sources: { type: SlugEntityType; rows: { id: string; name?: string; titleAz?: string }[] }[] = [
      { type: 'doctor', rows: await this.prisma.doctor.findMany({ where: { slug: null }, select: { id: true, name: true } }) },
      { type: 'service', rows: await this.prisma.service.findMany({ where: { slug: null }, select: { id: true, titleAz: true } }) },
      { type: 'blog', rows: await this.prisma.blogPost.findMany({ where: { slug: null }, select: { id: true, titleAz: true } }) },
    ];

    for (const { type, rows } of sources) {
      for (const row of rows) {
        await assignSlug(this.prisma, type, row.id, slugSource(type, row));
        created += 1;
      }
    }
    return created;
  }

  // ---------- public ----------

  async getPublicSettings(localeRaw?: string) {
    const locale = normalizeLocale(localeRaw);
    const settings = await this.findSettings();
    return {
      siteName: settings ? pick(settings, 'siteName', locale) : null,
      defaultDescription: settings ? pick(settings, 'defaultDescription', locale) : null,
      defaultOgImageUrl: settings?.defaultOgImageMedia?.cdnUrl ?? null,
      googleVerification: settings?.googleVerification ?? null,
      yandexVerification: settings?.yandexVerification ?? null,
      socialProfiles: this.readProfiles(settings?.socialProfiles),
    };
  }

  async getPublicEntry(keyRaw: string, localeRaw?: string) {
    const locale = normalizeLocale(localeRaw);
    if (!parseSeoKey(keyRaw)) {
      throw new BadRequestException({ code: 'SEO_INVALID_KEY', message: 'Unknown SEO key', details: null });
    }
    const entry = await this.findEntry(keyRaw);
    return {
      title: entry ? pick(entry, 'metaTitle', locale) : null,
      description: entry ? pick(entry, 'metaDescription', locale) : null,
      ogImageUrl: entry?.ogImageMedia?.cdnUrl ?? null,
      noindex: entry?.noindex ?? false,
    };
  }

  /** Everything the sitemap needs in one call: published entities with slugs and noindex flags. */
  async getSitemapData() {
    const [entries, doctors, services, posts] = await Promise.all([
      this.prisma.seoEntry.findMany({ where: { noindex: true }, select: { key: true } }),
      this.prisma.doctor.findMany({ where: { isPublished: true }, select: { id: true, slug: true, updatedAt: true }, orderBy: { sortOrder: 'asc' } }),
      this.prisma.service.findMany({ where: { isPublished: true }, select: { id: true, slug: true, updatedAt: true }, orderBy: { sortOrder: 'asc' } }),
      this.prisma.blogPost.findMany({ where: { published: true }, select: { id: true, slug: true, updatedAt: true }, orderBy: { sortOrder: 'asc' } }),
    ]);
    const noindex = new Set(entries.map((entry) => entry.key));
    const toItems = (type: SlugEntityType, rows: { id: string; slug: string | null; updatedAt: Date }[]) =>
      rows
        .filter((row) => !noindex.has(`${type}:${row.id}`))
        .map((row) => ({ slug: row.slug ?? row.id, updatedAt: row.updatedAt.toISOString() }));

    return {
      pages: STATIC_SEO_PAGES.filter((page) => !noindex.has(`page:${page.name}`)).map((page) => page.path),
      doctors: toItems('doctor', doctors),
      services: toItems('service', services),
      blog: toItems('blog', posts),
    };
  }

  /**
   * Canonical slug for a URL segment (current slug, old slug or id) of a published entity.
   * Used by the web middleware to answer old URLs with a real HTTP 308.
   */
  async resolvePublicSlug(typeRaw: string, value: string): Promise<{ slug: string }> {
    const type = (['doctor', 'service', 'blog'] as const).find((t) => t === typeRaw);
    const ref = type && value ? await resolveEntityRef(this.prisma, type, value) : null;
    if (ref && type) {
      const published = type === 'blog'
        ? await this.prisma.blogPost.count({ where: { id: ref.id, published: true } })
        : await this.entityDelegate(type).count({ where: { id: ref.id, isPublished: true } });
      if (published > 0) return { slug: ref.slug };
    }
    throw new NotFoundException({ code: 'SEO_SLUG_NOT_FOUND', message: 'Not found', details: null });
  }

  // ---------- admin ----------

  async getSettingsAdmin() {
    const settings = await this.findSettings();
    return {
      siteNameAz: settings?.siteNameAz ?? null,
      siteNameEn: settings?.siteNameEn ?? null,
      siteNameRu: settings?.siteNameRu ?? null,
      defaultDescriptionAz: settings?.defaultDescriptionAz ?? null,
      defaultDescriptionEn: settings?.defaultDescriptionEn ?? null,
      defaultDescriptionRu: settings?.defaultDescriptionRu ?? null,
      defaultOgImage: settings?.defaultOgImageMedia
        ? { id: settings.defaultOgImageMedia.id, url: settings.defaultOgImageMedia.cdnUrl }
        : null,
      googleVerification: settings?.googleVerification ?? null,
      yandexVerification: settings?.yandexVerification ?? null,
      socialProfiles: this.readProfiles(settings?.socialProfiles),
    };
  }

  async updateSettings(dto: UpdateSeoSettingsDto) {
    if (dto.defaultOgImageMediaId) {
      await this.assertOgImage(dto.defaultOgImageMediaId);
    }
    await this.prisma.seoSettings.upsert({
      where: { id: SETTINGS_ID },
      create: { id: SETTINGS_ID, ...dto },
      update: dto,
    });
    return this.getSettingsAdmin();
  }

  /** Every SEO-able page and entity with a summary of what is filled in, for the admin overview table. */
  async getOverview() {
    const [entries, doctors, services, posts] = await Promise.all([
      this.prisma.seoEntry.findMany({ include: ENTRY_INCLUDE }),
      this.prisma.doctor.findMany({ select: { id: true, slug: true, name: true, isPublished: true }, orderBy: { sortOrder: 'asc' } }),
      this.prisma.service.findMany({ select: { id: true, slug: true, titleAz: true, isPublished: true }, orderBy: { sortOrder: 'asc' } }),
      this.prisma.blogPost.findMany({ select: { id: true, slug: true, titleAz: true, published: true }, orderBy: { sortOrder: 'asc' } }),
    ]);
    const byKey = new Map(entries.map((entry) => [entry.key, entry as SeoEntryRow]));

    const row = (key: string, group: string, label: string, path: string, isPublished: boolean, slug: string | null) => ({
      key,
      group,
      label,
      path,
      slug,
      isPublished,
      ...this.summarize(byKey.get(key)),
    });

    return [
      ...STATIC_SEO_PAGES.map((page) => row(`page:${page.name}`, 'page', page.label, page.path, true, null)),
      ...doctors.map((d) => row(`doctor:${d.id}`, 'doctor', d.name, `${ENTITY_PATH_PREFIX.doctor}/${d.slug ?? d.id}`, d.isPublished, d.slug)),
      ...services.map((s) => row(`service:${s.id}`, 'service', s.titleAz, `${ENTITY_PATH_PREFIX.service}/${s.slug ?? s.id}`, s.isPublished, s.slug)),
      ...posts.map((p) => row(`blog:${p.id}`, 'blog', p.titleAz, `${ENTITY_PATH_PREFIX.blog}/${p.slug ?? p.id}`, p.published, p.slug)),
    ];
  }

  async getEntryAdmin(keyRaw: string) {
    const key = this.requireKey(keyRaw);
    const target = await this.describeTarget(key);
    const entry = await this.findEntry(keyRaw);
    return {
      key: keyRaw,
      ...target,
      metaTitleAz: entry?.metaTitleAz ?? null,
      metaTitleEn: entry?.metaTitleEn ?? null,
      metaTitleRu: entry?.metaTitleRu ?? null,
      metaDescriptionAz: entry?.metaDescriptionAz ?? null,
      metaDescriptionEn: entry?.metaDescriptionEn ?? null,
      metaDescriptionRu: entry?.metaDescriptionRu ?? null,
      ogImage: entry?.ogImageMedia ? { id: entry.ogImageMedia.id, url: entry.ogImageMedia.cdnUrl } : null,
      noindex: entry?.noindex ?? false,
    };
  }

  async updateEntry(keyRaw: string, dto: UpdateSeoEntryDto) {
    const key = this.requireKey(keyRaw);
    await this.describeTarget(key); // 404 for unknown entities
    const { slug, ...fields } = dto;

    // Validate everything before writing anything, so a rejected request never leaves a half-applied
    // change (e.g. a new URL saved while the titles were rejected).
    if (slug !== undefined && key.kind !== 'entity') {
      throw new BadRequestException({ code: 'SEO_SLUG_NOT_SUPPORTED', message: 'Static pages have fixed URLs', details: null });
    }
    if (slug !== undefined && key.kind === 'entity' && !(await isSlugAvailable(this.prisma, key.type, slug, key.id))) {
      throw this.slugTaken(slug);
    }
    if (fields.ogImageMediaId) {
      await this.assertOgImage(fields.ogImageMediaId);
    }

    if (slug !== undefined && key.kind === 'entity') {
      // Re-checked under the slug lock; a concurrent change could have taken it since the check above.
      const result = await changeEntitySlug(this.prisma, key.type, key.id, slug);
      if (result === 'taken') throw this.slugTaken(slug);
      if (result === 'missing') {
        throw new NotFoundException({ code: 'SEO_TARGET_NOT_FOUND', message: 'Record not found', details: null });
      }
    }

    if (Object.keys(fields).length > 0) {
      await this.prisma.seoEntry.upsert({
        where: { key: keyRaw },
        create: { key: keyRaw, ...fields },
        update: fields,
      });
    }

    return this.getEntryAdmin(keyRaw);
  }

  private slugTaken(slug: string) {
    return new ConflictException({ code: 'SEO_SLUG_TAKEN', message: 'This URL is already used by another record', details: { slug } });
  }


  // ---------- helpers ----------

  private summarize(entry: SeoEntryRow | undefined) {
    const locales: Locale[] = ['az', 'en', 'ru'];
    return {
      hasTitle: Object.fromEntries(locales.map((l) => [l, Boolean(entry && pick(entry, 'metaTitle', l))])),
      hasDescription: Object.fromEntries(locales.map((l) => [l, Boolean(entry && pick(entry, 'metaDescription', l))])),
      hasOgImage: Boolean(entry?.ogImageMedia),
      noindex: entry?.noindex ?? false,
      updatedAt: entry?.updatedAt ?? null,
    };
  }

  private requireKey(keyRaw: string): SeoKey {
    const key = parseSeoKey(keyRaw);
    if (!key) {
      throw new BadRequestException({ code: 'SEO_INVALID_KEY', message: 'Unknown SEO key', details: { key: keyRaw } });
    }
    return key;
  }

  /** Label, URL path and slug of the page/entity a key points to (404 when the entity is gone). */
  private async describeTarget(key: SeoKey): Promise<{ label: string; path: string; slug: string | null; group: string }> {
    if (key.kind === 'page') {
      const page = STATIC_SEO_PAGES.find((p) => p.name === key.name)!;
      return { label: page.label, path: page.path, slug: null, group: 'page' };
    }

    const select = key.type === 'doctor' ? { slug: true, name: true } : { slug: true, titleAz: true };
    const entity = await this.entityDelegate(key.type).findUnique({ where: { id: key.id }, select });
    if (!entity) {
      throw new NotFoundException({ code: 'SEO_TARGET_NOT_FOUND', message: 'Record not found', details: null });
    }
    return {
      label: entity.name ?? entity.titleAz,
      path: `${ENTITY_PATH_PREFIX[key.type]}/${entity.slug ?? key.id}`,
      slug: entity.slug ?? null,
      group: key.type,
    };
  }

  private async assertOgImage(mediaId: string) {
    const media = await this.prisma.media.findUnique({ where: { id: mediaId }, select: { mimeType: true } });
    if (!media || !OG_IMAGE_MIME_TYPES.has(media.mimeType)) {
      throw new BadRequestException({
        code: 'SEO_INVALID_OG_IMAGE',
        message: 'Share image must be an uploaded JPG, PNG or WEBP image',
        details: null,
      });
    }
  }

  private findEntry(key: string) {
    return this.prisma.seoEntry.findUnique({ where: { key }, include: ENTRY_INCLUDE }) as Promise<SeoEntryRow | null>;
  }

  private findSettings() {
    return this.prisma.seoSettings.findUnique({
      where: { id: SETTINGS_ID },
      include: { defaultOgImageMedia: { select: { id: true, cdnUrl: true } } },
    });
  }

  private readProfiles(value: unknown): string[] {
    return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
  }

  private entityDelegate(type: SlugEntityType): any {
    return type === 'doctor' ? this.prisma.doctor : type === 'service' ? this.prisma.service : this.prisma.blogPost;
  }
}
