import { toEnglishDigits } from './utils';
export { toEnglishDigits };

/**
 * Normalizes Cloudinary product image URLs to auto-format/quality card thumbnails.
 */
export function getOptimizedImageUrl(url?: string | null): string {
  if (!url) return '';
  if (url.includes('res.cloudinary.com') && url.includes('/upload/')) {
    if (!url.includes('/f_auto')) {
      return url.replace('/upload/', '/upload/f_auto,q_auto,w_600/');
    }
  }
  return url;
}

/** Default number of variants shown on a card before expanding (+1 / +2 toggle). */
export const DEFAULT_CARD_VISIBLE_VARIANTS = 2;

export interface SlicedCardVariants<T> {
  displayedVariants: (T & { originalIndex: number })[];
  hiddenVariants: (T & { originalIndex: number })[];
  hiddenCount: number;
}

/**
 * Slices card variants to at most `maxVisible` rows when collapsed so cards
 * keep consistent height while exposing original indices for cart/bill keys.
 */
export function sliceCardVariants<T>(
  variants: T[],
  showAllVariants: boolean,
  maxVisible = DEFAULT_CARD_VISIBLE_VARIANTS
): SlicedCardVariants<T> {
  const variantsWithIndex = variants.map((v, idx) => ({
    ...v,
    originalIndex: idx,
  }));
  // If product has 2 or fewer variants, never collapse them behind a toggle
  const effectiveMax = variantsWithIndex.length <= 2 ? variantsWithIndex.length : Math.max(2, maxVisible);
  const hiddenCount = Math.max(0, variantsWithIndex.length - effectiveMax);
  const displayedVariants = showAllVariants || hiddenCount === 0
    ? variantsWithIndex
    : variantsWithIndex.slice(0, effectiveMax);
  const hiddenVariants = showAllVariants || hiddenCount === 0
    ? []
    : variantsWithIndex.slice(effectiveMax);

  return { displayedVariants, hiddenVariants, hiddenCount };
}

export interface VariantDisplayParts {
  packLabel: string;
  pcsTag: string;
  fullVariantLabel: string;
}

/**
 * Strictly removes any variantName + Pcs corruptions (e.g. "PacketPcs" -> "Packet", "PackPcs" -> "Pack", "BoxPcs" -> "Box").
 * Guarantees no variant name ever has "pcs" or "pieces" glued onto it.
 */
export function cleanCorruptedVariantPcs(s: string | null | undefined): string {
  if (!s) return '';
  return String(s)
    .replace(/\b(packet|pack|box|tin|pouch|bag|strip|bottle|sachet|parcel|jar|can|kg|gm|ml|liter)s?[-–_./\s]*(?:pcs|pieces?|pc)\b/gi, '$1')
    .replace(/\b([a-zA-Z]{3,})(?:pcs|pieces?)\b/gi, '$1')
    .replace(/(પેકેટ|પેક|બોક્સ|બોક્ષ|ડબ્બો|પાઉચ|થેલો|પટ્ટી|બાંધો|ગાલ્લુ|બોટલ|પાર્સલ)\s*[-–_./]?\s*(?:pcs|pieces?|pc|નંગ)\b/gi, '$1')
    .replace(/(પેકેટ|પેક|બોક્સ|બોક્ષ|ડબ્બો|પાઉચ|થેલો|પટ્ટી|બાંધો|ગાલ્લુ|બોટલ|પાર્સલ)નંગ/g, '$1')
    .trim();
}

/**
 * Separates a localized variant title and optional pieces field into:
 * - `packLabel`: primary pack/unit label (e.g., "1 Pack", "1 kg", "1 Box – Work")
 * - `pcsTag`: crisp piece-count pill (e.g., "30 Pcs", "24 Bottles", "12 નંગ") for rendering in a blue tag
 * - `fullVariantLabel`: clean combined string for cart & PDF summaries
 */
export function extractVariantDisplayParts(
  variantDisplayName: string,
  pcsValue: string | number | undefined | null,
  lang: 'en' | 'gu'
): VariantDisplayParts {
  const normalizedDisplay = toEnglishDigits(variantDisplayName).trim();
  const cleanPcsRaw = pcsValue !== undefined && pcsValue !== null ? toEnglishDigits(String(pcsValue)).trim() : '';

  let pcsTag = '';
  let packLabel = normalizedDisplay;

  // 1. Check explicit pieces field if provided (must contain numeric digits)
  if (cleanPcsRaw && /\d/.test(cleanPcsRaw)) {
    const lowerPcs = cleanPcsRaw.toLowerCase();
    if (
      lowerPcs.includes('pc') ||
      lowerPcs.includes('bottle') ||
      cleanPcsRaw.includes('નંગ') ||
      cleanPcsRaw.includes('બોટલ')
    ) {
      pcsTag = cleanPcsRaw.replace(/[()]/g, '').trim();
    } else {
      pcsTag = `${cleanPcsRaw} ${lang === 'gu' ? 'નંગ' : 'Pcs'}`;
    }
  }

  // 2. Also detect inline piece count such as "(24 Bottles)", "(30 pcs)", "(12 નંગ)", "- 30 Pcs"
  const parenCountRegex = /\(\s*([^()]*?\d+\s*(?:pcs?|pieces?|bottles?|નંગ|બોટલ)[^()]*?)\s*\)/i;
  const hyphenCountRegex = /\s*[-–]\s*(\d+\s*(?:pcs?|pieces?|bottles?|નંગ|બોટલ))\b/i;

  const parenMatch = packLabel.match(parenCountRegex);
  if (parenMatch) {
    const inner = parenMatch[1].trim();
    const numericQtyMatch = inner.match(/(\d+)\s*(pcs?|pieces?|bottles?|નંગ|બોટલ)/i);
    if (numericQtyMatch) {
      const unitWord = numericQtyMatch[2];
      const extractedUnit = `${numericQtyMatch[1]} ${unitWord.toLowerCase().startsWith('bottle')
        ? 'Bottles'
        : unitWord === 'બોટલ'
          ? 'બોટલ'
          : lang === 'gu'
            ? 'નંગ'
            : 'Pcs'
        }`;
      // Use richer unit if explicit pcs lacked "Bottles"/"બોટલ"
      if (!pcsTag || unitWord.toLowerCase().startsWith('bottle') || unitWord === 'બોટલ') {
        pcsTag = extractedUnit;
      }

      // Remove only the piece-count portion inside parentheses, keeping descriptors like "વર્ક વાળું"
      const remainingInner = inner.replace(numericQtyMatch[0], '').trim();
      packLabel = packLabel
        .replace(parenMatch[0], remainingInner ? ` (${remainingInner})` : '')
        .replace(/\s{2,}/g, ' ')
        .trim();
    }
  } else {
    const hyphenMatch = packLabel.match(hyphenCountRegex);
    if (hyphenMatch) {
      const numVal = parseInt(hyphenMatch[1], 10);
      if (!pcsTag) {
        pcsTag =
          numVal > 1 || cleanPcsRaw
            ? hyphenMatch[1].trim()
            : '';
      }
      if (pcsTag) {
        packLabel = packLabel.replace(hyphenMatch[0], '').replace(/\s{2,}/g, ' ').trim();
      }
    }
  }

  // Convert remaining decorative parentheses like "(Work)" cleanly
  packLabel = packLabel.replace(/\s*\(([^)]+)\)/g, ' – $1').replace(/\s{2,}/g, ' ').trim();

  // Safety guard: never strip unit if variant itself is standalone like "1 pc" or "12 pcs X ₹5"
  if (!packLabel || /^x\s*₹/i.test(packLabel)) {
    packLabel = normalizedDisplay.replace(/\s*\(([^)]+)\)/g, ' - $1').trim();
  }

  // Clean corrupt joined strings like "PacketPcs", "PackPcs", "BoxPcs", "TinPcs"
  packLabel = cleanCorruptedVariantPcs(packLabel);

  let fullVariantLabel =
    pcsTag && !normalizedDisplay.toLowerCase().includes(pcsTag.toLowerCase())
      ? packLabel
        ? `${packLabel} - ${pcsTag}`
        : pcsTag
      : normalizedDisplay.replace(/\s*\(([^)]+)\)/g, ' - $1').trim();

  fullVariantLabel = cleanCorruptedVariantPcs(fullVariantLabel);

  return {
    packLabel: packLabel || fullVariantLabel,
    pcsTag,
    fullVariantLabel,
  };
}

export interface CardVariantLike {
  name?: string | null;
  nameGu?: string | null;
  pieces?: string | number | null;
  pcs?: string | number | null;
  perPieceMrp?: string | number | null;
  mrp?: string | number | null;
}

export interface RowCardLayoutItem {
  maxVisibleVariants: number;
  reserveTwoLineTitle: boolean;
}

export interface RowLayoutProductInput {
  id: string;
  name: string;
  nameGu?: string | null;
  variants: unknown;
}

/**
 * Safely normalizes Prisma JSON/stringified product variants into a typed array.
 */
export function parseProductVariants<T = CardVariantLike>(
  variants: unknown,
  activeOnly: boolean = false
): T[] {
  let list: T[] = [];
  if (!variants) return [];
  if (Array.isArray(variants)) list = variants as T[];
  else if (typeof variants === 'string') {
    try {
      const parsed = JSON.parse(variants);
      list = Array.isArray(parsed) ? (parsed as T[]) : [];
    } catch {
      return [];
    }
  }
  if (activeOnly) {
    return list.filter((v: any) => v.isActive !== false && v.isActive !== 'false');
  }
  return list;
}

const VARIANT_TOGGLE_HEIGHT = 38;
const VARIANT_COLLAPSE_SAVINGS_THRESHOLD = 12;

function estimateVariantRowHeight(
  variant: CardVariantLike,
  isAdmin: boolean,
  lang: 'en' | 'gu'
): number {
  const hasMrp = Boolean(String(variant.perPieceMrp ?? variant.mrp ?? '').trim());
  const rawLabel =
    lang === 'gu' && variant.nameGu?.trim()
      ? variant.nameGu.trim()
      : String(variant.name || '').trim();
  const pcsStr = String(variant.pieces ?? variant.pcs ?? '').trim();
  const wrapExtra = rawLabel.length + (pcsStr ? 8 : 0) > 18 ? 14 : 0;

  if (isAdmin) {
    return 38 + (hasMrp ? 26 : 0) + wrapExtra;
  }

  // Without MRP: 1 compact line (Pack | Price + Add); With MRP: 2 tight lines (Pack | Price, MRP | Add)
  return (hasMrp ? 62 : 40) + wrapExtra;
}

function chooseVisibleVariantsForTarget(
  cumHeights: number[],
  rowTarget: number
): number {
  const len = cumHeights.length - 1;
  if (len <= 2) return len;

  const fullHeight = cumHeights[len];
  if (fullHeight <= rowTarget + 16) return len;

  let bestK = len;
  let bestScore = Number.POSITIVE_INFINITY;

  for (let k = 1; k < len; k++) {
    const collapsedHeight = cumHeights[k] + VARIANT_TOGGLE_HEIGHT;
    if (collapsedHeight + VARIANT_COLLAPSE_SAVINGS_THRESHOLD >= fullHeight) {
      continue;
    }

    const overflow = Math.max(0, collapsedHeight - (rowTarget + 18));
    const score = Math.abs(collapsedHeight - rowTarget) + overflow * 4;
    if (score < bestScore || (score === bestScore && k > bestK)) {
      bestScore = score;
      bestK = k;
    }
  }

  return bestK;
}

/**
 * Computes neighbor-aware variant visibility and title alignment per grid row
 * so adjacent cards match visual density instead of blindly locking to 2 variants.
 */
export function computeRowCardLayout(
  products: RowLayoutProductInput[],
  columnsPerRow: number,
  isAdmin: boolean,
  lang: 'en' | 'gu'
): Record<string, RowCardLayoutItem> {
  const safeCols = Math.max(1, columnsPerRow);
  const twoLineThreshold = safeCols <= 2 ? 16 : 22;
  const result: Record<string, RowCardLayoutItem> = {};

  for (let start = 0; start < products.length; start += safeCols) {
    const row = products.slice(start, start + safeCols);

    const reserveTwoLineTitle = row.some((p) => {
      const resolved =
        lang === 'gu' && p.nameGu?.trim() ? p.nameGu.trim() : p.name.trim();
      return resolved.length > twoLineThreshold;
    });

    const stats = row.map((p) => {
      const parsed = parseProductVariants<CardVariantLike>(p.variants, !isAdmin);
      const cumHeights = [0];
      for (const v of parsed) {
        cumHeights.push(
          cumHeights[cumHeights.length - 1] + estimateVariantRowHeight(v, isAdmin, lang)
        );
      }
      const len = parsed.length;
      const fullHeight = cumHeights[len];
      const naturalH =
        len <= 2 ? fullHeight : cumHeights[2] + VARIANT_TOGGLE_HEIGHT;

      return { id: p.id, len, cumHeights, fullHeight, naturalH };
    });

    if (row.length === 1) {
      const only = stats[0];
      const fallbackTarget =
        only.len <= 2 ? only.fullHeight : only.cumHeights[2] + VARIANT_TOGGLE_HEIGHT;
      result[only.id] = {
        maxVisibleVariants: chooseVisibleVariantsForTarget(only.cumHeights, fallbackTarget),
        reserveTwoLineTitle,
      };
      continue;
    }

    const singles = stats.filter((s) => s.len <= 1);
    const maxSingleHeight = singles.reduce(
      (max, s) => Math.max(max, s.fullHeight),
      isAdmin ? 38 : 40
    );
    const rowTarget =
      singles.length * 2 >= row.length
        ? Math.max(maxSingleHeight + VARIANT_TOGGLE_HEIGHT, 96)
        : Math.max(...stats.map((s) => s.naturalH));

    for (const s of stats) {
      result[s.id] = {
        maxVisibleVariants: chooseVisibleVariantsForTarget(s.cumHeights, rowTarget),
        reserveTwoLineTitle,
      };
    }
  }

  return result;
}

