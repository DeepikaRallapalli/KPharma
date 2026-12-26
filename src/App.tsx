import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  BookOpen,
  CalendarDays,
  Mic,
  Search,
  User,
} from 'lucide-react';
import {
  COVER_THEMES,
  type AppTab,
  type BrandConfig,
  type CoverThemeId,
  type DayEntry,
  type GeneratedReport,
  type KodeAppState,
  type ParsedVoiceEntry,
  type ScreenStage,
  type TeamContacts,
  type UserProfile,
} from './types/kode';
import {
  DEMO_ENTRIES,
  createEmptyDayEntry,
  createInitialState,
} from './data/seedData';
import { formatShortDate, getDayMeta, getTodayDateKey } from './lib/dates';
import {
  clearKodeState,
  getSavedAccount,
  loadKodeState,
  saveAccountSnapshot,
  saveKodeState,
} from './lib/storage';
import { useFirebaseAuth } from './context/FirebaseProvider';
import {
  deleteCloudBrand,
  loadCloudWorkspace,
  saveCloudWorkspace,
} from './lib/firebaseSync';
import { KodeEmblem } from './components/KodeEmblem';
import { OnboardingFlow } from './components/OnboardingFlow';
import { DayPage, type DaySection } from './components/DayPage';
import { VoiceFlowModal } from './components/VoiceFlowModal';
import { JournalTab, ReportsTab, SearchTab } from './components/SecondaryTabs';
import { ProfileTab } from './components/ProfileTab';

interface NavSnapshot {
  tab: AppTab;
  section: DaySection;
  dateKey: string;
}

export default function App() {
  const { authReady, user, signOutFirebase } = useFirebaseAuth();
  const [state, setState] = useState<KodeAppState>(() => loadKodeState());
  const [activeTab, setActiveTab] = useState<AppTab>('today');
  const [daySection, setDaySection] = useState<DaySection>('overview');
  const [navHistory, setNavHistory] = useState<NavSnapshot[]>([]);
  const [selectedBrandId, setSelectedBrandId] = useState<string>('all');
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [voiceMode, setVoiceMode] = useState<'free' | 'guided'>('free');
  const loadedUidRef = useRef<string | null>(null);
  const skipNextCloudSaveRef = useRef<boolean>(false);
  const lastCloudPayloadRef = useRef<string>('');

  const pushHistory = () => {
    setNavHistory((prev) => [
      ...prev.slice(-24),
      { tab: activeTab, section: daySection, dateKey: state.activeDateKey },
    ]);
  };

  const navigateTab = (tab: AppTab, opts?: { section?: DaySection; dateKey?: string }) => {
    const nextSection = opts?.section ?? (tab === 'today' ? daySection : 'overview');
    const nextDate = opts?.dateKey ?? state.activeDateKey;
    if (tab === activeTab && nextSection === daySection && nextDate === state.activeDateKey) return;
    pushHistory();
    setActiveTab(tab);
    if (opts?.section !== undefined) setDaySection(opts.section);
    if (opts?.dateKey !== undefined) {
      setState((prev) => ({ ...prev, activeDateKey: opts.dateKey! }));
    }
  };

  const handleGoBack = () => {
    if (navHistory.length > 0) {
      const previous = navHistory[navHistory.length - 1];
      setNavHistory((prev) => prev.slice(0, -1));
      setActiveTab(previous.tab);
      setDaySection(previous.section);
      setState((prev) => ({ ...prev, activeDateKey: previous.dateKey }));
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (activeTab === 'today' && daySection !== 'overview') {
      setDaySection('overview');
    } else if (activeTab !== 'today') {
      setActiveTab('today');
    }
  };

  const canGoBack = navHistory.length > 0 || (activeTab === 'today' && daySection !== 'overview') || activeTab !== 'today';

  useEffect(() => {
    saveKodeState(state);
    if (state.stage === 'app' && state.profile?.email && state.brands.length > 0) {
      saveAccountSnapshot(state);
    }
  }, [state]);

  // One-time load from Firestore when Firebase Auth user becomes ready
  useEffect(() => {
    if (!authReady) return;
    if (!user) {
      loadedUidRef.current = null;
      return;
    }
    if (loadedUidRef.current === user.uid) return;
    loadedUidRef.current = user.uid;

    let active = true;
    (async () => {
      try {
        const cloud = await loadCloudWorkspace(user.uid);
        if (!active) return;
        if (cloud && cloud.profile && cloud.brands.length > 0) {
          skipNextCloudSaveRef.current = true;
          lastCloudPayloadRef.current = JSON.stringify({
            coverTheme: cloud.coverTheme,
            activeDateKey: cloud.activeDateKey,
            profile: cloud.profile,
            brands: cloud.brands,
            teamContacts: cloud.teamContacts,
            entries: cloud.entries,
            reports: cloud.reports,
          });
          setState(cloud);
          setSelectedBrandId('all');
          setActiveTab('today');
          setDaySection('overview');
          setNavHistory([]);
        } else {
          // New Firebase user with no cloud workspace yet: route to role & consent to create account
          setState((prev) =>
            prev.stage === 'signin' || prev.stage === 'splash'
              ? { ...prev, stage: 'role_consent' }
              : prev
          );
        }
      } catch (err) {
        console.error('Failed to load cloud workspace:', err);
      }
    })();

    return () => {
      active = false;
    };
  }, [authReady, user]);

  // Debounced Firestore save when signed in and editing workspace
  useEffect(() => {
    if (!authReady || !user || state.stage !== 'app' || !state.profile || state.brands.length === 0) {
      return;
    }
    const fingerprint = JSON.stringify({
      coverTheme: state.coverTheme,
      activeDateKey: state.activeDateKey,
      profile: state.profile,
      brands: state.brands,
      teamContacts: state.teamContacts,
      entries: state.entries,
      reports: state.reports,
    });
    if (skipNextCloudSaveRef.current) {
      skipNextCloudSaveRef.current = false;
      lastCloudPayloadRef.current = fingerprint;
      return;
    }
    if (fingerprint === lastCloudPayloadRef.current) return;

    const timer = window.setTimeout(() => {
      lastCloudPayloadRef.current = fingerprint;
      void saveCloudWorkspace(user.uid, state).catch((err) => {
        console.error('Failed to save cloud workspace:', err);
      });
    }, 1500);

    return () => window.clearTimeout(timer);
  }, [authReady, user, state]);

  const theme = COVER_THEMES[state.coverTheme];

  const activeDateMeta = useMemo(
    () => getDayMeta(state.activeDateKey),
    [state.activeDateKey]
  );

  const activeEntry: DayEntry = useMemo(() => {
    const existing = state.entries[activeDateMeta.dateKey];
    if (existing) return existing;
    return createEmptyDayEntry(activeDateMeta, state.brands);
  }, [state.entries, activeDateMeta, state.brands]);

  const cycleLabel = state.brands[0]?.cycle ?? 'Cycle 1 · Jan–Mar 2027';

  const handleCoverThemeChange = (coverTheme: CoverThemeId) => {
    setState((prev) => ({ ...prev, coverTheme }));
  };

  const handleStageChange = (stage: ScreenStage) => {
    setState((prev) => ({ ...prev, stage }));
  };

  const handleReturnToJournal = () => {
    setState((prev) => ({ ...prev, stage: 'app' }));
  };

  const handleCompleteOnboarding = ({
    profile,
    brands,
    teamContacts,
    loadSampleDay,
  }: {
    profile: UserProfile;
    brands: BrandConfig[];
    teamContacts: TeamContacts;
    loadSampleDay: boolean;
  }) => {
    setState((prev) => ({
      ...prev,
      stage: 'app',
      profile: prev.profile ?? profile,
      brands,
      teamContacts,
      activeDateKey: loadSampleDay ? '2027-01-11' : getTodayDateKey(),
      entries: loadSampleDay ? DEMO_ENTRIES : {},
      lastSavedAt: new Date().toISOString(),
    }));
    setSelectedBrandId('all');
    setActiveTab('today');
    setDaySection('overview');
    setNavHistory([]);
  };

  const handleUpdateActiveEntry = (updater: (prev: DayEntry) => DayEntry) => {
    setState((prev) => {
      const base =
        prev.entries[activeDateMeta.dateKey] ?? createEmptyDayEntry(activeDateMeta, prev.brands);
      return {
        ...prev,
        entries: {
          ...prev.entries,
          [activeDateMeta.dateKey]: updater(base),
        },
        lastSavedAt: new Date().toISOString(),
      };
    });
  };

  const handleUpdateBrand = (brandId: string, patch: Partial<BrandConfig>) => {
    setState((prev) => ({
      ...prev,
      brands: prev.brands.map((b) => (b.id === brandId ? { ...b, ...patch } : b)),
      lastSavedAt: new Date().toISOString(),
    }));
  };

  const handleUpdateProfile = (patch: Partial<UserProfile>) => {
    setState((prev) => ({
      ...prev,
      profile: prev.profile ? { ...prev.profile, ...patch } : null,
      lastSavedAt: new Date().toISOString(),
    }));
  };

  const handleAddBrand = (brand: BrandConfig) => {
    setState((prev) => {
      if (prev.brands.length >= 6) return prev;
      return {
        ...prev,
        brands: [...prev.brands, brand],
        lastSavedAt: new Date().toISOString(),
      };
    });
  };

  const handleRemoveBrand = (brandId: string) => {
    setState((prev) => {
      if (prev.brands.length <= 1) return prev;
      const nextBrands = prev.brands.filter((b) => b.id !== brandId);
      if (!nextBrands.some((b) => b.isPrimary) && nextBrands[0]) {
        nextBrands[0] = { ...nextBrands[0], isPrimary: true };
      }
      return {
        ...prev,
        brands: nextBrands,
        lastSavedAt: new Date().toISOString(),
      };
    });
    setSelectedBrandId((cur) => (cur === brandId ? 'all' : cur));
    if (user && state.brands.length > 1) {
      void deleteCloudBrand(user.uid, brandId).catch((err) => {
        console.error('Failed to delete brand in cloud:', err);
      });
    }
  };

  const handleUpdateTeamContacts = (patch: Partial<TeamContacts>) => {
    setState((prev) => ({
      ...prev,
      teamContacts: { ...prev.teamContacts, ...patch },
      lastSavedAt: new Date().toISOString(),
    }));
  };

  const mapBrandNamesToIds = (names: string[]): string[] => {
    if (!names || names.length === 0) return [];
    const ids: string[] = [];
    names.forEach((raw) => {
      const match = state.brands.find(
        (b) =>
          b.name.toLowerCase() === raw.toLowerCase() ||
          b.name.toLowerCase().includes(raw.toLowerCase()) ||
          raw.toLowerCase().includes(b.name.toLowerCase())
      );
      if (match && !ids.includes(match.id)) ids.push(match.id);
    });
    return ids;
  };

  const handleCommitParsedVoice = (
    parsed: ParsedVoiceEntry,
    rawTranscript: string,
    durationSec: number,
    loggedInSeconds: number
  ) => {
    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    handleUpdateActiveEntry((prev) => {
      const nextApprovals = [
        ...parsed.approvals.map((a, idx) => ({
          id: `apr-${Date.now()}-${idx}`,
          item: a.item,
          brandIds: mapBrandNamesToIds(a.brandNames),
          mlrOwner: a.mlrStatus || 'Medical',
          agency: a.agency || state.teamContacts.agencyName || 'In-house',
          status: a.status,
          submittedDate: activeDateMeta.dateKey,
        })),
        ...prev.approvals,
      ];

      const nextAsks = [
        ...parsed.asks.map((a, idx) => ({
          id: `ask-${Date.now()}-${idx}`,
          team: a.team,
          text: a.text,
          brandIds: mapBrandNamesToIds(a.brandNames),
          done: false,
        })),
        ...prev.asks,
      ];

      const nextDecisions = [
        ...parsed.decisions.map((d, idx) => ({
          id: `dec-${Date.now()}-${idx}`,
          decision: d.decision,
          why: d.why || 'Noted via voice',
          agreedBy: d.agreedBy || 'Team',
          brandIds: mapBrandNamesToIds(d.brandNames),
        })),
        ...prev.decisions,
      ];

      const nextActions = [
        ...parsed.actions.map((a, idx) => ({
          id: `act-${Date.now()}-${idx}`,
          text: a.text,
          owner: a.owner || 'You',
          dueDate: a.dueDate || formatShortDate(activeDateMeta.dateKey),
          brandIds: mapBrandNamesToIds(a.brandNames),
          done: false,
          flagged: true,
        })),
        ...prev.actions,
      ];

      const nextKpis = prev.kpis.map((kpi) => {
        const brandObj = state.brands.find((b) => b.id === kpi.brandId);
        const match = parsed.kpis.find(
          (k) =>
            brandObj &&
            k.brandName &&
            (brandObj.name.toLowerCase().includes(k.brandName.toLowerCase()) ||
              k.brandName.toLowerCase().includes(brandObj.name.toLowerCase()))
        );
        if (!match) return kpi;
        return {
          ...kpi,
          whatMovedAndWhy: match.whatMovedAndWhy || kpi.whatMovedAndWhy,
          competitorMoves:
            match.competitorMove !== 'None' && match.competitorDetail
              ? [
                  { type: match.competitorMove, detail: match.competitorDetail },
                  ...kpi.competitorMoves,
                ]
              : kpi.competitorMoves,
        };
      });

      const budgetAdd = parsed.budgetCommitted.amountInr || 0;

      return {
        ...prev,
        priority: parsed.priority || prev.priority,
        kpis: nextKpis,
        approvals: nextApprovals,
        budgetCommittedInr: prev.budgetCommittedInr + budgetAdd,
        asks: nextAsks,
        decisions: nextDecisions,
        fieldFeedback: parsed.fieldFeedback
          ? [prev.fieldFeedback, parsed.fieldFeedback].filter(Boolean).join(' ')
          : prev.fieldFeedback,
        kolInsight: parsed.kolInsight
          ? [prev.kolInsight, parsed.kolInsight].filter(Boolean).join(' ')
          : prev.kolInsight,
        actions: nextActions,
        waitingOn: parsed.waitingOn || prev.waitingOn,
        wrapUpSummary: parsed.wrapUpSummary || prev.wrapUpSummary,
        wrapUpDurationSec: durationSec,
        loggedInSeconds,
        rawTranscripts: [
          { id: `tr-${Date.now()}`, timestamp: nowTime, text: rawTranscript, durationSec },
          ...prev.rawTranscripts,
        ],
      };
    });
  };

  const handleCompleteActionInDate = (dateKey: string, actionId: string) => {
    setState((prev) => {
      const targetEntry = prev.entries[dateKey];
      if (!targetEntry) return prev;
      return {
        ...prev,
        entries: {
          ...prev.entries,
          [dateKey]: {
            ...targetEntry,
            actions: targetEntry.actions.map((a) =>
              a.id === actionId ? { ...a, done: true } : a
            ),
          },
        },
        lastSavedAt: new Date().toISOString(),
      };
    });
  };

  const handlePullActionToDate = (fromDateKey: string, actionId: string, toDateKey: string) => {
    setState((prev) => {
      const sourceEntry = prev.entries[fromDateKey];
      if (!sourceEntry) return prev;
      const action = sourceEntry.actions.find((a) => a.id === actionId);
      if (!action) return prev;
      const destMeta = getDayMeta(toDateKey);
      const destEntry = prev.entries[toDateKey] ?? createEmptyDayEntry(destMeta, prev.brands);
      const movedAction = {
        ...action,
        id: `act-${Date.now()}`,
        dueDate: formatShortDate(toDateKey),
        done: false,
        flagged: true,
      };
      return {
        ...prev,
        entries: {
          ...prev.entries,
          [fromDateKey]: {
            ...sourceEntry,
            actions: sourceEntry.actions.filter((a) => a.id !== actionId),
          },
          [toDateKey]: {
            ...destEntry,
            actions: [movedAction, ...destEntry.actions],
          },
        },
        lastSavedAt: new Date().toISOString(),
      };
    });
  };

  const handleSaveReport = (key: string, report: GeneratedReport) => {
    setState((prev) => ({
      ...prev,
      reports: { ...prev.reports, [key]: report },
      lastSavedAt: new Date().toISOString(),
    }));
  };

  const handleDeleteReport = (key: string) => {
    setState((prev) => {
      const nextReports = { ...prev.reports };
      delete nextReports[key];
      return {
        ...prev,
        reports: nextReports,
        lastSavedAt: new Date().toISOString(),
      };
    });
  };

  const handleOpenVoice = (mode: 'free' | 'guided' = 'free') => {
    setVoiceMode(mode);
    setVoiceOpen(true);
  };

  const handleResetSetup = () => {
    setState((prev) => ({
      ...createInitialState(),
      coverTheme: prev.coverTheme,
      profile: prev.profile,
      stage: prev.profile ? 'setup_brands' : 'setup_profile',
    }));
    setSelectedBrandId('all');
    setActiveTab('today');
    setDaySection('overview');
    setNavHistory([]);
  };

  const handleSignOut = () => {
    if (state.profile?.email && state.brands.length > 0) {
      saveAccountSnapshot(state);
    }
    if (user) {
      void signOutFirebase().catch((err) => {
        console.error('Firebase sign-out failed:', err);
      });
    }
    clearKodeState();
    loadedUidRef.current = null;
    lastCloudPayloadRef.current = '';
    setState((prev) => ({
      ...createInitialState(),
      coverTheme: prev.coverTheme,
      stage: 'signin',
    }));
    setSelectedBrandId('all');
    setActiveTab('today');
    setDaySection('overview');
    setNavHistory([]);
  };

  const handleSignInAttempt = (
    email: string,
    authMethod: 'microsoft' | 'okta' | 'otp' | 'google'
  ): boolean => {
    const saved = getSavedAccount(email);
    if (!saved || !saved.profile || saved.brands.length === 0) return false;
    setState((prev) => ({
      ...saved,
      coverTheme: prev.coverTheme,
      profile: saved.profile ? { ...saved.profile, authMethod } : saved.profile,
      stage: 'app',
      lastSavedAt: new Date().toISOString(),
    }));
    setSelectedBrandId('all');
    setActiveTab('today');
    setDaySection('overview');
    setNavHistory([]);
    return true;
  };

  // Render Login & First-Time Account Setup Flow
  if (state.stage !== 'app') {
    const hasActiveSession = Boolean(state.profile?.email && state.brands.length > 0);

    return (
      <OnboardingFlow
        key={user?.uid ?? 'anon'}
        stage={state.stage}
        coverTheme={state.coverTheme}
        hasActiveSession={hasActiveSession}
        prefillEmail={user?.email ?? undefined}
        prefillName={user?.displayName ?? undefined}
        prefillAuthMethod={user ? 'google' : undefined}
        onCoverThemeChange={handleCoverThemeChange}
        onStageChange={handleStageChange}
        onReturnToJournal={handleReturnToJournal}
        onSignInAttempt={handleSignInAttempt}
        onCompleteOnboarding={handleCompleteOnboarding}
      />
    );
  }

  const navItems: Array<{ id: AppTab; label: string; icon: React.ReactNode }> = [
    { id: 'today', label: 'Today', icon: <CalendarDays className="w-5 h-5" /> },
    { id: 'journal', label: 'Journal', icon: <BookOpen className="w-5 h-5" /> },
    { id: 'search', label: 'Search', icon: <Search className="w-5 h-5" /> },
    { id: 'reports', label: 'Reports', icon: <BarChart3 className="w-5 h-5" /> },
    { id: 'profile', label: 'Profile', icon: <User className="w-5 h-5" /> },
  ];

  const pageTitle =
    activeTab === 'today'
      ? daySection === 'overview'
        ? 'Day Page'
        : `${daySection} · ${
            daySection === 'K'
              ? 'KPIs & Market Pulse'
              : daySection === 'O'
                ? 'Operations & Approvals'
                : daySection === 'D'
                  ? 'Decisions & Insights'
                  : 'Execution & Follow-ups'
          }`
      : activeTab === 'journal'
        ? 'Journal'
        : activeTab === 'search'
          ? 'Search'
          : activeTab === 'reports'
            ? 'Reports'
            : 'Profile';

  return (
    <div className="min-h-screen w-full bg-[#FAF7F1] text-[#102038] flex">
      {/* Desktop Navy Leather Sidebar */}
      <aside
        className="hidden lg:flex lg:w-[260px] shrink-0 leather-surface text-[#F5EFE2] flex-col justify-between p-6 sticky top-0 h-screen no-print"
        style={{ backgroundColor: theme.bg }}
      >
        <div className="space-y-8">
          <button
            onClick={() => handleStageChange('splash')}
            className="flex items-center gap-3 text-left cursor-pointer"
          >
            <KodeEmblem size={42} />
            <div>
              <div className="font-display text-2xl tracking-[0.18em] gold-emboss font-semibold leading-none">
                KODE
              </div>
              <div className="text-[11px] text-[#9AA8BE] mt-1">Brand Journal</div>
            </div>
          </button>

          <nav className="space-y-1.5" aria-label="Primary navigation">
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => navigateTab(item.id)}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-white/10 text-[#F1ECE0]'
                      : 'text-[#C9D3E0] hover:bg-white/5 hover:text-white'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          <button
            onClick={() => handleOpenVoice('free')}
            className="w-full h-11 rounded-xl font-semibold text-sm text-[#0C1A30] inline-flex items-center justify-center gap-2 cursor-pointer transition-transform active:scale-[0.98]"
            style={{ background: 'linear-gradient(180deg, #FCF9F2 0%, #E5DDD0 100%)' }}
          >
            <Mic className="w-4 h-4" />
            Log with voice
          </button>
        </div>

        <div className="space-y-3 border-t border-white/10 pt-5">
          <div className="flex items-center gap-2">
            {(Object.keys(COVER_THEMES) as CoverThemeId[]).map((id) => (
              <button
                key={id}
                onClick={() => handleCoverThemeChange(id)}
                title={COVER_THEMES[id].name}
                aria-label={`Select ${COVER_THEMES[id].name}`}
                className={`w-5 h-5 rounded-full border cursor-pointer ${
                  state.coverTheme === id ? 'border-[#F1ECE0] scale-110' : 'border-white/25'
                }`}
                style={{ backgroundColor: COVER_THEMES[id].swatch }}
              />
            ))}
          </div>
          <button
            onClick={() => navigateTab('profile')}
            className="w-full text-left rounded-xl p-1.5 -m-1.5 hover:bg-white/5 transition-colors cursor-pointer"
          >
            <div className="text-xs font-semibold text-white truncate">
              {state.profile?.name ?? 'Brand Manager'}
            </div>
            <div className="text-[11px] text-[#9AA8BE] truncate">
              {state.profile?.company} · {state.profile?.division}
            </div>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Compact Sticky Top Bar */}
        <header className="sticky top-0 z-30 h-14 px-4 sm:px-6 lg:px-8 bg-[#FAF7F1]/92 backdrop-blur-md border-b border-[#E4DDD0] flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-2 min-w-0">
            {canGoBack && (
              <button
                onClick={handleGoBack}
                aria-label="Go to previous screen"
                className="inline-flex items-center gap-1 px-2 h-9 rounded-lg text-xs font-medium text-[#5A6678] hover:text-[#102038] hover:bg-[#EFEAE0] transition-colors cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-4 h-4" />
                <span className="hidden sm:inline">Back</span>
              </button>
            )}
            {!canGoBack && (
              <>
                <span className="lg:hidden font-display text-xl font-bold tracking-[0.14em] text-[#0C1A30] whitespace-nowrap shrink-0">
                  KODE
                </span>
                <span className="lg:hidden text-[#2C528C]" aria-hidden="true">
                  ·
                </span>
              </>
            )}
            <h1 className="text-base sm:text-lg font-semibold text-[#102038] truncate">
              {pageTitle}
            </h1>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden sm:inline text-xs text-[#5A6678] whitespace-nowrap">
              {activeDateMeta.fullDateLabel}
            </span>
            <button
              onClick={() => handleOpenVoice('guided')}
              className="px-3.5 h-9 rounded-xl bg-[#0C1A30] text-[#F1ECE0] text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#172B4D] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Mic className="w-3.5 h-3.5" />
              Voice log
            </button>
          </div>
        </header>

        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-5">
          {activeTab === 'today' && (
            <DayPage
              entry={activeEntry}
              allEntries={state.entries}
              brands={state.brands}
              teamContacts={state.teamContacts}
              selectedBrandId={selectedBrandId}
              activeSection={daySection}
              onSelectSection={(sec) => navigateTab('today', { section: sec })}
              onSelectBrandId={setSelectedBrandId}
              onSelectDateKey={(dateKey) => navigateTab('today', { dateKey })}
              onUpdateEntry={handleUpdateActiveEntry}
              onUpdateBrand={handleUpdateBrand}
              onCompleteActionInDate={handleCompleteActionInDate}
              onPullActionToDate={handlePullActionToDate}
              onOpenVoice={handleOpenVoice}
              cycleLabel={cycleLabel}
            />
          )}

          {activeTab === 'journal' && (
            <JournalTab
              profile={state.profile}
              activeDateKey={state.activeDateKey}
              entries={state.entries}
              coverTheme={state.coverTheme}
              onCoverThemeChange={handleCoverThemeChange}
              onOpenDay={(dateKey) => navigateTab('today', { dateKey, section: 'overview' })}
              onOpenSplash={() => handleStageChange('splash')}
            />
          )}

          {activeTab === 'search' && (
            <SearchTab
              brands={state.brands}
              entries={state.entries}
              onOpenDay={(dateKey) => navigateTab('today', { dateKey, section: 'overview' })}
            />
          )}

          {activeTab === 'reports' && (
            <ReportsTab
              profile={state.profile}
              brands={state.brands}
              entries={state.entries}
              savedReports={state.reports}
              onSaveReport={handleSaveReport}
              onDeleteReport={handleDeleteReport}
            />
          )}

          {activeTab === 'profile' && (
            <ProfileTab
              profile={state.profile}
              brands={state.brands}
              teamContacts={state.teamContacts}
              entries={state.entries}
              coverTheme={state.coverTheme}
              onUpdateProfile={handleUpdateProfile}
              onUpdateBrand={handleUpdateBrand}
              onAddBrand={handleAddBrand}
              onRemoveBrand={handleRemoveBrand}
              onUpdateTeamContacts={handleUpdateTeamContacts}
              onResetSetup={handleResetSetup}
              onSignOut={handleSignOut}
            />
          )}
        </main>
      </div>

      {/* Persistent Mobile Floating Gold Mic FAB */}
      <button
        onClick={() => handleOpenVoice('free')}
        aria-label="Start voice log"
        className="lg:hidden fixed right-4 bottom-20 z-40 w-14 h-14 rounded-full text-[#0C1A30] shadow-xl flex items-center justify-center cursor-pointer active:scale-95 transition-transform ring-4 ring-[#FAF7F1] no-print"
        style={{ background: 'linear-gradient(180deg, #FDFBF6 0%, #2C528C 100%)' }}
      >
        <Mic className="w-6 h-6" />
      </button>

      {/* Mobile Fixed Bottom Tab Bar */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-[#FAF7F1]/95 backdrop-blur-md border-t border-[#E4DDD0] grid grid-cols-5 h-16 pb-safe no-print"
      >
        {navItems.map((item) => {
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => navigateTab(item.id)}
              className={`flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-colors ${
                active ? 'text-[#0C1A30]' : 'text-[#738092]'
              }`}
            >
              <span className={active ? 'text-[#1E4072]' : ''}>{item.icon}</span>
              <span className={`text-[10px] tracking-tight ${active ? 'font-semibold' : 'font-medium'}`}>
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Voice Entry, Gemini Parsing, Review & Saved Modal */}
      <VoiceFlowModal
        open={voiceOpen}
        initialMode={voiceMode}
        coverTheme={state.coverTheme}
        brands={state.brands}
        teamContacts={state.teamContacts}
        currentDateLabel={activeDateMeta.fullDateLabel}
        onClose={() => setVoiceOpen(false)}
        onCommitParsed={handleCommitParsedVoice}
        onViewWeeklyReport={() => setActiveTab('reports')}
      />
    </div>
  );
}
