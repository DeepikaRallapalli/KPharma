import type { BrandConfig, DayEntry, KodeAppState, TeamContacts, UserProfile } from '../types/kode';

export const WEEK_DAYS = [
  { dateKey: '2027-01-11', dayLabel: 'Mon', dayNum: '11', fullDateLabel: 'Mon 11 Jan 2027' },
  { dateKey: '2027-01-12', dayLabel: 'Tue', dayNum: '12', fullDateLabel: 'Tue 12 Jan 2027' },
  { dateKey: '2027-01-13', dayLabel: 'Wed', dayNum: '13', fullDateLabel: 'Wed 13 Jan 2027' },
  { dateKey: '2027-01-14', dayLabel: 'Thu', dayNum: '14', fullDateLabel: 'Thu 14 Jan 2027' },
  { dateKey: '2027-01-15', dayLabel: 'Fri', dayNum: '15', fullDateLabel: 'Fri 15 Jan 2027' },
  { dateKey: '2027-01-16', dayLabel: 'Sat', dayNum: '16', fullDateLabel: 'Sat 16 Jan 2027' },
];

export const DEFAULT_TEAM_CONTACTS: TeamContacts = {
  medicalAdvisor: 'Dr. Ananya Menon',
  regulatoryContact: 'Rohan Kulkarni',
  supplyPlanner: 'Vikram Nair',
  salesHead: 'Sandeep Deshmukh (ZSM)',
  financePartner: 'Meera Iyer',
  agencyName: 'Ogilvy Health',
  approvedCycleBudgetInr: 4500000,
};

export const DEMO_PROFILE: UserProfile = {
  name: 'Priya Sharma',
  email: 'priya.sharma@zenpharma.in',
  role: 'Brand Manager',
  company: 'Zen Pharma Ltd',
  division: 'Metabolics & Cardio',
  reportingManager: 'Karthik Rao (VP Marketing)',
  baseLocation: 'Mumbai HO',
  authMethod: 'microsoft',
  fastUnlockEnabled: true,
  dpdpConsentedAt: '2027-01-11T08:15:00.000Z',
};

export const DEMO_BRANDS: BrandConfig[] = [
  {
    id: 'glucora',
    name: 'Glucora XR',
    skus: '500 mg · 1000 mg',
    molecule: 'Metformin ER',
    therapyArea: 'Diabetes',
    cycle: 'Cycle 1 · Jan–Mar 2027',
    lifecycleStage: 'Growth',
    zones: 'West, South, North',
    isPrimary: true,
    salesTargetCr: 13.5,
    marketShareTargetPct: 12.0,
    rxTargetPerMonth: 18000,
    dataSource: 'IQVIA',
    competitors: ['Metforza SR', 'Glyvant XR', 'Diabex Plus'],
  },
  {
    id: 'cardiozen',
    name: 'Cardiozen',
    skus: '40 mg · 80 mg',
    molecule: 'Telmisartan',
    therapyArea: 'Hypertension',
    cycle: 'Cycle 1 · Jan–Mar 2027',
    lifecycleStage: 'Mature',
    zones: 'All India',
    isPrimary: false,
    salesTargetCr: 8.1,
    marketShareTargetPct: 8.5,
    rxTargetPerMonth: 12400,
    dataSource: 'AWACS',
    competitors: ['Telma Max', 'Telsar Trio', 'Cardioprime'],
  },
];

export const DEMO_ENTRIES: Record<string, DayEntry> = {
  '2027-01-11': {
    dateKey: '2027-01-11',
    dayLabel: 'Mon',
    dayNum: '11',
    fullDateLabel: 'Mon 11 Jan 2027',
    priority: 'Lock MLR sign-off on the Q1 KOL detailing deck',
    priorityBrandIds: ['glucora'],
    kpis: [
      {
        brandId: 'glucora',
        salesTargetCr: 4.5,
        salesActualCr: 4.2,
        salesTrendPct: -6.7,
        marketShareTargetPct: 12.0,
        marketShareActualPct: 12.4,
        marketShareDeltaPt: 0.4,
        rxTargetK: 18.0,
        rxActualK: 18.9,
        rxTrendPct: 5.0,
        whatMovedAndWhy: 'Sales dipped in West zone on stock-outs; Rx up after the Pune CME.',
        competitorMoves: [
          { type: 'Launch', detail: 'Metforza SR 750 mg introduced in Maharashtra' },
          { type: 'Price', detail: 'Glyvant XR trade scheme 8+2 in South' },
          { type: 'Campaign', detail: 'Digital HbA1c awareness sprint active' },
          { type: 'Field tip', detail: 'GPs asking for smaller Glucora starter packs' },
        ],
      },
      {
        brandId: 'cardiozen',
        salesTargetCr: 2.7,
        salesActualCr: 2.9,
        salesTrendPct: 7.4,
        marketShareTargetPct: 8.1,
        marketShareActualPct: 8.3,
        marketShareDeltaPt: 0.2,
        rxTargetK: 12.4,
        rxActualK: 12.8,
        rxTrendPct: 3.2,
        whatMovedAndWhy: 'Cardiozen 80 mg gained hospital formulary share in Bengaluru.',
        competitorMoves: [
          { type: 'Field tip', detail: 'Rival combo detailing shifting to morning BP control' },
        ],
      },
    ],
    approvals: [
      {
        id: 'apr-1',
        item: 'KOL detailing deck',
        brandIds: ['glucora'],
        mlrOwner: 'Medical',
        agency: 'Ogilvy',
        status: 'In MLR',
        submittedDate: '2027-01-03',
      },
      {
        id: 'apr-2',
        item: 'Patient leaflet v3',
        brandIds: ['glucora'],
        mlrOwner: 'Regulatory',
        agency: 'In-house',
        status: 'Approved',
        submittedDate: '2027-01-08',
      },
      {
        id: 'apr-3',
        item: 'CME invite mailer',
        brandIds: ['glucora', 'cardiozen'],
        mlrOwner: 'Medical',
        agency: 'Ogilvy',
        status: 'Changes',
        submittedDate: '2027-01-07',
      },
    ],
    budgetCommittedInr: 50000,
    asks: [
      {
        id: 'ask-1',
        team: 'Medical',
        text: 'Claim references for slide 6; KOL deck sign-off',
        brandIds: ['glucora'],
        done: false,
      },
      {
        id: 'ask-2',
        team: 'Medical',
        text: 'Approve new BP-control leave-behind',
        brandIds: ['cardiozen'],
        done: false,
      },
      {
        id: 'ask-3',
        team: 'Medical',
        text: 'Joint CME speaker list sign-off',
        brandIds: ['glucora', 'cardiozen'],
        done: false,
      },
      {
        id: 'ask-4',
        team: 'Regulatory',
        text: 'UCPMP check on CME invite wording',
        brandIds: ['glucora'],
        done: true,
      },
      {
        id: 'ask-5',
        team: 'Supply',
        text: 'West zone stock status; near-expiry batches',
        brandIds: ['glucora'],
        done: false,
      },
      {
        id: 'ask-6',
        team: 'Sales',
        text: 'Feedback on sample kits by Friday',
        brandIds: ['glucora'],
        done: false,
      },
      {
        id: 'ask-7',
        team: 'Finance',
        text: 'Release PO for Pune CME venue',
        brandIds: ['glucora', 'cardiozen'],
        done: true,
      },
    ],
    decisions: [
      {
        id: 'dec-1',
        decision: 'Move ₹90k to Pune CME',
        why: 'Rx lift after last CME',
        agreedBy: 'Head of Mktg',
        brandIds: ['glucora', 'cardiozen'],
      },
      {
        id: 'dec-2',
        decision: 'Hold 1000 mg trade discount',
        why: 'Protect net realization in Q1',
        agreedBy: 'VP Marketing',
        brandIds: ['glucora'],
      },
    ],
    fieldFeedback: 'Reps want a smaller sample kit for GPs covering both morning and evening dosing.',
    kolInsight: 'Dr. Rao asked for real-world Indian HbA1c durability data at 24 weeks.',
    actions: [
      {
        id: 'act-1',
        text: 'Get Sales feedback on sample kits',
        owner: 'Zonal Sales Mgr',
        dueDate: 'Fri 15 Jan',
        brandIds: ['glucora'],
        done: false,
        flagged: true,
      },
      {
        id: 'act-2',
        text: 'Send revised mailer to Medical',
        owner: 'Ogilvy',
        dueDate: 'Wed 13 Jan',
        brandIds: ['glucora', 'cardiozen'],
        done: false,
        flagged: true,
      },
      {
        id: 'act-3',
        text: 'Share Rx data with Head of Mktg',
        owner: 'You',
        dueDate: 'Mon 11 Jan',
        brandIds: ['glucora'],
        done: true,
      },
    ],
    waitingOn: 'Supply: West zone restock date',
    wrapUpSummary:
      'Went well: Leaflet v3 approved. Stuck: Mailer back from MLR. Tomorrow: Chase restock date.',
    wrapUpDurationSec: 48,
    loggedInSeconds: 52,
    rawTranscripts: [
      {
        id: 'tr-1',
        timestamp: '18:24',
        durationSec: 48,
        text: "Okay, today's wrap-up. Leaflet v3 got Regulatory approval this morning. Met with Medical on the KOL deck, committed fifty k for the new campaign, and need Sales feedback on sample kits by Friday.",
      },
    ],
  },
  '2027-01-12': {
    dateKey: '2027-01-12',
    dayLabel: 'Tue',
    dayNum: '12',
    fullDateLabel: 'Tue 12 Jan 2027',
    priority: 'Confirm West zone restock ETA with Supply',
    priorityBrandIds: ['glucora'],
    kpis: [
      {
        brandId: 'glucora',
        salesTargetCr: 4.5,
        salesActualCr: 4.35,
        salesTrendPct: -3.3,
        marketShareTargetPct: 12.0,
        marketShareActualPct: 12.5,
        marketShareDeltaPt: 0.5,
        rxTargetK: 18.0,
        rxActualK: 19.1,
        rxTrendPct: 6.1,
        whatMovedAndWhy: 'Secondary sales stabilized in Mumbai; Pune distributor replenished.',
        competitorMoves: [
          { type: 'Campaign', detail: 'Metforza SR clinic posters rolled out in Tier-2 towns' },
        ],
      },
      {
        brandId: 'cardiozen',
        salesTargetCr: 2.7,
        salesActualCr: 2.95,
        salesTrendPct: 9.2,
        marketShareTargetPct: 8.1,
        marketShareActualPct: 8.4,
        marketShareDeltaPt: 0.3,
        rxTargetK: 12.4,
        rxActualK: 13.0,
        rxTrendPct: 4.8,
        whatMovedAndWhy: 'Strong institutional pull from corporate cardiology camps.',
        competitorMoves: [],
      },
    ],
    approvals: [
      {
        id: 'apr-201',
        item: 'Cardiozen BP monitor card',
        brandIds: ['cardiozen'],
        mlrOwner: 'Medical',
        agency: 'In-house',
        status: 'Approved',
      },
    ],
    budgetCommittedInr: 35000,
    asks: [
      {
        id: 'ask-201',
        team: 'Supply',
        text: 'Confirm dispatch invoice for Ahmedabad depot',
        brandIds: ['glucora'],
        done: true,
      },
    ],
    decisions: [
      {
        id: 'dec-201',
        decision: 'Prioritize 500 mg starter packs for Tier-2 South',
        why: 'Higher new-to-brand conversion rate',
        agreedBy: 'Karthik Rao',
        brandIds: ['glucora'],
      },
    ],
    fieldFeedback: 'Cardiologists praised the simplified 40/80 mg titration visual aid.',
    kolInsight: 'Dr. Nair suggested pairing fasting BP diary inserts with Cardiozen 40 mg.',
    actions: [
      {
        id: 'act-201',
        text: 'Close agency PO addendum for Q1 digital banners',
        owner: 'Meera Iyer',
        dueDate: 'Thu 14 Jan',
        brandIds: ['cardiozen'],
        done: false,
      },
    ],
    waitingOn: 'Ogilvy: Final revised CME mailer artwork',
    wrapUpSummary: 'Restock ETA confirmed for Thursday. Cardiozen BP card cleared Medical.',
    wrapUpDurationSec: 36,
    loggedInSeconds: 41,
    rawTranscripts: [],
  },
};

export function createEmptyDayEntry(
  dateMeta: { dateKey: string; dayLabel: string; dayNum: string; fullDateLabel: string },
  brands: BrandConfig[]
): DayEntry {
  return {
    dateKey: dateMeta.dateKey,
    dayLabel: dateMeta.dayLabel,
    dayNum: dateMeta.dayNum,
    fullDateLabel: dateMeta.fullDateLabel,
    priority: '',
    priorityBrandIds: [],
    kpis: brands.map((b) => ({
      brandId: b.id,
      salesTargetCr: Number((b.salesTargetCr / 3).toFixed(2)),
      salesActualCr: 0,
      salesTrendPct: 0,
      marketShareTargetPct: b.marketShareTargetPct,
      marketShareActualPct: 0,
      marketShareDeltaPt: 0,
      rxTargetK: Number((b.rxTargetPerMonth / 1000).toFixed(1)),
      rxActualK: 0,
      rxTrendPct: 0,
      whatMovedAndWhy: '',
      competitorMoves: [],
    })),
    approvals: [],
    budgetCommittedInr: 0,
    asks: [],
    decisions: [],
    fieldFeedback: '',
    kolInsight: '',
    actions: [],
    waitingOn: '',
    wrapUpSummary: '',
    rawTranscripts: [],
  };
}

export function createInitialState(): KodeAppState {
  return {
    stage: 'splash',
    coverTheme: 'navy',
    profile: null,
    brands: [],
    teamContacts: DEFAULT_TEAM_CONTACTS,
    activeDateKey: '2027-01-11',
    entries: {},
    reports: {},
    lastSavedAt: null,
  };
}

export function createDemoState(): KodeAppState {
  return {
    stage: 'app',
    coverTheme: 'navy',
    profile: DEMO_PROFILE,
    brands: DEMO_BRANDS,
    teamContacts: DEFAULT_TEAM_CONTACTS,
    activeDateKey: '2027-01-11',
    entries: DEMO_ENTRIES,
    reports: {},
    lastSavedAt: new Date().toISOString(),
  };
}

export const SAMPLE_VOICE_PROMPTS = [
  {
    label: 'Daily wrap-up (ambiguous brand)',
    text: 'Met with Medical on the KOL deck, committed fifty k for the new campaign, and need Sales feedback on sample kits by Friday.',
  },
  {
    label: 'Brand check example (Glucora + unclear)',
    text: 'Glucora leaflet got approved. Also committed fifty k for the campaign and need Sales feedback on sample kits by Friday.',
  },
  {
    label: 'Decision + KOL insight',
    text: 'Agreed with Karthik to shift ninety k to the Pune CME for Glucora XR and Cardiozen because Rx lifted after the last CME. Dr. Rao asked for real-world Indian HbA1c data.',
  },
];

export function formatInr(amount: number): string {
  if (!amount) return '₹0';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}
