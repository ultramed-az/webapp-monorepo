import { A4_ASPECT_RATIO } from './about-content';

export type PdfPreviewResult = {
    blob: Blob;
    fileName: string;
    pageCount: number;
    /** width / height of the first page. */
    aspectRatio: number;
    /** True when the first page is close enough to A4 portrait to fill the card without letterboxing. */
    isA4Portrait: boolean;
};

const PREVIEW_WIDTH_PX = 900;
const A4_TOLERANCE = 0.03;

function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
    return new Promise((resolve, reject) => {
        // Safari ignores the WebP request and returns PNG; the caller names the file from blob.type.
        canvas.toBlob(
            (blob) => (blob ? resolve(blob) : reject(new Error('Preview şəkli yaradıla bilmədi.'))),
            'image/webp',
            0.85,
        );
    });
}

/**
 * Renders the first page of a PDF to an image in the browser. pdf.js is imported lazily so it
 * only ships to the admin screen that needs it.
 */
export async function renderPdfFirstPage(file: File): Promise<PdfPreviewResult> {
    const pdfjs = await import('pdfjs-dist');
    pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString();

    const data = new Uint8Array(await file.arrayBuffer());
    const loadingTask = pdfjs.getDocument({ data });
    const pdf = await loadingTask.promise;

    try {
        const page = await pdf.getPage(1);
        const baseViewport = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({ scale: PREVIEW_WIDTH_PX / baseViewport.width });

        const canvas = document.createElement('canvas');
        canvas.width = Math.round(viewport.width);
        canvas.height = Math.round(viewport.height);

        await page.render({ canvas, viewport }).promise;
        const blob = await canvasToBlob(canvas);

        const aspectRatio = baseViewport.width / baseViewport.height;
        const extension = blob.type === 'image/webp' ? 'webp' : 'png';
        const baseName = file.name.replace(/\.pdf$/i, '') || 'certificate';

        return {
            blob,
            fileName: `${baseName}-preview.${extension}`,
            pageCount: pdf.numPages,
            aspectRatio,
            isA4Portrait: Math.abs(aspectRatio - A4_ASPECT_RATIO) / A4_ASPECT_RATIO <= A4_TOLERANCE,
        };
    } finally {
        await loadingTask.destroy();
    }
}
