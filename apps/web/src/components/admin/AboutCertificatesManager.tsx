'use client';

import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import {
  ArrowDown,
  ArrowUp,
  ExternalLink,
  FileText,
  Loader2,
  Save,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  createAdminCertificate,
  deleteAdminCertificate,
  getAdminCertificates,
  reorderAdminCertificates,
  updateAdminCertificate,
  uploadAdminDocument,
  uploadAdminMedia,
  type AdminCertificateRecord,
} from '@/lib/admin-api';
import { renderPdfFirstPage, type PdfPreviewResult } from '@/lib/pdf-preview';

const MAX_PDF_SIZE_BYTES = 15 * 1024 * 1024;

type Titles = { titleAz: string; titleEn: string; titleRu: string };

const EMPTY_TITLES: Titles = { titleAz: '', titleEn: '', titleRu: '' };

type PendingUpload = {
  file: File;
  preview: PdfPreviewResult | null;
  previewUrl: string | null;
  previewError: string | null;
};

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function errorText(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

/** A4 portrait frame shared by the pending preview and the uploaded certificate cards. */
function A4Frame({ src, alt }: { src: string | null; alt: string }) {
  return (
    <div className="relative aspect-[210/297] w-full overflow-hidden rounded-lg border border-slate-200 bg-white">
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element -- admin-only preview of a CDN/blob URL
        <img src={src} alt={alt} className="h-full w-full object-contain" />
      ) : (
        <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-slate-400">
          <FileText className="h-10 w-10" />
          <span className="text-xs font-medium">PDF</span>
        </div>
      )}
    </div>
  );
}

export default function AboutCertificatesManager() {
  const [items, setItems] = useState<AdminCertificateRecord[]>([]);
  const [drafts, setDrafts] = useState<Record<string, Titles>>({});
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [pending, setPending] = useState<PendingUpload | null>(null);
  const [pendingTitles, setPendingTitles] = useState<Titles>(EMPTY_TITLES);
  const [preparing, setPreparing] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Last server state, used to tell which drafts hold unsaved edits when the list reloads.
  const itemsRef = useRef<AdminCertificateRecord[]>([]);

  const applyItems = (next: AdminCertificateRecord[]) => {
    const previous = new Map(itemsRef.current.map((item) => [item.id, item]));
    itemsRef.current = next;
    setItems(next);
    // Any action reloads the whole list; keep unsaved title edits on the other certificates.
    setDrafts((current) =>
      Object.fromEntries(
        next.map((item) => {
          const draft = current[item.id];
          const before = previous.get(item.id);
          const hasUnsavedEdit =
            draft &&
            before &&
            (draft.titleAz !== before.titleAz || draft.titleEn !== before.titleEn || draft.titleRu !== before.titleRu);
          return [
            item.id,
            hasUnsavedEdit ? draft : { titleAz: item.titleAz, titleEn: item.titleEn, titleRu: item.titleRu },
          ];
        }),
      ),
    );
  };

  const loadItems = async () => {
    setLoading(true);
    try {
      applyItems(await getAdminCertificates());
    } catch (error) {
      setErrorMessage(errorText(error, 'Sertifikatlar yüklənmədi.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadItems();
  }, []);

  useEffect(() => {
    if (!successMessage) return;
    const timeoutId = window.setTimeout(() => setSuccessMessage(null), 4000);
    return () => window.clearTimeout(timeoutId);
  }, [successMessage]);

  // Release the object URL of a discarded local preview.
  useEffect(() => {
    const url = pending?.previewUrl;
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [pending?.previewUrl]);

  const resetPending = () => {
    setPending(null);
    setPendingTitles(EMPTY_TITLES);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    setErrorMessage(null);
    setSuccessMessage(null);
    if (!file) return;

    const looksLikePdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    if (!looksLikePdf) {
      setErrorMessage('Yalnız PDF faylı yükləmək olar.');
      resetPending();
      return;
    }
    if (file.size > MAX_PDF_SIZE_BYTES) {
      setErrorMessage(`PDF ən çox ${formatBytes(MAX_PDF_SIZE_BYTES)} ola bilər (seçilən: ${formatBytes(file.size)}).`);
      resetPending();
      return;
    }

    setPreparing(true);
    try {
      const preview = await renderPdfFirstPage(file);
      setPending({ file, preview, previewUrl: URL.createObjectURL(preview.blob), previewError: null });
    } catch {
      // Still allow the upload: the public card falls back to a PDF placeholder.
      setPending({
        file,
        preview: null,
        previewUrl: null,
        previewError: 'PDF-in önizləməsi yaradıla bilmədi. Fayl önizləməsiz yüklənəcək.',
      });
    } finally {
      setPreparing(false);
    }

    // Suggest the file name as the AZ title unless the admin already typed one.
    setPendingTitles((current) =>
      current.titleAz ? current : { ...current, titleAz: file.name.replace(/\.pdf$/i, '') },
    );
  };

  const handleUpload = async () => {
    if (!pending) return;
    const titleAz = pendingTitles.titleAz.trim();
    if (!titleAz) {
      setErrorMessage('Sertifikatın AZ adı mütləqdir.');
      return;
    }

    setUploading(true);
    setErrorMessage(null);
    try {
      const document = await uploadAdminDocument(pending.file);
      const previewMedia = pending.preview
        ? await uploadAdminMedia(pending.preview.blob, pending.preview.fileName)
        : null;

      await createAdminCertificate({
        titleAz,
        titleEn: pendingTitles.titleEn.trim() || undefined,
        titleRu: pendingTitles.titleRu.trim() || undefined,
        fileMediaId: document.id,
        previewMediaId: previewMedia?.id ?? null,
      });

      resetPending();
      setSuccessMessage('Sertifikat əlavə edildi.');
      await loadItems();
    } catch (error) {
      setErrorMessage(errorText(error, 'Sertifikat yüklənmədi.'));
    } finally {
      setUploading(false);
    }
  };

  const runItemAction = async (id: string, action: () => Promise<void>, success: string) => {
    setBusyId(id);
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      await action();
      setSuccessMessage(success);
    } catch (error) {
      setErrorMessage(errorText(error, 'Əməliyyat alınmadı.'));
    } finally {
      setBusyId(null);
    }
  };

  const saveTitles = (item: AdminCertificateRecord) => {
    const draft = drafts[item.id];
    if (!draft?.titleAz.trim()) {
      setErrorMessage('Sertifikatın AZ adı boş ola bilməz.');
      return;
    }
    void runItemAction(
      item.id,
      async () => {
        await updateAdminCertificate(item.id, {
          titleAz: draft.titleAz.trim(),
          titleEn: draft.titleEn.trim() || draft.titleAz.trim(),
          titleRu: draft.titleRu.trim() || draft.titleAz.trim(),
        });
        await loadItems();
      },
      'Sertifikatın adı yeniləndi.',
    );
  };

  const togglePublished = (item: AdminCertificateRecord) =>
    void runItemAction(
      item.id,
      async () => {
        await updateAdminCertificate(item.id, { isPublished: !item.isPublished });
        await loadItems();
      },
      item.isPublished ? 'Sertifikat saytda gizlədildi.' : 'Sertifikat saytda göstərilir.',
    );

  const move = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= items.length) return;
    const ids = items.map((item) => item.id);
    [ids[index], ids[target]] = [ids[target], ids[index]];
    void runItemAction(
      items[index].id,
      async () => applyItems(await reorderAdminCertificates(ids)),
      'Sıra yeniləndi.',
    );
  };

  const remove = (item: AdminCertificateRecord) => {
    if (!window.confirm(`"${item.titleAz}" sertifikatı silinsin?`)) return;
    void runItemAction(
      item.id,
      async () => {
        await deleteAdminCertificate(item.id);
        await loadItems();
      },
      'Sertifikat silindi.',
    );
  };

  const isTitleDirty = (item: AdminCertificateRecord) => {
    const draft = drafts[item.id];
    return Boolean(
      draft &&
        (draft.titleAz !== item.titleAz || draft.titleEn !== item.titleEn || draft.titleRu !== item.titleRu),
    );
  };

  return (
    <Card className="border-slate-200 shadow-sm">
      <CardHeader>
        <CardTitle className="text-base">Sertifikat faylları ({items.length})</CardTitle>
        <p className="text-sm text-slate-500">
          PDF yükləyin — birinci səhifə A4 kart kimi saytda göstərilir, kliklədikdə PDF açılır. Bu bölmədəki
          dəyişikliklər dərhal tətbiq olunur.
        </p>
      </CardHeader>
      <CardContent className="space-y-6">
        {errorMessage ? (
          <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{errorMessage}</div>
        ) : null}
        {successMessage ? (
          <div className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
            {successMessage}
          </div>
        ) : null}

        <div className="rounded-xl border border-dashed border-slate-300 p-4">
          <div className="flex flex-col gap-4 md:flex-row">
            <div className="w-full max-w-[180px] shrink-0">
              {preparing ? (
                <Skeleton className="aspect-[210/297] w-full rounded-lg" />
              ) : (
                <A4Frame src={pending?.previewUrl ?? null} alt="Yeni sertifikatın önizləməsi" />
              )}
            </div>
            <div className="flex-1 space-y-3">
              <label className="block space-y-1.5">
                <span className="block text-sm font-medium text-slate-700">PDF faylı (maks. 15 MB)</span>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/pdf,.pdf"
                  onChange={(event) => void handleFileChange(event)}
                  disabled={uploading || preparing}
                  className="block w-full text-sm text-slate-600 file:mr-3 file:rounded-md file:border file:border-slate-200 file:bg-white file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-slate-700 hover:file:bg-slate-50"
                />
              </label>

              {pending ? (
                <p className="text-xs text-slate-500">
                  {pending.file.name} · {formatBytes(pending.file.size)}
                  {pending.preview ? ` · ${pending.preview.pageCount} səhifə` : ''}
                </p>
              ) : null}
              {pending?.previewError ? <p className="text-xs text-amber-700">{pending.previewError}</p> : null}
              {pending?.preview && !pending.preview.isA4Portrait ? (
                <p className="text-xs text-amber-700">
                  Birinci səhifə A4 portret ölçüsündə deyil — kartda kənarlarda ağ boşluq qalacaq.
                </p>
              ) : null}

              <div className="grid gap-3 md:grid-cols-3">
                <label className="block space-y-1.5">
                  <span className="block text-sm font-medium text-slate-700">Ad (AZ)</span>
                  <Input
                    value={pendingTitles.titleAz}
                    onChange={(e) => setPendingTitles((t) => ({ ...t, titleAz: e.target.value }))}
                    disabled={!pending || uploading}
                  />
                </label>
                <label className="block space-y-1.5">
                  <span className="block text-sm font-medium text-slate-700">Ad (EN)</span>
                  <Input
                    value={pendingTitles.titleEn}
                    placeholder="Boş qalsa AZ adı"
                    onChange={(e) => setPendingTitles((t) => ({ ...t, titleEn: e.target.value }))}
                    disabled={!pending || uploading}
                  />
                </label>
                <label className="block space-y-1.5">
                  <span className="block text-sm font-medium text-slate-700">Ad (RU)</span>
                  <Input
                    value={pendingTitles.titleRu}
                    placeholder="Boş qalsa AZ adı"
                    onChange={(e) => setPendingTitles((t) => ({ ...t, titleRu: e.target.value }))}
                    disabled={!pending || uploading}
                  />
                </label>
              </div>

              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  className="bg-brand-orange hover:bg-brand-orange-dark text-white"
                  onClick={() => void handleUpload()}
                  disabled={!pending || uploading || preparing}
                >
                  {uploading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Upload className="mr-2 h-4 w-4" />}
                  Sertifikatı yüklə
                </Button>
                {pending ? (
                  <Button type="button" variant="ghost" onClick={resetPending} disabled={uploading}>
                    <X className="mr-2 h-4 w-4" />
                    Ləğv et
                  </Button>
                ) : null}
              </div>
            </div>
          </div>
        </div>

        {loading ? (
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">
            {Array.from({ length: 4 }).map((_, index) => (
              <Skeleton key={index} className="aspect-[210/297] w-full rounded-lg" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <p className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-6 text-center text-sm text-slate-500">
            Hələ sertifikat yoxdur. Sertifikat olmadıqda bu bölmə saytda göstərilmir.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {items.map((item, index) => {
              const draft = drafts[item.id] ?? { titleAz: item.titleAz, titleEn: item.titleEn, titleRu: item.titleRu };
              const busy = busyId === item.id;
              return (
                <div
                  key={item.id}
                  className={`space-y-3 rounded-xl border p-3 ${item.isPublished ? 'border-slate-200' : 'border-dashed border-slate-300 bg-slate-50'}`}
                >
                  <div className="mx-auto w-full max-w-[200px]">
                    <A4Frame src={item.previewMedia?.cdnUrl ?? null} alt={item.titleAz} />
                  </div>
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                    <span className="truncate" title={item.fileMedia.originalName}>
                      {item.fileMedia.originalName} · {formatBytes(item.fileMedia.size)}
                    </span>
                    <a
                      href={item.fileMedia.cdnUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex shrink-0 items-center gap-1 text-brand-blue hover:underline"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      PDF
                    </a>
                  </div>
                  {(['titleAz', 'titleEn', 'titleRu'] as const).map((field) => (
                    <label key={field} className="block space-y-1">
                      <span className="block text-xs font-medium text-slate-600">Ad ({field.slice(-2).toUpperCase()})</span>
                      <Input
                        value={draft[field]}
                        onChange={(e) =>
                          setDrafts((current) => ({ ...current, [item.id]: { ...draft, [field]: e.target.value } }))
                        }
                        disabled={busy}
                      />
                    </label>
                  ))}
                  <label className="flex items-center gap-2 text-sm text-slate-700">
                    <input
                      type="checkbox"
                      checked={item.isPublished}
                      onChange={() => togglePublished(item)}
                      disabled={busy}
                      className="h-4 w-4 accent-brand-blue"
                    />
                    Saytda göstər
                  </label>
                  <div className="flex items-center justify-between gap-1">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={busy || !isTitleDirty(item)}
                      onClick={() => saveTitles(item)}
                    >
                      {busy ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Save className="mr-1 h-4 w-4" />}
                      Adı saxla
                    </Button>
                    <div className="flex items-center">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={busy || index === 0}
                        onClick={() => move(index, -1)}
                        aria-label="Əvvələ daşı"
                      >
                        <ArrowUp className="h-4 w-4" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={busy || index === items.length - 1}
                        onClick={() => move(index, 1)}
                        aria-label="Sona daşı"
                      >
                        <ArrowDown className="h-4 w-4" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="text-red-600 hover:text-red-700"
                        disabled={busy}
                        onClick={() => remove(item)}
                        aria-label={`${item.titleAz} sil`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
