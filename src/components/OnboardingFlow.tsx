import React, { useState } from 'react';
import {
  ArrowLeft,
  Check,
  Lock,
  Plus,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import {
  COVER_THEMES,
  type BrandConfig,
  type CoverThemeId,
  type ManagerRole,
  type ScreenStage,
  type TeamContacts,
  type UserProfile,
} from '../types/kode';
import { DEFAULT_TEAM_CONTACTS, DEMO_BRANDS, DEMO_PROFILE, formatInr } from '../data/seedData';
import { KodeEmblem } from './KodeEmblem';

const PERSONAL_DOMAINS = [
  'gmail.com',
  'yahoo.com',
  'yahoo.in',
  'hotmail.com',
  'outlook.com',
  'icloud.com',
  'rediffmail.com',
  'proton.me',
  'live.com',
  'aol.com',
];

const ALLOWED_ROLES: Array<Exclude<ManagerRole, 'Field Rep' | 'MSL'>> = [
  'Product Manager',
  'Brand Manager',
  'Senior Brand Manager',
  'Group Product Manager',
  'Marketing Head',
];

interface OnboardingFlowProps {
  stage: Exclude<ScreenStage, 'app'>;
  coverTheme: CoverThemeId;
  hasActiveSession: boolean;
  prefillEmail?: string;
  prefillName?: string;
  prefillAuthMethod?: 'microsoft' | 'okta' | 'otp' | 'google';
  onCoverThemeChange: (theme: CoverThemeId) => void;
  onStageChange: (stage: ScreenStage) => void;
  onReturnToJournal: () => void;
  onSignInAttempt: (email: string, authMethod: 'microsoft' | 'okta' | 'otp' | 'google') => boolean;
  onCompleteOnboarding: (payload: {
    profile: UserProfile;
    brands: BrandConfig[];
    teamContacts: TeamContacts;
    loadSampleDay: boolean;
  }) => void;
}

export const OnboardingFlow: React.FC<OnboardingFlowProps> = ({
  stage,
  coverTheme,
  hasActiveSession,
  prefillEmail,
  prefillName,
  prefillAuthMethod,
  onCoverThemeChange,
  onStageChange,
  onReturnToJournal,
  onSignInAttempt,
  onCompleteOnboarding,
}) => {
  const theme = COVER_THEMES[coverTheme];

  // Sign-in state (Work email + 6-digit code)
  const [authMode, setAuthMode] = useState<'login' | 'create'>('login');
  const [authMethod, setAuthMethod] = useState<'microsoft' | 'okta' | 'otp' | 'google'>(
    prefillAuthMethod ?? 'otp'
  );
  const [email, setEmail] = useState(prefillEmail ?? '');
  const [emailError, setEmailError] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpDelivery, setOtpDelivery] = useState<'smtp' | 'dev_preview' | null>(null);
  const [previewOtp, setPreviewOtp] = useState('');
  const [otpNote, setOtpNote] = useState('');
  const [otpBusy, setOtpBusy] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [otpError, setOtpError] = useState('');
  const [accountNotFound, setAccountNotFound] = useState(false);

  // Role & Consent state
  const [selectedRole, setSelectedRole] = useState<ManagerRole>('Brand Manager');
  const [consentVoice, setConsentVoice] = useState(true);
  const [consentInternal, setConsentInternal] = useState(true);
  const [consentDpdp, setConsentDpdp] = useState(true);

  // Profile state (uses Google prefill if present, otherwise Priya's demo defaults)
  const [fullName, setFullName] = useState(prefillName || DEMO_PROFILE.name);
  const [company, setCompany] = useState(DEMO_PROFILE.company);
  const [division, setDivision] = useState(DEMO_PROFILE.division);
  const [reportingManager, setReportingManager] = useState(DEMO_PROFILE.reportingManager);
  const [baseLocation, setBaseLocation] = useState(DEMO_PROFILE.baseLocation);

  // Multi-brand state (up to 6 brands)
  const [brands, setBrands] = useState<BrandConfig[]>(DEMO_BRANDS);
  const [sharedCycle, setSharedCycle] = useState('Cycle 1 · Jan–Mar 2027');
  const [activeTargetBrandId, setActiveTargetBrandId] = useState<string>(DEMO_BRANDS[0].id);
  const [newCompetitor, setNewCompetitor] = useState('');
  const [teamContacts, setTeamContacts] = useState<TeamContacts>(DEFAULT_TEAM_CONTACTS);
  const [loadSampleDay, setLoadSampleDay] = useState(false);

  const isBlockedRole = selectedRole === 'Field Rep' || selectedRole === 'MSL';

  const handleSendOtp = async (e?: React.FormEvent, overrideEmail?: string) => {
    e?.preventDefault();
    setEmailError('');
    setOtpError('');
    setAccountNotFound(false);
    const trimmed = (overrideEmail ?? email).trim().toLowerCase();
    const parts = trimmed.split('@');
    if (parts.length !== 2 || !parts[0] || !parts[1].includes('.')) {
      setEmailError('Enter a valid work email address.');
      return;
    }
    if (PERSONAL_DOMAINS.includes(parts[1])) {
      setEmailError('Personal email IDs are not accepted. Use your pharma work email.');
      return;
    }
    setOtpBusy(true);
    try {
      const res = await fetch('/api/auth/send-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: trimmed }),
      });
      const data = await res.json();
      if (!res.ok) {
        const msg = data?.error || 'Could not send verification code.';
        if (otpSent) setOtpError(msg);
        else setEmailError(msg);
        return;
      }
      setEmail(trimmed);
      setAuthMethod('otp');
      setOtpDelivery(data.delivery === 'smtp' ? 'smtp' : 'dev_preview');
      setPreviewOtp(typeof data.devCode === 'string' ? data.devCode : '');
      setOtpNote(typeof data.note === 'string' ? data.note : '');
      setOtpCode('');
      setOtpSent(true);
    } catch {
      const msg = 'Network error while requesting verification code. Please try again.';
      if (otpSent) setOtpError(msg);
      else setEmailError(msg);
    } finally {
      setOtpBusy(false);
    }
  };

  const handleVerifyOtp = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setOtpError('');
    const cleaned = otpCode.trim();
    if (!/^\d{6}$/.test(cleaned)) {
      setOtpError('Enter the 6-digit verification code.');
      return;
    }
    setOtpBusy(true);
    try {
      const res = await fetch('/api/auth/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, code: cleaned }),
      });
      const data = await res.json();
      if (!res.ok || !data?.verified) {
        setOtpError(data?.error || 'Incorrect 6-digit code. Please check and try again.');
        return;
      }
      if (onSignInAttempt(email, 'otp')) return;
      if (authMode === 'create') {
        onStageChange('role_consent');
        return;
      }
      setAccountNotFound(true);
    } catch {
      setOtpError('Network error while verifying code. Please try again.');
    } finally {
      setOtpBusy(false);
    }
  };

  const handleResetLogin = () => {
    setOtpSent(false);
    setOtpDelivery(null);
    setPreviewOtp('');
    setOtpNote('');
    setOtpCode('');
    setOtpError('');
    setEmailError('');
    setAccountNotFound(false);
  };

  const handleSwitchAuthMode = (mode: 'login' | 'create') => {
    setAuthMode(mode);
    setOtpSent(false);
    setOtpDelivery(null);
    setPreviewOtp('');
    setOtpNote('');
    setOtpCode('');
    setOtpError('');
    setEmailError('');
    setAccountNotFound(false);
  };

  const handleAddBrand = () => {
    if (brands.length >= 6) return;
    const id = `brand-${Date.now()}`;
    setBrands((prev) => [
      ...prev,
      {
        id,
        name: '',
        skus: '',
        molecule: '',
        therapyArea: '',
        cycle: sharedCycle,
        lifecycleStage: 'Growth',
        zones: 'All India',
        isPrimary: prev.length === 0,
        salesTargetCr: 5.0,
        marketShareTargetPct: 6.0,
        rxTargetPerMonth: 8000,
        dataSource: 'IQVIA',
        competitors: [],
      },
    ]);
  };

  const updateBrand = (id: string, patch: Partial<BrandConfig>) => {
    setBrands((prev) => prev.map((b) => (b.id === id ? { ...b, ...patch } : b)));
  };

  const setPrimaryBrand = (id: string) => {
    setBrands((prev) => prev.map((b) => ({ ...b, isPrimary: b.id === id })));
  };

  const removeBrand = (id: string) => {
    if (brands.length <= 1) return;
    setBrands((prev) => {
      const next = prev.filter((b) => b.id !== id);
      if (!next.some((b) => b.isPrimary) && next[0]) next[0].isPrimary = true;
      return next;
    });
  };

  const activeBrand = brands.find((b) => b.id === activeTargetBrandId) ?? brands[0];

  const handleAddCompetitor = () => {
    const val = newCompetitor.trim();
    if (!val || !activeBrand) return;
    if (activeBrand.competitors.some((c) => c.toLowerCase() === val.toLowerCase())) return;
    updateBrand(activeBrand.id, { competitors: [...activeBrand.competitors, val] });
    setNewCompetitor('');
  };

  const finishSetup = () => {
    const cleanedBrands = brands
      .filter((b) => b.name.trim())
      .map((b) => ({ ...b, cycle: b.cycle || sharedCycle }));
    const finalBrands = cleanedBrands.length > 0 ? cleanedBrands : DEMO_BRANDS;

    onCompleteOnboarding({
      profile: {
        name: fullName.trim() || 'Priya Sharma',
        email: email.trim() || 'priya.sharma@zenpharma.in',
        role: isBlockedRole ? 'Brand Manager' : selectedRole,
        company: company.trim() || 'Zen Pharma Ltd',
        division: division.trim() || 'Metabolics & Cardio',
        reportingManager: reportingManager.trim(),
        baseLocation: baseLocation.trim(),
        authMethod,
        fastUnlockEnabled: true,
        dpdpConsentedAt: new Date().toISOString(),
      },
      brands: finalBrands,
      teamContacts,
      loadSampleDay,
    });
  };

  // Screen 01: Simplified Work-Email + 6-Digit Code Login Cover
  if (stage === 'splash' || stage === 'signin') {
    return (
      <div
        className="min-h-screen w-full leather-surface flex flex-col justify-between p-6 lg:p-12 text-[#F5EFE2] transition-colors duration-300"
        style={{
          backgroundColor: theme.bg,
          backgroundImage: `radial-gradient(circle at 30% 20%, rgba(241,236,224,0.09), transparent 52%), radial-gradient(circle at 80% 80%, ${theme.bgDeep}, transparent 60%)`,
        }}
      >
        {/* Minimal top bar */}
        <div className="flex items-center justify-between max-w-6xl w-full mx-auto">
          {hasActiveSession && stage === 'splash' ? (
            <button
              onClick={onReturnToJournal}
              className="inline-flex items-center gap-1.5 text-xs text-[#F1ECE0]/90 hover:text-[#F1ECE0] cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to journal
            </button>
          ) : (
            <div className="text-[11px] tracking-[0.22em] text-[#F1ECE0]/80 font-medium">
              KODE
            </div>
          )}
          <div className="flex items-center gap-2" role="group" aria-label="Journal cover color">
            {(Object.keys(COVER_THEMES) as CoverThemeId[]).map((id) => (
              <button
                key={id}
                onClick={() => onCoverThemeChange(id)}
                title={COVER_THEMES[id].name}
                aria-label={`Select ${COVER_THEMES[id].name} cover`}
                className={`w-5 h-5 rounded-full border transition-transform cursor-pointer ${
                  coverTheme === id ? 'scale-110 border-[#F1ECE0]' : 'border-white/25 hover:scale-105'
                }`}
                style={{ backgroundColor: COVER_THEMES[id].swatch }}
              />
            ))}
          </div>
        </div>

        {/* Center Leather Cover Login Card */}
        <div className="flex-1 flex flex-col items-center justify-center py-8 max-w-md mx-auto w-full">
          <div className="w-full rounded-2xl cover-stitch px-7 py-9 sm:px-9 sm:py-11 flex flex-col items-center">
            <KodeEmblem size={76} className="mb-4" />
            <h1 className="font-display text-4xl font-semibold tracking-[0.22em] pl-[0.22em] gold-emboss leading-none">
              KODE
            </h1>
            <p className="mt-2 text-[11px] tracking-[0.2em] text-[#F1ECE0]/80">
              BRAND MANAGER DAY JOURNAL
            </p>

            <div className="w-14 h-px bg-[#F1ECE0]/35 my-6" />

            {accountNotFound ? (
              <div className="w-full space-y-4 text-center">
                <div className="space-y-1.5">
                  <h2 className="text-lg font-semibold text-white">No account found</h2>
                  <p className="text-xs text-[#C9D3E0] leading-relaxed">
                    No brand manager account exists yet for{' '}
                    <span className="text-[#F1ECE0] font-medium">{email}</span>. Create an account
                    to get started.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setAccountNotFound(false);
                    onStageChange('role_consent');
                  }}
                  className="w-full h-12 rounded-xl font-semibold text-sm text-[#0C1A30] cursor-pointer transition-transform active:scale-[0.98]"
                  style={{ background: 'linear-gradient(180deg, #FCF9F2 0%, #E5DDD0 100%)' }}
                >
                  Create account
                </button>
                <button
                  type="button"
                  onClick={handleResetLogin}
                  className="w-full text-xs text-[#F1ECE0]/85 hover:text-[#F1ECE0] cursor-pointer py-1"
                >
                  Use another work email
                </button>
              </div>
            ) : !otpSent ? (
              <form onSubmit={handleSendOtp} className="w-full space-y-3.5">
                <div className="text-center mb-1 space-y-1">
                  <h2 className="text-base font-semibold text-white">
                    {authMode === 'create' ? 'Create your account' : 'Login with your work email'}
                  </h2>
                  {authMode === 'create' && (
                    <p className="text-xs text-[#C9D3E0]">
                      Verify your pharma work email to get started
                    </p>
                  )}
                </div>
                <div>
                  <label htmlFor="work-email" className="sr-only">
                    Work email address
                  </label>
                  <input
                    id="work-email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      setEmailError('');
                    }}
                    placeholder={authMode === 'create' ? 'you@company.in' : DEMO_PROFILE.email}
                    className="w-full h-12 rounded-xl bg-[#081224]/75 border border-white/15 px-4 text-sm text-white placeholder:text-[#7D8EA7] focus:outline-none focus:border-[#F1ECE0]"
                  />
                  {emailError && (
                    <p className="mt-2 text-xs text-[#F1ECE0]" role="alert">
                      {emailError}
                    </p>
                  )}
                </div>
                <button
                  type="submit"
                  disabled={otpBusy}
                  className="w-full h-12 rounded-xl font-semibold text-sm text-[#0C1A30] cursor-pointer transition-transform active:scale-[0.98] disabled:opacity-60"
                  style={{ background: 'linear-gradient(180deg, #FCF9F2 0%, #E5DDD0 100%)' }}
                >
                  {otpBusy
                    ? 'Sending code…'
                    : authMode === 'create'
                      ? 'Verify email & create account'
                      : 'Send 6-digit code'}
                </button>
                <div className="text-center space-y-1">
                  <p className="text-[11px] text-[#9AA8BE]">
                    No personal email IDs accepted
                  </p>
                  {authMode === 'login' && (
                    <p className="text-[11px] text-[#9AA8BE]">
                      Demo login:{' '}
                      <button
                        type="button"
                        onClick={() => {
                          setEmail(DEMO_PROFILE.email);
                          setEmailError('');
                        }}
                        className="text-[#F1ECE0] hover:underline cursor-pointer"
                      >
                        {DEMO_PROFILE.email}
                      </button>
                    </p>
                  )}
                </div>

                <div className="pt-3 border-t border-white/10 text-center">
                  {authMode === 'login' ? (
                    <button
                      type="button"
                      onClick={() => handleSwitchAuthMode('create')}
                      className="text-xs text-[#C9D3E0] hover:text-white cursor-pointer"
                    >
                      New to KODE?{' '}
                      <span className="text-[#F1ECE0] font-semibold underline underline-offset-4">
                        Create account
                      </span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleSwitchAuthMode('login')}
                      className="text-xs text-[#C9D3E0] hover:text-white cursor-pointer"
                    >
                      Already have an account?{' '}
                      <span className="text-[#F1ECE0] font-semibold underline underline-offset-4">
                        Sign in
                      </span>
                    </button>
                  )}
                </div>
              </form>
            ) : (
              <form onSubmit={handleVerifyOtp} className="w-full space-y-3.5">
                <div className="text-center space-y-1">
                  <h2 className="text-base font-semibold text-white">Enter 6-digit code</h2>
                  <p className="text-xs text-[#C9D3E0]">
                    {otpDelivery === 'smtp' ? 'Emailed to ' : 'Preview mode for '}
                    <span className="text-[#F1ECE0]">{email}</span>
                  </p>
                  {otpDelivery === 'dev_preview' && previewOtp && (
                    <div className="mt-2 rounded-lg bg-white/8 border border-[#F1ECE0]/35 px-3 py-2 text-[11px] text-[#C9D3E0] space-y-1">
                      <div>
                        Preview code:{' '}
                        <span className="font-mono text-sm font-semibold text-[#F1ECE0] tracking-widest">
                          {previewOtp}
                        </span>
                      </div>
                      {otpNote && <p className="text-[10px] text-[#9AA8BE] leading-snug">{otpNote}</p>}
                    </div>
                  )}
                </div>
                <div>
                  <label htmlFor="otp-code" className="sr-only">
                    6-digit verification code
                  </label>
                  <input
                    id="otp-code"
                    type="text"
                    inputMode="numeric"
                    autoFocus
                    maxLength={6}
                    value={otpCode}
                    onChange={(e) => {
                      setOtpCode(e.target.value.replace(/\D/g, ''));
                      setOtpError('');
                    }}
                    placeholder="000000"
                    className="w-full h-12 rounded-xl bg-[#081224]/75 border border-[#F1ECE0]/45 px-4 text-center font-mono text-xl tracking-[0.42em] text-white placeholder:text-[#4E5E75] focus:outline-none focus:border-[#F1ECE0]"
                  />
                  {otpError && (
                    <p className="mt-2 text-xs text-[#F1ECE0] text-center" role="alert">
                      {otpError}
                    </p>
                  )}
                </div>
                <button
                  type="submit"
                  disabled={otpBusy}
                  className="w-full h-12 rounded-xl font-semibold text-sm text-[#0C1A30] cursor-pointer transition-transform active:scale-[0.98] disabled:opacity-60"
                  style={{ background: 'linear-gradient(180deg, #FCF9F2 0%, #E5DDD0 100%)' }}
                >
                  {otpBusy ? 'Verifying…' : 'Verify & continue'}
                </button>
                <div className="flex items-center justify-between text-xs pt-0.5">
                  <button
                    type="button"
                    onClick={handleResetLogin}
                    className="text-[#C9D3E0] hover:text-white cursor-pointer"
                  >
                    Change email
                  </button>
                  <button
                    type="button"
                    disabled={otpBusy}
                    onClick={() => void handleSendOtp(undefined, email)}
                    className="text-[#F1ECE0]/90 hover:text-[#F1ECE0] cursor-pointer disabled:opacity-50"
                  >
                    Resend code
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>

        <div className="flex items-center justify-center gap-2 text-xs text-[#91A1B8]">
          <Lock className="w-3.5 h-3.5 text-[#F1ECE0]" />
          <span>For pharmaceutical brand managers only</span>
        </div>
      </div>
    );
  }

  // Screens 03–08: Split Leather Spine (Desktop) + Ivory Parchment Journal Form
  const stepIndex =
    stage === 'role_consent'
      ? 0
      : stage === 'setup_profile'
        ? 1
        : stage === 'setup_brands'
          ? 2
          : stage === 'setup_team'
            ? 3
            : stage === 'setup_targets'
              ? 4
              : 5;
  const stepLabels = ['Role & consent', 'Profile', 'Brands', 'Team', 'Targets', 'Cycle budget'];

  const backMap: Record<typeof stage, ScreenStage> = {
    role_consent: 'signin',
    setup_profile: 'role_consent',
    setup_brands: 'setup_profile',
    setup_team: 'setup_brands',
    setup_targets: 'setup_team',
    setup_budget: 'setup_targets',
  };

  return (
    <div className="min-h-screen w-full flex flex-col lg:flex-row bg-[#FAF7F1] text-[#102038]">
      {/* Desktop Navy Leather Left Rail */}
      <aside
        className="hidden lg:flex lg:w-[360px] xl:w-[400px] shrink-0 leather-surface flex-col justify-between p-10 text-[#F5EFE2]"
        style={{ backgroundColor: theme.bg }}
      >
        <div>
          <div className="flex items-center gap-3">
            <KodeEmblem size={44} />
            <div>
              <div className="font-display text-2xl tracking-[0.2em] gold-emboss font-semibold leading-none">
                KODE
              </div>
              <div className="text-[11px] text-[#B7C3D6] mt-1">Brand Manager Journal</div>
            </div>
          </div>

          <div className="mt-12 space-y-3">
            {stepLabels.map((label, idx) => {
              const active = idx === stepIndex;
              const done = idx < stepIndex;
              const stageByIdx: ScreenStage[] = [
                'role_consent',
                'setup_profile',
                'setup_brands',
                'setup_team',
                'setup_targets',
                'setup_budget',
              ];
              return (
                <button
                  key={label}
                  type="button"
                  disabled={!done}
                  onClick={() => done && onStageChange(stageByIdx[idx])}
                  className={`w-full flex items-center gap-3.5 text-left py-1 rounded-lg transition-colors ${
                    done ? 'cursor-pointer hover:bg-white/5' : 'cursor-default'
                  }`}
                >
                  <div
                    className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-semibold border transition-colors shrink-0 ${
                      done
                        ? 'bg-[#2C528C] border-[#2C528C] text-[#0C1A30]'
                        : active
                          ? 'border-[#F1ECE0] text-[#F1ECE0]'
                          : 'border-white/20 text-[#7F90A8]'
                    }`}
                  >
                    {done ? <Check className="w-3.5 h-3.5" /> : idx + 1}
                  </div>
                  <span
                    className={`text-sm ${
                      active ? 'text-white font-semibold' : done ? 'text-[#F1ECE0]/90 underline-offset-4 hover:underline' : 'text-[#7F90A8]'
                    }`}
                  >
                    {label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="border-t border-white/10 pt-5 text-xs text-[#9AA8BE] leading-relaxed">
          India DPDP Act 2023 ready. Audio is transcribed into structured KODE fields and stays inside your company workspace.
        </div>
      </aside>

      {/* Main Ivory Parchment Form */}
      <main className="flex-1 flex flex-col justify-between min-h-screen">
        <div className="w-full max-w-xl mx-auto px-5 sm:px-8 py-6 flex-1">
          {/* Compact Top Step Header */}
          <div className="flex items-center justify-between mb-6">
            <button
              onClick={() => onStageChange(backMap[stage])}
              className="inline-flex items-center gap-1.5 text-sm text-[#5A6678] hover:text-[#102038] min-h-[44px] cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              Back
            </button>
            <span className="text-xs font-medium text-[#5A6678]">
              {stage === 'role_consent' ? 'Access check' : `Step ${stepIndex} of 5`}
            </span>
          </div>

          {/* Mobile step progress bar */}
          <div className="lg:hidden grid grid-cols-6 gap-1.5 mb-7">
            {stepLabels.map((_, idx) => (
              <div
                key={idx}
                className={`h-1 rounded-full ${
                  idx <= stepIndex ? 'bg-[#2C528C]' : 'bg-[#E4DDD0]'
                }`}
              />
            ))}
          </div>

          {/* Screen 03: Role + Consent */}
          {stage === 'role_consent' && (
            <div className="space-y-7">
              <div>
                <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-[#102038]">
                  Confirm your role
                </h1>
                <p className="mt-1.5 text-sm text-[#5A6678]">
                  KODE is built exclusively for pharma brand marketing teams.
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                {ALLOWED_ROLES.map((role) => (
                  <button
                    key={role}
                    onClick={() => setSelectedRole(role)}
                    className={`px-3.5 py-2.5 rounded-xl text-sm font-medium border transition-colors cursor-pointer min-h-[44px] inline-flex items-center gap-1.5 ${
                      selectedRole === role
                        ? 'bg-[#0C1A30] text-white border-[#0C1A30]'
                        : 'bg-white text-[#102038] border-[#E4DDD0] hover:border-[#2C528C]'
                    }`}
                  >
                    {selectedRole === role && <Check className="w-3.5 h-3.5 text-[#F1ECE0]" />}
                    {role}
                  </button>
                ))}
                {(['Field Rep', 'MSL'] as const).map((blocked) => (
                  <button
                    key={blocked}
                    onClick={() => setSelectedRole(blocked)}
                    className={`px-3.5 py-2.5 rounded-xl text-sm font-medium border transition-colors cursor-pointer min-h-[44px] ${
                      selectedRole === blocked
                        ? 'bg-[#E3EAF4] text-[#0C1A30] border-[#8FA8C8]'
                        : 'bg-[#F2EDE3] text-[#5A6678] border-[#E4DDD0]'
                    }`}
                  >
                    {blocked}
                  </button>
                ))}
              </div>

              {isBlockedRole ? (
                <div className="rounded-xl border border-[#8FA8C8] bg-[#E3EAF4] p-4 text-sm text-[#081224]">
                  <p className="font-semibold">Access restricted to brand teams</p>
                  <p className="mt-1 text-xs leading-relaxed">
                    Field reps and MSLs aren&apos;t supported in KODE. Please select a brand marketing role above if you manage a brand portfolio, or ask your company admin.
                  </p>
                </div>
              ) : (
                <p className="text-xs text-[#5A6678]">
                  Field reps and MSLs: KODE isn&apos;t available for your role yet.
                </p>
              )}

              <div className="pt-2 border-t border-[#E4DDD0] space-y-3">
                <h2 className="text-sm font-semibold text-[#102038]">Your data, your company</h2>
                {[
                  {
                    checked: consentVoice,
                    toggle: () => setConsentVoice((v) => !v),
                    title: 'Voice recording',
                    desc: 'Audio is transcribed into KODE fields, then deleted after 7 days.',
                  },
                  {
                    checked: consentInternal,
                    toggle: () => setConsentInternal((v) => !v),
                    title: `Stays inside ${company || 'your company'}`,
                    desc: 'Entries are never shared outside your organization or sent to external WhatsApp/email.',
                  },
                  {
                    checked: consentDpdp,
                    toggle: () => setConsentDpdp((v) => !v),
                    title: 'DPDP Act 2023 consent',
                    desc: 'You can export or delete your journal entries anytime.',
                  },
                ].map((item) => (
                  <button
                    key={item.title}
                    onClick={item.toggle}
                    className="w-full text-left flex items-start gap-3 p-3.5 rounded-xl bg-white border border-[#E4DDD0] hover:border-[#2C528C]/70 transition-colors cursor-pointer"
                  >
                    <div
                      className={`mt-0.5 w-5 h-5 rounded-md flex items-center justify-center shrink-0 border ${
                        item.checked
                          ? 'bg-[#143A6B] border-[#143A6B] text-white'
                          : 'border-[#C9C1B2] bg-white'
                      }`}
                    >
                      {item.checked && <Check className="w-3.5 h-3.5" />}
                    </div>
                    <div>
                      <div className="text-sm font-semibold text-[#102038]">{item.title}</div>
                      <div className="text-xs text-[#5A6678] mt-0.5">{item.desc}</div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Screen 04: Setup 1 · Profile */}
          {stage === 'setup_profile' && (
            <div className="space-y-6">
              <div>
                <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-[#102038]">
                  About you
                </h1>
                <p className="mt-1 text-sm text-[#5A6678]">Takes under a minute.</p>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-[#5A6678] mb-1.5">Full name *</label>
                  <input
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full h-12 rounded-xl bg-white border border-[#E4DDD0] px-4 text-sm focus:outline-none focus:border-[#2C528C]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5A6678] mb-1.5">Role *</label>
                  <div className="w-full h-12 rounded-xl bg-[#F2EDE3] border border-[#E4DDD0] px-4 text-sm flex items-center font-medium text-[#102038]">
                    {selectedRole}
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5A6678] mb-1.5">Company *</label>
                  <input
                    value={company}
                    onChange={(e) => setCompany(e.target.value)}
                    className="w-full h-12 rounded-xl bg-white border border-[#E4DDD0] px-4 text-sm focus:outline-none focus:border-[#2C528C]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5A6678] mb-1.5">Division *</label>
                  <input
                    value={division}
                    onChange={(e) => setDivision(e.target.value)}
                    placeholder="e.g. Diabetes, Cardio"
                    className="w-full h-12 rounded-xl bg-white border border-[#E4DDD0] px-4 text-sm focus:outline-none focus:border-[#2C528C]"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[#5A6678] mb-1.5">
                      Reporting manager (optional)
                    </label>
                    <input
                      value={reportingManager}
                      onChange={(e) => setReportingManager(e.target.value)}
                      placeholder="e.g. Karthik Rao"
                      className="w-full h-12 rounded-xl bg-white border border-[#E4DDD0] px-4 text-sm focus:outline-none focus:border-[#2C528C]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#5A6678] mb-1.5">
                      Base location (optional)
                    </label>
                    <input
                      value={baseLocation}
                      onChange={(e) => setBaseLocation(e.target.value)}
                      placeholder="e.g. Mumbai HO"
                      className="w-full h-12 rounded-xl bg-white border border-[#E4DDD0] px-4 text-sm focus:outline-none focus:border-[#2C528C]"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Screen 05: Setup 2 · Brands */}
          {stage === 'setup_brands' && (
            <div className="space-y-5">
              <div>
                <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-[#102038]">
                  Your brands
                </h1>
                <p className="mt-1 text-sm text-[#5A6678]">
                  Add up to 6 brands you handle. You can update them anytime.
                </p>
              </div>

              <div className="space-y-3.5">
                {brands.map((brand) => (
                  <div
                    key={brand.id}
                    className={`rounded-xl bg-white border p-4 space-y-3 transition-colors ${
                      brand.isPrimary ? 'border-[#2C528C]' : 'border-[#E4DDD0]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <input
                        value={brand.name}
                        onChange={(e) => updateBrand(brand.id, { name: e.target.value })}
                        placeholder="Brand name (e.g. Glucora XR)"
                        className="text-base font-semibold text-[#102038] bg-transparent border-b border-transparent focus:border-[#2C528C] focus:outline-none flex-1 min-w-0"
                      />
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          onClick={() => setPrimaryBrand(brand.id)}
                          className={`text-xs font-medium px-2.5 py-1 rounded-lg cursor-pointer transition-colors whitespace-nowrap ${
                            brand.isPrimary
                              ? 'bg-[#E9EFF8] text-[#1E4072]'
                              : 'text-[#5A6678] hover:text-[#102038]'
                          }`}
                        >
                          {brand.isPrimary ? 'Primary' : 'Set primary'}
                        </button>
                        {brands.length > 1 && (
                          <button
                            onClick={() => removeBrand(brand.id)}
                            aria-label="Remove brand"
                            className="p-1.5 text-[#5A6678] hover:text-[#0C1A30] cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        value={brand.molecule}
                        onChange={(e) => updateBrand(brand.id, { molecule: e.target.value })}
                        placeholder="Molecule (e.g. Metformin ER)"
                        className="h-10 rounded-lg bg-[#FAF7F1] border border-[#E4DDD0] px-3 text-xs focus:outline-none focus:border-[#2C528C]"
                      />
                      <input
                        value={brand.therapyArea}
                        onChange={(e) => updateBrand(brand.id, { therapyArea: e.target.value })}
                        placeholder="Therapy area (e.g. Diabetes)"
                        className="h-10 rounded-lg bg-[#FAF7F1] border border-[#E4DDD0] px-3 text-xs focus:outline-none focus:border-[#2C528C]"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        value={brand.skus}
                        onChange={(e) => updateBrand(brand.id, { skus: e.target.value })}
                        placeholder="SKUs / strengths (e.g. 500 mg · 1000 mg)"
                        className="h-10 rounded-lg bg-[#FAF7F1] border border-[#E4DDD0] px-3 text-xs focus:outline-none focus:border-[#2C528C]"
                      />
                      <select
                        value={brand.lifecycleStage}
                        onChange={(e) =>
                          updateBrand(brand.id, {
                            lifecycleStage: e.target.value as BrandConfig['lifecycleStage'],
                          })
                        }
                        className="h-10 rounded-lg bg-[#FAF7F1] border border-[#E4DDD0] px-3 text-xs focus:outline-none focus:border-[#2C528C]"
                      >
                        <option value="Launch">Launch stage</option>
                        <option value="Growth">Growth stage</option>
                        <option value="Mature">Mature stage</option>
                      </select>
                    </div>
                  </div>
                ))}
              </div>

              {brands.length < 6 && (
                <button
                  onClick={handleAddBrand}
                  className="w-full h-11 rounded-xl border border-dashed border-[#2C528C] text-sm font-medium text-[#1E4072] hover:bg-[#E9EFF8]/60 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Add another brand ({brands.length}/6)
                </button>
              )}

              <div className="pt-2 border-t border-[#E4DDD0]">
                <label className="block text-xs font-medium text-[#5A6678] mb-1.5">
                  Current cycle (shared across brands)
                </label>
                <input
                  value={sharedCycle}
                  onChange={(e) => setSharedCycle(e.target.value)}
                  className="w-full h-11 rounded-xl bg-white border border-[#E4DDD0] px-4 text-sm focus:outline-none focus:border-[#2C528C]"
                />
              </div>
            </div>
          )}

          {/* Screen 06: Setup 3 · Targets & Market */}
          {stage === 'setup_targets' && activeBrand && (
            <div className="space-y-5">
              <div>
                <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-[#102038]">
                  Targets & market
                </h1>
                <p className="mt-1 text-sm text-[#5A6678]">
                  Set per brand. This powers your K card on the Day Page.
                </p>
              </div>

              {/* Per-brand tabs */}
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                {brands.map((b) => (
                  <button
                    key={b.id}
                    onClick={() => setActiveTargetBrandId(b.id)}
                    className={`px-3.5 py-2 rounded-xl text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      activeBrand.id === b.id
                        ? 'bg-[#0C1A30] text-white'
                        : 'bg-[#F2EDE3] text-[#5A6678] hover:text-[#102038]'
                    }`}
                  >
                    {b.name || 'Untitled brand'}
                  </button>
                ))}
              </div>

              <div className="rounded-xl bg-white border border-[#E4DDD0] p-5 space-y-4">
                <div>
                  <label className="block text-xs font-medium text-[#5A6678] mb-1">
                    Cycle sales target (₹ Cr) *
                  </label>
                  <div className="flex items-baseline gap-3">
                    <input
                      type="number"
                      step="0.1"
                      value={activeBrand.salesTargetCr}
                      onChange={(e) =>
                        updateBrand(activeBrand.id, { salesTargetCr: Number(e.target.value) || 0 })
                      }
                      className="w-32 h-11 rounded-lg bg-[#FAF7F1] border border-[#E4DDD0] px-3 text-base font-semibold font-mono tabular-nums focus:outline-none focus:border-[#2C528C]"
                    />
                    <span className="text-xs text-[#5A6678] tabular-nums">
                      ≈ ₹{(activeBrand.salesTargetCr / 3).toFixed(2)} Cr / month
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[#5A6678] mb-1">
                      Market share target (%)
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      value={activeBrand.marketShareTargetPct}
                      onChange={(e) =>
                        updateBrand(activeBrand.id, {
                          marketShareTargetPct: Number(e.target.value) || 0,
                        })
                      }
                      className="w-full h-11 rounded-lg bg-[#FAF7F1] border border-[#E4DDD0] px-3 text-sm font-mono tabular-nums focus:outline-none focus:border-[#2C528C]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#5A6678] mb-1">
                      Rx target / month
                    </label>
                    <input
                      type="number"
                      step="100"
                      value={activeBrand.rxTargetPerMonth}
                      onChange={(e) =>
                        updateBrand(activeBrand.id, {
                          rxTargetPerMonth: Number(e.target.value) || 0,
                        })
                      }
                      className="w-full h-11 rounded-lg bg-[#FAF7F1] border border-[#E4DDD0] px-3 text-sm font-mono tabular-nums focus:outline-none focus:border-[#2C528C]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#5A6678] mb-1">
                    Data source
                  </label>
                  <select
                    value={activeBrand.dataSource}
                    onChange={(e) =>
                      updateBrand(activeBrand.id, {
                        dataSource: e.target.value as BrandConfig['dataSource'],
                      })
                    }
                    className="w-full h-11 rounded-lg bg-[#FAF7F1] border border-[#E4DDD0] px-3 text-sm focus:outline-none focus:border-[#2C528C]"
                  >
                    <option value="IQVIA">IQVIA · Company sales MIS</option>
                    <option value="AWACS">AWACS</option>
                    <option value="Company sales MIS">Company sales MIS</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#5A6678] mb-1.5">
                    Competitor brands
                  </label>
                  <div className="flex flex-wrap gap-2 mb-2">
                    {activeBrand.competitors.map((c) => (
                      <span
                        key={c}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#F2EDE3] text-xs font-medium text-[#102038]"
                      >
                        {c}
                        <button
                          onClick={() =>
                            updateBrand(activeBrand.id, {
                              competitors: activeBrand.competitors.filter((item) => item !== c),
                            })
                          }
                          aria-label={`Remove ${c}`}
                          className="text-[#5A6678] hover:text-[#0C1A30] cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                  <div className="flex gap-2">
                    <input
                      value={newCompetitor}
                      onChange={(e) => setNewCompetitor(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && handleAddCompetitor()}
                      placeholder="Add competitor brand"
                      className="flex-1 h-10 rounded-lg bg-[#FAF7F1] border border-[#E4DDD0] px-3 text-xs focus:outline-none focus:border-[#2C528C]"
                    />
                    <button
                      onClick={handleAddCompetitor}
                      className="px-3.5 h-10 rounded-lg bg-[#0C1A30] text-white text-xs font-medium cursor-pointer"
                    >
                      Add
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Setup 4 · Cycle Budget (Dedicated Screen) */}
          {stage === 'setup_budget' && (
            <div className="space-y-6">
              <div>
                <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-[#102038]">
                  Cycle budget
                </h1>
                <p className="mt-1.5 text-sm text-[#5A6678]">
                  Set your approved promotional budget for {sharedCycle}. Daily voice entries track &ldquo;Budget committed&rdquo; against this cap.
                </p>
              </div>

              <div className="rounded-2xl bg-white border border-[#E4DDD0] p-6 space-y-5">
                <div>
                  <label
                    htmlFor="setup-cycle-budget"
                    className="block text-xs font-medium text-[#5A6678] mb-2"
                  >
                    Approved cycle budget (₹)
                  </label>
                  <div className="flex items-center h-14 rounded-xl bg-[#FAF7F1] border border-[#E4DDD0] focus-within:border-[#2C528C] px-4 gap-2">
                    <span className="text-lg font-mono font-semibold text-[#5A6678]">₹</span>
                    <input
                      id="setup-cycle-budget"
                      type="number"
                      min="0"
                      step="100000"
                      value={teamContacts.approvedCycleBudgetInr || ''}
                      onChange={(e) =>
                        setTeamContacts((t) => ({
                          ...t,
                          approvedCycleBudgetInr: Math.max(0, Number(e.target.value) || 0),
                        }))
                      }
                      placeholder="4500000"
                      className="flex-1 bg-transparent text-xl font-semibold font-mono tabular-nums text-[#102038] focus:outline-none"
                    />
                  </div>
                  <div className="mt-2 flex items-center justify-between text-xs text-[#5A6678] tabular-nums">
                    <span>{formatInr(teamContacts.approvedCycleBudgetInr)} total cycle</span>
                    <span>
                      ≈ {formatInr(Math.round((teamContacts.approvedCycleBudgetInr || 0) / 3))} / month
                    </span>
                  </div>
                </div>

                <div className="space-y-2 pt-2 border-t border-[#EFEAE0]">
                  <div className="text-[11px] font-medium text-[#5A6678]">Quick presets</div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {[
                      { label: '₹25L', value: 2500000 },
                      { label: '₹45L', value: 4500000 },
                      { label: '₹75L', value: 7500000 },
                      { label: '₹1 Cr', value: 10000000 },
                    ].map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() =>
                          setTeamContacts((t) => ({ ...t, approvedCycleBudgetInr: preset.value }))
                        }
                        className={`h-10 rounded-xl text-xs font-semibold font-mono tabular-nums border transition-colors cursor-pointer ${
                          teamContacts.approvedCycleBudgetInr === preset.value
                            ? 'bg-[#0C1A30] text-[#F1ECE0] border-[#0C1A30]'
                            : 'bg-[#FAF7F1] text-[#102038] border-[#E4DDD0] hover:border-[#2C528C]'
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="rounded-xl bg-[#F1F5FB] border border-[#C7D5E8] p-3.5 text-xs text-[#5A6678] leading-relaxed">
                  Shared across your {brands.filter((b) => b.name.trim()).length || brands.length}{' '}
                  brand(s). You can update this anytime as revised allocations come from Finance.
                </div>

                <label className="flex items-center gap-2.5 text-xs text-[#5A6678] cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={loadSampleDay}
                    onChange={(e) => setLoadSampleDay(e.target.checked)}
                    className="rounded border-[#C9C1B2] accent-[#2C528C]"
                  />
                  Include sample entries for Mon–Tue so I can test Reports & Search right away
                </label>
              </div>
            </div>
          )}

          {/* Setup 5 · Your Team (Dedicated Screen) */}
          {stage === 'setup_team' && (
            <div className="space-y-6">
              <div>
                <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-[#102038]">
                  Your team
                </h1>
                <p className="mt-1.5 text-sm text-[#5A6678]">
                  Optional — feeds the O and E cards so voice entries pick the right owner automatically.
                </p>
              </div>

              <div className="rounded-2xl bg-white border border-[#E4DDD0] p-5 sm:p-6 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[#5A6678] mb-1.5">
                      Medical advisor
                    </label>
                    <input
                      value={teamContacts.medicalAdvisor}
                      onChange={(e) =>
                        setTeamContacts((t) => ({ ...t, medicalAdvisor: e.target.value }))
                      }
                      placeholder="e.g. Dr. Ananya Menon"
                      className="w-full h-11 rounded-xl bg-[#FAF7F1] border border-[#E4DDD0] px-3.5 text-sm focus:outline-none focus:border-[#2C528C]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#5A6678] mb-1.5">
                      Regulatory contact
                    </label>
                    <input
                      value={teamContacts.regulatoryContact}
                      onChange={(e) =>
                        setTeamContacts((t) => ({ ...t, regulatoryContact: e.target.value }))
                      }
                      placeholder="e.g. Rohan Kulkarni"
                      className="w-full h-11 rounded-xl bg-[#FAF7F1] border border-[#E4DDD0] px-3.5 text-sm focus:outline-none focus:border-[#2C528C]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#5A6678] mb-1.5">
                      Supply / demand planner
                    </label>
                    <input
                      value={teamContacts.supplyPlanner}
                      onChange={(e) =>
                        setTeamContacts((t) => ({ ...t, supplyPlanner: e.target.value }))
                      }
                      placeholder="e.g. Vikram Nair"
                      className="w-full h-11 rounded-xl bg-[#FAF7F1] border border-[#E4DDD0] px-3.5 text-sm focus:outline-none focus:border-[#2C528C]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#5A6678] mb-1.5">
                      Sales head / zonal manager
                    </label>
                    <input
                      value={teamContacts.salesHead}
                      onChange={(e) =>
                        setTeamContacts((t) => ({ ...t, salesHead: e.target.value }))
                      }
                      placeholder="e.g. Sandeep Deshmukh"
                      className="w-full h-11 rounded-xl bg-[#FAF7F1] border border-[#E4DDD0] px-3.5 text-sm focus:outline-none focus:border-[#2C528C]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#5A6678] mb-1.5">
                      Finance partner
                    </label>
                    <input
                      value={teamContacts.financePartner}
                      onChange={(e) =>
                        setTeamContacts((t) => ({ ...t, financePartner: e.target.value }))
                      }
                      placeholder="e.g. Meera Iyer"
                      className="w-full h-11 rounded-xl bg-[#FAF7F1] border border-[#E4DDD0] px-3.5 text-sm focus:outline-none focus:border-[#2C528C]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#5A6678] mb-1.5">
                      Creative / digital agency
                    </label>
                    <input
                      value={teamContacts.agencyName}
                      onChange={(e) =>
                        setTeamContacts((t) => ({ ...t, agencyName: e.target.value }))
                      }
                      placeholder="e.g. Ogilvy Health"
                      className="w-full h-11 rounded-xl bg-[#FAF7F1] border border-[#E4DDD0] px-3.5 text-sm focus:outline-none focus:border-[#2C528C]"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Sticky bottom primary action bar */}
        <div className="sticky bottom-0 bg-[#FAF7F1]/95 backdrop-blur-sm border-t border-[#E4DDD0] px-5 sm:px-8 py-4 pb-safe">
          <div className="max-w-xl mx-auto flex gap-2.5">
            <button
              type="button"
              onClick={() => onStageChange(backMap[stage])}
              className="px-4 h-12 rounded-xl border border-[#E4DDD0] bg-white text-sm font-medium text-[#102038] hover:border-[#2C528C] inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              Back
            </button>
            {stage === 'role_consent' && (
              <button
                disabled={isBlockedRole || !consentVoice || !consentInternal || !consentDpdp}
                onClick={() => onStageChange('setup_profile')}
                className="flex-1 h-12 rounded-xl font-semibold text-sm text-[#0C1A30] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer transition-transform active:scale-[0.98]"
                style={{ background: 'linear-gradient(180deg, #FCF9F2 0%, #E5DDD0 100%)' }}
              >
                Agree and continue
              </button>
            )}
            {stage === 'setup_profile' && (
              <button
                disabled={!fullName.trim() || !company.trim() || !division.trim()}
                onClick={() => onStageChange('setup_brands')}
                className="flex-1 h-12 rounded-xl font-semibold text-sm text-[#0C1A30] disabled:opacity-45 cursor-pointer"
                style={{ background: 'linear-gradient(180deg, #FCF9F2 0%, #E5DDD0 100%)' }}
              >
                Continue
              </button>
            )}
            {stage === 'setup_brands' && (
              <button
                disabled={!brands.some((b) => b.name.trim())}
                onClick={() => onStageChange('setup_team')}
                className="flex-1 h-12 rounded-xl font-semibold text-sm text-[#0C1A30] disabled:opacity-45 cursor-pointer"
                style={{ background: 'linear-gradient(180deg, #FCF9F2 0%, #E5DDD0 100%)' }}
              >
                Continue to Team
              </button>
            )}
            {stage === 'setup_team' && (
              <>
                <button
                  onClick={() => {
                    setActiveTargetBrandId(brands[0]?.id ?? '');
                    onStageChange('setup_targets');
                  }}
                  className="px-4 h-12 rounded-xl border border-[#E4DDD0] bg-white text-sm font-medium text-[#5A6678] hover:text-[#102038] cursor-pointer whitespace-nowrap"
                >
                  Skip
                </button>
                <button
                  onClick={() => {
                    setActiveTargetBrandId(brands[0]?.id ?? '');
                    onStageChange('setup_targets');
                  }}
                  className="flex-1 h-12 rounded-xl font-semibold text-sm text-[#0C1A30] cursor-pointer"
                  style={{ background: 'linear-gradient(180deg, #FCF9F2 0%, #E5DDD0 100%)' }}
                >
                  Continue to Targets
                </button>
              </>
            )}
            {stage === 'setup_targets' && (
              <button
                onClick={() => onStageChange('setup_budget')}
                className="flex-1 h-12 rounded-xl font-semibold text-sm text-[#0C1A30] cursor-pointer"
                style={{ background: 'linear-gradient(180deg, #FCF9F2 0%, #E5DDD0 100%)' }}
              >
                Continue to Budget
              </button>
            )}
            {stage === 'setup_budget' && (
              <>
                <button
                  onClick={finishSetup}
                  className="px-4 h-12 rounded-xl border border-[#E4DDD0] bg-white text-sm font-medium text-[#5A6678] hover:text-[#102038] cursor-pointer whitespace-nowrap"
                >
                  Skip
                </button>
                <button
                  onClick={finishSetup}
                  className="flex-1 h-12 rounded-xl font-semibold text-sm text-[#0C1A30] cursor-pointer"
                  style={{ background: 'linear-gradient(180deg, #FCF9F2 0%, #E5DDD0 100%)' }}
                >
                  Finish setup
                </button>
              </>
            )}
          </div>
        </div>
      </main>
    </div>
  );
};
