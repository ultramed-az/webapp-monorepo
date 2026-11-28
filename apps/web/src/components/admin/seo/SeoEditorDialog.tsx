'use client';

import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Skeleton } from '@/components/ui/skeleton';
import { ExternalLink, ImageUp, Loader2, Trash2, TriangleAlert } from 'lucide-react';
import {
  getAdminSeoEntry,
  updateAdminSeoEntry,
  uploadAdminMedia,
  type AdminSeoEntry,
  type AdminSeoEntryUpdate,
} from '@/lib/admin-api';
import { SLUG_MAX_LENGTH, SLUG_PATTERN, slugify } from '@/lib/slug';
import { cn } from '@/lib/utils';

type Locale = 'az' | 'en' | 'ru';
const LOCALES: Locale[] = ['az', 'en', 'ru'];
const SUFFIX: Record<Locale, 'Az' | 'En' | 'Ru'> = { az: 'Az', en: 'En', ru: 'Ru' };

// Hard limits match the API; "ideal" ranges follow what Google typically shows in results.
const TITLE_MAX = 70;
const TITLE_IDEAL = 60;
const DESCRIPTION_MAX = 200;
const DESCRIPTION_IDEAL_MIN = 70;
const DESCRIPTION_IDEAL_MAX = 160;
const OG_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const OG_MAX_BYTES = 8 * 1024 * 1024;

type Draft = {
  titles: Record<Locale, string>;
  descriptions: Record<Locale, string>;
  slug: string;
  ogImage: { id: string; url: string } | null;
  noindex: boolean;
};

function toDraft(entry: AdminSeoEntry): Draft {
  return {
    titles: { az: entry.metaTitleAz ?? '', en: entry.metaTitleEn ?? '', ru: entry.metaTitleRu ?? '' },
    descriptions: {
      az: entry.metaDescriptionAz ?? '',
      en: entry.metaDescriptionEn ?? '',
      ru: entry.metaDescriptionRu ?? '',
    },
    slug: entry.slug ?? '',
    ogImage: entry.ogImage,
    noindex: entry.noindex,
  };
}

function lengthTone(length: number, idealMin: number, idealMax: number): string {
  if (length === 0) return 'text-slate-400';
  if (length >= idealMin && length <= idealMax) return 'text-emerald-600';
  return 'text-amber-600';
}

type SeoEditorDialogProps = {
  /** "page:about", "doctor:<id>", ...; null keeps the dialog closed. */
  seoKey: string | null;
  onClose: () => void;
  onSaved?: () => void;
};

export default function SeoEditorDialog({ seoKey, onClose, onSaved }: SeoEditorDialogProps) {
  const [entry, setEntry] = useState<AdminSeoEntry | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [locale, setLocale] = useState<Locale>('az');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!seoKey) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    setEntry(null);
    setDraft(null);
    setLocale('az');
    getAdminSeoEntry(seoKey)
      .then((data) => {
        if (cancelled) return;
        setEntry(data);
        setDraft(toDraft(data));
      })
      .catch((err) => !cancelled && setError(err instanceof Error ? err.message : 'SEO məlumatı yüklənmədi.'))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [seoKey]);

  const isEntity = entry ? entry.group !== 'page' : false;
  const pathForPreview = entry
    ? isEntity && draft
      ? entry.path.replace(/[^/]+$/, draft.slug || entry.slug || '')
      : entry.path
    : '';
  const host = typeof window === 'undefined' ? '' : window.location.host;
  const previewTitle = draft?.titles[locale].trim() || entry?.label || '';
  const previewDescription =
    draft?.descriptions[locale].trim() || 'Boş qalsa, səhifənin öz mətnindən avtomatik təsvir yaradılır.';
  const slugChanged = Boolean(entry && draft && isEntity && draft.slug !== (entry.slug ?? ''));
  // Only a slug the admin actually changed is validated/sent; a record without one (backfill not run
  // yet) can still have its other SEO fields saved.
  const slugValid = !slugChanged || (draft ? SLUG_PATTERN.test(draft.slug) : true);

  const set = (patch: (current: Draft) => Draft) => setDraft((current) => (current ? patch(current) : current));

  const handleImage = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!OG_TYPES.includes(file.type)) {
      setError('Paylaşım şəkli JPG, PNG və ya WEBP olmalıdır.');
      return;
    }
    if (file.size > OG_MAX_BYTES) {
      setError('Şəkil ən çox 8 MB ola bilər.');
      return;
    }
    setUploading(true);
    setError(null);
    try {
      const media = await uploadAdminMedia(file);
      set((d) => ({ ...d, ogImage: { id: media.id, url: media.url } }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Şəkil yüklənmədi.');
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async () => {
    if (!seoKey || !draft || !entry) return;
    if (!slugValid) {
      setError('URL (slug) yalnız kiçik latın hərfləri, rəqəmlər və tire ola bilər.');
      return;
    }
    if (slugChanged && !window.confirm('URL dəyişəcək. Köhnə URL avtomatik yeni ünvana yönləndiriləcək. Davam edilsin?')) {
      return;
    }

    const payload: AdminSeoEntryUpdate = {
      noindex: draft.noindex,
      ogImageMediaId: draft.ogImage?.id ?? null,
    };
    for (const l of LOCALES) {
      payload[`metaTitle${SUFFIX[l]}`] = draft.titles[l].trim() || null;
      payload[`metaDescription${SUFFIX[l]}`] = draft.descriptions[l].trim() || null;
    }
    if (slugChanged) payload.slug = draft.slug;

    setSaving(true);
    setError(null);
    try {
      const saved = await updateAdminSeoEntry(seoKey, payload);
      setEntry(saved);
      setDraft(toDraft(saved));
      onSaved?.();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Yadda saxlanılmadı.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={seoKey !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>SEO: {entry?.label ?? '...'}</DialogTitle>
          <DialogDescription>
            Boş saxlanan sahələr səhifənin məzmunundan avtomatik doldurulur.
          </DialogDescription>
        </DialogHeader>

        {error ? (
          <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>
        ) : null}

        {loading || !draft || !entry ? (
          <div className="space-y-3">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-32 w-full" />
          </div>
        ) : (
          <div className="space-y-6">
            {isEntity ? (
              <div className="space-y-1.5">
                <label className="text-sm font-medium text-slate-700" htmlFor="seo-slug">
                  URL (slug)
                </label>
                <div className="flex items-stretch overflow-hidden rounded-md border border-slate-200 focus-within:ring-2 focus-within:ring-brand-blue/30">
                  <span className="hidden items-center bg-slate-50 px-3 text-xs text-slate-500 sm:flex">
                    /{locale}
                    {entry.path.replace(/[^/]+$/, '')}
                  </span>
                  <input
                    id="seo-slug"
                    className="min-w-0 flex-1 px-3 py-2 text-sm outline-none"
                    value={draft.slug}
                    placeholder={entry.slug ? undefined : slugify(entry.label)}
                    maxLength={SLUG_MAX_LENGTH}
                    onChange={(e) => {
                      const value = e.target.value;
                      set((d) => ({ ...d, slug: value }));
                    }}
                    onBlur={() => set((d) => ({ ...d, slug: slugify(d.slug) }))}
                  />
                </div>
                {slugChanged ? (
                  <p className="flex items-start gap-1.5 text-xs text-amber-700">
                    <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    Köhnə URL (/{entry.slug}) avtomatik 308 ilə yeni ünvana yönləndiriləcək.
                  </p>
                ) : (
                  <p className="text-xs text-slate-500">Bütün dillər üçün ortaqdır. Yalnız kiçik latın hərfləri, rəqəmlər və tire.</p>
                )}
              </div>
            ) : null}

            <div className="space-y-4">
              <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1">
                {LOCALES.map((l) => (
                  <button
                    key={l}
                    type="button"
                    onClick={() => setLocale(l)}
                    className={cn(
                      'rounded-md px-4 py-1.5 text-sm font-medium transition-colors',
                      locale === l ? 'bg-brand-blue text-white' : 'text-slate-600 hover:bg-slate-100',
                    )}
                  >
                    {l.toUpperCase()}
                    {draft.titles[l] && draft.descriptions[l] ? ' ✓' : ''}
                  </button>
                ))}
              </div>

              <label className="block space-y-1.5">
                <span className="flex items-baseline justify-between text-sm font-medium text-slate-700">
                  Meta başlıq
                  <span className={cn('text-xs font-normal', lengthTone(draft.titles[locale].length, 30, TITLE_IDEAL))}>
                    {draft.titles[locale].length}/{TITLE_IDEAL} tövsiyə
                  </span>
                </span>
                <Input
                  value={draft.titles[locale]}
                  maxLength={TITLE_MAX}
                  placeholder={`Boş qalsa: ${entry.label}`}
                  onChange={(e) => {
                    const value = e.target.value;
                    set((d) => ({ ...d, titles: { ...d.titles, [locale]: value } }));
                  }}
                />
              </label>

              <label className="block space-y-1.5">
                <span className="flex items-baseline justify-between text-sm font-medium text-slate-700">
                  Meta təsvir
                  <span
                    className={cn(
                      'text-xs font-normal',
                      lengthTone(draft.descriptions[locale].length, DESCRIPTION_IDEAL_MIN, DESCRIPTION_IDEAL_MAX),
                    )}
                  >
                    {draft.descriptions[locale].length}/{DESCRIPTION_IDEAL_MAX} tövsiyə
                  </span>
                </span>
                <Textarea
                  className="min-h-24"
                  value={draft.descriptions[locale]}
                  maxLength={DESCRIPTION_MAX}
                  placeholder="Boş qalsa, səhifənin öz mətnindən avtomatik yaradılır."
                  onChange={(e) => {
                    const value = e.target.value;
                    set((d) => ({ ...d, descriptions: { ...d.descriptions, [locale]: value } }));
                  }}
                />
              </label>

              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <p className="mb-2 text-xs font-medium uppercase tracking-wide text-slate-400">Google önizləməsi</p>
                <p className="truncate text-xs text-slate-600">
                  {host} › {locale}
                  {pathForPreview.split('/').filter(Boolean).map((part) => ` › ${part}`)}
                </p>
                <p className="mt-1 line-clamp-1 text-lg leading-snug text-[#1a0dab]">{previewTitle}</p>
                <p className="mt-1 line-clamp-2 text-sm text-slate-600">{previewDescription}</p>
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-sm font-medium text-slate-700">Paylaşım şəkli (Facebook, WhatsApp, Telegram)</p>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
                <div className="relative aspect-[1200/630] w-full overflow-hidden rounded-lg border border-slate-200 bg-slate-50 sm:w-60">
                  {draft.ogImage ? (
                    // eslint-disable-next-line @next/next/no-img-element -- admin preview of a CDN image
                    <img src={draft.ogImage.url} alt="Paylaşım şəkli" className="h-full w-full object-cover" />
                  ) : (
                    <span className="flex h-full items-center justify-center px-3 text-center text-xs text-slate-400">
                      Boş qalsa: səhifənin şəkli və ya standart şəkil
                    </span>
                  )}
                </div>
                <div className="flex flex-col gap-2">
                  <input ref={fileRef} type="file" accept={OG_TYPES.join(',')} className="hidden" onChange={(e) => void handleImage(e)} />
                  <Button type="button" variant="outline" size="sm" disabled={uploading} onClick={() => fileRef.current?.click()}>
                    {uploading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <ImageUp className="mr-2 h-4 w-4" />}
                    Şəkil yüklə
                  </Button>
                  {draft.ogImage ? (
                    <Button type="button" variant="ghost" size="sm" onClick={() => set((d) => ({ ...d, ogImage: null }))}>
                      <Trash2 className="mr-2 h-4 w-4" />
                      Şəkli sil
                    </Button>
                  ) : null}
                  <p className="text-xs text-slate-500">Tövsiyə: 1200×630 px, JPG/PNG/WEBP</p>
                </div>
              </div>
            </div>

            <label className="flex items-start gap-3 rounded-lg border border-slate-200 p-3">
              <input
                type="checkbox"
                className="mt-0.5 h-4 w-4 accent-brand-blue"
                checked={draft.noindex}
                onChange={(e) => {
                  const checked = e.target.checked;
                  set((d) => ({ ...d, noindex: checked }));
                }}
              />
              <span>
                <span className="block text-sm font-medium text-slate-800">Axtarış sistemlərində göstərmə (noindex)</span>
                <span className="block text-xs text-slate-500">
                  Səhifə saytda açılır, amma Google/Yandex nəticələrinə və sitemap-ə düşmür.
                </span>
              </span>
            </label>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
              <a
                href={`/${locale}${entry.path}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 text-sm text-brand-blue hover:underline"
              >
                <ExternalLink className="h-4 w-4" />
                Səhifəyə bax
              </a>
              <div className="flex gap-2">
                <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
                  Ləğv et
                </Button>
                <Button
                  type="button"
                  className="bg-brand-orange text-white hover:bg-brand-orange-dark"
                  onClick={() => void handleSave()}
                  disabled={saving || uploading}
                >
                  {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                  Yadda saxla
                </Button>
              </div>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
