import type { KodeAppState } from '../types/kode';
import { DEMO_PROFILE, createDemoState, createInitialState } from '../data/seedData';

const STORAGE_KEY = 'kode_brand_journal_state_v1';
const ACCOUNTS_KEY = 'kode_saved_accounts_v1';

export type SavedAccountMap = Record<string, KodeAppState>;

export function loadKodeState(): KodeAppState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialState();
    const parsed = JSON.parse(raw) as Partial<KodeAppState>;
    return {
      ...createInitialState(),
      ...parsed,
    };
  } catch {
    return createInitialState();
  }
}

export function saveKodeState(state: KodeAppState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function clearKodeState(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore errors
  }
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function loadSavedAccounts(): SavedAccountMap {
  try {
    const raw = window.localStorage.getItem(ACCOUNTS_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as SavedAccountMap;
  } catch {
    return {};
  }
}

export function saveAccountSnapshot(state: KodeAppState): void {
  const email = state.profile?.email;
  if (!email || state.brands.length === 0) return;
  try {
    const accounts = loadSavedAccounts();
    accounts[normalizeEmail(email)] = {
      ...state,
      stage: 'app',
      lastSavedAt: new Date().toISOString(),
    };
    window.localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function getSavedAccount(email: string): KodeAppState | null {
  const key = normalizeEmail(email);
  if (!key) return null;
  const accounts = loadSavedAccounts();
  if (accounts[key]) return accounts[key];
  if (key === normalizeEmail(DEMO_PROFILE.email)) {
    return createDemoState();
  }
  return null;
}

export function getMostRecentAccount(): KodeAppState | null {
  const accounts = Object.values(loadSavedAccounts());
  if (accounts.length === 0) return null;
  return accounts.sort((a, b) =>
    (b.lastSavedAt ?? '').localeCompare(a.lastSavedAt ?? '')
  )[0];
}
