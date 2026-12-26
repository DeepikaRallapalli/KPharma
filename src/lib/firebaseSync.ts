import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import type {
  BrandConfig,
  CoverThemeId,
  DayEntry,
  GeneratedReport,
  KodeAppState,
  TeamContacts,
  UserProfile,
} from '../types/kode';
import { DEFAULT_TEAM_CONTACTS, createInitialState } from '../data/seedData';

const MAX_STR = {
  name: 120,
  email: 160,
  company: 160,
  division: 160,
  reportingManager: 160,
  baseLocation: 160,
  dpdpConsentedAt: 64,
  skus: 200,
  molecule: 160,
  therapyArea: 120,
  cycle: 100,
  zones: 200,
  dayLabel: 16,
  dayNum: 8,
  fullDateLabel: 48,
  priority: 400,
  fieldFeedback: 2000,
  kolInsight: 2000,
  waitingOn: 500,
  wrapUpSummary: 1200,
  headline: 300,
  scopeLabel: 160,
  generatedAt: 64,
};

function clip(val: string | undefined | null, max: number): string {
  return (val ?? '').slice(0, max);
}

function clampNum(val: number | undefined | null, min: number, max: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, n));
}

function sanitizeId(raw: string): string {
  const clean = raw.replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 128);
  return clean || `id_${Date.now()}`;
}

export function toFirestoreReportId(key: string): string {
  return sanitizeId(key.replace(/:/g, '__'));
}

export function fromFirestoreReportId(id: string): string {
  return id.replace(/__/g, ':');
}

function isValidDateKey(val: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(val);
}

function buildBrandDoc(uid: string, brand: BrandConfig, createdAtVal: Timestamp | ReturnType<typeof serverTimestamp>) {
  const id = sanitizeId(brand.id);
  const name = clip(brand.name.trim(), MAX_STR.name);
  if (!name) return null;
  const competitors = (brand.competitors ?? [])
    .map((c) => c.trim())
    .filter(Boolean)
    .slice(0, 25);

  return {
    id,
    data: {
      ownerId: uid,
      id,
      name,
      skus: clip(brand.skus, MAX_STR.skus),
      molecule: clip(brand.molecule, MAX_STR.molecule),
      therapyArea: clip(brand.therapyArea, MAX_STR.therapyArea),
      cycle: clip(brand.cycle, MAX_STR.cycle),
      lifecycleStage: ['Launch', 'Growth', 'Mature'].includes(brand.lifecycleStage)
        ? brand.lifecycleStage
        : 'Growth',
      zones: clip(brand.zones, MAX_STR.zones),
      isPrimary: Boolean(brand.isPrimary),
      salesTargetCr: clampNum(brand.salesTargetCr, 0, 100000),
      marketShareTargetPct: clampNum(brand.marketShareTargetPct, 0, 100),
      rxTargetPerMonth: clampNum(brand.rxTargetPerMonth, 0, 100000000),
      dataSource: ['IQVIA', 'AWACS', 'Company sales MIS'].includes(brand.dataSource)
        ? brand.dataSource
        : 'IQVIA',
      competitors,
      createdAt: createdAtVal,
      updatedAt: serverTimestamp(),
    },
  };
}

function buildEntryDoc(uid: string, entry: DayEntry, createdAtVal: Timestamp | ReturnType<typeof serverTimestamp>) {
  if (!isValidDateKey(entry.dateKey)) return null;
  const data: Record<string, unknown> = {
    ownerId: uid,
    dateKey: entry.dateKey,
    dayLabel: clip(entry.dayLabel, MAX_STR.dayLabel),
    dayNum: clip(entry.dayNum, MAX_STR.dayNum),
    fullDateLabel: clip(entry.fullDateLabel, MAX_STR.fullDateLabel),
    priority: clip(entry.priority, MAX_STR.priority),
    priorityBrandIds: (entry.priorityBrandIds ?? []).filter((x) => typeof x === 'string').slice(0, 6),
    kpis: (entry.kpis ?? []).slice(0, 6),
    approvals: (entry.approvals ?? []).slice(0, 50),
    budgetCommittedInr: clampNum(entry.budgetCommittedInr, 0, 10000000000),
    asks: (entry.asks ?? []).slice(0, 50),
    decisions: (entry.decisions ?? []).slice(0, 50),
    fieldFeedback: clip(entry.fieldFeedback, MAX_STR.fieldFeedback),
    kolInsight: clip(entry.kolInsight, MAX_STR.kolInsight),
    actions: (entry.actions ?? []).slice(0, 50),
    waitingOn: clip(entry.waitingOn, MAX_STR.waitingOn),
    wrapUpSummary: clip(entry.wrapUpSummary, MAX_STR.wrapUpSummary),
    rawTranscripts: (entry.rawTranscripts ?? []).slice(0, 20),
    createdAt: createdAtVal,
    updatedAt: serverTimestamp(),
  };
  if (typeof entry.wrapUpDurationSec === 'number' && Number.isFinite(entry.wrapUpDurationSec)) {
    data.wrapUpDurationSec = clampNum(entry.wrapUpDurationSec, 0, 86400);
  }
  if (typeof entry.loggedInSeconds === 'number' && Number.isFinite(entry.loggedInSeconds)) {
    data.loggedInSeconds = clampNum(entry.loggedInSeconds, 0, 86400);
  }
  return { id: entry.dateKey, data };
}

function buildReportDoc(uid: string, key: string, report: GeneratedReport, createdAtVal: Timestamp | ReturnType<typeof serverTimestamp>) {
  const headline = clip((report.headline || 'Weekly Report').trim(), MAX_STR.headline) || 'Weekly Report';
  return {
    id: toFirestoreReportId(key),
    data: {
      ownerId: uid,
      headline,
      executiveBullets: (report.executiveBullets ?? []).filter((s) => typeof s === 'string').slice(0, 20),
      highlights: (report.highlights ?? []).slice(0, 20),
      risksAndDeadlines: (report.risksAndDeadlines ?? []).filter((s) => typeof s === 'string').slice(0, 20),
      nextWeekFocus: (report.nextWeekFocus ?? []).filter((s) => typeof s === 'string').slice(0, 20),
      generatedAt: clip(report.generatedAt || new Date().toISOString(), MAX_STR.generatedAt),
      mode: ['weekly_brand', 'portfolio', 'monthly_deck'].includes(report.mode)
        ? report.mode
        : 'weekly_brand',
      scopeLabel: clip(report.scopeLabel, MAX_STR.scopeLabel),
      createdAt: createdAtVal,
      updatedAt: serverTimestamp(),
    },
  };
}

export async function loadCloudWorkspace(uid: string): Promise<KodeAppState | null> {
  const wsPath = `users/${uid}`;
  let wsSnap;
  try {
    wsSnap = await getDoc(doc(db, 'users', uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, wsPath);
  }

  if (!wsSnap.exists()) return null;
  const wsData = wsSnap.data();

  let profileData: UserProfile | null = null;
  const profilePath = `users/${uid}/private/profile`;
  try {
    const pSnap = await getDoc(doc(db, 'users', uid, 'private', 'profile'));
    if (pSnap.exists()) {
      const p = pSnap.data();
      profileData = {
        name: String(p.name ?? ''),
        email: String(p.email ?? ''),
        role: p.role as UserProfile['role'],
        company: String(p.company ?? ''),
        division: String(p.division ?? ''),
        reportingManager: String(p.reportingManager ?? ''),
        baseLocation: String(p.baseLocation ?? ''),
        authMethod: p.authMethod as UserProfile['authMethod'],
        fastUnlockEnabled: Boolean(p.fastUnlockEnabled),
        dpdpConsentedAt: String(p.dpdpConsentedAt ?? ''),
      };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, profilePath);
  }

  let teamContacts: TeamContacts = { ...DEFAULT_TEAM_CONTACTS };
  const teamPath = `users/${uid}/private/team`;
  try {
    const tSnap = await getDoc(doc(db, 'users', uid, 'private', 'team'));
    if (tSnap.exists()) {
      const t = tSnap.data();
      teamContacts = {
        medicalAdvisor: String(t.medicalAdvisor ?? ''),
        regulatoryContact: String(t.regulatoryContact ?? ''),
        supplyPlanner: String(t.supplyPlanner ?? ''),
        salesHead: String(t.salesHead ?? ''),
        financePartner: String(t.financePartner ?? ''),
        agencyName: String(t.agencyName ?? ''),
        approvedCycleBudgetInr: Number(t.approvedCycleBudgetInr ?? 0),
      };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, teamPath);
  }

  const brands: BrandConfig[] = [];
  const brandsPath = `users/${uid}/brands`;
  try {
    const q = query(collection(db, brandsPath), where('ownerId', '==', uid), limit(50));
    const snap = await getDocs(q);
    snap.forEach((d) => {
      const b = d.data();
      brands.push({
        id: String(b.id ?? d.id),
        name: String(b.name ?? ''),
        skus: String(b.skus ?? ''),
        molecule: String(b.molecule ?? ''),
        therapyArea: String(b.therapyArea ?? ''),
        cycle: String(b.cycle ?? ''),
        lifecycleStage: b.lifecycleStage as BrandConfig['lifecycleStage'],
        zones: String(b.zones ?? ''),
        isPrimary: Boolean(b.isPrimary),
        salesTargetCr: Number(b.salesTargetCr ?? 0),
        marketShareTargetPct: Number(b.marketShareTargetPct ?? 0),
        rxTargetPerMonth: Number(b.rxTargetPerMonth ?? 0),
        dataSource: b.dataSource as BrandConfig['dataSource'],
        competitors: Array.isArray(b.competitors) ? b.competitors.map(String) : [],
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, brandsPath);
  }

  const entries: Record<string, DayEntry> = {};
  const entriesPath = `users/${uid}/entries`;
  try {
    const q = query(collection(db, entriesPath), where('ownerId', '==', uid), limit(50));
    const snap = await getDocs(q);
    snap.forEach((d) => {
      const e = d.data();
      const key = String(e.dateKey ?? d.id);
      entries[key] = {
        dateKey: key,
        dayLabel: String(e.dayLabel ?? ''),
        dayNum: String(e.dayNum ?? ''),
        fullDateLabel: String(e.fullDateLabel ?? ''),
        priority: String(e.priority ?? ''),
        priorityBrandIds: Array.isArray(e.priorityBrandIds) ? e.priorityBrandIds : [],
        kpis: Array.isArray(e.kpis) ? e.kpis : [],
        approvals: Array.isArray(e.approvals) ? e.approvals : [],
        budgetCommittedInr: Number(e.budgetCommittedInr ?? 0),
        asks: Array.isArray(e.asks) ? e.asks : [],
        decisions: Array.isArray(e.decisions) ? e.decisions : [],
        fieldFeedback: String(e.fieldFeedback ?? ''),
        kolInsight: String(e.kolInsight ?? ''),
        actions: Array.isArray(e.actions) ? e.actions : [],
        waitingOn: String(e.waitingOn ?? ''),
        wrapUpSummary: String(e.wrapUpSummary ?? ''),
        wrapUpDurationSec: typeof e.wrapUpDurationSec === 'number' ? e.wrapUpDurationSec : undefined,
        loggedInSeconds: typeof e.loggedInSeconds === 'number' ? e.loggedInSeconds : undefined,
        rawTranscripts: Array.isArray(e.rawTranscripts) ? e.rawTranscripts : [],
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, entriesPath);
  }

  const reports: Record<string, GeneratedReport> = {};
  const reportsPath = `users/${uid}/reports`;
  try {
    const q = query(collection(db, reportsPath), where('ownerId', '==', uid), limit(50));
    const snap = await getDocs(q);
    snap.forEach((d) => {
      const r = d.data();
      reports[fromFirestoreReportId(d.id)] = {
        headline: String(r.headline ?? ''),
        executiveBullets: Array.isArray(r.executiveBullets) ? r.executiveBullets : [],
        highlights: Array.isArray(r.highlights) ? r.highlights : [],
        risksAndDeadlines: Array.isArray(r.risksAndDeadlines) ? r.risksAndDeadlines : [],
        nextWeekFocus: Array.isArray(r.nextWeekFocus) ? r.nextWeekFocus : [],
        generatedAt: String(r.generatedAt ?? ''),
        mode: r.mode as GeneratedReport['mode'],
        scopeLabel: String(r.scopeLabel ?? ''),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, reportsPath);
  }

  return {
    ...createInitialState(),
    stage: 'app',
    coverTheme: (['navy', 'emerald', 'burgundy', 'obsidian'].includes(wsData.coverTheme)
      ? wsData.coverTheme
      : 'navy') as CoverThemeId,
    activeDateKey: isValidDateKey(String(wsData.activeDateKey)) ? String(wsData.activeDateKey) : '2027-01-11',
    profile: profileData,
    brands,
    teamContacts,
    entries,
    reports,
    lastSavedAt: new Date().toISOString(),
  };
}

export async function saveCloudWorkspace(uid: string, state: KodeAppState): Promise<void> {
  if (!state.profile) return;
  const path = `users/${uid}`;
  try {
    const batch = writeBatch(db);

    const wsRef = doc(db, 'users', uid);
    const existingWs = await getDoc(wsRef);
    const wsCreated = existingWs.exists()
      ? (existingWs.data().createdAt as Timestamp)
      : serverTimestamp();

    batch.set(wsRef, {
      ownerId: uid,
      coverTheme: ['navy', 'emerald', 'burgundy', 'obsidian'].includes(state.coverTheme)
        ? state.coverTheme
        : 'navy',
      activeDateKey: isValidDateKey(state.activeDateKey) ? state.activeDateKey : '2027-01-11',
      onboardingCompleted: state.brands.length > 0,
      createdAt: wsCreated,
      updatedAt: serverTimestamp(),
    });

    const profileRef = doc(db, 'users', uid, 'private', 'profile');
    const existingProfile = await getDoc(profileRef);
    const profileCreated = existingProfile.exists()
      ? (existingProfile.data().createdAt as Timestamp)
      : serverTimestamp();

    batch.set(profileRef, {
      ownerId: uid,
      name: clip(state.profile.name.trim() || 'Brand Manager', MAX_STR.name),
      email: clip(state.profile.email.trim() || 'user@company.in', MAX_STR.email),
      role: [
        'Product Manager',
        'Brand Manager',
        'Senior Brand Manager',
        'Group Product Manager',
        'Marketing Head',
      ].includes(state.profile.role)
        ? state.profile.role
        : 'Brand Manager',
      company: clip(state.profile.company, MAX_STR.company),
      division: clip(state.profile.division, MAX_STR.division),
      reportingManager: clip(state.profile.reportingManager, MAX_STR.reportingManager),
      baseLocation: clip(state.profile.baseLocation, MAX_STR.baseLocation),
      authMethod: ['microsoft', 'okta', 'otp', 'google'].includes(state.profile.authMethod)
        ? state.profile.authMethod
        : 'google',
      fastUnlockEnabled: Boolean(state.profile.fastUnlockEnabled),
      dpdpConsentedAt: clip(state.profile.dpdpConsentedAt, MAX_STR.dpdpConsentedAt),
      createdAt: profileCreated,
      updatedAt: serverTimestamp(),
    });

    const teamRef = doc(db, 'users', uid, 'private', 'team');
    const existingTeam = await getDoc(teamRef);
    const teamCreated = existingTeam.exists()
      ? (existingTeam.data().createdAt as Timestamp)
      : serverTimestamp();

    batch.set(teamRef, {
      ownerId: uid,
      medicalAdvisor: clip(state.teamContacts.medicalAdvisor, MAX_STR.name),
      regulatoryContact: clip(state.teamContacts.regulatoryContact, MAX_STR.name),
      supplyPlanner: clip(state.teamContacts.supplyPlanner, MAX_STR.name),
      salesHead: clip(state.teamContacts.salesHead, MAX_STR.name),
      financePartner: clip(state.teamContacts.financePartner, MAX_STR.name),
      agencyName: clip(state.teamContacts.agencyName, MAX_STR.name),
      approvedCycleBudgetInr: clampNum(state.teamContacts.approvedCycleBudgetInr, 0, 10000000000),
      createdAt: teamCreated,
      updatedAt: serverTimestamp(),
    });

    for (const brand of state.brands.slice(0, 6)) {
      const id = sanitizeId(brand.id);
      const bRef = doc(db, 'users', uid, 'brands', id);
      const existingB = await getDoc(bRef);
      const bCreated = existingB.exists()
        ? (existingB.data().createdAt as Timestamp)
        : serverTimestamp();
      const built = buildBrandDoc(uid, brand, bCreated);
      if (built) batch.set(bRef, built.data);
    }

    for (const entry of Object.values(state.entries).slice(0, 30)) {
      if (!isValidDateKey(entry.dateKey)) continue;
      const eRef = doc(db, 'users', uid, 'entries', entry.dateKey);
      const existingE = await getDoc(eRef);
      const eCreated = existingE.exists()
        ? (existingE.data().createdAt as Timestamp)
        : serverTimestamp();
      const built = buildEntryDoc(uid, entry, eCreated);
      if (built) batch.set(eRef, built.data);
    }

    for (const [key, report] of Object.entries(state.reports).slice(0, 20)) {
      const rId = toFirestoreReportId(key);
      const rRef = doc(db, 'users', uid, 'reports', rId);
      const existingR = await getDoc(rRef);
      const rCreated = existingR.exists()
        ? (existingR.data().createdAt as Timestamp)
        : serverTimestamp();
      const built = buildReportDoc(uid, key, report, rCreated);
      batch.set(rRef, built.data);
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCloudBrand(uid: string, brandId: string): Promise<void> {
  const id = sanitizeId(brandId);
  const path = `users/${uid}/brands/${id}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'brands', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
