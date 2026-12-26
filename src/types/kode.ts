export type CoverThemeId = 'navy' | 'emerald' | 'burgundy' | 'obsidian';

export type ScreenStage =
  | 'splash'
  | 'signin'
  | 'role_consent'
  | 'setup_profile'
  | 'setup_brands'
  | 'setup_targets'
  | 'setup_budget'
  | 'setup_team'
  | 'app';

export type AppTab = 'today' | 'journal' | 'search' | 'reports' | 'profile';

export type ManagerRole =
  | 'Product Manager'
  | 'Brand Manager'
  | 'Senior Brand Manager'
  | 'Group Product Manager'
  | 'Marketing Head'
  | 'Field Rep'
  | 'MSL';

export type AskTeam = 'Medical' | 'Regulatory' | 'Supply' | 'Sales' | 'Finance';

export type CompetitorMoveType = 'Launch' | 'Price' | 'Campaign' | 'Field tip';

export type ApprovalStatus = 'In MLR' | 'Approved' | 'Changes' | 'Pending';

export interface UserProfile {
  name: string;
  email: string;
  role: Exclude<ManagerRole, 'Field Rep' | 'MSL'>;
  company: string;
  division: string;
  reportingManager: string;
  baseLocation: string;
  authMethod: 'microsoft' | 'okta' | 'otp' | 'google';
  fastUnlockEnabled: boolean;
  dpdpConsentedAt: string;
}

export interface TeamContacts {
  medicalAdvisor: string;
  regulatoryContact: string;
  supplyPlanner: string;
  salesHead: string;
  financePartner: string;
  agencyName: string;
  approvedCycleBudgetInr: number;
}

export interface BrandConfig {
  id: string;
  name: string;
  skus: string;
  molecule: string;
  therapyArea: string;
  cycle: string;
  lifecycleStage: 'Launch' | 'Growth' | 'Mature';
  zones: string;
  isPrimary: boolean;
  salesTargetCr: number;
  marketShareTargetPct: number;
  rxTargetPerMonth: number;
  dataSource: 'IQVIA' | 'AWACS' | 'Company sales MIS';
  competitors: string[];
  teamOverride?: Partial<TeamContacts>;
}

export interface BrandKpiSnapshot {
  brandId: string;
  salesTargetCr: number;
  salesActualCr: number;
  salesTrendPct: number;
  marketShareTargetPct: number;
  marketShareActualPct: number;
  marketShareDeltaPt: number;
  rxTargetK: number;
  rxActualK: number;
  rxTrendPct: number;
  whatMovedAndWhy: string;
  competitorMoves: Array<{
    type: CompetitorMoveType;
    detail: string;
  }>;
}

export interface ApprovalItem {
  id: string;
  item: string;
  brandIds: string[];
  mlrOwner: string;
  agency: string;
  status: ApprovalStatus;
  submittedDate?: string; // YYYY-MM-DD for MLR aging
}

export interface CrossFunctionalAsk {
  id: string;
  team: AskTeam;
  text: string;
  brandIds: string[];
  done: boolean;
}

export interface DecisionEntry {
  id: string;
  decision: string;
  why: string;
  agreedBy: string;
  brandIds: string[];
}

export interface ActionItem {
  id: string;
  text: string;
  owner: string;
  dueDate: string;
  brandIds: string[];
  done: boolean;
  flagged?: boolean;
}

export interface DayEntry {
  dateKey: string; // YYYY-MM-DD
  dayLabel: string; // Mon
  dayNum: string; // 11
  fullDateLabel: string; // Mon 11 Jan 2027
  priority: string;
  priorityBrandIds: string[];
  kpis: BrandKpiSnapshot[];
  approvals: ApprovalItem[];
  budgetCommittedInr: number;
  asks: CrossFunctionalAsk[];
  decisions: DecisionEntry[];
  fieldFeedback: string;
  kolInsight: string;
  actions: ActionItem[];
  waitingOn: string;
  wrapUpSummary: string;
  wrapUpDurationSec?: number;
  loggedInSeconds?: number;
  rawTranscripts: Array<{
    id: string;
    timestamp: string;
    text: string;
    durationSec: number;
  }>;
}

export interface ParsedVoiceEntry {
  priority: string;
  kpis: Array<{
    brandName: string;
    salesNote?: string;
    whatMovedAndWhy: string;
    competitorMove: CompetitorMoveType | 'None';
    competitorDetail: string;
    confidenceFlag: string;
  }>;
  approvals: Array<{
    item: string;
    brandNames: string[];
    brandUncertain: boolean;
    mlrStatus: string;
    agency: string;
    status: ApprovalStatus;
    confidenceNote?: string;
  }>;
  budgetCommitted: {
    amountInr: number;
    appliedTo: string;
    brandNames: string[];
    brandUncertain: boolean;
  };
  asks: Array<{
    team: AskTeam;
    text: string;
    brandNames: string[];
    brandUncertain: boolean;
    confidenceFlag?: string;
  }>;
  decisions: Array<{
    decision: string;
    why: string;
    agreedBy: string;
    brandNames: string[];
    brandUncertain: boolean;
  }>;
  fieldFeedback: string;
  kolInsight: string;
  actions: Array<{
    text: string;
    owner: string;
    ownerUncertain: boolean;
    dueDate: string;
    brandNames: string[];
    brandUncertain: boolean;
  }>;
  waitingOn: string;
  wrapUpSummary: string;
  flaggedTerms: string[];
}

export interface GeneratedReport {
  headline: string;
  executiveBullets: string[];
  highlights: Array<{ title: string; detail: string }>;
  risksAndDeadlines: string[];
  nextWeekFocus: string[];
  generatedAt: string;
  mode: 'weekly_brand' | 'portfolio' | 'monthly_deck';
  scopeLabel: string;
}

export interface KodeAppState {
  stage: ScreenStage;
  coverTheme: CoverThemeId;
  profile: UserProfile | null;
  brands: BrandConfig[];
  teamContacts: TeamContacts;
  activeDateKey: string;
  entries: Record<string, DayEntry>;
  reports: Record<string, GeneratedReport>;
  lastSavedAt: string | null;
}

export const COVER_THEMES: Record<
  CoverThemeId,
  { name: string; bg: string; bgDeep: string; border: string; swatch: string }
> = {
  navy: {
    name: 'Midnight Navy',
    bg: '#0C1A30',
    bgDeep: '#081224',
    border: '#F1ECE0',
    swatch: '#0F223D',
  },
  emerald: {
    name: 'Oxford Blue',
    bg: '#122B4A',
    bgDeep: '#0A1A2F',
    border: '#F1ECE0',
    swatch: '#193C66',
  },
  burgundy: {
    name: 'Royal Blue',
    bg: '#1A365D',
    bgDeep: '#0F2340',
    border: '#EAE3D5',
    swatch: '#244878',
  },
  obsidian: {
    name: 'Slate Blue',
    bg: '#1E324D',
    bgDeep: '#111E30',
    border: '#E4DDD0',
    swatch: '#2B466B',
  },
};

export const ASK_TEAMS: AskTeam[] = ['Medical', 'Regulatory', 'Supply', 'Sales', 'Finance'];

export const COMPETITOR_MOVES: CompetitorMoveType[] = ['Launch', 'Price', 'Campaign', 'Field tip'];
