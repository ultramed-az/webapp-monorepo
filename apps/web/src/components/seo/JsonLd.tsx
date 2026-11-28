import { serializeJsonLd, type JsonLdObject } from '@/lib/seo';

/** schema.org structured data; rendered on the server only. */
export default function JsonLd({ data }: { data: JsonLdObject | JsonLdObject[] }) {
    return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(data) }} />;
}
