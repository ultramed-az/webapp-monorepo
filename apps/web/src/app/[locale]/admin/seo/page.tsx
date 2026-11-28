'use client';

import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Skeleton } from '@/components/ui/skeleton';
import { ExternalLink, ImageUp, Loader2, Pencil, RefreshCcw, Search, Trash2 } from 'lucide-react';
import SeoEditorDialog from '@/components/admin/seo/SeoEditorDialog';
import {
  getAdminSeoOverview,
  getAdminSeoSettings,
  updateAdminSeoSettings,
  uploadAdminMedia,
  type AdminSeoOverviewRow,
  type AdminSeoSettings,
} from '@/lib/admin-api';
import { cn } from '@/lib/utils';

type Tab = 'pages' | 'settings';
type GroupFilter = 'all' | AdminSeoOverviewRow['group'];

const GROUP_LABELS: Record<AdminSeoOverviewRow['group'], string> = {
  page: 'Əsas səhifələr',
  doctor: 'Həkimlər',
  service: 'Xidmətlər (şöbələr)',
  blog: 'Check up / Bloq',
};
const LOCALES = ['az', 'en', 'ru'] as const;
const OG_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

/** Share of the 6 localized fields (title + description per language) that are filled in. */
function completion(row: AdminSeoOverviewRow): number {
  const filled = LOCALES.reduce((sum, l) => sum + Number(row.hasTitle[l]) + Number(row.hasDescription[l]), 0);
  return Math.round((filled / 6) * 100);
}

function StatusDots({ row }: { row: AdminSeoOverviewRow }) {
  return (
    <div className="flex gap-2">
      {LOCALES.map((l) => {
        const both = row.hasTitle[l] && row.hasDescription[l];
        const some = row.hasTitle[l] || row.hasDescription[l];
        return (
          <span
            key={l}
            title={`${l.toUpperCase()}: başlıq ${row.hasTitle[l] ? '✓' : '—'}, təsvir ${row.hasDescription[l] ? '✓' : '—'}`}
            className={cn(
              'rounded px-1.5 py-0.5 text-[11px] font-semibold uppercase',
              both ? 'bg-emerald-50 text-emerald-700' : some ? 'bg-amber-50 text-amber-700' : 'bg-slate-100 text-slate-400',
            )}
          >
            {l}
          </span>
        );
      })}
    </div>
  );
}

type SettingsForm = {
  siteName: Record<(typeof LOCALES)[number], string>;
  defaultDescription: Record<(typeof LOCALES)[number], string>;
  defaultOgImage: { id: string; url: string } | null;
  googleVerification: string;
  yandexVerification: string;
  socialProfiles: string;
};

function toSettingsForm(settings: AdminSeoSettings): SettingsForm {
  return {
    siteName: { az: settings.siteNameAz ?? '', en: settings.siteNameEn ?? '', ru: settings.siteNameRu ?? '' },
    defaultDescription: {
      az: settings.defaultDescriptionAz ?? '',
      en: settings.defaultDescriptionEn ?? '',
      ru: settings.defaultDescriptionRu ?? '',
    },
    defaultOgImage: settings.defaultOgImage,
    googleVerification: settings.googleVerification ?? '',
    yandexVerification: settings.yandexVerification ?? '',
    socialProfiles: settings.socialProfiles.join('\n'),
  };
}

/** Accepts either the bare token or the whole <meta ... content="..."> tag pasted from Search Console. */
function extractVerificationToken(value: string): string {
  const match = value.match(/content=["']([^"']+)["']/i);
  return (match ? match[1] : value).trim();
}

export default function AdminSeoPage() {
  const [tab, setTab] = useState<Tab>('pages');
  const [rows, setRows] = useState<AdminSeoOverviewRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [group, setGroup] = useState<GroupFilter>('all');
  const [query, setQuery] = useState('');
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [settings, setSettings] = useState<SettingsForm | null>(null);
  const [savingSettings, setSavingSettings] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const loadOverview = async () => {
    setLoading(true);
    try {
      setRows(await getAdminSeoOverview());
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'SEO siyahısı yüklənmədi.');
    } finally {
      setLoading(false);
    }
  };

  const loadSettings = async () => {
    try {
      setSettings(toSettingsForm(await getAdminSeoSettings()));
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'SEO parametrləri yüklənmədi.');
    }
  };

  useEffect(() => {
    void loadOverview();
    void loadSettings();
  }, []);

  useEffect(() => {
    if (!successMessage) return;
    const id = window.setTimeout(() => setSuccessMessage(null), 4000);
    return () => window.clearTimeout(id);
  }, [successMessage]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase('az');
    return rows.filter(
      (row) =>
        (group === 'all' || row.group === group) &&
        (!needle || row.label.toLocaleLowerCase('az').includes(needle) || row.path.includes(needle)),
    );
  }, [rows, group, query]);

  const stats = useMemo(() => {
    const complete = rows.filter((row) => completion(row) === 100).length;
    const empty = rows.filter((row) => completion(row) === 0).length;
    return { total: rows.length, complete, empty, noindex: rows.filter((row) => row.noindex).length };
  }, [rows]);

  const handleOgUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!OG_TYPES.includes(file.type)) {
      setErrorMessage('Şəkil JPG, PNG və ya WEBP olmalıdır.');
      return;
    }
    setUploading(true);
    try {
      const media = await uploadAdminMedia(file);
      setSettings((s) => (s ? { ...s, defaultOgImage: { id: media.id, url: media.url } } : s));
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Şəkil yüklənmədi.');
    } finally {
      setUploading(false);
    }
  };

  const handleSettingsSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!settings) return;
    setErrorMessage(null);

    const profiles = settings.socialProfiles
      .split(/\s+/)
      .map((item) => item.trim())
      .filter(Boolean);
    const invalid = profiles.find((url) => !/^https:\/\/\S+$/.test(url));
    if (invalid) {
      setErrorMessage(`Sosial şəbəkə linki https:// ilə başlamalıdır: ${invalid}`);
      return;
    }

    setSavingSettings(true);
    try {
      const saved = await updateAdminSeoSettings({
        siteNameAz: settings.siteName.az.trim() || null,
        siteNameEn: settings.siteName.en.trim() || null,
        siteNameRu: settings.siteName.ru.trim() || null,
        defaultDescriptionAz: settings.defaultDescription.az.trim() || null,
        defaultDescriptionEn: settings.defaultDescription.en.trim() || null,
        defaultDescriptionRu: settings.defaultDescription.ru.trim() || null,
        defaultOgImageMediaId: settings.defaultOgImage?.id ?? null,
        googleVerification: extractVerificationToken(settings.googleVerification) || null,
        yandexVerification: extractVerificationToken(settings.yandexVerification) || null,
        socialProfiles: profiles,
      });
      setSettings(toSettingsForm(saved));
      setSuccessMessage('SEO parametrləri yadda saxlanıldı.');
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Yadda saxlanılmadı.');
    } finally {
      setSavingSettings(false);
    }
  };

  const setSiteField = (field: 'siteName' | 'defaultDescription', locale: (typeof LOCALES)[number], value: string) =>
    setSettings((s) => (s ? { ...s, [field]: { ...s[field], [locale]: value } } : s));

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-slate-900">SEO Mərkəzi</h2>
        <p className="text-slate-500">
          Hər səhifə, həkim, xidmət və məqalə üçün Google-da görünən başlıq, təsvir, URL və paylaşım şəkli.
        </p>
      </div>

      {errorMessage ? (
        <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{errorMessage}</div>
      ) : null}
      {successMessage ? (
        <div className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">{successMessage}</div>
      ) : null}

      <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1 shadow-sm">
        {(
          [
            ['pages', 'Səhifələr'],
            ['settings', 'Ümumi parametrlər'],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            onClick={() => setTab(value)}
            className={cn(
              'rounded-md px-4 py-1.5 text-sm font-medium transition-colors',
              tab === value ? 'bg-brand-blue text-white' : 'text-slate-600 hover:bg-slate-100',
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'pages' ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              ['Cəmi', stats.total, 'text-slate-900'],
              ['Tam doldurulub', stats.complete, 'text-emerald-600'],
              ['Avtomatik (boş)', stats.empty, 'text-slate-500'],
              ['Gizlədilib (noindex)', stats.noindex, 'text-amber-600'],
            ].map(([label, value, tone]) => (
              <Card key={label as string} className="border-slate-200 shadow-sm">
                <CardContent className="pt-5">
                  <p className="text-sm text-slate-500">{label}</p>
                  <p className={cn('mt-1 text-2xl font-bold', tone as string)}>{value}</p>
                </CardContent>
              </Card>
            ))}
          </div>

          <Card className="border-slate-200 shadow-sm">
            <CardHeader className="gap-4">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <div className="flex flex-wrap gap-2">
                  {(['all', 'page', 'doctor', 'service', 'blog'] as GroupFilter[]).map((value) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setGroup(value)}
                      className={cn(
                        'rounded-full border px-3 py-1 text-sm transition-colors',
                        group === value
                          ? 'border-brand-blue bg-brand-blue text-white'
                          : 'border-slate-200 text-slate-600 hover:border-slate-300',
                      )}
                    >
                      {value === 'all' ? 'Hamısı' : GROUP_LABELS[value]}
                    </button>
                  ))}
                </div>
                <div className="flex gap-2">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <Input className="pl-9 sm:w-64" placeholder="Axtar..." value={query} onChange={(e) => setQuery(e.target.value)} />
                  </div>
                  <Button type="button" variant="outline" onClick={() => void loadOverview()} aria-label="Yenilə">
                    <RefreshCcw className="h-4 w-4" />
                  </Button>
                </div>
              </div>
              <p className="text-xs text-slate-500">
                Dillər: <span className="rounded bg-emerald-50 px-1 text-emerald-700">yaşıl</span> başlıq və təsvir doldurulub,{' '}
                <span className="rounded bg-amber-50 px-1 text-amber-700">sarı</span> biri doldurulub,{' '}
                <span className="rounded bg-slate-100 px-1 text-slate-500">boz</span> avtomatik dəyərlər işləyir.
              </p>
            </CardHeader>
            <CardContent>
              {loading ? (
                <div className="space-y-2">
                  {Array.from({ length: 6 }).map((_, i) => (
                    <Skeleton key={i} className="h-12 w-full" />
                  ))}
                </div>
              ) : filtered.length === 0 ? (
                <p className="py-8 text-center text-sm text-slate-500">Heç nə tapılmadı.</p>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {filtered.map((row) => (
                    <li key={row.key} className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium text-slate-900">{row.label}</span>
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-500">{GROUP_LABELS[row.group]}</span>
                          {row.noindex ? (
                            <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[11px] font-medium text-amber-700">noindex</span>
                          ) : null}
                          {!row.isPublished ? (
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-500">dərc olunmayıb</span>
                          ) : null}
                        </div>
                        <a
                          href={`/az${row.path}`}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-0.5 inline-flex max-w-full items-center gap-1 truncate text-xs text-slate-500 hover:text-brand-blue"
                        >
                          /az{row.path || '/'}
                          <ExternalLink className="h-3 w-3 shrink-0" />
                        </a>
                      </div>
                      <div className="flex items-center gap-4">
                        <StatusDots row={row} />
                        <span className="w-10 text-right text-sm font-semibold text-slate-600">{completion(row)}%</span>
                        <Button type="button" size="sm" variant="outline" onClick={() => setEditingKey(row.key)}>
                          <Pencil className="mr-1.5 h-3.5 w-3.5" />
                          Redaktə
                        </Button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </>
      ) : !settings ? (
        <Skeleton className="h-96 w-full" />
      ) : (
        <form onSubmit={handleSettingsSubmit} className="space-y-6">
          <Card className="border-slate-200 shadow-sm">
            <CardHeader>
              <CardTitle className="text-base">Sayt adı və standart təsvir</CardTitle>
              <p className="text-sm text-slate-500">
                Sayt adı başlıqların sonuna əlavə olunur (“Həkimlərimiz | Ultramed Klinikası”). Standart təsvir öz təsviri olmayan
                səhifələrdə istifadə olunur. Boş qalsa, hazır mətnlər işləyir.
              </p>
            </CardHeader>
            <CardContent className="space-y-4">
              {LOCALES.map((l) => (
                <div key={l} className="grid gap-3 md:grid-cols-[80px_minmax(0,1fr)]">
                  <span className="pt-2 text-sm font-semibold uppercase text-slate-500">{l}</span>
                  <div className="space-y-2">
                    <Input
                      placeholder="Sayt adı"
                      maxLength={60}
                      value={settings.siteName[l]}
                      onChange={(e) => setSiteField('siteName', l, e.target.value)}
                    />
                    <Textarea
                      className="min-h-16"
                      placeholder="Standart meta təsvir"
                      maxLength={200}
                      value={settings.defaultDescription[l]}
                      onChange={(e) => setSiteField('defaultDescription', l, e.target.value)}
                    />
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card className="border-slate-200 shadow-sm">
            <CardHeader>
              <CardTitle className="text-base">Standart paylaşım şəkli</CardTitle>
              <p className="text-sm text-slate-500">Öz şəkli olmayan səhifələr sosial şəbəkələrdə bu şəkillə paylaşılır. Tövsiyə: 1200×630 px.</p>
            </CardHeader>
            <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-start">
              <div className="relative aspect-[1200/630] w-full overflow-hidden rounded-lg border border-slate-200 bg-slate-50 sm:w-72">
                {settings.defaultOgImage ? (
                  // eslint-disable-next-line @next/next/no-img-element -- admin preview of a CDN image
                  <img src={settings.defaultOgImage.url} alt="Standart paylaşım şəkli" className="h-full w-full object-cover" />
                ) : (
                  <span className="flex h-full items-center justify-center text-xs text-slate-400">Sayt loqosu istifadə olunur</span>
                )}
              </div>
              <div className="flex flex-col gap-2">
                <input ref={fileRef} type="file" accept={OG_TYPES.join(',')} className="hidden" onChange={(e) => void handleOgUpload(e)} />
                <Button type="button" variant="outline" size="sm" disabled={uploading} onClick={() => fileRef.current?.click()}>
                  {uploading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <ImageUp className="mr-2 h-4 w-4" />}
                  Şəkil yüklə
                </Button>
                {settings.defaultOgImage ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setSettings((s) => (s ? { ...s, defaultOgImage: null } : s))}
                  >
                    <Trash2 className="mr-2 h-4 w-4" />
                    Şəkli sil
                  </Button>
                ) : null}
              </div>
            </CardContent>
          </Card>

          <Card className="border-slate-200 shadow-sm">
            <CardHeader>
              <CardTitle className="text-base">Axtarış sistemlərinin təsdiqi</CardTitle>
              <p className="text-sm text-slate-500">
                Google Search Console və Yandex Webmaster-də “HTML teq” üsulunu seçin və verilən kodu bura yapışdırın. Bütün meta
                teqi yapışdırsanız da, kod avtomatik çıxarılır.
              </p>
            </CardHeader>
            <CardContent className="grid gap-4 md:grid-cols-2">
              <label className="block space-y-1.5">
                <span className="text-sm font-medium text-slate-700">Google Search Console</span>
                <Input
                  placeholder="məs. AbC123xyz..."
                  value={settings.googleVerification}
                  onChange={(e) => {
                    const value = e.target.value;
                    setSettings((s) => (s ? { ...s, googleVerification: value } : s));
                  }}
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-sm font-medium text-slate-700">Yandex Webmaster</span>
                <Input
                  placeholder="məs. 1a2b3c4d5e..."
                  value={settings.yandexVerification}
                  onChange={(e) => {
                    const value = e.target.value;
                    setSettings((s) => (s ? { ...s, yandexVerification: value } : s));
                  }}
                />
              </label>
            </CardContent>
          </Card>

          <Card className="border-slate-200 shadow-sm">
            <CardHeader>
              <CardTitle className="text-base">Sosial şəbəkə profilləri</CardTitle>
              <p className="text-sm text-slate-500">
                Hər sətirdə bir link (https://...). Google bu profilləri klinika ilə əlaqələndirir (strukturlu data “sameAs”).
              </p>
            </CardHeader>
            <CardContent>
              <Textarea
                className="min-h-28 font-mono text-sm"
                placeholder={'https://www.instagram.com/ultramed\nhttps://www.facebook.com/ultramed'}
                value={settings.socialProfiles}
                onChange={(e) => {
                  const value = e.target.value;
                  setSettings((s) => (s ? { ...s, socialProfiles: value } : s));
                }}
              />
            </CardContent>
          </Card>

          <div className="sticky bottom-0 z-10 flex items-center gap-3 rounded-xl border border-slate-200 bg-white/95 px-4 py-3 shadow-[0_-8px_24px_-16px_rgba(15,23,42,0.25)] backdrop-blur">
            <Button className="bg-brand-orange text-white hover:bg-brand-orange-dark" disabled={savingSettings || uploading}>
              {savingSettings ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Parametrləri yadda saxla
            </Button>
          </div>
        </form>
      )}

      <SeoEditorDialog
        seoKey={editingKey}
        onClose={() => setEditingKey(null)}
        onSaved={() => {
          setSuccessMessage('SEO yeniləndi.');
          void loadOverview();
        }}
      />
    </div>
  );
}
