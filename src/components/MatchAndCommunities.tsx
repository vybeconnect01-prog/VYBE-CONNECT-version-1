import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  Crown,
  EyeOff,
  Flag,
  Globe,
  Lock,
  Megaphone,
  Palette,
  Plus,
  Send,
  ShieldBan,
  SkipForward,
  SlidersHorizontal,
  Sparkles,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { PREMIUM_COMMUNITY_THEMES } from '../data/premiumConfig';
import { COMMUNITY_CATEGORIES } from '../data/seedData';
import {
  AppSection,
  CommunityItem,
  DiscoveryPreferencesState,
  MatchCandidate,
  UserSubscriptionState,
} from '../types/vybe';

/* ================= 1. MATCH VIEW ================= */
interface MatchViewProps {
  candidates: MatchCandidate[];
  userInterests: string[];
  userCountry?: string;
  userLanguage?: string;
  followedHandles?: string[];
  blockedHandles?: string[];
  joinedCommunityCategories?: string[];
  discoveryPreferences?: DiscoveryPreferencesState;
  embedded?: boolean;
  premiumState?: UserSubscriptionState | null;
  getAuthToken?: () => Promise<string | null>;
  onUpdatePremiumPreferences?: (patch: {
    discoveryPreferences?: {
      preferredCity?: string;
      sortMode?: 'relevance' | 'shared_interests' | 'recent_active';
      verifiedOnly?: boolean;
    };
  }) => Promise<boolean> | void;
  onOpenPremium?: () => void;
  onOpenSection?: (section: AppSection) => void;
  onConnect: (id: string) => void;
  onBlock: (id: string) => void;
  onSkip?: (candidate: MatchCandidate) => void;
  onHideCreator?: (handle: string, name?: string) => void;
  onToggleFollowHandle?: (handle: string) => void;
  onOpenCreatorProfileByHandle?: (handle: string) => void;
  onReport: (handle: string) => void;
  onOpenPrivacySettings: () => void;
  onOpenDiscoveryPreferences?: () => void;
}

export function MatchView({
  candidates,
  userInterests,
  userCountry = '',
  userLanguage = '',
  followedHandles = [],
  blockedHandles = [],
  joinedCommunityCategories = [],
  discoveryPreferences,
  embedded = false,
  premiumState = null,
  getAuthToken,
  onUpdatePremiumPreferences,
  onOpenPremium,
  onOpenSection,
  onConnect,
  onBlock,
  onSkip,
  onHideCreator,
  onToggleFollowHandle,
  onOpenCreatorProfileByHandle,
  onReport,
  onOpenPrivacySettings,
  onOpenDiscoveryPreferences,
}: MatchViewProps) {
  const [selectedInterest, setSelectedInterest] = useState<string>('All');
  const [languageFilter, setLanguageFilter] = useState<string>('All');

  const isConnectionPremium = Boolean(premiumState?.entitlements?.connectionPremium);

  const [preferredCity, setPreferredCity] = useState<string>(
    premiumState?.preferences?.discoveryPreferences?.preferredCity || ''
  );
  const [sortMode, setSortMode] = useState<'relevance' | 'shared_interests' | 'recent_active'>(
    premiumState?.preferences?.discoveryPreferences?.sortMode || 'relevance'
  );
  const [verifiedOnly, setVerifiedOnly] = useState<boolean>(
    Boolean(premiumState?.preferences?.discoveryPreferences?.verifiedOnly)
  );
  const [savingPrefs, setSavingPrefs] = useState(false);

  useEffect(() => {
    setPreferredCity(premiumState?.preferences?.discoveryPreferences?.preferredCity || '');
    setSortMode(premiumState?.preferences?.discoveryPreferences?.sortMode || 'relevance');
    setVerifiedOnly(Boolean(premiumState?.preferences?.discoveryPreferences?.verifiedOnly));
  }, [
    premiumState?.preferences?.discoveryPreferences?.preferredCity,
    premiumState?.preferences?.discoveryPreferences?.sortMode,
    premiumState?.preferences?.discoveryPreferences?.verifiedOnly,
  ]);

  const [skippedIds, setSkippedIds] = useState<string[]>([]);

  const blockedSet = useMemo(
    () => new Set(blockedHandles.map((h) => h.trim().toLowerCase())),
    [blockedHandles]
  );
  const followedSet = useMemo(
    () => new Set(followedHandles.map((h) => h.trim().toLowerCase())),
    [followedHandles]
  );

  const visible = useMemo(() => {
    const cityNeedle = isConnectionPremium ? preferredCity.trim().toLowerCase() : '';
    const base = candidates.filter((c) => {
      if (c.status === 'blocked') return false;
      if (skippedIds.includes(c.id)) return false;
      if (blockedSet.has(c.handle.trim().toLowerCase())) return false;
      const matchInterest =
        selectedInterest === 'All' || c.interests.includes(selectedInterest);
      const matchLang =
        languageFilter === 'All' ||
        c.language.toLowerCase().includes(languageFilter.toLowerCase());
      const matchCity =
        !cityNeedle ||
        c.city.toLowerCase().includes(cityNeedle) ||
        (c.country || '').toLowerCase().includes(cityNeedle);
      const matchTrusted = !isConnectionPremium || !verifiedOnly || c.status === 'accepted';
      return matchInterest && matchLang && matchCity && matchTrusted;
    });

    const prefInterests = discoveryPreferences?.preferredTopics ?? [];
    const prefLangs = discoveryPreferences?.preferredLanguages ?? [];

    const scoreCandidate = (c: MatchCandidate) => {
      let score = c.interests.filter((i) => userInterests.includes(i)).length * 3;
      score += c.interests.filter((i) => joinedCommunityCategories.includes(i)).length * 2;
      score += c.interests.filter((i) => prefInterests.includes(i)).length * 2;
      if (userCountry && c.country && c.country.toLowerCase() === userCountry.toLowerCase()) {
        score += 2;
      }
      if (
        (userLanguage && c.language.toLowerCase().includes(userLanguage.toLowerCase())) ||
        prefLangs.some((l) => c.language.toLowerCase().includes(l.toLowerCase()))
      ) {
        score += 1.5;
      }
      return score;
    };

    if (!isConnectionPremium) {
      return [...base].sort((a, b) => scoreCandidate(b) - scoreCandidate(a));
    }

    return [...base].sort((a, b) => {
      if (sortMode === 'shared_interests') {
        const aShared = a.interests.filter((i) => userInterests.includes(i)).length;
        const bShared = b.interests.filter((i) => userInterests.includes(i)).length;
        return bShared - aShared;
      }
      if (sortMode === 'recent_active') {
        return b.id.localeCompare(a.id);
      }
      const aCityBoost =
        cityNeedle && a.city.toLowerCase().includes(cityNeedle) ? 1 : 0;
      const bCityBoost =
        cityNeedle && b.city.toLowerCase().includes(cityNeedle) ? 1 : 0;
      if (bCityBoost !== aCityBoost) return bCityBoost - aCityBoost;
      return scoreCandidate(b) - scoreCandidate(a);
    });
  }, [
    blockedSet,
    candidates,
    discoveryPreferences?.preferredLanguages,
    discoveryPreferences?.preferredTopics,
    isConnectionPremium,
    joinedCommunityCategories,
    languageFilter,
    preferredCity,
    selectedInterest,
    skippedIds,
    sortMode,
    userCountry,
    userInterests,
    userLanguage,
    verifiedOnly,
  ]);

  const handleSavePrefs = async () => {
    if (!isConnectionPremium || !onUpdatePremiumPreferences) return;
    setSavingPrefs(true);
    await onUpdatePremiumPreferences({
      discoveryPreferences: {
        preferredCity: preferredCity.trim(),
        sortMode,
        verifiedOnly,
      },
    });
    setSavingPrefs(false);
  };

  return (
    <section
      className={
        embedded
          ? 'w-full'
          : 'w-full h-full overflow-y-auto no-scrollbar bg-obsidian pt-3 pb-20 lg:pb-6 px-3 lg:px-6'
      }
    >
      <div className={embedded ? '' : 'max-w-6xl mx-auto'}>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <h1 className="font-display font-extrabold text-lg lg:text-xl text-white">
              Interest <span className="vybe-gradient-text">Match</span>
            </h1>
            <p className="text-[11px] text-zinc-400">
              18+ mutual-consent creator &amp; friend discovery · No forced conversations
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            {onOpenDiscoveryPreferences && (
              <button
                type="button"
                onClick={onOpenDiscoveryPreferences}
                className="min-h-[32px] px-3 py-1 rounded-lg bg-white/[0.05] hover:bg-white/10 text-[11px] font-semibold text-zinc-200 hover:text-vybeCyan inline-flex items-center gap-1.5 cursor-pointer"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Preferences</span>
              </button>
            )}
            <button
              type="button"
              onClick={onOpenPrivacySettings}
              className="min-h-[32px] px-3 py-1 rounded-lg bg-white/[0.05] hover:bg-white/10 text-[11px] font-semibold text-zinc-200 hover:text-white cursor-pointer"
            >
              Privacy Controls
            </button>
          </div>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-2 mb-3">
          <select
            aria-label="Filter by interest category"
            value={selectedInterest}
            onChange={(e) => setSelectedInterest(e.target.value)}
            className="bg-white/[0.04] border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-vybeCyan"
          >
            <option value="All">All Interests</option>
            {COMMUNITY_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by language"
            value={languageFilter}
            onChange={(e) => setLanguageFilter(e.target.value)}
            className="bg-white/[0.04] border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-vybeCyan"
          >
            <option value="All">All Languages</option>
            <option value="English">English</option>
            <option value="Swahili">Swahili</option>
            <option value="Zulu">Zulu</option>
            <option value="Yoruba">Yoruba</option>
          </select>
        </div>

        {/* VYBE+ Connection Discovery Preferences */}
        <div className="mb-4 rounded-xl border border-[#A020F0]/35 bg-[#121218] p-3">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
            <div className="flex items-center gap-1.5 text-xs font-extrabold text-white">
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#C084FC]" />
              <span>VYBE+ Discovery Preferences</span>
            </div>
            {!isConnectionPremium && onOpenPremium && (
              <button
                type="button"
                onClick={onOpenPremium}
                className="min-h-[28px] px-2.5 py-1 rounded-lg bg-[#A020F0] text-white text-[10px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
              >
                <Crown className="w-3 h-3" />
                <span>Unlock with VYBE+</span>
              </button>
            )}
          </div>

          {isConnectionPremium ? (
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={preferredCity}
                onChange={(e) => setPreferredCity(e.target.value)}
                placeholder="Preferred city (e.g. Nairobi, Lagos)..."
                aria-label="Preferred discovery city"
                className="flex-1 min-w-[160px] bg-black border border-white/15 rounded-lg px-2.5 py-1.5 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-[#A020F0]"
              />
              <select
                aria-label="Sort match discovery"
                value={sortMode}
                onChange={(e) =>
                  setSortMode(e.target.value as 'relevance' | 'shared_interests' | 'recent_active')
                }
                className="bg-black border border-white/15 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-[#A020F0]"
              >
                <option value="relevance">Sort: Relevance</option>
                <option value="shared_interests">Sort: Shared Interests</option>
                <option value="recent_active">Sort: Recent</option>
              </select>
              <button
                type="button"
                onClick={() => setVerifiedOnly((v) => !v)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                  verifiedOnly
                    ? 'bg-[#A020F0]/20 border-[#A020F0]/60 text-[#D8B4FE]'
                    : 'bg-black border-white/15 text-zinc-300'
                }`}
              >
                {verifiedOnly ? 'Connected Only: On' : 'Connected Only: Off'}
              </button>
              <button
                type="button"
                disabled={savingPrefs}
                onClick={() => void handleSavePrefs()}
                className="px-3 py-1.5 rounded-lg bg-[#A020F0] hover:bg-[#8E1BD8] text-white text-xs font-extrabold cursor-pointer disabled:opacity-60"
              >
                {savingPrefs ? 'Saving...' : 'Save Preferences'}
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2 text-[11px] text-zinc-400">
              <Lock className="w-3.5 h-3.5 text-[#C084FC] shrink-0" />
              <span>
                Filter mutual-consent discovery by city, shared-interest sorting, and trusted connections with VYBE+.
              </span>
            </div>
          )}
        </div>

        {/* Candidate Cards */}
        {visible.length === 0 ? (
          <div className="py-8 text-center text-xs text-zinc-400">
            No profiles match your selected interest or language filters.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {visible.map((c) => {
              const shared = c.interests.filter((i) =>
                userInterests.includes(i)
              );
              return (
                <div
                  key={c.id}
                  className="bg-white/[0.03] border border-white/8 rounded-xl p-3 flex flex-col justify-between gap-2.5"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => onOpenCreatorProfileByHandle?.(c.handle)}
                        className={`flex items-center gap-3 min-w-0 text-left ${
                          onOpenCreatorProfileByHandle ? 'cursor-pointer group' : 'cursor-default'
                        }`}
                      >
                        <div className="w-12 h-12 rounded-full vybe-gradient-bg p-0.5 shrink-0">
                          <div className="w-full h-full rounded-full bg-zinc-900 flex items-center justify-center font-display font-bold text-sm text-white">
                            {c.initials}
                          </div>
                        </div>
                        <div className="min-w-0">
                          <h2 className="font-display font-bold text-sm text-white truncate group-hover:text-vybeCyan transition">
                            {c.name}
                          </h2>
                          <p className="text-xs text-vybeCyan truncate">{c.handle}</p>
                        </div>
                      </button>

                      <div className="flex items-center gap-1 shrink-0">
                        {onSkip && (
                          <button
                            type="button"
                            onClick={() => {
                              setSkippedIds((prev) => [...prev, c.id]);
                              onSkip(c);
                            }}
                            aria-label={`Skip ${c.handle}`}
                            title="Skip profile"
                            className="w-8 h-8 rounded-lg hover:bg-white/10 flex items-center justify-center text-zinc-400 hover:text-white cursor-pointer"
                          >
                            <SkipForward className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {onHideCreator && (
                          <button
                            type="button"
                            onClick={() => {
                              setSkippedIds((prev) => [...prev, c.id]);
                              onHideCreator(c.handle, c.name);
                            }}
                            aria-label={`Hide ${c.handle}`}
                            title="Hide creator"
                            className="w-8 h-8 rounded-lg hover:bg-white/10 flex items-center justify-center text-zinc-400 hover:text-amber-300 cursor-pointer"
                          >
                            <EyeOff className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onReport(c.handle)}
                          aria-label={`Report ${c.handle}`}
                          title="Report user"
                          className="w-8 h-8 rounded-lg hover:bg-white/10 flex items-center justify-center text-zinc-400 hover:text-vybeCyan cursor-pointer"
                        >
                          <Flag className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onBlock(c.id)}
                          aria-label={`Block ${c.handle}`}
                          title="Block user"
                          className="w-8 h-8 rounded-lg hover:bg-white/10 flex items-center justify-center text-zinc-400 hover:text-red-400 cursor-pointer"
                        >
                          <ShieldBan className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <p className="text-xs text-zinc-300 mt-3 leading-relaxed">
                      {c.bio}
                    </p>

                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-zinc-400 mt-3">
                      <span className="inline-flex items-center gap-1">
                        <Globe className="w-3 h-3" /> {c.city}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{c.language}</span>
                      {shared.length > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-vybeCyan font-semibold">
                            {shared.length} shared interest{shared.length > 1 ? 's' : ''}
                          </span>
                        </>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-1.5 mt-3">
                      {c.interests.map((interest) => (
                        <span
                          key={interest}
                          className="text-[11px] text-zinc-300 bg-surface border border-white/10 rounded-lg px-2.5 py-0.5"
                        >
                          {interest}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onConnect(c.id)}
                      className={`flex-1 py-2.5 min-h-[42px] rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
                        c.status === 'accepted'
                          ? 'bg-vybeCyan/15 text-vybeCyan border border-vybeCyan/30'
                          : c.status === 'pending'
                          ? 'bg-white/10 text-zinc-200'
                          : 'bg-vybePurple text-white hover:brightness-110'
                      }`}
                    >
                      {c.status === 'accepted' ? (
                        <>
                          <UserCheck className="w-4 h-4" />
                          <span>Connected</span>
                        </>
                      ) : c.status === 'pending' ? (
                        <span>Connection Request Sent</span>
                      ) : (
                        <>
                          <UserPlus className="w-4 h-4" />
                          <span>Connect</span>
                        </>
                      )}
                    </button>
                    {onToggleFollowHandle && (
                      <button
                        type="button"
                        onClick={() => onToggleFollowHandle(c.handle)}
                        className={`px-3 py-2.5 min-h-[42px] rounded-xl text-xs font-bold border transition cursor-pointer ${
                          followedSet.has(c.handle.trim().toLowerCase())
                            ? 'bg-white/10 border-white/15 text-vybeCyan'
                            : 'bg-white/5 border-white/10 text-zinc-200 hover:border-vybeCyan/40 hover:text-white'
                        }`}
                      >
                        {followedSet.has(c.handle.trim().toLowerCase()) ? 'Following' : 'Follow'}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}

/* ================= 2. COMMUNITIES VIEW ================= */
interface CommunitiesViewProps {
  communities: CommunityItem[];
  initialCommunityId?: string | null;
  premiumState?: UserSubscriptionState | null;
  getAuthToken?: () => Promise<string | null>;
  onOpenPremium?: () => void;
  onOpenSection?: (section: AppSection) => void;
  onUpdateCommunityTheme?: (
    communityId: string,
    theme: NonNullable<CommunityItem['premiumTheme']>,
    spotlight?: string
  ) => void;
  onToggleJoin: (communityId: string) => void;
  onCreateCommunity: (payload: {
    name: string;
    category: string;
    description: string;
    visibility: 'public' | 'private';
  }) => void;
  onPostInCommunity: (communityId: string, text: string) => void;
  onReportCommunity: (communityId: string) => void;
}

export function CommunitiesView({
  communities,
  initialCommunityId = null,
  premiumState = null,
  getAuthToken,
  onOpenPremium,
  onOpenSection,
  onUpdateCommunityTheme,
  onToggleJoin,
  onCreateCommunity,
  onPostInCommunity,
  onReportCommunity,
}: CommunitiesViewProps) {
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [activeCommunityId, setActiveCommunityId] = useState<string | null>(
    initialCommunityId
  );

  const isCommunityPremium = Boolean(premiumState?.entitlements?.communityPremium);

  useEffect(() => {
    if (initialCommunityId) {
      setActiveCommunityId(initialCommunityId);
    }
  }, [initialCommunityId]);
  const [showCreate, setShowCreate] = useState(false);

  const [newName, setNewName] = useState('');
  const [newCategory, setNewCategory] = useState(COMMUNITY_CATEGORIES[0]);
  const [newDesc, setNewDesc] = useState('');
  const [newVisibility, setNewVisibility] = useState<'public' | 'private'>('public');
  const [discussionText, setDiscussionText] = useState('');
  const [spotlightDraft, setSpotlightDraft] = useState('');

  const filtered = communities.filter(
    (c) => selectedCategory === 'All' || c.category === selectedCategory
  );

  const activeCommunity =
    communities.find((c) => c.id === activeCommunityId) ?? null;

  useEffect(() => {
    setSpotlightDraft(activeCommunity?.premiumSpotlight || '');
  }, [activeCommunity?.id, activeCommunity?.premiumSpotlight]);

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newDesc.trim()) return;
    onCreateCommunity({
      name: newName.trim(),
      category: newCategory,
      description: newDesc.trim(),
      visibility: newVisibility,
    });
    setNewName('');
    setNewDesc('');
    setShowCreate(false);
  };

  const handleDiscussionSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCommunity || !discussionText.trim()) return;
    onPostInCommunity(activeCommunity.id, discussionText.trim());
    setDiscussionText('');
  };

  return (
    <section className="w-full h-full overflow-y-auto no-scrollbar bg-obsidian pt-3 pb-20 lg:pb-6 px-3 lg:px-6">
      <div className="max-w-6xl mx-auto">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <h1 className="font-display font-extrabold text-lg lg:text-xl text-white">
              Vybe <span className="vybe-gradient-text">Communities</span>
            </h1>
            <p className="text-[11px] text-zinc-400">
              Public &amp; private interest groups · Discussions · Moderated spaces
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowCreate((s) => !s)}
            className="min-h-[34px] px-3 py-1.5 rounded-xl vybe-gradient-bg text-white font-extrabold text-xs inline-flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 stroke-[3]" />
            <span>{showCreate ? 'Cancel' : 'Create Community'}</span>
          </button>
        </div>

        {/* Create Community Form */}
        {showCreate && (
          <form
            onSubmit={handleCreateSubmit}
            className="bg-card border border-vybeCyan/30 rounded-2xl p-4 mb-6 space-y-3"
          >
            <h2 className="font-display font-bold text-sm text-white">
              Launch a New Community
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Community name..."
                className="sm:col-span-1 bg-surface border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-vybeCyan"
              />
              <select
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
                className="bg-surface border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-vybeCyan"
              >
                {COMMUNITY_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
              <select
                value={newVisibility}
                onChange={(e) =>
                  setNewVisibility(e.target.value as 'public' | 'private')
                }
                className="bg-surface border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-vybeCyan"
              >
                <option value="public">Public Community</option>
                <option value="private">Private Community</option>
              </select>
            </div>
            <textarea
              required
              rows={2}
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              placeholder="Describe community purpose, rules, and topics..."
              className="w-full bg-surface border border-white/10 rounded-xl p-3 text-xs text-white focus:outline-none focus:border-vybeCyan resize-none"
            />
            <button
              type="submit"
              className="px-5 py-2.5 min-h-[40px] rounded-xl bg-vybePurple text-white font-bold text-xs cursor-pointer"
            >
              Publish Community
            </button>
          </form>
        )}

        {/* Category Filter Tabs */}
        <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1 mb-3.5 border-b border-white/8">
          {['All', ...COMMUNITY_CATEGORIES].map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`px-2.5 py-1 min-h-[28px] rounded-lg text-[11px] font-semibold transition whitespace-nowrap shrink-0 cursor-pointer ${
                selectedCategory === cat
                  ? 'bg-vybePurple text-white font-bold'
                  : 'bg-white/[0.04] text-zinc-300 hover:text-white'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* Active Community Room Detail OR Grid */}
        {activeCommunity ? (() => {
          const activeThemeMeta =
            PREMIUM_COMMUNITY_THEMES.find(
              (t) => t.id === (activeCommunity.premiumTheme || 'default')
            ) ?? PREMIUM_COMMUNITY_THEMES[0];
          return (
            <div className={`bg-card border rounded-2xl p-5 space-y-4 ${activeThemeMeta.cardClass}`}>
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/10">
                <div>
                  <button
                    type="button"
                    onClick={() => setActiveCommunityId(null)}
                    className="text-xs text-vybeCyan hover:underline mb-1 cursor-pointer"
                  >
                    ← All Communities
                  </button>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="font-display font-extrabold text-lg text-white">
                      {activeCommunity.name}
                    </h2>
                    {activeThemeMeta.badgeText && (
                      <span className="px-2 py-0.5 rounded-md bg-black border border-[#A020F0]/50 text-[10px] font-bold text-[#D8B4FE]">
                        {activeThemeMeta.badgeText}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-zinc-400">
                    {activeCommunity.category} · {activeCommunity.visibility} ·{' '}
                    {activeCommunity.membersCount.toLocaleString()} members
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onReportCommunity(activeCommunity.id)}
                    className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-xs text-zinc-300 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Flag className="w-3.5 h-3.5" /> Report
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleJoin(activeCommunity.id)}
                    className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                      activeCommunity.joined
                        ? 'bg-white/10 text-white'
                        : 'bg-vybePurple text-white'
                    }`}
                  >
                    {activeCommunity.joined ? 'Joined' : 'Join Community'}
                  </button>
                </div>
              </div>

              {activeCommunity.premiumSpotlight && (
                <div className="rounded-xl bg-[#A020F0]/15 border border-[#A020F0]/45 px-3.5 py-2.5 flex items-center gap-2 text-xs text-white">
                  <Sparkles className="w-4 h-4 text-[#C084FC] shrink-0" />
                  <span>{activeCommunity.premiumSpotlight}</span>
                </div>
              )}

              {/* VYBE+ Community Appearance & Organizer Spotlight */}
              <div className="rounded-xl bg-black/50 border border-white/10 p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-white">
                    <Palette className="w-3.5 h-3.5 text-[#C084FC]" />
                    <span>VYBE+ Community Customization &amp; Spotlight</span>
                  </div>
                  {!isCommunityPremium && onOpenPremium && (
                    <button
                      type="button"
                      onClick={onOpenPremium}
                      className="px-2.5 py-1 rounded-lg bg-[#A020F0] text-white text-[10px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Crown className="w-3 h-3" />
                      <span>Unlock VYBE+</span>
                    </button>
                  )}
                </div>

                {isCommunityPremium && onUpdateCommunityTheme ? (
                  <div className="space-y-2">
                    <div className="flex flex-wrap gap-1.5">
                      {PREMIUM_COMMUNITY_THEMES.map((theme) => {
                        const selected =
                          (activeCommunity.premiumTheme || 'default') === theme.id;
                        return (
                          <button
                            key={theme.id}
                            type="button"
                            onClick={() =>
                              onUpdateCommunityTheme(
                                activeCommunity.id,
                                theme.id,
                                spotlightDraft.trim() || undefined
                              )
                            }
                            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border cursor-pointer transition ${
                              selected
                                ? 'bg-[#A020F0] border-[#C084FC] text-white'
                                : 'bg-[#121218] border-white/10 text-zinc-300 hover:border-white/30'
                            }`}
                          >
                            {theme.label}
                          </button>
                        );
                      })}
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        maxLength={90}
                        value={spotlightDraft}
                        onChange={(e) => setSpotlightDraft(e.target.value)}
                        placeholder="Set organizer spotlight banner..."
                        className="flex-1 bg-[#121218] border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-[#A020F0]"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateCommunityTheme(
                            activeCommunity.id,
                            activeCommunity.premiumTheme || 'amethyst_club',
                            spotlightDraft.trim()
                          )
                        }
                        className="px-3 py-1.5 rounded-lg bg-[#A020F0] hover:bg-[#8E1BD8] text-white text-xs font-extrabold cursor-pointer"
                      >
                        Save Spotlight
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="text-[11px] text-zinc-400">
                    Customize community theme accents and pin a VYBE+ spotlight banner inside rooms with VYBE+.
                  </p>
                )}
              </div>

              {/* Pinned Announcement & Event */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="bg-surface border border-white/10 rounded-xl p-3 flex items-start gap-2.5">
                  <Megaphone className="w-4 h-4 text-vybeCyan shrink-0 mt-0.5" />
                  <div>
                    <div className="text-[11px] font-bold text-vybeCyan">
                      Community Announcement
                    </div>
                    <p className="text-xs text-zinc-200 mt-0.5">
                      {activeCommunity.announcement}
                    </p>
                  </div>
                </div>
                {activeCommunity.upcomingEvent && (
                  <div className="bg-surface border border-white/10 rounded-xl p-3 flex items-start gap-2.5">
                    <Calendar className="w-4 h-4 text-vybeCyan shrink-0 mt-0.5" />
                    <div>
                      <div className="text-[11px] font-bold text-vybeCyan">
                        Upcoming Event
                      </div>
                      <p className="text-xs text-zinc-200 mt-0.5">
                        {activeCommunity.upcomingEvent}
                      </p>
                    </div>
                  </div>
                )}
              </div>

              {/* Community Feed Discussions */}
              <div className="space-y-2.5 pt-2">
                <h3 className="text-xs font-semibold text-zinc-400">
                  Group Discussions
                </h3>
                {activeCommunity.posts.map((p) => (
                  <div
                    key={p.id}
                    className="bg-surface border border-white/8 rounded-xl p-3"
                  >
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-bold text-vybeCyan">{p.author}</span>
                      <span className="text-zinc-500 text-[11px]">{p.time}</span>
                    </div>
                    <p className="text-xs text-zinc-200 leading-relaxed">{p.text}</p>
                  </div>
                ))}
              </div>

              <form
                onSubmit={handleDiscussionSubmit}
                className="flex items-center gap-2 pt-2"
              >
                <input
                  type="text"
                  value={discussionText}
                  onChange={(e) => setDiscussionText(e.target.value)}
                  placeholder="Share a post or announcement with this community..."
                  className="flex-1 bg-surface border border-white/10 rounded-full px-4 py-2.5 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-vybeCyan"
                />
                <button
                  type="submit"
                  className="min-h-[40px] px-4 rounded-full bg-vybePurple text-white font-bold text-xs inline-flex items-center gap-1 cursor-pointer"
                >
                  <span>Post</span>
                  <Send className="w-3.5 h-3.5" />
                </button>
              </form>
            </div>
          );
        })() : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {filtered.map((comm) => {
              const themeMeta =
                PREMIUM_COMMUNITY_THEMES.find(
                  (t) => t.id === (comm.premiumTheme || 'default')
                ) ?? PREMIUM_COMMUNITY_THEMES[0];
              return (
                <div
                  key={comm.id}
                  className={`border rounded-xl p-3 flex flex-col justify-between gap-2.5 ${themeMeta.cardClass}`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-400 mb-1">
                      <span className="text-vybeCyan font-semibold">
                        {comm.category}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {themeMeta.badgeText && (
                          <span className="text-[10px] font-bold text-[#D8B4FE]">
                            {themeMeta.badgeText}
                          </span>
                        )}
                        <span className="capitalize">{comm.visibility}</span>
                      </div>
                    </div>
                    <h2 className="font-display font-bold text-sm text-white truncate">
                      {comm.name}
                    </h2>
                    <p className="text-xs text-zinc-300 mt-1 line-clamp-2 leading-snug">
                      {comm.description}
                    </p>
                    <div className="flex items-center gap-1.5 text-[11px] text-zinc-400 mt-2 font-mono tabular-nums">
                      <Users className="w-3.5 h-3.5" />
                      <span>{comm.membersCount.toLocaleString()} members</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setActiveCommunityId(comm.id)}
                      className="flex-1 py-1.5 min-h-[32px] rounded-lg bg-white/[0.06] hover:bg-white/12 text-xs font-semibold text-white cursor-pointer transition"
                    >
                      Open Feed
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleJoin(comm.id)}
                      className={`px-3 py-1.5 min-h-[32px] rounded-lg text-xs font-bold cursor-pointer transition ${
                        comm.joined
                          ? 'bg-white/10 text-zinc-200'
                          : 'bg-vybePurple text-white'
                      }`}
                    >
                      {comm.joined ? 'Joined' : 'Join'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
