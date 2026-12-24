import { variantTranslations } from './variantTranslations';
import { toEnglishDigits } from './variantDisplay';

export type CatalogLang = 'gu' | 'en';

/**
 * Rule-based cleanup for English <-> Gujarati packaging units & variant text.
 * Runs cleanly as a fallback whenever an exact variantTranslations entry does not exist.
 */
export function applyRuleBasedVariantTranslation(
  rawText: string,
  lang: CatalogLang
): string {
  let text = toEnglishDigits(rawText).trim();
  if (!text) return '';

  // Normalize parentheses format consistently
  text = text.replace(/\s*\(([^)]+)\)/g, ' - $1').replace(/\s+/g, ' ').trim();

  if (lang === 'en') {
    text = text
      .replace(/વર્ક વગરનું|વર્ક વગરનો/gi, 'No Work')
      .replace(/વર્ક વાળું|વર્ક વાળો/gi, 'Work')
      .replace(/સ્ટાન્ડર્ડ પેક/gi, 'Standard Pack')
      .replace(/બોક્ષ|બોક્સ/gi, 'Box')
      .replace(/પેકેટ|પેક/gi, 'Packet')
      .replace(/ડબ્બો/gi, 'Tin')
      .replace(/પાઉચ/gi, 'Pouch')
      .replace(/નંગ|પીસ/gi, 'Pcs')
      .replace(/પાર્સલ/gi, 'Parcels')
      .replace(/થેલો/gi, 'Bag')
      .replace(/કિલો/gi, 'kg')
      .replace(/ગ્રામ/gi, 'gm')
      .replace(/મિલી/gi, 'ml')
      .replace(/લિટર/gi, 'L')
      .replace(/ગાલ્લુ/gi, 'Pack (24 Bottles)')
      .replace(/બોટલ/gi, 'Bottles')
      .replace(/નાનું/gi, 'Small')
      .replace(/મોટું/gi, 'Big')
      .replace(/મીડિયમ/gi, 'Medium');
    return toEnglishDigits(text.replace(/\s+/g, ' ').trim());
  }

  // Gujarati rule-based unit & descriptor conversion
  text = text
    .replace(/\bNo\s*Work\b/gi, 'વર્ક વગરનું')
    .replace(/\bWork\b/gi, 'વર્ક વાળું')
    .replace(/\bStandard\s*Pack\b/gi, 'સ્ટાન્ડર્ડ પેક')
    .replace(/\bBoxes\b|\bBox\b/gi, 'બોક્સ')
    .replace(/\bPackets\b|\bPacket\b|\bPacks\b|\bPack\b|\bPkt\b/gi, 'પેકેટ')
    .replace(/\bTins\b|\bTin\b/gi, 'ડબ્બો')
    .replace(/\bPouches\b|\bPouch\b/gi, 'પાઉચ')
    .replace(/\bPieces\b|\bPiece\b|\bPcs\b|\bPc\b/gi, 'નંગ')
    .replace(/\bParcels\b|\bParcel\b/gi, 'પાર્સલ')
    .replace(/\bBags\b|\bBag\b/gi, 'થેલો')
    .replace(/(\d+)\s*kg\b/gi, '$1 કિલો')
    .replace(/\bkg\b/gi, 'કિલો')
    .replace(/(\d+)\s*(?:gm|gms|g)\b/gi, '$1 ગ્રામ')
    .replace(/\bgm\b/gi, 'ગ્રામ')
    .replace(/(\d+)\s*ml\b/gi, '$1 મિલી')
    .replace(/\bml\b/gi, 'મિલી')
    .replace(/(\d+(?:\.\d+)?)\s*(?:ltr|litre|liter|l)\b/gi, '$1 લિટર')
    .replace(/\bBottles\b|\bBottle\b/gi, 'બોટલ')
    .replace(/\bSmall\b/gi, 'નાનું')
    .replace(/\bBig\b|\bLarge\b/gi, 'મોટું')
    .replace(/\bMedium\b/gi, 'મીડિયમ')
    .replace(/\bRegular\b/gi, 'રેગ્યુલર')
    .replace(/\bMint\b/gi, 'મિન્ટ')
    .replace(/\bMasala\b/gi, 'મસાલા');

  return toEnglishDigits(text.replace(/\s+/g, ' ').trim());
}

/**
 * Normalizes text to Title Case (e.g. "vimal pan masala" -> "Vimal Pan Masala").
 * Preserves parentheses, common units like "Pcs", and acronyms like "MRP".
 */
export function toTitleCase(str: string): string {
  if (!str) return '';
  return str
    .trim()
    .replace(/\s+/g, ' ')
    .split(' ')
    .map((word) => {
      if (!word) return '';
      const match = word.match(/^([([{"'“‘]*)(.*?)([)\]}"'”’.,:;]*)$/);
      if (match) {
        const prefix = match[1];
        const core = match[2];
        const suffix = match[3];
        if (!core) return word;
        if (/^[A-Z0-9]{2,4}$/.test(core) && !/^[A-Z][a-z]+$/.test(core)) {
          if (core.toUpperCase() === 'MRP') return `${prefix}MRP${suffix}`;
          if (core.toUpperCase() === 'PCS') return `${prefix}Pcs${suffix}`;
        }
        const cap = core.charAt(0).toUpperCase() + core.slice(1).toLowerCase();
        return `${prefix}${cap}${suffix}`;
      }
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(' ');
}

/**
 * Resolves localized product display name.
 * Priority (in Gujarati): DB `nameGu` -> clean raw name in Title Case.
 */
export function getProductName(
  name: string,
  lang: CatalogLang,
  nameGu?: string | null
): string {
  const cleanRaw = toEnglishDigits(name).trim();
  if (!cleanRaw) return '';

  if (lang === 'gu' && nameGu && nameGu.trim()) {
    return toEnglishDigits(nameGu.trim());
  }

  // Normal case from DB, no TitleCase alteration
  return cleanRaw;
}

/**
 * Resolves localized variant label cleanly without mixing English/Gujarati pack units.
 * Priority (in Gujarati): DB variant `nameGu` -> reusable `variantTranslations` -> rule-based cleanup.
 */
export function getVariantName(
  variantName: string,
  lang: CatalogLang,
  variantNameGu?: string | null
): string {
  if (!variantName) {
    if (lang === 'gu' && variantNameGu && variantNameGu.trim()) {
      return toEnglishDigits(variantNameGu.trim());
    }
    return lang === 'gu' ? 'સ્ટાન્ડર્ડ પેક' : 'Standard Pack';
  }
  const trimmed = toEnglishDigits(variantName).trim();

  if (lang === 'gu' && variantNameGu && variantNameGu.trim()) {
    return toEnglishDigits(variantNameGu.trim());
  }

  const custom = variantTranslations[trimmed] || variantTranslations[variantName];
  if (custom) {
    const val = lang === 'gu' ? (custom.gu || custom.en || variantName) : (custom.en || variantName);
    return toEnglishDigits(val);
  }

  const res = applyRuleBasedVariantTranslation(trimmed, lang);
  return res;
}

/**
 * Resolves localized category name.
 * Priority (in Gujarati): DB `categoryGuMap` -> PDF split headings -> raw category name.
 */
export function getCategoryName(
  category: string | null,
  lang: CatalogLang,
  categoryGuMap?: Record<string, string | null | undefined>
): string {
  if (!category) return lang === 'gu' ? 'સામાન્ય' : 'General';

  // Dynamic split parts like "CategoryName (Part 2)"
  const partMatch = category.match(/^(.*?)\s*\(Part\s*(\d+)\)$/i);
  if (partMatch) {
    const baseName = partMatch[1].trim();
    const partNum = partMatch[2];
    const baseDisplay = getCategoryName(baseName, lang, categoryGuMap);
    return lang === 'gu' ? `${baseDisplay} (ભાગ ${partNum})` : `${baseDisplay} (Part ${partNum})`;
  }

  if (category === 'PARLE BISCUITS') {
    return lang === 'gu' ? 'પાર્લે બિસ્કિટ' : 'Parle Biscuits';
  }
  if (category === 'BRITANNIA & OTHER BISCUITS') {
    return lang === 'gu' ? 'બ્રિટાનિયા અને અન્ય બિસ્કિટ' : 'Britannia & Premium Biscuits';
  }

  if (lang === 'gu') {
    const dbGu = categoryGuMap?.[category];
    if (dbGu && dbGu.trim()) {
      return toEnglishDigits(dbGu.trim());
    }
  }
  return category;
}
