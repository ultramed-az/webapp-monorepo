'use client';

import { useRef, useState, type KeyboardEvent } from 'react';
import Image from 'next/image';
import { useTranslations } from 'next-intl';
import { ChevronLeft, ChevronRight, ExternalLink, FileText, Maximize2, ShieldCheck, X } from 'lucide-react';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import type { CertificateItem } from '@/lib/about-content';
import { shouldBypassImageOptimization } from '@/lib/image';
import { cn } from '@/lib/utils';

type CertificatesGalleryProps = {
    certificates: CertificateItem[];
};

/**
 * Card sizing by how many certificates there are, so a clinic with one or two documents
 * still gets a substantial section. Phones always stack one full-width card per row; from `sm`
 * at most 3 cards share a row and further rows stay centred.
 * Widths subtract the flex gap (24px sm, 32px lg) so full rows fit exactly.
 */
function getLayout(total: number): { item: string; sizes: string } {
    if (total === 1) {
        return {
            item: 'w-full max-w-[360px] sm:max-w-[400px] lg:max-w-[440px]',
            sizes: '(min-width: 1024px) 440px, (min-width: 640px) 400px, 90vw',
        };
    }
    if (total === 2) {
        return {
            item: 'w-full max-w-[360px] sm:w-[calc(50%-12px)] sm:max-w-[340px] lg:w-[calc(50%-16px)] lg:max-w-[380px]',
            sizes: '(min-width: 1024px) 380px, (min-width: 640px) 340px, 90vw',
        };
    }
    return {
        item: 'w-full max-w-[360px] sm:w-[calc(33.333%-16px)] sm:max-w-none lg:w-[calc(33.333%-22px)] lg:max-w-[320px]',
        sizes: '(min-width: 1024px) 320px, (min-width: 640px) 33vw, 90vw',
    };
}

function CertificatePreview({ certificate, sizes }: { certificate: CertificateItem; sizes: string }) {
    if (!certificate.previewUrl) {
        return (
            <span className="flex h-full w-full flex-col items-center justify-center gap-2 text-brand-blue">
                <FileText className="h-10 w-10 sm:h-12 sm:w-12" />
            </span>
        );
    }

    return (
        <Image
            src={certificate.previewUrl}
            alt={certificate.title}
            fill
            sizes={sizes}
            className="object-contain"
            unoptimized={shouldBypassImageOptimization(certificate.previewUrl)}
        />
    );
}

export default function CertificatesGallery({ certificates }: CertificatesGalleryProps) {
    const t = useTranslations('AboutPage.certificateViewer');
    const [activeIndex, setActiveIndex] = useState<number | null>(null);
    const cardRefs = useRef<(HTMLButtonElement | null)[]>([]);
    // The dialog is controlled (no Radix trigger), so return focus to the last viewed card ourselves.
    const lastViewedIndex = useRef(0);

    const total = certificates.length;
    const active = activeIndex === null ? null : certificates[activeIndex];
    const hasMany = total > 1;
    const layout = getLayout(total);

    const show = (index: number) => {
        lastViewedIndex.current = index;
        setActiveIndex(index);
    };

    const step = (direction: -1 | 1) => {
        if (activeIndex === null) return;
        show((activeIndex + direction + total) % total);
    };

    const handleViewerKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
        if (!hasMany) return;
        if (event.key === 'ArrowRight') {
            event.preventDefault();
            step(1);
        } else if (event.key === 'ArrowLeft') {
            event.preventDefault();
            step(-1);
        }
    };

    return (
        <>
            <ul className="mx-auto flex max-w-5xl flex-wrap items-start justify-center gap-8 sm:gap-6 lg:gap-8">
                {certificates.map((certificate, index) => (
                    <li key={certificate.id} className={layout.item}>
                        <button
                            ref={(element) => {
                                cardRefs.current[index] = element;
                            }}
                            type="button"
                            onClick={() => show(index)}
                            className="group block w-full text-left focus-visible:outline-none"
                            aria-label={`${certificate.title} — ${t('view')}`}
                        >
                            <span className="relative block rounded-2xl bg-white p-2 shadow-[0_1px_2px_rgba(15,23,42,0.06),0_12px_28px_-16px_rgba(15,23,42,0.35)] ring-1 ring-slate-200/80 transition duration-300 ease-out group-hover:-translate-y-1 group-hover:shadow-[0_2px_4px_rgba(15,23,42,0.06),0_24px_40px_-20px_rgba(21,72,158,0.45)] group-focus-visible:ring-2 group-focus-visible:ring-brand-blue sm:p-3">
                                <span className="relative block aspect-[210/297] overflow-hidden rounded-lg bg-slate-50 ring-1 ring-inset ring-slate-100">
                                    <CertificatePreview
                                        certificate={certificate}
                                        sizes={layout.sizes}
                                    />

                                    {/* Hover affordance on pointer devices */}
                                    <span className="pointer-events-none absolute inset-0 hidden items-end justify-center bg-gradient-to-t from-brand-blue-dark/70 via-brand-blue-dark/10 to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100 group-focus-visible:opacity-100 sm:flex">
                                        <span className="mb-5 inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-sm font-semibold text-brand-blue shadow-lg">
                                            <Maximize2 className="h-4 w-4" />
                                            {t('view')}
                                        </span>
                                    </span>

                                    {/* Always-visible affordance on touch-sized screens */}
                                    <span className="absolute bottom-2 right-2 flex h-8 w-8 items-center justify-center rounded-full bg-white/95 text-brand-blue shadow-md ring-1 ring-slate-200 sm:hidden">
                                        <Maximize2 className="h-4 w-4" />
                                    </span>
                                </span>
                            </span>

                            {/* Icon is inline so multi-line titles stay centred as one block */}
                            <span className="mt-3 line-clamp-2 px-1 text-center text-sm font-semibold leading-snug text-slate-900 transition-colors group-hover:text-brand-blue sm:mt-4 sm:text-base">
                                <ShieldCheck className="mr-1.5 inline-block h-4 w-4 -translate-y-px align-middle text-brand-orange" />
                                {certificate.title}
                            </span>
                        </button>
                    </li>
                ))}
            </ul>

            <Dialog open={active !== null} onOpenChange={(open) => !open && setActiveIndex(null)}>
                <DialogContent
                    showCloseButton={false}
                    onKeyDown={handleViewerKeyDown}
                    onCloseAutoFocus={(event) => {
                        event.preventDefault();
                        cardRefs.current[lastViewedIndex.current]?.focus();
                    }}
                    className="flex max-h-[calc(100dvh-1.5rem)] w-[calc(100vw-1.5rem)] max-w-[calc(100vw-1.5rem)] flex-col gap-0 overflow-hidden rounded-2xl border-0 bg-white p-0 shadow-2xl sm:w-auto sm:min-w-[440px] sm:max-w-[min(92vw,880px)]"
                >
                    {active ? (
                        <>
                            <div className="flex items-center gap-3 border-b border-slate-100 px-4 py-3 sm:px-5">
                                <ShieldCheck className="h-5 w-5 shrink-0 text-brand-orange" />
                                <div className="min-w-0 flex-1">
                                    <DialogTitle className="truncate text-base font-semibold text-slate-900">
                                        {active.title}
                                    </DialogTitle>
                                    <DialogDescription className={cn('text-xs text-slate-500', !hasMany && 'sr-only')}>
                                        {t('counter', { current: (activeIndex ?? 0) + 1, total })}
                                    </DialogDescription>
                                </div>
                                <a
                                    href={active.fileUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="hidden items-center gap-1.5 rounded-full bg-brand-blue px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-brand-blue-dark sm:inline-flex"
                                >
                                    <ExternalLink className="h-4 w-4" />
                                    {t('openPdf')}
                                </a>
                                <DialogClose
                                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue"
                                    aria-label={t('close')}
                                >
                                    <X className="h-5 w-5" />
                                </DialogClose>
                            </div>

                            <div className="relative flex min-h-0 flex-1 items-center justify-center bg-slate-100 px-3 py-4 sm:px-16 sm:py-6">
                                {active.previewUrl ? (
                                    // Natural-size image so portrait and landscape pages both fit the viewport without a fixed box.
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img
                                        key={active.id}
                                        src={active.previewUrl}
                                        alt={active.title}
                                        className="block h-auto max-h-[calc(100dvh-12rem)] w-auto max-w-full rounded-md bg-white shadow-xl ring-1 ring-slate-200 sm:max-h-[calc(100dvh-10rem)]"
                                    />
                                ) : (
                                    <div className="flex aspect-[210/297] w-56 flex-col items-center justify-center gap-3 rounded-md bg-white text-brand-blue shadow-xl ring-1 ring-slate-200">
                                        <FileText className="h-14 w-14" />
                                    </div>
                                )}

                                {hasMany ? (
                                    <>
                                        <button
                                            type="button"
                                            onClick={() => step(-1)}
                                            aria-label={t('previous')}
                                            className="absolute left-2 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/95 text-slate-700 shadow-md ring-1 ring-slate-200 transition hover:bg-white hover:text-brand-blue focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue sm:left-4 sm:h-11 sm:w-11"
                                        >
                                            <ChevronLeft className="h-5 w-5" />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => step(1)}
                                            aria-label={t('next')}
                                            className="absolute right-2 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/95 text-slate-700 shadow-md ring-1 ring-slate-200 transition hover:bg-white hover:text-brand-blue focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue sm:right-4 sm:h-11 sm:w-11"
                                        >
                                            <ChevronRight className="h-5 w-5" />
                                        </button>
                                    </>
                                ) : null}
                            </div>

                            {/* Mobile action bar: the header has no room for the button on narrow screens */}
                            <div className="border-t border-slate-100 p-3 sm:hidden">
                                <a
                                    href={active.fileUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="flex w-full items-center justify-center gap-2 rounded-full bg-brand-blue px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-brand-blue-dark"
                                >
                                    <ExternalLink className="h-4 w-4" />
                                    {t('openPdf')}
                                </a>
                            </div>
                        </>
                    ) : null}
                </DialogContent>
            </Dialog>
        </>
    );
}
