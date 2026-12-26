import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Check,
  Copy,
  FileText,
  History,
  Printer,
  Search as SearchIcon,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  COVER_THEMES,
  type BrandConfig,
  type CoverThemeId,
  type DayEntry,
  type GeneratedReport,
  type UserProfile,
} from '../types/kode';
import { formatInr } from '../data/seedData';
import { getWeekDaysForDate, getWeekRangeLabel } from '../lib/dates';
import { KodeEmblem } from './KodeEmblem';

// ---------------- JOURNAL TAB ----------------
interface JournalTabProps {
  profile: UserProfile | null;
  activeDateKey: string;
  entries: Record<string, DayEntry>;
  coverTheme: CoverThemeId;
  onCoverThemeChange: (id: CoverThemeId) => void;
  onOpenDay: (dateKey: string) => void;
  onOpenSplash: () => void;
}

export const JournalTab: React.FC<JournalTabProps> = ({
  profile,
  activeDateKey,
  entries,
  coverTheme,
  onCoverThemeChange,
  onOpenDay,
  onOpenSplash,
}) => {
  const theme = COVER_THEMES[coverTheme];
  const weekDays = useMemo(() => getWeekDaysForDate(activeDateKey), [activeDateKey]);
  const weekRangeLabel = useMemo(() => getWeekRangeLabel(activeDateKey), [activeDateKey]);
  const weekKeys = useMemo(() => new Set(weekDays.map((d) => d.dateKey)), [weekDays]);

  const otherLoggedEntries = useMemo(
    () =>
      Object.values(entries)
        .filter((e) => !weekKeys.has(e.dateKey))
        .sort((a, b) => b.dateKey.localeCompare(a.dateKey)),
    [entries, weekKeys]
  );

  return (
    <div className="space-y-6 pb-28 lg:pb-12">
      {/* Live Cover Preview Card */}
      <section
        className="rounded-2xl leather-surface p-6 text-[#F5EFE2] flex flex-col sm:flex-row items-center justify-between gap-6"
        style={{ backgroundColor: theme.bg }}
      >
        <div className="flex items-center gap-4">
          <KodeEmblem size={64} />
          <div>
            <div className="font-display text-3xl tracking-[0.2em] gold-emboss font-semibold leading-none">
              KODE
            </div>
            <div className="text-xs text-[#C9D3E0] mt-1.5">
              {profile?.name ?? 'Brand Manager'} · {profile?.role ?? 'Brand Manager'}
            </div>
            <div className="text-xs text-[#9AA8BE] mt-0.5">
              {profile?.company} · {profile?.division}
            </div>
          </div>
        </div>
        <div className="flex flex-col items-center sm:items-end gap-2">
          <span className="text-[11px] text-[#F1ECE0]/85">Cover color</span>
          <div className="flex items-center gap-2">
            {(Object.keys(COVER_THEMES) as CoverThemeId[]).map((id) => (
              <button
                key={id}
                onClick={() => onCoverThemeChange(id)}
                title={COVER_THEMES[id].name}
                aria-label={`Use ${COVER_THEMES[id].name} cover`}
                className={`w-7 h-7 rounded-full border-2 cursor-pointer transition-transform ${
                  coverTheme === id ? 'scale-110 border-[#F1ECE0]' : 'border-white/25'
                }`}
                style={{ backgroundColor: COVER_THEMES[id].swatch }}
              />
            ))}
          </div>
          <button
            onClick={onOpenSplash}
            className="text-xs text-[#F1ECE0] hover:underline cursor-pointer mt-1"
          >
            Preview leather cover
          </button>
        </div>
      </section>

      {/* Active Week Entries */}
      <section className="space-y-3">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-base font-semibold text-[#102038]">Week pages</h2>
          <span className="text-xs text-[#5A6678] tabular-nums">{weekRangeLabel}</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {weekDays.map((day) => {
            const entry = entries[day.dateKey];
            const hasData =
              entry &&
              (entry.priority ||
                entry.approvals.length > 0 ||
                entry.asks.length > 0 ||
                entry.decisions.length > 0 ||
                entry.actions.length > 0);
            return (
              <button
                key={day.dateKey}
                onClick={() => onOpenDay(day.dateKey)}
                className="text-left rounded-2xl bg-white border border-[#E4DDD0] hover:border-[#2C528C] p-4 space-y-2 transition-colors cursor-pointer"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#102038]">{day.fullDateLabel}</span>
                  <span className={hasData ? 'text-[#143A6B] font-medium' : 'text-[#8792A2]'}>
                    {hasData ? 'Logged' : 'Empty'}
                  </span>
                </div>
                <p className="text-xs text-[#5A6678] line-clamp-2 min-h-[32px]">
                  {entry?.priority || 'No priority set yet. Tap to open page.'}
                </p>
                {hasData && (
                  <div className="text-[11px] text-[#5A6678] tabular-nums pt-1 border-t border-[#F3EFE6] flex items-center gap-2">
                    <span>{formatInr(entry.budgetCommittedInr)}</span>
                    <span>·</span>
                    <span>{entry.decisions.length} decisions</span>
                    <span>·</span>
                    <span>{entry.actions.filter((a) => !a.done).length} due</span>
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </section>

      {/* Logged Entries from Other Weeks */}
      {otherLoggedEntries.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-base font-semibold text-[#102038]">Other logged days</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {otherLoggedEntries.map((entry) => (
              <button
                key={entry.dateKey}
                onClick={() => onOpenDay(entry.dateKey)}
                className="text-left rounded-2xl bg-white border border-[#E4DDD0] hover:border-[#2C528C] p-4 space-y-2 transition-colors cursor-pointer"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#102038]">{entry.fullDateLabel}</span>
                  <span className="text-[#143A6B] font-medium">Logged</span>
                </div>
                <p className="text-xs text-[#5A6678] line-clamp-2 min-h-[32px]">
                  {entry.priority || 'Voice or note entry recorded.'}
                </p>
                <div className="text-[11px] text-[#5A6678] tabular-nums pt-1 border-t border-[#F3EFE6] flex items-center gap-2">
                  <span>{formatInr(entry.budgetCommittedInr)}</span>
                  <span>·</span>
                  <span>{entry.decisions.length} decisions</span>
                  <span>·</span>
                  <span>{entry.actions.filter((a) => !a.done).length} due</span>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};

// ---------------- SEARCH TAB ----------------
interface SearchTabProps {
  brands: BrandConfig[];
  entries: Record<string, DayEntry>;
  onOpenDay: (dateKey: string) => void;
}

type SearchTypeFilter = 'all' | 'decisions' | 'asks' | 'actions' | 'approvals' | 'insights';

export const SearchTab: React.FC<SearchTabProps> = ({ brands, entries, onOpenDay }) => {
  const [query, setQuery] = useState('');
  const [brandFilter, setBrandFilter] = useState<string>('all');
  const [typeFilter, setTypeFilter] = useState<SearchTypeFilter>('all');

  const brandMap = useMemo(() => {
    const map: Record<string, string> = {};
    brands.forEach((b) => {
      map[b.id] = b.name;
    });
    return map;
  }, [brands]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const out: Array<{
      id: string;
      type: Exclude<SearchTypeFilter, 'all'>;
      dateKey: string;
      dateLabel: string;
      title: string;
      meta: string;
      brandIds: string[];
    }> = [];

    Object.values(entries).forEach((entry) => {
      entry.decisions.forEach((d) =>
        out.push({
          id: `${entry.dateKey}-${d.id}`,
          type: 'decisions',
          dateKey: entry.dateKey,
          dateLabel: entry.fullDateLabel,
          title: d.decision,
          meta: `Why: ${d.why} · Agreed by ${d.agreedBy}`,
          brandIds: d.brandIds,
        })
      );
      entry.asks.forEach((a) =>
        out.push({
          id: `${entry.dateKey}-${a.id}`,
          type: 'asks',
          dateKey: entry.dateKey,
          dateLabel: entry.fullDateLabel,
          title: a.text,
          meta: `${a.team} ask · ${a.done ? 'Done' : 'Open'}`,
          brandIds: a.brandIds,
        })
      );
      entry.actions.forEach((act) =>
        out.push({
          id: `${entry.dateKey}-${act.id}`,
          type: 'actions',
          dateKey: entry.dateKey,
          dateLabel: entry.fullDateLabel,
          title: act.text,
          meta: `Owner: ${act.owner} · Due ${act.dueDate}`,
          brandIds: act.brandIds,
        })
      );
      entry.approvals.forEach((apr) =>
        out.push({
          id: `${entry.dateKey}-${apr.id}`,
          type: 'approvals',
          dateKey: entry.dateKey,
          dateLabel: entry.fullDateLabel,
          title: apr.item,
          meta: `${apr.mlrOwner} · ${apr.agency} · ${apr.status}`,
          brandIds: apr.brandIds,
        })
      );
      if (entry.kolInsight) {
        out.push({
          id: `${entry.dateKey}-kol`,
          type: 'insights',
          dateKey: entry.dateKey,
          dateLabel: entry.fullDateLabel,
          title: entry.kolInsight,
          meta: 'KOL / Advisory insight',
          brandIds: [],
        });
      }
      if (entry.fieldFeedback) {
        out.push({
          id: `${entry.dateKey}-field`,
          type: 'insights',
          dateKey: entry.dateKey,
          dateLabel: entry.fullDateLabel,
          title: entry.fieldFeedback,
          meta: 'Field feedback',
          brandIds: [],
        });
      }
    });

    return out.filter((item) => {
      if (typeFilter !== 'all' && item.type !== typeFilter) return false;
      if (brandFilter !== 'all' && item.brandIds.length > 0 && !item.brandIds.includes(brandFilter)) {
        return false;
      }
      if (!q) return true;
      const brandNames = item.brandIds.map((id) => brandMap[id] ?? id).join(' ');
      return `${item.title} ${item.meta} ${brandNames} ${item.dateLabel}`.toLowerCase().includes(q);
    });
  }, [entries, query, brandFilter, typeFilter, brandMap]);

  return (
    <div className="space-y-5 pb-28 lg:pb-12">
      <div className="rounded-2xl bg-white border border-[#E4DDD0] p-4 sm:p-5 space-y-3">
        <div className="relative">
          <SearchIcon className="w-4 h-4 text-[#5A6678] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder='Search decisions, asks, deadlines (e.g. "Cardiozen decisions" or "sample kits")'
            className="w-full h-11 rounded-xl bg-[#FAF7F1] border border-[#E4DDD0] pl-10 pr-4 text-sm focus:outline-none focus:border-[#2C528C]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setBrandFilter('all')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
              brandFilter === 'all' ? 'bg-[#0C1A30] text-white' : 'bg-[#F2EDE3] text-[#5A6678]'
            }`}
          >
            All brands
          </button>
          {brands.map((b) => (
            <button
              key={b.id}
              onClick={() => setBrandFilter(b.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                brandFilter === b.id ? 'bg-[#0C1A30] text-white' : 'bg-[#F2EDE3] text-[#5A6678]'
              }`}
            >
              {b.name}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pt-0.5">
          {(['all', 'decisions', 'asks', 'actions', 'approvals', 'insights'] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTypeFilter(t)}
              className={`px-2.5 py-1 rounded-md text-xs capitalize whitespace-nowrap shrink-0 cursor-pointer ${
                typeFilter === t
                  ? 'bg-[#E9EFF8] text-[#1E4072] font-semibold'
                  : 'text-[#5A6678] hover:text-[#102038]'
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-xs text-[#5A6678]">
        <span>Quick queries:</span>
        {['CME', 'sample kits', 'MLR', 'Dr. Rao'].map((chip) => (
          <button
            key={chip}
            onClick={() => setQuery(chip)}
            className="text-[#1E4072] hover:underline cursor-pointer"
          >
            &ldquo;{chip}&rdquo;
          </button>
        ))}
      </div>

      <div className="space-y-2.5">
        <div className="text-xs text-[#5A6678]">{results.length} matching records</div>
        {results.map((item) => (
          <button
            key={item.id}
            onClick={() => onOpenDay(item.dateKey)}
            className="w-full text-left rounded-2xl bg-white border border-[#E4DDD0] hover:border-[#2C528C] p-4 transition-colors cursor-pointer space-y-1"
          >
            <div className="flex items-center justify-between gap-2 text-[11px] text-[#5A6678]">
              <span className="uppercase font-semibold tracking-wider text-[#1E4072]">
                {item.type}
                {item.brandIds.length > 0 &&
                  ` · ${item.brandIds.map((id) => brandMap[id] ?? id).join(' · ')}`}
              </span>
              <span className="tabular-nums">{item.dateLabel}</span>
            </div>
            <div className="text-sm font-semibold text-[#102038]">{item.title}</div>
            <div className="text-xs text-[#5A6678]">{item.meta}</div>
          </button>
        ))}
        {results.length === 0 && (
          <div className="rounded-2xl bg-white border border-[#E4DDD0] p-10 text-center space-y-2">
            <BookOpen className="w-6 h-6 text-[#1E4072] mx-auto" />
            <p className="text-sm font-medium text-[#102038]">No matching entries found</p>
            <p className="text-xs text-[#5A6678]">Try clearing the brand filter or searching another term.</p>
          </div>
        )}
      </div>
    </div>
  );
};

// ---------------- REPORTS TAB ----------------
interface ReportsTabProps {
  profile: UserProfile | null;
  brands: BrandConfig[];
  entries: Record<string, DayEntry>;
  savedReports: Record<string, GeneratedReport>;
  onSaveReport: (key: string, report: GeneratedReport) => void;
  onDeleteReport: (key: string) => void;
}

const MODE_LABELS: Record<GeneratedReport['mode'], string> = {
  weekly_brand: 'Weekly update',
  portfolio: 'Portfolio summary',
  monthly_deck: 'Monthly deck outline',
};

function formatReportTimestamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const ReportsTab: React.FC<ReportsTabProps> = ({
  profile,
  brands,
  entries,
  savedReports,
  onSaveReport,
  onDeleteReport,
}) => {
  const [mode, setMode] = useState<'weekly_brand' | 'portfolio' | 'monthly_deck'>('weekly_brand');
  const [selectedBrandId, setSelectedBrandId] = useState<string>(brands[0]?.id ?? '');
  const [activeReportKey, setActiveReportKey] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  const selectedBrand = brands.find((b) => b.id === selectedBrandId) ?? brands[0];
  const scopeLabel = mode === 'portfolio' ? 'All brands portfolio' : selectedBrand?.name ?? 'Brand';
  const scopePrefix = `${mode}:${mode === 'portfolio' ? 'all' : selectedBrand?.id ?? 'none'}`;

  const historyList = useMemo(
    () =>
      Object.entries(savedReports)
        .map(([key, report]) => ({ key, report }))
        .sort((a, b) => (b.report.generatedAt || '').localeCompare(a.report.generatedAt || '')),
    [savedReports]
  );

  // Use explicitly selected history item, or latest saved draft matching current scope
  const currentReportEntry = useMemo(() => {
    if (activeReportKey && savedReports[activeReportKey]) {
      return { key: activeReportKey, report: savedReports[activeReportKey] };
    }
    const matching = historyList.find(
      (item) => item.key === scopePrefix || item.key.startsWith(`${scopePrefix}:`)
    );
    return matching ?? null;
  }, [activeReportKey, savedReports, historyList, scopePrefix]);

  const currentReport = currentReportEntry?.report ?? null;

  // Auto-computed live rollup from logged entries
  const rollup = useMemo(() => {
    const allEntries = Object.values(entries);
    const totalBudget = allEntries.reduce((sum, e) => sum + (e.budgetCommittedInr || 0), 0);
    const matches = (ids: string[]) =>
      mode === 'portfolio' || ids.length === 0 || (selectedBrand && ids.includes(selectedBrand.id));
    const decisions = allEntries.flatMap((e) => e.decisions.filter((d) => matches(d.brandIds)));
    const openActions = allEntries.flatMap((e) =>
      e.actions.filter((a) => !a.done && matches(a.brandIds))
    );
    const approvals = allEntries.flatMap((e) => e.approvals.filter((a) => matches(a.brandIds)));
    return { daysLogged: allEntries.length, totalBudget, decisions, openActions, approvals };
  }, [entries, mode, selectedBrand]);

  const handleGenerate = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/generate-summary', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode,
          scopeBrand: scopeLabel,
          profile,
          brands,
          dayEntries: Object.values(entries),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Could not generate report.');
      const report: GeneratedReport = {
        ...data.summary,
        generatedAt: new Date().toISOString(),
        mode,
        scopeLabel,
      };
      const newKey = `${scopePrefix}:${Date.now()}`;
      onSaveReport(newKey, report);
      setActiveReportKey(newKey);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate summary.');
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = (targetReport?: GeneratedReport | null) => {
    const r = targetReport ?? currentReport;
    const text = r
      ? [
          r.headline,
          `${r.scopeLabel} · ${MODE_LABELS[r.mode]} · ${formatReportTimestamp(r.generatedAt)}`,
          '',
          'Executive Summary:',
          ...r.executiveBullets.map((b) => `- ${b}`),
          '',
          'Risks & Deadlines:',
          ...r.risksAndDeadlines.map((x) => `- ${x}`),
          '',
          'Next Week Focus:',
          ...r.nextWeekFocus.map((n) => `- ${n}`),
        ].join('\n')
      : `${scopeLabel} Weekly Update\n- Days logged: ${rollup.daysLogged}\n- Budget committed: ${formatInr(rollup.totalBudget)}\n- Decisions: ${rollup.decisions.length}\n- Open deadlines: ${rollup.openActions.length}`;
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const handlePrintPdf = () => {
    window.print();
  };

  return (
    <div className="space-y-5 pb-28 lg:pb-12">
      <div className="rounded-2xl bg-white border border-[#E4DDD0] p-4 sm:p-5 space-y-4 no-print">
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'weekly_brand', label: 'Weekly update' },
            { id: 'portfolio', label: 'Portfolio summary' },
            { id: 'monthly_deck', label: 'Monthly deck outline' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => {
                setMode(tab.id as typeof mode);
                setActiveReportKey(null);
              }}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer transition-colors ${
                mode === tab.id ? 'bg-[#0C1A30] text-white' : 'bg-[#F2EDE3] text-[#5A6678]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {mode !== 'portfolio' && (
          <div className="flex flex-wrap items-center gap-2">
            {brands.map((b) => (
              <button
                key={b.id}
                onClick={() => {
                  setSelectedBrandId(b.id);
                  setActiveReportKey(null);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                  selectedBrand?.id === b.id
                    ? 'bg-[#E9EFF8] text-[#1E4072] font-semibold'
                    : 'text-[#5A6678] hover:text-[#102038]'
                }`}
              >
                {b.name}
              </button>
            ))}
          </div>
        )}

        {/* Quick Live Rollup Numbers */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-[#EFEAE0]">
          <div>
            <div className="text-[11px] text-[#5A6678]">Days logged</div>
            <div className="text-xl font-semibold font-mono tabular-nums text-[#102038]">
              {rollup.daysLogged}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-[#5A6678]">Budget logged</div>
            <div className="text-xl font-semibold font-mono tabular-nums text-[#102038]">
              {formatInr(rollup.totalBudget)}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-[#5A6678]">Decisions</div>
            <div className="text-xl font-semibold font-mono tabular-nums text-[#102038]">
              {rollup.decisions.length}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-[#5A6678]">Open deadlines</div>
            <div className="text-xl font-semibold font-mono tabular-nums text-[#1E4072]">
              {rollup.openActions.length}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            disabled={loading || rollup.daysLogged === 0}
            onClick={handleGenerate}
            className="px-4 h-10 rounded-xl font-semibold text-xs text-[#0C1A30] inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
            style={{ background: 'linear-gradient(180deg, #FCF9F2 0%, #E5DDD0 100%)' }}
          >
            <Sparkles className="w-3.5 h-3.5" />
            {loading ? 'Writing summary…' : `Draft ${scopeLabel} report`}
          </button>
          <button
            onClick={() => handleCopy(currentReport)}
            className="px-3.5 h-10 rounded-xl border border-[#E4DDD0] text-xs font-medium text-[#102038] inline-flex items-center gap-1.5 hover:bg-[#FAF7F1] cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-[#143A6B]" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Copied' : 'Copy text'}
          </button>
          <button
            onClick={handlePrintPdf}
            className="px-3.5 h-10 rounded-xl border border-[#E4DDD0] text-xs font-medium text-[#102038] inline-flex items-center gap-1.5 hover:bg-[#FAF7F1] cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5 text-[#1E4072]" />
            Print / Save PDF
          </button>
        </div>

        {error && (
          <div className="rounded-xl bg-[#E3EAF4] border border-[#8FA8C8] p-3 text-xs text-[#081224] flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}
      </div>

      {/* Rendered AI Draft or Live Auto-Populated Outline (Printable) */}
      {currentReport ? (
        <article className="rounded-2xl bg-white border border-[#E4DDD0] p-5 sm:p-6 space-y-5 print-report">
          <div className="print-only items-center justify-between pb-4 border-b border-[#F1ECE0]/60 mb-2">
            <div className="flex items-center gap-3">
              <KodeEmblem size={40} variant="blue" />
              <div>
                <div className="font-display text-2xl font-semibold tracking-[0.18em] text-[#0C1A30] leading-none">
                  KODE
                </div>
                <div className="text-[11px] text-[#5A6678] mt-1">
                  {profile?.company || 'Brand Manager Day Journal'} · {profile?.division || ''}
                </div>
              </div>
            </div>
            <div className="text-right text-[11px] text-[#5A6678]">
              <div className="font-semibold text-[#102038]">{profile?.name}</div>
              <div>{formatReportTimestamp(currentReport.generatedAt)}</div>
            </div>
          </div>

          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#1E4072]">
                {currentReport.scopeLabel} · {MODE_LABELS[currentReport.mode]}
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#102038] mt-1">
                {currentReport.headline}
              </h2>
            </div>
            <span className="text-[11px] text-[#5A6678] tabular-nums no-print">
              Saved {formatReportTimestamp(currentReport.generatedAt)}
            </span>
          </div>

          <div className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#5A6678]">
              Executive summary
            </h3>
            <ul className="space-y-1.5 text-sm text-[#102038] list-disc pl-5">
              {currentReport.executiveBullets.map((b, i) => (
                <li key={i}>{b}</li>
              ))}
            </ul>
          </div>

          {currentReport.highlights.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {currentReport.highlights.map((h, i) => (
                <div key={i} className="rounded-xl bg-[#FAF7F1] border border-[#EFEAE0] p-3.5">
                  <div className="text-xs font-semibold text-[#102038]">{h.title}</div>
                  <div className="text-xs text-[#5A6678] mt-1">{h.detail}</div>
                </div>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-[#EFEAE0]">
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#1E4072] mb-1.5">
                Risks & flagged deadlines
              </h3>
              <ul className="space-y-1 text-xs text-[#102038] list-disc pl-4">
                {currentReport.risksAndDeadlines.map((r, i) => (
                  <li key={i}>{r}</li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#143A6B] mb-1.5">
                Next week focus
              </h3>
              <ul className="space-y-1 text-xs text-[#102038] list-disc pl-4">
                {currentReport.nextWeekFocus.map((n, i) => (
                  <li key={i}>{n}</li>
                ))}
              </ul>
            </div>
          </div>
        </article>
      ) : (
        <div className="rounded-2xl bg-white border border-[#E4DDD0] p-5 space-y-4 print-report">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#102038]">
            <FileText className="w-4 h-4 text-[#1E4072]" />
            <span>Live auto-populated digest · {scopeLabel}</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div className="space-y-1.5">
              <div className="font-semibold text-[#102038]">Key decisions</div>
              {rollup.decisions.length > 0 ? (
                <ul className="list-disc pl-4 space-y-1 text-[#5A6678]">
                  {rollup.decisions.map((d) => (
                    <li key={d.id}>
                      <span className="text-[#102038] font-medium">{d.decision}</span> — {d.why}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-[#5A6678]">No decisions logged for this filter yet.</p>
              )}
            </div>
            <div className="space-y-1.5">
              <div className="font-semibold text-[#102038]">Deadlines flagged</div>
              {rollup.openActions.length > 0 ? (
                <ul className="list-disc pl-4 space-y-1 text-[#5A6678]">
                  {rollup.openActions.map((a) => (
                    <li key={a.id}>
                      <span className="text-[#102038] font-medium">{a.text}</span> ({a.owner} ·{' '}
                      {a.dueDate})
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-[#5A6678]">No open deadlines logged.</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Saved Report History */}
      {historyList.length > 0 && (
        <section className="rounded-2xl bg-white border border-[#E4DDD0] p-4 sm:p-5 space-y-3 no-print">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#102038]">
              <History className="w-4 h-4 text-[#1E4072]" />
              <span>Saved report history ({historyList.length})</span>
            </div>
          </div>
          <div className="divide-y divide-[#F3EFE6]">
            {historyList.map(({ key, report }) => {
              const isActive = currentReportEntry?.key === key;
              return (
                <div
                  key={key}
                  className={`py-2.5 flex items-center justify-between gap-3 rounded-lg px-2 -mx-2 transition-colors ${
                    isActive ? 'bg-[#F1F5FB]' : 'hover:bg-[#FAF7F1]'
                  }`}
                >
                  <button
                    onClick={() => setActiveReportKey(key)}
                    className="min-w-0 flex-1 text-left cursor-pointer"
                  >
                    <div className="text-xs font-semibold text-[#102038] truncate">
                      {report.headline}
                    </div>
                    <div className="text-[11px] text-[#5A6678] mt-0.5 tabular-nums">
                      {report.scopeLabel} · {MODE_LABELS[report.mode]} ·{' '}
                      {formatReportTimestamp(report.generatedAt)}
                    </div>
                  </button>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={() => handleCopy(report)}
                      aria-label="Copy report text"
                      title="Copy report"
                      className="p-1.5 rounded-lg text-[#5A6678] hover:text-[#102038] hover:bg-white cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => {
                        if (activeReportKey === key) setActiveReportKey(null);
                        onDeleteReport(key);
                      }}
                      aria-label="Delete saved report"
                      title="Delete report"
                      className="p-1.5 rounded-lg text-[#8792A2] hover:text-[#0C1A30] hover:bg-white cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      <p className="text-xs text-[#5A6678] px-1 no-print">
        Note: Reports stay inside your KODE journal. Sending weekly summaries to official emails or WhatsApp is intentionally out of scope.
      </p>
    </div>
  );
};
