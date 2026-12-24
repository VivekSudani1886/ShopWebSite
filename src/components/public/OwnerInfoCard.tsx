'use client';

import { Phone, User } from 'lucide-react';
import { useLanguage } from '@/components/LanguageProvider';
import { useShopSettings } from '@/components/ShopSettingsProvider';
import { formatTelHref, formatWhatsAppHref, getLocalizedShopField } from '@/lib/shopSettings';

export default function OwnerInfoCard() {
  const { lang } = useLanguage();
  const shop = useShopSettings();
  const isGu = lang === 'gu';

  const ownerName = getLocalizedShopField(
    shop.ownerNameEn,
    shop.ownerNameGu,
    lang,
    isGu ? 'દુકાન માલિક' : 'Shop Owner'
  );
  const ownerLabel = isGu ? 'માલિક' : 'OWNER';
  const phoneDisplay = shop.phone?.trim() || '+91 98765 43210';
  const phoneTel = formatTelHref(phoneDisplay);
  const whatsappUrl = formatWhatsAppHref(shop.whatsapp || shop.phone || '919876543210');
  const whatsappLabel = isGu ? 'વોટ્સએપ પૂછપરછ' : 'WhatsApp Enquiry';

  return (
    <div className="w-full max-w-[1720px] mx-auto px-2.5 sm:px-4 md:px-20 lg:px-24 py-1.5 md:hidden font-sans">
      <div className="rounded-2xl bg-gradient-to-r from-blue-50/60 via-white to-sky-50/40 border border-blue-200/80 p-3 sm:p-3.5 shadow-2xs flex items-center justify-between gap-3 min-h-[76px]">
        <div className="flex items-center gap-2 min-w-0 flex-1 pr-1">
          <div className="h-8 w-8 sm:h-9 sm:w-9 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center shrink-0 border border-blue-200/60">
            <User className="h-4 w-4 sm:h-4.5 sm:w-4.5 stroke-[2.5]" />
          </div>
          <div className="flex flex-col min-w-0">
            <span className="inline-block px-2 py-0.5 rounded-md bg-blue-600 text-white text-[10px] font-black uppercase tracking-wider w-fit leading-[1.4] mb-1 shadow-2xs">
              {ownerLabel}
            </span>
            <h2 className="text-[13px] sm:text-sm md:text-base font-black text-slate-950 leading-[1.5] tracking-tight whitespace-normal break-words">
              {ownerName}
            </h2>
          </div>
        </div>

        {(phoneDisplay || whatsappUrl) && (
          <>
            <div className="h-8 w-px bg-slate-200 shrink-0" />
            <div className="flex flex-col gap-1.5 shrink-0 items-end">
              {phoneDisplay && (
                <a
                  href={phoneTel}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100/90 border border-blue-200/90 text-blue-900 shadow-2xs active:scale-95 transition-all cursor-pointer leading-[1.4]"
                  title={isGu ? 'કૉલ કરો' : 'Call Owner'}
                >
                  <Phone className="h-3.5 w-3.5 text-blue-600 shrink-0 stroke-[2.5]" />
                  <span className="tabular-nums font-black text-xs sm:text-[13px] text-blue-950 tracking-tight">{phoneDisplay}</span>
                </a>
              )}

              {whatsappUrl && (
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100/80 border border-emerald-200/90 text-emerald-850 shadow-2xs active:scale-95 transition-all cursor-pointer leading-[1.4]"
                  title={whatsappLabel}
                >
                  <svg className="h-3.5 w-3.5 fill-[#25D366] shrink-0" viewBox="0 0 24 24">
                    <path d="M17.472 14.382c-.301-.15-1.782-.88-2.058-.98-.277-.1-.478-.15-.679.15-.201.3-.778.98-.954 1.18-.176.201-.352.226-.653.075-.301-.15-1.272-.469-2.423-1.496-.895-.798-1.5-1.785-1.676-2.086-.176-.301-.019-.464.132-.614.136-.135.301-.351.452-.527.15-.176.201-.301.301-.502.1-.201.05-.376-.025-.527-.075-.15-.678-1.633-.929-2.235-.245-.586-.494-.507-.678-.516l-.578-.01c-.201 0-.527.075-.803.376s-1.054 1.03-1.054 2.512 1.08 2.914 1.23 3.115c.15.201 2.125 3.245 5.15 4.552.719.31 1.28.496 1.718.635.722.23 1.379.197 1.899.12.579-.086 1.782-.728 2.033-1.431.251-.703.251-1.306.176-1.431-.075-.126-.276-.201-.577-.351zm-5.441 7.218c-1.848 0-3.66-.497-5.242-1.437l-.376-.223-3.896 1.022 1.04-3.797-.245-.39c-1.032-1.642-1.577-3.545-1.577-5.495 0-5.672 4.615-10.287 10.289-10.287 2.748 0 5.332 1.07 7.275 3.013 1.944 1.944 3.014 4.528 3.014 7.277-.002 5.673-4.618 10.29-10.292 10.29zm8.74-19.03c-2.335-2.335-5.439-3.621-8.74-3.621-6.809 0-12.35 5.541-12.35 12.35 0 2.176.568 4.3 1.647 6.17l-1.75 6.39 6.538-1.715c1.808 1 3.86 1.528 5.915 1.529h.005c6.808 0 12.35-5.542 12.35-12.352 0-3.301-1.286-6.406-3.615-8.751z" />
                  </svg>
                  <span className="font-black text-xs sm:text-[13px] text-emerald-800 tracking-tight">{whatsappLabel}</span>
                </a>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
