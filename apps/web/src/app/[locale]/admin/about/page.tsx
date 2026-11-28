'use client';

import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Skeleton } from '@/components/ui/skeleton';
import { ArrowDown, ArrowUp, ExternalLink, Loader2, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { getAdminAboutPage, updateAdminAboutPage } from '@/lib/admin-api';
import {
  ABOUT_LOCALES,
  ABOUT_MISSION_POINTS_MAX,
  ABOUT_STAT_VALUE_MAX,
  ABOUT_TIMELINE_ITEMS_MAX,
  getDefaultAboutContent,
  withAboutDefaults,
  type AboutLocale,
  type AboutPageContent,
} from '@/lib/about-content';
import { cn } from '@/lib/utils';
import AboutCertificatesManager from '@/components/admin/AboutCertificatesManager';

type FormsState = Record<AboutLocale, AboutPageContent>;

const LOCALE_LABELS: Record<AboutLocale, string> = {
  az: 'Azərbaycan',
  en: 'English',
  ru: 'Русский',
};

const STAT_HINTS = ['Təcrübə', 'Pasiyentlər', 'Həkimlər', 'Şöbələr'];

function buildDefaultForms(): FormsState {
  return {
    az: getDefaultAboutContent('az'),
    en: getDefaultAboutContent('en'),
    ru: getDefaultAboutContent('ru'),
  };
}

function isBlank(value: string): boolean {
  return value.trim().length === 0;
}

/** Returns the first problem found, so the editor can jump to the offending language tab. */
function validateForms(forms: FormsState): { locale: AboutLocale; message: string } | null {
  for (const locale of ABOUT_LOCALES) {
    const c = forms[locale];
    const fail = (message: string) => ({ locale, message: `${locale.toUpperCase()}: ${message}` });

    if (isBlank(c.heroTitle) || isBlank(c.heroDescription)) return fail('Hero başlıq və mətn boş ola bilməz.');
    if (isBlank(c.mission.badge) || isBlank(c.mission.title) || isBlank(c.mission.description)) {
      return fail('Missiya bölməsinin bütün sahələri doldurulmalıdır.');
    }
    if (c.mission.points.length === 0) return fail('Ən azı bir missiya bəndi olmalıdır.');
    if (c.mission.points.some(isBlank)) return fail('Boş missiya bəndi var.');
    if (isBlank(c.coreValues.title) || isBlank(c.coreValues.description)) {
      return fail('Dəyərlər bölməsinin başlıq və mətni doldurulmalıdır.');
    }
    if (c.coreValues.items.some((item) => isBlank(item.title) || isBlank(item.description))) {
      return fail('Hər dəyər kartının başlıq və mətni olmalıdır.');
    }
    if (isBlank(c.timeline.title) || isBlank(c.timeline.description)) {
      return fail('Tarixçə bölməsinin başlıq və mətni doldurulmalıdır.');
    }
    if (c.timeline.items.length === 0) return fail('Ən azı bir tarixçə mərhələsi olmalıdır.');
    if (c.timeline.items.some((item) => isBlank(item.year) || isBlank(item.title) || isBlank(item.description))) {
      return fail('Hər tarixçə mərhələsinin il, başlıq və mətni olmalıdır.');
    }
    if (c.stats.some((stat) => isBlank(stat.value) || isBlank(stat.label))) {
      return fail('Hər statistikanın dəyəri və adı olmalıdır.');
    }
    if (isBlank(c.certificates.title) || isBlank(c.certificates.description)) {
      return fail('Sertifikatlar bölməsinin başlıq və mətni doldurulmalıdır.');
    }
    if (c.stats.some((stat) => stat.value.trim().length > ABOUT_STAT_VALUE_MAX)) {
      return fail(`Statistika dəyəri ən çox ${ABOUT_STAT_VALUE_MAX} simvol ola bilər.`);
    }
  }
  return null;
}

function trimContent(c: AboutPageContent): AboutPageContent {
  return {
    heroTitle: c.heroTitle.trim(),
    heroDescription: c.heroDescription.trim(),
    mission: {
      badge: c.mission.badge.trim(),
      title: c.mission.title.trim(),
      description: c.mission.description.trim(),
      points: c.mission.points.map((point) => point.trim()),
    },
    coreValues: {
      title: c.coreValues.title.trim(),
      description: c.coreValues.description.trim(),
      items: c.coreValues.items.map((item) => ({ title: item.title.trim(), description: item.description.trim() })),
    },
    timeline: {
      title: c.timeline.title.trim(),
      description: c.timeline.description.trim(),
      items: c.timeline.items.map((item) => ({
        year: item.year.trim(),
        title: item.title.trim(),
        description: item.description.trim(),
      })),
    },
    stats: c.stats.map((stat) => ({ value: stat.value.trim(), label: stat.label.trim() })),
    certificates: {
      title: c.certificates.title.trim(),
      description: c.certificates.description.trim(),
    },
  };
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="block text-sm font-medium text-slate-700">{label}</span>
      {children}
    </label>
  );
}

export default function AdminAboutPage() {
  const [forms, setForms] = useState<FormsState>(buildDefaultForms);
  const [savedLocales, setSavedLocales] = useState<Record<AboutLocale, boolean>>({ az: false, en: false, ru: false });
  const [activeLocale, setActiveLocale] = useState<AboutLocale>('az');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const loadPage = async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const record = await getAdminAboutPage();
      const defaults = buildDefaultForms();
      setForms({
        az: record.az ? withAboutDefaults(record.az, 'az') : defaults.az,
        en: record.en ? withAboutDefaults(record.en, 'en') : defaults.en,
        ru: record.ru ? withAboutDefaults(record.ru, 'ru') : defaults.ru,
      });
      setSavedLocales({ az: Boolean(record.az), en: Boolean(record.en), ru: Boolean(record.ru) });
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
   * Applies an immutable update to the active language's content.
   * `mutate` runs synchronously inside the event handler on purpose: it usually reads
   * `event.target.value`, which React resets on controlled inputs before a deferred
   * state updater would run — so the edit must be captured here, not inside setForms.
   */
  const update = (mutate: (draft: AboutPageContent) => void) => {
    const locale = activeLocale;
    const draft = structuredClone(forms[locale]);
    mutate(draft);
    setForms((current) => ({ ...current, [locale]: draft }));
  };

  const moveTimelineItem = (index: number, direction: -1 | 1) => {
    update((draft) => {
      const target = index + direction;
      if (target < 0 || target >= draft.timeline.items.length) return;
      const [item] = draft.timeline.items.splice(index, 1);
      draft.timeline.items.splice(target, 0, item);
    });
  };

  const restoreDefaults = () => {
    if (!window.confirm(`${LOCALE_LABELS[activeLocale]} dili üçün standart mətnlər bərpa edilsin? Yadda saxlanmamış dəyişikliklər itəcək.`)) {
      return;
    }
    setForms((current) => ({ ...current, [activeLocale]: getDefaultAboutContent(activeLocale) }));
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
      await updateAdminAboutPage({
        az: trimContent(forms.az),
        en: trimContent(forms.en),
        ru: trimContent(forms.ru),
      });
      setSuccessMessage('Haqqımızda səhifəsi yeniləndi.');
      await loadPage();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Yadda saxlama zamanı xəta baş verdi.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">Haqqımızda (Admin)</h2>
          <p className="text-slate-500">“Haqqımızda” səhifəsinin mətnlərinin idarə edilməsi.</p>
        </div>
        <Button asChild variant="outline" className="self-start">
          <a href={`/${activeLocale}/about`} target="_blank" rel="noreferrer">
            <ExternalLink className="mr-2 h-4 w-4" />
            Səhifəyə bax
          </a>
        </Button>
      </div>

      {errorMessage ? (
        <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{errorMessage}</div>
      ) : null}
      {successMessage ? (
        <div className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
          {successMessage}
        </div>
      ) : null}

      {loading ? (
        <Card className="border-slate-200 shadow-sm">
          <CardContent className="space-y-3 pt-6">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-28 w-full" />
            <Skeleton className="h-64 w-full" />
          </CardContent>
        </Card>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1 shadow-sm">
              {ABOUT_LOCALES.map((locale) => (
                <button
                  key={locale}
                  type="button"
                  onClick={() => setActiveLocale(locale)}
                  className={cn(
                    'rounded-md px-4 py-1.5 text-sm font-medium transition-colors',
                    activeLocale === locale
                      ? 'bg-brand-blue text-white'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
                  )}
                >
                  {locale.toUpperCase()}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-3">
              {!savedLocales[activeLocale] ? (
                <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-medium text-amber-700 border border-amber-200">
                  Standart mətn göstərilir
                </span>
              ) : null}
              <Button type="button" variant="ghost" size="sm" onClick={restoreDefaults}>
                <RotateCcw className="mr-2 h-4 w-4" />
                Standarta qaytar
              </Button>
            </div>
          </div>

          <Card className="border-slate-200 shadow-sm">
            <CardHeader>
              <CardTitle className="text-base">Giriş bölməsi</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <Field label="Başlıq">
                <Input value={content.heroTitle} onChange={(e) => update((d) => { d.heroTitle = e.target.value; })} />
              </Field>
              <Field label="Mətn">
                <Textarea
                  className="min-h-20"
                  value={content.heroDescription}
                  onChange={(e) => update((d) => { d.heroDescription = e.target.value; })}
                />
              </Field>
            </CardContent>
          </Card>

          <Card className="border-slate-200 shadow-sm">
            <CardHeader>
              <CardTitle className="text-base">Missiya</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 md:grid-cols-3">
                <Field label="Nişan (badge)">
                  <Input value={content.mission.badge} onChange={(e) => update((d) => { d.mission.badge = e.target.value; })} />
                </Field>
                <div className="md:col-span-2">
                  <Field label="Başlıq">
                    <Input value={content.mission.title} onChange={(e) => update((d) => { d.mission.title = e.target.value; })} />
                  </Field>
                </div>
              </div>
              <Field label="Mətn">
                <Textarea
                  className="min-h-24"
                  value={content.mission.description}
                  onChange={(e) => update((d) => { d.mission.description = e.target.value; })}
                />
              </Field>
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-sm font-medium text-slate-700">
                    Bəndlər ({content.mission.points.length}/{ABOUT_MISSION_POINTS_MAX})
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={content.mission.points.length >= ABOUT_MISSION_POINTS_MAX}
                    onClick={() => update((d) => { d.mission.points.push(''); })}
                  >
                    <Plus className="mr-2 h-4 w-4" />
                    Bənd əlavə et
                  </Button>
                </div>
                {content.mission.points.map((point, index) => (
                  <div key={index} className="flex items-center gap-2">
                    <Input
                      value={point}
                      placeholder={`Bənd ${index + 1}`}
                      onChange={(e) => update((d) => { d.mission.points[index] = e.target.value; })}
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="text-red-600 hover:text-red-700"
                      disabled={content.mission.points.length <= 1}
                      onClick={() => update((d) => { d.mission.points.splice(index, 1); })}
                      aria-label={`Bənd ${index + 1} sil`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card className="border-slate-200 shadow-sm">
            <CardHeader>
              <CardTitle className="text-base">Əsas dəyərlər</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <Field label="Başlıq">
                <Input value={content.coreValues.title} onChange={(e) => update((d) => { d.coreValues.title = e.target.value; })} />
              </Field>
              <Field label="Mətn">
                <Textarea
                  className="min-h-20"
                  value={content.coreValues.description}
                  onChange={(e) => update((d) => { d.coreValues.description = e.target.value; })}
                />
              </Field>
              <div className="grid gap-4 lg:grid-cols-3">
                {content.coreValues.items.map((item, index) => (
                  <div key={index} className="space-y-3 rounded-xl border border-slate-200 p-4">
                    <span className="text-sm font-semibold text-slate-700">Kart {index + 1}</span>
                    <Input
                      placeholder="Başlıq"
                      value={item.title}
                      onChange={(e) => update((d) => { d.coreValues.items[index].title = e.target.value; })}
                    />
                    <Textarea
                      className="min-h-24"
                      placeholder="Mətn"
                      value={item.description}
                      onChange={(e) => update((d) => { d.coreValues.items[index].description = e.target.value; })}
                    />
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card className="border-slate-200 shadow-sm">
            <CardHeader>
              <div className="flex items-center justify-between gap-4">
                <CardTitle className="text-base">
                  Tarixçə ({content.timeline.items.length}/{ABOUT_TIMELINE_ITEMS_MAX})
                </CardTitle>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={content.timeline.items.length >= ABOUT_TIMELINE_ITEMS_MAX}
                  onClick={() => update((d) => { d.timeline.items.push({ year: '', title: '', description: '' }); })}
                >
                  <Plus className="mr-2 h-4 w-4" />
                  Mərhələ əlavə et
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <Field label="Başlıq">
                <Input value={content.timeline.title} onChange={(e) => update((d) => { d.timeline.title = e.target.value; })} />
              </Field>
              <Field label="Mətn">
                <Textarea
                  className="min-h-20"
                  value={content.timeline.description}
                  onChange={(e) => update((d) => { d.timeline.description = e.target.value; })}
                />
              </Field>
              {content.timeline.items.map((item, index) => (
                <div key={index} className="rounded-xl border border-slate-200 p-4">
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <span className="text-sm font-semibold text-slate-700">Mərhələ {index + 1}</span>
                    <div className="flex items-center gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={index === 0}
                        onClick={() => moveTimelineItem(index, -1)}
                        aria-label="Yuxarı daşı"
                      >
                        <ArrowUp className="h-4 w-4" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={index === content.timeline.items.length - 1}
                        onClick={() => moveTimelineItem(index, 1)}
                        aria-label="Aşağı daşı"
                      >
                        <ArrowDown className="h-4 w-4" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="text-red-600 hover:text-red-700"
                        disabled={content.timeline.items.length <= 1}
                        onClick={() => update((d) => { d.timeline.items.splice(index, 1); })}
                        aria-label={`Mərhələ ${index + 1} sil`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                  <div className="grid gap-3 md:grid-cols-4">
                    <Input
                      placeholder="İl / dövr"
                      value={item.year}
                      onChange={(e) => update((d) => { d.timeline.items[index].year = e.target.value; })}
                    />
                    <div className="md:col-span-3">
                      <Input
                        placeholder="Başlıq"
                        value={item.title}
                        onChange={(e) => update((d) => { d.timeline.items[index].title = e.target.value; })}
                      />
                    </div>
                  </div>
                  <Textarea
                    className="mt-3 min-h-20"
                    placeholder="Mətn"
                    value={item.description}
                    onChange={(e) => update((d) => { d.timeline.items[index].description = e.target.value; })}
                  />
                </div>
              ))}
            </CardContent>
          </Card>

          <Card className="border-slate-200 shadow-sm">
            <CardHeader>
              <CardTitle className="text-base">Statistika</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {content.stats.map((stat, index) => (
                  <div key={index} className="space-y-3 rounded-xl border border-slate-200 p-4">
                    <span className="text-sm font-semibold text-slate-700">{STAT_HINTS[index] ?? `Statistika ${index + 1}`}</span>
                    <Input
                      placeholder="Dəyər (məs. 15K+)"
                      maxLength={ABOUT_STAT_VALUE_MAX}
                      value={stat.value}
                      onChange={(e) => update((d) => { d.stats[index].value = e.target.value; })}
                    />
                    <Input
                      placeholder="Ad"
                      value={stat.label}
                      onChange={(e) => update((d) => { d.stats[index].label = e.target.value; })}
                    />
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card className="border-slate-200 shadow-sm">
            <CardHeader>
              <CardTitle className="text-base">Sertifikatlar — bölmə başlığı və mətni</CardTitle>
              <p className="text-sm text-slate-500">Saytda sertifikat kartlarının üstündə göstərilir. Hər dil üçün ayrıca (yuxarıdakı AZ / EN / RU tabları).</p>
            </CardHeader>
            <CardContent className="space-y-4">
              <Field label="Başlıq">
                <Input value={content.certificates.title} onChange={(e) => update((d) => { d.certificates.title = e.target.value; })} />
              </Field>
              <Field label="Mətn">
                <Textarea
                  className="min-h-20"
                  value={content.certificates.description}
                  onChange={(e) => update((d) => { d.certificates.description = e.target.value; })}
                />
              </Field>
              <p className="text-xs text-slate-500">PDF faylları aşağıdakı “Sertifikat faylları” kartından idarə olunur.</p>
            </CardContent>
          </Card>

          <div className="sticky bottom-0 z-10 -mx-1 flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white/95 px-4 py-3 shadow-[0_-8px_24px_-16px_rgba(15,23,42,0.25)] backdrop-blur">
            <Button className="bg-brand-orange hover:bg-brand-orange-dark text-white" disabled={saving}>
              {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Dəyişiklikləri Yadda Saxla
            </Button>
            <Button type="button" variant="outline" onClick={() => void loadPage()} disabled={saving}>
              Yenilə
            </Button>
            <span className="text-xs text-slate-500">Bütün dillər birlikdə yadda saxlanılır.</span>
          </div>
        </form>
      )}

      <AboutCertificatesManager />
    </div>
  );
}
