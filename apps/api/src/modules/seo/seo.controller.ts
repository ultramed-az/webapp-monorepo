import { Body, Controller, Get, Param, Put, Query, UseGuards } from '@nestjs/common';
import { AdminAuthGuard } from '../admin/admin-auth.guard';
import { SeoService } from './seo.service';
import { parseUpdateSeoEntryDto, parseUpdateSeoSettingsDto } from './dto/seo.dto';

@Controller('seo')
export class SeoController {
  constructor(private readonly seoService: SeoService) {}

  @Get('settings')
  getPublicSettings(@Query('locale') locale = 'az') {
    return this.seoService.getPublicSettings(locale);
  }

  @Get('entry')
  getPublicEntry(@Query('key') key = '', @Query('locale') locale = 'az') {
    return this.seoService.getPublicEntry(key, locale);
  }

  @Get('resolve')
  resolveSlug(@Query('type') type = '', @Query('value') value = '') {
    return this.seoService.resolvePublicSlug(type, value);
  }

  @Get('sitemap')
  getSitemapData() {
    return this.seoService.getSitemapData();
  }

  @UseGuards(AdminAuthGuard)
  @Get('admin/settings')
  getSettingsAdmin() {
    return this.seoService.getSettingsAdmin();
  }

  @UseGuards(AdminAuthGuard)
  @Put('admin/settings')
  updateSettings(@Body() body: unknown) {
    return this.seoService.updateSettings(parseUpdateSeoSettingsDto(body));
  }

  @UseGuards(AdminAuthGuard)
  @Get('admin/overview')
  getOverview() {
    return this.seoService.getOverview();
  }

  @UseGuards(AdminAuthGuard)
  @Get('admin/entries/:key')
  getEntryAdmin(@Param('key') key: string) {
    return this.seoService.getEntryAdmin(key);
  }

  @UseGuards(AdminAuthGuard)
  @Put('admin/entries/:key')
  updateEntry(@Param('key') key: string, @Body() body: unknown) {
    return this.seoService.updateEntry(key, parseUpdateSeoEntryDto(body));
  }
}
