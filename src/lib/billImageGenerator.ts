import type { CartItem } from '@/context/CartContext';
import { getProductName } from '@/lib/catalogTranslations';
import { formatVariantForLanguage } from '@/lib/invoicePdfGenerator';

interface BillCustomerInfo {
  name: string;
  phone: string;
  address: string;
  note?: string;
}

export interface GroupedBillProduct {
  productId: string;
  productName: string;
  items: {
    item: CartItem;
    variantLabel: string;
    qty: number;
    price: number;
    total: number;
  }[];
  totalQty: number;
  totalAmount: number;
}

export function groupCartItems(items: CartItem[], lang: 'en' | 'gu'): GroupedBillProduct[] {
  const map = new Map<string, GroupedBillProduct>();

  items.forEach((item) => {
    const rawProd = item.rawProductName || item.productName || 'Product';
    const prodName = getProductName(rawProd, lang, item.productNameGu);

    // Get clean variant label: e.g. 1 Packet (30 Pcs • ₹5 MRP/PCS)
    let variantLabel = '';
    if (item.variantIndex === -1 || (!item.rawVariantName && !item.variantName)) {
      variantLabel = lang === 'gu' ? 'સ્ટાન્ડર્ડ પેક' : 'Standard Pack';
    } else {
      variantLabel = formatVariantForLanguage(
        item.rawVariantName || item.variantName,
        item.pcs,
        lang,
        item.variantNameGu,
        item.mrp,
        true
      );
    }

    const key = item.productId || rawProd;
    if (!map.has(key)) {
      map.set(key, {
        productId: key,
        productName: prodName,
        items: [],
        totalQty: 0,
        totalAmount: 0,
      });
    }

    const group = map.get(key)!;
    const lineTotal = item.price * item.quantity;
    group.items.push({
      item,
      variantLabel,
      qty: item.quantity,
      price: item.price,
      total: lineTotal,
    });
    group.totalQty += item.quantity;
    group.totalAmount += lineTotal;
  });

  return Array.from(map.values());
}

/**
 * Builds clean, single-language, emoji-free WhatsApp message
 * with proper numbering and multi-variant grouping under each product.
 */
export function buildSimpleWhatsAppMessage({
  customerInfo,
  items,
  totalItems,
  totalAmount,
  lang,
  refNumber,
  shopNameEn = 'General Shop',
  shopNameGu = 'જનરલ શોપ',
}: {
  customerInfo: BillCustomerInfo;
  items: CartItem[];
  totalItems: number;
  totalAmount: number;
  lang: 'en' | 'gu';
  refNumber?: string;
  shopNameEn?: string;
  shopNameGu?: string;
}): string {
  const groups = groupCartItems(items, lang);
  const dateStr = new Date().toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  const divider = '----------------------------------------';

  if (lang === 'gu') {
    let msg = `${shopNameGu || shopNameEn}\n`;
    if (refNumber) {
      msg += `# ${refNumber.startsWith('#') ? refNumber.replace(/^#\s*/, '') : refNumber}\n`;
    }
    msg += `ગ્રાહકની અંદાજિત ઓર્ડર યાદી (પાકું બિલ નથી)\n`;
    msg += `${divider}\n`;
    msg += `તારીખ: ${dateStr}\n\n`;

    msg += `ગ્રાહકની વિગત:\n`;
    msg += `- દુકાન / નામ: ${customerInfo.name.trim() || '-'}\n`;
    msg += `- મોબાઇલ: ${customerInfo.phone.trim() || '-'}\n`;
    if (customerInfo.address.trim()) {
      msg += `- ગામ / સરનામું: ${customerInfo.address.trim()}\n`;
    }
    msg += `${divider}\n`;
    msg += `ઓર્ડર કરેલ માલ:\n\n`;

    groups.forEach((group, pIdx) => {
      msg += `${pIdx + 1}) ${group.productName}\n`;
      group.items.forEach((v, vIdx) => {
        msg += `      ${vIdx + 1}) ${v.variantLabel}\n`;
        msg += `         જથ્થો: ${v.qty} x ભાવ: ₹${v.price} = ₹${v.total.toLocaleString('en-IN')}\n`;
      });
      msg += `\n`;
    });

    msg += `${divider}\n`;
    if (customerInfo.note && customerInfo.note.trim()) {
      msg += `ખાસ નોંધ / અન્ય જરૂરિયાત:\n${customerInfo.note.trim()}\n`;
      msg += `${divider}\n`;
    }
    msg += `ઓર્ડર સમરી:\n`;
    msg += `કુલ પ્રોડક્ટ્સ: ${groups.length}\n`;
    msg += `કુલ જથ્થો: ${totalItems}\n`;
    msg += `આશરે અંદાજિત કુલ કિંમત (Approx. Cost): ₹${totalAmount.toLocaleString('en-IN')}\n`;
    msg += `* આ ફક્ત અંદાજિત માલની યાદી છે, પાકું બિલ નથી. બજારભાવ મુજબ ફેરફાર થઈ શકે છે.\n`;
    msg += `${divider}\n\n`;
    msg += `આ ઓર્ડર એસ્ટીમેશન લિસ્ટ મોકલેલ છે, કૃપા કરીને કન્ફર્મ કરશોજી.`;

    return msg;
  } else {
    let msg = `${shopNameEn.toUpperCase()}\n`;
    if (refNumber) {
      msg += `# ${refNumber.startsWith('#') ? refNumber.replace(/^#\s*/, '') : refNumber}\n`;
    }
    msg += `CUSTOMER REQUIREMENT & APPROX. ESTIMATE LIST\n`;
    msg += `${divider}\n`;
    msg += `Date: ${dateStr}\n\n`;

    msg += `CUSTOMER DETAILS:\n`;
    msg += `- Shop / Name: ${customerInfo.name.trim() || '-'}\n`;
    msg += `- Mobile: ${customerInfo.phone.trim() || '-'}\n`;
    if (customerInfo.address.trim()) {
      msg += `- Area / Address: ${customerInfo.address.trim()}\n`;
    }
    msg += `${divider}\n`;
    msg += `ORDER ITEMS:\n\n`;

    groups.forEach((group, pIdx) => {
      msg += `${pIdx + 1}) ${group.productName}\n`;
      group.items.forEach((v, vIdx) => {
        msg += `      ${vIdx + 1}) ${v.variantLabel}\n`;
        msg += `         Qty: ${v.qty} x Rate: ₹${v.price} = ₹${v.total.toLocaleString('en-IN')}\n`;
      });
      msg += `\n`;
    });

    msg += `${divider}\n`;
    if (customerInfo.note && customerInfo.note.trim()) {
      msg += `SPECIAL NOTE / EXTRA REQUIREMENTS:\n${customerInfo.note.trim()}\n`;
      msg += `${divider}\n`;
    }
    msg += `ORDER SUMMARY:\n`;
    msg += `Total Products: ${groups.length}\n`;
    msg += `Total Quantity: ${totalItems}\n`;
    msg += `Approx. Estimated Total: ₹${totalAmount.toLocaleString('en-IN')}\n`;
    msg += `* This is an approximate customer requirement list, not a final bill. Rates may vary.\n`;
    msg += `${divider}\n\n`;
    msg += `I have sent this order estimation requirement list. Please confirm this.`;

    return msg;
  }
}
