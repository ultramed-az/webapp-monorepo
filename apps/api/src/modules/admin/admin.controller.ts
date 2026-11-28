import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpException,
  HttpStatus,
  Param,
  Post,
  Query,
  Req,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Request, Response } from 'express';
import { mkdirSync } from 'fs';
import { open, unlink } from 'fs/promises';
import { diskStorage } from 'multer';
import { extname, join } from 'path';
import { AdminService } from './admin.service';
import { AdminAuthGuard } from './admin-auth.guard';
import type { AuthenticatedAdminRequest } from './admin-auth.guard';

const MAX_UPLOAD_SIZE_BYTES = 8 * 1024 * 1024;
const UPLOAD_DIRECTORY = join(process.cwd(), 'uploads');
const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/svg+xml',
  'image/avif',
]);

function createFileName(originalName: string, forcedExtension?: string): string {
  const randomPart = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
  const extension = forcedExtension ?? (extname(originalName)?.toLowerCase() || '.bin');
  return `${randomPart}${extension}`;
}

const MAX_DOCUMENT_SIZE_BYTES = 15 * 1024 * 1024;
const PDF_MAGIC_BYTES = Buffer.from('%PDF-');
// Browsers/OSes label PDFs inconsistently (e.g. application/x-pdf on some Windows setups, or no type
// at all); the file signature check after upload is what actually decides.
const PDF_LIKE_MIME_TYPES = new Set(['application/pdf', 'application/x-pdf', 'application/acrobat', 'application/octet-stream', '']);

function dateBucketDestination(): string {
  const destination = join(UPLOAD_DIRECTORY, new Date().toISOString().slice(0, 10));
  mkdirSync(destination, { recursive: true });
  return destination;
}

/** The client-supplied MIME type is not trustworthy; check the file signature on disk. */
async function hasPdfSignature(path: string): Promise<boolean> {
  const handle = await open(path, 'r');
  try {
    const header = Buffer.alloc(PDF_MAGIC_BYTES.length);
    const { bytesRead } = await handle.read(header, 0, header.length, 0);
    return bytesRead === header.length && header.equals(PDF_MAGIC_BYTES);
  } finally {
    await handle.close();
  }
}

@Controller('admin')
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @HttpCode(HttpStatus.OK)
  @Post('login')
  async login(
    @Body() body: { email: string; password: string },
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const requestContext = this.adminService.getRequestContext(request);
    this.adminService.assertValidMutationOrigin(requestContext);

    const session = await this.adminService.login(body.email, body.password, {
      ipAddress: requestContext.ipAddress,
      userAgent: requestContext.userAgent,
    });

    response.cookie(
      this.adminService.getAuthCookieName(),
      session.token,
      this.adminService.getAuthCookieOptions(session.expiresAt),
    );

    return {
      success: true,
      admin: session.admin,
      expiresAt: session.expiresAt.toISOString(),
    };
  }

  @UseGuards(AdminAuthGuard)
  @Get('session')
  getSession(@Req() request: AuthenticatedAdminRequest) {
    return {
      authenticated: true,
      admin: request.admin,
    };
  }

  @UseGuards(AdminAuthGuard)
  @Get('sessions')
  listSessions(@Req() request: AuthenticatedAdminRequest) {
    return this.adminService.listAdminSessions(
      request.admin.id,
      request.admin.sessionId,
    );
  }

  @UseGuards(AdminAuthGuard)
  @HttpCode(HttpStatus.OK)
  @Post('logout')
  async logout(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const token = this.adminService.extractToken(request);
    if (token) {
      await this.adminService.logout(token);
    }

    response.clearCookie(
      this.adminService.getAuthCookieName(),
      this.adminService.getAuthCookieOptions(new Date(0)),
    );

    return { success: true };
  }

  @UseGuards(AdminAuthGuard)
  @HttpCode(HttpStatus.OK)
  @Post('logout-all')
  async logoutAll(
    @Req() request: AuthenticatedAdminRequest,
    @Res({ passthrough: true }) response: Response,
  ) {
    await this.adminService.logoutAll(request.admin.id);
    response.clearCookie(
      this.adminService.getAuthCookieName(),
      this.adminService.getAuthCookieOptions(new Date(0)),
    );
    return { success: true };
  }

  @UseGuards(AdminAuthGuard)
  @Delete('sessions/:id')
  revokeSession(
    @Req() request: AuthenticatedAdminRequest,
    @Param('id') sessionId: string,
  ) {
    return this.adminService.revokeAdminSession(request.admin.id, sessionId);
  }

  @UseGuards(AdminAuthGuard)
  @Post('media/upload')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: diskStorage({
        destination: (_request, _file, callback) => {
          const dateBucket = new Date().toISOString().slice(0, 10);
          const destination = join(UPLOAD_DIRECTORY, dateBucket);
          mkdirSync(destination, { recursive: true });
          callback(null, destination);
        },
        filename: (_request, file, callback) => {
          callback(null, createFileName(file.originalname));
        },
      }),
      fileFilter: (_request, file, callback) => {
        if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
          callback(
            new HttpException(
              {
                code: 'MEDIA_UNSUPPORTED_FILE_TYPE',
                message: 'Unsupported file type. Allowed: JPG, PNG, WEBP, SVG, AVIF',
                details: { mimeType: file.mimetype },
              },
              HttpStatus.BAD_REQUEST,
            ),
            false,
          );
          return;
        }

        callback(null, true);
      },
      limits: {
        fileSize: MAX_UPLOAD_SIZE_BYTES,
      },
    }),
  )
  async uploadMedia(@UploadedFile() file?: Express.Multer.File) {
    if (!file) {
      throw new HttpException(
        {
          code: 'MEDIA_FILE_REQUIRED',
          message: 'File is required',
          details: null,
        },
        HttpStatus.BAD_REQUEST,
      );
    }

    const media = await this.adminService.registerMedia(file);
    return {
      id: media.id,
      url: media.cdnUrl,
      storageKey: media.storageKey,
      mimeType: media.mimeType,
      size: media.size,
    };
  }

  @UseGuards(AdminAuthGuard)
  @Post('media/upload-document')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: diskStorage({
        destination: (_request, _file, callback) => {
          callback(null, dateBucketDestination());
        },
        filename: (_request, file, callback) => {
          // Always store as .pdf so the CDN never serves an uploaded file under another content type.
          callback(null, createFileName(file.originalname, '.pdf'));
        },
      }),
      fileFilter: (_request, file, callback) => {
        if (!PDF_LIKE_MIME_TYPES.has(file.mimetype ?? '')) {
          callback(
            new HttpException(
              {
                code: 'MEDIA_UNSUPPORTED_DOCUMENT_TYPE',
                message: 'Unsupported file type. Allowed: PDF',
                details: { mimeType: file.mimetype },
              },
              HttpStatus.BAD_REQUEST,
            ),
            false,
          );
          return;
        }

        callback(null, true);
      },
      limits: {
        fileSize: MAX_DOCUMENT_SIZE_BYTES,
      },
    }),
  )
  async uploadDocument(@UploadedFile() file?: Express.Multer.File) {
    if (!file) {
      throw new HttpException(
        {
          code: 'MEDIA_FILE_REQUIRED',
          message: 'File is required',
          details: null,
        },
        HttpStatus.BAD_REQUEST,
      );
    }

    if (!(await hasPdfSignature(file.path))) {
      await unlink(file.path).catch(() => undefined);
      throw new HttpException(
        {
          code: 'MEDIA_INVALID_PDF',
          message: 'File is not a valid PDF document',
          details: null,
        },
        HttpStatus.BAD_REQUEST,
      );
    }

    // The signature proved it is a PDF: store the canonical type whatever the client sent.
    const media = await this.adminService.registerMedia({ ...file, mimetype: 'application/pdf' });
    return {
      id: media.id,
      url: media.cdnUrl,
      storageKey: media.storageKey,
      mimeType: media.mimeType,
      size: media.size,
    };
  }

  @UseGuards(AdminAuthGuard)
  @Get('media')
  listMedia(
    @Query('limit') limit?: string,
    @Query('orphansOnly') orphansOnly?: string,
    @Query('olderThanHours') olderThanHours?: string,
  ) {
    return this.adminService.listMedia({
      limitRaw: limit,
      orphanOnlyRaw: orphansOnly,
      olderThanHoursRaw: olderThanHours,
    });
  }

  @UseGuards(AdminAuthGuard)
  @Delete('media/:id')
  removeMedia(@Param('id') id: string) {
    return this.adminService.removeMedia(id);
  }

  @UseGuards(AdminAuthGuard)
  @HttpCode(HttpStatus.OK)
  @Post('media/cleanup-orphans')
  cleanupOrphanMedia(
    @Query('limit') limit?: string,
    @Query('olderThanHours') olderThanHours?: string,
    @Query('dryRun') dryRun?: string,
  ) {
    return this.adminService.cleanupOrphanMedia({
      limitRaw: limit,
      olderThanHoursRaw: olderThanHours,
      dryRunRaw: dryRun,
    });
  }
}
