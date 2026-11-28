import type { Prisma } from '@ultramed/database';
import type { PrismaService } from '../../prisma/prisma.service';

export type SlugEntityType = 'doctor' | 'service' | 'blog';

export const SLUG_MAX_LENGTH = 80;
export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const ENTITY_MODEL: Record<SlugEntityType, 'doctor' | 'service' | 'blogPost'> = {
  doctor: 'doctor',
  service: 'service',
  blog: 'blogPost',
};

// Azerbaijani letters follow how people type them without diacritics (ş→s, ç→c: "usaq", "ucun");
// Russian Cyrillic uses common Latin transliteration. Other accents are stripped below.
const TRANSLITERATION: Record<string, string> = {
  ə: 'e', ş: 's', ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ü: 'u',
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'zh', з: 'z', и: 'i', й: 'y',
  к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f',
  х: 'kh', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'shch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya',
};

/** "Dr. Əli Vəliyev" -> "eli-veliyev"; returns '' when nothing usable is left. */
export function slugify(input: string): string {
  const lowered = input.toLocaleLowerCase('az').replace(/i̇/g, 'i');
  const transliterated = Array.from(lowered, (char) => TRANSLITERATION[char] ?? char).join('');
  return transliterated
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, SLUG_MAX_LENGTH)
    .replace(/-+$/g, '');
}

/** Base text for an entity's slug: doctors drop the "Dr." prefix, others use the Azerbaijani title. */
export function slugSource(type: SlugEntityType, entity: { name?: string; titleAz?: string }): string {
  if (type === 'doctor') {
    return (entity.name ?? '').replace(/^\s*(dr|prof|doc)\.?\s+/i, '');
  }
  return entity.titleAz ?? '';
}

/** The service client or an interactive-transaction client. */
type Db = PrismaService | Prisma.TransactionClient;

function delegate(db: Db, type: SlugEntityType): any {
  return (db as any)[ENTITY_MODEL[type]];
}

/** True when `slug` is free for `entityId` (not used by another entity or another entity's old URL). */
export async function isSlugAvailable(
  db: Db,
  type: SlugEntityType,
  slug: string,
  entityId?: string,
): Promise<boolean> {
  const owner = await delegate(db, type).findFirst({ where: { slug }, select: { id: true } });
  if (owner && owner.id !== entityId) return false;

  const redirect = await db.slugRedirect.findUnique({
    where: { entityType_slug: { entityType: type, slug } },
    select: { entityId: true },
  });
  return !redirect || redirect.entityId === entityId;
}

async function findFreeSlug(db: Db, type: SlugEntityType, source: string, entityId: string): Promise<string> {
  const base = slugify(source) || type;
  for (let attempt = 1; attempt < 1000; attempt += 1) {
    const suffix = attempt === 1 ? '' : `-${attempt}`;
    const candidate = `${base.slice(0, SLUG_MAX_LENGTH - suffix.length).replace(/-+$/g, '')}${suffix}`;
    if (await isSlugAvailable(db, type, candidate, entityId)) {
      return candidate;
    }
  }
  return `${base.slice(0, 60)}-${Date.now()}`;
}

const SLUG_LOCK_WAIT_SECONDS = 10;

/**
 * Runs `fn` while holding a MySQL named lock for the entity type on the transaction's connection.
 * Slugs have no DB unique constraint (adding one to an existing table makes `prisma db push`
 * require --accept-data-loss), so this lock is what keeps check-then-write slug assignment from
 * interleaving across concurrent requests and API instances.
 */
async function withSlugLock<T>(prisma: PrismaService, type: SlugEntityType, fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
  const lockName = `ultramed:slug:${type}`;
  return prisma.$transaction(
    async (tx) => {
      const [row] = await tx.$queryRaw<{ acquired: bigint | number | null }[]>`SELECT GET_LOCK(${lockName}, ${SLUG_LOCK_WAIT_SECONDS}) AS acquired`;
      if (Number(row?.acquired) !== 1) {
        throw new Error(`Could not acquire slug lock for ${type}`);
      }
      try {
        return await fn(tx);
      } finally {
        await tx.$queryRaw`SELECT RELEASE_LOCK(${lockName})`;
      }
    },
    { maxWait: (SLUG_LOCK_WAIT_SECONDS + 5) * 1000, timeout: (SLUG_LOCK_WAIT_SECONDS + 10) * 1000 },
  );
}

/** Gives an entity a unique slug derived from `source`; returns the slug. */
export async function assignSlug(
  prisma: PrismaService,
  type: SlugEntityType,
  entityId: string,
  source: string,
): Promise<string> {
  return withSlugLock(prisma, type, async (tx) => {
    const slug = await findFreeSlug(tx, type, source, entityId);
    await delegate(tx, type).update({ where: { id: entityId }, data: { slug } });
    return slug;
  });
}

/**
 * Resolves a URL segment (current slug, a previous slug, or the raw id) to the entity id and its
 * current slug, so callers can serve the page and redirect non-canonical URLs.
 */
export async function resolveEntityRef(
  prisma: PrismaService,
  type: SlugEntityType,
  value: string,
): Promise<{ id: string; slug: string } | null> {
  const direct = await delegate(prisma, type).findFirst({
    where: { OR: [{ slug: value }, { id: value }] },
    select: { id: true, slug: true },
    // Deterministic even if a duplicate slug ever slipped in (e.g. data imported directly into the DB).
    orderBy: { createdAt: 'asc' },
  });
  if (direct) return { id: direct.id, slug: direct.slug ?? direct.id };

  const redirect = await prisma.slugRedirect.findUnique({
    where: { entityType_slug: { entityType: type, slug: value } },
    select: { entityId: true },
  });
  if (!redirect) return null;

  const target = await delegate(prisma, type).findUnique({
    where: { id: redirect.entityId },
    select: { id: true, slug: true },
  });
  return target ? { id: target.id, slug: target.slug ?? target.id } : null;
}

/**
 * Changes an entity's slug and keeps the old one as a redirect. The availability check runs under
 * the slug lock, so a concurrent change can't take the same slug.
 */
export async function changeEntitySlug(
  prisma: PrismaService,
  type: SlugEntityType,
  entityId: string,
  nextSlug: string,
): Promise<'changed' | 'unchanged' | 'taken' | 'missing'> {
  return withSlugLock(prisma, type, async (tx) => {
    const current = await delegate(tx, type).findUnique({ where: { id: entityId }, select: { slug: true } });
    if (!current) return 'missing';
    if (current.slug === nextSlug) return 'unchanged';
    if (!(await isSlugAvailable(tx, type, nextSlug, entityId))) return 'taken';

    // The new slug may be one of this entity's own old slugs: drop that redirect first.
    await tx.slugRedirect.deleteMany({ where: { entityType: type, slug: nextSlug, entityId } });
    await delegate(tx, type).update({ where: { id: entityId }, data: { slug: nextSlug } });
    if (current.slug) {
      await tx.slugRedirect.upsert({
        where: { entityType_slug: { entityType: type, slug: current.slug } },
        create: { entityType: type, slug: current.slug, entityId },
        update: { entityId },
      });
    }
    return 'changed';
  });
}
