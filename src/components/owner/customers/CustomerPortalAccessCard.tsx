'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useLanguage } from '@/components/LanguageProvider';
import { useShopSettings } from '@/components/ShopSettingsProvider';
import { getLocalizedShopField } from '@/lib/shopSettings';
import {
  KeyRound,
  Shuffle,
  Check,
  Loader2,
  Link2,
  Copy,
  RefreshCw,
  MessageCircle,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import {
  setCustomerPortalPinAction,
  toggleCustomerPortalAction,
  generateCustomerShareLinkAction,
} from '@/lib/customerPortalActions';

interface CustomerPortalAccessCardProps {
  customerId: string;
  customerName: string;
  customerNameGu?: string | null;
  customerPhone: string;
  initialEnabled: boolean;
  hasPin: boolean;
  currentPin?: string | null;
  initialShareToken?: string | null;
}

export default function CustomerPortalAccessCard({
  customerId,
  customerName,
  customerNameGu = null,
  customerPhone,
  initialEnabled,
  hasPin: initialHasPin,
  currentPin: initialCurrentPin = null,
  initialShareToken = null,
}: CustomerPortalAccessCardProps) {
  const router = useRouter();
  const { lang } = useLanguage();
  const shop = useShopSettings();
  const isGu = lang === 'gu';
  const [enabled, setEnabled] = useState(initialEnabled);
  const [hasPin, setHasPin] = useState(initialHasPin);
  const [savedPin, setSavedPin] = useState<string | null>(initialCurrentPin);
  const [shareToken, setShareToken] = useState<string | null>(initialShareToken);
  const [pinInput, setPinInput] = useState(initialCurrentPin || '');
  const [isSaving, setIsSaving] = useState(false);
  const [isToggling, setIsToggling] = useState(false);
  const [isGeneratingLink, setIsGeneratingLink] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [showMobileControls, setShowMobileControls] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const generateRandomPin = () => {
    const code = String(Math.floor(1000 + Math.random() * 9000));
    setPinInput(code);
    setFeedback(null);
  };

  const handleSavePin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;
    setFeedback(null);
    setIsSaving(true);
    try {
      const res = await setCustomerPortalPinAction(customerId, pinInput, true);
      if (!res.success) {
        setFeedback({ type: 'error', text: res.error });
      } else {
        setHasPin(true);
        setEnabled(true);
        setSavedPin(res.portalPinPlain);
        if (res.portalShareToken) setShareToken(res.portalShareToken);
        setFeedback({
          type: 'success',
          text: `Code ${pinInput} saved & enabled.`,
        });
        router.refresh();
      }
    } catch (err: unknown) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to save code.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggle = async () => {
    if (isToggling) return;
    const next = !enabled;
    setFeedback(null);
    setIsToggling(true);
    try {
      const res = await toggleCustomerPortalAction(customerId, next);
      if (!res.success) {
        setFeedback({ type: 'error', text: res.error });
      } else {
        setEnabled(res.portalEnabled);
        if (res.portalShareToken) setShareToken(res.portalShareToken);
        router.refresh();
      }
    } catch (err: unknown) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to update access.',
      });
    } finally {
      setIsToggling(false);
    }
  };

  const handleGenerateLink = async (regenerate: boolean) => {
    if (isGeneratingLink) return;
    setIsGeneratingLink(true);
    setFeedback(null);
    try {
      const res = await generateCustomerShareLinkAction(customerId, regenerate);
      if (res.success) {
        setShareToken(res.portalShareToken);
        setEnabled(true);
        setFeedback({
          type: 'success',
          text: regenerate ? 'New share link generated (old link expired).' : 'Share link ready.',
        });
        router.refresh();
      }
    } finally {
      setIsGeneratingLink(false);
    }
  };

  const handleCopyLink = () => {
    if (!shareToken) return;
    const url = `${window.location.origin}/my-bills/${shareToken}`;
    navigator.clipboard.writeText(url);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 1800);
  };

  const handleWhatsAppShare = () => {
    if (!shareToken) return;
    const url = `${window.location.origin}/my-bills/${shareToken}`;
    const cleanPhone = customerPhone.replace(/\D/g, '').slice(-10);
    const displayCustomerName =
      lang === 'gu' && customerNameGu?.trim() ? customerNameGu.trim() : customerName;
    const shopName = getLocalizedShopField(shop, lang);
    const rawMsg =
      lang === 'gu'
        ? `નમસ્તે ${displayCustomerName},\n${shopName}ના તમારા બિલ અને પેમેન્ટ હિસ્ટ્રી અહીં જુઓ:\n${url}`
        : `Hello ${displayCustomerName}, view your ${shopName} bills & payment history here:\n${url}`;
    const msg = encodeURIComponent(rawMsg);
    window.open(
      cleanPhone ? `https://wa.me/91${cleanPhone}?text=${msg}` : `https://wa.me/?text=${msg}`,
      '_blank'
    );
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 sm:px-4 sm:py-2 shadow-2xs space-y-1.5">
      {/* Single-Line Desktop Bar (compact 1-row summary + expandable controls on mobile) */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-1.5 lg:gap-2">
        {/* Left: Title + Status + PIN Badge + Mobile Quick Actions */}
        <div className="flex items-center justify-between lg:justify-start gap-1.5 min-w-0 shrink-0">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="inline-flex items-center gap-1 text-[11px] sm:text-xs font-bold text-slate-800 whitespace-nowrap">
              <KeyRound className="w-3.5 h-3.5 text-blue-600 shrink-0" />
              <span>{isGu ? 'પોર્ટલ' : 'Portal'}</span>
            </span>

            <span
              className={`px-1.5 py-0.5 rounded-full text-[9.5px] font-bold border shrink-0 ${
                enabled
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-slate-100 text-slate-500 border-slate-200'
              }`}
            >
              {enabled ? (isGu ? 'ચાલુ' : 'ON') : isGu ? 'બંધ' : 'OFF'}
            </span>

            {savedPin ? (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200 whitespace-nowrap shrink-0">
                <span className="font-mono font-black tracking-wider">{savedPin}</span>
              </span>
            ) : hasPin ? (
              <span className="hidden sm:inline text-[10.5px] font-semibold text-amber-700 whitespace-nowrap">
                {isGu ? '(પિન જોવા ફરી સાચવો)' : '(Re-save PIN to view)'}
              </span>
            ) : null}
          </div>

          {/* Mobile Quick Actions: Copy + WhatsApp + PIN/Link Expand + Toggle */}
          <div className="flex lg:hidden items-center gap-1 shrink-0">
            {shareToken && (
              <>
                <button
                  type="button"
                  onClick={handleCopyLink}
                  title={isGu ? 'લિંક કોપી' : 'Copy Link'}
                  className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-1.5 py-1 text-[10.5px] font-bold text-blue-700 cursor-pointer"
                >
                  {copiedLink ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedLink ? (isGu ? 'કોપી' : 'Copied') : (isGu ? 'લિંક' : 'Copy')}</span>
                </button>
                <button
                  type="button"
                  onClick={handleWhatsAppShare}
                  title="WhatsApp"
                  className="inline-flex items-center justify-center rounded-lg bg-emerald-600 p-1.5 text-white cursor-pointer"
                >
                  <MessageCircle className="w-3 h-3" />
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => setShowMobileControls((prev) => !prev)}
              className="inline-flex items-center gap-0.5 rounded-lg border border-slate-200 bg-slate-50 px-1.5 py-1 text-[10px] font-bold text-slate-700 cursor-pointer"
            >
              <span>{isGu ? 'પિન' : 'PIN'}</span>
              {showMobileControls ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
            </button>
            <button
              type="button"
              role="switch"
              aria-checked={enabled}
              disabled={isToggling}
              onClick={handleToggle}
              className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors cursor-pointer disabled:opacity-50 ${
                enabled ? 'bg-blue-600 border-blue-600' : 'bg-slate-300 border-slate-300'
              }`}
              title="Enable or disable customer portal access"
            >
              <span
                className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-xs transition-transform ${
                  enabled ? 'translate-x-4.5' : 'translate-x-0.5'
                }`}
              />
            </button>
          </div>
        </div>

        {/* Middle: Compact PIN Controls */}
        <form onSubmit={handleSavePin} className={`${showMobileControls ? 'flex' : 'hidden'} lg:flex flex-wrap sm:flex-nowrap items-center gap-1.5 shrink-0`}>
          <input
            type="text"
            inputMode="numeric"
            maxLength={4}
            value={pinInput}
            onChange={(e) => setPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
            placeholder={isGu ? '૪-અંકનો પિન' : '4-digit PIN'}
            className="w-24 rounded-lg border border-slate-300 bg-slate-50 focus:bg-white px-2 py-1 text-base sm:text-xs font-mono font-bold tracking-widest text-slate-900 focus:border-blue-500 focus:outline-none"
          />
          <button
            type="button"
            onClick={generateRandomPin}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 px-2 py-1 text-[11px] font-bold text-slate-700 cursor-pointer whitespace-nowrap"
          >
            <Shuffle className="w-3 h-3 text-slate-500" />
            <span>{isGu ? 'રેન્ડમ' : 'Random'}</span>
          </button>
          <button
            type="submit"
            disabled={isSaving || pinInput.length !== 4}
            className="inline-flex items-center gap-1 rounded-lg bg-blue-600 hover:bg-blue-700 px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            {isSaving ? <Loader2 className="w-3 h-3 animate-spin" /> : <Check className="w-3 h-3" />}
            <span>
              {hasPin
                ? isGu ? 'પિન અપડેટ' : 'Update PIN'
                : isGu ? 'પિન સાચવો' : 'Save PIN'}
            </span>
          </button>
        </form>

        {/* Right: Link + New Link + Copy Link + WhatsApp + Desktop Toggle */}
        <div className={`${showMobileControls ? 'flex' : 'hidden'} lg:flex flex-wrap lg:flex-nowrap items-center gap-1.5 min-w-0`}>
          {shareToken ? (
            <>
              <span
                title={`/my-bills/${shareToken}`}
                className="flex-1 lg:flex-initial min-w-0 rounded-lg bg-slate-50 border border-slate-200 px-2 py-1 text-[11px] font-mono text-slate-600 truncate lg:max-w-[155px] xl:max-w-[210px]"
              >
                /my-bills/{shareToken}
              </span>
              <button
                type="button"
                disabled={isGeneratingLink}
                onClick={() => handleGenerateLink(true)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 px-2 py-1 text-[11px] font-bold text-slate-600 cursor-pointer shrink-0 whitespace-nowrap disabled:opacity-50"
                title="Generate a new link and expire the old one"
              >
                <RefreshCw className={`w-3 h-3 ${isGeneratingLink ? 'animate-spin' : ''}`} />
                <span>{isGu ? 'નવી લિંક' : 'New Link'}</span>
              </button>
              <button
                type="button"
                onClick={handleCopyLink}
                className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 px-2 py-1 text-[11px] font-bold text-blue-700 cursor-pointer shrink-0 whitespace-nowrap"
              >
                {copiedLink ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                <span>
                  {copiedLink
                    ? isGu ? 'કોપી થઈ' : 'Copied'
                    : isGu ? 'લિંક કોપી' : 'Copy Link'}
                </span>
              </button>
              <button
                type="button"
                onClick={handleWhatsAppShare}
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-2 py-1 text-[11px] font-bold text-white cursor-pointer shrink-0 whitespace-nowrap"
              >
                <MessageCircle className="w-3 h-3" />
                <span>WhatsApp</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              disabled={isGeneratingLink}
              onClick={() => handleGenerateLink(false)}
              className="inline-flex items-center gap-1 rounded-lg bg-blue-600 hover:bg-blue-700 px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer disabled:opacity-50 shrink-0 whitespace-nowrap"
            >
              {isGeneratingLink ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : (
                <Link2 className="w-3 h-3" />
              )}
              <span>{isGu ? 'લિંક બનાવો' : 'Get Link'}</span>
            </button>
          )}

          {/* Desktop Toggle */}
          <button
            type="button"
            role="switch"
            aria-checked={enabled}
            disabled={isToggling}
            onClick={handleToggle}
            className={`hidden lg:inline-flex relative h-5.5 w-10 shrink-0 items-center rounded-full border transition-colors cursor-pointer disabled:opacity-50 ${
              enabled ? 'bg-blue-600 border-blue-600' : 'bg-slate-300 border-slate-300'
            }`}
            title="Enable or disable customer portal access"
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                enabled ? 'translate-x-5' : 'translate-x-0.5'
              }`}
            />
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          {feedback.text}
        </div>
      )}
    </div>
  );
}
