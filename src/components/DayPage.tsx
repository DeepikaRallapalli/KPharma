import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Calendar,
  CalendarPlus,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Mic,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  ASK_TEAMS,
  COMPETITOR_MOVES,
  type ApprovalItem,
  type ApprovalStatus,
  type AskTeam,
  type BrandConfig,
  type CompetitorMoveType,
  type DayEntry,
  type ParsedVoiceEntry,
  type TeamContacts,
} from '../types/kode';
import { formatInr } from '../data/seedData';
import {
  daysBetween,
  formatShortDate,
  getTodayDateKey,
  getWeekDaysForDate,
  getWeekRangeLabel,
  parseFlexibleDueDate,
  shiftWeek,
} from '../lib/dates';
import { QuickVoiceEditModal, type QuickEditTarget } from './QuickVoiceEditModal';

export type DaySection = 'overview' | 'K' | 'O' | 'D' | 'E';

interface DayPageProps {
  entry: DayEntry;
  allEntries: Record<string, DayEntry>;
  brands: BrandConfig[];
  teamContacts: TeamContacts;
  selectedBrandId: string; // 'all' or brand.id
  activeSection: DaySection;
  onSelectSection: (section: DaySection) => void;
  onSelectBrandId: (id: string) => void;
  onSelectDateKey: (dateKey: string) => void;
  onUpdateEntry: (updater: (prev: DayEntry) => DayEntry) => void;
  onUpdateBrand: (brandId: string, patch: Partial<BrandConfig>) => void;
  onCompleteActionInDate: (dateKey: string, actionId: string) => void;
  onPullActionToDate: (fromDateKey: string, actionId: string, toDateKey: string) => void;
  onOpenVoice: (mode?: 'free' | 'guided') => void;
  cycleLabel: string;
}

const APPROVAL_CYCLE: ApprovalStatus[] = ['In MLR', 'Approved', 'Changes', 'Pending'];

const STATUS_STYLE: Record<ApprovalStatus, string> = {
  Approved: 'text-[#F1ECE0] bg-[#0C1A30]',
  'In MLR': 'text-[#1E4072] bg-[#E8EFF8] border border-[#C7D5E8]',
  Changes: 'text-[#0C1A30] bg-[#FAF7F1] border border-[#2C528C]',
  Pending: 'text-[#5A6678] bg-[#F2EDE3] border border-[#E4DDD0]',
};

export const DayPage: React.FC<DayPageProps> = ({
  entry,
  allEntries,
  brands,
  teamContacts,
  selectedBrandId,
  activeSection,
  onSelectSection,
  onSelectBrandId,
  onSelectDateKey,
  onUpdateEntry,
  onUpdateBrand,
  onCompleteActionInDate,
  onPullActionToDate,
  onOpenVoice,
  cycleLabel,
}) => {
  const [editingPriority, setEditingPriority] = useState(false);
  const [priorityDraft, setPriorityDraft] = useState(entry.priority);
  const [quickEditTarget, setQuickEditTarget] = useState<QuickEditTarget | null>(null);
  const [expandedTeams, setExpandedTeams] = useState<Record<AskTeam, boolean>>({
    Medical: true,
    Regulatory: true,
    Supply: true,
    Sales: true,
    Finance: true,
  });
  const [activeMoveFilter, setActiveMoveFilter] = useState<CompetitorMoveType | 'All'>('All');

  // Competitor management & move logging state
  const [showAddCompetitor, setShowAddCompetitor] = useState(false);
  const [newCompetitorName, setNewCompetitorName] = useState('');
  const [newCompetitorBrandId, setNewCompetitorBrandId] = useState<string>(brands[0]?.id ?? '');
  const [showAddMove, setShowAddMove] = useState(false);
  const [newMoveType, setNewMoveType] = useState<CompetitorMoveType>('Launch');
  const [newMoveCompetitor, setNewMoveCompetitor] = useState('');
  const [newMoveDetail, setNewMoveDetail] = useState('');

  const handleAddCompetitorBrand = (targetBrandId: string) => {
    const name = newCompetitorName.trim();
    const target = brands.find((b) => b.id === targetBrandId);
    if (!name || !target) return;
    if (!target.competitors.some((c) => c.toLowerCase() === name.toLowerCase())) {
      onUpdateBrand(target.id, { competitors: [...target.competitors, name] });
    }
    setNewCompetitorName('');
    setShowAddCompetitor(false);
  };

  const handleRemoveCompetitorBrand = (targetBrandId: string, name: string) => {
    const target = brands.find((b) => b.id === targetBrandId);
    if (!target) return;
    onUpdateBrand(target.id, {
      competitors: target.competitors.filter((c) => c !== name),
    });
  };

  const handleAddCompetitorMove = (targetBrandId: string) => {
    const detailText = newMoveDetail.trim();
    if (!detailText) return;
    const prefix = newMoveCompetitor.trim() ? `${newMoveCompetitor.trim()}: ` : '';
    const fullDetail = `${prefix}${detailText}`;
    onUpdateEntry((prev) => ({
      ...prev,
      kpis: prev.kpis.map((item) =>
        item.brandId === targetBrandId
          ? {
              ...item,
              competitorMoves: [{ type: newMoveType, detail: fullDetail }, ...item.competitorMoves],
            }
          : item
      ),
    }));
    setNewMoveDetail('');
    setNewMoveCompetitor('');
    setShowAddMove(false);
  };

  const handleRemoveCompetitorMove = (targetBrandId: string, moveIndex: number) => {
    onUpdateEntry((prev) => ({
      ...prev,
      kpis: prev.kpis.map((item) =>
        item.brandId === targetBrandId
          ? {
              ...item,
              competitorMoves: item.competitorMoves.filter((_, idx) => idx !== moveIndex),
            }
          : item
      ),
    }));
  };

  // Inline quick-add states
  const [showAddAsk, setShowAddAsk] = useState(false);
  const [newAskTeam, setNewAskTeam] = useState<AskTeam>('Medical');
  const [newAskText, setNewAskText] = useState('');
  const [newAskBrandId, setNewAskBrandId] = useState<string>(brands[0]?.id ?? '');

  const [showAddApproval, setShowAddApproval] = useState(false);
  const [newAprItem, setNewAprItem] = useState('');
  const [newAprMlr, setNewAprMlr] = useState('Medical');
  const [newAprAgency, setNewAprAgency] = useState(teamContacts.agencyName || 'Ogilvy');
  const [newAprSubmittedDate, setNewAprSubmittedDate] = useState(entry.dateKey);

  const [showAddDecision, setShowAddDecision] = useState(false);
  const [newDecTitle, setNewDecTitle] = useState('');
  const [newDecWhy, setNewDecWhy] = useState('');
  const [newDecAgreed, setNewDecAgreed] = useState('');

  const [showAddAction, setShowAddAction] = useState(false);
  const [newActText, setNewActText] = useState('');
  const [newActOwner, setNewActOwner] = useState('Sales');
  const [newActDue, setNewActDue] = useState(formatShortDate(entry.dateKey));

  const [budgetDraft, setBudgetDraft] = useState<string>(String(entry.budgetCommittedInr || 0));

  React.useEffect(() => {
    setPriorityDraft(entry.priority);
    setBudgetDraft(String(entry.budgetCommittedInr || 0));
    setNewAprSubmittedDate(entry.dateKey);
    setNewActDue(formatShortDate(entry.dateKey));
  }, [entry.dateKey, entry.priority, entry.budgetCommittedInr]);

  const brandMap = useMemo(() => {
    const map: Record<string, BrandConfig> = {};
    brands.forEach((b) => {
      map[b.id] = b;
    });
    return map;
  }, [brands]);

  const matchesBrand = (brandIds: string[]) => {
    if (selectedBrandId === 'all') return true;
    if (brandIds.length === 0) return true;
    return brandIds.includes(selectedBrandId);
  };

  const visibleKpis = useMemo(() => {
    const filtered =
      selectedBrandId === 'all'
        ? entry.kpis
        : entry.kpis.filter((k) => k.brandId === selectedBrandId);
    return filtered;
  }, [entry.kpis, selectedBrandId]);

  const visibleApprovals = entry.approvals.filter((a) => matchesBrand(a.brandIds));
  const visibleAsks = entry.asks.filter((a) => matchesBrand(a.brandIds));
  const visibleDecisions = entry.decisions.filter((d) => matchesBrand(d.brandIds));
  const visibleActions = entry.actions.filter((a) => matchesBrand(a.brandIds));

  const weekDays = useMemo(() => getWeekDaysForDate(entry.dateKey), [entry.dateKey]);
  const weekRangeLabel = useMemo(() => getWeekRangeLabel(entry.dateKey), [entry.dateKey]);
  const todayKey = useMemo(() => getTodayDateKey(), []);

  const hasLoggedData = (d?: DayEntry) =>
    Boolean(
      d &&
        (d.priority ||
          d.approvals.length > 0 ||
          d.asks.length > 0 ||
          d.decisions.length > 0 ||
          d.actions.length > 0 ||
          d.fieldFeedback ||
          d.kolInsight)
    );

  // Carry-over open tasks from earlier journal dates
  const carryOverTasks = useMemo(() => {
    const out: Array<{
      fromDateKey: string;
      fromLabel: string;
      action: DayEntry['actions'][number];
      daysOld: number;
      overdue: boolean;
    }> = [];
    Object.values(allEntries)
      .filter((e) => e.dateKey < entry.dateKey)
      .sort((a, b) => b.dateKey.localeCompare(a.dateKey))
      .forEach((prevEntry) => {
        prevEntry.actions
          .filter((a) => !a.done && matchesBrand(a.brandIds))
          .forEach((action) => {
            const dueKey = parseFlexibleDueDate(action.dueDate, prevEntry.dateKey);
            const overdue = Boolean(dueKey && dueKey < entry.dateKey);
            out.push({
              fromDateKey: prevEntry.dateKey,
              fromLabel: formatShortDate(prevEntry.dateKey),
              action,
              daysOld: Math.max(1, daysBetween(prevEntry.dateKey, entry.dateKey)),
              overdue,
            });
          });
      });
    return out;
  }, [allEntries, entry.dateKey, selectedBrandId]);

  const getApprovalAge = (apr: ApprovalItem): number => {
    if (apr.status === 'Approved') return 0;
    const base = apr.submittedDate || entry.dateKey;
    return Math.max(0, daysBetween(base, entry.dateKey));
  };

  const getActionOverdueDays = (act: DayEntry['actions'][number]): number => {
    if (act.done) return 0;
    const dueKey = parseFlexibleDueDate(act.dueDate, entry.dateKey);
    if (!dueKey || dueKey >= entry.dateKey) return 0;
    return daysBetween(dueKey, entry.dateKey);
  };

  const agingApprovalsCount = visibleApprovals.filter((a) => getApprovalAge(a) >= 3).length;
  const overdueActionsCount = visibleActions.filter((a) => getActionOverdueDays(a) > 0).length;

  const openAsksCount = visibleAsks.filter((a) => !a.done).length;
  const doneAsksCount = visibleAsks.filter((a) => a.done).length;
  const isCompletelyEmpty =
    !entry.priority &&
    entry.approvals.length === 0 &&
    entry.asks.length === 0 &&
    entry.decisions.length === 0 &&
    entry.actions.length === 0 &&
    !entry.fieldFeedback &&
    !entry.kolInsight;

  const renderBrandLabels = (brandIds: string[]) => {
    if (brandIds.length === 0) return null;
    return (
      <span className="inline-flex flex-wrap items-center gap-1.5 text-[10px] font-semibold tracking-wider text-[#64748B]">
        {brandIds.map((id) => (
          <span key={id} className="uppercase">
            {brandMap[id]?.name ?? id}
          </span>
        )).reduce<React.ReactNode[]>((acc, el, i) => (i === 0 ? [el] : [...acc, <span key={`sep-${i}`}>·</span>, el]), [])}
      </span>
    );
  };

  const cycleApprovalStatus = (id: string) => {
    onUpdateEntry((prev) => ({
      ...prev,
      approvals: prev.approvals.map((a) => {
        if (a.id !== id) return a;
        const idx = APPROVAL_CYCLE.indexOf(a.status);
        return { ...a, status: APPROVAL_CYCLE[(idx + 1) % APPROVAL_CYCLE.length] };
      }),
    }));
  };

  const handleSavePriority = () => {
    onUpdateEntry((prev) => ({ ...prev, priority: priorityDraft.trim() }));
    setEditingPriority(false);
  };

  const handleSaveBudget = () => {
    const numeric = Number(budgetDraft.replace(/[^\d.]/g, '')) || 0;
    onUpdateEntry((prev) => ({ ...prev, budgetCommittedInr: numeric }));
  };

  const handleAddAsk = () => {
    if (!newAskText.trim()) return;
    const targetBrands =
      selectedBrandId !== 'all'
        ? [selectedBrandId]
        : newAskBrandId
          ? [newAskBrandId]
          : brands[0]
            ? [brands[0].id]
            : [];
    onUpdateEntry((prev) => ({
      ...prev,
      asks: [
        ...prev.asks,
        {
          id: `ask-${Date.now()}`,
          team: newAskTeam,
          text: newAskText.trim(),
          brandIds: targetBrands,
          done: false,
        },
      ],
    }));
    setNewAskText('');
    setShowAddAsk(false);
  };

  const handleAddApproval = () => {
    if (!newAprItem.trim()) return;
    const item: ApprovalItem = {
      id: `apr-${Date.now()}`,
      item: newAprItem.trim(),
      brandIds: selectedBrandId !== 'all' ? [selectedBrandId] : brands[0] ? [brands[0].id] : [],
      mlrOwner: newAprMlr.trim() || 'Medical',
      agency: newAprAgency.trim() || 'In-house',
      status: 'In MLR',
      submittedDate: newAprSubmittedDate || entry.dateKey,
    };
    onUpdateEntry((prev) => ({ ...prev, approvals: [item, ...prev.approvals] }));
    setNewAprItem('');
    setNewAprSubmittedDate(entry.dateKey);
    setShowAddApproval(false);
  };

  const handleAddDecision = () => {
    if (!newDecTitle.trim()) return;
    onUpdateEntry((prev) => ({
      ...prev,
      decisions: [
        {
          id: `dec-${Date.now()}`,
          decision: newDecTitle.trim(),
          why: newDecWhy.trim() || 'Pending note',
          agreedBy: newDecAgreed.trim() || 'Brand team',
          brandIds: selectedBrandId !== 'all' ? [selectedBrandId] : brands[0] ? [brands[0].id] : [],
        },
        ...prev.decisions,
      ],
    }));
    setNewDecTitle('');
    setNewDecWhy('');
    setNewDecAgreed('');
    setShowAddDecision(false);
  };

  const handleAddAction = () => {
    if (!newActText.trim()) return;
    onUpdateEntry((prev) => ({
      ...prev,
      actions: [
        {
          id: `act-${Date.now()}`,
          text: newActText.trim(),
          owner: newActOwner.trim() || 'You',
          dueDate: newActDue.trim() || formatShortDate(entry.dateKey),
          brandIds: selectedBrandId !== 'all' ? [selectedBrandId] : brands[0] ? [brands[0].id] : [],
          done: false,
          flagged: true,
        },
        ...prev.actions,
      ],
    }));
    setNewActText('');
    setShowAddAction(false);
  };

  const handleUpdateKpiActual = (
    brandId: string,
    field: 'salesActualCr' | 'marketShareActualPct' | 'rxActualK',
    raw: string
  ) => {
    const val = Number(raw);
    if (!Number.isFinite(val) || val < 0) return;
    onUpdateEntry((prev) => ({
      ...prev,
      kpis: prev.kpis.map((item) => {
        if (item.brandId !== brandId) return item;
        const next = { ...item, [field]: val };
        if (field === 'salesActualCr' && item.salesTargetCr > 0) {
          next.salesTrendPct = Number(
            (((val - item.salesTargetCr) / item.salesTargetCr) * 100).toFixed(1)
          );
        }
        if (field === 'marketShareActualPct') {
          next.marketShareDeltaPt = Number((val - item.marketShareTargetPct).toFixed(1));
        }
        if (field === 'rxActualK' && item.rxTargetK > 0) {
          next.rxTrendPct = Number((((val - item.rxTargetK) / item.rxTargetK) * 100).toFixed(1));
        }
        return next;
      }),
    }));
  };

  const mapBrandNames = (names: string[]): string[] => {
    const ids: string[] = [];
    names.forEach((raw) => {
      const m = brands.find(
        (b) =>
          b.name.toLowerCase() === raw.toLowerCase() ||
          b.name.toLowerCase().includes(raw.toLowerCase()) ||
          raw.toLowerCase().includes(b.name.toLowerCase())
      );
      if (m && !ids.includes(m.id)) ids.push(m.id);
    });
    return ids;
  };

  const getBrandNames = (ids: string[]) => ids.map((id) => brandMap[id]?.name ?? id);

  const handleApplyQuickVoiceEdit = (target: QuickEditTarget, parsed: ParsedVoiceEntry) => {
    if (target.kind === 'kpi_note') {
      const updated = parsed.kpis[0]?.whatMovedAndWhy;
      if (typeof updated === 'string') {
        onUpdateEntry((prev) => ({
          ...prev,
          kpis: prev.kpis.map((k) =>
            k.brandId === target.brandId ? { ...k, whatMovedAndWhy: updated } : k
          ),
        }));
      }
      return;
    }
    if (target.kind === 'approval') {
      const updated = parsed.approvals[0];
      if (!updated) return;
      onUpdateEntry((prev) => ({
        ...prev,
        approvals: prev.approvals.map((a) =>
          a.id === target.id
            ? {
                ...a,
                item: updated.item || a.item,
                mlrOwner: updated.mlrStatus || a.mlrOwner,
                agency: updated.agency || a.agency,
                status: updated.status || a.status,
                brandIds:
                  updated.brandNames && updated.brandNames.length > 0
                    ? mapBrandNames(updated.brandNames)
                    : a.brandIds,
              }
            : a
        ),
      }));
      return;
    }
    if (target.kind === 'ask') {
      const updated = parsed.asks[0];
      if (!updated) return;
      onUpdateEntry((prev) => ({
        ...prev,
        asks: prev.asks.map((a) =>
          a.id === target.id
            ? {
                ...a,
                team: updated.team || a.team,
                text: updated.text || a.text,
                brandIds:
                  updated.brandNames && updated.brandNames.length > 0
                    ? mapBrandNames(updated.brandNames)
                    : a.brandIds,
              }
            : a
        ),
      }));
      return;
    }
    if (target.kind === 'decision') {
      const updated = parsed.decisions[0];
      if (!updated) return;
      onUpdateEntry((prev) => ({
        ...prev,
        decisions: prev.decisions.map((d) =>
          d.id === target.id
            ? {
                ...d,
                decision: updated.decision || d.decision,
                why: updated.why || d.why,
                agreedBy: updated.agreedBy || d.agreedBy,
                brandIds:
                  updated.brandNames && updated.brandNames.length > 0
                    ? mapBrandNames(updated.brandNames)
                    : d.brandIds,
              }
            : d
        ),
      }));
      return;
    }
    if (target.kind === 'action') {
      const updated = parsed.actions[0];
      if (!updated) return;
      onUpdateEntry((prev) => ({
        ...prev,
        actions: prev.actions.map((a) =>
          a.id === target.id
            ? {
                ...a,
                text: updated.text || a.text,
                owner: updated.owner || a.owner,
                dueDate: updated.dueDate || a.dueDate,
                brandIds:
                  updated.brandNames && updated.brandNames.length > 0
                    ? mapBrandNames(updated.brandNames)
                    : a.brandIds,
              }
            : a
        ),
      }));
    }
  };

  const renderProgressBar = (actual: number, target: number) => {
    const pct = target > 0 ? Math.round((actual / target) * 100) : 0;
    const widthPct = Math.min(100, Math.max(0, pct));
    const barColor =
      pct >= 95 ? 'bg-[#0C1A30]' : pct >= 75 ? 'bg-[#2C528C]' : 'bg-[#7D93B2]';
    const textColor =
      pct >= 95 ? 'text-[#0C1A30]' : pct >= 75 ? 'text-[#1E4072]' : 'text-[#5A6678]';
    return { pct, widthPct, barColor, textColor };
  };

  const openSection = (sec: DaySection) => {
    onSelectSection(sec);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const SECTION_META: Record<
    'K' | 'O' | 'D' | 'E',
    { letter: 'K' | 'O' | 'D' | 'E'; title: string; subtitle: string }
  > = {
    K: { letter: 'K', title: 'KPIs & Market Pulse', subtitle: 'Sales, share, Rx & competitors' },
    O: { letter: 'O', title: 'Operations & Approvals', subtitle: 'MLR, budget & points to ask' },
    D: { letter: 'D', title: 'Decisions & Insights', subtitle: 'Decision log, field & KOL notes' },
    E: { letter: 'E', title: 'Execution & Follow-ups', subtitle: 'Tasks, waiting on & wrap-up' },
  };
  const SECTION_ORDER: Array<'K' | 'O' | 'D' | 'E'> = ['K', 'O', 'D', 'E'];

  const budgetPct = teamContacts.approvedCycleBudgetInr
    ? Math.min(100, Math.round((entry.budgetCommittedInr / teamContacts.approvedCycleBudgetInr) * 100))
    : 0;

  return (
    <div className="space-y-5 pb-28 lg:pb-12">
      {/* Brand Switcher + Mon–Sat Date Strip + Cycle meta */}
      <section className="rounded-2xl bg-[#0C1A30] leather-surface text-[#F5EFE2] p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-xs text-[#F1ECE0]/90 font-medium">{entry.fullDateLabel}</div>
            <div className="text-xs text-[#9AA8BE] mt-0.5">{cycleLabel}</div>
          </div>
          <div
            className="flex items-center gap-1 p-1 rounded-xl bg-white/5 border border-white/10"
            role="tablist"
            aria-label="KODE journal sections"
          >
            <button
              role="tab"
              aria-selected={activeSection === 'overview'}
              onClick={() => openSection('overview')}
              className={`px-2.5 h-8 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                activeSection === 'overview'
                  ? 'bg-[#F1ECE0] text-[#0C1A30] font-semibold'
                  : 'text-[#C9D3E0] hover:text-white'
              }`}
            >
              Overview
            </button>
            {SECTION_ORDER.map((letter) => (
              <button
                key={letter}
                role="tab"
                aria-selected={activeSection === letter}
                onClick={() => openSection(letter)}
                className={`w-8 h-8 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  activeSection === letter
                    ? 'bg-[#F1ECE0] text-[#0C1A30]'
                    : 'text-[#F1ECE0] hover:bg-white/10'
                }`}
              >
                {letter}
              </button>
            ))}
          </div>
        </div>

        {/* Week Switcher + Date Picker + Today Shortcut */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => onSelectDateKey(shiftWeek(entry.dateKey, -1))}
              aria-label="Previous week"
              className="w-8 h-8 rounded-lg bg-white/8 hover:bg-white/15 flex items-center justify-center text-[#F1ECE0] cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="text-xs font-medium text-[#F5EFE2] px-1.5 tabular-nums whitespace-nowrap">
              {weekRangeLabel}
            </span>
            <button
              onClick={() => onSelectDateKey(shiftWeek(entry.dateKey, 1))}
              aria-label="Next week"
              className="w-8 h-8 rounded-lg bg-white/8 hover:bg-white/15 flex items-center justify-center text-[#F1ECE0] cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
          <div className="flex items-center gap-2">
            {entry.dateKey !== todayKey && (
              <button
                onClick={() => onSelectDateKey(todayKey)}
                className="px-2.5 h-8 rounded-lg bg-white/10 hover:bg-white/15 text-[11px] font-semibold text-[#F1ECE0] cursor-pointer whitespace-nowrap"
              >
                Today
              </button>
            )}
            <label className="relative inline-flex items-center gap-1.5 px-2.5 h-8 rounded-lg bg-white/10 hover:bg-white/15 text-[11px] font-medium text-[#D7DFEA] cursor-pointer">
              <Calendar className="w-3.5 h-3.5 text-[#F1ECE0]" />
              <span className="hidden sm:inline">Jump to date</span>
              <input
                type="date"
                value={entry.dateKey}
                onChange={(e) => e.target.value && onSelectDateKey(e.target.value)}
                aria-label="Jump to date"
                className="absolute inset-0 opacity-0 cursor-pointer"
              />
            </label>
          </div>
        </div>

        {/* Rolling Mon–Sat toggle */}
        <div className="grid grid-cols-6 gap-1.5">
          {weekDays.map((day) => {
            const active = day.dateKey === entry.dateKey;
            const logged = hasLoggedData(allEntries[day.dateKey]);
            const isToday = day.dateKey === todayKey;
            return (
              <button
                key={day.dateKey}
                onClick={() => onSelectDateKey(day.dateKey)}
                className={`relative py-2 rounded-xl flex flex-col items-center justify-center transition-colors cursor-pointer min-h-[54px] ${
                  active
                    ? 'bg-[#F1ECE0] text-[#0C1A30]'
                    : isToday
                      ? 'bg-white/12 text-white ring-1 ring-[#F1ECE0]/50 hover:bg-white/18'
                      : 'bg-white/5 text-[#C9D3E0] hover:bg-white/10'
                }`}
              >
                <span className="text-[10px] font-medium opacity-80">{day.dayLabel}</span>
                <span className="text-sm font-semibold tabular-nums leading-tight mt-0.5">
                  {day.dayNum}
                </span>
                <span
                  className={`mt-1 w-1 h-1 rounded-full ${
                    logged
                      ? active
                        ? 'bg-[#0C1A30]'
                        : 'bg-[#F1ECE0]'
                      : 'bg-transparent'
                  }`}
                />
              </button>
            );
          })}
        </div>

        {/* Brand Portfolio Switcher (All brands default) */}
        <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
          <button
            onClick={() => onSelectBrandId('all')}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors min-h-[34px] ${
              selectedBrandId === 'all'
                ? 'bg-[#F1ECE0] text-[#0C1A30]'
                : 'bg-white/10 text-[#D7DFEA] hover:bg-white/15'
            }`}
          >
            All brands
          </button>
          {brands.map((brand) => (
            <button
              key={brand.id}
              onClick={() => onSelectBrandId(brand.id)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors min-h-[34px] ${
                selectedBrandId === brand.id
                  ? 'bg-[#F1ECE0] text-[#0C1A30] font-semibold'
                  : 'bg-white/10 text-[#D7DFEA] hover:bg-white/15'
              }`}
            >
              {brand.name}
            </button>
          ))}
        </div>
      </section>

      {/* Dedicated Overview Screen vs Individual K / O / D / E Screens */}
      {activeSection === 'overview' && (
        <div className="space-y-5">
          {/* Today's One Priority Callout */}
          <section className="rounded-2xl bg-[#F1F5FB] border border-[#C7D5E8] p-4 sm:p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 text-[11px] font-semibold tracking-wider uppercase text-[#1E4072]">
                  <span>Today&apos;s One Priority</span>
                  {entry.priorityBrandIds.length > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>
                        {entry.priorityBrandIds.map((id) => brandMap[id]?.name ?? id).join(' · ')}
                      </span>
                    </>
                  )}
                </div>
                {editingPriority ? (
                  <div className="mt-2 flex gap-2">
                    <input
                      value={priorityDraft}
                      onChange={(e) => setPriorityDraft(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && handleSavePriority()}
                      autoFocus
                      placeholder="Lock the single most important outcome today"
                      className="flex-1 h-10 rounded-lg bg-white border border-[#2C528C] px-3 text-sm text-[#102038] focus:outline-none"
                    />
                    <button
                      onClick={handleSavePriority}
                      className="px-4 h-10 rounded-lg bg-[#0C1A30] text-white text-xs font-semibold cursor-pointer"
                    >
                      Save
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() => setEditingPriority(true)}
                    className="mt-1.5 text-left text-base sm:text-lg font-semibold text-[#102038] leading-snug hover:text-[#1E4072] transition-colors cursor-pointer"
                  >
                    {entry.priority || 'Tap to set today’s single priority across your brands'}
                  </button>
                )}
              </div>
              <button
                onClick={() => onOpenVoice('guided')}
                className="shrink-0 px-3 py-2 rounded-xl bg-white border border-[#C7D5E8] text-xs font-medium text-[#1E4072] hover:bg-[#E9EFF8] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap min-h-[38px]"
              >
                <Mic className="w-3.5 h-3.5" />
                Guided wrap-up
              </button>
            </div>
          </section>

          {/* Carry-over open tasks from earlier days */}
          {carryOverTasks.length > 0 && (
            <section className="rounded-2xl bg-[#FFFDF8] border border-[#C7D5E8] p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#1E4072]">
                  <Clock className="w-3.5 h-3.5" />
                  <span>
                    Carried over from earlier days ({carryOverTasks.length})
                  </span>
                </div>
                <button
                  onClick={() => openSection('E')}
                  className="text-[11px] font-medium text-[#1E4072] hover:underline cursor-pointer"
                >
                  Open Execution
                </button>
              </div>
              <div className="divide-y divide-[#F3EFE6]">
                {carryOverTasks.slice(0, 4).map((item) => (
                  <div
                    key={`${item.fromDateKey}-${item.action.id}`}
                    className="py-2 first:pt-0 last:pb-0 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="font-medium text-[#102038] truncate">{item.action.text}</div>
                      <div className="text-[11px] text-[#5A6678] flex flex-wrap items-center gap-1.5 mt-0.5">
                        <span>From {item.fromLabel}</span>
                        <span aria-hidden="true">·</span>
                        <span>{item.action.owner}</span>
                        {item.overdue && (
                          <span className="px-1.5 py-0.5 rounded bg-[#E3EAF4] text-[#0C1A30] text-[10px] font-semibold">
                            Overdue
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        onClick={() => onCompleteActionInDate(item.fromDateKey, item.action.id)}
                        className="px-2.5 py-1 rounded-lg bg-[#E3ECF7] text-[#143A6B] text-[11px] font-semibold hover:opacity-85 cursor-pointer inline-flex items-center gap-1"
                      >
                        <Check className="w-3 h-3" />
                        Done
                      </button>
                      <button
                        onClick={() =>
                          onPullActionToDate(item.fromDateKey, item.action.id, entry.dateKey)
                        }
                        className="px-2.5 py-1 rounded-lg bg-[#F2EDE3] text-[#102038] text-[11px] font-medium hover:bg-[#E4DDD0] cursor-pointer inline-flex items-center gap-1"
                      >
                        <CalendarPlus className="w-3 h-3" />
                        Move here
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Empty-state banner when a brand-new day has no logged entries */}
          {isCompletelyEmpty && (
            <section className="rounded-2xl bg-white border border-[#E4DDD0] p-8 text-center space-y-3">
              <div className="w-12 h-12 rounded-full bg-[#E9EFF8] text-[#1E4072] mx-auto flex items-center justify-center">
                <Mic className="w-5 h-5" />
              </div>
              <h2 className="font-display text-2xl font-semibold text-[#102038]">
                Tap the mic and tell me about your day.
              </h2>
              <p className="text-sm text-[#5A6678] max-w-md mx-auto">
                Speak naturally about Medical meetings, MLR approvals, budgets, decisions, or Sales follow-ups. KODE files each point into K, O, D, and E.
              </p>
              <div className="pt-2 flex flex-wrap justify-center gap-2.5">
                <button
                  onClick={() => onOpenVoice('free')}
                  className="px-5 h-11 rounded-xl font-semibold text-sm text-[#0C1A30] inline-flex items-center gap-2 cursor-pointer"
                  style={{ background: 'linear-gradient(180deg, #FCF9F2 0%, #E5DDD0 100%)' }}
                >
                  <Mic className="w-4 h-4" />
                  Start voice log
                </button>
                <button
                  onClick={() => onOpenVoice('guided')}
                  className="px-5 h-11 rounded-xl border border-[#E4DDD0] bg-[#FAF7F1] text-sm font-medium text-[#102038] inline-flex items-center gap-2 cursor-pointer hover:border-[#2C528C]"
                >
                  <Sparkles className="w-4 h-4 text-[#1E4072]" />
                  Use guided template
                </button>
              </div>
            </section>
          )}

          {/* 4 Dedicated KODE Section Cards (tap any card to open its full screen) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <button
              onClick={() => openSection('K')}
              className="text-left rounded-2xl bg-white border border-[#E4DDD0] hover:border-[#2C528C] p-5 space-y-3 transition-colors cursor-pointer group"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-full bg-[#0C1A30] text-[#F1ECE0] flex items-center justify-center font-display text-lg font-bold shrink-0">
                    K
                  </div>
                  <div>
                    <div className="text-base font-semibold text-[#102038]">KPIs & Market Pulse</div>
                    <div className="text-xs text-[#5A6678]">
                      {selectedBrandId === 'all'
                        ? `${brands.length} brands · ${brands.reduce((s, b) => s + b.competitors.length, 0)} competitors`
                        : `${brandMap[selectedBrandId]?.competitors.length ?? 0} competitors tracked`}
                    </div>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-[#8792A2] group-hover:text-[#1E4072] transition-colors" />
              </div>
              <div className="text-xs text-[#5A6678] border-t border-[#F3EFE6] pt-2.5 space-y-1">
                {visibleKpis.slice(0, 2).map((k) => (
                  <div key={k.brandId} className="flex items-center justify-between tabular-nums">
                    <span className="font-medium text-[#102038]">{brandMap[k.brandId]?.name}</span>
                    <span className={k.rxTrendPct >= 0 ? 'text-[#143A6B] font-semibold' : 'text-[#0C1A30] font-semibold'}>
                      ₹{k.salesActualCr} Cr · {k.rxTrendPct >= 0 ? '▲' : '▼'} {Math.abs(k.rxTrendPct)}% Rx
                    </span>
                  </div>
                ))}
              </div>
            </button>

            <button
              onClick={() => openSection('O')}
              className="text-left rounded-2xl bg-white border border-[#E4DDD0] hover:border-[#2C528C] p-5 space-y-3 transition-colors cursor-pointer group"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-full bg-[#0C1A30] text-[#F1ECE0] flex items-center justify-center font-display text-lg font-bold shrink-0">
                    O
                  </div>
                  <div>
                    <div className="text-base font-semibold text-[#102038]">Operations & Approvals</div>
                    <div className="text-xs text-[#5A6678]">
                      {visibleApprovals.length} approvals · {openAsksCount} open asks
                      {agingApprovalsCount > 0 && (
                        <span className="text-[#1E4072] font-semibold"> · {agingApprovalsCount} aging</span>
                      )}
                    </div>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-[#8792A2] group-hover:text-[#1E4072] transition-colors" />
              </div>
              <div className="text-xs text-[#5A6678] border-t border-[#F3EFE6] pt-2.5 flex items-center justify-between tabular-nums">
                <span>Budget committed today</span>
                <span className="font-semibold text-[#102038]">
                  {formatInr(entry.budgetCommittedInr)}
                </span>
              </div>
            </button>

            <button
              onClick={() => openSection('D')}
              className="text-left rounded-2xl bg-white border border-[#E4DDD0] hover:border-[#2C528C] p-5 space-y-3 transition-colors cursor-pointer group"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-full bg-[#0C1A30] text-[#F1ECE0] flex items-center justify-center font-display text-lg font-bold shrink-0">
                    D
                  </div>
                  <div>
                    <div className="text-base font-semibold text-[#102038]">Decisions & Insights</div>
                    <div className="text-xs text-[#5A6678]">
                      {visibleDecisions.length} decisions logged
                    </div>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-[#8792A2] group-hover:text-[#1E4072] transition-colors" />
              </div>
              <div className="text-xs text-[#5A6678] border-t border-[#F3EFE6] pt-2.5 truncate">
                {visibleDecisions[0]?.decision || entry.kolInsight || 'Tap to log decisions, field & KOL insights'}
              </div>
            </button>

            <button
              onClick={() => openSection('E')}
              className="text-left rounded-2xl bg-white border border-[#E4DDD0] hover:border-[#2C528C] p-5 space-y-3 transition-colors cursor-pointer group"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-full bg-[#0C1A30] text-[#F1ECE0] flex items-center justify-center font-display text-lg font-bold shrink-0">
                    E
                  </div>
                  <div>
                    <div className="text-base font-semibold text-[#102038]">Execution & Follow-ups</div>
                    <div className="text-xs text-[#5A6678]">
                      {visibleActions.filter((a) => !a.done).length} due · {visibleActions.filter((a) => a.done).length} done
                      {overdueActionsCount > 0 && (
                        <span className="text-[#0C1A30] font-semibold"> · {overdueActionsCount} overdue</span>
                      )}
                    </div>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-[#8792A2] group-hover:text-[#1E4072] transition-colors" />
              </div>
              <div className="text-xs text-[#5A6678] border-t border-[#F3EFE6] pt-2.5 truncate">
                {visibleActions.find((a) => !a.done)?.text || entry.waitingOn || 'All clear — tap to add follow-ups or wrap-up'}
              </div>
            </button>
          </div>
        </div>
      )}

      {/* Single-Section Full-Screen View Header */}
      {activeSection !== 'overview' && (
        <div className="flex items-center justify-between gap-3">
          <button
            onClick={() => openSection('overview')}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#5A6678] hover:text-[#102038] cursor-pointer min-h-[40px]"
          >
            <ArrowLeft className="w-4 h-4" />
            All KODE sections
          </button>
          <span className="text-xs text-[#5A6678]">
            {SECTION_META[activeSection].subtitle}
          </span>
        </div>
      )}

      {/* Dedicated Full-Width Container for Active Section */}
      {activeSection !== 'overview' && (
      <div className="space-y-5">
        {/* K · KPIs & Market Pulse */}
        {activeSection === 'K' && (
        <section
          id="section-K"
          className="rounded-2xl bg-white border border-[#E4DDD0] p-5 sm:p-6 space-y-4 scroll-mt-20"
        >
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#EFEAE0]">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-full bg-[#0C1A30] text-[#F1ECE0] flex items-center justify-center font-display text-lg font-bold shrink-0">
                K
              </div>
              <div>
                <h2 className="text-base font-semibold text-[#102038] leading-tight">
                  KPIs & Market Pulse
                </h2>
                <p className="text-xs text-[#5A6678]">
                  {selectedBrandId === 'all'
                    ? `${brands.length} brands stacked`
                    : `${brandMap[selectedBrandId]?.dataSource ?? 'IQVIA'} snapshot`}
                </p>
              </div>
            </div>
            <button
              onClick={() => onOpenVoice('free')}
              className="text-xs font-medium text-[#1E4072] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Log update
            </button>
          </div>

          {selectedBrandId === 'all' ? (
            /* All Brands Compact Matrix (Screen 07) */
            <div className="space-y-4">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="text-[#5A6678] border-b border-[#EFEAE0]">
                      <th className="py-2 font-medium">Brand</th>
                      <th className="py-2 font-medium">Sales vs Tgt</th>
                      <th className="py-2 font-medium">Share</th>
                      <th className="py-2 font-medium text-right">Rx Trend</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F3EFE6]">
                    {visibleKpis.map((kpi) => {
                      const brand = brandMap[kpi.brandId];
                      if (!brand) return null;
                      const salesProg = renderProgressBar(kpi.salesActualCr, kpi.salesTargetCr);
                      return (
                        <tr
                          key={kpi.brandId}
                          onClick={() => onSelectBrandId(kpi.brandId)}
                          className="hover:bg-[#FAF7F1] cursor-pointer transition-colors"
                        >
                          <td className="py-2.5 font-semibold text-[#102038] whitespace-nowrap">
                            {brand.name}
                          </td>
                          <td className="py-2.5 font-mono tabular-nums text-[#102038] min-w-[150px]">
                            <div className="flex items-center justify-between gap-2 text-[11px]">
                              <span>
                                ₹{kpi.salesActualCr} / {kpi.salesTargetCr} Cr
                              </span>
                              <span className={`font-semibold ${salesProg.textColor}`}>
                                {salesProg.pct}%
                              </span>
                            </div>
                            <div className="mt-1 h-1.5 w-full rounded-full bg-[#EFEAE0] overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all ${salesProg.barColor}`}
                                style={{ width: `${salesProg.widthPct}%` }}
                              />
                            </div>
                          </td>
                          <td className="py-2.5 font-mono tabular-nums text-[#102038]">
                            {kpi.marketShareActualPct}%
                          </td>
                          <td
                            className={`py-2.5 font-mono tabular-nums text-right font-semibold ${
                              kpi.rxTrendPct >= 0 ? 'text-[#143A6B]' : 'text-[#0C1A30]'
                            }`}
                          >
                            {kpi.rxTrendPct >= 0 ? '▲' : '▼'} {Math.abs(kpi.rxTrendPct)}%
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Brief "What moved & why" summary */}
              {visibleKpis.some((k) => k.whatMovedAndWhy) && (
                <div className="space-y-2 pt-1">
                  {visibleKpis
                    .filter((k) => k.whatMovedAndWhy)
                    .map((k) => (
                      <div
                        key={k.brandId}
                        className="flex items-start justify-between gap-2 text-xs text-[#5A6678] leading-relaxed"
                      >
                        <div>
                          <span className="font-semibold text-[#102038]">
                            {brandMap[k.brandId]?.name}:
                          </span>{' '}
                          {k.whatMovedAndWhy}
                        </div>
                        <button
                          onClick={() =>
                            setQuickEditTarget({
                              kind: 'kpi_note',
                              brandId: k.brandId,
                              brandName: brandMap[k.brandId]?.name ?? k.brandId,
                              label: `${brandMap[k.brandId]?.name ?? ''} note`,
                              currentText: k.whatMovedAndWhy,
                            })
                          }
                          aria-label={`Voice edit ${brandMap[k.brandId]?.name ?? ''} note`}
                          title="Voice edit note"
                          className="p-1 rounded-md text-[#1E4072] hover:bg-[#E9EFF8] shrink-0 cursor-pointer"
                        >
                          <Mic className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                </div>
              )}

              {/* Quick Tracked Competitors strip in All brands view */}
              <div className="pt-3 border-t border-[#F3EFE6] space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold tracking-wider uppercase text-[#5A6678]">
                    Tracked competitors
                  </span>
                  <button
                    onClick={() => {
                      setNewCompetitorBrandId(brands[0]?.id ?? '');
                      setShowAddCompetitor((v) => !v);
                    }}
                    className="text-xs font-medium text-[#1E4072] hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Competitor
                  </button>
                </div>

                {showAddCompetitor && (
                  <div className="rounded-xl bg-[#FAF7F1] border border-[#E4DDD0] p-3 space-y-2">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <select
                        value={newCompetitorBrandId || brands[0]?.id || ''}
                        onChange={(e) => setNewCompetitorBrandId(e.target.value)}
                        className="h-9 rounded-lg bg-white border border-[#E4DDD0] px-2.5 text-xs"
                      >
                        {brands.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.name}
                          </option>
                        ))}
                      </select>
                      <input
                        value={newCompetitorName}
                        onChange={(e) => setNewCompetitorName(e.target.value)}
                        onKeyDown={(e) =>
                          e.key === 'Enter' &&
                          handleAddCompetitorBrand(newCompetitorBrandId || brands[0]?.id || '')
                        }
                        placeholder="Competitor brand name"
                        className="sm:col-span-2 h-9 rounded-lg bg-white border border-[#E4DDD0] px-3 text-xs focus:outline-none focus:border-[#2C528C]"
                      />
                    </div>
                    <div className="flex justify-end gap-2">
                      <button
                        onClick={() => setShowAddCompetitor(false)}
                        className="px-3 py-1.5 text-xs text-[#5A6678] cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        onClick={() =>
                          handleAddCompetitorBrand(newCompetitorBrandId || brands[0]?.id || '')
                        }
                        className="px-3 py-1.5 rounded-lg bg-[#0C1A30] text-white text-xs font-medium cursor-pointer"
                      >
                        Add competitor
                      </button>
                    </div>
                  </div>
                )}

                <div className="space-y-1.5">
                  {brands.map((b) => (
                    <div key={b.id} className="flex flex-wrap items-center gap-1.5 text-xs">
                      <span className="font-semibold text-[#102038] mr-1">{b.name}:</span>
                      {b.competitors.length > 0 ? (
                        b.competitors.map((comp) => (
                          <span
                            key={comp}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#F2EDE3] text-[#102038] text-[11px]"
                          >
                            {comp}
                            <button
                              onClick={() => handleRemoveCompetitorBrand(b.id, comp)}
                              aria-label={`Remove ${comp} from ${b.name}`}
                              className="text-[#5A6678] hover:text-[#0C1A30] cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </span>
                        ))
                      ) : (
                        <span className="text-[11px] text-[#8792A2]">None added</span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            /* Single Brand Detailed KPI Card with Target vs Actual Progress Bars */
            visibleKpis.map((kpi) => {
              const salesBar = renderProgressBar(kpi.salesActualCr, kpi.salesTargetCr);
              const shareBar = renderProgressBar(
                kpi.marketShareActualPct,
                kpi.marketShareTargetPct
              );
              const rxBar = renderProgressBar(kpi.rxActualK, kpi.rxTargetK);
              return (
              <div key={kpi.brandId} className="space-y-4">
                <div className="space-y-3 rounded-xl bg-[#FAF7F1] border border-[#EFEAE0] p-4">
                  <div className="text-[11px] font-semibold tracking-wider uppercase text-[#5A6678]">
                    Cycle-to-date target vs actual
                  </div>
                  {[
                    {
                      label: 'Sales (₹ Cr)',
                      targetDisplay: `₹${kpi.salesTargetCr} Cr`,
                      value: kpi.salesActualCr,
                      field: 'salesActualCr' as const,
                      step: '0.05',
                      trendLabel: `${kpi.salesTrendPct >= 0 ? '▲' : '▼'} ${Math.abs(kpi.salesTrendPct)}%`,
                      trendUp: kpi.salesTrendPct >= 0,
                      bar: salesBar,
                    },
                    {
                      label: 'Market share (%)',
                      targetDisplay: `${kpi.marketShareTargetPct}%`,
                      value: kpi.marketShareActualPct,
                      field: 'marketShareActualPct' as const,
                      step: '0.1',
                      trendLabel: `${kpi.marketShareDeltaPt >= 0 ? '▲' : '▼'} ${Math.abs(kpi.marketShareDeltaPt)} pt`,
                      trendUp: kpi.marketShareDeltaPt >= 0,
                      bar: shareBar,
                    },
                    {
                      label: 'Rx volume (k)',
                      targetDisplay: `${kpi.rxTargetK}k`,
                      value: kpi.rxActualK,
                      field: 'rxActualK' as const,
                      step: '0.1',
                      trendLabel: `${kpi.rxTrendPct >= 0 ? '▲' : '▼'} ${Math.abs(kpi.rxTrendPct)}%`,
                      trendUp: kpi.rxTrendPct >= 0,
                      bar: rxBar,
                    },
                  ].map((row) => (
                    <div key={row.field} className="space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-medium text-[#102038]">{row.label}</span>
                        <div className="flex items-center gap-2 font-mono tabular-nums">
                          <label className="sr-only">{row.label} actual</label>
                          <input
                            type="number"
                            step={row.step}
                            min="0"
                            value={row.value}
                            onChange={(e) =>
                              handleUpdateKpiActual(kpi.brandId, row.field, e.target.value)
                            }
                            className="w-20 h-7 text-right rounded-lg bg-white border border-[#E4DDD0] px-2 text-xs font-semibold text-[#102038] focus:outline-none focus:border-[#2C528C]"
                          />
                          <span className="text-[#5A6678] text-[11px]">/ {row.targetDisplay}</span>
                          <span
                            className={`text-[11px] font-semibold w-14 text-right ${
                              row.trendUp ? 'text-[#143A6B]' : 'text-[#0C1A30]'
                            }`}
                          >
                            {row.trendLabel}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="flex-1 h-2 rounded-full bg-[#E4DDD0] overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${row.bar.barColor}`}
                            style={{ width: `${row.bar.widthPct}%` }}
                          />
                        </div>
                        <span
                          className={`text-[11px] font-mono font-semibold tabular-nums w-10 text-right ${row.bar.textColor}`}
                        >
                          {row.bar.pct}%
                        </span>
                      </div>
                    </div>
                  ))}
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-[11px] font-semibold tracking-wider uppercase text-[#5A6678]">
                      What moved & why
                    </label>
                    <button
                      onClick={() =>
                        setQuickEditTarget({
                          kind: 'kpi_note',
                          brandId: kpi.brandId,
                          brandName: brandMap[kpi.brandId]?.name ?? kpi.brandId,
                          label: `${brandMap[kpi.brandId]?.name ?? ''} note`,
                          currentText: kpi.whatMovedAndWhy,
                        })
                      }
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-[#1E4072] hover:underline cursor-pointer"
                    >
                      <Mic className="w-3 h-3" />
                      Voice edit
                    </button>
                  </div>
                  <textarea
                    rows={2}
                    value={kpi.whatMovedAndWhy}
                    onChange={(e) => {
                      const val = e.target.value;
                      onUpdateEntry((prev) => ({
                        ...prev,
                        kpis: prev.kpis.map((item) =>
                          item.brandId === kpi.brandId ? { ...item, whatMovedAndWhy: val } : item
                        ),
                      }));
                    }}
                    placeholder="Capture sales dips, stock-outs, or CME lifts"
                    className="w-full rounded-xl bg-[#FAF7F1] border border-[#E4DDD0] p-3 text-xs text-[#102038] focus:outline-none focus:border-[#2C528C]"
                  />
                </div>

                {/* Tracked Competitors for this Brand */}
                <div className="pt-2 border-t border-[#F3EFE6] space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold tracking-wider uppercase text-[#5A6678]">
                      Tracked competitors ({brandMap[kpi.brandId]?.competitors.length ?? 0})
                    </span>
                    <button
                      onClick={() => setShowAddCompetitor((v) => !v)}
                      className="text-xs font-medium text-[#1E4072] hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Competitor
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {(brandMap[kpi.brandId]?.competitors ?? []).map((comp) => (
                      <span
                        key={comp}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F2EDE3] text-xs font-medium text-[#102038]"
                      >
                        {comp}
                        <button
                          onClick={() => handleRemoveCompetitorBrand(kpi.brandId, comp)}
                          aria-label={`Remove ${comp}`}
                          className="text-[#5A6678] hover:text-[#0C1A30] cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                    {(brandMap[kpi.brandId]?.competitors.length ?? 0) === 0 && (
                      <span className="text-xs text-[#8792A2]">No competitors added yet.</span>
                    )}
                  </div>

                  {showAddCompetitor && (
                    <div className="flex gap-2 pt-1">
                      <input
                        value={newCompetitorName}
                        onChange={(e) => setNewCompetitorName(e.target.value)}
                        onKeyDown={(e) =>
                          e.key === 'Enter' && handleAddCompetitorBrand(kpi.brandId)
                        }
                        placeholder="Add competitor brand (e.g. Metforza SR)"
                        className="flex-1 h-9 rounded-lg bg-[#FAF7F1] border border-[#E4DDD0] px-3 text-xs focus:outline-none focus:border-[#2C528C]"
                      />
                      <button
                        onClick={() => handleAddCompetitorBrand(kpi.brandId)}
                        className="px-3.5 h-9 rounded-lg bg-[#0C1A30] text-white text-xs font-medium cursor-pointer"
                      >
                        Add
                      </button>
                    </div>
                  )}
                </div>

                {/* Competitor Moves interactive filter + add move */}
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="text-[11px] font-semibold tracking-wider uppercase text-[#5A6678]">
                      Competitor moves
                    </span>
                    <button
                      onClick={() => setShowAddMove((v) => !v)}
                      className="text-xs font-medium text-[#1E4072] hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Log move
                    </button>
                  </div>

                  {showAddMove && (
                    <div className="rounded-xl bg-[#FAF7F1] border border-[#E4DDD0] p-3 space-y-2 mb-3">
                      <div className="grid grid-cols-2 gap-2">
                        <select
                          value={newMoveType}
                          onChange={(e) => setNewMoveType(e.target.value as CompetitorMoveType)}
                          className="h-9 rounded-lg bg-white border border-[#E4DDD0] px-2.5 text-xs"
                        >
                          {COMPETITOR_MOVES.map((m) => (
                            <option key={m} value={m}>
                              {m}
                            </option>
                          ))}
                        </select>
                        <select
                          value={newMoveCompetitor}
                          onChange={(e) => setNewMoveCompetitor(e.target.value)}
                          className="h-9 rounded-lg bg-white border border-[#E4DDD0] px-2.5 text-xs"
                        >
                          <option value="">Any / general</option>
                          {(brandMap[kpi.brandId]?.competitors ?? []).map((comp) => (
                            <option key={comp} value={comp}>
                              {comp}
                            </option>
                          ))}
                        </select>
                      </div>
                      <input
                        value={newMoveDetail}
                        onChange={(e) => setNewMoveDetail(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && handleAddCompetitorMove(kpi.brandId)}
                        placeholder="What happened? (e.g. 8+2 scheme in West zone)"
                        className="w-full h-9 rounded-lg bg-white border border-[#E4DDD0] px-3 text-xs focus:outline-none focus:border-[#2C528C]"
                      />
                      <div className="flex justify-end gap-2">
                        <button
                          onClick={() => setShowAddMove(false)}
                          className="px-3 py-1.5 text-xs text-[#5A6678] cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          onClick={() => handleAddCompetitorMove(kpi.brandId)}
                          className="px-3 py-1.5 rounded-lg bg-[#0C1A30] text-white text-xs font-medium cursor-pointer"
                        >
                          Save move
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap gap-1.5 mb-2.5">
                    {(['All', ...COMPETITOR_MOVES] as const).map((move) => (
                      <button
                        key={move}
                        onClick={() => setActiveMoveFilter(move)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                          activeMoveFilter === move
                            ? 'bg-[#0C1A30] text-white'
                            : 'bg-[#F2EDE3] text-[#5A6678] hover:text-[#102038]'
                        }`}
                      >
                        {move}
                      </button>
                    ))}
                  </div>
                  <div className="space-y-1.5">
                    {kpi.competitorMoves
                      .map((m, origIdx) => ({ m, origIdx }))
                      .filter(({ m }) => activeMoveFilter === 'All' || m.type === activeMoveFilter)
                      .map(({ m, origIdx }) => (
                        <div
                          key={origIdx}
                          className="text-xs text-[#102038] flex items-baseline justify-between gap-2 py-1 border-b border-[#F3EFE6] last:border-b-0 group"
                        >
                          <div className="flex items-baseline gap-2 min-w-0">
                            <span className="font-semibold text-[#1E4072] shrink-0">{m.type}</span>
                            <span>{m.detail}</span>
                          </div>
                          <button
                            onClick={() => handleRemoveCompetitorMove(kpi.brandId, origIdx)}
                            aria-label="Delete competitor move"
                            className="opacity-0 group-hover:opacity-100 text-[#8792A2] hover:text-[#0C1A30] shrink-0 cursor-pointer transition-opacity"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    {kpi.competitorMoves.filter(
                      (m) => activeMoveFilter === 'All' || m.type === activeMoveFilter
                    ).length === 0 && (
                      <p className="text-xs text-[#5A6678]">No moves logged for this filter yet.</p>
                    )}
                  </div>
                </div>
              </div>
              );
            })
          )}
        </section>
        )}

        {/* O · Operations & Approvals (Screen 09) */}
        {activeSection === 'O' && (
        <section
          id="section-O"
          className="rounded-2xl bg-white border border-[#E4DDD0] p-5 sm:p-6 space-y-4 scroll-mt-20"
        >
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#EFEAE0]">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-full bg-[#0C1A30] text-[#F1ECE0] flex items-center justify-center font-display text-lg font-bold shrink-0">
                O
              </div>
              <div>
                <h2 className="text-base font-semibold text-[#102038] leading-tight">
                  Operations & Approvals
                </h2>
                <p className="text-xs text-[#5A6678]">
                  {visibleApprovals.length} items · {openAsksCount} open asks
                </p>
              </div>
            </div>
            <button
              onClick={() => setShowAddApproval((v) => !v)}
              className="text-xs font-medium text-[#1E4072] hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Item
            </button>
          </div>

          {showAddApproval && (
            <div className="rounded-xl bg-[#FAF7F1] border border-[#E4DDD0] p-3 space-y-2">
              <input
                value={newAprItem}
                onChange={(e) => setNewAprItem(e.target.value)}
                placeholder="Approval item (e.g. Digital HbA1c banner)"
                className="w-full h-9 rounded-lg bg-white border border-[#E4DDD0] px-3 text-xs"
              />
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  value={newAprMlr}
                  onChange={(e) => setNewAprMlr(e.target.value)}
                  placeholder="MLR / Medical"
                  className="h-9 rounded-lg bg-white border border-[#E4DDD0] px-3 text-xs"
                />
                <input
                  value={newAprAgency}
                  onChange={(e) => setNewAprAgency(e.target.value)}
                  placeholder="Agency"
                  className="h-9 rounded-lg bg-white border border-[#E4DDD0] px-3 text-xs"
                />
                <input
                  type="date"
                  value={newAprSubmittedDate}
                  onChange={(e) => setNewAprSubmittedDate(e.target.value)}
                  aria-label="Submitted date"
                  className="h-9 rounded-lg bg-white border border-[#E4DDD0] px-2.5 text-xs"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  onClick={() => setShowAddApproval(false)}
                  className="px-3 py-1.5 text-xs text-[#5A6678] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  onClick={handleAddApproval}
                  className="px-3 py-1.5 rounded-lg bg-[#0C1A30] text-white text-xs font-medium cursor-pointer"
                >
                  Add tracker row
                </button>
              </div>
            </div>
          )}

          {/* Approval Tracker with MLR Aging Highlights */}
          {visibleApprovals.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="text-[#5A6678] border-b border-[#EFEAE0]">
                    <th className="py-2 font-medium">Item</th>
                    <th className="py-2 font-medium">MLR</th>
                    <th className="py-2 font-medium">Agency</th>
                    <th className="py-2 font-medium">Aging</th>
                    <th className="py-2 font-medium text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F3EFE6]">
                  {visibleApprovals.map((apr) => {
                    const ageDays = getApprovalAge(apr);
                    const ageBadgeStyle =
                      ageDays >= 7
                        ? 'bg-[#E3EAF4] text-[#0C1A30]'
                        : ageDays >= 3
                          ? 'bg-[#E8EFF8] text-[#1E4072]'
                          : 'bg-[#F2EDE3] text-[#5A6678]';
                    return (
                      <tr key={apr.id}>
                        <td className="py-2.5 pr-2">
                          <div className="font-medium text-[#102038]">{apr.item}</div>
                          {selectedBrandId === 'all' && renderBrandLabels(apr.brandIds)}
                        </td>
                        <td className="py-2.5 pr-2 text-[#5A6678] whitespace-nowrap">
                          {apr.mlrOwner}
                        </td>
                        <td className="py-2.5 pr-2 text-[#5A6678] whitespace-nowrap">
                          {apr.agency}
                        </td>
                        <td className="py-2.5 pr-2 whitespace-nowrap">
                          {apr.status === 'Approved' ? (
                            <span className="text-[11px] text-[#143A6B]">Cleared</span>
                          ) : (
                            <span
                              title={`Submitted ${apr.submittedDate || entry.dateKey}`}
                              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold tabular-nums ${ageBadgeStyle}`}
                            >
                              {ageDays >= 7 && <AlertTriangle className="w-3 h-3" />}
                              {ageDays === 0 ? 'Today' : `${ageDays}d`}
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              onClick={() =>
                                setQuickEditTarget({
                                  kind: 'approval',
                                  id: apr.id,
                                  label: `Approval · ${apr.item}`,
                                  item: apr.item,
                                  mlrOwner: apr.mlrOwner,
                                  agency: apr.agency,
                                  status: apr.status,
                                  brandNames: getBrandNames(apr.brandIds),
                                })
                              }
                              aria-label={`Voice edit ${apr.item}`}
                              title="Voice edit approval"
                              className="p-1 rounded-md text-[#1E4072] hover:bg-[#E9EFF8] cursor-pointer"
                            >
                              <Mic className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => cycleApprovalStatus(apr.id)}
                              title="Tap to change status"
                              className={`px-2 py-1 rounded-md text-[11px] font-semibold cursor-pointer transition-opacity hover:opacity-80 ${STATUS_STYLE[apr.status]}`}
                            >
                              {apr.status}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-xs text-[#5A6678]">No MLR or agency items tracked today yet.</p>
          )}

          {/* Budget Committed Today */}
          <div className="rounded-xl bg-[#FAF7F1] border border-[#EFEAE0] p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="budget-today"
                className="text-[11px] font-semibold tracking-wider uppercase text-[#5A6678]"
              >
                Budget committed today
              </label>
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-mono text-[#5A6678]">₹</span>
                <input
                  id="budget-today"
                  type="text"
                  inputMode="numeric"
                  value={budgetDraft}
                  onChange={(e) => setBudgetDraft(e.target.value)}
                  onBlur={handleSaveBudget}
                  onKeyDown={(e) => e.key === 'Enter' && handleSaveBudget()}
                  className="w-28 text-right font-mono tabular-nums text-sm font-semibold text-[#102038] bg-white border border-[#E4DDD0] rounded-lg px-2 py-1 focus:outline-none focus:border-[#2C528C]"
                />
              </div>
            </div>
            <div className="h-1.5 rounded-full bg-[#E4DDD0] overflow-hidden">
              <div
                className="h-full bg-[#2C528C] rounded-full transition-all"
                style={{ width: `${Math.max(budgetPct, entry.budgetCommittedInr > 0 ? 4 : 0)}%` }}
              />
            </div>
            <div className="text-[11px] text-[#5A6678] flex justify-between tabular-nums">
              <span>{formatInr(entry.budgetCommittedInr)} logged today</span>
              <span>Cycle cap: {formatInr(teamContacts.approvedCycleBudgetInr)}</span>
            </div>
          </div>

          {/* Cross-Functional Asks grouped by team (one Medical meeting covers every brand!) */}
          <div className="pt-1 space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#102038]">
                Points to ask · {doneAsksCount} of {visibleAsks.length} done
              </h3>
              <button
                onClick={() => setShowAddAsk((v) => !v)}
                className="text-xs font-medium text-[#1E4072] hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Ask
              </button>
            </div>

            {showAddAsk && (
              <div className="rounded-xl bg-[#FAF7F1] border border-[#E4DDD0] p-3 space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={newAskTeam}
                    onChange={(e) => setNewAskTeam(e.target.value as AskTeam)}
                    className="h-9 rounded-lg bg-white border border-[#E4DDD0] px-2.5 text-xs"
                  >
                    {ASK_TEAMS.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                  <select
                    value={newAskBrandId}
                    onChange={(e) => setNewAskBrandId(e.target.value)}
                    className="h-9 rounded-lg bg-white border border-[#E4DDD0] px-2.5 text-xs"
                  >
                    {brands.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
                <input
                  value={newAskText}
                  onChange={(e) => setNewAskText(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleAddAsk()}
                  placeholder="Point to raise in meeting"
                  className="w-full h-9 rounded-lg bg-white border border-[#E4DDD0] px-3 text-xs"
                />
                <div className="flex justify-end gap-2">
                  <button
                    onClick={() => setShowAddAsk(false)}
                    className="px-3 py-1.5 text-xs text-[#5A6678] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleAddAsk}
                    className="px-3 py-1.5 rounded-lg bg-[#0C1A30] text-white text-xs font-medium cursor-pointer"
                  >
                    Add point
                  </button>
                </div>
              </div>
            )}

            <div className="divide-y divide-[#F3EFE6]">
              {ASK_TEAMS.map((team) => {
                const items = visibleAsks.filter((a) => a.team === team);
                if (items.length === 0) return null;
                const open = expandedTeams[team];
                return (
                  <div key={team} className="py-2 first:pt-0">
                    <button
                      onClick={() =>
                        setExpandedTeams((prev) => ({ ...prev, [team]: !prev[team] }))
                      }
                      className="w-full flex items-center justify-between text-left py-1 cursor-pointer"
                    >
                      <span className="text-xs font-semibold text-[#102038]">
                        {team}{' '}
                        <span className="text-[#5A6678] font-normal">
                          · {items.filter((i) => !i.done).length} open
                        </span>
                      </span>
                      {open ? (
                        <ChevronDown className="w-3.5 h-3.5 text-[#5A6678]" />
                      ) : (
                        <ChevronRight className="w-3.5 h-3.5 text-[#5A6678]" />
                      )}
                    </button>
                    {open && (
                      <div className="mt-1 space-y-1.5">
                        {items.map((ask) => (
                          <div
                            key={ask.id}
                            className="flex items-start gap-2.5 py-1 hover:bg-[#FAF7F1] rounded-lg px-1 -mx-1 transition-colors"
                          >
                            <button
                              onClick={() =>
                                onUpdateEntry((prev) => ({
                                  ...prev,
                                  asks: prev.asks.map((a) =>
                                    a.id === ask.id ? { ...a, done: !a.done } : a
                                  ),
                                }))
                              }
                              aria-label={ask.done ? 'Mark ask open' : 'Mark ask done'}
                              className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 cursor-pointer ${
                                ask.done
                                  ? 'bg-[#143A6B] border-[#143A6B] text-white'
                                  : 'border-[#C9C1B2] bg-white'
                              }`}
                            >
                              {ask.done && <Check className="w-3 h-3" />}
                            </button>
                            <div className="min-w-0 flex-1">
                              <div
                                className={`text-xs ${
                                  ask.done ? 'line-through text-[#8792A2]' : 'text-[#102038]'
                                }`}
                              >
                                {ask.text}
                              </div>
                              {selectedBrandId === 'all' && renderBrandLabels(ask.brandIds)}
                            </div>
                            <button
                              onClick={() =>
                                setQuickEditTarget({
                                  kind: 'ask',
                                  id: ask.id,
                                  label: `${ask.team} ask`,
                                  team: ask.team,
                                  text: ask.text,
                                  brandNames: getBrandNames(ask.brandIds),
                                })
                              }
                              aria-label={`Voice edit ask ${ask.text}`}
                              title="Voice edit ask"
                              className="p-1 rounded-md text-[#1E4072] hover:bg-[#E9EFF8] shrink-0 cursor-pointer"
                            >
                              <Mic className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>
        )}

        {/* D · Decisions & Insights (Screen 10) */}
        {activeSection === 'D' && (
        <section
          id="section-D"
          className="rounded-2xl bg-white border border-[#E4DDD0] p-5 sm:p-6 space-y-4 scroll-mt-20"
        >
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#EFEAE0]">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-full bg-[#0C1A30] text-[#F1ECE0] flex items-center justify-center font-display text-lg font-bold shrink-0">
                D
              </div>
              <div>
                <h2 className="text-base font-semibold text-[#102038] leading-tight">
                  Decisions & Insights
                </h2>
                <p className="text-xs text-[#5A6678]">
                  {visibleDecisions.length} decisions logged
                </p>
              </div>
            </div>
            <button
              onClick={() => setShowAddDecision((v) => !v)}
              className="text-xs font-medium text-[#1E4072] hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Decision
            </button>
          </div>

          {showAddDecision && (
            <div className="rounded-xl bg-[#FAF7F1] border border-[#E4DDD0] p-3 space-y-2">
              <input
                value={newDecTitle}
                onChange={(e) => setNewDecTitle(e.target.value)}
                placeholder="Decision made"
                className="w-full h-9 rounded-lg bg-white border border-[#E4DDD0] px-3 text-xs"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  value={newDecWhy}
                  onChange={(e) => setNewDecWhy(e.target.value)}
                  placeholder="Why"
                  className="h-9 rounded-lg bg-white border border-[#E4DDD0] px-3 text-xs"
                />
                <input
                  value={newDecAgreed}
                  onChange={(e) => setNewDecAgreed(e.target.value)}
                  placeholder="Agreed by"
                  className="h-9 rounded-lg bg-white border border-[#E4DDD0] px-3 text-xs"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  onClick={() => setShowAddDecision(false)}
                  className="px-3 py-1.5 text-xs text-[#5A6678] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  onClick={handleAddDecision}
                  className="px-3 py-1.5 rounded-lg bg-[#0C1A30] text-white text-xs font-medium cursor-pointer"
                >
                  Save decision
                </button>
              </div>
            </div>
          )}

          {visibleDecisions.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="text-[#5A6678] border-b border-[#EFEAE0]">
                    <th className="py-2 font-medium">Decision</th>
                    <th className="py-2 font-medium">Why</th>
                    <th className="py-2 font-medium text-right">Agreed by</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F3EFE6]">
                  {visibleDecisions.map((d) => (
                    <tr key={d.id}>
                      <td className="py-2.5 pr-2">
                        <div className="font-medium text-[#102038]">{d.decision}</div>
                        {selectedBrandId === 'all' && renderBrandLabels(d.brandIds)}
                      </td>
                      <td className="py-2.5 pr-2 text-[#5A6678]">{d.why}</td>
                      <td className="py-2.5 text-right text-[#102038] whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <span>{d.agreedBy}</span>
                          <button
                            onClick={() =>
                              setQuickEditTarget({
                                kind: 'decision',
                                id: d.id,
                                label: 'Decision',
                                decision: d.decision,
                                why: d.why,
                                agreedBy: d.agreedBy,
                                brandNames: getBrandNames(d.brandIds),
                              })
                            }
                            aria-label={`Voice edit decision ${d.decision}`}
                            title="Voice edit decision"
                            className="p-1 rounded-md text-[#1E4072] hover:bg-[#E9EFF8] cursor-pointer"
                          >
                            <Mic className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-xs text-[#5A6678]">No decisions recorded today yet.</p>
          )}

          <div className="grid grid-cols-1 gap-3 pt-1">
            <div>
              <label className="block text-[11px] font-semibold tracking-wider uppercase text-[#5A6678] mb-1">
                Field feedback
              </label>
              <textarea
                rows={2}
                value={entry.fieldFeedback}
                onChange={(e) =>
                  onUpdateEntry((prev) => ({ ...prev, fieldFeedback: e.target.value }))
                }
                placeholder="What are reps hearing from GPs, chemists, or stockists?"
                className="w-full rounded-xl bg-[#FAF7F1] border border-[#E4DDD0] p-3 text-xs text-[#102038] focus:outline-none focus:border-[#2C528C]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold tracking-wider uppercase text-[#5A6678] mb-1">
                KOL / Advisory insights
              </label>
              <textarea
                rows={2}
                value={entry.kolInsight}
                onChange={(e) => onUpdateEntry((prev) => ({ ...prev, kolInsight: e.target.value }))}
                placeholder="Key doctor asks, data gaps, or advisory board takeaways"
                className="w-full rounded-xl bg-[#FAF7F1] border border-[#E4DDD0] p-3 text-xs text-[#102038] focus:outline-none focus:border-[#2C528C]"
              />
            </div>
          </div>
        </section>
        )}

        {/* E · Execution & Follow-ups (Screen 10) */}
        {activeSection === 'E' && (
        <section
          id="section-E"
          className="rounded-2xl bg-white border border-[#E4DDD0] p-5 sm:p-6 space-y-4 scroll-mt-20"
        >
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#EFEAE0]">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-full bg-[#0C1A30] text-[#F1ECE0] flex items-center justify-center font-display text-lg font-bold shrink-0">
                E
              </div>
              <div>
                <h2 className="text-base font-semibold text-[#102038] leading-tight">
                  Execution & Follow-ups
                </h2>
                <p className="text-xs text-[#5A6678]">
                  {visibleActions.filter((a) => !a.done).length} due · {visibleActions.filter((a) => a.done).length} done
                </p>
              </div>
            </div>
            <button
              onClick={() => setShowAddAction((v) => !v)}
              className="text-xs font-medium text-[#1E4072] hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Action
            </button>
          </div>

          {showAddAction && (
            <div className="rounded-xl bg-[#FAF7F1] border border-[#E4DDD0] p-3 space-y-2">
              <input
                value={newActText}
                onChange={(e) => setNewActText(e.target.value)}
                placeholder="Next action"
                className="w-full h-9 rounded-lg bg-white border border-[#E4DDD0] px-3 text-xs"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  value={newActOwner}
                  onChange={(e) => setNewActOwner(e.target.value)}
                  placeholder="Owner"
                  className="h-9 rounded-lg bg-white border border-[#E4DDD0] px-3 text-xs"
                />
                <input
                  value={newActDue}
                  onChange={(e) => setNewActDue(e.target.value)}
                  placeholder="Due date (e.g. Fri 15 Jan)"
                  className="h-9 rounded-lg bg-white border border-[#E4DDD0] px-3 text-xs"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  onClick={() => setShowAddAction(false)}
                  className="px-3 py-1.5 text-xs text-[#5A6678] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  onClick={handleAddAction}
                  className="px-3 py-1.5 rounded-lg bg-[#0C1A30] text-white text-xs font-medium cursor-pointer"
                >
                  Add action
                </button>
              </div>
            </div>
          )}

          {carryOverTasks.length > 0 && (
            <div className="rounded-xl bg-[#FFFDF8] border border-[#C7D5E8] p-3.5 space-y-2">
              <div className="text-[11px] font-semibold tracking-wider uppercase text-[#1E4072] flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" />
                Carried over from earlier days ({carryOverTasks.length})
              </div>
              <div className="divide-y divide-[#F3EFE6]">
                {carryOverTasks.map((item) => (
                  <div
                    key={`${item.fromDateKey}-${item.action.id}`}
                    className="py-2 first:pt-0 last:pb-0 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="font-medium text-[#102038]">{item.action.text}</div>
                      <div className="text-[11px] text-[#5A6678] flex flex-wrap items-center gap-1.5 mt-0.5">
                        <span>From {item.fromLabel}</span>
                        <span>·</span>
                        <span>{item.action.owner}</span>
                        {item.overdue && (
                          <span className="px-1.5 py-0.5 rounded bg-[#E3EAF4] text-[#0C1A30] text-[10px] font-semibold">
                            Overdue
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        onClick={() => onCompleteActionInDate(item.fromDateKey, item.action.id)}
                        className="px-2.5 py-1 rounded-lg bg-[#E3ECF7] text-[#143A6B] text-[11px] font-semibold cursor-pointer inline-flex items-center gap-1"
                      >
                        <Check className="w-3 h-3" />
                        Done
                      </button>
                      <button
                        onClick={() =>
                          onPullActionToDate(item.fromDateKey, item.action.id, entry.dateKey)
                        }
                        className="px-2.5 py-1 rounded-lg bg-[#F2EDE3] text-[#102038] text-[11px] font-medium cursor-pointer inline-flex items-center gap-1"
                      >
                        <CalendarPlus className="w-3 h-3" />
                        Move here
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {visibleActions.length > 0 ? (
            <div className="divide-y divide-[#F3EFE6]">
              {visibleActions.map((act) => {
                const overdueDays = getActionOverdueDays(act);
                return (
                  <div
                    key={act.id}
                    className={`py-2.5 px-2 -mx-2 rounded-lg flex items-start gap-2.5 group ${
                      overdueDays > 0 ? 'bg-[#F0F4FA]' : ''
                    }`}
                  >
                    <button
                      onClick={() =>
                        onUpdateEntry((prev) => ({
                          ...prev,
                          actions: prev.actions.map((a) =>
                            a.id === act.id ? { ...a, done: !a.done } : a
                          ),
                        }))
                      }
                      aria-label={act.done ? 'Mark action incomplete' : 'Mark action complete'}
                      className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 cursor-pointer ${
                        act.done
                          ? 'bg-[#143A6B] border-[#143A6B] text-white'
                          : overdueDays > 0
                            ? 'border-[#0C1A30] bg-white'
                            : 'border-[#C9C1B2] bg-white'
                      }`}
                    >
                      {act.done && <Check className="w-3 h-3" />}
                    </button>
                    <div className="min-w-0 flex-1">
                      <div
                        className={`text-xs font-medium ${
                          act.done ? 'line-through text-[#8792A2]' : 'text-[#102038]'
                        }`}
                      >
                        {act.text}
                      </div>
                      <div className="text-[11px] text-[#5A6678] mt-0.5 flex flex-wrap items-center gap-1.5">
                        <span>Owner: {act.owner}</span>
                        {overdueDays > 0 && (
                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[#E3EAF4] text-[#0C1A30] text-[10px] font-semibold">
                            <AlertTriangle className="w-2.5 h-2.5" />
                            Overdue {overdueDays}d
                          </span>
                        )}
                        {selectedBrandId === 'all' && act.brandIds.length > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>
                              {act.brandIds.map((id) => brandMap[id]?.name ?? id).join(' · ')}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <span
                        className={`text-[11px] font-semibold tabular-nums whitespace-nowrap mr-0.5 ${
                          act.done
                            ? 'text-[#143A6B]'
                            : overdueDays > 0
                              ? 'text-[#0C1A30]'
                              : act.flagged
                                ? 'text-[#1E4072]'
                                : 'text-[#5A6678]'
                        }`}
                      >
                        {act.done ? 'Done' : act.dueDate}
                      </span>
                      <button
                        onClick={() =>
                          setQuickEditTarget({
                            kind: 'action',
                            id: act.id,
                            label: 'Action item',
                            text: act.text,
                            owner: act.owner,
                            dueDate: act.dueDate,
                            brandNames: getBrandNames(act.brandIds),
                          })
                        }
                        aria-label={`Voice edit action ${act.text}`}
                        title="Voice edit action"
                        className="p-1 rounded-md text-[#1E4072] hover:bg-[#E9EFF8] cursor-pointer"
                      >
                        <Mic className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() =>
                          onUpdateEntry((prev) => ({
                            ...prev,
                            actions: prev.actions.filter((a) => a.id !== act.id),
                          }))
                        }
                        aria-label="Delete action"
                        className="opacity-0 group-hover:opacity-100 text-[#8792A2] hover:text-[#0C1A30] p-0.5 cursor-pointer transition-opacity"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-xs text-[#5A6678]">No follow-up actions logged yet.</p>
          )}

          <div>
            <label className="block text-[11px] font-semibold tracking-wider uppercase text-[#5A6678] mb-1">
              Waiting on
            </label>
            <input
              value={entry.waitingOn}
              onChange={(e) => onUpdateEntry((prev) => ({ ...prev, waitingOn: e.target.value }))}
              placeholder="e.g. Supply: West zone restock date"
              className="w-full h-10 rounded-xl bg-[#FAF7F1] border border-[#E4DDD0] px-3 text-xs text-[#102038] focus:outline-none focus:border-[#2C528C]"
            />
          </div>

          {/* End-of-Day Wrap-up Dark Navy Card (matches Screen 10) */}
          <div className="rounded-xl bg-[#0C1A30] text-[#F5EFE2] p-4 space-y-2">
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className="font-semibold tracking-wider uppercase text-[#F1ECE0]">
                End-of-day wrap-up
                {entry.wrapUpDurationSec ? ` · ${entry.wrapUpDurationSec}s` : ''}
              </span>
              <button
                onClick={() => onOpenVoice('guided')}
                className="text-[#F1ECE0] hover:underline cursor-pointer"
              >
                Re-record
              </button>
            </div>
            <p className="text-xs text-[#E3E8F0] leading-relaxed">
              {entry.wrapUpSummary ||
                'End your day with a 60-second spoken wrap-up: what went well, what got stuck, and tomorrow’s priority.'}
            </p>
          </div>
        </section>
        )}

        {/* Prev / Next Section Navigation Footer */}
        {(() => {
          const idx = SECTION_ORDER.indexOf(activeSection);
          const prev = idx > 0 ? SECTION_ORDER[idx - 1] : null;
          const next = idx < SECTION_ORDER.length - 1 ? SECTION_ORDER[idx + 1] : null;
          return (
            <div className="flex items-center justify-between gap-3 pt-1">
              <button
                onClick={() => openSection(prev ?? 'overview')}
                className="px-4 h-11 rounded-xl bg-white border border-[#E4DDD0] hover:border-[#2C528C] text-xs font-medium text-[#102038] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                {prev ? `${prev} · ${SECTION_META[prev].title}` : 'Overview'}
              </button>
              <button
                onClick={() => openSection(next ?? 'overview')}
                className="px-4 h-11 rounded-xl bg-[#0C1A30] text-[#F1ECE0] hover:bg-[#172B4D] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                {next ? `Next: ${next} · ${SECTION_META[next].title}` : 'Back to Overview'}
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          );
        })()}
      </div>
      )}

      <QuickVoiceEditModal
        target={quickEditTarget}
        brands={brands}
        onClose={() => setQuickEditTarget(null)}
        onApplyParsed={handleApplyQuickVoiceEdit}
      />
    </div>
  );
};
