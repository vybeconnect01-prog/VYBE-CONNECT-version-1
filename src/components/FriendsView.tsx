import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Clock,
  Contact2,
  Crown,
  Lock,
  MessageCircle,
  RefreshCw,
  Search,
  Share2,
  Sparkles,
  Tag,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  FriendRequestRecord,
  FriendsOverviewPayload,
  FriendUserSummary,
  SyncedContactMatch,
  UserProfile,
  UserSubscriptionState,
} from '../types/vybe';
import { VybePremiumBadge } from './VybePremiumBadge';
import { VerifiedBadge } from './VerifiedBadge';
import { isOfficialVybeAccount } from '../utils/verification';

const FRIEND_CATEGORIES = [
  'Close Circle',
  'Collaborators',
  'Local Hub',
  'Creators',
] as const;

interface FriendsViewProps {
  user: UserProfile;
  userPhoneNumber?: string;
  followedHandles?: string[];
  premiumState?: UserSubscriptionState | null;
  getAuthToken: () => Promise<string | null>;
  onUpdatePremiumPreferences?: (patch: {
    connectionCategories?: Record<string, string>;
  }) => Promise<boolean> | void;
  onOpenPremium?: () => void;
  onOpenChatWithUser: (target: {
    uid?: string;
    handle: string;
    name: string;
    avatarUrl?: string;
    verified?: boolean;
    isOfficialAccount?: boolean;
  }) => void;
  onToggleFollowHandle?: (handle: string) => void;
  onOpenCreatorProfileByHandle?: (
    handle: string,
    meta?: {
      uid?: string;
      name?: string;
      avatarUrl?: string;
      verified?: boolean;
      isOfficialAccount?: boolean;
    }
  ) => void;
  onReportUser: (handle: string) => void;
  onShowToast: (text: string, icon?: string) => void;
  onPendingRequestsChange?: (count: number) => void;
}

type FriendsTab = 'discover' | 'requests' | 'contacts' | 'friends';
type ContactSyncStatus = 'prompt' | 'dismissed' | 'granted' | 'denied' | 'revoked';

const CONTACT_SYNC_STORAGE_PREFIX = 'vybe_contact_sync_state_v1:';

interface NavigatorContactsApi {
  select?: (
    properties: Array<'name' | 'tel' | 'email'>,
    options?: { multiple?: boolean }
  ) => Promise<Array<{ name?: string[]; tel?: string[] }>>;
  getProperties?: () => Promise<string[]>;
}

async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function hashPhoneVariants(rawPhone: string): Promise<string[]> {
  const trimmed = String(rawPhone || '').trim();
  if (!trimmed) return [];
  let digits = trimmed.replace(/\D/g, '');
  if (!digits || digits.length < 7) return [];
  if (digits.startsWith('00') && digits.length > 9) {
    digits = digits.slice(2);
  }
  const variants = new Set<string>([digits, `+${digits}`]);
  if (digits.length >= 9) {
    variants.add(digits.slice(-9));
  }
  // Support Kenyan (+2547xxxxxxxx, +2541xxxxxxxx, 254..., 07..., 01...) formats
  if (digits.startsWith('254') && digits.length === 12) {
    const local9 = digits.slice(3);
    variants.add(local9);
    variants.add(`0${local9}`);
    variants.add(`254${local9}`);
    variants.add(`+254${local9}`);
  } else if (
    (digits.startsWith('07') || digits.startsWith('01')) &&
    digits.length === 10
  ) {
    const local9 = digits.slice(1);
    variants.add(local9);
    variants.add(`0${local9}`);
    variants.add(`254${local9}`);
    variants.add(`+254${local9}`);
  } else if ((digits.startsWith('7') || digits.startsWith('1')) && digits.length === 9) {
    variants.add(`0${digits}`);
    variants.add(`254${digits}`);
    variants.add(`+254${digits}`);
  }
  const hashes: string[] = [];
  for (const v of variants) {
    hashes.push(await sha256Hex(`vybe_contact_v1:${v}`));
  }
  return hashes;
}

function getStoredContactState(uid: string): ContactSyncStatus {
  try {
    const raw = localStorage.getItem(`${CONTACT_SYNC_STORAGE_PREFIX}${uid}`);
    if (
      raw === 'prompt' ||
      raw === 'dismissed' ||
      raw === 'granted' ||
      raw === 'denied' ||
      raw === 'revoked'
    ) {
      return raw;
    }
  } catch {
    // ignore storage access issues
  }
  return 'prompt';
}

function setStoredContactState(uid: string, status: ContactSyncStatus): void {
  try {
    localStorage.setItem(`${CONTACT_SYNC_STORAGE_PREFIX}${uid}`, status);
  } catch {
    // ignore storage errors
  }
}

export function FriendsView({
  user,
  userPhoneNumber,
  followedHandles = [],
  premiumState = null,
  getAuthToken,
  onUpdatePremiumPreferences,
  onOpenPremium,
  onOpenChatWithUser,
  onToggleFollowHandle,
  onOpenCreatorProfileByHandle,
  onReportUser,
  onShowToast,
  onPendingRequestsChange,
}: FriendsViewProps) {
  const [activeTab, setActiveTab] = useState<FriendsTab>('discover');
  const [friendCategoryFilter, setFriendCategoryFilter] = useState<
    'All' | 'Close Circle' | 'Collaborators' | 'Local Hub' | 'Creators'
  >('All');
  const isPremiumActive = Boolean(premiumState?.entitlements?.isActive);
  const showPremiumBadge =
    isPremiumActive && premiumState?.preferences?.showBadge !== false;
  const isConnectionPremium = Boolean(premiumState?.entitlements?.connectionPremium);
  const connectionCategories = premiumState?.preferences?.connectionCategories ?? {};
  const [overview, setOverview] = useState<FriendsOverviewPayload>({
    friends: [],
    incomingRequests: [],
    sentRequests: [],
    suggestedFriends: [],
    peopleYouMayKnow: [],
  });
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [failedAvatars, setFailedAvatars] = useState<Record<string, boolean>>({});

  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<FriendUserSummary[]>([]);
  const [searching, setSearching] = useState(false);

  const [contactSyncStatus, setContactSyncStatus] = useState<ContactSyncStatus>(() =>
    getStoredContactState(user.uid || 'guest')
  );
  const [syncingContacts, setSyncingContacts] = useState(false);
  const [syncedContacts, setSyncedContacts] = useState<SyncedContactMatch[]>([]);
  const [hasSyncedOnce, setHasSyncedOnce] = useState(false);
  const [contactSyncError, setContactSyncError] = useState<string | null>(null);
  const [contactPrivacyNotice, setContactPrivacyNotice] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const lastHashedEntriesRef = useRef<
    Array<{ contactId: string; displayName: string; phoneHashes: string[] }>
  >([]);

  const followedSet = useMemo(
    () => new Set(followedHandles.map((h) => h.trim().toLowerCase().replace(/^@+/, ''))),
    [followedHandles]
  );

  useEffect(() => {
    let active = true;
    const stored = getStoredContactState(user.uid || 'guest');
    setContactSyncStatus(stored);

    const perms = navigator.permissions as
      | { query?: (desc: { name: string }) => Promise<PermissionStatus> }
      | undefined;
    if (perms && typeof perms.query === 'function') {
      void perms
        .query({ name: 'contacts' })
        .then((status) => {
          if (!active) return;
          if (status.state === 'denied') {
            setContactSyncStatus('denied');
            setStoredContactState(user.uid || 'guest', 'denied');
          }
        })
        .catch(() => {
          // contacts permission descriptor not supported on all browsers
        });
    }

    return () => {
      active = false;
    };
  }, [user.uid]);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const token = await getAuthToken();
      if (!token) {
        setLoading(false);
        return;
      }
      const res = await fetch(
        `/api/friends/overview?handle=${encodeURIComponent(user.handle)}`,
        {
          headers: { Authorization: `Bearer ${token}` },
        }
      );
      if (res.ok) {
        const data = (await res.json()) as FriendsOverviewPayload;
        setOverview({
          friends: Array.isArray(data.friends) ? data.friends : [],
          incomingRequests: Array.isArray(data.incomingRequests) ? data.incomingRequests : [],
          sentRequests: Array.isArray(data.sentRequests) ? data.sentRequests : [],
          suggestedFriends: Array.isArray(data.suggestedFriends) ? data.suggestedFriends : [],
          peopleYouMayKnow: Array.isArray(data.peopleYouMayKnow) ? data.peopleYouMayKnow : [],
        });
      }
    } catch {
      // Keep current state offline
    } finally {
      setLoading(false);
    }
  }, [getAuthToken, user.handle]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    onPendingRequestsChange?.(overview.incomingRequests.length);
  }, [overview.incomingRequests.length, onPendingRequestsChange]);

  useEffect(() => {
    const q = searchQuery.trim();
    if (!q) {
      setSearchResults([]);
      setSearching(false);
      return;
    }
    let cancelled = false;
    setSearching(true);
    const timer = window.setTimeout(async () => {
      try {
        const token = await getAuthToken();
        if (!token || cancelled) return;
        const res = await fetch(
          `/api/friends/search?q=${encodeURIComponent(q)}&handle=${encodeURIComponent(user.handle)}`,
          { headers: { Authorization: `Bearer ${token}` } }
        );
        if (res.ok && !cancelled) {
          const data = (await res.json()) as { users?: FriendUserSummary[] };
          setSearchResults(Array.isArray(data.users) ? data.users : []);
        }
      } catch {
        if (!cancelled) setSearchResults([]);
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 220);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [searchQuery, getAuthToken, user.handle]);

  const applyOverviewUpdate = (next?: FriendsOverviewPayload) => {
    if (!next) return;
    setOverview({
      friends: Array.isArray(next.friends) ? next.friends : [],
      incomingRequests: Array.isArray(next.incomingRequests) ? next.incomingRequests : [],
      sentRequests: Array.isArray(next.sentRequests) ? next.sentRequests : [],
      suggestedFriends: Array.isArray(next.suggestedFriends) ? next.suggestedFriends : [],
      peopleYouMayKnow: Array.isArray(next.peopleYouMayKnow) ? next.peopleYouMayKnow : [],
    });
  };

  const handleAddFriend = async (target: FriendUserSummary) => {
    setBusyId(target.handle);
    try {
      const token = await getAuthToken();
      if (!token) {
        onShowToast('Please sign in to send friend requests.', '🔐');
        return;
      }
      const res = await fetch('/api/friends/request', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          senderHandle: user.handle,
          displayName: user.name,
          targetUid: target.uid,
          targetHandle: target.handle,
          targetName: target.name,
          targetCity: target.city,
          targetBio: target.bio,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        status?: 'pending' | 'accepted';
        requestId?: string;
        overview?: FriendsOverviewPayload;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        onShowToast(data.error || 'Could not send friend request.', '⚠️');
        return;
      }
      applyOverviewUpdate(data.overview);
      setSearchResults((prev) =>
        prev.map((item) =>
          item.handle === target.handle
            ? {
                ...item,
                relationStatus: data.status === 'accepted' ? 'friends' : 'pending_sent',
                requestId: data.requestId,
              }
            : item
        )
      );
      setSyncedContacts((prev) =>
        prev.map((c) =>
          c.matchedUser && c.matchedUser.handle === target.handle
            ? {
                ...c,
                matchedUser: {
                  ...c.matchedUser,
                  relationStatus: data.status === 'accepted' ? 'friends' : 'pending_sent',
                  requestId: data.requestId,
                },
              }
            : c
        )
      );
      onShowToast(
        data.status === 'accepted'
          ? `You and ${target.handle} are now friends!`
          : `Friend request sent to ${target.handle}`,
        '🤝'
      );
    } catch {
      onShowToast('Network error while sending friend request.', '⚠️');
    } finally {
      setBusyId(null);
    }
  };

  const handleRespondRequest = async (
    reqItem: FriendRequestRecord,
    action: 'accept' | 'decline'
  ) => {
    setBusyId(reqItem.id);
    try {
      const token = await getAuthToken();
      if (!token) return;
      const res = await fetch('/api/friends/respond', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          requestId: reqItem.id,
          action,
          handle: user.handle,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        overview?: FriendsOverviewPayload;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        onShowToast(data.error || 'Failed to update request.', '⚠️');
        return;
      }
      applyOverviewUpdate(data.overview);
      onShowToast(
        action === 'accept'
          ? `Accepted friend request from ${reqItem.handle}`
          : `Declined friend request from ${reqItem.handle}`,
        action === 'accept' ? '✅' : '✓'
      );
    } catch {
      onShowToast('Unable to update friend request right now.', '⚠️');
    } finally {
      setBusyId(null);
    }
  };

  const handleRemoveOrCancel = async (params: {
    requestId?: string;
    targetHandle: string;
    label: 'remove' | 'cancel';
  }) => {
    setBusyId(params.requestId || params.targetHandle);
    try {
      const token = await getAuthToken();
      if (!token) return;
      const res = await fetch('/api/friends/remove', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          requestId: params.requestId,
          targetHandle: params.targetHandle,
          handle: user.handle,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        overview?: FriendsOverviewPayload;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        onShowToast(data.error || 'Could not update friendship.', '⚠️');
        return;
      }
      applyOverviewUpdate(data.overview);
      setSearchResults((prev) =>
        prev.map((item) =>
          item.handle === params.targetHandle
            ? { ...item, relationStatus: 'none', requestId: undefined }
            : item
        )
      );
      onShowToast(
        params.label === 'remove'
          ? `Removed ${params.targetHandle} from Friends`
          : `Cancelled friend request to ${params.targetHandle}`,
        '✓'
      );
    } catch {
      onShowToast('Network error updating friends list.', '⚠️');
    } finally {
      setBusyId(null);
    }
  };

  const matchEntriesWithBackend = useCallback(
    async (
      entries: Array<{ contactId: string; displayName: string; phoneHashes: string[] }>,
      options?: { isRefresh?: boolean }
    ) => {
      if (entries.length === 0) {
        setHasSyncedOnce(true);
        setContactSyncStatus('granted');
        setStoredContactState(user.uid || 'guest', 'granted');
        setSyncedContacts([]);
        setContactSyncError(null);
        setContactPrivacyNotice(
          'No contacts with valid phone numbers were found. Raw numbers are never stored or shared.'
        );
        return;
      }

      setSyncingContacts(true);
      setContactSyncError(null);
      try {
        const token = await getAuthToken();
        if (!token) {
          setContactSyncError('Please sign in to match contacts with registered Vybe Connect users.');
          return;
        }

        let selfPhoneHash: string | undefined;
        if (userPhoneNumber) {
          const selfVariants = await hashPhoneVariants(userPhoneNumber);
          selfPhoneHash = selfVariants[0];
        }

        const res = await fetch('/api/friends/contacts/match', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            handle: user.handle,
            selfPhoneHash,
            entries,
          }),
        });

        if (!res.ok) {
          const errBody = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(errBody.error || 'Failed to match contacts with backend.');
        }

        const data = (await res.json()) as { matches?: SyncedContactMatch[] };
        const rawMatches = Array.isArray(data.matches) ? data.matches : [];
        // Deduplicate matched Vybe users and non-matched entries by contactId
        const seenMatchedHandles = new Set<string>();
        const seenInviteIds = new Set<string>();
        const dedupedMatches: SyncedContactMatch[] = [];
        for (const m of rawMatches) {
          if (m.matchedUser) {
            const hKey = m.matchedUser.handle.toLowerCase();
            if (seenMatchedHandles.has(hKey)) continue;
            seenMatchedHandles.add(hKey);
            dedupedMatches.push(m);
          } else {
            const cKey = m.contactId || m.displayName.toLowerCase();
            if (seenInviteIds.has(cKey)) continue;
            seenInviteIds.add(cKey);
            dedupedMatches.push(m);
          }
        }

        lastHashedEntriesRef.current = entries;
        setSyncedContacts(dedupedMatches);
        setHasSyncedOnce(true);
        setLastSyncedAt(
          new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        );
        setContactSyncStatus('granted');
        setStoredContactState(user.uid || 'guest', 'granted');
        setActiveTab('contacts');
        const matchedCount = dedupedMatches.filter((m) => m.matchedUser !== null).length;
        setContactPrivacyNotice(
          `Checked ${entries.length} contact(s) privately via SHA-256 hashes — ${matchedCount} registered friend${matchedCount === 1 ? '' : 's'} found.`
        );
        onShowToast(
          options?.isRefresh
            ? `Refreshed matches (${matchedCount} found)`
            : `Synced ${entries.length} contact(s) · ${matchedCount} on Vybe Connect`,
          '🔒'
        );
      } catch (err) {
        setContactSyncError(
          (err as Error)?.message || 'Unable to match contacts right now. Please try again.'
        );
        onShowToast('Unable to match contacts securely right now.', '⚠️');
      } finally {
        setSyncingContacts(false);
      }
    },
    [getAuthToken, user.handle, user.uid, userPhoneNumber, onShowToast]
  );

  const processRawContactsSecurely = async (
    rawContacts: Array<{ name: string; tels: string[] }>
  ) => {
    setSyncingContacts(true);
    setContactSyncError(null);
    try {
      // Merge with previously synced entries in memory and deduplicate by normalized phone hash
      const mergedByFingerprint = new Map<
        string,
        { contactId: string; displayName: string; phoneHashes: string[] }
      >();
      for (const prevEntry of lastHashedEntriesRef.current) {
        const fp = prevEntry.phoneHashes.slice().sort().join('|');
        if (fp) mergedByFingerprint.set(fp, prevEntry);
      }

      for (let i = 0; i < rawContacts.length; i++) {
        const item = rawContacts[i];
        const hashSet = new Set<string>();
        for (const tel of item.tels.slice(0, 4)) {
          const hashed = await hashPhoneVariants(tel);
          for (const h of hashed) hashSet.add(h);
        }
        const phoneHashes = Array.from(hashSet);
        if (phoneHashes.length > 0) {
          const fp = phoneHashes.slice().sort().join('|');
          if (!mergedByFingerprint.has(fp)) {
            mergedByFingerprint.set(fp, {
              contactId: `c_${fp.slice(0, 12)}`,
              displayName: item.name || 'Phone Contact',
              phoneHashes,
            });
          }
        }
      }

      await matchEntriesWithBackend(Array.from(mergedByFingerprint.values()));
    } catch {
      setSyncingContacts(false);
      setContactSyncError('Failed to process phone numbers securely.');
    }
  };

  const handleSyncPhoneContacts = async () => {
    if (syncingContacts) return;
    if (contactSyncStatus === 'denied') {
      setContactSyncError(
        'Contact access was denied on this device. Enable Contacts permission in your device or browser settings to sync later.'
      );
      return;
    }

    setContactPrivacyNotice(null);
    setContactSyncError(null);

    const perms = navigator.permissions as
      | { query?: (desc: { name: string }) => Promise<PermissionStatus> }
      | undefined;
    if (perms && typeof perms.query === 'function') {
      try {
        const permStatus = await perms.query({ name: 'contacts' });
        if (permStatus.state === 'denied') {
          setContactSyncStatus('denied');
          setStoredContactState(user.uid || 'guest', 'denied');
          setContactSyncError(
            'Contact access is denied by your device OS. Enable Contacts permission in device or browser settings to sync.'
          );
          return;
        }
      } catch {
        // Continue to direct navigator.contacts.select check when permissions API doesn't expose 'contacts'
      }
    }

    const navWithContacts = navigator as Navigator & { contacts?: NavigatorContactsApi };
    if (!navWithContacts.contacts || typeof navWithContacts.contacts.select !== 'function') {
      setContactSyncError(
        'Direct phone contact access is only available on supported mobile browsers (such as Android Chrome or the Vybe Connect Android app).'
      );
      return;
    }

    try {
      const picked = await navWithContacts.contacts.select(['name', 'tel'], { multiple: true });
      if (!picked || picked.length === 0) {
        setContactPrivacyNotice(
          'No contacts were selected. Tap Sync Phone Contacts whenever you want to match friends.'
        );
        return;
      }
      const normalized = picked
        .map((c) => ({
          name: (c.name?.[0] || 'Phone Contact').trim(),
          tels: Array.isArray(c.tel) ? c.tel.filter(Boolean) : [],
        }))
        .filter((c) => c.tels.length > 0);
      if (normalized.length === 0) {
        setContactPrivacyNotice('The selected contacts did not include phone numbers to match.');
        return;
      }
      await processRawContactsSecurely(normalized);
    } catch (err) {
      const errName = (err as Error)?.name || '';
      if (errName === 'NotAllowedError' || errName === 'SecurityError') {
        setContactSyncStatus('denied');
        setStoredContactState(user.uid || 'guest', 'denied');
        setContactSyncError(
          'Contact access was denied. Vybe Connect will not ask again unless you enable Contacts permission in device settings.'
        );
        onShowToast('Contact access denied — Friends remains fully available', '🛡️');
        return;
      }
      setContactSyncError('Unable to access phone contacts right now. Please try again.');
    }
  };

  const handleInviteContact = async (displayName: string) => {
    const shareUrl = `${window.location.origin}/?invite=${encodeURIComponent(
      user.handle.replace(/^@/, '')
    )}`;
    const shareMessage = `Join me on VYBE CONNECT (${user.handle}) — Watch, Match, Chat, Create & Earn! ${shareUrl}`;

    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: 'Join me on Vybe Connect',
          text: shareMessage,
          url: shareUrl,
        });
        onShowToast(`Opened share sheet to invite ${displayName}`, '📤');
        return;
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') return;
      }
    }

    try {
      await navigator.clipboard.writeText(shareMessage);
      onShowToast(`Invite link for ${displayName} copied to clipboard`, '📋');
    } catch {
      onShowToast(`Ready to invite ${displayName}: share ${shareUrl}`, '📤');
    }
  };

  const matchedContacts = useMemo(
    () => syncedContacts.filter((c) => c.matchedUser !== null),
    [syncedContacts]
  );
  const inviteContacts = useMemo(
    () => syncedContacts.filter((c) => c.matchedUser === null),
    [syncedContacts]
  );

  const renderUserCard = (
    person: FriendUserSummary,
    variant: 'add' | 'friend' | 'contact' = 'add'
  ) => {
    const isBusy = busyId === person.handle || busyId === person.requestId;
    const isFollowed =
      followedSet.has(person.handle.trim().toLowerCase().replace(/^@+/, '')) ||
      Boolean(person.isFollowed);
    const showAvatar = Boolean(person.avatarUrl) && !failedAvatars[person.handle.toLowerCase()];

    return (
      <div
        key={`${person.handle}-${variant}`}
        className="bg-card border border-white/10 rounded-2xl p-3.5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3"
      >
        <div
          onClick={() =>
            onOpenCreatorProfileByHandle?.(person.handle, {
              uid: person.uid,
              name: person.name,
              avatarUrl: person.avatarUrl,
              verified: person.verified,
              isOfficialAccount: person.isOfficialAccount,
            })
          }
          className={`flex items-center gap-3 min-w-0 flex-1 ${
            onOpenCreatorProfileByHandle ? 'cursor-pointer group' : ''
          }`}
        >
          <div className="w-11 h-11 rounded-full vybe-gradient-bg p-0.5 shrink-0">
            <div className="w-full h-full rounded-full bg-zinc-900 overflow-hidden flex items-center justify-center font-display font-extrabold text-xs text-white">
              {showAvatar ? (
                <img
                  src={person.avatarUrl}
                  alt={person.name}
                  referrerPolicy="no-referrer"
                  onError={() =>
                    setFailedAvatars((prev) => ({
                      ...prev,
                      [person.handle.toLowerCase()]: true,
                    }))
                  }
                  className="w-full h-full object-cover"
                />
              ) : (
                person.initials
              )}
            </div>
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="inline-flex items-center gap-1 min-w-0">
                <span className="font-display font-bold text-xs text-white group-hover:text-vybeCyan transition truncate">
                  {person.name}
                </span>
                {person.verified && (
                  <VerifiedBadge
                    size="xs"
                    isOfficial={Boolean(
                      person.isOfficialAccount || isOfficialVybeAccount({ uid: person.uid })
                    )}
                  />
                )}
              </span>
              <span className="text-[11px] font-mono text-vybeCyan truncate">
                {person.handle}
              </span>
            </div>
            {(person.reasonTag || person.bio) && (
              <p className="text-[11px] text-zinc-400 truncate mt-0.5">
                {person.reasonTag || person.bio}
              </p>
            )}
            <div className="flex items-center gap-2 mt-1 text-[10px] text-zinc-500">
              {person.city && <span>{person.city}</span>}
              {typeof person.mutualCount === 'number' && person.mutualCount > 0 && (
                <span>· {person.mutualCount} mutual</span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {variant === 'contact' && onToggleFollowHandle && (
            <button
              type="button"
              onClick={() => onToggleFollowHandle(person.handle)}
              className={`min-h-[36px] px-3 py-1.5 rounded-xl text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition ${
                isFollowed
                  ? 'bg-white/10 hover:bg-white/15 border border-white/15 text-zinc-200'
                  : 'bg-vybeCyan/15 hover:bg-vybeCyan/25 border border-vybeCyan/35 text-vybeCyan'
              }`}
            >
              {isFollowed ? (
                <>
                  <Check className="w-3.5 h-3.5 text-vybeCyan" />
                  <span>Following</span>
                </>
              ) : (
                <span>Follow</span>
              )}
            </button>
          )}
          {person.relationStatus === 'friends' ? (
            <>
              <button
                type="button"
                onClick={() =>
                  onOpenChatWithUser({
                    uid: person.uid,
                    handle: person.handle,
                    name: person.name,
                    avatarUrl: person.avatarUrl,
                    verified: person.verified,
                    isOfficialAccount: person.isOfficialAccount,
                  })
                }
                className="min-h-[36px] px-3 py-1.5 rounded-xl bg-vybeCyan/15 hover:bg-vybeCyan/25 border border-vybeCyan/35 text-[11px] font-bold text-vybeCyan inline-flex items-center gap-1 cursor-pointer transition"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>Chat</span>
              </button>
              <button
                type="button"
                disabled={isBusy}
                onClick={() =>
                  void handleRemoveOrCancel({
                    requestId: person.requestId,
                    targetHandle: person.handle,
                    label: 'remove',
                  })
                }
                aria-label={`Remove ${person.handle} from friends`}
                className="min-h-[36px] px-2.5 py-1.5 rounded-xl bg-white/5 hover:bg-rose-500/20 border border-white/10 hover:border-rose-500/40 text-[11px] font-semibold text-zinc-300 hover:text-rose-200 inline-flex items-center gap-1 cursor-pointer transition disabled:opacity-50"
              >
                <UserMinus className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Remove</span>
              </button>
            </>
          ) : person.relationStatus === 'pending_sent' ? (
            <button
              type="button"
              disabled={isBusy}
              onClick={() =>
                void handleRemoveOrCancel({
                  requestId: person.requestId,
                  targetHandle: person.handle,
                  label: 'cancel',
                })
              }
              className="min-h-[36px] px-3 py-1.5 rounded-xl bg-white/8 hover:bg-white/15 border border-white/15 text-[11px] font-semibold text-zinc-200 inline-flex items-center gap-1 cursor-pointer transition disabled:opacity-50"
            >
              <Clock className="w-3.5 h-3.5 text-vybeCyan" />
              <span>Requested</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => void handleAddFriend(person)}
              className="min-h-[36px] px-3 py-1.5 rounded-xl bg-vybePurple hover:brightness-110 text-[11px] font-extrabold text-white inline-flex items-center gap-1.5 cursor-pointer transition disabled:opacity-50"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Add Friend</span>
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <section className="w-full h-full overflow-y-auto no-scrollbar bg-obsidian pt-4 pb-24 lg:pb-8 px-4 lg:px-8">
      <div className="max-w-4xl mx-auto space-y-5">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display font-extrabold text-xl lg:text-2xl text-white flex items-center gap-2 flex-wrap">
              <UserPlus className="w-5 h-5 text-vybeCyan" />
              <span>Friends</span>
              {showPremiumBadge && (
                <VybePremiumBadge active={isPremiumActive} showBadge size="xs" />
              )}
            </h1>
            <p className="text-xs text-zinc-400 mt-0.5">
              Find friends, manage incoming &amp; sent requests, discover people you may know, and sync phone contacts privately.
            </p>
          </div>
        </div>

        {/* Search Users Bar */}
        <div className="relative">
          <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search users by @handle, name, city, or interest..."
            aria-label="Search users"
            className="w-full bg-card border border-white/12 rounded-2xl py-3 pl-10 pr-10 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-vybeCyan"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="absolute right-3 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-zinc-300 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Live Search Results */}
        {searchQuery.trim().length > 0 && (
          <div className="bg-surface border border-white/10 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display font-bold text-xs uppercase tracking-wider text-vybeCyan">
                Search Users ({searching ? '...' : searchResults.length})
              </h2>
              <span className="text-[11px] text-zinc-400">
                Matching "{searchQuery.trim()}"
              </span>
            </div>
            {searching ? (
              <p className="text-xs text-zinc-400 py-2">Searching Vybe Connect directory...</p>
            ) : searchResults.length === 0 ? (
              <p className="text-xs text-zinc-400 py-2">
                No users found matching "{searchQuery.trim()}". Try another name or @handle.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {searchResults.map((person) => renderUserCard(person, 'add'))}
              </div>
            )}
          </div>
        )}

        {/* Friends Navigation Tabs */}
        <div
          className="flex gap-2 overflow-x-auto no-scrollbar pb-1"
          role="tablist"
          aria-label="Friends sections"
        >
          {[
            { id: 'discover' as const, label: 'Find Friends', count: overview.suggestedFriends.length + overview.peopleYouMayKnow.length },
            {
              id: 'requests' as const,
              label: 'Friend Requests',
              count: overview.incomingRequests.length + overview.sentRequests.length,
            },
            { id: 'contacts' as const, label: 'Contacts', count: syncedContacts.length },
            { id: 'friends' as const, label: 'My Friends', count: overview.friends.length },
          ].map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`px-3.5 py-2 min-h-[38px] rounded-xl text-xs font-bold whitespace-nowrap inline-flex items-center gap-1.5 cursor-pointer transition ${
                  active
                    ? 'bg-vybePurple text-white'
                    : 'bg-card border border-white/10 text-zinc-300 hover:text-white'
                }`}
              >
                <span>{tab.label}</span>
                {tab.count > 0 && (
                  <span
                    className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono ${
                      active ? 'bg-white/20 text-white' : 'bg-white/8 text-vybeCyan'
                    }`}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {loading ? (
          <div className="bg-card border border-white/10 rounded-2xl p-6 text-center text-xs text-zinc-400">
            Loading Friends &amp; Connections...
          </div>
        ) : (
          <>
            {/* TAB 1: FIND FRIENDS (Friend Requests Quick Preview + Suggested + People You May Know) */}
            {activeTab === 'discover' && (
              <div className="space-y-6">
                {/* Pending Incoming Requests Strip */}
                {overview.incomingRequests.length > 0 && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h2 className="font-display font-bold text-sm text-white flex items-center gap-2">
                        <UserCheck className="w-4 h-4 text-vybePink" />
                        <span>Friend Requests ({overview.incomingRequests.length})</span>
                      </h2>
                      <button
                        type="button"
                        onClick={() => setActiveTab('requests')}
                        className="text-xs font-semibold text-vybeCyan hover:underline cursor-pointer"
                      >
                        Manage all requests
                      </button>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {overview.incomingRequests.map((reqItem) => {
                        const isBusy = busyId === reqItem.id;
                        return (
                          <div
                            key={reqItem.id}
                            className="bg-card border border-vybePink/25 rounded-2xl p-3.5 flex items-center justify-between gap-3"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="w-11 h-11 rounded-full vybe-gradient-bg p-0.5 shrink-0">
                                <div className="w-full h-full rounded-full bg-zinc-900 flex items-center justify-center font-display font-extrabold text-xs text-white">
                                  {reqItem.initials}
                                </div>
                              </div>
                              <div className="min-w-0">
                                <div className="flex items-center gap-1 min-w-0">
                                  <span className="text-xs font-bold text-white truncate">
                                    {reqItem.name}
                                  </span>
                                  {reqItem.verified && (
                                    <VerifiedBadge
                                      size="xs"
                                      isOfficial={Boolean(
                                        reqItem.isOfficialAccount || isOfficialVybeAccount({ uid: reqItem.uid })
                                      )}
                                    />
                                  )}
                                </div>
                                <div className="text-[11px] font-mono text-vybeCyan truncate">
                                  {reqItem.handle}
                                </div>
                                <div className="text-[10px] text-zinc-400 truncate mt-0.5">
                                  {reqItem.city ? `${reqItem.city} · ` : ''}
                                  {reqItem.mutualCount ?? 2} mutual connections
                                </div>
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleRespondRequest(reqItem, 'accept')}
                                className="min-h-[36px] px-3 py-1.5 rounded-xl bg-vybePurple hover:brightness-110 text-[11px] font-extrabold text-white inline-flex items-center gap-1 cursor-pointer transition disabled:opacity-50"
                              >
                                <Check className="w-3.5 h-3.5" />
                                <span>Accept</span>
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleRespondRequest(reqItem, 'decline')}
                                className="min-h-[36px] px-2.5 py-1.5 rounded-xl bg-white/8 hover:bg-white/15 border border-white/10 text-[11px] font-semibold text-zinc-300 cursor-pointer transition disabled:opacity-50"
                              >
                                Decline
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Suggested Friends */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display font-bold text-sm text-white flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-vybeCyan" />
                      <span>Suggested Friends</span>
                    </h2>
                    <span className="text-[11px] text-zinc-400">
                      Based on your interests &amp; community
                    </span>
                  </div>
                  {overview.suggestedFriends.length === 0 ? (
                    <p className="text-xs text-zinc-400 bg-card border border-white/10 rounded-2xl p-4">
                      You have connected with or requested all current suggested friends. Use Search above to find more people!
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {overview.suggestedFriends.map((person) => renderUserCard(person, 'add'))}
                    </div>
                  )}
                </div>

                {/* People You May Know */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display font-bold text-sm text-white flex items-center gap-2">
                      <Users className="w-4 h-4 text-vybePurple" />
                      <span>People You May Know</span>
                    </h2>
                    <span className="text-[11px] text-zinc-400">
                      Mutual networks &amp; local hubs
                    </span>
                  </div>
                  {overview.peopleYouMayKnow.length === 0 ? (
                    <p className="text-xs text-zinc-400 bg-card border border-white/10 rounded-2xl p-4">
                      No additional suggestions right now.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {overview.peopleYouMayKnow.map((person) => renderUserCard(person, 'add'))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* TAB 2: FRIEND REQUESTS & SENT REQUESTS */}
            {activeTab === 'requests' && (
              <div className="space-y-6">
                <div className="space-y-3">
                  <h2 className="font-display font-bold text-sm text-white flex items-center gap-2">
                    <UserCheck className="w-4 h-4 text-vybePink" />
                    <span>Incoming Friend Requests ({overview.incomingRequests.length})</span>
                  </h2>
                  {overview.incomingRequests.length === 0 ? (
                    <div className="bg-card border border-white/10 rounded-2xl p-5 text-xs text-zinc-400">
                      No pending incoming friend requests right now.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {overview.incomingRequests.map((reqItem) => {
                        const isBusy = busyId === reqItem.id;
                        return (
                          <div
                            key={reqItem.id}
                            className="bg-card border border-white/12 rounded-2xl p-4 flex items-center justify-between gap-3"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="w-11 h-11 rounded-full vybe-gradient-bg p-0.5 shrink-0">
                                <div className="w-full h-full rounded-full bg-zinc-900 flex items-center justify-center font-display font-extrabold text-xs text-white">
                                  {reqItem.initials}
                                </div>
                              </div>
                              <div className="min-w-0">
                                <div className="flex items-center gap-1 min-w-0">
                                  <span className="text-xs font-bold text-white truncate">
                                    {reqItem.name}
                                  </span>
                                  {reqItem.verified && (
                                    <VerifiedBadge
                                      size="xs"
                                      isOfficial={Boolean(
                                        reqItem.isOfficialAccount || isOfficialVybeAccount({ uid: reqItem.uid })
                                      )}
                                    />
                                  )}
                                </div>
                                <div className="text-[11px] font-mono text-vybeCyan truncate">
                                  {reqItem.handle}
                                </div>
                                {reqItem.bio && (
                                  <p className="text-[11px] text-zinc-400 truncate mt-0.5">
                                    {reqItem.bio}
                                  </p>
                                )}
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleRespondRequest(reqItem, 'accept')}
                                className="min-h-[38px] px-3 py-1.5 rounded-xl bg-vybePurple hover:brightness-110 text-xs font-extrabold text-white cursor-pointer transition disabled:opacity-50"
                              >
                                Accept
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleRespondRequest(reqItem, 'decline')}
                                className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white/8 hover:bg-white/15 text-xs font-semibold text-zinc-300 cursor-pointer transition disabled:opacity-50"
                              >
                                Decline
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="space-y-3">
                  <h2 className="font-display font-bold text-sm text-white flex items-center gap-2">
                    <Clock className="w-4 h-4 text-vybeCyan" />
                    <span>Sent Requests ({overview.sentRequests.length})</span>
                  </h2>
                  {overview.sentRequests.length === 0 ? (
                    <div className="bg-card border border-white/10 rounded-2xl p-5 text-xs text-zinc-400">
                      You have not sent any pending friend requests yet.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {overview.sentRequests.map((reqItem) => {
                        const isBusy = busyId === reqItem.id;
                        return (
                          <div
                            key={reqItem.id}
                            className="bg-card border border-white/10 rounded-2xl p-3.5 flex items-center justify-between gap-3"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="w-10 h-10 rounded-full bg-surface border border-white/15 flex items-center justify-center font-display font-bold text-xs text-vybeCyan shrink-0">
                                {reqItem.initials}
                              </div>
                              <div className="min-w-0">
                                <div className="flex items-center gap-1 min-w-0">
                                  <span className="text-xs font-bold text-white truncate">
                                    {reqItem.name}
                                  </span>
                                  {reqItem.verified && (
                                    <VerifiedBadge
                                      size="xs"
                                      isOfficial={Boolean(
                                        reqItem.isOfficialAccount || isOfficialVybeAccount({ uid: reqItem.uid })
                                      )}
                                    />
                                  )}
                                </div>
                                <div className="text-[11px] font-mono text-zinc-400 truncate">
                                  {reqItem.handle} · Awaiting response
                                </div>
                              </div>
                            </div>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                void handleRemoveOrCancel({
                                  requestId: reqItem.id,
                                  targetHandle: reqItem.handle,
                                  label: 'cancel',
                                })
                              }
                              className="min-h-[36px] px-3 py-1.5 rounded-xl bg-white/8 hover:bg-rose-500/20 border border-white/10 hover:border-rose-500/40 text-xs font-semibold text-zinc-300 hover:text-rose-200 cursor-pointer transition shrink-0 disabled:opacity-50"
                            >
                              Cancel
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* TAB 3: CONTACTS & PRIVACY-FIRST SYNC */}
            {activeTab === 'contacts' && (
              <div className="space-y-4">
                <div className="bg-card border border-white/10 rounded-2xl p-5 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <h2 className="font-display font-bold text-sm text-white flex items-center gap-2">
                        <Lock className="w-4 h-4 text-vybeCyan" />
                        <span>Phone Contact Synchronization</span>
                      </h2>
                      <p className="text-xs text-zinc-400 leading-relaxed max-w-xl">
                        Contacts are accessed only after your explicit OS permission. Phone numbers (including +254 and local formats) are normalized and SHA-256 hashed on your device — never stored or displayed publicly.
                      </p>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border ${
                        contactSyncStatus === 'granted'
                          ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                          : contactSyncStatus === 'denied' || contactSyncStatus === 'revoked'
                          ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                          : 'bg-white/8 text-zinc-300 border-white/15'
                      }`}
                    >
                      {contactSyncStatus === 'granted'
                        ? lastSyncedAt
                          ? `Synced · ${lastSyncedAt}`
                          : 'Synced'
                        : contactSyncStatus === 'denied'
                        ? 'Permission Denied'
                        : contactSyncStatus === 'revoked'
                        ? 'Sync Revoked'
                        : 'Not Synced'}
                    </span>
                  </div>

                  {contactSyncStatus === 'denied' && !contactSyncError && (
                    <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200 flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                      <span>
                        Contact permission was denied. Enable Contacts access for Vybe Connect in your device or browser settings if you want to sync phone contacts later.
                      </span>
                    </div>
                  )}

                  {contactSyncError && (
                    <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-200 flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                      <span>{contactSyncError}</span>
                    </div>
                  )}

                  {contactPrivacyNotice && !contactSyncError && (
                    <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-xs text-emerald-100">
                      {contactPrivacyNotice}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      disabled={syncingContacts || contactSyncStatus === 'denied'}
                      onClick={() => void handleSyncPhoneContacts()}
                      className="min-h-[44px] px-4 py-2 rounded-xl vybe-gradient-bg text-xs font-extrabold text-white inline-flex items-center gap-1.5 cursor-pointer hover:brightness-110 transition disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <Contact2 className="w-4 h-4" />
                      <span>
                        {syncingContacts
                          ? 'Syncing Phone Contacts...'
                          : contactSyncStatus === 'denied'
                          ? 'Contact Permission Denied'
                          : 'Sync Phone Contacts'}
                      </span>
                    </button>
                  </div>
                </div>

                {syncingContacts && (
                  <div className="bg-card border border-white/10 rounded-2xl p-6 flex items-center justify-center gap-2.5 text-xs text-zinc-300">
                    <RefreshCw className="w-4 h-4 text-vybeCyan animate-spin" />
                    <span>Matching phone contacts securely with Vybe Connect...</span>
                  </div>
                )}

                {!syncingContacts && matchedContacts.length > 0 && (
                  <div className="space-y-2.5">
                    <h3 className="font-display font-bold text-xs uppercase tracking-wider text-vybeCyan">
                      Contacts on Vybe Connect ({matchedContacts.length})
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {matchedContacts.map((entry) =>
                        entry.matchedUser ? renderUserCard(entry.matchedUser, 'contact') : null
                      )}
                    </div>
                  </div>
                )}

                {!syncingContacts &&
                  hasSyncedOnce &&
                  matchedContacts.length === 0 && (
                    <div className="bg-card border border-white/10 rounded-2xl p-5 text-center space-y-1.5">
                      <p className="text-xs font-bold text-white">
                        No matching Vybe Connect accounts found yet
                      </p>
                      <p className="text-[11px] text-zinc-400">
                        None of your selected phone contacts matched an active Vybe Connect account right now. Invite them below or refresh later.
                      </p>
                    </div>
                  )}

                {!syncingContacts && inviteContacts.length > 0 && (
                  <div className="space-y-2.5">
                    <h3 className="font-display font-bold text-xs uppercase tracking-wider text-zinc-400">
                      Invite Contacts to Vybe Connect ({inviteContacts.length})
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {inviteContacts.map((entry) => (
                        <div
                          key={entry.contactId}
                          className="bg-card border border-white/10 rounded-2xl p-3.5 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-white truncate">
                              {entry.displayName}
                            </div>
                            <div className="text-[11px] text-zinc-400">
                              Not on Vybe Connect yet · Number kept private
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => void handleInviteContact(entry.displayName)}
                            className="min-h-[36px] px-3 py-1.5 rounded-xl bg-white/8 hover:bg-vybeCyan/20 border border-white/15 hover:border-vybeCyan/40 text-xs font-bold text-vybeCyan inline-flex items-center gap-1.5 cursor-pointer transition shrink-0"
                          >
                            <Share2 className="w-3.5 h-3.5" />
                            <span>Invite</span>
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* TAB 4: MY FRIENDS */}
            {activeTab === 'friends' && (() => {
              const filteredFriends = overview.friends.filter((friend) => {
                if (!isConnectionPremium || friendCategoryFilter === 'All') return true;
                return connectionCategories[friend.handle] === friendCategoryFilter;
              });
              return (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-display font-bold text-sm text-white">
                    Connected Friends ({overview.friends.length})
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActiveTab('discover')}
                    className="text-xs font-semibold text-vybeCyan hover:underline cursor-pointer"
                  >
                    + Find more friends
                  </button>
                </div>

                {/* VYBE+ Connection Categories Bar */}
                <div className="rounded-xl border border-[#A020F0]/35 bg-[#121218] p-3 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-extrabold text-white inline-flex items-center gap-1.5">
                      <Tag className="w-3.5 h-3.5 text-[#C084FC]" />
                      <span>VYBE+ Friend Categories</span>
                    </span>
                    {!isConnectionPremium && onOpenPremium && (
                      <button
                        type="button"
                        onClick={onOpenPremium}
                        className="px-2.5 py-1 rounded-lg bg-[#A020F0] text-white text-[10px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Crown className="w-3 h-3" />
                        <span>Unlock Categories</span>
                      </button>
                    )}
                  </div>
                  {isConnectionPremium ? (
                    <div className="flex flex-wrap gap-1.5">
                      {(['All', ...FRIEND_CATEGORIES] as const).map((cat) => (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setFriendCategoryFilter(cat)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition ${
                            friendCategoryFilter === cat
                              ? 'bg-[#A020F0] text-white'
                              : 'bg-black border border-white/10 text-zinc-300 hover:border-white/25'
                          }`}
                        >
                          {cat}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[11px] text-zinc-400">
                      Organize connected friends into Close Circle, Collaborators, Local Hub, and Creators lists with VYBE+.
                    </p>
                  )}
                </div>

                {overview.friends.length === 0 ? (
                  <div className="bg-card border border-white/10 rounded-2xl p-6 text-center space-y-2.5">
                    <p className="text-xs text-zinc-300">
                      You have not added any friends yet. Accept incoming requests or send friend requests in Find Friends.
                    </p>
                    <button
                      type="button"
                      onClick={() => setActiveTab('requests')}
                      className="min-h-[40px] px-4 py-2 rounded-xl bg-vybePurple text-xs font-extrabold text-white cursor-pointer hover:brightness-110 transition"
                    >
                      View Friend Requests ({overview.incomingRequests.length})
                    </button>
                  </div>
                ) : filteredFriends.length === 0 ? (
                  <div className="bg-card border border-white/10 rounded-2xl p-5 text-center text-xs text-zinc-400">
                    No friends assigned to "{friendCategoryFilter}" yet. Pick a category tag below any friend card.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {filteredFriends.map((friend) => {
                      const assignedCategory = connectionCategories[friend.handle] || '';
                      return (
                        <div key={friend.handle} className="space-y-1.5">
                          {renderUserCard(friend, 'friend')}
                          <div className="flex items-center justify-between gap-2 px-2">
                            {isConnectionPremium && onUpdatePremiumPreferences ? (
                              <select
                                aria-label={`Category for ${friend.handle}`}
                                value={assignedCategory}
                                onChange={(e) => {
                                  const nextVal = e.target.value;
                                  const nextMap = { ...connectionCategories };
                                  if (
                                    nextVal === 'Close Circle' ||
                                    nextVal === 'Collaborators' ||
                                    nextVal === 'Local Hub' ||
                                    nextVal === 'Creators'
                                  ) {
                                    nextMap[friend.handle] = nextVal;
                                  } else {
                                    delete nextMap[friend.handle];
                                  }
                                  void onUpdatePremiumPreferences({
                                    connectionCategories: nextMap,
                                  });
                                }}
                                className="bg-black border border-white/15 rounded-lg px-2 py-1 text-[10px] font-bold text-[#D8B4FE] focus:outline-none focus:border-[#A020F0]"
                              >
                                <option value="">Uncategorized</option>
                                {FRIEND_CATEGORIES.map((cat) => (
                                  <option key={cat} value={cat}>
                                    {cat}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <span />
                            )}
                            <button
                              type="button"
                              onClick={() => onReportUser(friend.handle)}
                              className="text-[10px] text-zinc-500 hover:text-zinc-300 cursor-pointer"
                            >
                              Report user
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
              );
            })()}
          </>
        )}
      </div>

    </section>
  );
}
