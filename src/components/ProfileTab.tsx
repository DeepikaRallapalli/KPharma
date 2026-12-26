import React, { useMemo, useState } from 'react';
import {
  Building2,
  Check,
  Lock,
  LogOut,
  Plus,
  RotateCcw,
  ShieldCheck,
  Target,
  Trash2,
  User,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import {
  COVER_THEMES,
  type BrandConfig,
  type CoverThemeId,
  type DayEntry,
  type ManagerRole,
  type TeamContacts,
  type UserProfile,
} from '../types/kode';
import { formatInr } from '../data/seedData';

const ALLOWED_ROLES: Array<Exclude<ManagerRole, 'Field Rep' | 'MSL'>> = [
  'Product Manager',
  'Brand Manager',
  'Senior Brand Manager',
  'Group Product Manager',
  'Marketing Head',
];

const DATA_SOURCES: Array<BrandConfig['dataSource']> = ['IQVIA', 'AWACS', 'Company sales MIS'];
const LIFECYCLE_STAGES: Array<BrandConfig['lifecycleStage']> = ['Launch', 'Growth', 'Mature'];
const BUDGET_PRESETS = [2500000, 4500000, 7500000, 10000000];

type ProfileSectionId = 'all' | 'profile' | 'brands' | 'targets' | 'budget' | 'team' | 'account';

interface ProfileTabProps {
  profile: UserProfile | null;
  brands: BrandConfig[];
  teamContacts: TeamContacts;
  entries: Record<string, DayEntry>;
  coverTheme: CoverThemeId;
  onUpdateProfile: (patch: Partial<UserProfile>) => void;
  onUpdateBrand: (brandId: string, patch: Partial<BrandConfig>) => void;
  onAddBrand: (brand: BrandConfig) => void;
  onRemoveBrand: (brandId: string) => void;
  onUpdateTeamContacts: (patch: Partial<TeamContacts>) => void;
  onResetSetup: () => void;
  onSignOut: () => void;
}

export const ProfileTab: React.FC<ProfileTabProps> = ({
  profile,
  brands,
  teamContacts,
  entries,
  coverTheme,
  onUpdateProfile,
  onUpdateBrand,
  onAddBrand,
  onRemoveBrand,
  onUpdateTeamContacts,
  onResetSetup,
  onSignOut,
}) => {
  const theme = COVER_THEMES[coverTheme];
  const [section, setSection] = useState<ProfileSectionId>('all');
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  // Local drafts for inline editing & adding
  const [profileDraft, setProfileDraft] = useState<UserProfile>({
    name: profile?.name ?? '',
    email: profile?.email ?? '',
    role: profile?.role ?? 'Brand Manager',
    company: profile?.company ?? '',
    division: profile?.division ?? '',
    reportingManager: profile?.reportingManager ?? '',
    baseLocation: profile?.baseLocation ?? '',
    authMethod: profile?.authMethod ?? 'microsoft',
    fastUnlockEnabled: profile?.fastUnlockEnabled ?? true,
    dpdpConsentedAt: profile?.dpdpConsentedAt ?? new Date().toISOString(),
  });

  const [teamDraft, setTeamDraft] = useState<TeamContacts>({ ...teamContacts });
  const [budgetDraft, setBudgetDraft] = useState<string>(String(teamContacts.approvedCycleBudgetInr || 0));

  // Brand management
  const [expandedBrandId, setExpandedBrandId] = useState<string | null>(brands[0]?.id ?? null);
  const [addingCompetitorFor, setAddingCompetitorFor] = useState<string | null>(null);
  const [competitorDraft, setCompetitorDraft] = useState('');
  const [showAddBrand, setShowAddBrand] = useState(false);
  const [newBrandName, setNewBrandName] = useState('');
  const [newBrandMolecule, setNewBrandMolecule] = useState('');
  const [newBrandTherapy, setNewBrandTherapy] = useState('');
  const [newBrandSkus, setNewBrandSkus] = useState('');

  // Confirmations (inline, no window.confirm)
  const [confirmAction, setConfirmAction] = useState<'reset' | 'signout' | null>(null);

  const showSaved = (label: string) => {
    setSavedNotice(label);
    window.setTimeout(() => setSavedNotice((cur) => (cur === label ? null : cur)), 2000);
  };

  const totalBudgetLogged = useMemo(
    () => Object.values(entries).reduce((sum, e) => sum + (e.budgetCommittedInr || 0), 0),
    [entries]
  );

  const budgetCap = teamContacts.approvedCycleBudgetInr || 0;
  const budgetUtilPct = budgetCap > 0 ? Math.min(100, Math.round((totalBudgetLogged / budgetCap) * 100)) : 0;

  const showSection = (id: Exclude<ProfileSectionId, 'all'>) => section === 'all' || section === id;

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateProfile({
      name: profileDraft.name.trim(),
      role: profileDraft.role,
      company: profileDraft.company.trim(),
      division: profileDraft.division.trim(),
      reportingManager: profileDraft.reportingManager.trim(),
      baseLocation: profileDraft.baseLocation.trim(),
    });
    showSaved('Profile details saved');
  };

  const handleSaveTeam = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateTeamContacts({
      medicalAdvisor: teamDraft.medicalAdvisor.trim(),
      regulatoryContact: teamDraft.regulatoryContact.trim(),
      supplyPlanner: teamDraft.supplyPlanner.trim(),
      salesHead: teamDraft.salesHead.trim(),
      financePartner: teamDraft.financePartner.trim(),
      agencyName: teamDraft.agencyName.trim(),
    });
    showSaved('Team details saved');
  };

  const handleSaveBudget = (amount?: number) => {
    const parsed = amount !== undefined ? amount : Math.max(0, Number(budgetDraft) || 0);
    setBudgetDraft(String(parsed));
    setTeamDraft((prev) => ({ ...prev, approvedCycleBudgetInr: parsed }));
    onUpdateTeamContacts({ approvedCycleBudgetInr: parsed });
    showSaved('Cycle budget updated');
  };

  const handleAddCompetitor = (brand: BrandConfig) => {
    const val = competitorDraft.trim();
    if (!val) return;
    if (!brand.competitors.some((c) => c.toLowerCase() === val.toLowerCase())) {
      onUpdateBrand(brand.id, { competitors: [...brand.competitors, val] });
    }
    setCompetitorDraft('');
    setAddingCompetitorFor(null);
  };

  const handleCreateBrand = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newBrandName.trim();
    if (!trimmed || brands.length >= 6) return;
    const id = `brand-${Date.now()}`;
    onAddBrand({
      id,
      name: trimmed,
      molecule: newBrandMolecule.trim() || 'Molecule TBD',
      therapyArea: newBrandTherapy.trim() || 'General',
      skus: newBrandSkus.trim() || 'Standard pack',
      cycle: brands[0]?.cycle ?? 'Cycle 1 · Jan–Mar 2027',
      lifecycleStage: 'Growth',
      zones: 'All India',
      isPrimary: brands.length === 0,
      salesTargetCr: 5,
      marketShareTargetPct: 5,
      rxTargetPerMonth: 8000,
      dataSource: 'IQVIA',
      competitors: [],
    });
    setNewBrandName('');
    setNewBrandMolecule('');
    setNewBrandTherapy('');
    setNewBrandSkus('');
    setShowAddBrand(false);
    setExpandedBrandId(id);
    showSaved('Brand added');
  };

  const initials = (profile?.name || 'BM')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');

  const sectionTabs: Array<{ id: ProfileSectionId; label: string }> = [
    { id: 'all', label: 'All' },
    { id: 'profile', label: 'Profile' },
    { id: 'brands', label: 'Brands' },
    { id: 'targets', label: 'Targets' },
    { id: 'budget', label: 'Cycle budget' },
    { id: 'team', label: 'Team' },
    { id: 'account', label: 'Account' },
  ];

  return (
    <div className="space-y-5 pb-28 lg:pb-12">
      {/* Compact Profile Identity Header */}
      <section
        className="rounded-2xl leather-surface p-5 sm:p-6 text-[#F5EFE2] flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        style={{ backgroundColor: theme.bg }}
      >
        <div className="flex items-center gap-4 min-w-0">
          <div className="w-14 h-14 rounded-2xl bg-white/10 border border-[#F1ECE0]/40 flex items-center justify-center font-display text-2xl font-semibold text-[#F1ECE0] shrink-0">
            {initials || 'BM'}
          </div>
          <div className="min-w-0">
            <h2 className="text-lg font-semibold text-white truncate">
              {profile?.name || 'Brand Manager'}
            </h2>
            <div className="text-xs text-[#F1ECE0]/90 truncate">
              {profile?.role || 'Brand Manager'} · {profile?.company || 'Pharma Company'}
            </div>
            <div className="text-[11px] text-[#9AA8BE] truncate mt-0.5">
              {profile?.email || 'No email set'}
              {profile?.baseLocation ? ` · ${profile.baseLocation}` : ''}
            </div>
          </div>
        </div>
        {savedNotice && (
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#143A6B]/90 text-white text-xs font-medium shrink-0 self-start sm:self-center">
            <Check className="w-3.5 h-3.5" />
            {savedNotice}
          </div>
        )}
      </section>

      {/* Section Filter Pills */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {sectionTabs.map((t) => (
          <button
            key={t.id}
            onClick={() => setSection(t.id)}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              section === t.id
                ? 'bg-[#0C1A30] text-[#F1ECE0]'
                : 'bg-[#F2EDE3] text-[#5A6678] hover:text-[#102038]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* 1. PROFILE DETAILS */}
      {showSection('profile') && (
        <section className="rounded-2xl bg-white border border-[#E4DDD0] p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2">
            <User className="w-4 h-4 text-[#1E4072]" />
            <h3 className="text-sm font-semibold text-[#102038]">Profile details</h3>
          </div>

          <form onSubmit={handleSaveProfile} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <label className="space-y-1">
                <span className="text-[11px] font-medium text-[#5A6678]">Full name</span>
                <input
                  value={profileDraft.name}
                  onChange={(e) => setProfileDraft((p) => ({ ...p, name: e.target.value }))}
                  className="w-full h-10 rounded-xl bg-[#FAF7F1] border border-[#E4DDD0] px-3 text-sm focus:outline-none focus:border-[#2C528C]"
                />
              </label>

              <label className="space-y-1">
                <span className="text-[11px] font-medium text-[#5A6678]">Work email</span>
                <input
                  value={profileDraft.email}
                  disabled
                  className="w-full h-10 rounded-xl bg-[#F2EDE3] border border-[#E4DDD0] px-3 text-sm text-[#5A6678] cursor-not-allowed"
                />
              </label>

              <label className="space-y-1">
                <span className="text-[11px] font-medium text-[#5A6678]">Role</span>
                <select
                  value={profileDraft.role}
                  onChange={(e) =>
                    setProfileDraft((p) => ({
                      ...p,
                      role: e.target.value as Exclude<ManagerRole, 'Field Rep' | 'MSL'>,
                    }))
                  }
                  className="w-full h-10 rounded-xl bg-[#FAF7F1] border border-[#E4DDD0] px-3 text-sm focus:outline-none focus:border-[#2C528C]"
                >
                  {ALLOWED_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-[11px] font-medium text-[#5A6678]">Company</span>
                <input
                  value={profileDraft.company}
                  onChange={(e) => setProfileDraft((p) => ({ ...p, company: e.target.value }))}
                  className="w-full h-10 rounded-xl bg-[#FAF7F1] border border-[#E4DDD0] px-3 text-sm focus:outline-none focus:border-[#2C528C]"
                />
              </label>

              <label className="space-y-1">
                <span className="text-[11px] font-medium text-[#5A6678]">Division / Therapeutic unit</span>
                <input
                  value={profileDraft.division}
                  onChange={(e) => setProfileDraft((p) => ({ ...p, division: e.target.value }))}
                  className="w-full h-10 rounded-xl bg-[#FAF7F1] border border-[#E4DDD0] px-3 text-sm focus:outline-none focus:border-[#2C528C]"
                />
              </label>

              <label className="space-y-1">
                <span className="text-[11px] font-medium text-[#5A6678]">Reporting manager</span>
                <input
                  value={profileDraft.reportingManager}
                  onChange={(e) =>
                    setProfileDraft((p) => ({ ...p, reportingManager: e.target.value }))
                  }
                  placeholder="e.g. Karthik Rao (VP Marketing)"
                  className="w-full h-10 rounded-xl bg-[#FAF7F1] border border-[#E4DDD0] px-3 text-sm focus:outline-none focus:border-[#2C528C]"
                />
              </label>

              <label className="space-y-1 sm:col-span-2">
                <span className="text-[11px] font-medium text-[#5A6678]">Base location</span>
                <input
                  value={profileDraft.baseLocation}
                  onChange={(e) => setProfileDraft((p) => ({ ...p, baseLocation: e.target.value }))}
                  placeholder="e.g. Mumbai HO"
                  className="w-full h-10 rounded-xl bg-[#FAF7F1] border border-[#E4DDD0] px-3 text-sm focus:outline-none focus:border-[#2C528C]"
                />
              </label>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-[#F3EFE6]">
              <div className="inline-flex items-center gap-1.5 text-[11px] text-[#5A6678]">
                <ShieldCheck className="w-3.5 h-3.5 text-[#143A6B]" />
                <span>
                  Signed in via{' '}
                  {profile?.authMethod === 'microsoft'
                    ? 'Microsoft SSO'
                    : profile?.authMethod === 'okta'
                      ? 'Okta SSO'
                      : 'Work Email OTP'}
                </span>
              </div>
              <button
                type="submit"
                className="px-4 h-9 rounded-xl bg-[#0C1A30] text-[#F1ECE0] text-xs font-semibold hover:bg-[#172B4D] cursor-pointer"
              >
                Save profile
              </button>
            </div>
          </form>
        </section>
      )}

      {/* 2. BRAND DETAILS */}
      {showSection('brands') && (
        <section className="rounded-2xl bg-white border border-[#E4DDD0] p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Building2 className="w-4 h-4 text-[#1E4072]" />
              <h3 className="text-sm font-semibold text-[#102038]">
                Brand details ({brands.length}/6)
              </h3>
            </div>
            {brands.length < 6 && (
              <button
                onClick={() => setShowAddBrand((v) => !v)}
                className="inline-flex items-center gap-1 px-3 h-8 rounded-lg bg-[#E9EFF8] text-[#1E4072] text-xs font-semibold hover:bg-[#E6EDF7] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add brand
              </button>
            )}
          </div>

          {showAddBrand && (
            <form
              onSubmit={handleCreateBrand}
              className="rounded-xl bg-[#FAF7F1] border border-[#E4DDD0] p-4 space-y-3"
            >
              <div className="text-xs font-semibold text-[#102038]">New brand</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  required
                  value={newBrandName}
                  onChange={(e) => setNewBrandName(e.target.value)}
                  placeholder="Brand name (e.g. Neurozen)"
                  className="h-9 rounded-lg bg-white border border-[#E4DDD0] px-3 text-xs focus:outline-none focus:border-[#2C528C]"
                />
                <input
                  value={newBrandMolecule}
                  onChange={(e) => setNewBrandMolecule(e.target.value)}
                  placeholder="Molecule"
                  className="h-9 rounded-lg bg-white border border-[#E4DDD0] px-3 text-xs focus:outline-none focus:border-[#2C528C]"
                />
                <input
                  value={newBrandTherapy}
                  onChange={(e) => setNewBrandTherapy(e.target.value)}
                  placeholder="Therapy area"
                  className="h-9 rounded-lg bg-white border border-[#E4DDD0] px-3 text-xs focus:outline-none focus:border-[#2C528C]"
                />
                <input
                  value={newBrandSkus}
                  onChange={(e) => setNewBrandSkus(e.target.value)}
                  placeholder="SKUs (e.g. 5 mg · 10 mg)"
                  className="h-9 rounded-lg bg-white border border-[#E4DDD0] px-3 text-xs focus:outline-none focus:border-[#2C528C]"
                />
              </div>
              <div className="flex items-center gap-2 justify-end">
                <button
                  type="button"
                  onClick={() => setShowAddBrand(false)}
                  className="px-3 h-8 rounded-lg text-xs text-[#5A6678] hover:text-[#102038] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-3.5 h-8 rounded-lg bg-[#0C1A30] text-[#F1ECE0] text-xs font-semibold cursor-pointer"
                >
                  Create brand
                </button>
              </div>
            </form>
          )}

          <div className="divide-y divide-[#F3EFE6]">
            {brands.map((b) => {
              const isExpanded = expandedBrandId === b.id;
              return (
                <div key={b.id} className="py-3.5 first:pt-0 last:pb-0 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => setExpandedBrandId(isExpanded ? null : b.id)}
                      className="text-left min-w-0 cursor-pointer"
                    >
                      <div className="text-sm font-semibold text-[#102038] flex items-center gap-2">
                        <span>{b.name}</span>
                        {b.isPrimary && (
                          <span className="text-[10px] font-semibold uppercase tracking-wider text-[#1E4072] bg-[#E9EFF8] px-1.5 py-0.5 rounded">
                            Primary
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-[#5A6678] mt-0.5">
                        {b.molecule} · {b.therapyArea} · {b.skus} · {b.lifecycleStage}
                      </div>
                    </button>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setExpandedBrandId(isExpanded ? null : b.id)}
                        className="text-xs font-medium text-[#1E4072] hover:underline cursor-pointer"
                      >
                        {isExpanded ? 'Done' : 'Edit'}
                      </button>
                      {brands.length > 1 && (
                        <button
                          type="button"
                          onClick={() => {
                            onRemoveBrand(b.id);
                            showSaved('Brand removed');
                          }}
                          aria-label={`Remove ${b.name}`}
                          className="text-[#8792A2] hover:text-[#0C1A30] cursor-pointer p-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="rounded-xl bg-[#FAF7F1] border border-[#EFEAE0] p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <label className="space-y-1">
                        <span className="text-[11px] text-[#5A6678]">Brand name</span>
                        <input
                          value={b.name}
                          onChange={(e) => onUpdateBrand(b.id, { name: e.target.value })}
                          className="w-full h-9 rounded-lg bg-white border border-[#E4DDD0] px-2.5 text-xs focus:outline-none focus:border-[#2C528C]"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-[11px] text-[#5A6678]">Molecule</span>
                        <input
                          value={b.molecule}
                          onChange={(e) => onUpdateBrand(b.id, { molecule: e.target.value })}
                          className="w-full h-9 rounded-lg bg-white border border-[#E4DDD0] px-2.5 text-xs focus:outline-none focus:border-[#2C528C]"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-[11px] text-[#5A6678]">Therapy area</span>
                        <input
                          value={b.therapyArea}
                          onChange={(e) => onUpdateBrand(b.id, { therapyArea: e.target.value })}
                          className="w-full h-9 rounded-lg bg-white border border-[#E4DDD0] px-2.5 text-xs focus:outline-none focus:border-[#2C528C]"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-[11px] text-[#5A6678]">SKUs</span>
                        <input
                          value={b.skus}
                          onChange={(e) => onUpdateBrand(b.id, { skus: e.target.value })}
                          className="w-full h-9 rounded-lg bg-white border border-[#E4DDD0] px-2.5 text-xs focus:outline-none focus:border-[#2C528C]"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-[11px] text-[#5A6678]">Zones</span>
                        <input
                          value={b.zones}
                          onChange={(e) => onUpdateBrand(b.id, { zones: e.target.value })}
                          className="w-full h-9 rounded-lg bg-white border border-[#E4DDD0] px-2.5 text-xs focus:outline-none focus:border-[#2C528C]"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-[11px] text-[#5A6678]">Lifecycle stage</span>
                        <select
                          value={b.lifecycleStage}
                          onChange={(e) =>
                            onUpdateBrand(b.id, {
                              lifecycleStage: e.target.value as BrandConfig['lifecycleStage'],
                            })
                          }
                          className="w-full h-9 rounded-lg bg-white border border-[#E4DDD0] px-2.5 text-xs focus:outline-none focus:border-[#2C528C]"
                        >
                          {LIFECYCLE_STAGES.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="space-y-1 sm:col-span-2">
                        <span className="text-[11px] text-[#5A6678]">Cycle label</span>
                        <input
                          value={b.cycle}
                          onChange={(e) => onUpdateBrand(b.id, { cycle: e.target.value })}
                          className="w-full h-9 rounded-lg bg-white border border-[#E4DDD0] px-2.5 text-xs focus:outline-none focus:border-[#2C528C]"
                        />
                      </label>
                    </div>
                  )}

                  {/* Competitors list */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] text-[#5A6678] mr-0.5">Competitors:</span>
                    {b.competitors.map((comp) => (
                      <span
                        key={comp}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#F2EDE3] text-[11px] text-[#102038]"
                      >
                        {comp}
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateBrand(b.id, {
                              competitors: b.competitors.filter((item) => item !== comp),
                            })
                          }
                          aria-label={`Remove ${comp} from ${b.name}`}
                          className="text-[#5A6678] hover:text-[#0C1A30] cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                    {addingCompetitorFor === b.id ? (
                      <div className="inline-flex items-center gap-1">
                        <input
                          autoFocus
                          value={competitorDraft}
                          onChange={(e) => setCompetitorDraft(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleAddCompetitor(b);
                            if (e.key === 'Escape') {
                              setAddingCompetitorFor(null);
                              setCompetitorDraft('');
                            }
                          }}
                          placeholder="Competitor name"
                          className="w-32 h-6 rounded-md bg-[#FAF7F1] border border-[#2C528C] px-2 text-[11px] focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => handleAddCompetitor(b)}
                          className="px-2 h-6 rounded-md bg-[#0C1A30] text-white text-[11px] font-medium cursor-pointer"
                        >
                          Add
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setAddingCompetitorFor(b.id);
                          setCompetitorDraft('');
                        }}
                        className="inline-flex items-center gap-0.5 text-[11px] font-medium text-[#1E4072] hover:underline cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                        Add
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 3. TARGET DETAILS */}
      {showSection('targets') && (
        <section className="rounded-2xl bg-white border border-[#E4DDD0] p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Target className="w-4 h-4 text-[#1E4072]" />
            <h3 className="text-sm font-semibold text-[#102038]">Target details</h3>
          </div>

          <div className="space-y-4">
            {brands.map((b) => (
              <div
                key={b.id}
                className="rounded-xl bg-[#FAF7F1] border border-[#EFEAE0] p-4 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-semibold text-[#102038]">{b.name}</div>
                  <div className="text-[11px] text-[#5A6678]">{b.cycle}</div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <label className="space-y-1">
                    <span className="text-[11px] text-[#5A6678]">Sales target (₹ Cr)</span>
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      value={b.salesTargetCr}
                      onChange={(e) =>
                        onUpdateBrand(b.id, { salesTargetCr: Number(e.target.value) || 0 })
                      }
                      className="w-full h-9 rounded-lg bg-white border border-[#E4DDD0] px-2.5 text-sm font-mono tabular-nums focus:outline-none focus:border-[#2C528C]"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] text-[#5A6678]">Market share (%)</span>
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      max="100"
                      value={b.marketShareTargetPct}
                      onChange={(e) =>
                        onUpdateBrand(b.id, {
                          marketShareTargetPct: Number(e.target.value) || 0,
                        })
                      }
                      className="w-full h-9 rounded-lg bg-white border border-[#E4DDD0] px-2.5 text-sm font-mono tabular-nums focus:outline-none focus:border-[#2C528C]"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] text-[#5A6678]">Rx target / month</span>
                    <input
                      type="number"
                      step="100"
                      min="0"
                      value={b.rxTargetPerMonth}
                      onChange={(e) =>
                        onUpdateBrand(b.id, { rxTargetPerMonth: Number(e.target.value) || 0 })
                      }
                      className="w-full h-9 rounded-lg bg-white border border-[#E4DDD0] px-2.5 text-sm font-mono tabular-nums focus:outline-none focus:border-[#2C528C]"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] text-[#5A6678]">Data source</span>
                    <select
                      value={b.dataSource}
                      onChange={(e) =>
                        onUpdateBrand(b.id, {
                          dataSource: e.target.value as BrandConfig['dataSource'],
                        })
                      }
                      className="w-full h-9 rounded-lg bg-white border border-[#E4DDD0] px-2.5 text-xs focus:outline-none focus:border-[#2C528C]"
                    >
                      {DATA_SOURCES.map((ds) => (
                        <option key={ds} value={ds}>
                          {ds}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              </div>
            ))}
          </div>
          <p className="text-[11px] text-[#5A6678]">Target changes save automatically to your journal.</p>
        </section>
      )}

      {/* 4. CYCLE BUDGET */}
      {showSection('budget') && (
        <section className="rounded-2xl bg-white border border-[#E4DDD0] p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Wallet className="w-4 h-4 text-[#1E4072]" />
              <h3 className="text-sm font-semibold text-[#102038]">Cycle budget</h3>
            </div>
            <span className="text-xs font-mono tabular-nums text-[#5A6678]">
              {brands[0]?.cycle ?? 'Cycle 1'}
            </span>
          </div>

          <div className="rounded-xl bg-[#FAF7F1] border border-[#EFEAE0] p-4 space-y-2.5">
            <div className="flex items-baseline justify-between gap-2">
              <div>
                <div className="text-[11px] text-[#5A6678]">Approved cycle budget cap</div>
                <div className="text-2xl font-semibold font-mono tabular-nums text-[#102038] mt-0.5">
                  {formatInr(budgetCap)}
                </div>
              </div>
              <div className="text-right">
                <div className="text-[11px] text-[#5A6678]">Logged so far</div>
                <div className="text-sm font-semibold font-mono tabular-nums text-[#1E4072]">
                  {formatInr(totalBudgetLogged)} ({budgetUtilPct}%)
                </div>
              </div>
            </div>
            <div className="h-2 rounded-full bg-[#E4DDD0] overflow-hidden">
              <div
                className="h-full rounded-full transition-all"
                style={{
                  width: `${budgetUtilPct}%`,
                  background: 'linear-gradient(90deg, #2C528C 0%, #0C1A30 100%)',
                }}
              />
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-end gap-3">
            <label className="flex-1 space-y-1">
              <span className="text-[11px] font-medium text-[#5A6678]">Update approved budget (₹)</span>
              <input
                type="number"
                min="0"
                step="50000"
                value={budgetDraft}
                onChange={(e) => setBudgetDraft(e.target.value)}
                className="w-full h-10 rounded-xl bg-[#FAF7F1] border border-[#E4DDD0] px-3 text-sm font-mono tabular-nums focus:outline-none focus:border-[#2C528C]"
              />
            </label>
            <button
              type="button"
              onClick={() => handleSaveBudget()}
              className="px-4 h-10 rounded-xl bg-[#0C1A30] text-[#F1ECE0] text-xs font-semibold hover:bg-[#172B4D] cursor-pointer shrink-0"
            >
              Update budget
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] text-[#5A6678]">Quick set:</span>
            {BUDGET_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => handleSaveBudget(preset)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-mono tabular-nums cursor-pointer ${
                  budgetCap === preset
                    ? 'bg-[#0C1A30] text-[#F1ECE0]'
                    : 'bg-[#F2EDE3] text-[#102038] hover:bg-[#E7E0D3]'
                }`}
              >
                {formatInr(preset)}
              </button>
            ))}
          </div>
        </section>
      )}

      {/* 5. TEAM DETAILS */}
      {showSection('team') && (
        <section className="rounded-2xl bg-white border border-[#E4DDD0] p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-[#1E4072]" />
            <h3 className="text-sm font-semibold text-[#102038]">Team details</h3>
          </div>

          <form onSubmit={handleSaveTeam} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <label className="space-y-1">
                <span className="text-[11px] font-medium text-[#5A6678]">Medical advisor</span>
                <input
                  value={teamDraft.medicalAdvisor}
                  onChange={(e) => setTeamDraft((t) => ({ ...t, medicalAdvisor: e.target.value }))}
                  className="w-full h-10 rounded-xl bg-[#FAF7F1] border border-[#E4DDD0] px-3 text-sm focus:outline-none focus:border-[#2C528C]"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] font-medium text-[#5A6678]">Regulatory contact</span>
                <input
                  value={teamDraft.regulatoryContact}
                  onChange={(e) =>
                    setTeamDraft((t) => ({ ...t, regulatoryContact: e.target.value }))
                  }
                  className="w-full h-10 rounded-xl bg-[#FAF7F1] border border-[#E4DDD0] px-3 text-sm focus:outline-none focus:border-[#2C528C]"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] font-medium text-[#5A6678]">Supply planner</span>
                <input
                  value={teamDraft.supplyPlanner}
                  onChange={(e) => setTeamDraft((t) => ({ ...t, supplyPlanner: e.target.value }))}
                  className="w-full h-10 rounded-xl bg-[#FAF7F1] border border-[#E4DDD0] px-3 text-sm focus:outline-none focus:border-[#2C528C]"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] font-medium text-[#5A6678]">Sales head</span>
                <input
                  value={teamDraft.salesHead}
                  onChange={(e) => setTeamDraft((t) => ({ ...t, salesHead: e.target.value }))}
                  className="w-full h-10 rounded-xl bg-[#FAF7F1] border border-[#E4DDD0] px-3 text-sm focus:outline-none focus:border-[#2C528C]"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] font-medium text-[#5A6678]">Finance partner</span>
                <input
                  value={teamDraft.financePartner}
                  onChange={(e) => setTeamDraft((t) => ({ ...t, financePartner: e.target.value }))}
                  className="w-full h-10 rounded-xl bg-[#FAF7F1] border border-[#E4DDD0] px-3 text-sm focus:outline-none focus:border-[#2C528C]"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] font-medium text-[#5A6678]">Creative / medical agency</span>
                <input
                  value={teamDraft.agencyName}
                  onChange={(e) => setTeamDraft((t) => ({ ...t, agencyName: e.target.value }))}
                  className="w-full h-10 rounded-xl bg-[#FAF7F1] border border-[#E4DDD0] px-3 text-sm focus:outline-none focus:border-[#2C528C]"
                />
              </label>
            </div>

            <div className="flex justify-end pt-2 border-t border-[#F3EFE6]">
              <button
                type="submit"
                className="px-4 h-9 rounded-xl bg-[#0C1A30] text-[#F1ECE0] text-xs font-semibold hover:bg-[#172B4D] cursor-pointer"
              >
                Save team details
              </button>
            </div>
          </form>
        </section>
      )}

      {/* 6. ACCOUNT, PREFERENCES, RESET SETUP & SIGN OUT */}
      {showSection('account') && (
        <section className="rounded-2xl bg-white border border-[#E4DDD0] p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Lock className="w-4 h-4 text-[#1E4072]" />
            <h3 className="text-sm font-semibold text-[#102038]">Account & preferences</h3>
          </div>

          <div className="flex items-center justify-between py-2 border-b border-[#F3EFE6]">
            <div>
              <div className="text-xs font-medium text-[#102038]">Face ID / fingerprint unlock</div>
              <div className="text-[11px] text-[#5A6678]">Quick unlock for daily journal access</div>
            </div>
            <button
              role="switch"
              aria-checked={Boolean(profile?.fastUnlockEnabled)}
              onClick={() =>
                onUpdateProfile({ fastUnlockEnabled: !profile?.fastUnlockEnabled })
              }
              className={`w-10 h-5.5 rounded-full transition-colors p-0.5 cursor-pointer ${
                profile?.fastUnlockEnabled ? 'bg-[#143A6B]' : 'bg-[#D6CFC2]'
              }`}
            >
              <span
                className={`block w-4.5 h-4.5 rounded-full bg-white transition-transform ${
                  profile?.fastUnlockEnabled ? 'translate-x-4.5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          <div className="space-y-3 pt-1">
            {/* Reset Setup */}
            <div className="rounded-xl bg-[#FAF7F1] border border-[#EFEAE0] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="text-xs font-semibold text-[#102038]">Reset setup</div>
                <div className="text-[11px] text-[#5A6678]">
                  Re-run brands, targets, budget, and team setup. Your profile and consent stay saved.
                </div>
              </div>
              {confirmAction === 'reset' ? (
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setConfirmAction(null)}
                    className="px-3 h-8 rounded-lg text-xs text-[#5A6678] hover:text-[#102038] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={onResetSetup}
                    className="px-3 h-8 rounded-lg bg-[#1E4072] text-white text-xs font-semibold cursor-pointer"
                  >
                    Confirm reset
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmAction('reset')}
                  className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-xl border border-[#BCCCE0] text-xs font-semibold text-[#1E4072] hover:bg-[#E9EFF8] cursor-pointer shrink-0 self-start sm:self-center"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset setup
                </button>
              )}
            </div>

            {/* Sign Out */}
            <div className="rounded-xl bg-[#F0F4FA] border border-[#BACBE0] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="text-xs font-semibold text-[#081224]">Sign out</div>
                <div className="text-[11px] text-[#30496B]">
                  End your current session and return to the sign-in screen.
                </div>
              </div>
              {confirmAction === 'signout' ? (
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setConfirmAction(null)}
                    className="px-3 h-8 rounded-lg text-xs text-[#5A6678] hover:text-[#102038] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={onSignOut}
                    className="px-3 h-8 rounded-lg bg-[#0C1A30] text-white text-xs font-semibold cursor-pointer"
                  >
                    Confirm sign out
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmAction('signout')}
                  className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-xl border border-[#8FA8C8] text-xs font-semibold text-[#0C1A30] hover:bg-[#E3EAF4] cursor-pointer shrink-0 self-start sm:self-center"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Sign out
                </button>
              )}
            </div>
          </div>
        </section>
      )}
    </div>
  );
};
