import { ensureEnglishDigits } from '@/lib/utils';
import { parseProductVariants } from '@/lib/variantDisplay';

/**
 * Matches the best variant (or product-level fallback) costing price using:
 * 1. Exact variant name match
 * 2. Base variant name + piece count match (e.g. "20 Pcs" -> v.pieces = "20")
 * 3. Base variant name + selling price match (e.g. ₹180 vs ₹125)
 * 4. Base variant name only
 */
export function resolveProductOrVariantCostPrice(
  product: {
    costPrice?: unknown;
    variants?: unknown;
  } | null | undefined,
  variantName: string | null | undefined,
  sellRate?: number | null
): number | null {
  if (!product) return null;

  const rawVar = ensureEnglishDigits(String(variantName || ''))
    .toLowerCase()
    .trim();
  const baseVar = rawVar.split('(')[0].trim();
  const pcsMatch = rawVar.match(/(\d+)\s*(?:pcs?|pieces?|bottles?|નંગ|બોટલ)/i);
  const targetPcs = pcsMatch ? pcsMatch[1] : null;

  const parsed = parseProductVariants<any>(product.variants);
  if (parsed.length > 0 && rawVar) {
    let bestScore = -1;
    let bestCost: number | null = null;

    for (const v of parsed) {
      const vn = ensureEnglishDigits(String(v?.name || ''))
        .toLowerCase()
        .trim();
      const vnGu = ensureEnglishDigits(String(v?.nameGu || ''))
        .toLowerCase()
        .trim();
      const vBase = vn.split('(')[0].trim();
      const vGuBase = vnGu.split('(')[0].trim();
      const vPcsRaw = ensureEnglishDigits(String(v?.pieces ?? v?.pcs ?? ''))
        .trim();
      const vPcsNum = vPcsRaw.match(/\d+/)?.[0] || null;
      const vPrice = Number(v?.price || 0);

      let score = 0;
      if (vn === rawVar || (vnGu && vnGu === rawVar)) {
        score += 100;
      } else if (
        baseVar &&
        (vn === baseVar || vBase === baseVar || (vnGu && (vnGu === baseVar || vGuBase === baseVar)))
      ) {
        score += 40;
      } else {
        continue;
      }

      if (targetPcs && vPcsNum) {
        if (targetPcs === vPcsNum) score += 50;
        else score -= 20;
      }

      if (sellRate !== undefined && sellRate !== null && Number.isFinite(sellRate) && sellRate > 0) {
        if (Math.abs(vPrice - sellRate) < 0.01) score += 30;
        else score -= 10;
      }

      const rawCost = v?.costPrice;
      const hasCost =
        rawCost !== undefined &&
        rawCost !== null &&
        rawCost !== '' &&
        Number.isFinite(Number(rawCost));

      if (score > bestScore) {
        bestScore = score;
        bestCost = hasCost ? Number(rawCost) : null;
      }
    }

    if (bestScore >= 40) {
      return bestCost;
    }

    // Fallback: if variant name didn't match but sellRate uniquely matches one variant
    if (sellRate !== undefined && sellRate !== null && Number.isFinite(sellRate) && sellRate > 0) {
      const rateMatches = parsed.filter((v) => Math.abs(Number(v?.price || 0) - sellRate) < 0.01);
      if (rateMatches.length === 1) {
        const rc = rateMatches[0]?.costPrice;
        if (rc !== undefined && rc !== null && rc !== '' && Number.isFinite(Number(rc))) {
          return Number(rc);
        }
      }
    }
  } else if (parsed.length === 1 && !rawVar) {
    const rc = parsed[0]?.costPrice;
    if (rc !== undefined && rc !== null && rc !== '' && Number.isFinite(Number(rc))) {
      return Number(rc);
    }
  }

  if (product.costPrice !== null && product.costPrice !== undefined) {
    const n = Number(product.costPrice);
    if (Number.isFinite(n)) return n;
  }

  return null;
}
