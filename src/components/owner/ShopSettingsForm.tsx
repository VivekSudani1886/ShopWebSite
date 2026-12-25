'use client';

import { useState, useMemo, useEffect, ChangeEvent } from 'react';
import { toast } from 'sonner';
import {
  Store,
  Upload,
  Phone,
  Mail,
  MapPin,
  FileText,
  Save,
  Loader2,
  User,
  Image as ImageIcon,
  Sparkles,
} from 'lucide-react';
import type { ShopSettingsData } from '@/lib/shopSettings';
import {
  autoTranslateToEnglish,
  autoTranslateToGujarati,
} from '@/lib/translateActions';

export interface ShopFormValues {
  shopNameEn: string;
  shopNameGu: string;
  shortNameEn: string;
  shortNameGu: string;
  billPrefix: string;
  taglineEn: string;
  taglineGu: string;
  ownerNameEn: string;
  ownerNameGu: string;
  phone: string;
  whatsapp: string;
  email: string;
  addressEn: string;
  addressGu: string;
  city: string;
  state: string;
  country: string;
  mapLink: string;
  mapEmbedUrl: string;
  gstNumber: string;
  logoUrl: string;
  logoDataUrl?: string;
  invoiceFooterEn: string;
  invoiceFooterGu: string;
}

interface ShopSettingsFormProps {
  initialData: ShopSettingsData;
  submitLabel?: string;
  onSubmitValues: (values: ShopFormValues) => Promise<void>;
  extraTopContent?: React.ReactNode;
  alwaysShowSubmit?: boolean;
  validateExtra?: () => boolean;
}

function buildFormValues(data: ShopSettingsData): ShopFormValues {
  return {
    shopNameEn: data.shopNameEn || '',
    shopNameGu: data.shopNameGu || '',
    shortNameEn: data.shortNameEn || '',
    shortNameGu: data.shortNameGu || '',
    billPrefix: data.billPrefix || 'BILL',
    taglineEn: data.taglineEn || '',
    taglineGu: data.taglineGu || '',
    ownerNameEn: data.ownerNameEn || '',
    ownerNameGu: data.ownerNameGu || '',
    phone: data.phone || '',
    whatsapp: data.whatsapp || '',
    email: data.email || '',
    addressEn: data.addressEn || '',
    addressGu: data.addressGu || '',
    city: data.city || '',
    state: data.state || '',
    country: data.country || 'IN',
    mapLink: data.mapLink || '',
    mapEmbedUrl: data.mapEmbedUrl || '',
    gstNumber: data.gstNumber || '',
    logoUrl: data.logoUrl || '/logo.svg',
    invoiceFooterEn: data.invoiceFooterEn || '',
    invoiceFooterGu: data.invoiceFooterGu || '',
  };
}

export default function ShopSettingsForm({
  initialData,
  submitLabel = 'Save Shop Settings',
  onSubmitValues,
  extraTopContent,
  alwaysShowSubmit = false,
  validateExtra,
}: ShopSettingsFormProps) {
  const [baseline, setBaseline] = useState<ShopFormValues>(() => buildFormValues(initialData));
  const [form, setForm] = useState<ShopFormValues>(() => buildFormValues(initialData));
  const [saving, setSaving] = useState(false);
  const [translatingKey, setTranslatingKey] = useState<string | null>(null);
  const [errors, setErrors] = useState<Partial<Record<keyof ShopFormValues, string>>>({});

  useEffect(() => {
    const next = buildFormValues(initialData);
    setBaseline(next);
    setForm(next);
  }, [initialData]);

  const isDirty = useMemo(() => {
    if (form.logoDataUrl) return true;
    return (Object.keys(baseline) as Array<keyof ShopFormValues>).some(
      (k) => (form[k] ?? '') !== (baseline[k] ?? '')
    );
  }, [form, baseline]);

  const updateField = <K extends keyof ShopFormValues>(key: K, value: ShopFormValues[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const handleAutoToGu = async (
    enKey: keyof ShopFormValues,
    guKey: keyof ShopFormValues,
    mode: 'product' | 'customer' | 'address' = 'product'
  ) => {
    const source = String(form[enKey] || '').trim();
    if (!source) {
      toast.error('Please enter English text first.');
      return;
    }
    setTranslatingKey(String(guKey));
    try {
      const res = await autoTranslateToGujarati(source, mode);
      if (res.success && res.translated) {
        updateField(guKey, res.translated as ShopFormValues[typeof guKey]);
      } else {
        toast.error(res.error || 'Could not translate to Gujarati.');
      }
    } catch {
      toast.error('Translation failed. Please try again.');
    } finally {
      setTranslatingKey(null);
    }
  };

  const handleAutoToEn = async (
    guKey: keyof ShopFormValues,
    enKey: keyof ShopFormValues
  ) => {
    const source = String(form[guKey] || '').trim();
    if (!source) {
      toast.error('Please enter Gujarati text first.');
      return;
    }
    setTranslatingKey(String(enKey));
    try {
      const res = await autoTranslateToEnglish(source);
      if (res.success && res.translated) {
        updateField(enKey, res.translated as ShopFormValues[typeof enKey]);
      } else {
        toast.error(res.error || 'Could not translate to English.');
      }
    } catch {
      toast.error('Translation failed. Please try again.');
    } finally {
      setTranslatingKey(null);
    }
  };

  const renderAutoBtn = (targetKey: string, label: string, onClick: () => void) => {
    const busy = translatingKey === targetKey;
    return (
      <button
        type="button"
        disabled={busy || translatingKey !== null}
        onClick={onClick}
        className="inline-flex items-center gap-1 rounded border border-blue-200 bg-blue-50 hover:bg-blue-100 px-1.5 py-0.5 text-[10px] font-bold text-blue-700 disabled:opacity-50 transition-colors cursor-pointer shrink-0"
      >
        {busy ? <Loader2 className="h-2.5 w-2.5 animate-spin" /> : <Sparkles className="h-2.5 w-2.5" />}
        <span>{label}</span>
      </button>
    );
  };

  const handleLogoFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      toast.error('Logo image must be under 4 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (result) {
        setForm((prev) => ({ ...prev, logoDataUrl: result, logoUrl: result }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const nextErrors: Partial<Record<keyof ShopFormValues, string>> = {};
    if (!form.shopNameEn.trim()) {
      nextErrors.shopNameEn = 'Shop Name (English) is required.';
    }
    if (form.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      nextErrors.email = 'Please enter a valid email address.';
    }
    if (form.mapLink.trim() && !/^https?:\/\/\S+$/i.test(form.mapLink.trim())) {
      nextErrors.mapLink = 'Please enter a valid URL starting with http:// or https://.';
    }
    if (form.mapEmbedUrl.trim() && !/^https?:\/\/\S+$/i.test(form.mapEmbedUrl.trim())) {
      nextErrors.mapEmbedUrl = 'Please enter a valid URL starting with http:// or https://.';
    }
    setErrors(nextErrors);

    const extraValid = validateExtra ? validateExtra() : true;
    if (!extraValid || Object.keys(nextErrors).length > 0) {
      const firstShopError = Object.values(nextErrors)[0];
      if (firstShopError) {
        toast.error(firstShopError);
      }
      return;
    }

    setSaving(true);
    try {
      await onSubmitValues(form);
      setBaseline({ ...form, logoDataUrl: undefined });
      setForm((prev) => ({ ...prev, logoDataUrl: undefined }));
    } finally {
      setSaving(false);
    }
  };

  const baseInputClass =
    'w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2';
  const getInputClass = (field?: keyof ShopFormValues) =>
    `${baseInputClass} ${
      field && errors[field]
        ? 'border-red-500 focus:border-red-500 focus:ring-red-500/20'
        : 'border-slate-300 focus:border-blue-500 focus:ring-blue-500/20'
    }`;
  const inputClass = getInputClass();
  const labelClass = 'block text-xs font-bold text-slate-700';

  return (
    <form onSubmit={handleSubmit} noValidate className="w-full space-y-5">
      {extraTopContent}

      {/* Card 1: Shop Identity, Logo & Tax/Prefix */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
          <Store className="h-5 w-5 text-blue-600" />
          <h2 className="text-base font-extrabold text-slate-900">
            Shop Identity, Logo &amp; Billing Prefix
          </h2>
        </div>

        <div className="flex flex-col lg:flex-row gap-6 items-stretch">
          {/* Left Side: Full-Height Logo Preview & Upload Panel */}
          <div className="lg:w-64 shrink-0 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-4 flex flex-col items-center justify-center gap-3">
            <div className="h-24 w-24 rounded-xl border border-slate-200 bg-white flex items-center justify-center overflow-hidden shadow-2xs">
              {form.logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={form.logoUrl}
                  alt="Logo Preview"
                  className="h-full w-full object-contain p-1.5"
                />
              ) : (
                <ImageIcon className="h-8 w-8 text-slate-300" />
              )}
            </div>
            <label className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 px-3.5 py-2 text-xs font-bold text-white cursor-pointer transition-colors">
              <Upload className="h-3.5 w-3.5" />
              <span>Upload Logo</span>
              <input
                type="file"
                accept="image/*"
                onChange={handleLogoFileChange}
                className="hidden"
              />
            </label>
            <input
              type="text"
              value={form.logoDataUrl ? '' : form.logoUrl}
              onChange={(e) => setForm((prev) => ({ ...prev, logoUrl: e.target.value, logoDataUrl: undefined }))}
              placeholder="Logo URL (/logo.svg)"
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800"
            />
          </div>

          {/* Right Side: Identity & Billing Fields */}
          <div className="flex-1 grid grid-cols-1 md:grid-cols-2 gap-4 content-center">
          <div>
            <div className="flex items-center justify-between gap-1 mb-1">
              <label className={labelClass}>Shop Name (EN) *</label>
              {renderAutoBtn('shopNameEn', 'Auto ENG', () => handleAutoToEn('shopNameGu', 'shopNameEn'))}
            </div>
            <input
              type="text"
              required
              value={form.shopNameEn}
              onChange={(e) => updateField('shopNameEn', e.target.value)}
              placeholder="e.g. Patel General Store"
              className={getInputClass('shopNameEn')}
            />
            {errors.shopNameEn && (
              <p className="mt-1 text-xs font-semibold text-red-600">{errors.shopNameEn}</p>
            )}
          </div>
          <div>
            <div className="flex items-center justify-between gap-1 mb-1">
              <label className={labelClass}>Shop Name (ગુજ)</label>
              {renderAutoBtn('shopNameGu', 'Auto ગુજ', () => handleAutoToGu('shopNameEn', 'shopNameGu'))}
            </div>
            <input
              type="text"
              value={form.shopNameGu}
              onChange={(e) => updateField('shopNameGu', e.target.value)}
              placeholder="દા.ત. પટેલ જનરલ સ્ટોર"
              className={inputClass}
            />
          </div>
          <div>
            <div className="flex items-center justify-between gap-1 mb-1">
              <label className={labelClass}>Short Name (EN)</label>
              {renderAutoBtn('shortNameEn', 'Auto ENG', () => handleAutoToEn('shortNameGu', 'shortNameEn'))}
            </div>
            <input
              type="text"
              value={form.shortNameEn}
              onChange={(e) => updateField('shortNameEn', e.target.value)}
              placeholder="e.g. Patel Store"
              className={inputClass}
            />
          </div>
          <div>
            <div className="flex items-center justify-between gap-1 mb-1">
              <label className={labelClass}>Short Name (ગુજ)</label>
              {renderAutoBtn('shortNameGu', 'Auto ગુજ', () => handleAutoToGu('shortNameEn', 'shortNameGu'))}
            </div>
            <input
              type="text"
              value={form.shortNameGu}
              onChange={(e) => updateField('shortNameGu', e.target.value)}
              placeholder="દા.ત. પટેલ સ્ટોર"
              className={inputClass}
            />
          </div>

          <div>
            <div className="flex items-center justify-between gap-1 mb-1">
              <label className={labelClass}>Tagline (EN)</label>
              {renderAutoBtn('taglineEn', 'Auto ENG', () => handleAutoToEn('taglineGu', 'taglineEn'))}
            </div>
            <input
              type="text"
              value={form.taglineEn}
              onChange={(e) => updateField('taglineEn', e.target.value)}
              placeholder="General & Retail Store"
              className={inputClass}
            />
          </div>
          <div>
            <div className="flex items-center justify-between gap-1 mb-1">
              <label className={labelClass}>Tagline (ગુજ)</label>
              {renderAutoBtn('taglineGu', 'Auto ગુજ', () => handleAutoToGu('taglineEn', 'taglineGu'))}
            </div>
            <input
              type="text"
              value={form.taglineGu}
              onChange={(e) => updateField('taglineGu', e.target.value)}
              placeholder="જનરલ અને રિટેલ સ્ટોર"
              className={inputClass}
            />
          </div>
          <div>
            <label className={`${labelClass} mb-1`}>Bill Prefix</label>
            <input
              type="text"
              value={form.billPrefix}
              onChange={(e) => updateField('billPrefix', e.target.value.toUpperCase())}
              placeholder="BILL"
              className={inputClass}
            />
          </div>
          <div>
            <label className={`${labelClass} mb-1`}>GSTIN (Optional)</label>
            <input
              type="text"
              value={form.gstNumber}
              onChange={(e) => updateField('gstNumber', e.target.value.toUpperCase())}
              placeholder="24ABCDE1234F1Z5"
              className={inputClass}
            />
          </div>
          </div>
        </div>
      </div>

      {/* Card 2: Owner & Contact Details */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
          <User className="h-5 w-5 text-blue-600" />
          <h2 className="text-base font-extrabold text-slate-900">
            Owner &amp; Contact Details
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          <div>
            <div className="flex items-center justify-between gap-1 mb-1">
              <label className={labelClass}>Owner Name (EN)</label>
              {renderAutoBtn('ownerNameEn', 'Auto ENG', () => handleAutoToEn('ownerNameGu', 'ownerNameEn'))}
            </div>
            <input
              type="text"
              value={form.ownerNameEn}
              onChange={(e) => updateField('ownerNameEn', e.target.value)}
              placeholder="e.g. Rameshbhai Patel"
              className={inputClass}
            />
          </div>
          <div>
            <div className="flex items-center justify-between gap-1 mb-1">
              <label className={labelClass}>Owner Name (ગુજ)</label>
              {renderAutoBtn('ownerNameGu', 'Auto ગુજ', () => handleAutoToGu('ownerNameEn', 'ownerNameGu', 'customer'))}
            </div>
            <input
              type="text"
              value={form.ownerNameGu}
              onChange={(e) => updateField('ownerNameGu', e.target.value)}
              placeholder="દા.ત. રમેશભાઈ પટેલ"
              className={inputClass}
            />
          </div>
          <div>
            <label className={`${labelClass} mb-1`}>
              <span className="inline-flex items-center gap-1">
                <Phone className="h-3 w-3 text-slate-500" /> Phone
              </span>
            </label>
            <input
              type="text"
              value={form.phone}
              onChange={(e) => updateField('phone', e.target.value)}
              placeholder="+91 98765 43210"
              className={inputClass}
            />
          </div>
          <div>
            <label className={`${labelClass} mb-1`}>WhatsApp</label>
            <input
              type="text"
              value={form.whatsapp}
              onChange={(e) => updateField('whatsapp', e.target.value)}
              placeholder="919876543210"
              className={inputClass}
            />
          </div>
          <div>
            <label className={`${labelClass} mb-1`}>
              <span className="inline-flex items-center gap-1">
                <Mail className="h-3 w-3 text-slate-500" /> Email
              </span>
            </label>
            <input
              type="email"
              value={form.email}
              onChange={(e) => updateField('email', e.target.value)}
              placeholder="shop@example.com"
              className={getInputClass('email')}
            />
            {errors.email && (
              <p className="mt-1 text-xs font-semibold text-red-600">{errors.email}</p>
            )}
          </div>
        </div>
      </div>

      {/* Card 3: Address, Map & Invoice Footer */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <MapPin className="h-5 w-5 text-blue-600" />
            <h2 className="text-base font-extrabold text-slate-900">
              Address, Location &amp; Invoice Footer
            </h2>
          </div>
          <FileText className="h-4 w-4 text-slate-400" />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <div className="flex items-center justify-between gap-1 mb-1">
              <label className={labelClass}>Full Address (EN)</label>
              {renderAutoBtn('addressEn', 'Auto ENG', () => handleAutoToEn('addressGu', 'addressEn'))}
            </div>
            <input
              type="text"
              value={form.addressEn}
              onChange={(e) => updateField('addressEn', e.target.value)}
              placeholder="Shop No, Street, Area, City, State, Pincode"
              className={inputClass}
            />
          </div>
          <div>
            <div className="flex items-center justify-between gap-1 mb-1">
              <label className={labelClass}>Full Address (ગુજ)</label>
              {renderAutoBtn('addressGu', 'Auto ગુજ', () => handleAutoToGu('addressEn', 'addressGu', 'address'))}
            </div>
            <input
              type="text"
              value={form.addressGu}
              onChange={(e) => updateField('addressGu', e.target.value)}
              placeholder="દુકાન નંબર, વિસ્તાર, શહેર, રાજ્ય, પિનકોડ"
              className={inputClass}
            />
          </div>

          <div>
            <label className={`${labelClass} mb-1`}>City</label>
            <input
              type="text"
              value={form.city}
              onChange={(e) => updateField('city', e.target.value)}
              placeholder="e.g. Rajkot"
              className={inputClass}
            />
          </div>
          <div>
            <label className={`${labelClass} mb-1`}>State</label>
            <input
              type="text"
              value={form.state}
              onChange={(e) => updateField('state', e.target.value)}
              placeholder="e.g. Gujarat"
              className={inputClass}
            />
          </div>
          <div>
            <label className={`${labelClass} mb-1`}>Google Maps Share Link</label>
            <input
              type="url"
              value={form.mapLink}
              onChange={(e) => updateField('mapLink', e.target.value)}
              placeholder="https://maps.app.goo.gl/..."
              className={getInputClass('mapLink')}
            />
            {errors.mapLink && (
              <p className="mt-1 text-xs font-semibold text-red-600">{errors.mapLink}</p>
            )}
          </div>
          <div>
            <label className={`${labelClass} mb-1`}>Google Maps Embed URL</label>
            <input
              type="url"
              value={form.mapEmbedUrl}
              onChange={(e) => updateField('mapEmbedUrl', e.target.value)}
              placeholder="https://www.google.com/maps?q=...&output=embed"
              className={getInputClass('mapEmbedUrl')}
            />
            {errors.mapEmbedUrl && (
              <p className="mt-1 text-xs font-semibold text-red-600">{errors.mapEmbedUrl}</p>
            )}
          </div>

          <div>
            <div className="flex items-center justify-between gap-1 mb-1">
              <label className={labelClass}>Invoice Footer (EN)</label>
              {renderAutoBtn('invoiceFooterEn', 'Auto ENG', () => handleAutoToEn('invoiceFooterGu', 'invoiceFooterEn'))}
            </div>
            <input
              type="text"
              value={form.invoiceFooterEn}
              onChange={(e) => updateField('invoiceFooterEn', e.target.value)}
              placeholder="Thank you for your business!"
              className={inputClass}
            />
          </div>
          <div>
            <div className="flex items-center justify-between gap-1 mb-1">
              <label className={labelClass}>Invoice Footer (ગુજ)</label>
              {renderAutoBtn('invoiceFooterGu', 'Auto ગુજ', () => handleAutoToGu('invoiceFooterEn', 'invoiceFooterGu'))}
            </div>
            <input
              type="text"
              value={form.invoiceFooterGu}
              onChange={(e) => updateField('invoiceFooterGu', e.target.value)}
              placeholder="તમારા વ્યવહાર બદલ આભાર!"
              className={inputClass}
            />
          </div>
        </div>
      </div>

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={saving || (!alwaysShowSubmit && !isDirty)}
          className="inline-flex items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed px-6 py-2.5 text-sm font-extrabold text-white shadow-sm transition-all cursor-pointer"
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          <span>{saving ? 'Saving...' : submitLabel}</span>
        </button>
      </div>
    </form>
  );
}
