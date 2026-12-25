'use client';

import { useState, useTransition, useEffect, useRef } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { signIn } from 'next-auth/react';
import { AlertCircle, Check, Eye, EyeOff, Loader2, Lock, User } from 'lucide-react';
import { loginAction } from '@/app/login/actions';
import { useLanguage } from '@/components/LanguageProvider';
import { useShopSettings } from '@/components/ShopSettingsProvider';
import LanguageToggle from '@/components/LanguageToggle';
import CustomerPortalClient from '@/components/public/CustomerPortalClient';
import LoginSwitchBorderOverlay from '@/components/LoginSwitchBorderOverlay';

function getOAuthErrorMessage(code?: string, isGu = false): string {
  if (!code) return '';
  switch (code) {
    case 'OwnerEmailNotFound':
      return isGu
        ? 'આ Google ઇમેઇલ માલિક તરીકે નોંધાયેલ નથી. અધિકૃત માલિક ઇમેઇલ અથવા પાસવર્ડથી લૉગિન કરો.'
        : 'This Google email is not registered as an owner.';
    case 'OwnerAccountInactive':
      return isGu
        ? 'તમારું માલિક ખાતું હાલમાં નિષ્ક્રિય છે. ફરી સક્રિય કરવા મુખ્ય માલિકનો સંપર્ક કરો.'
        : 'Your owner account is currently inactive. Please contact the primary owner to reactivate access.';
    case 'OwnerNotAuthorized':
      return isGu
        ? 'આ Google ઇમેઇલ સક્રિય માલિક તરીકે નોંધાયેલ નથી.'
        : 'This Google email is not registered as an active owner.';
    case 'GoogleEmailUnverified':
      return isGu
        ? 'તમારા Google ખાતાનું ઇમેઇલ ચકાસાયેલ નથી.'
        : 'Your Google account email is not verified.';
    case 'AccessDenied':
      return isGu
        ? 'પ્રવેશ નકારાયો. માત્ર નોંધાયેલા સક્રિય માલિકો જ લૉગિન કરી શકે છે.'
        : 'Access denied. Only registered active owners can sign in.';
    default:
      return isGu
        ? 'Google લૉગિન પૂર્ણ થઈ શક્યું નથી. ફરી પ્રયાસ કરો અથવા પાસવર્ડ વડે લૉગિન કરો.'
        : 'Google Sign-In could not be completed. Please try again or sign in with password.';
  }
}

export default function LoginFormClient({
  resetSuccess = false,
  oauthError,
  isGoogleEnabled = false,
  initialMode = 'owner',
  canSkipLogin = false,
}: {
  resetSuccess?: boolean;
  oauthError?: string;
  isGoogleEnabled?: boolean;
  initialMode?: 'owner' | 'customer';
  canSkipLogin?: boolean;
}) {
  const { lang } = useLanguage();
  const shop = useShopSettings();
  const isGu = lang === 'gu';
  const shopName = isGu ? (shop.shopNameGu || shop.shopNameEn) : shop.shopNameEn;
  const shopLogo = shop.logoUrl || '/logo.svg';
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState(() => getOAuthErrorMessage(oauthError, false));
  const [fieldErrors, setFieldErrors] = useState<{ identifier?: string; password?: string }>({});
  const [isPending, startTransition] = useTransition();
  const [isSkipping, setIsSkipping] = useState(false);
  const [isGooglePending, setIsGooglePending] = useState(false);
  const [loginMode, setLoginMode] = useState<'owner' | 'customer'>(initialMode);
  const [showSwitchBorder, setShowSwitchBorder] = useState(false);
  const switchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (switchTimerRef.current) clearTimeout(switchTimerRef.current);
    };
  }, []);

  const handleSwitchToCustomer = () => {
    if (showSwitchBorder) return;
    setShowSwitchBorder(true);
    switchTimerRef.current = setTimeout(() => {
      setShowSwitchBorder(false);
      setLoginMode('customer');
    }, 450);
  };

  const identifierRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (oauthError) {
      setError(getOAuthErrorMessage(oauthError, isGu));
    }
  }, [oauthError, isGu]);

  const handleLoginResult = (res?: {
    error?: string;
    success?: boolean;
    requiresPasswordChange?: boolean;
  }) => {
    if (res?.error) {
      setError(res.error);
    } else if (res?.success) {
      window.location.href = res.requiresPasswordChange ? '/change-password' : '/owner';
    }
  };

  // If mobile browser performed a fallback GET with query parameters, auto-process it
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const urlIdentifier = params.get('identifier');
      const urlPassword = params.get('password');
      if (urlIdentifier && urlPassword) {
        const formData = new FormData();
        formData.append('identifier', urlIdentifier);
        formData.append('password', urlPassword);
        startTransition(async () => {
          const res = await loginAction(formData);
          handleLoginResult(res);
        });
      }
    }
  }, []);

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isPending || isGooglePending) return;
    setError('');

    const nextFieldErrors: { identifier?: string; password?: string } = {};
    if (!identifier.trim()) {
      nextFieldErrors.identifier = isGu
        ? 'કૃપા કરીને તમારું ઇમેઇલ, યુઝરનેમ અથવા ફોન દાખલ કરો.'
        : 'Please enter your email, username, or phone.';
    }
    if (!password.trim()) {
      nextFieldErrors.password = isGu
        ? 'કૃપા કરીને તમારો પાસવર્ડ દાખલ કરો.'
        : 'Please enter your password.';
    }

    if (nextFieldErrors.identifier || nextFieldErrors.password) {
      setFieldErrors(nextFieldErrors);
      if (nextFieldErrors.identifier) {
        identifierRef.current?.focus();
      } else {
        passwordRef.current?.focus();
      }
      return;
    }

    setFieldErrors({});
    const formData = new FormData();
    formData.append('identifier', identifier.trim());
    formData.append('password', password);
    startTransition(async () => {
      try {
        const res = await loginAction(formData);
        handleLoginResult(res);
      } catch (err: unknown) {
        console.error('Login error:', err);
        setError(
          isGu
            ? 'લૉગિન દરમિયાન નેટવર્ક ભૂલ આવી. કૃપા કરીને ફરી પ્રયાસ કરો.'
            : 'Network error during login. Please try again.'
        );
      }
    });
  };

  if (loginMode === 'customer') {
    return (
      <CustomerPortalClient
        sessionData={null}
        isLoginHubMode
        onSwitchToOwnerLogin={() => setLoginMode('owner')}
      />
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-slate-50 via-blue-50/40 to-indigo-50/60 px-4 py-4 sm:px-6 font-sans">
      <div className="relative w-full max-w-4xl overflow-hidden bg-white rounded-3xl border border-slate-200/80 shadow-[0_20px_50px_rgba(15,23,42,0.08)] animate-in fade-in zoom-in-98 duration-200 grid grid-cols-1 md:grid-cols-12">
        <LoginSwitchBorderOverlay active={showSwitchBorder} />
        {/* Left Brand & Mode Panel */}
        <div className="md:col-span-5 bg-gradient-to-br from-slate-50 via-blue-50/50 to-indigo-50/60 p-5 sm:p-6 md:p-7 border-b md:border-b-0 md:border-r border-slate-200/80 flex flex-col justify-between gap-4 md:gap-5">
          <div className="flex items-center justify-end md:hidden">
            <LanguageToggle />
          </div>

          <div className="flex flex-col items-center text-center my-auto space-y-2.5 md:space-y-3">
            <Image
              src={shopLogo}
              alt={shopName}
              width={240}
              height={88}
              className="h-14 sm:h-16 md:h-20 w-auto object-contain"
              priority
            />
            <div>
              <h1 className="text-lg sm:text-xl font-black text-slate-900">{shopName}</h1>
              <p className="mt-0.5 text-[11px] font-bold uppercase tracking-widest text-slate-400">
                {isGu ? 'માલિક લૉગિન' : 'Owner Sign In'}
              </p>
            </div>

            <div className="w-full max-w-xs pt-1 md:pt-2">
              <div className="grid grid-cols-2 gap-1 rounded-2xl border border-slate-200 bg-white p-1 shadow-2xs">
                <button type="button" aria-current="page" className="rounded-xl bg-blue-700 px-3 py-2 text-xs sm:text-sm font-extrabold text-white shadow-sm">
                  {isGu ? '\u0aae\u0abe\u0ab2\u0abf\u0a95' : 'Owner Login'}
                </button>
                <button type="button" disabled={showSwitchBorder} onClick={handleSwitchToCustomer} className="rounded-xl px-3 py-2 text-xs sm:text-sm font-bold text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 cursor-pointer disabled:opacity-70">
                  {isGu ? '\u0a97\u0acd\u0ab0\u0abe\u0ab9\u0a95' : 'Customer Login'}
                </button>
              </div>
            </div>
          </div>

          <div className="hidden md:flex items-center justify-center gap-3 pt-2 border-t border-slate-200/70">
            <Link
              href="/"
              className="text-xs font-semibold text-slate-500 hover:text-blue-700 transition-colors"
            >
              {isGu ? '← સ્ટોર પર પાછા જાઓ' : '← Back to Storefront'}
            </Link>
            <span className="text-slate-300 text-xs">•</span>
            <Link
              href="/privacy-policy"
              className="text-xs font-semibold text-slate-500 hover:text-blue-700 transition-colors"
            >
              {isGu ? 'પ્રાઇવસી પોલિસી' : 'Privacy Policy'}
            </Link>
          </div>
        </div>

        {/* Right Sign In Form Panel */}
        <div className="md:col-span-7 p-5 sm:p-6 md:p-7 flex flex-col justify-center">
          <div className="hidden md:flex items-center justify-between mb-4">
            <h2 className="text-base font-extrabold text-slate-900">
              {isGu ? 'તમારા ખાતામાં લૉગિન કરો' : 'Sign in to your account'}
            </h2>
            <LanguageToggle />
          </div>

          <form className="space-y-3.5" method="POST" noValidate onSubmit={handleSubmit}>
            {resetSuccess && !error && (
              <div className="flex items-center justify-center gap-2 rounded-xl bg-emerald-50 p-2.5 text-xs font-semibold text-emerald-700 border border-emerald-200">
                <Check className="h-4 w-4 shrink-0 text-emerald-600" />
                <span>
                  {isGu
                    ? 'પાસવર્ડ અપડેટ થઈ ગયો છે! નવા પાસવર્ડથી લૉગિન કરો.'
                    : 'Password updated! Sign in with your new password.'}
                </span>
              </div>
            )}

            {error && (
              <div className="flex items-center gap-2 rounded-xl bg-red-50 p-2.5 text-xs font-semibold text-red-700 border border-red-200 animate-in fade-in duration-200">
                <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
                <span>{error}</span>
              </div>
            )}

            <div className="space-y-3">
              <div>
                <label
                  htmlFor="login-identifier"
                  className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-700"
                >
                  {isGu ? 'ઇમેઇલ, યુઝરનેમ અથવા ફોન' : 'Email, Username, or Phone'}
                </label>
                <div className="relative">
                  <User className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <input
                    id="login-identifier"
                    ref={identifierRef}
                    type="text"
                    name="identifier"
                    value={identifier}
                    onChange={(e) => {
                      setIdentifier(e.target.value);
                      if (fieldErrors.identifier) {
                        setFieldErrors((prev) => ({ ...prev, identifier: undefined }));
                      }
                    }}
                    autoCapitalize="none"
                    autoCorrect="off"
                    autoComplete="username"
                    aria-invalid={Boolean(fieldErrors.identifier)}
                    className={`block w-full rounded-xl border pl-10 pr-4 py-2.5 text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 transition-all bg-white shadow-2xs ${fieldErrors.identifier
                        ? 'border-red-400 focus:border-red-500 focus:ring-red-500/20 bg-red-50/30'
                        : 'border-slate-300 focus:border-blue-600 focus:ring-blue-500/20'
                      }`}
                    placeholder={isGu ? 'ઇમેઇલ, યુઝરનેમ અથવા ફોન દાખલ કરો' : 'Enter email, username, or phone'}
                  />
                </div>
                {fieldErrors.identifier && (
                  <p className="mt-1 flex items-center gap-1 text-xs font-semibold text-red-600">
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                    <span>{fieldErrors.identifier}</span>
                  </p>
                )}
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between gap-2">
                  <label
                    htmlFor="login-password"
                    className="block text-[11px] font-bold uppercase tracking-wider text-slate-700"
                  >
                    {isGu ? 'પાસવર્ડ' : 'Password'}
                  </label>
                  <Link
                    href="/forgot-password"
                    className="text-xs font-semibold text-blue-700 hover:text-blue-800 hover:underline"
                  >
                    {isGu ? 'પાસવર્ડ ભૂલી ગયા?' : 'Forgot password?'}
                  </Link>
                </div>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <input
                    id="login-password"
                    ref={passwordRef}
                    type={showPassword ? 'text' : 'password'}
                    name="password"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (fieldErrors.password) {
                        setFieldErrors((prev) => ({ ...prev, password: undefined }));
                      }
                    }}
                    autoCapitalize="none"
                    autoCorrect="off"
                    autoComplete="current-password"
                    aria-invalid={Boolean(fieldErrors.password)}
                    className={`block w-full rounded-xl border pl-10 pr-11 py-2.5 text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 transition-all bg-white shadow-2xs ${fieldErrors.password
                        ? 'border-red-400 focus:border-red-500 focus:ring-red-500/20 bg-red-50/30'
                        : 'border-slate-300 focus:border-blue-600 focus:ring-blue-500/20'
                      }`}
                    placeholder={isGu ? 'તમારો પાસવર્ડ દાખલ કરો' : 'Enter your password'}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute inset-y-0 right-0 flex items-center pr-3.5 text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
                    tabIndex={-1}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="h-4.5 w-4.5" /> : <Eye className="h-4.5 w-4.5" />}
                  </button>
                </div>
                {fieldErrors.password && (
                  <p className="mt-1 flex items-center gap-1 text-xs font-semibold text-red-600">
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                    <span>{fieldErrors.password}</span>
                  </p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2.5 pt-0.5">
              <button
                type="submit"
                disabled={isPending || isGooglePending}
                className="group relative flex w-full justify-center items-center gap-2 rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-blue-800 transition-all active:scale-[0.99] disabled:opacity-50 shadow-md hover:shadow-lg cursor-pointer"
              >
                {isPending ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>{isGu ? 'લૉગિન થઈ રહ્યું છે...' : 'Signing In...'}</span>
                  </>
                ) : (
                  <span>{isGu ? 'લૉગિન કરો' : 'Sign In'}</span>
                )}
              </button>

              {canSkipLogin && (
                <div>
                  <button
                    type="button"
                    disabled={isSkipping || isPending}
                    onClick={() => {
                      if (isSkipping) return;
                      setIsSkipping(true);
                      document.cookie = 'shop_dev_preview=1; path=/; max-age=86400; SameSite=Lax';
                      window.location.href = '/owner';
                    }}
                    className="flex w-full items-center justify-center gap-2 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 disabled:opacity-60 disabled:cursor-not-allowed px-4 py-2.5 text-xs sm:text-sm font-extrabold text-amber-900 shadow-2xs transition-all active:scale-[0.99] cursor-pointer"
                  >
                    {isSkipping && <Loader2 className="h-4 w-4 animate-spin text-amber-800" />}
                    <span>
                      {isSkipping
                        ? (isGu ? 'ઓનર પોર્ટલ ખુલી રહ્યું છે...' : 'Opening Owner Portal...')
                        : (isGu
                            ? 'લૉગિન છોડીને ઓનર પોર્ટલ જુઓ (ડેમો પ્રિવ્યૂ)'
                            : 'Skip Login & Preview Owner Portal')}
                    </span>
                  </button>
                  <p className="mt-1 text-center text-[11px] font-medium text-slate-500">
                    {isGu
                      ? 'ડેટાબેઝ કનેક્ટ થયા પછી આ બટન આપમેળે બંધ થઈ જશે.'
                      : 'Only available before DATABASE_URL is connected in .env.'}
                  </p>
                </div>
              )}
            </div>

            <div className="relative flex items-center py-0.5">
              <div className="grow border-t border-slate-200" />
              <span className="mx-3 shrink-0 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                {isGu ? 'અથવા' : 'or'}
              </span>
              <div className="grow border-t border-slate-200" />
            </div>

            <div>
              <button
                type="button"
                disabled={isPending || isGooglePending}
                onClick={async () => {
                  setError('');
                  if (!isGoogleEnabled) {
                    setError(
                      isGu
                        ? 'Google લૉગિન હજુ સેટ કરેલ નથી. .env માં GOOGLE_CLIENT_ID અને GOOGLE_CLIENT_SECRET ઉમેરો.'
                        : 'Google Sign-In is not configured yet. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in .env.'
                    );
                    return;
                  }
                  setIsGooglePending(true);
                  try {
                    await signIn('google', { callbackUrl: '/owner' });
                  } catch {
                    setError(
                      isGu
                        ? 'Google લૉગિન શરૂ થઈ શક્યું નથી. કૃપા કરીને ફરી પ્રયાસ કરો.'
                        : 'Unable to start Google Sign-In. Please try again.'
                    );
                    setIsGooglePending(false);
                  }
                }}
                className="flex w-full items-center justify-center gap-2.5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 shadow-2xs transition-all hover:bg-slate-50 hover:border-slate-400 active:scale-[0.99] disabled:opacity-50 cursor-pointer"
              >
                {isGooglePending ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin text-slate-600" />
                    <span>{isGu ? 'Google સાથે જોડાઈ રહ્યું છે...' : 'Connecting to Google...'}</span>
                  </>
                ) : (
                  <>
                    <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="#4285F4"
                        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                      />
                    </svg>
                    <span>{isGu ? 'Google વડે લૉગિન કરો' : 'Sign in with Google'}</span>
                  </>
                )}
              </button>
            </div>

            <div className="flex md:hidden items-center justify-center gap-3 pt-3 border-t border-slate-100">
              <Link
                href="/"
                className="text-xs font-semibold text-slate-500 hover:text-blue-700 transition-colors"
              >
                {isGu ? '← સ્ટોર પર પાછા જાઓ' : '← Back to Storefront'}
              </Link>
              <span className="text-slate-300 text-xs">•</span>
              <Link
                href="/privacy-policy"
                className="text-xs font-semibold text-slate-500 hover:text-blue-700 transition-colors"
              >
                {isGu ? 'પ્રાઇવસી પોલિસી' : 'Privacy Policy'}
              </Link>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

