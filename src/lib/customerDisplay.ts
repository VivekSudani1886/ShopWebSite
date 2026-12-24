/**
 * Resolves customer name and address cleanly without bracketed Gujarati duplicates.
 *
 * Rules:
 * 1. If language is 'gu':
 *    - If customer has dedicated nameGu / addressGu, use it.
 *    - Else if name/address has bracketed Gujarati like "Ramesh Patel (રમેશ પટેલ)",
 *      extract the Gujarati inside brackets as the primary display!
 *    - Else fall back to raw name/address.
 * 2. If language is 'en':
 *    - Strip any bracketed Gujarati text like "(વિવેક સુદાણી)" so English mode stays clean.
 * 3. Never render Gujarati text inside parentheses next to the name.
 */

const GUJARATI_IN_PAREN_REGEX = /\s*\(([\u0A80-\u0AFF\s\d\-.,]+)\)/g;

export function getCustomerDisplayName(
  customer: { name?: string | null; nameGu?: string | null } | null | undefined,
  lang: 'en' | 'gu'
): string {
  if (!customer) return '';
  const rawName = customer.name?.trim() || '';
  const rawGu = customer.nameGu?.trim() || '';

  if (lang === 'gu') {
    if (rawGu) return rawGu;
    const match = rawName.match(/\(([\u0A80-\u0AFF\s\d\-.,]+)\)/);
    if (match && match[1]?.trim()) {
      return match[1].trim();
    }
    return rawName;
  }

  // English mode: strip bracketed Gujarati, fall back to rawGu if only Gujarati name exists
  const clean = rawName.replace(GUJARATI_IN_PAREN_REGEX, '').trim();
  return clean || rawName || rawGu;
}

export function getCustomerDisplayAddress(
  customer: { address?: string | null; addressGu?: string | null } | null | undefined,
  lang: 'en' | 'gu'
): string {
  if (!customer) return '';
  const rawAddress = customer.address?.trim() || '';
  const rawGu = customer.addressGu?.trim() || '';

  if (lang === 'gu') {
    if (rawGu) return rawGu;
    const match = rawAddress.match(/\(([\u0A80-\u0AFF\s\d\-.,]+)\)/);
    if (match && match[1]?.trim()) {
      return match[1].trim();
    }
    return rawAddress;
  }

  // English mode: strip bracketed Gujarati
  const clean = rawAddress.replace(GUJARATI_IN_PAREN_REGEX, '').trim();
  return clean || rawAddress;
}
