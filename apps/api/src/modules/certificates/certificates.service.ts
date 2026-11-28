import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import {
  CERTIFICATES_MAX,
  CreateCertificateDto,
  ReorderCertificatesDto,
  UpdateCertificateDto,
} from './dto/certificate.dto';

type SupportedLocale = 'az' | 'en' | 'ru';

const PDF_MIME_TYPE = 'application/pdf';
// Previews are rendered by the admin browser; SVG is excluded because it is never a rendered page.
const PREVIEW_MIME_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/avif']);

const MEDIA_SELECT = {
  id: true,
  cdnUrl: true,
  originalName: true,
  mimeType: true,
  size: true,
} as const;

@Injectable()
export class CertificatesService {
  constructor(private readonly prisma: PrismaService) {}

  async findAllAdmin() {
    return this.prisma.certificate.findMany({
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      include: {
        fileMedia: { select: MEDIA_SELECT },
        previewMedia: { select: MEDIA_SELECT },
      },
    });
  }

  async findAll(localeRaw: string) {
    const locale = this.normalizeLocale(localeRaw);
    const items = await this.prisma.certificate.findMany({
      where: { isPublished: true },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      include: {
        fileMedia: { select: { cdnUrl: true } },
        previewMedia: { select: { cdnUrl: true } },
      },
    });

    return items.map((item) => ({
      id: item.id,
      title: locale === 'en' ? item.titleEn : locale === 'ru' ? item.titleRu : item.titleAz,
      fileUrl: item.fileMedia.cdnUrl,
      previewUrl: item.previewMedia?.cdnUrl ?? null,
    }));
  }

  async create(data: CreateCertificateDto) {
    const count = await this.prisma.certificate.count();
    if (count >= CERTIFICATES_MAX) {
      this.fail('CERTIFICATE_LIMIT_REACHED', `At most ${CERTIFICATES_MAX} certificates are allowed`);
    }

    await this.assertMediaType(data.fileMediaId, 'file');
    if (data.previewMediaId) {
      await this.assertMediaType(data.previewMediaId, 'preview');
    }

    const last = await this.prisma.certificate.findFirst({
      orderBy: [{ sortOrder: 'desc' }],
      select: { sortOrder: true },
    });

    return this.prisma.certificate.create({
      data: { ...data, sortOrder: (last?.sortOrder ?? -1) + 1 },
    });
  }

  async update(id: string, data: UpdateCertificateDto) {
    await this.findOrThrow(id);
    if (data.previewMediaId) {
      await this.assertMediaType(data.previewMediaId, 'preview');
    }

    return this.prisma.certificate.update({ where: { id }, data });
  }

  /** Rewrites sortOrder to match `ids`, which must list every certificate exactly once. */
  async reorder({ ids }: ReorderCertificatesDto) {
    const existing = await this.prisma.certificate.findMany({ select: { id: true } });
    const existingIds = new Set(existing.map((item) => item.id));
    const uniqueIds = new Set(ids);

    if (
      uniqueIds.size !== ids.length ||
      ids.length !== existingIds.size ||
      ids.some((id) => !existingIds.has(id))
    ) {
      this.fail('CERTIFICATE_REORDER_MISMATCH', 'ids must contain every certificate exactly once');
    }

    await this.prisma.$transaction(
      ids.map((id, index) =>
        this.prisma.certificate.update({ where: { id }, data: { sortOrder: index } }),
      ),
    );

    return this.findAllAdmin();
  }

  /** Removes the record only; the PDF and preview become orphan media and follow the normal cleanup flow. */
  async remove(id: string) {
    await this.findOrThrow(id);
    return this.prisma.certificate.delete({ where: { id } });
  }

  private async findOrThrow(id: string) {
    const item = await this.prisma.certificate.findUnique({ where: { id }, select: { id: true } });
    if (!item) {
      throw new NotFoundException({
        code: 'CERTIFICATE_NOT_FOUND',
        message: 'Certificate not found',
        details: null,
      });
    }
    return item;
  }

  private async assertMediaType(mediaId: string, kind: 'file' | 'preview') {
    const media = await this.prisma.media.findUnique({
      where: { id: mediaId },
      select: { mimeType: true },
    });

    const valid =
      media &&
      (kind === 'file' ? media.mimeType === PDF_MIME_TYPE : PREVIEW_MIME_TYPES.has(media.mimeType));

    if (!valid) {
      this.fail(
        'CERTIFICATE_INVALID_MEDIA',
        kind === 'file' ? 'fileMediaId must reference an uploaded PDF' : 'previewMediaId must reference an uploaded image',
      );
    }
  }

  private fail(code: string, message: string): never {
    throw new BadRequestException({ code, message, details: null });
  }

  private normalizeLocale(locale: string): SupportedLocale {
    return locale === 'en' || locale === 'ru' ? locale : 'az';
  }
}
