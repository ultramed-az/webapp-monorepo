'use client';

import { useEffect, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Skeleton } from '@/components/ui/skeleton';
import { ArrowRight, ExternalLink, ImageUp, Loader2, RotateCcw } from 'lucide-react';
import { Link } from '@/i18n/routing';
import { getAdminHomePage, updateAdminHomePage, uploadAdminMedia } from '@/lib/admin-api';
import {
  DEFAULT_HERO_IMAGE,
  HOME_LIMITS,
  HOME_LOCALES,
  getDefaultHomeContent,
  type HomeLocale,
  type HomePageContent,
} from '@/lib/home-content';
import { cn } from '@/lib/utils';

type FormsState = Record<HomeLocale, HomePageContent>;
type HeroImage = { id: string; url: string } | null;

const LOCALE_LABELS: Record<HomeLocale, string> = { az: 'Azərbaycan', en: 'English', ru: 'Русский' };
const HERO_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/avif'];
const HERO_IMAGE_MAX_BYTES = 8 * 1024 * 1024;
const STAT_HINTS = ['Statistika 1 (məs. pasiyent)', 'Statistika 2 (məs. həkim)', 'Statistika 3 (məs. 24/7)'];

// Sections of the home page that come from other admin screens.
const RELATED_SECTIONS = [
  { href: '/admin/announcements', label: 'Elanlar', note: 'Ən yuxarıda sürüşən elan zolağı' },
  { href: '/admin/checkup-packages', label: 'Check-up paketləri', note: 'Banner kartı və “Check up xidmətləri” bölməsi' },
  { href: '/admin/services', label: 'Xidmətlər', note: 'Xidmət kartları və formadakı xidmət seçimi' },
  { href: '/admin/doctors', label: 'Həkimlər', note: '“Həkim heyətimiz” slayderi' },
  { href: '/admin/contact', label: 'Əlaqə', note: 'Telefon, iş saatları, ünvan, xəritə' },
  { href: '/admin/appointments', label: 'Qəbullar', note: 'Qəbul formasından gələn müraciətlər' },
] as const;

function buildDefaultForms(): FormsState {
  return { az: getDefaultHomeContent('az'), en: getDefaultHomeContent('en'), ru: getDefaultHomeContent('ru') };
}

function isBlank(value: string): boolean {
  return value.trim().length === 0;
}

function tooLong(value: string, max: number): boolean {
  return value.trim().length > max;
}

/** Returns the first problem, so the editor can jump to the language tab that has it. */
function validateForms(forms: FormsState): { locale: HomeLocale; message: string } | null {
  for (const locale of HOME_LOCALES) {
    const c = forms[locale];
    const fail = (message: string) => ({ locale, message: `${locale.toUpperCase()}: ${message}` });
    const L = HOME_LIMITS;

    const required: [string, string, number][] = [
      ['Banner nişanı', c.hero.badge, L.badge],
      ['Banner başlığı', c.hero.title, L.heroTitle],
      ['Banner mətni', c.hero.description, L.heroDescription],
      ['Banner düyməsi', c.hero.ctaLabel, L.button],
      ['Check-up kartı başlığı', c.checkupCard.title, L.cardTitle],
      ['Check-up kartı mətni', c.checkupCard.description, L.cardDescription],
      ['Xidmətlər başlığı', c.services.title, L.sectionTitle],
      ['Həkimlər başlığı', c.doctors.title, L.sectionTitle],
      ['Həkimlər mətni', c.doctors.description, L.sectionDescription],
      ['Check-up bölməsi başlığı', c.checkups.title, L.sectionTitle],
      ['Check-up bölməsi mətni', c.checkups.description, L.sectionDescription],
      ['Qəbul forması başlığı', c.appointment.title, L.sectionTitle],
      ['Qəbul forması mətni', c.appointment.description, L.sectionDescription],
      ...c.stats.flatMap((stat, index): [string, string, number][] => [
        [`Statistika ${index + 1} dəyəri`, stat.value, L.statValue],
        [`Statistika ${index + 1} adı`, stat.label, L.statLabel],
      ]),
    ];

    for (const [label, value, max] of required) {
      if (isBlank(value)) return fail(`${label} boş ola bilməz.`);
      if (tooLong(value, max)) return fail(`${label} ən çox ${max} simvol ola bilər.`);
    }
  }
  return null;
}

function trimContent(c: HomePageContent): HomePageContent {
  const section = (s: { title: string; description: string }) => ({
    title: s.title.trim(),
    description: s.description.trim(),
  });
  return {
    hero: {
      badge: c.hero.badge.trim(),
      title: c.hero.title.trim(),
      description: c.hero.description.trim(),
      ctaLabel: c.hero.ctaLabel.trim(),
    },
    stats: c.stats.map((stat) => ({ value: stat.value.trim(), label: stat.label.trim() })),
    checkupCard: section(c.checkupCard),
    services: { title: c.services.title.trim() },
    doctors: section(c.doctors),
    checkups: section(c.checkups),
    appointment: section(c.appointment),
  };
}

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="flex items-baseline justify-between gap-3 text-sm font-medium text-slate-700">
        {label}
        {hint ? <span className="text-xs font-normal text-slate-400">{hint}</span> : null}
      </span>
      {children}
    </label>
  );
}

function SectionCard({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <Card className="border-slate-200 shadow-sm">
      <CardHeader>
        <CardTitle className="text-base">{title}</CardTitle>
        {description ? <p className="text-sm text-slate-500">{description}</p> : null}
      </CardHeader>
      <CardContent className="space-y-4">{children}</CardContent>
    </Card>
  );
}

export default function AdminHomePage() {
  const [forms, setForms] = useState<FormsState>(buildDefaultForms);
  const [savedLocales, setSavedLocales] = useState<Record<HomeLocale, boolean>>({ az: false, en: false, ru: false });
  const [heroImage, setHeroImage] = useState<HeroImage>(null);
  const [activeLocale, setActiveLocale] = useState<HomeLocale>('az');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);

  const loadPage = async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const record = await getAdminHomePage();
      const defaults = buildDefaultForms();
      setForms({ az: record.az ?? defaults.az, en: record.en ?? defaults.en, ru: record.ru ?? defaults.ru });
      setSavedLocales({ az: Boolean(record.az), en: Boolean(record.en), ru: Boolean(record.ru) });
      setHeroImage(record.heroImage);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Məzmun yüklənmədi.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadPage();
  }, []);

  useEffect(() => {
    if (!successMessage) return;
    const timeoutId = window.setTimeout(() => setSuccessMessage(null), 4000);
    return () => window.clearTimeout(timeoutId);
  }, [successMessage]);

  const content = forms[activeLocale];

  /**
   * Immutable update of the active language. `mutate` runs synchronously in the event handler on purpose:
   * it reads `event.target.value`, which React resets on controlled inputs before a deferred updater runs.
   */
  const update = (mutate: (draft: HomePageContent) => void) => {
    const locale = activeLocale;
    const draft = structuredClone(forms[locale]);
    mutate(draft);
    setForms((current) => ({ ...current, [locale]: draft }));
  };

  const restoreDefaults = () => {
    if (!window.confirm(`${LOCALE_LABELS[activeLocale]} dili üçün standart mətnlər bərpa edilsin? Yadda saxlanmamış dəyişikliklər itəcək.`)) {
      return;
    }
    setForms((current) => ({ ...current, [activeLocale]: getDefaultHomeContent(activeLocale) }));
  };

  const handleImageChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setErrorMessage(null);

    if (!HERO_IMAGE_TYPES.includes(file.type)) {
      setErrorMessage('Banner üçün JPG, PNG, WEBP və ya AVIF şəkli seçin.');
      return;
    }
    if (file.size > HERO_IMAGE_MAX_BYTES) {
      setErrorMessage('Şəkil ən çox 8 MB ola bilər.');
      return;
    }

    setUploadingImage(true);
    try {
      const media = await uploadAdminMedia(file);
      setHeroImage({ id: media.id, url: media.url });
      setSuccessMessage('Şəkil yükləndi. Saytda görünməsi üçün “Dəyişiklikləri Yadda Saxla” düyməsini basın.');
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Şəkil yüklənmədi.');
    } finally {
      setUploadingImage(false);
    }
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    const problem = validateForms(forms);
    if (problem) {
      setActiveLocale(problem.locale);
      setErrorMessage(problem.message);
      return;
    }

    setSaving(true);
    try {
      await updateAdminHomePage({
        az: trimContent(forms.az),
        en: trimContent(forms.en),
        ru: trimContent(forms.ru),
        heroImageMediaId: heroImage?.id ?? null,
      });
      setSuccessMessage('Ana səhifə yeniləndi.');
      await loadPage();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Yadda saxlama zamanı xəta baş verdi.');
    } finally {
      setSaving(false);
    }
  };

  const textInput = (value: string, max: number, onChange: (value: string) => void) => (
    <Input value={value} maxLength={max} onChange={(e) => onChange(e.target.value)} />
  );
  const textArea = (value: string, max: number, onChange: (value: string) => void) => (
    <Textarea className="min-h-20" value={value} maxLength={max} onChange={(e) => onChange(e.target.value)} />
  );
  const counter = (value: string, max: number) => `${value.length}/${max}`;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">Ana səhifə (Admin)</h2>
          <p className="text-slate-500">Banner, statistika və bölmə başlıqlarının idarə edilməsi.</p>
        </div>
        <Button asChild variant="outline" className="self-start">
          <a href={`/${activeLocale}`} target="_blank" rel="noreferrer">
            <ExternalLink className="mr-2 h-4 w-4" />
            Səhifəyə bax
          </a>
        </Button>
      </div>

      <Card className="border-brand-blue/20 bg-brand-blue-soft/40 shadow-sm">
        <CardHeader>
          <CardTitle className="text-base">Ana səhifənin digər hissələri</CardTitle>
          <p className="text-sm text-slate-600">Bu hissələrin məzmunu öz admin bölmələrindən gəlir:</p>
        </CardHeader>
        <CardContent>
          <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {RELATED_SECTIONS.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  className="group flex h-full items-start justify-between gap-3 rounded-lg border border-slate-200 bg-white px-3 py-2.5 transition hover:border-brand-blue/40 hover:shadow-sm"
                >
                  <span>
                    <span className="block text-sm font-semibold text-slate-900 group-hover:text-brand-blue">{item.label}</span>
                    <span className="block text-xs text-slate-500">{item.note}</span>
                  </span>
                  <ArrowRight className="mt-0.5 h-4 w-4 shrink-0 text-slate-400 group-hover:text-brand-blue" />
                </Link>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>

      {errorMessage ? (
        <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{errorMessage}</div>
      ) : null}
      {successMessage ? (
        <div className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">{successMessage}</div>
      ) : null}

      {loading ? (
        <Card className="border-slate-200 shadow-sm">
          <CardContent className="space-y-3 pt-6">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-40 w-full" />
            <Skeleton className="h-64 w-full" />
          </CardContent>
        </Card>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-6">
          <SectionCard
            title="Banner şəkli"
            description="Bütün dillər üçün ortaqdır. Tövsiyə: üfüqi şəkil, ən azı 1920×1080 px. Mətn solda olduğu üçün şəklin əsas hissəsi sağda olsun."
          >
            <div className="flex flex-col gap-4 md:flex-row md:items-start">
              <div className="relative aspect-[16/7] w-full overflow-hidden rounded-xl bg-brand-blue-dark md:max-w-md">
                {/* eslint-disable-next-line @next/next/no-img-element -- admin preview of a CDN or bundled image */}
                <img
                  src={heroImage?.url ?? DEFAULT_HERO_IMAGE}
                  alt="Banner önizləməsi"
                  className="h-full w-full object-cover object-[center_27%]"
                />
                <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(16,55,114,0.88),rgba(16,55,114,0.62)_44%,rgba(16,55,114,0.18))]" />
                <span className="absolute bottom-2 left-2 rounded-full bg-white/90 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                  {heroImage ? 'Yüklənmiş şəkil' : 'Standart şəkil'}
                </span>
              </div>
              <div className="flex flex-col gap-2">
                <input
                  ref={imageInputRef}
                  type="file"
                  accept={HERO_IMAGE_TYPES.join(',')}
                  className="hidden"
                  onChange={(event) => void handleImageChange(event)}
                />
                <Button
                  type="button"
                  variant="outline"
                  disabled={uploadingImage}
                  onClick={() => imageInputRef.current?.click()}
                >
                  {uploadingImage ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <ImageUp className="mr-2 h-4 w-4" />}
                  Şəkil yüklə
                </Button>
                {heroImage ? (
                  <Button type="button" variant="ghost" onClick={() => setHeroImage(null)} disabled={uploadingImage}>
                    <RotateCcw className="mr-2 h-4 w-4" />
                    Standart şəklə qaytar
                  </Button>
                ) : null}
                <p className="text-xs text-slate-500">JPG, PNG, WEBP, AVIF · maks. 8 MB</p>
              </div>
            </div>
          </SectionCard>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1 shadow-sm">
              {HOME_LOCALES.map((locale) => (
                <button
                  key={locale}
                  type="button"
                  onClick={() => setActiveLocale(locale)}
                  className={cn(
                    'rounded-md px-4 py-1.5 text-sm font-medium transition-colors',
                    activeLocale === locale ? 'bg-brand-blue text-white' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
                  )}
                >
                  {locale.toUpperCase()}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-3">
              {!savedLocales[activeLocale] ? (
                <span className="rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-medium text-amber-700">
                  Standart mətn göstərilir
                </span>
              ) : null}
              <Button type="button" variant="ghost" size="sm" onClick={restoreDefaults}>
                <RotateCcw className="mr-2 h-4 w-4" />
                Standarta qaytar
              </Button>
            </div>
          </div>

          <SectionCard title="Banner mətni" description="Ana səhifənin ən yuxarısındakı böyük blok.">
            <div className="grid gap-4 md:grid-cols-2">
              <Field label="Nişan" hint={counter(content.hero.badge, HOME_LIMITS.badge)}>
                {textInput(content.hero.badge, HOME_LIMITS.badge, (v) => update((d) => { d.hero.badge = v; }))}
              </Field>
              <Field label="Düymə mətni" hint={counter(content.hero.ctaLabel, HOME_LIMITS.button)}>
                {textInput(content.hero.ctaLabel, HOME_LIMITS.button, (v) => update((d) => { d.hero.ctaLabel = v; }))}
              </Field>
            </div>
            <Field label="Başlıq" hint={counter(content.hero.title, HOME_LIMITS.heroTitle)}>
              {textInput(content.hero.title, HOME_LIMITS.heroTitle, (v) => update((d) => { d.hero.title = v; }))}
            </Field>
            <Field label="Mətn" hint={counter(content.hero.description, HOME_LIMITS.heroDescription)}>
              {textArea(content.hero.description, HOME_LIMITS.heroDescription, (v) => update((d) => { d.hero.description = v; }))}
            </Field>
          </SectionCard>

          <SectionCard
            title="Banner statistikası"
            description={
              savedLocales[activeLocale]
                ? 'Banner altındakı 3 rəqəm.'
                : 'Banner altındakı 3 rəqəm. İlk dəfə yadda saxlanana qədər pasiyent və həkim sayı köhnə statistika mənbəyindən göstərilir.'
            }
          >
            <div className="grid gap-4 md:grid-cols-3">
              {content.stats.map((stat, index) => (
                <div key={index} className="space-y-3 rounded-xl border border-slate-200 p-4">
                  <span className="text-sm font-semibold text-slate-700">{STAT_HINTS[index]}</span>
                  <Input
                    placeholder="Dəyər (məs. 15,000+)"
                    maxLength={HOME_LIMITS.statValue}
                    value={stat.value}
                    onChange={(e) => {
                      const value = e.target.value;
                      update((d) => { d.stats[index].value = value; });
                    }}
                  />
                  <Input
                    placeholder="Ad"
                    maxLength={HOME_LIMITS.statLabel}
                    value={stat.label}
                    onChange={(e) => {
                      const value = e.target.value;
                      update((d) => { d.stats[index].label = value; });
                    }}
                  />
                </div>
              ))}
            </div>
          </SectionCard>

          <SectionCard title="Check-up kartı (banner)" description="Bannerin sağındakı kart. Paketlər “Check-up paketləri” bölməsindən gəlir.">
            <Field label="Başlıq" hint={counter(content.checkupCard.title, HOME_LIMITS.cardTitle)}>
              {textInput(content.checkupCard.title, HOME_LIMITS.cardTitle, (v) => update((d) => { d.checkupCard.title = v; }))}
            </Field>
            <Field label="Mətn" hint={counter(content.checkupCard.description, HOME_LIMITS.cardDescription)}>
              {textInput(content.checkupCard.description, HOME_LIMITS.cardDescription, (v) => update((d) => { d.checkupCard.description = v; }))}
            </Field>
          </SectionCard>

          <SectionCard title="Xidmətlər bölməsi">
            <Field label="Başlıq" hint={counter(content.services.title, HOME_LIMITS.sectionTitle)}>
              {textInput(content.services.title, HOME_LIMITS.sectionTitle, (v) => update((d) => { d.services.title = v; }))}
            </Field>
          </SectionCard>

          <SectionCard title="Həkim heyəti bölməsi">
            <Field label="Başlıq" hint={counter(content.doctors.title, HOME_LIMITS.sectionTitle)}>
              {textInput(content.doctors.title, HOME_LIMITS.sectionTitle, (v) => update((d) => { d.doctors.title = v; }))}
            </Field>
            <Field label="Mətn" hint={counter(content.doctors.description, HOME_LIMITS.sectionDescription)}>
              {textArea(content.doctors.description, HOME_LIMITS.sectionDescription, (v) => update((d) => { d.doctors.description = v; }))}
            </Field>
          </SectionCard>

          <SectionCard title="Check up xidmətləri bölməsi" description="Paket kartları “Check-up paketləri” bölməsindən gəlir (ən çox 6).">
            <Field label="Başlıq" hint={counter(content.checkups.title, HOME_LIMITS.sectionTitle)}>
              {textInput(content.checkups.title, HOME_LIMITS.sectionTitle, (v) => update((d) => { d.checkups.title = v; }))}
            </Field>
            <Field label="Mətn" hint={counter(content.checkups.description, HOME_LIMITS.sectionDescription)}>
              {textArea(content.checkups.description, HOME_LIMITS.sectionDescription, (v) => update((d) => { d.checkups.description = v; }))}
            </Field>
          </SectionCard>

          <SectionCard title="Qəbul forması bölməsi">
            <Field label="Başlıq" hint={counter(content.appointment.title, HOME_LIMITS.sectionTitle)}>
              {textInput(content.appointment.title, HOME_LIMITS.sectionTitle, (v) => update((d) => { d.appointment.title = v; }))}
            </Field>
            <Field label="Mətn" hint={counter(content.appointment.description, HOME_LIMITS.sectionDescription)}>
              {textArea(content.appointment.description, HOME_LIMITS.sectionDescription, (v) => update((d) => { d.appointment.description = v; }))}
            </Field>
          </SectionCard>

          <div className="sticky bottom-0 z-10 -mx-1 flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white/95 px-4 py-3 shadow-[0_-8px_24px_-16px_rgba(15,23,42,0.25)] backdrop-blur">
            <Button className="bg-brand-orange hover:bg-brand-orange-dark text-white" disabled={saving || uploadingImage}>
              {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Dəyişiklikləri Yadda Saxla
            </Button>
            <Button type="button" variant="outline" onClick={() => void loadPage()} disabled={saving}>
              Yenilə
            </Button>
            <span className="text-xs text-slate-500">Bütün dillər və banner şəkli birlikdə yadda saxlanılır.</span>
          </div>
        </form>
      )}
    </div>
  );
}
