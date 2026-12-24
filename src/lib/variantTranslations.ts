export type Language = 'en' | 'gu';

/**
 * Reusable generic wholesale pack/unit templates used as fallbacks when a variant's
 * custom `nameGu` is not set in the database. Product-specific variants live in PostgreSQL.
 */
export const variantTranslations: Record<string, { en: string; gu: string }> = {
  // Standard Quantities & Weights
  '1 kg': { en: '1 kg', gu: '1 કિલો' },
  '500 gm': { en: '500 gm', gu: '500 ગ્રામ' },
  '250 gm': { en: '250 gm', gu: '250 ગ્રામ' },

  // Common Wholesale Pack Units
  '1 Box': { en: '1 Box', gu: '1 બોક્સ' },
  '1 Packet': { en: '1 Packet', gu: '1 પેકેટ' },
  '1 Pack': { en: '1 Pack', gu: '1 પેકેટ' },
  '1 Pouch': { en: '1 Pouch', gu: '1 પાઉચ' },
  '1 Tin': { en: '1 Tin', gu: '1 ડબ્બો' },
  '1': { en: '1 pc', gu: '1 નંગ' },
  '0.5 Pack': { en: '0.5 Pack', gu: '0.5 પેકેટ' },
  '0.5 Packet': { en: '0.5 Packet', gu: '0.5 પેકેટ' },
  '0.5 pack': { en: '0.5 Pack', gu: '0.5 પેકેટ' },
  '0.5 packet': { en: '0.5 Packet', gu: '0.5 પેકેટ' },
  '0.5': { en: '0.5 Pack', gu: '0.5 પેકેટ' },

  // Common Multi-Pack Formats
  '1 Packet Small': { en: '1 Packet Small', gu: '1 પેકેટ નાનું' },
  '1 Packet Big': { en: '1 Packet Big', gu: '1 પેકેટ મોટું' },
  '10 Kg Bag': { en: '10 Kg Bag', gu: '10 કિલો થેલો' },
  '1 Pack(24)': { en: '1 Pack (24 Bottles)', gu: '1 ગાલ્લુ (24 બોટલ)' },
  '1 Box(30)': { en: '1 Box (30 pcs)', gu: '1 બોક્સ (30 નંગ)' },
  '1 Packet(10)': { en: '1 Packet (10 pcs)', gu: '1 પેકેટ (10 નંગ)' },
  '1 Packet(20)': { en: '1 Packet (20 pcs)', gu: '1 પેકેટ (20 નંગ)' },
  '1 Pack(30)': { en: '1 Pack (30 pcs)', gu: '1 પેકેટ (30 નંગ)' },

  // MRP Labels
  'MRP per Piece': { en: 'MRP per Piece', gu: 'MRP પ્રતિ નંગ' },
  'MRP / Pc': { en: 'MRP per Piece', gu: 'MRP પ્રતિ નંગ' },
  'MRP / Piece': { en: 'MRP per Piece', gu: 'MRP પ્રતિ નંગ' },
};
