import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import {
  CreateContentPageDto,
  CreateTestimonialDto,
  UpdateContentPageDto,
  UpdateTestimonialDto,
} from './dto/content.dto';
import {
  ABOUT_PAGE_SLUG,
  AboutContentDto,
  UpdateAboutPageDto,
  readStoredAboutContent,
  splitAboutContent,
} from './dto/about.dto';
import {
  HOME_PAGE_SLUG,
  HomeContentDto,
  UpdateHomePageDto,
  readStoredHomeContent,
  splitHomeContent,
} from './dto/home.dto';

// Banner images are photos; SVG is excluded so the hero always gets a raster image.
const HERO_IMAGE_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/avif']);

type SupportedLocale = 'az' | 'en' | 'ru';
type SectionItem = { title: string; content: string };
type StoredContentPage = {
  titleAz: string;
  titleEn: string;
  titleRu: string;
  descriptionAz: string;
  descriptionEn: string;
  descriptionRu: string;
  blocksAz: unknown;
  blocksEn: unknown;
  blocksRu: unknown;
};

@Injectable()
export class ContentService {
  constructor(private readonly prisma: PrismaService) {}

  async getTestimonialsAdmin() {
    return this.prisma.testimonial.findMany({
      orderBy: [{ createdAt: 'desc' }],
    });
  }

  async getPagesAdmin() {
    return (this.prisma as any).contentPage.findMany({
      orderBy: [{ slug: 'asc' }],
    });
  }

  async getPageBySlugAdmin(slug: string) {
    return (this.prisma as any).contentPage.findUnique({
      where: { slug },
    });
  }

  async getTestimonials(localeRaw: string) {
    const locale = this.normalizeLocale(localeRaw);
    const page = await (this.prisma as any).contentPage.findUnique({
      where: { slug: 'testimonials' },
    });

    if (!page) {
      throw new NotFoundException('Testimonials page content not found');
    }

    const testimonials = await this.prisma.testimonial.findMany({
      orderBy: [{ id: 'asc' }],
    });

    return {
      title: this.pickLocalizedPageField(page, 'title', locale),
      description: this.pickLocalizedPageField(page, 'description', locale),
      items: testimonials.map((testimonial) => ({
        id: testimonial.id,
        name: testimonial.name,
        role: this.pickLocalizedTestimonialField(testimonial, 'role', locale),
        quote: this.pickLocalizedTestimonialField(testimonial, 'comment', locale),
        rating: testimonial.rating,
      })),
    };
  }

  async getPrivacyPolicy(localeRaw: string) {
    return this.getSectionPage('privacy-policy', localeRaw);
  }

  async getTermsOfService(localeRaw: string) {
    return this.getSectionPage('terms-of-service', localeRaw);
  }

  /** Public about page content. `content` is null when nothing is stored yet (web falls back to defaults). */
  async getAboutPage(localeRaw: string): Promise<{ content: AboutContentDto | null }> {
    const locale = this.normalizeLocale(localeRaw);
    const page = await this.findAboutPage();
    return { content: page ? this.readAboutLocale(page, locale) : null };
  }

  async getAboutPageAdmin(): Promise<Record<SupportedLocale, AboutContentDto | null>> {
    const page = await this.findAboutPage();
    return {
      az: page ? this.readAboutLocale(page, 'az') : null,
      en: page ? this.readAboutLocale(page, 'en') : null,
      ru: page ? this.readAboutLocale(page, 'ru') : null,
    };
  }

  async updateAboutPage(data: UpdateAboutPageDto) {
    const az = splitAboutContent(data.az);
    const en = splitAboutContent(data.en);
    const ru = splitAboutContent(data.ru);
    const fields = {
      titleAz: az.title,
      titleEn: en.title,
      titleRu: ru.title,
      descriptionAz: az.description,
      descriptionEn: en.description,
      descriptionRu: ru.description,
      blocksAz: az.blocks,
      blocksEn: en.blocks,
      blocksRu: ru.blocks,
    };

    await (this.prisma as any).contentPage.upsert({
      where: { slug: ABOUT_PAGE_SLUG },
      create: { slug: ABOUT_PAGE_SLUG, ...fields },
      update: fields,
    });

    return this.getAboutPageAdmin();
  }

  /** Public home content; `content` is null until an admin saves it (web falls back to defaults). */
  async getHomePage(localeRaw: string): Promise<{ content: HomeContentDto | null; heroImageUrl: string | null }> {
    const locale = this.normalizeLocale(localeRaw);
    const page = await this.findHomePage();
    return {
      content: page ? this.readHomeLocale(page, locale) : null,
      heroImageUrl: page?.imageMedia?.cdnUrl ?? null,
    };
  }

  async getHomePageAdmin() {
    const page = await this.findHomePage();
    return {
      az: page ? this.readHomeLocale(page, 'az') : null,
      en: page ? this.readHomeLocale(page, 'en') : null,
      ru: page ? this.readHomeLocale(page, 'ru') : null,
      heroImage: page?.imageMedia ? { id: page.imageMedia.id, url: page.imageMedia.cdnUrl } : null,
    };
  }

  async updateHomePage(data: UpdateHomePageDto) {
    if (data.heroImageMediaId) {
      const media = await this.prisma.media.findUnique({
        where: { id: data.heroImageMediaId },
        select: { mimeType: true },
      });
      if (!media || !HERO_IMAGE_MIME_TYPES.has(media.mimeType)) {
        throw new BadRequestException({
          code: 'HOME_INVALID_HERO_IMAGE',
          message: 'heroImageMediaId must reference an uploaded JPG, PNG, WEBP or AVIF image',
          details: null,
        });
      }
    }

    const az = splitHomeContent(data.az);
    const en = splitHomeContent(data.en);
    const ru = splitHomeContent(data.ru);
    const fields = {
      titleAz: az.title,
      titleEn: en.title,
      titleRu: ru.title,
      descriptionAz: az.description,
      descriptionEn: en.description,
      descriptionRu: ru.description,
      blocksAz: az.blocks,
      blocksEn: en.blocks,
      blocksRu: ru.blocks,
      imageMediaId: data.heroImageMediaId,
    };

    await (this.prisma as any).contentPage.upsert({
      where: { slug: HOME_PAGE_SLUG },
      create: { slug: HOME_PAGE_SLUG, ...fields },
      update: fields,
    });

    return this.getHomePageAdmin();
  }

  async createTestimonial(data: CreateTestimonialDto) {
    return this.prisma.testimonial.create({ data });
  }

  async updateTestimonial(id: string, data: UpdateTestimonialDto) {
    return this.prisma.testimonial.update({
      where: { id },
      data,
    });
  }

  async removeTestimonial(id: string) {
    return this.prisma.testimonial.delete({
      where: { id },
    });
  }

  async createPage(data: CreateContentPageDto) {
    return (this.prisma as any).contentPage.create({ data });
  }

  async updatePage(slug: string, data: UpdateContentPageDto) {
    return (this.prisma as any).contentPage.update({
      where: { slug },
      data,
    });
  }

  async removePage(slug: string) {
    return (this.prisma as any).contentPage.delete({
      where: { slug },
    });
  }

  private async getSectionPage(slug: 'privacy-policy' | 'terms-of-service', localeRaw: string) {
    const locale = this.normalizeLocale(localeRaw);
    const page = await (this.prisma as any).contentPage.findUnique({
      where: { slug },
    });

    if (!page) {
      throw new NotFoundException(`${slug} content not found`);
    }

    return {
      title: this.pickLocalizedPageField(page, 'title', locale),
      description: this.pickLocalizedPageField(page, 'description', locale),
      sections: this.pickLocalizedSections(page, locale),
    };
  }

  private async findAboutPage(): Promise<StoredContentPage | null> {
    return (this.prisma as any).contentPage.findUnique({
      where: { slug: ABOUT_PAGE_SLUG },
    });
  }

  private async findHomePage(): Promise<
    (StoredContentPage & { imageMedia: { id: string; cdnUrl: string } | null }) | null
  > {
    return (this.prisma as any).contentPage.findUnique({
      where: { slug: HOME_PAGE_SLUG },
      include: { imageMedia: { select: { id: true, cdnUrl: true } } },
    });
  }

  private readHomeLocale(page: StoredContentPage, locale: SupportedLocale): HomeContentDto | null {
    if (locale === 'en') return readStoredHomeContent(page.titleEn, page.descriptionEn, page.blocksEn);
    if (locale === 'ru') return readStoredHomeContent(page.titleRu, page.descriptionRu, page.blocksRu);
    return readStoredHomeContent(page.titleAz, page.descriptionAz, page.blocksAz);
  }

  private readAboutLocale(page: StoredContentPage, locale: SupportedLocale): AboutContentDto | null {
    if (locale === 'en') return readStoredAboutContent(page.titleEn, page.descriptionEn, page.blocksEn);
    if (locale === 'ru') return readStoredAboutContent(page.titleRu, page.descriptionRu, page.blocksRu);
    return readStoredAboutContent(page.titleAz, page.descriptionAz, page.blocksAz);
  }

  private normalizeLocale(locale: string): SupportedLocale {
    if (locale === 'en' || locale === 'ru') {
      return locale;
    }
    return 'az';
  }

  private pickLocalizedPageField(
    page: {
      titleAz: string;
      titleEn: string;
      titleRu: string;
      descriptionAz: string;
      descriptionEn: string;
      descriptionRu: string;
    },
    field: 'title' | 'description',
    locale: SupportedLocale,
  ): string {
    if (field === 'title') {
      if (locale === 'en') return page.titleEn;
      if (locale === 'ru') return page.titleRu;
      return page.titleAz;
    }

    if (locale === 'en') return page.descriptionEn;
    if (locale === 'ru') return page.descriptionRu;
    return page.descriptionAz;
  }

  private pickLocalizedTestimonialField(
    testimonial: {
      roleAz: string | null;
      roleEn: string | null;
      roleRu: string | null;
      commentAz: string;
      commentEn: string;
      commentRu: string;
    },
    field: 'role' | 'comment',
    locale: SupportedLocale,
  ): string {
    if (field === 'role') {
      if (locale === 'en') return testimonial.roleEn ?? testimonial.roleAz ?? '';
      if (locale === 'ru') return testimonial.roleRu ?? testimonial.roleAz ?? '';
      return testimonial.roleAz ?? '';
    }

    if (locale === 'en') return testimonial.commentEn;
    if (locale === 'ru') return testimonial.commentRu;
    return testimonial.commentAz;
  }

  private pickLocalizedSections(
    page: { sectionsAz: unknown; sectionsEn: unknown; sectionsRu: unknown },
    locale: SupportedLocale,
  ): SectionItem[] {
    const rawSections =
      locale === 'en'
        ? page.sectionsEn
        : locale === 'ru'
          ? page.sectionsRu
          : page.sectionsAz;

    if (!Array.isArray(rawSections)) {
      return [];
    }

    return rawSections
      .map((section) => {
        if (!section || typeof section !== 'object') {
          return null;
        }

        const title = this.getStringField(section, 'title');
        const content = this.getStringField(section, 'content');

        if (!title || !content) {
          return null;
        }

        return { title, content };
      })
      .filter((section): section is SectionItem => section !== null);
  }

  private getStringField(value: object, fieldName: string): string {
    if (!Object.prototype.hasOwnProperty.call(value, fieldName)) {
      return '';
    }

    const fieldValue = (value as Record<string, unknown>)[fieldName];
    return typeof fieldValue === 'string' ? fieldValue : '';
  }
}
