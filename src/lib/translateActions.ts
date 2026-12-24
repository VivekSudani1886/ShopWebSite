'use server';

import { requireAdmin } from '@/lib/auth';
import { hasAnyOwner } from '@/lib/shopSettingsServer';
import { variantTranslations } from '@/lib/variantTranslations';
import { applyRuleBasedVariantTranslation } from '@/lib/catalogTranslations';
import { toEnglishDigits } from '@/lib/variantDisplay';

const PRODUCT_WORD_FALLBACKS: Array<[RegExp, string]> = [
  [/\bPan\s*Masala\b|PanMasala/gi, 'પાન મસાલા'],
  [/\bTobacco\b/gi, 'તમાકુ'],
  [/\bCigarettes?\b/gi, 'સિગરેટ'],
  [/\bBiscuits?\b/gi, 'બિસ્કિટ'],
  [/\bBidi\b/gi, 'બીડી'],
  [/\bSoda\b/gi, 'સોડા'],
  [/\bSopari\b/gi, 'સોપારી'],
  [/\bChuno\b/gi, 'ચૂનો'],
  [/\bSabu\b|\bSoap\b/gi, 'સાબુ'],
  [/\bSing\b|\bPeanuts?\b/gi, 'સીંગ'],
  [/\bCold\s*Drinks?\b/gi, 'ઠંડા પીણાં'],
  [/\bBeverages?\b/gi, 'પીણાં'],
  [/\bWater\b/gi, 'પાણી'],
  [/\bJira\s*Masala\b|JiraMasala/gi, 'જીરા મસાલા'],
  [/\bLemon\b/gi, 'લેમન'],
  [/\bOrange\b/gi, 'ઓરેન્જ'],
  [/\bSadi\b/gi, 'સાદી'],
  [/\bMix\s*Fruit\b/gi, 'મિક્સ ફ્રૂટ'],
  [/\bMavo\b/gi, 'માવો'],
  [/\bFaki\b/gi, 'ફાકી'],
];

function ruleBasedTextFallback(input: string): string {
  let out = applyRuleBasedVariantTranslation(input, 'gu');
  for (const [pattern, guWord] of PRODUCT_WORD_FALLBACKS) {
    out = out.replace(pattern, guWord);
  }
  return toEnglishDigits(out.replace(/\s+/g, ' ').trim());
}

/**
 * 1-click Auto-Fill Gujarati translation helper for Owner Add/Edit Product, Category & Variant forms.
 * Order of resolution:
 * 1) Reusable variant templates & unit rules (`variantTranslations` / `applyRuleBasedVariantTranslation`)
 * 2) Google Translate API (`client=gtx`, `en -> gu`)
 * 3) Google Input Tools phonetic transliteration (`gu-t-i0-und`) when brand name remains in Latin script
 * 4) Offline wholesale rule-based fallback
 */
export async function autoTranslateToGujarati(
  rawText: string,
  mode: 'product' | 'category' | 'variant' | 'customer' | 'address' = 'product'
): Promise<{
  success: boolean;
  translated: string;
  source: 'dictionary' | 'google' | 'transliterate' | 'fallback';
  error?: string;
}> {
  if (await hasAnyOwner()) {
    await requireAdmin();
  }

  const q = toEnglishDigits(rawText || '').trim();
  if (!q) {
    return {
      success: false,
      translated: '',
      source: 'fallback',
      error: 'Please enter English text first.',
    };
  }

  // 1. Check reusable variant templates & pure unit rules first
  if (mode === 'variant') {
    const directVar = variantTranslations[q];
    if (directVar?.gu) {
      return { success: true, translated: toEnglishDigits(directVar.gu), source: 'dictionary' };
    }
    const lowerQ = q.toLowerCase();
    for (const [k, v] of Object.entries(variantTranslations)) {
      if (k.trim().toLowerCase() === lowerQ && v.gu) {
        return { success: true, translated: toEnglishDigits(v.gu), source: 'dictionary' };
      }
    }
    // Pure unit/pack rules (e.g. "1 Pack", "1 Box", "500 gm", "Small Pouch") with no untranslated English letters left
    const ruledVariant = applyRuleBasedVariantTranslation(q, 'gu');
    if (ruledVariant && !/[a-zA-Z]/.test(ruledVariant)) {
      return { success: true, translated: ruledVariant, source: 'fallback' };
    }
  }

  const directVarFallback = variantTranslations[q];
  if (directVarFallback?.gu) {
    return { success: true, translated: toEnglishDigits(directVarFallback.gu), source: 'dictionary' };
  }

  // 2. Try Google Translate (`en -> gu`)
  try {
    const res = await fetch(
      `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=gu&dt=t&q=${encodeURIComponent(q)}`,
      { signal: AbortSignal.timeout(4500), cache: 'no-store' }
    );
    if (res.ok) {
      const json = await res.json();
      const translated = Array.isArray(json?.[0])
        ? json[0].map((part: any) => (Array.isArray(part) ? String(part[0] || '') : '')).join('').trim()
        : '';

      if (translated && /[\u0A80-\u0AFF]/.test(translated)) {
        const finalOut =
          mode === 'variant'
            ? applyRuleBasedVariantTranslation(translated, 'gu')
            : toEnglishDigits(translated);
        return {
          success: true,
          translated: finalOut,
          source: 'google',
        };
      }
    }
  } catch {
    // Fall through to phonetic transliteration / local fallback
  }

  // 3. Try Google Input Tools transliteration (handy for brand names)
  try {
    const res = await fetch(
      `https://inputtools.google.com/request?text=${encodeURIComponent(q)}&itc=gu-t-i0-und&num=1`,
      { signal: AbortSignal.timeout(4500), cache: 'no-store' }
    );
    if (res.ok) {
      const json = await res.json();
      const suggestion = json?.[1]?.[0]?.[1]?.[0];
      if (typeof suggestion === 'string' && /[\u0A80-\u0AFF]/.test(suggestion)) {
        const finalOut =
          mode === 'variant'
            ? applyRuleBasedVariantTranslation(suggestion.trim(), 'gu')
            : toEnglishDigits(suggestion.trim());
        return {
          success: true,
          translated: finalOut,
          source: 'transliterate',
        };
      }
    }
  } catch {
    // Fall through to local rule-based fallback
  }

  return {
    success: true,
    translated: ruleBasedTextFallback(q),
    source: 'fallback',
  };
}

/**
 * 1-click Auto-Fill English translation helper (Gujarati -> English) for Owner Product & Category forms.
 */
export async function autoTranslateToEnglish(rawText: string): Promise<{
  success: boolean;
  translated: string;
  error?: string;
}> {
  if (await hasAnyOwner()) {
    await requireAdmin();
  }

  const q = toEnglishDigits(rawText || '').trim();
  if (!q) {
    return {
      success: false,
      translated: '',
      error: 'Please enter Gujarati text first.',
    };
  }

  for (const [enKey, val] of Object.entries(variantTranslations)) {
    if (val?.gu && toEnglishDigits(val.gu).trim() === q) {
      return { success: true, translated: enKey };
    }
  }

  try {
    const res = await fetch(
      `https://translate.googleapis.com/translate_a/single?client=gtx&sl=gu&tl=en&dt=t&q=${encodeURIComponent(q)}`,
      { signal: AbortSignal.timeout(4500), cache: 'no-store' }
    );
    if (res.ok) {
      const json = await res.json();
      const translated = Array.isArray(json?.[0])
        ? json[0].map((part: any) => (Array.isArray(part) ? String(part[0] || '') : '')).join('').trim()
        : '';

      if (translated) {
        return {
          success: true,
          translated: toEnglishDigits(translated),
        };
      }
    }
  } catch {
    // Fall through
  }

  return {
    success: false,
    translated: '',
    error: 'Could not auto-translate Gujarati text to English.',
  };
}

