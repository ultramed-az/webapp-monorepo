import { Body, Controller, Delete, Get, Param, Post, Put, Query, UseGuards } from '@nestjs/common';
import { AdminAuthGuard } from '../admin/admin-auth.guard';
import { CertificatesService } from './certificates.service';
import {
  parseCreateCertificateDto,
  parseReorderCertificatesDto,
  parseUpdateCertificateDto,
} from './dto/certificate.dto';

@Controller('certificates')
export class CertificatesController {
  constructor(private readonly certificatesService: CertificatesService) {}

  @UseGuards(AdminAuthGuard)
  @Get('admin/all')
  findAllAdmin() {
    return this.certificatesService.findAllAdmin();
  }

  @Get()
  findAll(@Query('locale') locale = 'az') {
    return this.certificatesService.findAll(locale);
  }

  @UseGuards(AdminAuthGuard)
  @Post()
  create(@Body() body: unknown) {
    return this.certificatesService.create(parseCreateCertificateDto(body));
  }

  // Declared before `:id` so "admin/reorder" is not captured as an id.
  @UseGuards(AdminAuthGuard)
  @Put('admin/reorder')
  reorder(@Body() body: unknown) {
    return this.certificatesService.reorder(parseReorderCertificatesDto(body));
  }

  @UseGuards(AdminAuthGuard)
  @Put(':id')
  update(@Param('id') id: string, @Body() body: unknown) {
    return this.certificatesService.update(id, parseUpdateCertificateDto(body));
  }

  @UseGuards(AdminAuthGuard)
  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.certificatesService.remove(id);
  }
}
