import { User as FirebaseUser } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db, ensureFirestoreAuthTokenReady, testFirestoreConnection } from './firebase';
import {
  handleFirestoreError,
  isFirestoreOfflineError,
  OperationType,
} from './firestoreError';
import {
  DEFAULT_ECONOMY_CONFIG,
  getTierSpecForCost,
  normalizeGiftRarity,
  roundCurrency4,
} from '../data/giftCatalogue';
import {
  CommunityItem,
  DirectMessageDeliveryStatus,
  DirectMessageItem,
  EconomyConfig,
  FriendUserSummary,
  GiftTier,
  LedgerTransaction,
  LegacyWithdrawalStatus,
  MatchCandidate,
  ModerationReport,
  ReceivedGiftRecord,
  SupportTicket,
  UserProfile,
  VybePost,
  WalletState,
  WithdrawalRecord,
  normalizeWithdrawalStatus,
} from '../types/vybe';
import {
  buildDirectConversationId,
  isGroupConversationId,
  isLikelyFirebaseUid,
  normalizeHandleValue,
} from '../utils/conversation';
import { isOfficialVybeAccount } from '../utils/verification';
import { getInitials } from '../utils/formatters';

function cleanId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8).replace(/[^a-zA-Z0-9]/g, '')}`;
}

export function isSeedPostId(videoId: string): boolean {
  return /^v\d+$/i.test(videoId.trim());
}

function formatTs(ts: unknown): string {
  if (ts instanceof Timestamp) {
    return ts.toDate().toLocaleString('en-KE', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }
  return 'Just now';
}

export async function ensureUserDocuments(
  fbUser: FirebaseUser,
  acceptedTermsVersion = '1.0'
): Promise<{
  profilePatch: Partial<UserProfile>;
  wallet: WalletState;
}> {
  const uid = fbUser.uid;
  const userRef = doc(db, 'users', uid);
  const privateRef = doc(db, 'users', uid, 'private', 'info');
  const walletRef = doc(db, 'wallets', uid);

  const displayName = (fbUser.displayName || 'Vybe Creator').slice(0, 60);
  const rawBase =
    (fbUser.email ? fbUser.email.split('@')[0] : displayName)
      .toLowerCase()
      .replace(/[^a-z0-9_]/g, '')
      .slice(0, 24) || 'vybecreator';
  const username = `@${rawBase}`;

  try {
    const netReady = await ensureFirestoreAuthTokenReady(fbUser);
    if (!netReady) {
      return {
        profilePatch: {
          uid,
          name: displayName,
          handle: username,
        },
        wallet: {
          purchasedCoins: 0,
          bonusCoins: 0,
          giftSpendingVc: 0,
          bonusSpendingVc: 0,
          totalEarningsKes: 0,
          pendingEarningsKes: 0,
          availableEarningsKes: 0,
          withdrawnKes: 0,
        },
      };
    }

    const [userSnap, privateSnap, walletSnap] = await Promise.all([
      getDoc(userRef),
      getDoc(privateRef),
      getDoc(walletRef),
    ]);

    let profilePatch: Partial<UserProfile> = {
      uid,
      name: displayName,
      handle: username,
    };

    const isOfficialEmail =
      fbUser.emailVerified === true &&
      (fbUser.email || '').trim().toLowerCase() === 'vybeconnect01@gmail.com';
    const resolvedDisplayName = isOfficialEmail ? 'Vybe Connect 01' : displayName;
    const resolvedUsername = isOfficialEmail ? '@vybeconnect01' : username;

    if (!userSnap.exists()) {
      await setDoc(userRef, {
        uid,
        username: resolvedUsername,
        displayName: resolvedDisplayName,
        bio: isOfficialEmail
          ? 'Official Vybe Connect account · Platform updates, creator spotlights, safety announcements & community highlights.'
          : 'Creating on VYBE CONNECT · WATCH + MATCH + CHAT + CREATE + EARN',
        avatarInitials: isOfficialEmail ? 'VC' : getInitials(resolvedDisplayName),
        interests: ['Music', 'Technology', 'Creativity'],
        followersCount: 0,
        followingCount: 0,
        likesCount: 0,
        verified: false,
        ageVerified: true,
        subscriptionTier: 'free',
        accountStatus: 'active',
        createdAt: serverTimestamp(),
      });
      if (isOfficialEmail) {
        await updateDoc(userRef, {
          verified: true,
          displayName: 'Vybe Connect 01',
          username: '@vybeconnect01',
          updatedAt: serverTimestamp(),
        }).catch(() => {});
        profilePatch = {
          ...profilePatch,
          name: 'Vybe Connect 01',
          handle: '@vybeconnect01',
          verified: true,
        };
      }
    } else {
      const data = userSnap.data();
      let verifiedFlag = Boolean(data.verified);
      let currentName = String(data.displayName || resolvedDisplayName);
      let currentHandle = String(data.username || resolvedUsername);
      if (isOfficialEmail && !verifiedFlag) {
        verifiedFlag = true;
        if (!data.displayName || String(data.displayName).toLowerCase() === 'vybeconnect01') {
          currentName = 'Vybe Connect 01';
        }
        if (!data.username) {
          currentHandle = '@vybeconnect01';
        }
        await updateDoc(userRef, {
          verified: true,
          displayName: currentName,
          username: currentHandle,
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }
      profilePatch = {
        uid,
        name: currentName,
        handle: currentHandle,
        bio: typeof data.bio === 'string' ? data.bio : '',
        interests: Array.isArray(data.interests) ? data.interests : [],
        followingCount: Number(data.followingCount ?? 0),
        followersCount: String(data.followersCount ?? 0),
        likesCount: String(data.likesCount ?? 0),
        verified: verifiedFlag,
        ageVerified: Boolean(data.ageVerified ?? true),
        subscriptionTier:
          (data.subscriptionTier as UserProfile['subscriptionTier']) ?? 'free',
      };
    }

    if (!privateSnap.exists()) {
      await setDoc(privateRef, {
        uid,
        email: (fbUser.email || '').slice(0, 160),
        country: 'Kenya',
        allowMessagesFrom: 'everyone',
        profileVisibility: 'public',
        acceptedTermsVersion,
        createdAt: serverTimestamp(),
      });
    } else {
      const pData = privateSnap.data();
      profilePatch = {
        ...profilePatch,
        country: String(pData.country || 'Kenya'),
        allowMessagesFrom:
          (pData.allowMessagesFrom as UserProfile['allowMessagesFrom']) ?? 'everyone',
        profileVisibility:
          (pData.profileVisibility as UserProfile['profileVisibility']) ?? 'public',
      };
    }

    let wallet: WalletState = {
      purchasedCoins: 0,
      bonusCoins: 0,
      giftSpendingVc: 0,
      bonusSpendingVc: 0,
      totalEarningsKes: 0,
      pendingEarningsKes: 0,
      availableEarningsKes: 0,
      withdrawnKes: 0,
    };

    if (!walletSnap.exists()) {
      await setDoc(walletRef, {
        uid,
        purchasedCoins: 0,
        bonusCoins: 0,
        giftSpendingVc: 0,
        bonusSpendingVc: 0,
        totalEarningsKes: 0,
        pendingEarningsKes: 0,
        availableEarningsKes: 0,
        withdrawnKes: 0,
        updatedAt: serverTimestamp(),
      });
    } else {
      const wData = walletSnap.data();
      wallet = {
        purchasedCoins: Number(wData.purchasedCoins ?? 0),
        bonusCoins: Number(wData.bonusCoins ?? 0),
        giftSpendingVc: Number(wData.giftSpendingVc ?? 0),
        bonusSpendingVc: Number(wData.bonusSpendingVc ?? 0),
        totalEarningsKes: Number(wData.totalEarningsKes ?? Number(wData.availableEarningsKes ?? 0)),
        pendingEarningsKes: Number(wData.pendingEarningsKes ?? 0),
        availableEarningsKes: Number(wData.availableEarningsKes ?? 0),
        withdrawnKes: Number(wData.withdrawnKes ?? 0),
      };
    }

    return { profilePatch, wallet };
  } catch (error) {
    if (auth.currentUser?.uid !== uid || isFirestoreOfflineError(error)) {
      if (isFirestoreOfflineError(error)) {
        console.warn(
          'Firestore offline during user document hydration; using Firebase Auth profile and backend wallet.'
        );
      }
      return {
        profilePatch: {
          uid,
          name: displayName,
          handle: username,
        },
        wallet: {
          purchasedCoins: 0,
          bonusCoins: 0,
          giftSpendingVc: 0,
          bonusSpendingVc: 0,
          totalEarningsKes: 0,
          pendingEarningsKes: 0,
          availableEarningsKes: 0,
          withdrawnKes: 0,
        },
      };
    }
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }
}

export async function updatePublicProfileInFirestore(
  uid: string,
  patch: {
    displayName?: string;
    username?: string;
    bio?: string;
    interests?: string[];
    avatarInitials?: string;
    subscriptionTier?: UserProfile['subscriptionTier'];
  }
) {
  try {
    const userRef = doc(db, 'users', uid);
    const cleanedPatch = Object.fromEntries(
      Object.entries(patch).filter(([, value]) => value !== undefined)
    );
    await updateDoc(userRef, {
      ...cleanedPatch,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    if (isFirestoreOfflineError(error)) {
      console.warn('Firestore offline while updating public profile; kept local/backend profile.');
      return;
    }
    console.warn('Firestore profile update skipped:', error);
  }
}

export async function adminSetUserVerifiedInFirestore(uid: string, verified: boolean) {
  if (!uid || uid === 'official-vybeconnect01') return;
  try {
    const userRef = doc(db, 'users', uid);
    await updateDoc(userRef, {
      verified: Boolean(verified),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    if (isFirestoreOfflineError(error)) return;
    console.warn('Firestore admin verified sync skipped:', error);
  }
}

export async function fetchPublicCreatorProfileFromFirestore(uid: string): Promise<{
  uid: string;
  handle?: string;
  name?: string;
  bio?: string;
  interests?: string[];
  avatarInitials?: string;
  verified?: boolean;
  isOfficialAccount?: boolean;
  followersCount?: number;
  followingCount?: number;
  likesCount?: number;
} | null> {
  const cleanUid = uid.trim();
  if (!isLikelyFirebaseUid(cleanUid)) {
    return null;
  }
  try {
    const snap = await getDoc(doc(db, 'users', cleanUid));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      uid: cleanUid,
      handle: typeof data.username === 'string' ? data.username : undefined,
      name: typeof data.displayName === 'string' ? data.displayName : undefined,
      bio: typeof data.bio === 'string' ? data.bio : undefined,
      interests: Array.isArray(data.interests)
        ? data.interests.map((i) => String(i)).filter(Boolean)
        : undefined,
      avatarInitials:
        typeof data.avatarInitials === 'string' ? data.avatarInitials : undefined,
      verified: Boolean(data.verified || isOfficialVybeAccount({ uid: cleanUid })),
      isOfficialAccount: isOfficialVybeAccount({ uid: cleanUid }),
      followersCount:
        typeof data.followersCount === 'number' ? data.followersCount : undefined,
      followingCount:
        typeof data.followingCount === 'number' ? data.followingCount : undefined,
      likesCount: typeof data.likesCount === 'number' ? data.likesCount : undefined,
    };
  } catch (error) {
    if (isFirestoreOfflineError(error)) {
      return null;
    }
    console.warn('Could not load creator profile from Firestore:', error);
    return null;
  }
}

export async function resolveUserInFirestore(params: {
  uid?: string;
  handle?: string;
  displayName?: string;
}): Promise<{
  uid: string;
  handle: string;
  name: string;
  bio?: string;
  interests?: string[];
  avatarInitials?: string;
  verified: boolean;
  isOfficialAccount: boolean;
} | null> {
  const cleanUid = String(params.uid || '').trim();
  if (isLikelyFirebaseUid(cleanUid)) {
    const byUid = await fetchPublicCreatorProfileFromFirestore(cleanUid);
    if (byUid) {
      return {
        uid: byUid.uid,
        handle: byUid.handle || normalizeHandleValue(params.handle) || `@user_${byUid.uid.slice(0, 6)}`,
        name: byUid.name || params.displayName || 'Vybe Creator',
        bio: byUid.bio,
        interests: byUid.interests,
        avatarInitials: byUid.avatarInitials,
        verified: Boolean(byUid.verified),
        isOfficialAccount: Boolean(byUid.isOfficialAccount),
      };
    }
  }

  const normHandle = normalizeHandleValue(params.handle);
  const normName = String(params.displayName || '').trim().toLowerCase();
  if (!normHandle && !normName) return null;

  try {
    if (normHandle) {
      const exactSnap = await getDocs(
        query(
          collection(db, 'users'),
          where('accountStatus', '==', 'active'),
          where('username', '==', normHandle),
          limit(1)
        )
      );
      if (!exactSnap.empty) {
        const d = exactSnap.docs[0];
        const data = d.data();
        const rUid = String(data.uid || d.id);
        return {
          uid: rUid,
          handle: String(data.username || normHandle),
          name: String(data.displayName || normHandle.replace(/^@/, '')),
          bio: typeof data.bio === 'string' ? data.bio : undefined,
          interests: Array.isArray(data.interests) ? data.interests.map(String) : undefined,
          avatarInitials: typeof data.avatarInitials === 'string' ? data.avatarInitials : undefined,
          verified: Boolean(data.verified || isOfficialVybeAccount({ uid: rUid })),
          isOfficialAccount: isOfficialVybeAccount({ uid: rUid }),
        };
      }
    }

    const poolSnap = await getDocs(
      query(collection(db, 'users'), where('accountStatus', '==', 'active'), limit(50))
    );
    for (const d of poolSnap.docs) {
      const data = d.data();
      const rUid = String(data.uid || d.id);
      const rHandle = normalizeHandleValue(typeof data.username === 'string' ? data.username : '');
      const rName = String(data.displayName || '').trim().toLowerCase();
      if ((normHandle && rHandle === normHandle) || (normName && rName === normName)) {
        return {
          uid: rUid,
          handle: typeof data.username === 'string' && data.username ? data.username : rHandle,
          name: String(data.displayName || rHandle.replace(/^@/, '')),
          bio: typeof data.bio === 'string' ? data.bio : undefined,
          interests: Array.isArray(data.interests) ? data.interests.map(String) : undefined,
          avatarInitials: typeof data.avatarInitials === 'string' ? data.avatarInitials : undefined,
          verified: Boolean(data.verified || isOfficialVybeAccount({ uid: rUid })),
          isOfficialAccount: isOfficialVybeAccount({ uid: rUid }),
        };
      }
    }
    return null;
  } catch (error) {
    if (!isFirestoreOfflineError(error)) {
      console.warn('Could not resolve user from Firestore:', error);
    }
    return null;
  }
}

export async function searchUsersInFirestore(
  searchText: string,
  excludeUid?: string
): Promise<FriendUserSummary[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'users'), where('accountStatus', '==', 'active'), limit(50))
    );
    const q = searchText.trim().toLowerCase();
    const qNoAt = q.replace(/^@+/, '');
    const results: FriendUserSummary[] = [];

    for (const docSnap of snap.docs) {
      const data = docSnap.data();
      const rUid = String(data.uid || docSnap.id).trim();
      if (!rUid || (excludeUid && rUid === excludeUid)) continue;
      const rawHandle = typeof data.username === 'string' ? data.username.trim() : `@user_${rUid.slice(0, 6)}`;
      const handle = rawHandle.startsWith('@') ? rawHandle : `@${rawHandle}`;
      const name = typeof data.displayName === 'string' && data.displayName.trim()
        ? data.displayName.trim()
        : handle.replace(/^@/, '');
      const hLower = handle.toLowerCase();
      const hNoAt = hLower.replace(/^@+/, '');
      const nLower = name.toLowerCase();

      if (
        q &&
        !hLower.includes(q) &&
        !hNoAt.includes(qNoAt) &&
        !nLower.includes(q) &&
        !nLower.includes(qNoAt) &&
        rUid.toLowerCase() !== q
      ) {
        continue;
      }

      const isOfficial = isOfficialVybeAccount({ uid: rUid });
      results.push({
        uid: rUid,
        handle,
        name,
        initials:
          typeof data.avatarInitials === 'string' && data.avatarInitials
            ? data.avatarInitials
            : getInitials(name),
        city: 'Vybe Connect',
        bio: typeof data.bio === 'string' && data.bio ? data.bio : 'Registered on Vybe Connect',
        interests: Array.isArray(data.interests) ? data.interests.map(String).slice(0, 6) : [],
        mutualCount: 0,
        followersCount: typeof data.followersCount === 'number' ? data.followersCount : 0,
        verified: Boolean(data.verified || isOfficial),
        isOfficialAccount: isOfficial,
        isFollowed: false,
        relationStatus: 'none',
        reasonTag: isOfficial ? 'Official Vybe Connect account' : 'Registered on Vybe Connect',
      });
    }
    return results;
  } catch (error) {
    if (!isFirestoreOfflineError(error)) {
      console.warn('Firestore user directory search skipped:', error);
    }
    return [];
  }
}

export async function updatePrivatePreferencesInFirestore(
  uid: string,
  patch: {
    allowMessagesFrom: UserProfile['allowMessagesFrom'];
    profileVisibility: UserProfile['profileVisibility'];
    country?: string;
  }
) {
  try {
    const privateRef = doc(db, 'users', uid, 'private', 'info');
    await updateDoc(privateRef, {
      ...patch,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    if (isFirestoreOfflineError(error)) {
      console.warn('Firestore offline while updating privacy preferences; kept local state.');
      return;
    }
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}/private/info`);
  }
}

export async function publishVideoToFirestore(uid: string, post: VybePost) {
  if (post.isPrivate) return;
  if (post.mediaUrl?.startsWith('blob:') || post.mediaUrl?.startsWith('/api/media/private/')) {
    return;
  }
  const videoId = post.id.replace(/[^a-zA-Z0-9_-]/g, '_');
  try {
    await setDoc(doc(db, 'videos', videoId), {
      authorUid: uid,
      authorName: post.authorName.slice(0, 60),
      handle: post.handle.slice(0, 40),
      avatarInitials: post.avatarInitials.slice(0, 4),
      verified: Boolean(post.verified),
      caption: post.caption.slice(0, 300),
      sound: post.sound.slice(0, 120),
      category: post.category.slice(0, 40),
      visualTag: post.visualTag.slice(0, 60),
      themeIndex: Math.max(0, Math.min(10, Math.round(post.themeIndex))),
      hashtags: post.hashtags.slice(0, 10),
      ...(post.mediaUrl &&
      (post.mediaUrl.startsWith('https://') || post.mediaUrl.startsWith('/uploads/'))
        ? { mediaUrl: post.mediaUrl.slice(0, 1000) }
        : {}),
      ...(post.posterUrl &&
      !post.posterUrl.startsWith('blob:') &&
      post.posterUrl.length < 195000
        ? { posterUrl: post.posterUrl }
        : {}),
      ...(post.mediaType ? { mediaType: post.mediaType } : {}),
      likesCount: Math.max(0, Math.round(post.likes)),
      commentsCount: Math.max(0, post.comments.length),
      sharesCount: Math.max(0, Math.round(post.shares)),
      savesCount: Math.max(0, Math.round(post.saves)),
      viewsCount: Math.max(0, Math.round(post.views ?? 0)),
      status: 'published',
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    if (isFirestoreOfflineError(error)) {
      console.warn('Firestore offline while mirroring video; server API holds published post.');
      return;
    }
    handleFirestoreError(error, OperationType.CREATE, `videos/${videoId}`);
  }
}

export async function updateVideoMetricsIfRemote(
  videoId: string,
  metrics: {
    likesCount?: number;
    commentsCount?: number;
    sharesCount?: number;
    savesCount?: number;
    viewsCount?: number;
  }
) {
  const clean = videoId.replace(/[^a-zA-Z0-9_-]/g, '_');
  if (!clean || isSeedPostId(clean)) return;
  try {
    const ref = doc(db, 'videos', clean);
    const snap = await getDoc(ref);
    if (!snap.exists()) return;
    await updateDoc(ref, {
      ...metrics,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    if (isFirestoreOfflineError(error)) {
      return;
    }
    handleFirestoreError(error, OperationType.UPDATE, `videos/${clean}`);
  }
}

export async function deleteVideoIfRemote(videoId: string) {
  const clean = videoId.replace(/[^a-zA-Z0-9_-]/g, '_');
  if (!clean || isSeedPostId(clean)) return;
  try {
    const ref = doc(db, 'videos', clean);
    const snap = await getDoc(ref);
    if (!snap.exists()) return;
    await deleteDoc(ref);
  } catch (error) {
    if (isFirestoreOfflineError(error)) {
      return;
    }
    handleFirestoreError(error, OperationType.DELETE, `videos/${clean}`);
  }
}

export async function addCommentIfRemoteVideo(
  videoId: string,
  authorUid: string,
  userHandle: string,
  text: string
) {
  const cleanVid = videoId.replace(/[^a-zA-Z0-9_-]/g, '_');
  if (!cleanVid || isSeedPostId(cleanVid)) return;
  const commentId = cleanId('cmt');
  try {
    const videoRef = doc(db, 'videos', cleanVid);
    const snap = await getDoc(videoRef);
    if (!snap.exists()) return;
    await setDoc(doc(db, 'videos', cleanVid, 'comments', commentId), {
      videoId: cleanVid,
      authorUid,
      userHandle: userHandle.slice(0, 40),
      text: text.slice(0, 500),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    if (isFirestoreOfflineError(error)) {
      return;
    }
    handleFirestoreError(
      error,
      OperationType.CREATE,
      `videos/${cleanVid}/comments/${commentId}`
    );
  }
}

export async function persistGiftEventAndWallet(params: {
  senderUid: string;
  senderHandle: string;
  recipientUid?: string;
  recipientHandle: string;
  gift: GiftTier;
  quantity?: number;
  fundingSource?: 'purchased' | 'bonus';
  contextType: 'video' | 'live' | 'profile' | 'chat';
  contextId: string;
  config?: EconomyConfig;
}): Promise<{ ok: boolean; reference: string; wallet?: WalletState; error?: string }> {
  const {
    senderUid,
    senderHandle,
    recipientUid,
    recipientHandle,
    gift,
    quantity = 1,
    fundingSource = 'purchased',
    contextType,
    contextId,
    config = DEFAULT_ECONOMY_CONFIG,
  } = params;
  const giftEventId = cleanId('gift');
  const txId = cleanId('tx');
  const safeQty = Math.max(1, Math.min(999, Math.round(quantity)));
  const costVc = Math.round(gift.costVc * safeQty);
  const grossKes = fundingSource === 'bonus' ? 0 : roundCurrency4(costVc * config.coinToKesRate);
  const usdValue =
    fundingSource === 'bonus'
      ? 0
      : roundCurrency4(grossKes / Math.max(1, config.kesPerUsd));
  const creatorShareKes =
    fundingSource === 'bonus'
      ? 0
      : roundCurrency4(grossKes * (config.creatorSharePercent / 100));
  const platformShareKes =
    fundingSource === 'bonus' ? 0 : roundCurrency4(grossKes - creatorShareKes);

  let resolvedRecipientUid = isLikelyFirebaseUid(recipientUid) ? recipientUid!.trim() : undefined;
  if (!resolvedRecipientUid) {
    const resolvedUser = await resolveUserInFirestore({ handle: recipientHandle }).catch(() => null);
    if (resolvedUser?.uid && isLikelyFirebaseUid(resolvedUser.uid)) {
      resolvedRecipientUid = resolvedUser.uid;
    }
  }

  try {
    const walletRef = doc(db, 'wallets', senderUid);
    const updatedWallet = await runTransaction(db, async (tx) => {
      const wSnap = await tx.get(walletRef);
      const current = wSnap.exists()
        ? wSnap.data()
        : {
            purchasedCoins: 0,
            bonusCoins: 0,
            giftSpendingVc: 0,
            bonusSpendingVc: 0,
            totalEarningsKes: 0,
            pendingEarningsKes: 0,
            availableEarningsKes: 0,
            withdrawnKes: 0,
          };

      const currentCoins = Number(current.purchasedCoins ?? 0);
      const currentBonus = Number(current.bonusCoins ?? 0);

      if (fundingSource === 'bonus') {
        if (currentBonus < costVc) {
          throw new Error('INSUFFICIENT_COINS');
        }
      } else if (currentCoins < costVc) {
        throw new Error('INSUFFICIENT_COINS');
      }

      const nextWallet: WalletState = {
        purchasedCoins:
          fundingSource === 'purchased' ? Math.max(0, currentCoins - costVc) : currentCoins,
        bonusCoins:
          fundingSource === 'bonus' ? Math.max(0, currentBonus - costVc) : currentBonus,
        giftSpendingVc:
          fundingSource === 'purchased'
            ? Math.max(0, Number(current.giftSpendingVc ?? 0) + costVc)
            : Number(current.giftSpendingVc ?? 0),
        bonusSpendingVc:
          fundingSource === 'bonus'
            ? Math.max(0, Number(current.bonusSpendingVc ?? 0) + costVc)
            : Number(current.bonusSpendingVc ?? 0),
        totalEarningsKes: Number(current.totalEarningsKes ?? Number(current.availableEarningsKes ?? 0)),
        pendingEarningsKes: Number(current.pendingEarningsKes ?? 0),
        availableEarningsKes: Number(current.availableEarningsKes ?? 0),
        withdrawnKes: Number(current.withdrawnKes ?? 0),
      };

      tx.update(walletRef, {
        purchasedCoins: Math.round(nextWallet.purchasedCoins),
        bonusCoins: Math.round(nextWallet.bonusCoins),
        giftSpendingVc: Math.round(nextWallet.giftSpendingVc),
        bonusSpendingVc: Math.round(nextWallet.bonusSpendingVc ?? 0),
        updatedAt: serverTimestamp(),
      });

      tx.set(doc(db, 'giftEvents', giftEventId), {
        senderUid,
        senderHandle: senderHandle.slice(0, 40),
        ...(resolvedRecipientUid ? { recipientUid: resolvedRecipientUid.slice(0, 128) } : {}),
        recipientHandle: recipientHandle.slice(0, 40),
        giftId: gift.id.slice(0, 60),
        giftName: gift.name.slice(0, 80),
        category: gift.category.slice(0, 60),
        rarity: gift.rarity,
        quantity: safeQty,
        fundingSource,
        costVc,
        grossKes,
        usdValue,
        creatorShareKes,
        platformShareKes,
        contextType,
        contextId: contextId.slice(0, 128),
        createdAt: serverTimestamp(),
      });

      tx.set(doc(db, 'transactions', txId), {
        uid: senderUid,
        txType: 'gift_sent',
        amountVc: costVc,
        amountKes: grossKes,
        usdAmount: usdValue,
        creatorEarningsKes: creatorShareKes,
        platformCommissionKes: platformShareKes,
        fundingSource,
        quantity: safeQty,
        recipientHandle: recipientHandle.slice(0, 40),
        reference: giftEventId,
        provider: fundingSource === 'bonus' ? 'vybe_bonus_wallet' : 'vybe_wallet',
        status: 'completed',
        description: `Sent ${safeQty}x ${gift.emoji} ${gift.name} to ${recipientHandle}${fundingSource === 'bonus' ? ' (Bonus VC)' : ''}`.slice(0, 200),
        createdAt: serverTimestamp(),
      });

      return nextWallet;
    });

    return { ok: true, reference: giftEventId, wallet: updatedWallet };
  } catch (error) {
    if (error instanceof Error && error.message === 'INSUFFICIENT_COINS') {
      return { ok: false, reference: giftEventId, error: 'Insufficient Vybe Coins balance.' };
    }
    if (isFirestoreOfflineError(error)) {
      return { ok: false, reference: giftEventId, error: 'Firestore offline; server ledger active.' };
    }
    handleFirestoreError(error, OperationType.WRITE, `giftEvents/${giftEventId}`);
    return { ok: false, reference: giftEventId, error: 'Gift transaction failed.' };
  }
}

export async function spendDiscoverCoinsInFirestore(params: {
  uid: string;
  costVc: number;
}): Promise<{ ok: boolean; wallet?: WalletState; error?: string }> {
  const { uid, costVc } = params;
  const safeCost = Math.max(1, Math.round(costVc));
  const walletRef = doc(db, 'wallets', uid);

  try {
    const updatedWallet = await runTransaction(db, async (tx) => {
      const wSnap = await tx.get(walletRef);
      if (!wSnap.exists()) {
        throw new Error('INSUFFICIENT_COINS');
      }
      const current = wSnap.data();
      const purchased = Number(current.purchasedCoins ?? 0);
      const bonus = Number(current.bonusCoins ?? 0);
      if (purchased + bonus < safeCost) {
        throw new Error('INSUFFICIENT_COINS');
      }

      const deductPurchased = Math.min(purchased, safeCost);
      const deductBonus = safeCost - deductPurchased;

      const nextWallet: WalletState = {
        purchasedCoins: Math.max(0, Math.round(purchased - deductPurchased)),
        bonusCoins: Math.max(0, Math.round(bonus - deductBonus)),
        giftSpendingVc: Math.round(Number(current.giftSpendingVc ?? 0) + deductPurchased),
        bonusSpendingVc: Math.round(Number(current.bonusSpendingVc ?? 0) + deductBonus),
        totalEarningsKes: Number(
          current.totalEarningsKes ?? Number(current.availableEarningsKes ?? 0)
        ),
        pendingEarningsKes: Number(current.pendingEarningsKes ?? 0),
        availableEarningsKes: Number(current.availableEarningsKes ?? 0),
        withdrawnKes: Number(current.withdrawnKes ?? 0),
      };

      tx.update(walletRef, {
        purchasedCoins: nextWallet.purchasedCoins,
        bonusCoins: nextWallet.bonusCoins,
        giftSpendingVc: nextWallet.giftSpendingVc,
        bonusSpendingVc: nextWallet.bonusSpendingVc ?? 0,
        updatedAt: serverTimestamp(),
      });

      return nextWallet;
    });

    return { ok: true, wallet: updatedWallet };
  } catch (error) {
    if (error instanceof Error && error.message === 'INSUFFICIENT_COINS') {
      return { ok: false, error: 'Insufficient Vybe Coins to unlock Discover.' };
    }
    if (isFirestoreOfflineError(error)) {
      return { ok: false, error: 'Unable to reach Firestore while offline.' };
    }
    handleFirestoreError(error, OperationType.WRITE, `wallets/${uid}`);
    return { ok: false, error: 'Unable to process Discover coin pass.' };
  }
}

export async function persistVerifiedPaystackPurchase(params: {
  uid: string;
  txType: 'coin_purchase' | 'subscription';
  amountVc: number;
  bonusVc?: number;
  amountKes: number;
  usdAmount?: number;
  reference: string;
  provider?: 'paystack' | 'paypal';
  subscriptionTier?: UserProfile['subscriptionTier'];
}): Promise<{ duplicate: boolean; wallet?: WalletState }> {
  const {
    uid,
    txType,
    amountVc,
    bonusVc = 0,
    amountKes,
    usdAmount = 0,
    reference,
    provider = 'paystack',
    subscriptionTier,
  } = params;
  const providerLabel = provider === 'paypal' ? 'PayPal' : 'Paystack';
  const safeRef = reference.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80);
  const txId = `pay_${safeRef}`;
  const walletRef = doc(db, 'wallets', uid);
  const txRef = doc(db, 'transactions', txId);

  try {
    const result = await runTransaction(db, async (tx) => {
      const existingTx = await tx.get(txRef);
      if (existingTx.exists()) {
        return { duplicate: true };
      }

      const wSnap = await tx.get(walletRef);
      const current = wSnap.exists()
        ? wSnap.data()
        : {
            purchasedCoins: 0,
            bonusCoins: 0,
            giftSpendingVc: 0,
            bonusSpendingVc: 0,
            totalEarningsKes: 0,
            pendingEarningsKes: 0,
            availableEarningsKes: 0,
            withdrawnKes: 0,
          };

      const nextWallet: WalletState = {
        purchasedCoins: Math.max(0, Math.round(Number(current.purchasedCoins ?? 0) + amountVc)),
        bonusCoins: Math.max(0, Math.round(Number(current.bonusCoins ?? 0) + bonusVc)),
        giftSpendingVc: Math.max(0, Math.round(Number(current.giftSpendingVc ?? 0))),
        bonusSpendingVc: Math.max(0, Math.round(Number(current.bonusSpendingVc ?? 0))),
        totalEarningsKes: Number(current.totalEarningsKes ?? Number(current.availableEarningsKes ?? 0)),
        pendingEarningsKes: Number(current.pendingEarningsKes ?? 0),
        availableEarningsKes: Number(current.availableEarningsKes ?? 0),
        withdrawnKes: Number(current.withdrawnKes ?? 0),
      };

      tx.set(txRef, {
        uid,
        txType,
        amountVc: Math.max(0, Math.round(amountVc)),
        bonusVc: Math.max(0, Math.round(bonusVc)),
        amountKes,
        usdAmount,
        platformCommissionKes: 0,
        reference: reference.slice(0, 120),
        provider,
        status: 'verified',
        description:
          txType === 'coin_purchase'
            ? `${providerLabel} verified ${amountVc.toLocaleString()} VC${bonusVc > 0 ? ` + ${bonusVc.toLocaleString()} Bonus VC` : ''} ($${(usdAmount || amountKes / 130).toFixed(2)} USD)`
            : `${providerLabel} verified ${subscriptionTier ?? 'premium'} subscription`,
        createdAt: serverTimestamp(),
      });

      if (txType !== 'subscription') {
        tx.update(walletRef, {
          purchasedCoins: nextWallet.purchasedCoins,
          bonusCoins: nextWallet.bonusCoins,
          updatedAt: serverTimestamp(),
        });
      }

      return { duplicate: false, wallet: nextWallet };
    });

    return result;
  } catch (error) {
    const msg = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
    if (isFirestoreOfflineError(error) || msg.includes('permission') || msg.includes('insufficient')) {
      console.warn('Firestore client coin mirror skipped; authoritative backend ledger holds verified credit.');
      return { duplicate: false };
    }
    handleFirestoreError(error, OperationType.WRITE, `transactions/${txId}`);
    return { duplicate: false };
  }
}

export async function submitWithdrawalToFirestore(params: {
  uid: string;
  amountKes: number;
  channel: 'bank' | 'paypal' | 'mpesa';
  destination: string;
  reference: string;
  nextWallet: WalletState;
}) {
  const { uid, amountKes, channel, destination, reference } = params;
  const wId = cleanId('wd');
  const txId = cleanId('tx');
  const walletRef = doc(db, 'wallets', uid);

  try {
    await runTransaction(db, async (tx) => {
      const wSnap = await tx.get(walletRef);
      const current = wSnap.exists() ? wSnap.data() : null;
      const available = Number(current?.availableEarningsKes ?? 0);
      if (available < amountKes) {
        throw new Error('INSUFFICIENT_EARNINGS');
      }

      tx.update(walletRef, {
        availableEarningsKes: Math.max(0, available - amountKes),
        pendingEarningsKes: Number(current?.pendingEarningsKes ?? 0) + amountKes,
        updatedAt: serverTimestamp(),
      });

      tx.set(doc(db, 'withdrawals', wId), {
        uid,
        amountKes,
        channel,
        destination: destination.slice(0, 120),
        status: 'pending',
        reference: reference.slice(0, 80),
        createdAt: serverTimestamp(),
      });

      tx.set(doc(db, 'transactions', txId), {
        uid,
        txType: 'withdrawal',
        amountVc: 0,
        amountKes,
        platformCommissionKes: 0,
        reference: reference.slice(0, 120),
        provider: channel,
        status: 'pending',
        description: `Creator payout request (${channel.toUpperCase()} · ${destination})`.slice(0, 200),
        createdAt: serverTimestamp(),
      });
    });
  } catch (error) {
    const msg = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
    if (
      isFirestoreOfflineError(error) ||
      msg.includes('insufficient_earnings') ||
      msg.includes('permission')
    ) {
      console.warn('Firestore withdrawal mirror skipped; backend payout ledger processed withdrawal.');
      return;
    }
    handleFirestoreError(error, OperationType.CREATE, `withdrawals/${wId}`);
  }
}

export async function createCommunityInFirestore(
  ownerUid: string,
  payload: {
    id: string;
    name: string;
    category: string;
    description: string;
    visibility: 'public' | 'private';
  }
) {
  const cId = payload.id.replace(/[^a-zA-Z0-9_-]/g, '_');
  try {
    await setDoc(doc(db, 'communities', cId), {
      ownerUid,
      name: payload.name.slice(0, 80),
      category: payload.category.slice(0, 40),
      description: payload.description.slice(0, 300),
      visibility: payload.visibility,
      membersCount: 1,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    if (isFirestoreOfflineError(error)) {
      console.warn('Firestore offline while saving community; kept local state.');
      return;
    }
    handleFirestoreError(error, OperationType.CREATE, `communities/${cId}`);
  }
}

export async function upsertMatchInFirestore(
  fromUid: string,
  candidate: MatchCandidate,
  nextStatus: 'pending' | 'accepted' | 'declined' | 'blocked'
) {
  const mId = `${fromUid}_${candidate.id}`.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  try {
    const ref = doc(db, 'matches', mId);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        fromUid,
        targetHandle: candidate.handle.slice(0, 40),
        targetName: candidate.name.slice(0, 60),
        status: nextStatus,
        sharedInterests: candidate.interests.slice(0, 10),
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    if (isFirestoreOfflineError(error)) {
      console.warn('Firestore offline while updating match status.');
      return;
    }
    handleFirestoreError(error, OperationType.WRITE, `matches/${mId}`);
  }
}

export interface FirestoreDirectMessageRecord {
  id: string;
  messageId: string;
  threadId: string;
  conversationId: string;
  senderUid: string;
  senderHandle: string;
  recipientUid?: string;
  recipientHandle: string;
  text: string;
  messageType: NonNullable<DirectMessageItem['messageType']>;
  deliveryStatus: DirectMessageDeliveryStatus;
  readStatus: boolean;
  deliveredAt?: string;
  readAt?: string;
  mediaUrl?: string;
  mimeType?: string;
  fileName?: string;
  fileSize?: number;
  durationSec?: number;
  clientRequestId?: string;
  e2eeVersion?: string;
  e2eeSenderPubJwk?: string;
  e2eeIv?: string;
  e2eeMac?: string;
  createdAt: string;
  createdAtMs: number;
}

function toIsoAndMs(val: unknown): { iso: string; ms: number } {
  if (val instanceof Timestamp) {
    const d = val.toDate();
    return { iso: d.toISOString(), ms: d.getTime() };
  }
  if (typeof val === 'string' && val.trim()) {
    const parsed = Date.parse(val);
    if (Number.isFinite(parsed)) {
      return { iso: new Date(parsed).toISOString(), ms: parsed };
    }
  }
  const now = Date.now();
  return { iso: new Date(now).toISOString(), ms: now };
}

function mapDocToFirestoreDm(docId: string, data: Record<string, unknown>): FirestoreDirectMessageRecord {
  const { iso: createdAt, ms: createdAtMs } = toIsoAndMs(data.createdAt);
  const deliveredAt = data.deliveredAt ? toIsoAndMs(data.deliveredAt).iso : undefined;
  const readAt = data.readAt ? toIsoAndMs(data.readAt).iso : undefined;
  const rawStatus = data.deliveryStatus;
  const readStatus = Boolean(data.readStatus === true || rawStatus === 'read');
  const deliveryStatus: DirectMessageDeliveryStatus =
    readStatus ? 'read' : rawStatus === 'delivered' ? 'delivered' : 'sent';
  const rawType = data.messageType;
  const messageType: NonNullable<DirectMessageItem['messageType']> =
    rawType === 'voice' || rawType === 'image' || rawType === 'video' || rawType === 'file'
      ? rawType
      : 'text';
  const threadId = String(data.threadId || data.conversationId || '').trim();
  return {
    id: String(data.messageId || docId),
    messageId: String(data.messageId || docId),
    threadId,
    conversationId: String(data.conversationId || threadId),
    senderUid: String(data.senderUid || ''),
    senderHandle: String(data.senderHandle || '@member'),
    recipientUid: typeof data.recipientUid === 'string' ? data.recipientUid : undefined,
    recipientHandle: String(data.recipientHandle || ''),
    text: String(data.text || ''),
    messageType,
    deliveryStatus,
    readStatus,
    deliveredAt,
    readAt,
    mediaUrl: typeof data.mediaUrl === 'string' ? data.mediaUrl : undefined,
    mimeType: typeof data.mimeType === 'string' ? data.mimeType : undefined,
    fileName: typeof data.fileName === 'string' ? data.fileName : undefined,
    fileSize: typeof data.fileSize === 'number' ? data.fileSize : undefined,
    durationSec: typeof data.durationSec === 'number' ? data.durationSec : undefined,
    clientRequestId: typeof data.clientRequestId === 'string' ? data.clientRequestId : undefined,
    e2eeVersion: typeof data.e2eeVersion === 'string' ? data.e2eeVersion : undefined,
    e2eeSenderPubJwk: typeof data.e2eeSenderPubJwk === 'string' ? data.e2eeSenderPubJwk : undefined,
    e2eeIv: typeof data.e2eeIv === 'string' ? data.e2eeIv : undefined,
    e2eeMac: typeof data.e2eeMac === 'string' ? data.e2eeMac : undefined,
    createdAt,
    createdAtMs,
  };
}

export async function sendMessageToFirestore(params: {
  messageId?: string;
  senderUid: string;
  threadId: string;
  conversationId?: string;
  senderHandle: string;
  recipientUid?: string;
  recipientHandle: string;
  text: string;
  messageType: NonNullable<DirectMessageItem['messageType']>;
  mediaUrl?: string;
  mimeType?: string;
  fileName?: string;
  fileSize?: number;
  durationSec?: number;
  clientRequestId?: string;
  e2eeVersion?: string;
  e2eeSenderPubJwk?: string;
  e2eeIv?: string;
  e2eeMac?: string;
}): Promise<string | null> {
  const isGroup = isGroupConversationId(params.threadId);
  let resolvedRecipientUid = isLikelyFirebaseUid(params.recipientUid)
    ? params.recipientUid!.trim()
    : undefined;

  if (!isGroup && !resolvedRecipientUid) {
    const resolved = await resolveUserInFirestore({ handle: params.recipientHandle });
    if (resolved?.uid && isLikelyFirebaseUid(resolved.uid)) {
      resolvedRecipientUid = resolved.uid;
    }
  }

  if (!isGroup && !resolvedRecipientUid) {
    // Non-Firebase seed/preview threads don't have a real recipient UID; server SQLite handles them.
    return null;
  }

  const canonicalThreadId =
    !isGroup && resolvedRecipientUid && isLikelyFirebaseUid(params.senderUid)
      ? buildDirectConversationId(params.senderUid, resolvedRecipientUid)
      : (params.conversationId || params.threadId).slice(0, 128);

  const rawMsgId = params.messageId || cleanId('msg');
  const msgId = rawMsgId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128) || cleanId('msg');
  const firestoreMessageType: 'text' | 'voice' | 'image' | 'video' | 'file' =
    params.messageType || 'text';
  const maxLen = params.e2eeVersion ? 4096 : 1000;
  const safeText = (params.text || `[${params.messageType}]`).trim().slice(0, maxLen) || '[message]';
  const safeMediaUrl =
    params.mediaUrl &&
    (params.mediaUrl.startsWith('/uploads/') ||
      params.mediaUrl.startsWith('/api/media/private/') ||
      params.mediaUrl.startsWith('https://'))
      ? params.mediaUrl.slice(0, 1000)
      : undefined;

  try {
    await setDoc(doc(db, 'messages', msgId), {
      messageId: msgId,
      conversationId: canonicalThreadId,
      threadId: canonicalThreadId,
      senderUid: params.senderUid,
      senderHandle: params.senderHandle.slice(0, 60),
      ...(resolvedRecipientUid ? { recipientUid: resolvedRecipientUid.slice(0, 128) } : {}),
      recipientHandle: params.recipientHandle.slice(0, 60),
      text: safeText,
      messageType: firestoreMessageType,
      deliveryStatus: 'sent',
      readStatus: false,
      ...(safeMediaUrl ? { mediaUrl: safeMediaUrl } : {}),
      ...(params.mimeType ? { mimeType: params.mimeType.slice(0, 120) } : {}),
      ...(params.fileName ? { fileName: params.fileName.slice(0, 160) } : {}),
      ...(typeof params.fileSize === 'number' && Number.isFinite(params.fileSize)
        ? { fileSize: Math.max(0, Math.min(26_214_400, Math.round(params.fileSize))) }
        : {}),
      ...(typeof params.durationSec === 'number' && Number.isFinite(params.durationSec)
        ? { durationSec: Math.max(0, Math.min(3600, params.durationSec)) }
        : {}),
      ...(params.clientRequestId ? { clientRequestId: params.clientRequestId.slice(0, 80) } : {}),
      ...(params.e2eeVersion ? { e2eeVersion: params.e2eeVersion.slice(0, 32) } : {}),
      ...(params.e2eeSenderPubJwk ? { e2eeSenderPubJwk: params.e2eeSenderPubJwk.slice(0, 1024) } : {}),
      ...(params.e2eeIv ? { e2eeIv: params.e2eeIv.slice(0, 128) } : {}),
      ...(params.e2eeMac ? { e2eeMac: params.e2eeMac.slice(0, 256) } : {}),
      createdAt: serverTimestamp(),
    });
    return msgId;
  } catch (error) {
    const msg = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
    if (isFirestoreOfflineError(error) || msg.includes('permission')) {
      console.warn('Firestore DM mirror skipped; server SQLite persistence active.');
      return null;
    }
    handleFirestoreError(error, OperationType.CREATE, `messages/${msgId}`);
  }
}

export function subscribeToUserMessagesInFirestore(
  uid: string,
  onMessages: (messages: FirestoreDirectMessageRecord[]) => void
): () => void {
  if (!isLikelyFirebaseUid(uid) || auth.currentUser?.uid !== uid) {
    return () => {};
  }

  const receivedMap = new Map<string, FirestoreDirectMessageRecord>();
  const sentMap = new Map<string, FirestoreDirectMessageRecord>();

  const emitMerged = () => {
    const combined = new Map<string, FirestoreDirectMessageRecord>();
    for (const [k, v] of receivedMap.entries()) combined.set(k, v);
    for (const [k, v] of sentMap.entries()) combined.set(k, v);
    const ordered = Array.from(combined.values()).sort(
      (a, b) => a.createdAtMs - b.createdAtMs
    );
    onMessages(ordered);
  };

  const qReceived = query(
    collection(db, 'messages'),
    where('recipientUid', '==', uid),
    limit(100)
  );
  const qSent = query(
    collection(db, 'messages'),
    where('senderUid', '==', uid),
    limit(100)
  );

  const unsubReceived = onSnapshot(
    qReceived,
    (snap) => {
      receivedMap.clear();
      for (const d of snap.docs) {
        receivedMap.set(d.id, mapDocToFirestoreDm(d.id, d.data() as Record<string, unknown>));
      }
      emitMerged();
    },
    (error) => {
      if (!isFirestoreOfflineError(error)) {
        console.warn('Firestore incoming DM listener paused:', error);
      }
    }
  );

  const unsubSent = onSnapshot(
    qSent,
    (snap) => {
      sentMap.clear();
      for (const d of snap.docs) {
        sentMap.set(d.id, mapDocToFirestoreDm(d.id, d.data() as Record<string, unknown>));
      }
      emitMerged();
    },
    (error) => {
      if (!isFirestoreOfflineError(error)) {
        console.warn('Firestore outgoing DM listener paused:', error);
      }
    }
  );

  return () => {
    unsubReceived();
    unsubSent();
  };
}

export async function acknowledgeFirestoreMessagesDelivered(
  recipientUid: string,
  messageIds: string[]
): Promise<void> {
  if (!isLikelyFirebaseUid(recipientUid) || messageIds.length === 0) return;
  const uniqueIds = Array.from(new Set(messageIds.map((id) => id.trim()).filter(Boolean))).slice(0, 50);
  await Promise.all(
    uniqueIds.map(async (id) => {
      const clean = id.replace(/[^a-zA-Z0-9_-]/g, '_');
      if (!clean) return;
      try {
        await updateDoc(doc(db, 'messages', clean), {
          deliveryStatus: 'delivered',
          readStatus: false,
          deliveredAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch {
        // Ignore offline/already-deleted/non-Firestore messages
      }
    })
  );
}

export async function markFirestoreConversationRead(
  recipientUid: string,
  messageIds: string[]
): Promise<void> {
  if (!isLikelyFirebaseUid(recipientUid) || messageIds.length === 0) return;
  const uniqueIds = Array.from(new Set(messageIds.map((id) => id.trim()).filter(Boolean))).slice(0, 50);
  await Promise.all(
    uniqueIds.map(async (id) => {
      const clean = id.replace(/[^a-zA-Z0-9_-]/g, '_');
      if (!clean) return;
      try {
        await updateDoc(doc(db, 'messages', clean), {
          deliveryStatus: 'read',
          readStatus: true,
          readAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch {
        // Ignore offline/non-Firestore messages
      }
    })
  );
}

export async function deleteThreadMessagesIfRemote(
  senderUid: string,
  threadId: string
) {
  try {
    const q = query(
      collection(db, 'messages'),
      where('senderUid', '==', senderUid),
      where('threadId', '==', threadId)
    );
    const snap = await getDocs(q);
    if (snap.empty) return;
    await Promise.all(snap.docs.map((d) => deleteDoc(d.ref)));
  } catch (error) {
    if (isFirestoreOfflineError(error)) {
      return;
    }
    handleFirestoreError(error, OperationType.DELETE, `messages/${threadId}`);
  }
}

export async function createReportInFirestore(params: {
  reporterUid: string;
  targetType: ModerationReport['targetType'];
  targetId: string;
  reason: string;
}) {
  const rId = cleanId('rep');
  try {
    await setDoc(doc(db, 'reports', rId), {
      reporterUid: params.reporterUid,
      targetType: params.targetType,
      targetId: params.targetId.slice(0, 128),
      reason: params.reason.slice(0, 300),
      status: 'open',
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    if (isFirestoreOfflineError(error)) {
      return;
    }
    handleFirestoreError(error, OperationType.CREATE, `reports/${rId}`);
  }
}

export async function createSupportTicketInFirestore(params: {
  uid: string;
  referenceCode: string;
  category: string;
  subject: string;
  message: string;
}) {
  const tId = cleanId('tkt');
  try {
    await setDoc(doc(db, 'supportTickets', tId), {
      uid: params.uid,
      referenceCode: params.referenceCode.slice(0, 40),
      category: params.category.slice(0, 60),
      subject: params.subject.slice(0, 140),
      message: params.message.slice(0, 1000),
      status: 'open',
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    if (isFirestoreOfflineError(error)) {
      return;
    }
    handleFirestoreError(error, OperationType.CREATE, `supportTickets/${tId}`);
  }
}

export async function adminLogAction(
  adminUid: string,
  adminEmail: string,
  action: string,
  targetId: string
) {
  const lId = cleanId('alog');
  try {
    await setDoc(doc(db, 'adminLogs', lId), {
      adminUid,
      adminEmail: adminEmail.slice(0, 160),
      action: action.slice(0, 120),
      targetId: targetId.slice(0, 128),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    if (isFirestoreOfflineError(error)) {
      return;
    }
    handleFirestoreError(error, OperationType.CREATE, `adminLogs/${lId}`);
  }
}

export async function loadUserAccountCollections(
  uid: string,
  isAdmin: boolean
): Promise<{
  transactions: LedgerTransaction[];
  withdrawals: WithdrawalRecord[];
  reports: ModerationReport[];
  tickets: SupportTicket[];
  remoteVideos: VybePost[];
  remoteCommunities: CommunityItem[];
  remoteMatches: Record<string, 'pending' | 'accepted' | 'declined' | 'blocked'>;
}> {
  try {
    const netReady = await ensureFirestoreAuthTokenReady();
    if (!netReady) {
      return {
        transactions: [],
        withdrawals: [],
        reports: [],
        tickets: [],
        remoteVideos: [],
        remoteCommunities: [],
        remoteMatches: {},
      };
    }
    const txQuery = isAdmin
      ? query(collection(db, 'transactions'), limit(200))
      : query(collection(db, 'transactions'), where('uid', '==', uid), limit(200));
    const wdQuery = isAdmin
      ? query(collection(db, 'withdrawals'), limit(100))
      : query(collection(db, 'withdrawals'), where('uid', '==', uid), limit(100));
    const repQuery = isAdmin
      ? query(collection(db, 'reports'), limit(100))
      : query(collection(db, 'reports'), where('reporterUid', '==', uid), limit(100));
    const tktQuery = isAdmin
      ? query(collection(db, 'supportTickets'), limit(100))
      : query(collection(db, 'supportTickets'), where('uid', '==', uid), limit(100));
    const vidQuery = query(
      collection(db, 'videos'),
      where('status', '==', 'published'),
      limit(100)
    );
    const commQuery = isAdmin
      ? query(collection(db, 'communities'), limit(100))
      : query(collection(db, 'communities'), where('visibility', '==', 'public'), limit(100));
    const matchQuery = query(
      collection(db, 'matches'),
      where('fromUid', '==', uid),
      limit(100)
    );

    const [txSnap, wdSnap, repSnap, tktSnap, vidSnap, commSnap, matchSnap] = await Promise.all([
      getDocs(txQuery),
      getDocs(wdQuery),
      getDocs(repQuery),
      getDocs(tktQuery),
      getDocs(vidQuery),
      getDocs(commQuery),
      getDocs(matchQuery),
    ]);

    const transactions: LedgerTransaction[] = txSnap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        txType: data.txType,
        amountVc: Number(data.amountVc ?? 0),
        bonusVc: data.bonusVc !== undefined ? Number(data.bonusVc) : undefined,
        amountKes: Number(data.amountKes ?? 0),
        usdAmount: data.usdAmount !== undefined ? Number(data.usdAmount) : undefined,
        creatorEarningsKes:
          data.creatorEarningsKes !== undefined ? Number(data.creatorEarningsKes) : undefined,
        platformCommissionKes: Number(data.platformCommissionKes ?? 0),
        fundingSource: data.fundingSource,
        quantity: data.quantity !== undefined ? Number(data.quantity) : undefined,
        recipientHandle:
          typeof data.recipientHandle === 'string' ? data.recipientHandle : undefined,
        reference: String(data.reference ?? ''),
        provider: String(data.provider ?? ''),
        status: data.status,
        createdAt: formatTs(data.createdAt),
        description:
          typeof data.description === 'string' && data.description.trim()
            ? data.description
            : `${String(data.txType).replace('_', ' ').toUpperCase()} · ${String(data.reference)}`,
      };
    });

    const withdrawals: WithdrawalRecord[] = wdSnap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        amountKes: Number(data.amountKes ?? 0),
        feeKes: typeof data.feeKes === 'number' ? data.feeKes : undefined,
        netAmountKes: typeof data.netAmountKes === 'number' ? data.netAmountKes : undefined,
        channel: data.channel,
        destination: String(data.destination ?? ''),
        status: normalizeWithdrawalStatus(String(data.status ?? 'pending')),
        reference: String(data.reference ?? ''),
        createdAt: formatTs(data.createdAt),
      };
    });

    const reports: ModerationReport[] = repSnap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        targetType: data.targetType,
        targetId: String(data.targetId ?? ''),
        reason: String(data.reason ?? ''),
        status: data.status,
        createdAt: formatTs(data.createdAt),
      };
    });

    const tickets: SupportTicket[] = tktSnap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        referenceCode: String(data.referenceCode ?? ''),
        category: String(data.category ?? ''),
        subject: String(data.subject ?? ''),
        message: String(data.message ?? ''),
        status: data.status,
        createdAt: formatTs(data.createdAt),
      };
    });

    const remoteVideos: VybePost[] = vidSnap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        authorUid: String(data.authorUid ?? ''),
        authorName: String(data.authorName ?? 'Creator'),
        handle: String(data.handle ?? '@creator'),
        avatarInitials: String(data.avatarInitials ?? 'VC'),
        verified: Boolean(data.verified),
        followed: false,
        isMine: data.authorUid === uid,
        caption: String(data.caption ?? ''),
        sound: String(data.sound ?? 'Original Sound'),
        category: String(data.category ?? 'Entertainment'),
        hashtags: Array.isArray(data.hashtags) ? data.hashtags : [],
        mediaUrl:
          typeof data.mediaUrl === 'string' && !data.mediaUrl.startsWith('blob:')
            ? data.mediaUrl
            : undefined,
        posterUrl:
          typeof data.posterUrl === 'string' && !data.posterUrl.startsWith('blob:')
            ? data.posterUrl
            : undefined,
        mediaType:
          data.mediaType === 'video'
            ? 'video'
            : typeof data.mediaUrl === 'string' && !data.mediaUrl.startsWith('blob:')
            ? 'image'
            : undefined,
        visualTag: String(data.visualTag ?? 'Vybe Clip'),
        themeIndex: Number(data.themeIndex ?? 0),
        likes: Number(data.likesCount ?? 0),
        liked: false,
        saved: false,
        saves: Number(data.savesCount ?? 0),
        shares: Number(data.sharesCount ?? 0),
        views: Number(data.viewsCount ?? 0),
        watchTimeScore: 88,
        publishedAt:
          data.createdAt instanceof Timestamp
            ? data.createdAt.toDate().toISOString()
            : undefined,
        status: data.status,
        comments: [],
      };
    });

    const remoteCommunities: CommunityItem[] = commSnap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        name: String(data.name ?? ''),
        category: String(data.category ?? 'Music'),
        description: String(data.description ?? ''),
        visibility: data.visibility === 'private' ? 'private' : 'public',
        membersCount: Number(data.membersCount ?? 1),
        joined: data.ownerUid === uid,
        announcement: 'Welcome to this community space on VYBE CONNECT.',
        posts: [],
      };
    });

    const remoteMatches: Record<string, 'pending' | 'accepted' | 'declined' | 'blocked'> = {};
    matchSnap.docs.forEach((d) => {
      const data = d.data();
      const targetHandle = String(data.targetHandle ?? '');
      if (targetHandle && data.status) {
        remoteMatches[targetHandle] = data.status;
      }
    });

    return {
      transactions,
      withdrawals,
      reports,
      tickets,
      remoteVideos,
      remoteCommunities,
      remoteMatches,
    };
  } catch (error) {
    if (auth.currentUser?.uid !== uid || isFirestoreOfflineError(error)) {
      if (isFirestoreOfflineError(error)) {
        console.warn('Firestore offline while loading account collections; continuing with backend data.');
      }
      return {
        transactions: [],
        withdrawals: [],
        reports: [],
        tickets: [],
        remoteVideos: [],
        remoteCommunities: [],
        remoteMatches: {},
      };
    }
    handleFirestoreError(error, OperationType.LIST, `users/${uid}/collections`);
  }
}

export function subscribeToUserWallet(
  uid: string,
  onWallet: (wallet: WalletState) => void
) {
  if (!uid || auth.currentUser?.uid !== uid) {
    return () => {};
  }
  let unsubscribed = false;
  const walletRef = doc(db, 'wallets', uid);
  const unsub = onSnapshot(
    walletRef,
    (snap) => {
      if (unsubscribed || auth.currentUser?.uid !== uid) return;
      if (!snap.exists()) return;
      const wData = snap.data();
      onWallet({
        purchasedCoins: Number(wData.purchasedCoins ?? 0),
        bonusCoins: Number(wData.bonusCoins ?? 0),
        giftSpendingVc: Number(wData.giftSpendingVc ?? 0),
        bonusSpendingVc: Number(wData.bonusSpendingVc ?? 0),
        totalEarningsKes: Number(wData.totalEarningsKes ?? Number(wData.availableEarningsKes ?? 0)),
        pendingEarningsKes: Number(wData.pendingEarningsKes ?? 0),
        availableEarningsKes: Number(wData.availableEarningsKes ?? 0),
        withdrawnKes: Number(wData.withdrawnKes ?? 0),
      });
    },
    (error) => {
      if (unsubscribed || !auth.currentUser || auth.currentUser.uid !== uid) {
        unsubscribed = true;
        try {
          unsub();
        } catch {
          // ignore cleanup failure during sign-out
        }
        return;
      }
      if (isFirestoreOfflineError(error)) {
        console.warn('Firestore wallet listener offline; backend wallet remains active.');
        return;
      }
      handleFirestoreError(error, OperationType.GET, `wallets/${uid}`);
    }
  );
  return () => {
    unsubscribed = true;
    unsub();
  };
}

export async function adminResolveReportInFirestore(reportId: string) {
  try {
    await updateDoc(doc(db, 'reports', reportId), {
      status: 'resolved',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `reports/${reportId}`);
  }
}

export async function adminRemoveVideoInFirestore(videoId: string) {
  const clean = videoId.replace(/[^a-zA-Z0-9_-]/g, '_');
  try {
    const ref = doc(db, 'videos', clean);
    const snap = await getDoc(ref);
    if (!snap.exists()) return;
    await updateDoc(ref, {
      status: 'removed',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `videos/${clean}`);
  }
}

export async function adminApproveWithdrawalInFirestore(withdrawalId: string) {
  try {
    await updateDoc(doc(db, 'withdrawals', withdrawalId), {
      status: 'approved',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `withdrawals/${withdrawalId}`);
  }
}

export async function startLiveStreamInFirestore(params: {
  streamId: string;
  hostUid: string;
  hostHandle: string;
  title: string;
}) {
  const clean = params.streamId.replace(/[^a-zA-Z0-9_-]/g, '_');
  const safeTitle = params.title.trim().length >= 2 ? params.title.trim() : 'Live Creator Stream';
  try {
    await setDoc(doc(db, 'liveStreams', clean), {
      hostUid: params.hostUid,
      hostHandle: params.hostHandle.slice(0, 40),
      title: safeTitle.slice(0, 140),
      status: 'live',
      viewerCount: 1,
      diamondsTotal: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    if (isFirestoreOfflineError(error)) {
      return;
    }
    handleFirestoreError(error, OperationType.CREATE, `liveStreams/${clean}`);
  }
}

export async function incrementLiveStreamGiftsIfRemote(
  streamId: string,
  diamondsTotal: number,
  viewerCount?: number
) {
  const clean = streamId.replace(/[^a-zA-Z0-9_-]/g, '_');
  try {
    const ref = doc(db, 'liveStreams', clean);
    const snap = await getDoc(ref);
    if (!snap.exists()) return;
    const patch: Record<string, unknown> = {
      diamondsTotal: Math.max(0, Math.round(diamondsTotal)),
      updatedAt: serverTimestamp(),
    };
    if (typeof viewerCount === 'number') {
      patch.viewerCount = Math.max(0, Math.round(viewerCount));
    }
    await updateDoc(ref, patch);
  } catch (error) {
    if (isFirestoreOfflineError(error)) {
      return;
    }
    handleFirestoreError(error, OperationType.UPDATE, `liveStreams/${clean}`);
  }
}

export async function endLiveStreamInFirestore(
  streamId: string,
  diamondsTotal: number,
  viewerCount: number
) {
  const clean = streamId.replace(/[^a-zA-Z0-9_-]/g, '_');
  try {
    const ref = doc(db, 'liveStreams', clean);
    const snap = await getDoc(ref);
    if (!snap.exists()) return;
    await updateDoc(ref, {
      status: 'ended',
      diamondsTotal: Math.max(0, Math.round(diamondsTotal)),
      viewerCount: Math.max(0, Math.round(viewerCount)),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    if (isFirestoreOfflineError(error)) {
      return;
    }
    handleFirestoreError(error, OperationType.UPDATE, `liveStreams/${clean}`);
  }
}

export async function loadGiftCatalogAndEconomyConfig(): Promise<{
  economyConfig: EconomyConfig | null;
  giftOverrides: GiftTier[];
}> {
  try {
    const reachable = await testFirestoreConnection();
    if (!reachable) {
      return { economyConfig: null, giftOverrides: [] };
    }
    const [cfgSnap, catSnap] = await Promise.all([
      getDoc(doc(db, 'economyConfig', 'global')),
      getDocs(collection(db, 'giftCatalog')),
    ]);

    let economyConfig: EconomyConfig | null = null;
    if (cfgSnap.exists()) {
      const d = cfgSnap.data();
      economyConfig = {
        kesPerUsd: Number(d.kesPerUsd ?? DEFAULT_ECONOMY_CONFIG.kesPerUsd),
        coinToKesRate: Number(d.coinToKesRate ?? DEFAULT_ECONOMY_CONFIG.coinToKesRate),
        creatorSharePercent: Number(
          d.creatorSharePercent ?? DEFAULT_ECONOMY_CONFIG.creatorSharePercent
        ),
        platformSharePercent: Number(
          d.platformSharePercent ?? DEFAULT_ECONOMY_CONFIG.platformSharePercent
        ),
        minGiftVc: Number(d.minGiftVc ?? DEFAULT_ECONOMY_CONFIG.minGiftVc),
        maxGiftUsd: Number(d.maxGiftUsd ?? DEFAULT_ECONOMY_CONFIG.maxGiftUsd),
        highValueConfirmVc: Number(
          d.highValueConfirmVc ?? DEFAULT_ECONOMY_CONFIG.highValueConfirmVc
        ),
        dailySpendingLimitVc: Number(
          d.dailySpendingLimitVc ?? DEFAULT_ECONOMY_CONFIG.dailySpendingLimitVc
        ),
        monthlySpendingLimitVc: Number(
          d.monthlySpendingLimitVc ?? DEFAULT_ECONOMY_CONFIG.monthlySpendingLimitVc
        ),
        giftsVisible:
          typeof d.giftsVisible === 'boolean'
            ? d.giftsVisible
            : DEFAULT_ECONOMY_CONFIG.giftsVisible,
      };
    }

    const giftOverrides: GiftTier[] = catSnap.docs.map((d) => {
      const g = d.data();
      const costVc = Math.max(100, Number(g.costVc ?? 100));
      const spec = getTierSpecForCost(costVc, String(g.id ?? d.id));
      return {
        id: String(g.id ?? d.id),
        name: String(g.name ?? 'Gift'),
        category: String(g.category ?? 'Love & Romance'),
        emoji: String(g.emoji ?? '🎁'),
        artworkUrl: typeof g.artworkUrl === 'string' ? g.artworkUrl : undefined,
        costVc,
        kesValue: Number(g.kesValue ?? costVc),
        usdValue: Number(g.usdValue ?? roundCurrency4(costVc / 100)),
        creatorEarningsKes: roundCurrency4(costVc * 0.7),
        platformCommissionKes: roundCurrency4(costVc * 0.3),
        rarity: normalizeGiftRarity(typeof g.rarity === 'string' ? g.rarity : spec.rarity),
        animationLevel: spec.animationLevel,
        animationType: g.animationType ?? spec.animationType,
        animationAsset: String(g.animationAsset ?? spec.animationAsset),
        soundEffect: g.soundEffect ?? spec.soundEffect,
        active: Boolean(g.active ?? true),
        description: String(g.description ?? ''),
      };
    });

    return { economyConfig, giftOverrides };
  } catch {
    return { economyConfig: null, giftOverrides: [] };
  }
}

export async function saveEconomyConfigToFirestore(config: EconomyConfig) {
  try {
    await setDoc(doc(db, 'economyConfig', 'global'), {
      ...config,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'economyConfig/global');
  }
}

export async function upsertGiftCatalogItemToFirestore(gift: GiftTier) {
  const clean = gift.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 60);
  try {
    await setDoc(doc(db, 'giftCatalog', clean), {
      id: clean,
      name: gift.name.slice(0, 80),
      category: gift.category.slice(0, 60),
      emoji: gift.emoji.slice(0, 16),
      ...(gift.artworkUrl ? { artworkUrl: gift.artworkUrl.slice(0, 200000) } : {}),
      costVc: Math.max(1, Math.round(gift.costVc)),
      kesValue: gift.kesValue,
      usdValue: gift.usdValue,
      rarity: gift.rarity,
      animationType: gift.animationType,
      animationAsset: gift.animationAsset.slice(0, 120),
      soundEffect: gift.soundEffect,
      active: gift.active,
      description: gift.description.slice(0, 240),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `giftCatalog/${clean}`);
  }
}

export async function reconcileTransactionInFirestore(
  txId: string,
  status: 'refunded' | 'chargeback'
) {
  try {
    await updateDoc(doc(db, 'transactions', txId), {
      status,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `transactions/${txId}`);
  }
}

export async function adminUpdateWithdrawalStatusInFirestore(
  withdrawalId: string,
  status: LegacyWithdrawalStatus
) {
  try {
    await updateDoc(doc(db, 'withdrawals', withdrawalId), {
      status: normalizeWithdrawalStatus(status),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `withdrawals/${withdrawalId}`);
  }
}

export async function loadReceivedGiftsForUser(
  recipientUid: string,
  recipientHandle?: string
): Promise<ReceivedGiftRecord[]> {
  if (!isLikelyFirebaseUid(recipientUid) || auth.currentUser?.uid !== recipientUid) {
    return [];
  }
  try {
    const snap = await getDocs(
      query(collection(db, 'giftEvents'), where('recipientUid', '==', recipientUid), limit(100))
    );
    return snap.docs.map((d) => {
      const g = d.data();
      return {
        id: d.id,
        senderHandle: String(g.senderHandle ?? '@viewer'),
        recipientHandle: String(g.recipientHandle ?? recipientHandle ?? ''),
        giftId: String(g.giftId ?? ''),
        giftName: String(g.giftName ?? 'Gift'),
        emoji: '🎁',
        quantity: Number(g.quantity ?? 1),
        fundingSource: g.fundingSource === 'bonus' ? 'bonus' : 'purchased',
        costVc: Number(g.costVc ?? 0),
        grossKes: Number(g.grossKes ?? 0),
        creatorShareKes: Number(g.creatorShareKes ?? 0),
        platformShareKes: Number(g.platformShareKes ?? 0),
        contextType: g.contextType ?? 'live',
        createdAt: formatTs(g.createdAt),
      };
    });
  } catch {
    return [];
  }
}

export async function syncAdminDemoCreditsToFirestore(
  uid: string,
  demoGrants: Array<{
    reference: string;
    coinAmount: number;
    bonusCoinAmount: number;
    description: string;
  }>
): Promise<WalletState | undefined> {
  if (!uid || demoGrants.length === 0) return undefined;
  let latestWallet: WalletState | undefined;

  for (const grant of demoGrants) {
    const safeRef = grant.reference.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80);
    const txId = `demo_${safeRef}`;
    const walletRef = doc(db, 'wallets', uid);
    const txRef = doc(db, 'transactions', txId);

    try {
      const existingSnap = await getDocs(
        query(
          collection(db, 'transactions'),
          where('uid', '==', uid),
          where('reference', '==', grant.reference)
        )
      );
      if (!existingSnap.empty) {
        continue;
      }

      const syncedWallet = await runTransaction(db, async (tx) => {
        const wSnap = await tx.get(walletRef);
        if (!wSnap.exists()) return undefined;
        const current = wSnap.data();

        const nextWallet: WalletState = {
          purchasedCoins: Math.max(
            0,
            Math.round(Number(current.purchasedCoins ?? 0) + grant.coinAmount)
          ),
          bonusCoins: Math.max(
            0,
            Math.round(Number(current.bonusCoins ?? 0) + grant.bonusCoinAmount)
          ),
          giftSpendingVc: Math.max(0, Math.round(Number(current.giftSpendingVc ?? 0))),
          bonusSpendingVc: Math.max(0, Math.round(Number(current.bonusSpendingVc ?? 0))),
          totalEarningsKes: Number(
            current.totalEarningsKes ?? Number(current.availableEarningsKes ?? 0)
          ),
          pendingEarningsKes: Number(current.pendingEarningsKes ?? 0),
          availableEarningsKes: Number(current.availableEarningsKes ?? 0),
          withdrawnKes: Number(current.withdrawnKes ?? 0),
        };

        tx.update(walletRef, {
          purchasedCoins: nextWallet.purchasedCoins,
          bonusCoins: nextWallet.bonusCoins,
          updatedAt: serverTimestamp(),
        });

        tx.set(txRef, {
          uid,
          txType: 'bonus_credit',
          amountVc: Math.max(0, Math.round(grant.coinAmount)),
          bonusVc: Math.max(0, Math.round(grant.bonusCoinAmount)),
          amountKes: 0,
          usdAmount: 0,
          reference: grant.reference.slice(0, 120),
          provider: 'admin_demo',
          status: 'completed',
          description: grant.description.slice(0, 200),
          createdAt: serverTimestamp(),
        });

        return nextWallet;
      });

      if (syncedWallet) {
        latestWallet = syncedWallet;
      }
    } catch (error) {
      if (isFirestoreOfflineError(error)) {
        return latestWallet;
      }
      handleFirestoreError(error, OperationType.WRITE, `wallets/${uid}`);
    }
  }

  return latestWallet;
}

