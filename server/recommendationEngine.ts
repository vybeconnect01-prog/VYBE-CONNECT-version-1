import { SQLInputValue } from 'node:sqlite';
import {
  BASELINE_CREATORS,
  BASELINE_SOUNDS,
  BASELINE_VIDEOS,
} from '../src/data/discoveryCatalog';
import {
  AdminDiscoveryAnalytics,
  DiscoverCreatorCard,
  DiscoverCreatorsResponse,
  DiscoveryFeedbackAction,
  DiscoveryFeedbackTargetType,
  DiscoveryPreferencesState,
  MatchCandidate,
  MatchRecommendationItem,
  MusicRecommendationItem,
  RankedFeedRecommendation,
  RecommendationEventType,
  RecommendationSurface,
  UserContentFeedbackRecord,
  WatchHistoryEntry,
} from '../src/types/vybe';
import { getSqlDb, runInSqlTransaction } from './sqlDb';

type SqlRow = Record<string, unknown>;

function asStr(v: unknown, fallback = ''): string {
  return typeof v === 'string' ? v : v == null ? fallback : String(v);
}

function asNum(v: unknown, fallback = 0): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function asBool(v: unknown): boolean {
  return v === true || v === 1 || v === '1';
}

function parseJsonStringArray(raw: unknown): string[] {
  if (typeof raw !== 'string' || !raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) => String(item || '').trim())
      .filter(Boolean)
      .slice(0, 40);
  } catch {
    return [];
  }
}

function formatCompactCount(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return '0';
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(Math.round(n));
}

function normalizeHandle(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  return trimmed.startsWith('@') ? trimmed : `@${trimmed}`;
}

function makeInitials(name: string): string {
  const clean = name.replace(/^@/, '').trim();
  if (!clean) return 'VC';
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return clean.slice(0, 2).toUpperCase();
}

/* ================= SHORT-LIVED TTL RECOMMENDATION CACHE ================= */
interface CacheEntry<T> {
  expiresAt: number;
  value: T;
}

const REC_CACHE_TTL_MS = 15_000;
const recCache = new Map<string, CacheEntry<unknown>>();

export function invalidateUserRecommendationCache(uid?: string) {
  if (!uid) {
    recCache.clear();
    return;
  }
  const prefix = `${uid}::`;
  for (const key of recCache.keys()) {
    if (key.startsWith(prefix) || key.startsWith('anon::')) {
      recCache.delete(key);
    }
  }
}

function getCachedValue<T>(key: string): T | null {
  const entry = recCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    recCache.delete(key);
    return null;
  }
  return entry.value as T;
}

function setCachedValue<T>(key: string, value: T): T {
  if (recCache.size > 500) {
    const firstKey = recCache.keys().next().value;
    if (firstKey) recCache.delete(firstKey);
  }
  recCache.set(key, {
    expiresAt: Date.now() + REC_CACHE_TTL_MS,
    value,
  });
  return value;
}

/* ================= 1. DISCOVERY PREFERENCES ================= */

export function getDiscoveryPreferences(uid: string): DiscoveryPreferencesState {
  const db = getSqlDb();
  const row = db
    .prepare('SELECT * FROM user_discovery_preferences WHERE uid = ? LIMIT 1')
    .get(uid) as SqlRow | undefined;

  if (!row) {
    // Seed initial topics from user_accounts.interests_json if present
    const acct = db
      .prepare('SELECT interests_json, location FROM user_accounts WHERE uid = ? LIMIT 1')
      .get(uid) as SqlRow | undefined;
    const defaultTopics = parseJsonStringArray(acct?.interests_json);
    return {
      uid,
      preferredTopics: defaultTopics,
      preferredGenres: [],
      preferredLanguages: [],
      preferredCity: asStr(acct?.location),
      discoveryEnabled: true,
      watchHistoryPaused: false,
      showInMatch: true,
      matchGoal: 'all',
      locationScope: 'global',
      resetEpoch: 0,
      searchHistory: [],
      updatedAt: new Date().toISOString(),
    };
  }

  const rawGoal = asStr(row.match_goal, 'all');
  const matchGoal =
    rawGoal === 'creators' || rawGoal === 'friends' || rawGoal === 'collab'
      ? rawGoal
      : 'all';
  const rawScope = asStr(row.location_scope, 'global');
  const locationScope =
    rawScope === 'country' || rawScope === 'city' ? rawScope : 'global';

  return {
    uid: asStr(row.uid, uid),
    preferredTopics: parseJsonStringArray(row.preferred_topics_json),
    preferredGenres: parseJsonStringArray(row.preferred_genres_json),
    preferredLanguages: parseJsonStringArray(row.preferred_languages_json),
    preferredCity: asStr(row.preferred_city),
    discoveryEnabled: asBool(row.discovery_enabled),
    watchHistoryPaused: asBool(row.watch_history_paused),
    showInMatch: asBool(row.show_in_match),
    matchGoal,
    locationScope,
    resetEpoch: asNum(row.reset_epoch, 0),
    searchHistory: parseJsonStringArray(row.search_history_json),
    updatedAt: asStr(row.updated_at, new Date().toISOString()),
  };
}

export function updateDiscoveryPreferences(
  uid: string,
  patch: Partial<{
    preferredTopics: string[];
    preferredGenres: string[];
    preferredLanguages: string[];
    preferredCity: string;
    discoveryEnabled: boolean;
    watchHistoryPaused: boolean;
    showInMatch: boolean;
    matchGoal: 'all' | 'creators' | 'friends' | 'collab';
    locationScope: 'global' | 'country' | 'city';
  }>
): DiscoveryPreferencesState {
  const current = getDiscoveryPreferences(uid);
  const sanitizeList = (arr: unknown, fallback: string[]) =>
    Array.isArray(arr)
      ? Array.from(
          new Set(
            arr
              .map((x) => String(x || '').trim().slice(0, 40))
              .filter(Boolean)
          )
        ).slice(0, 20)
      : fallback;

  const next: DiscoveryPreferencesState = {
    uid,
    preferredTopics: sanitizeList(patch.preferredTopics, current.preferredTopics),
    preferredGenres: sanitizeList(patch.preferredGenres, current.preferredGenres),
    preferredLanguages: sanitizeList(patch.preferredLanguages, current.preferredLanguages),
    preferredCity:
      typeof patch.preferredCity === 'string'
        ? patch.preferredCity.trim().slice(0, 80)
        : current.preferredCity,
    discoveryEnabled:
      typeof patch.discoveryEnabled === 'boolean'
        ? patch.discoveryEnabled
        : current.discoveryEnabled,
    watchHistoryPaused:
      typeof patch.watchHistoryPaused === 'boolean'
        ? patch.watchHistoryPaused
        : current.watchHistoryPaused,
    showInMatch:
      typeof patch.showInMatch === 'boolean' ? patch.showInMatch : current.showInMatch,
    matchGoal:
      patch.matchGoal === 'creators' ||
      patch.matchGoal === 'friends' ||
      patch.matchGoal === 'collab' ||
      patch.matchGoal === 'all'
        ? patch.matchGoal
        : current.matchGoal,
    locationScope:
      patch.locationScope === 'country' ||
      patch.locationScope === 'city' ||
      patch.locationScope === 'global'
        ? patch.locationScope
        : current.locationScope,
    resetEpoch: current.resetEpoch,
    searchHistory: current.searchHistory,
    updatedAt: new Date().toISOString(),
  };

  getSqlDb()
    .prepare(
      `INSERT INTO user_discovery_preferences (
        uid, preferred_topics_json, preferred_genres_json, preferred_languages_json,
        preferred_city, discovery_enabled, watch_history_paused, show_in_match,
        match_goal, location_scope, reset_epoch, search_history_json, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(uid) DO UPDATE SET
        preferred_topics_json = excluded.preferred_topics_json,
        preferred_genres_json = excluded.preferred_genres_json,
        preferred_languages_json = excluded.preferred_languages_json,
        preferred_city = excluded.preferred_city,
        discovery_enabled = excluded.discovery_enabled,
        watch_history_paused = excluded.watch_history_paused,
        show_in_match = excluded.show_in_match,
        match_goal = excluded.match_goal,
        location_scope = excluded.location_scope,
        updated_at = excluded.updated_at`
    )
    .run(
      uid,
      JSON.stringify(next.preferredTopics),
      JSON.stringify(next.preferredGenres),
      JSON.stringify(next.preferredLanguages),
      next.preferredCity,
      next.discoveryEnabled ? 1 : 0,
      next.watchHistoryPaused ? 1 : 0,
      next.showInMatch ? 1 : 0,
      next.matchGoal,
      next.locationScope,
      next.resetEpoch,
      JSON.stringify(next.searchHistory),
      next.updatedAt
    );

  invalidateUserRecommendationCache(uid);
  return next;
}

export function recordUserSearchQuery(uid: string, rawQuery: string): string[] {
  const clean = rawQuery.trim().slice(0, 60);
  if (clean.length < 2) return getDiscoveryPreferences(uid).searchHistory;

  const current = getDiscoveryPreferences(uid);
  if (!current.discoveryEnabled) return current.searchHistory;

  const updated = [
    clean,
    ...current.searchHistory.filter((q) => q.toLowerCase() !== clean.toLowerCase()),
  ].slice(0, 20);
  const nowIso = new Date().toISOString();

  getSqlDb()
    .prepare(
      `INSERT INTO user_discovery_preferences (
        uid, preferred_topics_json, preferred_genres_json, preferred_languages_json,
        preferred_city, discovery_enabled, watch_history_paused, show_in_match,
        match_goal, location_scope, reset_epoch, search_history_json, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(uid) DO UPDATE SET
        search_history_json = excluded.search_history_json,
        updated_at = excluded.updated_at`
    )
    .run(
      uid,
      JSON.stringify(current.preferredTopics),
      JSON.stringify(current.preferredGenres),
      JSON.stringify(current.preferredLanguages),
      current.preferredCity,
      current.discoveryEnabled ? 1 : 0,
      current.watchHistoryPaused ? 1 : 0,
      current.showInMatch ? 1 : 0,
      current.matchGoal,
      current.locationScope,
      current.resetEpoch,
      JSON.stringify(updated),
      nowIso
    );

  invalidateUserRecommendationCache(uid);
  return updated;
}

export function resetUserRecommendations(uid: string): DiscoveryPreferencesState {
  const updated = runInSqlTransaction(() => {
    const db = getSqlDb();
    const current = getDiscoveryPreferences(uid);
    const nextEpoch = current.resetEpoch + 1;
    const nowIso = new Date().toISOString();

    // Preserve explicit safety blocks, clear discovery dismissals (not_interested, hide_creator, skip)
    db.prepare(
      `DELETE FROM user_content_feedback
       WHERE uid = ? AND action IN ('not_interested', 'hide_creator', 'skip')`
    ).run(uid);

    db.prepare(
      `INSERT INTO user_discovery_preferences (
        uid, preferred_topics_json, preferred_genres_json, preferred_languages_json,
        preferred_city, discovery_enabled, watch_history_paused, show_in_match,
        match_goal, location_scope, reset_epoch, search_history_json, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '[]', ?)
      ON CONFLICT(uid) DO UPDATE SET
        reset_epoch = excluded.reset_epoch,
        search_history_json = '[]',
        updated_at = excluded.updated_at`
    ).run(
      uid,
      JSON.stringify(current.preferredTopics),
      JSON.stringify(current.preferredGenres),
      JSON.stringify(current.preferredLanguages),
      current.preferredCity,
      current.discoveryEnabled ? 1 : 0,
      current.watchHistoryPaused ? 1 : 0,
      current.showInMatch ? 1 : 0,
      current.matchGoal,
      current.locationScope,
      nextEpoch,
      nowIso
    );

    return getDiscoveryPreferences(uid);
  });

  invalidateUserRecommendationCache(uid);
  return updated;
}

/* ================= 2. WATCH HISTORY SYSTEM (STRICTLY PRIVATE) ================= */

function rowToWatchHistoryEntry(row: SqlRow): WatchHistoryEntry {
  return {
    id: asStr(row.id),
    uid: asStr(row.uid),
    postId: asStr(row.post_id),
    creatorUid: asStr(row.creator_uid),
    creatorHandle: asStr(row.creator_handle),
    creatorName: asStr(row.creator_name),
    caption: asStr(row.caption),
    category: asStr(row.category, 'Creators'),
    sound: asStr(row.sound) || undefined,
    soundId: asStr(row.sound_id) || undefined,
    mediaUrl: asStr(row.media_url) || undefined,
    posterUrl: asStr(row.poster_url) || undefined,
    mediaType:
      row.media_type === 'video' || row.media_type === 'image'
        ? row.media_type
        : undefined,
    durationSec: asNum(row.duration_sec, 0),
    completed: asBool(row.completed),
    watchedAt: asStr(row.watched_at),
  };
}

export function recordWatchHistoryEntry(
  uid: string,
  input: {
    postId: string;
    creatorUid?: string;
    creatorHandle?: string;
    creatorName?: string;
    caption?: string;
    category?: string;
    sound?: string;
    soundId?: string;
    mediaUrl?: string;
    posterUrl?: string;
    mediaType?: 'image' | 'video';
    durationSec?: number;
    completed?: boolean;
  }
): { paused: boolean; entry: WatchHistoryEntry | null } {
  const prefs = getDiscoveryPreferences(uid);
  if (prefs.watchHistoryPaused) {
    return { paused: true, entry: null };
  }

  const db = getSqlDb();
  const cleanPostId = input.postId.trim().slice(0, 80);
  if (!cleanPostId) {
    return { paused: false, entry: null };
  }

  // Enrich from social_posts or baseline if available
  const postRow = db
    .prepare('SELECT * FROM social_posts WHERE id = ? LIMIT 1')
    .get(cleanPostId) as SqlRow | undefined;
  const baseline = BASELINE_VIDEOS.find((v) => v.id === cleanPostId);

  const creatorUid =
    (input.creatorUid || asStr(postRow?.author_uid) || baseline?.authorUid || '').slice(0, 128);
  const creatorHandle = normalizeHandle(
    input.creatorHandle || asStr(postRow?.author_handle) || baseline?.handle || '@creator'
  ).slice(0, 50);
  const creatorName = (
    input.creatorName ||
    asStr(postRow?.author_name) ||
    baseline?.authorName ||
    creatorHandle.replace(/^@/, '')
  ).slice(0, 60);
  const caption = (
    input.caption ||
    asStr(postRow?.caption) ||
    baseline?.caption ||
    'Watched Vybe'
  ).slice(0, 300);
  const category = (
    input.category ||
    asStr(postRow?.category) ||
    baseline?.category ||
    'Creators'
  ).slice(0, 40);
  const sound = (
    input.sound ||
    asStr(postRow?.sound) ||
    baseline?.sound ||
    ''
  ).slice(0, 120);
  const soundId = (
    input.soundId ||
    asStr(postRow?.sound_id) ||
    baseline?.soundId ||
    ''
  ).slice(0, 64);
  const mediaUrl = (input.mediaUrl || asStr(postRow?.media_url) || '').slice(0, 500) || null;
  const posterUrl = (input.posterUrl || asStr(postRow?.poster_url) || '').slice(0, 500) || null;
  const rawMediaType = input.mediaType || asStr(postRow?.media_type);
  const mediaType =
    rawMediaType === 'video' || rawMediaType === 'image' ? rawMediaType : null;

  const addedSec = Math.max(
    1,
    Math.min(3600, Number.isFinite(Number(input.durationSec)) ? Number(input.durationSec) : 5)
  );
  const completedFlag = input.completed ? 1 : 0;
  const nowIso = new Date().toISOString();
  const entryId = `wh_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

  db.prepare(
    `INSERT INTO watch_history (
      id, uid, post_id, creator_uid, creator_handle, creator_name, caption, category,
      sound, sound_id, media_url, poster_url, media_type, duration_sec, completed, watched_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(uid, post_id) DO UPDATE SET
      creator_uid = CASE WHEN excluded.creator_uid != '' THEN excluded.creator_uid ELSE watch_history.creator_uid END,
      creator_handle = CASE WHEN excluded.creator_handle != '' THEN excluded.creator_handle ELSE watch_history.creator_handle END,
      creator_name = CASE WHEN excluded.creator_name != '' THEN excluded.creator_name ELSE watch_history.creator_name END,
      caption = CASE WHEN excluded.caption != '' THEN excluded.caption ELSE watch_history.caption END,
      category = CASE WHEN excluded.category != '' THEN excluded.category ELSE watch_history.category END,
      sound = COALESCE(NULLIF(excluded.sound, ''), watch_history.sound),
      sound_id = COALESCE(NULLIF(excluded.sound_id, ''), watch_history.sound_id),
      media_url = COALESCE(excluded.media_url, watch_history.media_url),
      poster_url = COALESCE(excluded.poster_url, watch_history.poster_url),
      media_type = COALESCE(excluded.media_type, watch_history.media_type),
      duration_sec = MIN(7200, watch_history.duration_sec + excluded.duration_sec),
      completed = MAX(watch_history.completed, excluded.completed),
      watched_at = excluded.watched_at`
  ).run(
    entryId,
    uid,
    cleanPostId,
    creatorUid,
    creatorHandle,
    creatorName,
    caption,
    category,
    sound,
    soundId || null,
    mediaUrl,
    posterUrl,
    mediaType,
    addedSec,
    completedFlag,
    nowIso
  );

  if (completedFlag === 1) {
    recordRecommendationEvent({
      uid,
      surface: 'foryou',
      itemType: 'video',
      itemId: cleanPostId,
      eventType: 'watch_complete',
      category,
    });
  }

  const saved = db
    .prepare('SELECT * FROM watch_history WHERE uid = ? AND post_id = ? LIMIT 1')
    .get(uid, cleanPostId) as SqlRow | undefined;

  invalidateUserRecommendationCache(uid);
  return {
    paused: false,
    entry: saved ? rowToWatchHistoryEntry(saved) : null,
  };
}

export function listWatchHistory(
  uid: string,
  limit = 40,
  offset = 0
): {
  entries: WatchHistoryEntry[];
  total: number;
  hasMore: boolean;
  paused: boolean;
} {
  const db = getSqlDb();
  const safeLimit = Math.max(1, Math.min(100, Math.floor(limit)));
  const safeOffset = Math.max(0, Math.floor(offset));
  const prefs = getDiscoveryPreferences(uid);

  const countRow = db
    .prepare('SELECT COUNT(*) AS cnt FROM watch_history WHERE uid = ?')
    .get(uid) as SqlRow | undefined;
  const total = asNum(countRow?.cnt, 0);

  const rows = db
    .prepare(
      `SELECT * FROM watch_history
       WHERE uid = ?
       ORDER BY watched_at DESC
       LIMIT ? OFFSET ?`
    )
    .all(uid, safeLimit, safeOffset) as SqlRow[];

  return {
    entries: rows.map(rowToWatchHistoryEntry),
    total,
    hasMore: safeOffset + rows.length < total,
    paused: prefs.watchHistoryPaused,
  };
}

export function deleteWatchHistoryEntry(uid: string, entryId: string): boolean {
  const res = getSqlDb()
    .prepare('DELETE FROM watch_history WHERE id = ? AND uid = ?')
    .run(entryId, uid);
  invalidateUserRecommendationCache(uid);
  return Number(res.changes ?? 0) > 0;
}

export function clearWatchHistory(uid: string): number {
  const res = getSqlDb()
    .prepare('DELETE FROM watch_history WHERE uid = ?')
    .run(uid);
  invalidateUserRecommendationCache(uid);
  return Number(res.changes ?? 0);
}

/* ================= 3. USER CONTENT FEEDBACK & BLOCKS ================= */

function rowToFeedback(row: SqlRow): UserContentFeedbackRecord {
  return {
    id: asStr(row.id),
    uid: asStr(row.uid),
    targetType: asStr(row.target_type) as DiscoveryFeedbackTargetType,
    targetId: asStr(row.target_id),
    targetHandle: asStr(row.target_handle),
    action: asStr(row.action) as DiscoveryFeedbackAction,
    reason: asStr(row.reason) || undefined,
    createdAt: asStr(row.created_at),
  };
}

export function submitContentFeedback(
  uid: string,
  input: {
    targetType: DiscoveryFeedbackTargetType;
    targetId: string;
    targetHandle?: string;
    action: DiscoveryFeedbackAction;
    reason?: string;
    category?: string;
    surface?: RecommendationSurface;
  }
): UserContentFeedbackRecord {
  const db = getSqlDb();
  const targetId = input.targetId.trim().slice(0, 128);
  const targetHandle = input.targetHandle
    ? normalizeHandle(input.targetHandle).slice(0, 60)
    : targetId.startsWith('@')
    ? targetId.slice(0, 60)
    : '';
  const id = `fb_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const nowIso = new Date().toISOString();

  db.prepare(
    `INSERT INTO user_content_feedback (
      id, uid, target_type, target_id, target_handle, action, reason, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(uid, target_type, target_id, action) DO UPDATE SET
      target_handle = CASE WHEN excluded.target_handle != '' THEN excluded.target_handle ELSE user_content_feedback.target_handle END,
      reason = excluded.reason,
      created_at = excluded.created_at`
  ).run(
    id,
    uid,
    input.targetType,
    targetId,
    targetHandle,
    input.action,
    (input.reason || '').trim().slice(0, 200),
    nowIso
  );

  // If blocking an account, also mark existing friendship or match status clean by removing follow
  if (input.action === 'block' && targetHandle) {
    db.prepare('DELETE FROM follows WHERE follower_uid = ? AND lower(target_handle) = ?').run(
      uid,
      targetHandle.toLowerCase()
    );
  }

  // Record feedback event for recommendation analytics
  if (
    input.action === 'not_interested' ||
    input.action === 'hide_creator' ||
    input.action === 'skip'
  ) {
    recordRecommendationEvent({
      uid,
      surface:
        input.surface ||
        (input.targetType === 'match'
          ? 'match'
          : input.targetType === 'sound'
          ? 'music'
          : input.targetType === 'creator'
          ? 'discover_creators'
          : 'foryou'),
      itemType:
        input.targetType === 'topic' ? 'video' : input.targetType,
      itemId: targetId,
      eventType: input.action,
      category: input.category || '',
    });
  }

  const saved = db
    .prepare(
      `SELECT * FROM user_content_feedback
       WHERE uid = ? AND target_type = ? AND target_id = ? AND action = ? LIMIT 1`
    )
    .get(uid, input.targetType, targetId, input.action) as SqlRow | undefined;

  invalidateUserRecommendationCache(uid);
  return saved ? rowToFeedback(saved) : {
    id,
    uid,
    targetType: input.targetType,
    targetId,
    targetHandle,
    action: input.action,
    reason: input.reason,
    createdAt: nowIso,
  };
}

export function removeContentFeedback(
  uid: string,
  params: { id?: string; targetId?: string; targetHandle?: string; action?: DiscoveryFeedbackAction }
): number {
  const db = getSqlDb();
  let changes = 0;
  if (params.id) {
    const r = db
      .prepare('DELETE FROM user_content_feedback WHERE id = ? AND uid = ?')
      .run(params.id, uid);
    changes += Number(r.changes ?? 0);
  } else if (params.targetHandle && params.action) {
    const norm = normalizeHandle(params.targetHandle).toLowerCase();
    const r = db
      .prepare(
        `DELETE FROM user_content_feedback
         WHERE uid = ? AND action = ? AND (lower(target_handle) = ? OR lower(target_id) = ?)`
      )
      .run(uid, params.action, norm, norm);
    changes += Number(r.changes ?? 0);
  } else if (params.targetId && params.action) {
    const r = db
      .prepare(
        'DELETE FROM user_content_feedback WHERE uid = ? AND target_id = ? AND action = ?'
      )
      .run(uid, params.targetId, params.action);
    changes += Number(r.changes ?? 0);
  }
  invalidateUserRecommendationCache(uid);
  return changes;
}

export function listUserFeedback(
  uid: string,
  action?: DiscoveryFeedbackAction
): UserContentFeedbackRecord[] {
  const db = getSqlDb();
  const rows = action
    ? (db
        .prepare(
          `SELECT * FROM user_content_feedback
           WHERE uid = ? AND action = ?
           ORDER BY created_at DESC LIMIT 200`
        )
        .all(uid, action) as SqlRow[])
    : (db
        .prepare(
          `SELECT * FROM user_content_feedback
           WHERE uid = ?
           ORDER BY created_at DESC LIMIT 200`
        )
        .all(uid) as SqlRow[]);
  return rows.map(rowToFeedback);
}

export function getUserSignalExclusions(uid?: string) {
  const blockedIds = new Set<string>();
  const blockedHandles = new Set<string>();
  const hiddenHandles = new Set<string>();
  const hiddenCreatorIds = new Set<string>();
  const notInterestedVideoIds = new Set<string>();
  const notInterestedSoundIds = new Set<string>();
  const notInterestedCategories = new Map<string, number>();
  const skippedMatchKeys = new Set<string>();

  if (!uid) {
    return {
      blockedIds,
      blockedHandles,
      hiddenHandles,
      hiddenCreatorIds,
      notInterestedVideoIds,
      notInterestedSoundIds,
      notInterestedCategories,
      skippedMatchKeys,
    };
  }

  const rows = getSqlDb()
    .prepare('SELECT * FROM user_content_feedback WHERE uid = ? ORDER BY created_at DESC')
    .all(uid) as SqlRow[];

  for (const r of rows) {
    const action = asStr(r.action) as DiscoveryFeedbackAction;
    const tType = asStr(r.target_type) as DiscoveryFeedbackTargetType;
    const tId = asStr(r.target_id).trim();
    const tHandle = asStr(r.target_handle).trim().toLowerCase();

    if (action === 'block') {
      if (tId) blockedIds.add(tId.toLowerCase());
      if (tHandle) blockedHandles.add(tHandle);
      if (tId.startsWith('@')) blockedHandles.add(tId.toLowerCase());
    } else if (action === 'hide_creator') {
      if (tId) hiddenCreatorIds.add(tId.toLowerCase());
      if (tHandle) hiddenHandles.add(tHandle);
      if (tId.startsWith('@')) hiddenHandles.add(tId.toLowerCase());
    } else if (action === 'not_interested') {
      if (tType === 'video' && tId) notInterestedVideoIds.add(tId);
      if (tType === 'sound' && tId) notInterestedSoundIds.add(tId);
      if (tType === 'creator' && tHandle) hiddenHandles.add(tHandle);
      const reasonCat = asStr(r.reason).trim().toLowerCase();
      if (reasonCat) {
        notInterestedCategories.set(reasonCat, (notInterestedCategories.get(reasonCat) ?? 0) + 1);
      }
    } else if (action === 'skip') {
      if (tId) skippedMatchKeys.add(tId.toLowerCase());
      if (tHandle) skippedMatchKeys.add(tHandle);
    }
  }

  return {
    blockedIds,
    blockedHandles,
    hiddenHandles,
    hiddenCreatorIds,
    notInterestedVideoIds,
    notInterestedSoundIds,
    notInterestedCategories,
    skippedMatchKeys,
  };
}

function getFollowedHandleSet(uid?: string, extraHandles?: string[]): Set<string> {
  const set = new Set<string>();
  if (Array.isArray(extraHandles)) {
    for (const h of extraHandles) {
      const clean = normalizeHandle(String(h || '')).toLowerCase();
      if (clean) set.add(clean);
    }
  }
  if (uid) {
    const rows = getSqlDb()
      .prepare('SELECT target_handle FROM follows WHERE follower_uid = ?')
      .all(uid) as SqlRow[];
    for (const r of rows) {
      const clean = normalizeHandle(asStr(r.target_handle)).toLowerCase();
      if (clean) set.add(clean);
    }
  }
  return set;
}

/* ================= 4. INTELLIGENT FOR YOU FEED ENGINE ================= */

export interface FeedVideoInput {
  id: string;
  authorUid?: string;
  handle?: string;
  authorName?: string;
  category?: string;
  hashtags?: string[];
  sound?: string;
  soundId?: string;
  caption?: string;
  watchTimeScore?: number;
  watchTimeMinutes?: number;
  likes?: number;
  shares?: number;
  commentsCount?: number;
  saves?: number;
  reposts?: number;
  views?: number;
  liked?: boolean;
  saved?: boolean;
  reposted?: boolean;
  followed?: boolean;
  isPrivate?: boolean;
  publishedAt?: string;
}

export function rankForYouFeed(params: {
  uid?: string;
  userInterests?: string[];
  followedHandles?: string[];
  blockedHandles?: string[];
  searchHistory?: string[];
  videos?: FeedVideoInput[];
  offset?: number;
  limit?: number;
}): {
  weights: Record<string, number>;
  discoveryEnabled: boolean;
  total: number;
  offset: number;
  limit: number;
  hasMore: boolean;
  nextOffset: number | null;
  ranked: RankedFeedRecommendation[];
} {
  const uid = params.uid;
  const prefs = uid ? getDiscoveryPreferences(uid) : null;
  const safeOffset = Math.max(0, Math.floor(params.offset ?? 0));
  const safeLimit = Math.max(1, Math.min(100, Math.floor(params.limit ?? 20)));

  const incomingVideos = Array.isArray(params.videos) ? params.videos : [];
  const cacheSignature =
    uid && incomingVideos.length === 0
      ? `${uid}::foryou::${safeOffset}::${safeLimit}::e${prefs?.resetEpoch ?? 0}`
      : null;
  if (cacheSignature) {
    const cached = getCachedValue<ReturnType<typeof rankForYouFeed>>(cacheSignature);
    if (cached) return cached;
  }

  const db = getSqlDb();
  const exclusions = getUserSignalExclusions(uid);
  if (Array.isArray(params.blockedHandles)) {
    for (const h of params.blockedHandles) {
      const clean = normalizeHandle(String(h || '')).toLowerCase();
      if (clean) exclusions.blockedHandles.add(clean);
    }
  }

  const followedSet = getFollowedHandleSet(uid, params.followedHandles);

  // Build candidate map from SQLite social_posts + BASELINE_VIDEOS + incomingVideos
  const candidateMap = new Map<string, FeedVideoInput>();
  for (const bv of BASELINE_VIDEOS) {
    candidateMap.set(bv.id, {
      id: bv.id,
      authorUid: bv.authorUid,
      handle: bv.handle,
      authorName: bv.authorName,
      category: bv.category,
      hashtags: bv.hashtags,
      sound: bv.sound,
      soundId: bv.soundId,
      caption: bv.caption,
      watchTimeScore: bv.watchTimeScore,
      likes: bv.likes,
      shares: bv.shares,
      commentsCount: bv.commentsCount,
      saves: bv.saves,
      reposts: bv.reposts,
      views: bv.views,
    });
  }

  const sqlPostRows = db
    .prepare(
      `SELECT p.*, (SELECT COUNT(*) FROM post_comments c WHERE c.post_id = p.id) AS comments_cnt
       FROM social_posts p
       WHERE p.is_private = 0 OR p.author_uid = ?
       ORDER BY p.created_at DESC LIMIT 400`
    )
    .all(uid || '') as SqlRow[];

  for (const row of sqlPostRows) {
    const id = asStr(row.id);
    candidateMap.set(id, {
      id,
      authorUid: asStr(row.author_uid),
      handle: asStr(row.author_handle),
      authorName: asStr(row.author_name),
      category: asStr(row.category, 'Creators'),
      hashtags: parseJsonStringArray(row.hashtags_json),
      sound: asStr(row.sound),
      soundId: asStr(row.sound_id) || undefined,
      caption: asStr(row.caption),
      watchTimeScore: 86,
      likes: asNum(row.likes, 0),
      shares: 0,
      commentsCount: asNum(row.comments_cnt, 0),
      saves: 0,
      reposts: asNum(row.reposts, 0),
      views: asNum(row.views, 0),
      isPrivate: asBool(row.is_private),
      publishedAt: asStr(row.created_at),
    });
  }

  for (const v of incomingVideos) {
    if (!v || !v.id) continue;
    const prev = candidateMap.get(v.id);
    candidateMap.set(v.id, { ...prev, ...v });
  }

  // Gather user behavioral taste maps (only when discoveryEnabled)
  const discoveryEnabled = prefs ? prefs.discoveryEnabled : true;
  const userInterests = Array.from(
    new Set([
      ...(Array.isArray(params.userInterests) ? params.userInterests : []),
      ...(prefs?.preferredTopics ?? []),
    ].map((x) => String(x || '').trim().toLowerCase()).filter(Boolean))
  );
  const preferredGenres = new Set(
    (prefs?.preferredGenres ?? []).map((g) => g.toLowerCase())
  );
  const searchTerms = Array.from(
    new Set([
      ...(Array.isArray(params.searchHistory) ? params.searchHistory : []),
      ...(prefs?.searchHistory ?? []),
    ].map((x) => String(x || '').trim().toLowerCase()).filter((x) => x.length >= 2))
  ).slice(0, 20);

  // User watch history affinities
  const watchedStatsByPost = new Map<string, { durationSec: number; completed: boolean; watchedAt: string }>();
  const categoryAffinity = new Map<string, number>();
  const creatorAffinity = new Map<string, number>();
  const soundAffinity = new Map<string, number>();

  if (uid && discoveryEnabled) {
    const whRows = db
      .prepare('SELECT post_id, creator_handle, category, sound, sound_id, duration_sec, completed, watched_at FROM watch_history WHERE uid = ? ORDER BY watched_at DESC LIMIT 120')
      .all(uid) as SqlRow[];
    for (const r of whRows) {
      const pid = asStr(r.post_id);
      const dur = asNum(r.duration_sec, 0);
      const completed = asBool(r.completed);
      watchedStatsByPost.set(pid, { durationSec: dur, completed, watchedAt: asStr(r.watched_at) });

      const weight = (completed ? 2.2 : 1) + Math.min(3, dur / 15);
      const cat = asStr(r.category).toLowerCase();
      if (cat) categoryAffinity.set(cat, (categoryAffinity.get(cat) ?? 0) + weight);

      const cHandle = normalizeHandle(asStr(r.creator_handle)).toLowerCase();
      if (cHandle) creatorAffinity.set(cHandle, (creatorAffinity.get(cHandle) ?? 0) + weight);

      const sId = asStr(r.sound_id);
      if (sId) soundAffinity.set(sId, (soundAffinity.get(sId) ?? 0) + weight);
      const sLabel = asStr(r.sound).toLowerCase();
      if (sLabel) soundAffinity.set(sLabel, (soundAffinity.get(sLabel) ?? 0) + weight);
    }

    // Saved & played music affinities
    const savedSoundRows = db
      .prepare(
        `SELECT s.id, s.genre, s.uploader_handle FROM sound_saves sv
         JOIN platform_sounds s ON s.id = sv.sound_id
         WHERE sv.uid = ? LIMIT 60`
      )
      .all(uid) as SqlRow[];
    for (const sr of savedSoundRows) {
      const sid = asStr(sr.id);
      soundAffinity.set(sid, (soundAffinity.get(sid) ?? 0) + 3);
      const genre = asStr(sr.genre).toLowerCase();
      if (genre) preferredGenres.add(genre);
      const uh = normalizeHandle(asStr(sr.uploader_handle)).toLowerCase();
      if (uh) creatorAffinity.set(uh, (creatorAffinity.get(uh) ?? 0) + 1.5);
    }
  }

  // Also absorb client-provided liked/saved/reposted signals for categories/hashtags
  const likedTagWeights = new Map<string, number>();
  if (discoveryEnabled) {
    for (const v of candidateMap.values()) {
      if (v.liked || v.saved || v.reposted) {
        const boost = (v.liked ? 1.5 : 0) + (v.saved ? 2 : 0) + (v.reposted ? 2 : 0);
        const cat = String(v.category || '').toLowerCase();
        if (cat) categoryAffinity.set(cat, (categoryAffinity.get(cat) ?? 0) + boost);
        for (const h of v.hashtags ?? []) {
          const hl = String(h).toLowerCase();
          likedTagWeights.set(hl, (likedTagWeights.get(hl) ?? 0) + boost);
        }
      }
    }
  }

  // Sound metadata map for matching music genres & creators
  const soundMetaMap = new Map<string, { genre: string; uploaderHandle: string }>();
  for (const bs of BASELINE_SOUNDS) {
    soundMetaMap.set(bs.id, { genre: bs.genre.toLowerCase(), uploaderHandle: bs.uploaderHandle.toLowerCase() });
  }
  const sqlSounds = db
    .prepare("SELECT id, genre, uploader_handle FROM platform_sounds WHERE moderation_status != 'removed'")
    .all() as SqlRow[];
  for (const s of sqlSounds) {
    soundMetaMap.set(asStr(s.id), {
      genre: asStr(s.genre).toLowerCase(),
      uploaderHandle: normalizeHandle(asStr(s.uploader_handle)).toLowerCase(),
    });
  }

  // Filter & score
  const scored: RankedFeedRecommendation[] = [];

  for (const v of candidateMap.values()) {
    if (v.isPrivate && v.authorUid !== uid) continue;

    const handleNorm = normalizeHandle(v.handle || '').toLowerCase();
    const authorUidLower = (v.authorUid || '').toLowerCase();

    if (
      (authorUidLower && exclusions.blockedIds.has(authorUidLower)) ||
      (handleNorm && exclusions.blockedHandles.has(handleNorm)) ||
      (authorUidLower && exclusions.hiddenCreatorIds.has(authorUidLower)) ||
      (handleNorm && exclusions.hiddenHandles.has(handleNorm)) ||
      exclusions.notInterestedVideoIds.has(v.id)
    ) {
      continue;
    }

    if (!discoveryEnabled) {
      // Respect user turning off personalized discovery: rank neutrally by recency + organic engagement
      const likes = Math.min(100, Math.log10(Math.max(1, Number(v.likes ?? 1))) * 22);
      const shares = Math.min(100, Math.log10(Math.max(1, Number(v.shares ?? 1))) * 26);
      const score = Math.round((likes * 0.5 + shares * 0.5) * 100) / 100;
      scored.push({
        id: v.id,
        score,
        interestMatch: false,
        reason: 'Popular on VYBE CONNECT',
        creatorHandle: v.handle || '@creator',
      });
      continue;
    }

    const wh = watchedStatsByPost.get(v.id);
    const watchBonusFromMins = Math.min(18, Number(v.watchTimeMinutes ?? 0) * 1.5);
    const watchScore = Math.min(100, Number(v.watchTimeScore ?? 78) + watchBonusFromMins);

    const likes = Math.min(100, Math.log10(Math.max(1, Number(v.likes ?? 1))) * 22);
    const shares = Math.min(100, Math.log10(Math.max(1, Number(v.shares ?? 1))) * 26);
    const comments = Math.min(100, Math.log10(Math.max(1, Number(v.commentsCount ?? 1))) * 28);
    const saves = Math.min(100, Math.log10(Math.max(1, Number(v.saves ?? 1))) * 28);
    const reposts = Math.min(100, Math.log10(Math.max(1, Number(v.reposts ?? 1))) * 24);

    const categoryLower = String(v.category ?? '').toLowerCase();
    const interestMatch =
      categoryLower.length > 0 &&
      userInterests.some((interest) => categoryLower.includes(interest) || interest.includes(categoryLower));
    const affinityBoost = interestMatch ? 12 : 0;

    // Behavioral affinities
    const catAffBoost = Math.min(16, (categoryAffinity.get(categoryLower) ?? 0) * 2.5);
    const creatorAffBoost = Math.min(14, (creatorAffinity.get(handleNorm) ?? 0) * 2.2);
    const isFollowedCreator = Boolean(v.followed || (handleNorm && followedSet.has(handleNorm)));
    const followBoost = isFollowedCreator ? 10 : 0;

    // New creator discovery boost (introduce fresh unfollowed creators matching user interests)
    const discoveryNoveltyBoost = !isFollowedCreator && (interestMatch || catAffBoost > 2) ? 6.5 : 0;

    // Sound / music creator affinity
    const sMeta = v.soundId ? soundMetaMap.get(v.soundId) : undefined;
    const isMusicCreatorFollowed = Boolean(sMeta?.uploaderHandle && followedSet.has(sMeta.uploaderHandle));
    const genreMatch = Boolean(sMeta?.genre && (preferredGenres.has(sMeta.genre) || userInterests.includes(sMeta.genre)));
    const soundHistBoost = Math.min(
      12,
      ((v.soundId ? soundAffinity.get(v.soundId) : 0) ?? 0) * 2 +
        (v.sound ? (soundAffinity.get(v.sound.toLowerCase()) ?? 0) * 1.5 : 0)
    );
    const musicBoost = (isMusicCreatorFollowed ? 7 : 0) + (genreMatch ? 8 : 0) + soundHistBoost;

    // Hashtags & Search history signals
    const hashtagsLower = (v.hashtags ?? []).map((h) => String(h).toLowerCase());
    const hashtagAffinityBoost = hashtagsLower.reduce(
      (sum, tag) => sum + Math.min(5, (likedTagWeights.get(tag) ?? 0) * 1.5),
      0
    );
    const searchBag = `${v.caption || ''} ${v.category || ''} ${v.handle || ''} ${v.sound || ''} ${hashtagsLower.join(' ')}`.toLowerCase();
    const searchMatch = searchTerms.some((term) => searchBag.includes(term));
    const searchBoost = searchMatch ? 11 : 0;

    // Topic negative penalty if user flagged similar category Not Interested
    const topicPenalty = Math.min(18, (exclusions.notInterestedCategories.get(categoryLower) ?? 0) * 8);

    // Avoid repeatedly showing already-completed/watched videos at the very top
    const alreadyWatchedCooldown = wh?.completed ? 24 : wh ? 10 : 0;

    const score =
      watchScore * 0.30 +
      likes * 0.16 +
      shares * 0.16 +
      comments * 0.12 +
      saves * 0.08 +
      reposts * 0.06 +
      affinityBoost +
      catAffBoost +
      creatorAffBoost +
      followBoost +
      discoveryNoveltyBoost +
      musicBoost +
      Math.min(10, hashtagAffinityBoost) +
      searchBoost -
      topicPenalty -
      alreadyWatchedCooldown;

    let reason = 'Trending on VYBE CONNECT';
    if (searchMatch) {
      reason = 'Based on your recent searches';
    } else if (musicBoost >= 10) {
      reason = 'Matches your music taste';
    } else if (interestMatch) {
      reason = `Matches your ${v.category || 'selected'} interest`;
    } else if (isFollowedCreator) {
      reason = `From ${v.handle} you follow`;
    } else if (discoveryNoveltyBoost > 0) {
      reason = `New creator in ${v.category || 'your topics'}`;
    } else if (watchScore >= 90) {
      reason = `High ${Math.round(watchScore)}% watch retention`;
    }

    scored.push({
      id: v.id,
      score: Math.round(score * 100) / 100,
      interestMatch,
      reason,
      creatorHandle: v.handle || '@creator',
    });
  }

  scored.sort((a, b) => b.score - a.score);

  // Creator diversity interleaving pass: avoid back-to-back same-creator domination
  const diversified: RankedFeedRecommendation[] = [];
  const pool = [...scored];
  const creatorWindowCounts = new Map<string, number>();

  while (pool.length > 0) {
    const prevHandle = diversified.length > 0 ? diversified[diversified.length - 1].creatorHandle.toLowerCase() : '';
    let pickIdx = pool.findIndex((item) => {
      const h = item.creatorHandle.toLowerCase();
      const countInTop = diversified.length < 10 ? (creatorWindowCounts.get(h) ?? 0) : 0;
      return h !== prevHandle && countInTop < 2;
    });
    if (pickIdx === -1) {
      pickIdx = pool.findIndex((item) => item.creatorHandle.toLowerCase() !== prevHandle);
    }
    if (pickIdx === -1) pickIdx = 0;

    const [picked] = pool.splice(pickIdx, 1);
    diversified.push(picked);
    const hk = picked.creatorHandle.toLowerCase();
    creatorWindowCounts.set(hk, (creatorWindowCounts.get(hk) ?? 0) + 1);
  }

  const page = diversified.slice(safeOffset, safeOffset + safeLimit);
  const result = {
    weights: {
      watchTime: 0.3,
      likes: 0.16,
      shares: 0.16,
      comments: 0.12,
      saves: 0.08,
      reposts: 0.06,
      interestAffinity: 12,
      searchAffinity: 11,
      musicAffinity: 10,
      creatorDiversityCap: 2,
    },
    discoveryEnabled,
    total: diversified.length,
    offset: safeOffset,
    limit: safeLimit,
    hasMore: safeOffset + page.length < diversified.length,
    nextOffset: safeOffset + page.length < diversified.length ? safeOffset + page.length : null,
    ranked: page,
  };

  if (cacheSignature) {
    setCachedValue(cacheSignature, result);
  }
  return result;
}

/* ================= 5. DISCOVER CREATORS ENGINE ================= */

export function getDiscoverCreators(params: {
  uid?: string;
  userHandle?: string;
  userInterests?: string[];
  followedHandles?: string[];
  blockedHandles?: string[];
  query?: string;
  limit?: number;
}): DiscoverCreatorsResponse {
  const uid = params.uid;
  const prefs = uid ? getDiscoveryPreferences(uid) : null;
  const q = (params.query || '').trim().toLowerCase();
  const safeLimit = Math.max(4, Math.min(30, Math.floor(params.limit ?? 12)));

  const cacheSignature =
    uid && !q
      ? `${uid}::creators::${safeLimit}::e${prefs?.resetEpoch ?? 0}`
      : null;
  if (cacheSignature) {
    const cached = getCachedValue<DiscoverCreatorsResponse>(cacheSignature);
    if (cached) return cached;
  }

  const db = getSqlDb();
  const exclusions = getUserSignalExclusions(uid);
  if (Array.isArray(params.blockedHandles)) {
    for (const h of params.blockedHandles) {
      const clean = normalizeHandle(String(h || '')).toLowerCase();
      if (clean) exclusions.blockedHandles.add(clean);
    }
  }
  const selfHandleLower = params.userHandle ? normalizeHandle(params.userHandle).toLowerCase() : '';
  const followedSet = getFollowedHandleSet(uid, params.followedHandles);
  const userInterests = Array.from(
    new Set([
      ...(Array.isArray(params.userInterests) ? params.userInterests : []),
      ...(prefs?.preferredTopics ?? []),
    ].map((x) => String(x || '').trim().toLowerCase()).filter(Boolean))
  );

  // Aggregate creator stats from social_posts, platform_sounds, follows, user_accounts, and BASELINE_CREATORS
  type CreatorAccumulator = {
    uid: string;
    handle: string;
    name: string;
    initials: string;
    avatarUrl?: string;
    bio: string;
    specialty?: string;
    category?: string;
    interests: string[];
    followersCount: number;
    followersDisplay?: string;
    viewsCount: number;
    postsCount: number;
    tracksCount: number;
    verified: boolean;
    isNewCreator: boolean;
    isMusicCreator: boolean;
    createdAt?: string;
  };

  const creatorMap = new Map<string, CreatorAccumulator>();

  for (const bc of BASELINE_CREATORS) {
    const key = bc.handle.toLowerCase();
    creatorMap.set(key, {
      uid: bc.uid,
      handle: bc.handle,
      name: bc.name,
      initials: bc.initials,
      bio: bc.bio,
      specialty: bc.specialty,
      category: bc.interests[0],
      interests: bc.interests,
      followersCount: bc.followersCountNum,
      followersDisplay: bc.followersDisplay,
      viewsCount: bc.viewsCountNum,
      postsCount: 1,
      tracksCount: bc.isMusicCreator ? 1 : 0,
      verified: bc.verified,
      isNewCreator: Boolean(bc.isNewCreator),
      isMusicCreator: bc.isMusicCreator,
    });
  }

  const accountRows = db
    .prepare("SELECT * FROM user_accounts WHERE account_status = 'active' ORDER BY created_at DESC LIMIT 300")
    .all() as SqlRow[];
  const thirtyDaysAgoIso = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();

  for (const row of accountRows) {
    const handle = normalizeHandle(asStr(row.handle));
    if (!handle) continue;
    const key = handle.toLowerCase();
    const existing = creatorMap.get(key);
    const createdAt = asStr(row.created_at);
    const interests = parseJsonStringArray(row.interests_json);
    const displayName = asStr(row.display_name) || handle.replace(/^@/, '');
    const mergedInterests = interests.length > 0 ? interests : existing?.interests ?? ['Creators'];

    creatorMap.set(key, {
      uid: asStr(row.uid) || existing?.uid || key,
      handle,
      name: displayName,
      initials: existing?.initials || makeInitials(displayName),
      avatarUrl: asStr(row.avatar_url) || existing?.avatarUrl,
      bio: asStr(row.bio) || existing?.bio || `${displayName} on Vybe Connect`,
      specialty: existing?.specialty || mergedInterests[0],
      category: mergedInterests[0] || existing?.category,
      interests: mergedInterests,
      followersCount: Math.max(asNum(row.followers_count, 0), existing?.followersCount ?? 0),
      followersDisplay: existing?.followersDisplay,
      viewsCount: existing?.viewsCount ?? 0,
      postsCount: existing?.postsCount ?? 0,
      tracksCount: existing?.tracksCount ?? 0,
      verified: Boolean(
        asBool(row.verified) ||
          asStr(row.uid) === 'official-vybeconnect01' ||
          (existing?.uid && existing.uid === asStr(row.uid) && existing.verified)
      ),
      isNewCreator: Boolean(existing?.isNewCreator || (createdAt && createdAt >= thirtyDaysAgoIso)),
      isMusicCreator: Boolean(existing?.isMusicCreator),
      createdAt,
    });
  }

  const postAggRows = db
    .prepare(
      `SELECT author_uid, author_handle, MAX(author_name) AS author_name,
              MAX(NULLIF(author_avatar_url, '')) AS avatar_url,
              MAX(category) AS category,
              COUNT(*) AS posts_cnt, SUM(views) AS sum_views, SUM(likes) AS sum_likes,
              MAX(created_at) AS latest_post_at
       FROM social_posts
       WHERE is_private = 0
       GROUP BY lower(author_handle)`
    )
    .all() as SqlRow[];

  for (const r of postAggRows) {
    const handle = normalizeHandle(asStr(r.author_handle));
    if (!handle) continue;
    const key = handle.toLowerCase();
    const existing = creatorMap.get(key);
    const cat = asStr(r.category, 'Creators');
    const name = existing?.name || asStr(r.author_name) || handle.replace(/^@/, '');
    creatorMap.set(key, {
      uid: existing?.uid || asStr(r.author_uid) || key,
      handle,
      name,
      initials: existing?.initials || makeInitials(name),
      avatarUrl: existing?.avatarUrl || asStr(r.avatar_url) || undefined,
      bio: existing?.bio || `${name} shares ${cat} stories and videos on Vybe Connect.`,
      specialty: existing?.specialty || cat,
      category: existing?.category || cat,
      interests: existing?.interests.length ? existing.interests : [cat],
      followersCount: existing?.followersCount ?? 0,
      followersDisplay: existing?.followersDisplay,
      viewsCount: Math.max(existing?.viewsCount ?? 0, asNum(r.sum_views, 0)),
      postsCount: Math.max(existing?.postsCount ?? 0, asNum(r.posts_cnt, 0)),
      tracksCount: existing?.tracksCount ?? 0,
      verified: existing?.verified ?? false,
      isNewCreator: existing?.isNewCreator ?? (asNum(r.posts_cnt, 0) <= 3),
      isMusicCreator: existing?.isMusicCreator ?? cat.toLowerCase() === 'music',
      createdAt: existing?.createdAt || asStr(r.latest_post_at),
    });
  }

  const soundAggRows = db
    .prepare(
      `SELECT uploader_uid, uploader_handle, MAX(artist) AS artist,
              COUNT(*) AS tracks_cnt, SUM(plays_count) AS sum_plays
       FROM platform_sounds
       WHERE moderation_status != 'removed'
       GROUP BY lower(uploader_handle)`
    )
    .all() as SqlRow[];

  for (const r of soundAggRows) {
    const handle = normalizeHandle(asStr(r.uploader_handle));
    if (!handle) continue;
    const key = handle.toLowerCase();
    const existing = creatorMap.get(key);
    const name = existing?.name || asStr(r.artist) || handle.replace(/^@/, '');
    const tracksCount = Math.max(existing?.tracksCount ?? 0, asNum(r.tracks_cnt, 0));
    creatorMap.set(key, {
      uid: existing?.uid || asStr(r.uploader_uid) || key,
      handle,
      name,
      initials: existing?.initials || makeInitials(name),
      avatarUrl: existing?.avatarUrl,
      bio: existing?.bio || `Music creator sharing original sounds & beats on Vybe Connect.`,
      specialty: existing?.specialty || 'Music Creator',
      category: existing?.category || 'Music',
      interests: existing?.interests?.length ? existing.interests : ['Music'],
      followersCount: existing?.followersCount ?? 0,
      followersDisplay: existing?.followersDisplay,
      viewsCount: Math.max(existing?.viewsCount ?? 0, asNum(r.sum_plays, 0)),
      postsCount: existing?.postsCount ?? 0,
      tracksCount,
      verified: existing?.verified ?? false,
      isNewCreator: existing?.isNewCreator ?? true,
      isMusicCreator: true,
      createdAt: existing?.createdAt,
    });
  }

  // Add live follow deltas from SQLite follows table
  const followCounts = new Map<string, number>();
  const followCountRows = db
    .prepare('SELECT lower(target_handle) AS h, COUNT(*) AS cnt FROM follows GROUP BY lower(target_handle)')
    .all() as SqlRow[];
  for (const r of followCountRows) {
    followCounts.set(asStr(r.h), asNum(r.cnt, 0));
  }

  const cards: DiscoverCreatorCard[] = [];
  for (const c of creatorMap.values()) {
    const key = c.handle.toLowerCase();
    const uidLower = c.uid.toLowerCase();
    if (
      (uid && uidLower === uid.toLowerCase()) ||
      (selfHandleLower && key === selfHandleLower) ||
      exclusions.blockedHandles.has(key) ||
      exclusions.blockedIds.has(uidLower) ||
      exclusions.hiddenHandles.has(key) ||
      exclusions.hiddenCreatorIds.has(uidLower)
    ) {
      continue;
    }

    if (q) {
      const hay = `${c.name} ${c.handle} ${c.bio} ${c.specialty || ''} ${c.interests.join(' ')}`.toLowerCase();
      if (!hay.includes(q)) continue;
    }

    const dbFollowers = followCounts.get(key) ?? 0;
    const totalFollowers = Math.max(c.followersCount, dbFollowers);
    const isFollowed = followedSet.has(key);
    const matchedInterest = c.interests.find((i) =>
      userInterests.some((ui) => i.toLowerCase().includes(ui) || ui.includes(i.toLowerCase()))
    );

    const trendScore =
      Math.log10(Math.max(1, c.viewsCount)) * 18 +
      Math.log10(Math.max(1, totalFollowers)) * 12 +
      c.postsCount * 4 +
      (matchedInterest ? 14 : 0) +
      (c.isNewCreator ? 6 : 0);

    const sections: DiscoverCreatorCard['sections'] = [];
    if (trendScore >= 50 || c.viewsCount > 100_000) sections.push('trending');
    if (c.isNewCreator || totalFollowers < 30_000) sections.push('new');
    if (totalFollowers >= 20_000) sections.push('popular');
    if (matchedInterest) sections.push('interests');
    if (c.isMusicCreator || c.tracksCount > 0) sections.push('music');
    sections.push('recommended');

    const reason = matchedInterest
      ? `Matches ${matchedInterest}`
      : c.isMusicCreator
      ? 'Music Creator'
      : c.isNewCreator
      ? 'Rising New Creator'
      : `${formatCompactCount(totalFollowers)} followers`;

    cards.push({
      uid: c.uid,
      handle: c.handle,
      name: c.name,
      initials: c.initials,
      avatarUrl: c.avatarUrl,
      bio: c.bio,
      specialty: c.specialty,
      category: c.category,
      interests: c.interests,
      followersCount: totalFollowers,
      followersDisplay:
        totalFollowers > c.followersCount || !c.followersDisplay
          ? formatCompactCount(totalFollowers)
          : c.followersDisplay,
      viewsCount: c.viewsCount,
      postsCount: c.postsCount,
      tracksCount: c.tracksCount,
      verified: c.verified,
      isFollowed,
      isNewCreator: c.isNewCreator,
      isMusicCreator: c.isMusicCreator,
      score: Math.round(trendScore * 100) / 100,
      reason,
      sections,
    });
  }

  const trending = [...cards].sort((a, b) => b.score - a.score).slice(0, safeLimit);
  const newCreators = [...cards]
    .filter((c) => c.isNewCreator || c.followersCount < 40_000)
    .sort((a, b) => b.score - a.score)
    .slice(0, safeLimit);
  const popular = [...cards]
    .sort((a, b) => b.followersCount - a.followersCount)
    .slice(0, safeLimit);
  const byInterests = [...cards]
    .filter((c) => c.sections.includes('interests'))
    .sort((a, b) => b.score - a.score)
    .slice(0, safeLimit);
  const musicCreators = [...cards]
    .filter((c) => c.isMusicCreator || c.tracksCount > 0)
    .sort((a, b) => b.tracksCount * 20 + b.viewsCount - (a.tracksCount * 20 + a.viewsCount))
    .slice(0, safeLimit);
  const recommended = [...cards]
    .sort((a, b) => {
      const aBoost = (a.isFollowed ? -15 : 10) + (a.sections.includes('interests') ? 15 : 0);
      const bBoost = (b.isFollowed ? -15 : 10) + (b.sections.includes('interests') ? 15 : 0);
      return b.score + bBoost - (a.score + aBoost);
    })
    .slice(0, safeLimit);

  const response: DiscoverCreatorsResponse = {
    trending,
    newCreators: newCreators.length > 0 ? newCreators : trending.slice(0, 4),
    popular,
    byInterests: byInterests.length > 0 ? byInterests : recommended.slice(0, 4),
    musicCreators,
    recommended,
    totalCount: cards.length,
  };

  if (cacheSignature) {
    setCachedValue(cacheSignature, response);
  }
  return response;
}

/* ================= 6. MATCH INTELLIGENCE ENGINE ================= */

export function getMatchRecommendations(params: {
  uid?: string;
  userInterests?: string[];
  userCountry?: string;
  userLanguage?: string;
  followedHandles?: string[];
  blockedHandles?: string[];
  joinedCommunityCategories?: string[];
  candidates?: MatchCandidate[];
  interestFilter?: string;
  languageFilter?: string;
  preferredCity?: string;
  sortMode?: 'relevance' | 'shared_interests' | 'recent_active';
  verifiedOnly?: boolean;
  offset?: number;
  limit?: number;
}): {
  discoveryEnabled: boolean;
  showInMatch: boolean;
  total: number;
  offset: number;
  limit: number;
  hasMore: boolean;
  recommendations: MatchRecommendationItem[];
} {
  const uid = params.uid;
  const prefs = uid ? getDiscoveryPreferences(uid) : null;
  const safeOffset = Math.max(0, Math.floor(params.offset ?? 0));
  const safeLimit = Math.max(1, Math.min(50, Math.floor(params.limit ?? 20)));

  const db = getSqlDb();
  const exclusions = getUserSignalExclusions(uid);
  if (Array.isArray(params.blockedHandles)) {
    for (const h of params.blockedHandles) {
      const clean = normalizeHandle(String(h || '')).toLowerCase();
      if (clean) exclusions.blockedHandles.add(clean);
    }
  }
  const followedSet = getFollowedHandleSet(uid, params.followedHandles);

  // Build candidate pool from BASELINE_CREATORS + active user_accounts + incoming candidates
  const candidateMap = new Map<string, MatchCandidate>();
  for (const bc of BASELINE_CREATORS) {
    // Never include sensitive/protected characteristics (no gender ranking/exposure)
    candidateMap.set(bc.handle.toLowerCase(), {
      id: bc.uid,
      name: bc.name,
      handle: bc.handle,
      initials: bc.initials,
      city: bc.city,
      country: bc.country,
      language: bc.language,
      bio: bc.bio,
      interests: bc.interests,
      status: 'none',
    });
  }

  // Merge user accounts opted-in to match
  const accountRows = db
    .prepare(
      `SELECT u.*, COALESCE(p.show_in_match, 1) AS show_in_match
       FROM user_accounts u
       LEFT JOIN user_discovery_preferences p ON p.uid = u.uid
       WHERE u.account_status = 'active'
       ORDER BY u.updated_at DESC LIMIT 200`
    )
    .all() as SqlRow[];

  for (const row of accountRows) {
    const rowUid = asStr(row.uid);
    if (uid && rowUid === uid) continue;
    if (!asBool(row.show_in_match)) continue;
    const handle = normalizeHandle(asStr(row.handle));
    if (!handle) continue;
    const key = handle.toLowerCase();
    const existing = candidateMap.get(key);
    const interests = parseJsonStringArray(row.interests_json);
    const displayName = asStr(row.display_name) || handle.replace(/^@/, '');
    const loc = asStr(row.location) || existing?.city || 'Kenya';
    candidateMap.set(key, {
      id: existing?.id || rowUid,
      name: displayName,
      handle,
      initials: existing?.initials || makeInitials(displayName),
      city: loc,
      country: existing?.country || asStr(row.kyc_country, 'Kenya'),
      language: existing?.language || 'English',
      bio: asStr(row.bio) || existing?.bio || `${displayName} on Vybe Connect`,
      interests: interests.length > 0 ? interests : existing?.interests ?? ['Creators'],
      status: existing?.status ?? 'none',
    });
  }

  if (Array.isArray(params.candidates)) {
    for (const c of params.candidates) {
      if (!c || !c.handle) continue;
      const key = normalizeHandle(c.handle).toLowerCase();
      const sanitized: MatchCandidate = {
        id: c.id,
        name: c.name,
        handle: normalizeHandle(c.handle),
        initials: c.initials || makeInitials(c.name),
        city: c.city,
        country: c.country,
        language: c.language,
        bio: c.bio,
        interests: Array.isArray(c.interests) ? c.interests : [],
        status: c.status,
      };
      candidateMap.set(key, sanitized);
    }
  }

  const userInterests = Array.from(
    new Set([
      ...(Array.isArray(params.userInterests) ? params.userInterests : []),
      ...(prefs?.preferredTopics ?? []),
    ].map((x) => String(x || '').trim().toLowerCase()).filter(Boolean))
  );
  const communityCats = new Set(
    (Array.isArray(params.joinedCommunityCategories) ? params.joinedCommunityCategories : [])
      .map((c) => String(c || '').trim().toLowerCase())
      .filter(Boolean)
  );
  const userLangTokens = (params.userLanguage || '')
    .toLowerCase()
    .split('/')
    .map((s) => s.trim())
    .filter(Boolean);
  for (const pl of prefs?.preferredLanguages ?? []) {
    if (pl.trim()) userLangTokens.push(pl.trim().toLowerCase());
  }

  // Consented interaction history from watch_history
  const watchedCreatorSet = new Set<string>();
  if (uid && (prefs?.discoveryEnabled ?? true)) {
    const whCreators = db
      .prepare('SELECT DISTINCT lower(creator_handle) AS ch FROM watch_history WHERE uid = ?')
      .all(uid) as SqlRow[];
    for (const r of whCreators) {
      const ch = asStr(r.ch);
      if (ch) watchedCreatorSet.add(ch);
    }
  }

  const interestNeedle = (params.interestFilter || 'All').trim();
  const langNeedle = (params.languageFilter || 'All').trim().toLowerCase();
  const cityNeedle = (params.preferredCity || prefs?.preferredCity || '').trim().toLowerCase();
  const sortMode = params.sortMode || 'relevance';

  const items: MatchRecommendationItem[] = [];
  for (const cand of candidateMap.values()) {
    const key = cand.handle.toLowerCase();
    const idLower = cand.id.toLowerCase();

    if (
      cand.status === 'blocked' ||
      exclusions.blockedHandles.has(key) ||
      exclusions.blockedIds.has(idLower) ||
      exclusions.hiddenHandles.has(key) ||
      exclusions.hiddenCreatorIds.has(idLower) ||
      exclusions.skippedMatchKeys.has(key) ||
      exclusions.skippedMatchKeys.has(idLower)
    ) {
      continue;
    }

    if (interestNeedle !== 'All' && !cand.interests.includes(interestNeedle)) continue;
    if (langNeedle !== 'all' && !cand.language.toLowerCase().includes(langNeedle)) continue;
    if (
      cityNeedle &&
      !cand.city.toLowerCase().includes(cityNeedle) &&
      !(cand.country || '').toLowerCase().includes(cityNeedle)
    ) {
      continue;
    }
    if (params.verifiedOnly && cand.status !== 'accepted') continue;
    if (
      prefs?.locationScope === 'country' &&
      params.userCountry &&
      cand.country &&
      cand.country.toLowerCase() !== params.userCountry.toLowerCase()
    ) {
      continue;
    }

    const sharedInterests = cand.interests.filter((i) =>
      userInterests.some((ui) => i.toLowerCase().includes(ui) || ui.includes(i.toLowerCase()))
    );
    const sharedCommunitiesCount = cand.interests.filter((i) =>
      communityCats.has(i.toLowerCase())
    ).length;
    const isFollowed = followedSet.has(key);
    const interactedWithContent = watchedCreatorSet.has(key);
    const langMatch = userLangTokens.some((l) => cand.language.toLowerCase().includes(l));
    const sameCountry = Boolean(
      params.userCountry &&
        cand.country &&
        cand.country.toLowerCase() === params.userCountry.toLowerCase()
    );
    const cityMatch = Boolean(
      cityNeedle &&
        (cand.city.toLowerCase().includes(cityNeedle) ||
          (cand.country || '').toLowerCase().includes(cityNeedle))
    );

    const discoveryEnabled = prefs ? prefs.discoveryEnabled : true;
    const score = discoveryEnabled
      ? sharedInterests.length * 14 +
        sharedCommunitiesCount * 10 +
        (isFollowed ? 8 : 4) +
        (interactedWithContent ? 7 : 0) +
        (langMatch ? 5 : 0) +
        (sameCountry ? 6 : 0) +
        (cityMatch ? 8 : 0) +
        (cand.status === 'none' ? 5 : cand.status === 'accepted' ? 2 : -4)
      : sharedInterests.length * 5;

    const reasonParts: string[] = [];
    if (sharedInterests.length > 0) {
      reasonParts.push(
        `${sharedInterests.length} shared interest${sharedInterests.length > 1 ? 's' : ''}`
      );
    }
    if (sharedCommunitiesCount > 0) {
      reasonParts.push(`${sharedCommunitiesCount} shared topic group${sharedCommunitiesCount > 1 ? 's' : ''}`);
    }
    if (isFollowed) reasonParts.push('Followed creator');
    else if (interactedWithContent) reasonParts.push('Watched creator');
    if (sameCountry) reasonParts.push(`In ${params.userCountry}`);

    items.push({
      candidate: cand,
      score: Math.round(score * 100) / 100,
      sharedInterests,
      sharedCommunitiesCount,
      reason: reasonParts.slice(0, 2).join(' · ') || `${cand.city} creator`,
      isFollowed,
    });
  }

  items.sort((a, b) => {
    if (sortMode === 'shared_interests') {
      if (b.sharedInterests.length !== a.sharedInterests.length) {
        return b.sharedInterests.length - a.sharedInterests.length;
      }
    } else if (sortMode === 'recent_active') {
      return b.candidate.id.localeCompare(a.candidate.id);
    }
    return b.score - a.score;
  });

  const page = items.slice(safeOffset, safeOffset + safeLimit);
  return {
    discoveryEnabled: prefs ? prefs.discoveryEnabled : true,
    showInMatch: prefs ? prefs.showInMatch : true,
    total: items.length,
    offset: safeOffset,
    limit: safeLimit,
    hasMore: safeOffset + page.length < items.length,
    recommendations: page,
  };
}

/* ================= 7. MUSIC RECOMMENDATIONS ENGINE ================= */

export function getMusicRecommendations(params: {
  uid?: string;
  userInterests?: string[];
  followedHandles?: string[];
  blockedHandles?: string[];
  limit?: number;
}): {
  discoveryEnabled: boolean;
  preferredGenres: string[];
  recommendations: MusicRecommendationItem[];
} {
  const uid = params.uid;
  const prefs = uid ? getDiscoveryPreferences(uid) : null;
  const safeLimit = Math.max(1, Math.min(30, Math.floor(params.limit ?? 12)));

  const cacheSignature = uid
    ? `${uid}::music::${safeLimit}::e${prefs?.resetEpoch ?? 0}`
    : null;
  if (cacheSignature) {
    const cached = getCachedValue<ReturnType<typeof getMusicRecommendations>>(cacheSignature);
    if (cached) return cached;
  }

  const db = getSqlDb();
  const exclusions = getUserSignalExclusions(uid);
  if (Array.isArray(params.blockedHandles)) {
    for (const h of params.blockedHandles) {
      const clean = normalizeHandle(String(h || '')).toLowerCase();
      if (clean) exclusions.blockedHandles.add(clean);
    }
  }
  const followedSet = getFollowedHandleSet(uid, params.followedHandles);
  const discoveryEnabled = prefs ? prefs.discoveryEnabled : true;

  const preferredGenres = Array.from(
    new Set([
      ...(prefs?.preferredGenres ?? []),
      ...(Array.isArray(params.userInterests) ? params.userInterests : []),
    ].map((x) => String(x || '').trim().toLowerCase()).filter(Boolean))
  );

  // Merge platform_sounds + BASELINE_SOUNDS
  type SoundCand = {
    id: string;
    title: string;
    artist: string;
    genre: string;
    uploaderHandle: string;
    playsCount: number;
    savesCount: number;
    usesCount: number;
  };
  const soundMap = new Map<string, SoundCand>();
  for (const bs of BASELINE_SOUNDS) {
    soundMap.set(bs.id, { ...bs });
  }
  const sqlSounds = db
    .prepare(
      `SELECT id, title, artist, genre, uploader_handle, plays_count, saves_count, uses_count
       FROM platform_sounds WHERE moderation_status != 'removed' ORDER BY created_at DESC LIMIT 200`
    )
    .all() as SqlRow[];
  for (const row of sqlSounds) {
    soundMap.set(asStr(row.id), {
      id: asStr(row.id),
      title: asStr(row.title),
      artist: asStr(row.artist) || asStr(row.uploader_handle).replace(/^@/, ''),
      genre: asStr(row.genre, 'Afrobeats'),
      uploaderHandle: normalizeHandle(asStr(row.uploader_handle)),
      playsCount: asNum(row.plays_count, 0),
      savesCount: asNum(row.saves_count, 0),
      usesCount: asNum(row.uses_count, 0),
    });
  }

  // Personalization signals from saved tracks, played tracks, and watch_history
  const savedSoundIds = new Set<string>();
  const playedSoundIds = new Set<string>();
  const watchedSoundIds = new Set<string>();
  const genreAffinity = new Map<string, number>();

  if (uid && discoveryEnabled) {
    const savedRows = db
      .prepare('SELECT sound_id FROM sound_saves WHERE uid = ?')
      .all(uid) as SqlRow[];
    for (const r of savedRows) {
      const sid = asStr(r.sound_id);
      savedSoundIds.add(sid);
      const s = soundMap.get(sid);
      if (s?.genre) genreAffinity.set(s.genre.toLowerCase(), (genreAffinity.get(s.genre.toLowerCase()) ?? 0) + 4);
    }

    const playRows = db
      .prepare('SELECT sound_id FROM sound_plays WHERE listener_key = ? ORDER BY created_at DESC LIMIT 50')
      .all(`uid:${uid}`) as SqlRow[];
    for (const r of playRows) {
      const sid = asStr(r.sound_id);
      playedSoundIds.add(sid);
      const s = soundMap.get(sid);
      if (s?.genre) genreAffinity.set(s.genre.toLowerCase(), (genreAffinity.get(s.genre.toLowerCase()) ?? 0) + 2.5);
    }

    const whSoundRows = db
      .prepare('SELECT sound_id, sound FROM watch_history WHERE uid = ? ORDER BY watched_at DESC LIMIT 50')
      .all(uid) as SqlRow[];
    for (const r of whSoundRows) {
      const sid = asStr(r.sound_id);
      if (sid) {
        watchedSoundIds.add(sid);
        const s = soundMap.get(sid);
        if (s?.genre) genreAffinity.set(s.genre.toLowerCase(), (genreAffinity.get(s.genre.toLowerCase()) ?? 0) + 3);
      }
    }

    const createdSoundRows = db
      .prepare("SELECT sound_id FROM social_posts WHERE author_uid = ? AND sound_id IS NOT NULL")
      .all(uid) as SqlRow[];
    for (const r of createdSoundRows) {
      const sid = asStr(r.sound_id);
      const s = soundMap.get(sid);
      if (s?.genre) genreAffinity.set(s.genre.toLowerCase(), (genreAffinity.get(s.genre.toLowerCase()) ?? 0) + 3.5);
    }
  }

  const ranked: MusicRecommendationItem[] = [];
  for (const s of soundMap.values()) {
    const upLower = s.uploaderHandle.toLowerCase();
    if (
      exclusions.blockedHandles.has(upLower) ||
      exclusions.hiddenHandles.has(upLower) ||
      exclusions.notInterestedSoundIds.has(s.id)
    ) {
      continue;
    }

    const genreLower = s.genre.toLowerCase();
    const trendScore =
      Math.log10(Math.max(1, s.playsCount)) * 12 +
      Math.log10(Math.max(1, s.usesCount)) * 14 +
      Math.log10(Math.max(1, s.savesCount)) * 10;

    if (!discoveryEnabled) {
      ranked.push({
        id: s.id,
        score: Math.round(trendScore * 100) / 100,
        reason: 'Trending track',
        genre: s.genre,
        title: s.title,
        artist: s.artist,
      });
      continue;
    }

    const isFollowedArtist = followedSet.has(upLower);
    const isSelectedGenre = preferredGenres.some(
      (pg) => genreLower.includes(pg) || pg.includes(genreLower)
    );
    const gAffinity = Math.min(20, (genreAffinity.get(genreLower) ?? 0) * 3);
    const usedInWatchedVideo = watchedSoundIds.has(s.id);
    const savedOrPlayedBoost = (savedSoundIds.has(s.id) ? 6 : 0) + (playedSoundIds.has(s.id) ? 4 : 0);

    const score =
      trendScore +
      (isFollowedArtist ? 16 : 0) +
      (isSelectedGenre ? 18 : 0) +
      gAffinity +
      (usedInWatchedVideo ? 12 : 0) +
      savedOrPlayedBoost;

    let reason = `Trending in ${s.genre}`;
    if (isFollowedArtist) reason = `From ${s.uploaderHandle} you follow`;
    else if (usedInWatchedVideo) reason = 'Heard in videos you watched';
    else if (isSelectedGenre) reason = `Matches your ${s.genre} preference`;
    else if (gAffinity > 4) reason = `More ${s.genre} you listen to`;

    ranked.push({
      id: s.id,
      score: Math.round(score * 100) / 100,
      reason,
      genre: s.genre,
      title: s.title,
      artist: s.artist,
    });
  }

  ranked.sort((a, b) => b.score - a.score);
  const result = {
    discoveryEnabled,
    preferredGenres: prefs?.preferredGenres ?? [],
    recommendations: ranked.slice(0, safeLimit),
  };

  if (cacheSignature) {
    setCachedValue(cacheSignature, result);
  }
  return result;
}

/* ================= 8. RECOMMENDATION EVENT TRACKING & ADMIN ANALYTICS ================= */

export function recordRecommendationEvent(input: {
  uid?: string;
  surface: RecommendationSurface;
  itemType: 'video' | 'creator' | 'match' | 'sound';
  itemId: string;
  eventType: RecommendationEventType;
  category?: string;
}) {
  const id = `re_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  getSqlDb()
    .prepare(
      `INSERT INTO recommendation_events (
        id, uid, surface, item_type, item_id, event_type, category, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      id,
      (input.uid || '').slice(0, 128),
      input.surface,
      input.itemType,
      input.itemId.slice(0, 128),
      input.eventType,
      (input.category || '').slice(0, 40),
      new Date().toISOString()
    );
}

export function getAdminDiscoveryAnalytics(): AdminDiscoveryAnalytics {
  const db = getSqlDb();

  // 1. Most watched videos (real social_posts + watch_history aggregates)
  const videoRows = db
    .prepare(
      `SELECT
         p.id AS post_id,
         p.caption,
         p.author_handle,
         p.category,
         p.views,
         p.likes,
         COUNT(w.id) AS watch_events_count,
         COALESCE(SUM(w.duration_sec), 0) AS total_watch_sec,
         COALESCE(SUM(w.completed), 0) AS completions_count
       FROM social_posts p
       LEFT JOIN watch_history w ON w.post_id = p.id
       WHERE p.is_private = 0
       GROUP BY p.id
       ORDER BY (COALESCE(SUM(w.duration_sec), 0) * 2 + p.views + p.likes) DESC
       LIMIT 15`
    )
    .all() as SqlRow[];

  // Also include watch_history entries for baseline videos not yet stored in social_posts
  const extraWatchRows = db
    .prepare(
      `SELECT
         w.post_id,
         MAX(w.caption) AS caption,
         MAX(w.creator_handle) AS author_handle,
         MAX(w.category) AS category,
         COUNT(*) AS watch_events_count,
         COALESCE(SUM(w.duration_sec), 0) AS total_watch_sec,
         COALESCE(SUM(w.completed), 0) AS completions_count
       FROM watch_history w
       LEFT JOIN social_posts p ON p.id = w.post_id
       WHERE p.id IS NULL
       GROUP BY w.post_id
       ORDER BY total_watch_sec DESC
       LIMIT 10`
    )
    .all() as SqlRow[];

  const mostWatchedVideos = [
    ...videoRows.map((r) => ({
      postId: asStr(r.post_id),
      caption: asStr(r.caption),
      authorHandle: asStr(r.author_handle),
      category: asStr(r.category),
      views: asNum(r.views, 0),
      likes: asNum(r.likes, 0),
      watchEventsCount: asNum(r.watch_events_count, 0),
      totalWatchSec: Math.round(asNum(r.total_watch_sec, 0)),
      completionsCount: asNum(r.completions_count, 0),
    })),
    ...extraWatchRows.map((r) => ({
      postId: asStr(r.post_id),
      caption: asStr(r.caption),
      authorHandle: asStr(r.author_handle),
      category: asStr(r.category),
      views: asNum(r.watch_events_count, 0),
      likes: 0,
      watchEventsCount: asNum(r.watch_events_count, 0),
      totalWatchSec: Math.round(asNum(r.total_watch_sec, 0)),
      completionsCount: asNum(r.completions_count, 0),
    })),
  ]
    .sort((a, b) => b.totalWatchSec * 2 + b.views - (a.totalWatchSec * 2 + a.views))
    .slice(0, 12);

  // 2. Trending topics (categories + hashtags from real social_posts & watch_history)
  const topicAgg = new Map<
    string,
    { topic: string; kind: 'category' | 'hashtag'; postsCount: number; totalViews: number; totalLikes: number; watchEventsCount: number }
  >();
  const postTopicRows = db
    .prepare('SELECT category, hashtags_json, views, likes FROM social_posts WHERE is_private = 0')
    .all() as SqlRow[];
  for (const r of postTopicRows) {
    const cat = asStr(r.category, 'Creators');
    const views = asNum(r.views, 0);
    const likes = asNum(r.likes, 0);
    const catKey = `cat:${cat.toLowerCase()}`;
    const curCat = topicAgg.get(catKey) ?? {
      topic: cat,
      kind: 'category' as const,
      postsCount: 0,
      totalViews: 0,
      totalLikes: 0,
      watchEventsCount: 0,
    };
    curCat.postsCount += 1;
    curCat.totalViews += views;
    curCat.totalLikes += likes;
    topicAgg.set(catKey, curCat);

    for (const tag of parseJsonStringArray(r.hashtags_json)) {
      const tagKey = `tag:${tag.toLowerCase()}`;
      const curTag = topicAgg.get(tagKey) ?? {
        topic: tag,
        kind: 'hashtag' as const,
        postsCount: 0,
        totalViews: 0,
        totalLikes: 0,
        watchEventsCount: 0,
      };
      curTag.postsCount += 1;
      curTag.totalViews += views;
      curTag.totalLikes += likes;
      topicAgg.set(tagKey, curTag);
    }
  }
  const whTopicRows = db
    .prepare('SELECT category, COUNT(*) AS cnt FROM watch_history GROUP BY lower(category)')
    .all() as SqlRow[];
  for (const r of whTopicRows) {
    const cat = asStr(r.category);
    if (!cat) continue;
    const catKey = `cat:${cat.toLowerCase()}`;
    const curCat = topicAgg.get(catKey) ?? {
      topic: cat,
      kind: 'category' as const,
      postsCount: 0,
      totalViews: 0,
      totalLikes: 0,
      watchEventsCount: 0,
    };
    curCat.watchEventsCount += asNum(r.cnt, 0);
    topicAgg.set(catKey, curCat);
  }
  const trendingTopics = Array.from(topicAgg.values())
    .sort(
      (a, b) =>
        b.watchEventsCount * 15 + b.totalViews + b.totalLikes * 2 + b.postsCount * 10 -
        (a.watchEventsCount * 15 + a.totalViews + a.totalLikes * 2 + a.postsCount * 10)
    )
    .slice(0, 12);

  // 3. Trending creators (real SQLite posts, follows, watch_history)
  const creatorAggRows = db
    .prepare(
      `SELECT
         p.author_handle AS handle,
         MAX(p.author_name) AS name,
         COUNT(DISTINCT p.id) AS posts_count,
         COALESCE(SUM(p.views), 0) AS total_views,
         COALESCE(SUM(p.likes), 0) AS total_likes,
         (SELECT COUNT(*) FROM follows f WHERE lower(f.target_handle) = lower(p.author_handle)) AS followers_count,
         (SELECT COALESCE(SUM(w.duration_sec), 0) FROM watch_history w WHERE lower(w.creator_handle) = lower(p.author_handle)) AS watch_seconds
       FROM social_posts p
       WHERE p.is_private = 0
       GROUP BY lower(p.author_handle)
       ORDER BY (watch_seconds * 2 + total_views + total_likes + followers_count * 25) DESC
       LIMIT 12`
    )
    .all() as SqlRow[];
  const trendingCreators = creatorAggRows.map((r) => ({
    handle: asStr(r.handle),
    name: asStr(r.name),
    postsCount: asNum(r.posts_count, 0),
    followersCount: asNum(r.followers_count, 0),
    totalViews: asNum(r.total_views, 0),
    totalLikes: asNum(r.total_likes, 0),
    watchSeconds: Math.round(asNum(r.watch_seconds, 0)),
  }));

  // 4. Popular music tracks (real SQLite platform_sounds)
  const musicRows = db
    .prepare(
      `SELECT id, title, artist, uploader_handle, genre, plays_count, unique_listeners_count, saves_count, uses_count
       FROM platform_sounds
       WHERE moderation_status != 'removed'
       ORDER BY (plays_count + uses_count * 3 + saves_count * 2) DESC
       LIMIT 12`
    )
    .all() as SqlRow[];
  const popularMusicTracks = musicRows.map((r) => ({
    id: asStr(r.id),
    title: asStr(r.title),
    artist: asStr(r.artist) || asStr(r.uploader_handle),
    genre: asStr(r.genre, 'Music'),
    playsCount: asNum(r.plays_count, 0),
    uniqueListenersCount: asNum(r.unique_listeners_count, 0),
    savesCount: asNum(r.saves_count, 0),
    usesCount: asNum(r.uses_count, 0),
  }));

  // 5. Recommendation engagement & performance (real recommendation_events + user_content_feedback + watch_history)
  const eventRows = db
    .prepare(
      `SELECT
         surface,
         SUM(CASE WHEN event_type = 'impression' THEN 1 ELSE 0 END) AS impressions,
         SUM(CASE WHEN event_type = 'click' THEN 1 ELSE 0 END) AS clicks,
         SUM(CASE WHEN event_type IN ('watch_complete', 'like', 'save', 'follow', 'connect') THEN 1 ELSE 0 END) AS positives,
         SUM(CASE WHEN event_type IN ('not_interested', 'hide_creator', 'skip') THEN 1 ELSE 0 END) AS negatives
       FROM recommendation_events
       GROUP BY surface`
    )
    .all() as SqlRow[];

  const recommendationEngagement = eventRows.map((r) => {
    const impressions = asNum(r.impressions, 0);
    const clicks = asNum(r.clicks, 0);
    const positiveActions = asNum(r.positives, 0);
    const negativeActions = asNum(r.negatives, 0);
    const ctrPct = impressions > 0 ? Math.round((clicks / impressions) * 1000) / 10 : 0;
    return {
      surface: asStr(r.surface),
      impressions,
      clicks,
      positiveActions,
      negativeActions,
      ctrPct,
    };
  });

  const totalImpressions = recommendationEngagement.reduce((s, r) => s + r.impressions, 0);
  const totalClicks = recommendationEngagement.reduce((s, r) => s + r.clicks, 0);
  const totalPositiveSignals = recommendationEngagement.reduce((s, r) => s + r.positiveActions, 0);
  const feedbackNegRow = db
    .prepare('SELECT COUNT(*) AS cnt FROM user_content_feedback')
    .get() as SqlRow | undefined;
  const totalNegativeFeedback = Math.max(
    recommendationEngagement.reduce((s, r) => s + r.negativeActions, 0),
    asNum(feedbackNegRow?.cnt, 0)
  );
  const watchStatsRow = db
    .prepare('SELECT COUNT(*) AS total_entries, COUNT(DISTINCT uid) AS active_users FROM watch_history')
    .get() as SqlRow | undefined;

  const overallCtrPct =
    totalImpressions > 0 ? Math.round((totalClicks / totalImpressions) * 1000) / 10 : 0;
  const denom = Math.max(totalImpressions, totalClicks + totalPositiveSignals + totalNegativeFeedback);
  const positiveRatePct =
    denom > 0 ? Math.round(((totalClicks + totalPositiveSignals) / denom) * 1000) / 10 : 0;
  const negativeRatePct =
    denom > 0 ? Math.round((totalNegativeFeedback / denom) * 1000) / 10 : 0;

  // 6. Content reports summary (real moderation_reports)
  const reportCounts = db
    .prepare('SELECT status, COUNT(*) AS cnt FROM moderation_reports GROUP BY status')
    .all() as SqlRow[];
  let openCount = 0;
  let reviewedCount = 0;
  let resolvedCount = 0;
  for (const r of reportCounts) {
    const st = asStr(r.status);
    if (st === 'open') openCount += asNum(r.cnt, 0);
    else if (st === 'reviewed') reviewedCount += asNum(r.cnt, 0);
    else if (st === 'resolved') resolvedCount += asNum(r.cnt, 0);
  }
  const byTypeRows = db
    .prepare('SELECT target_type, COUNT(*) AS cnt FROM moderation_reports GROUP BY target_type ORDER BY cnt DESC')
    .all() as SqlRow[];
  const recentReportRows = db
    .prepare('SELECT id, target_type, target_id, reason, status, created_at FROM moderation_reports ORDER BY created_at DESC LIMIT 10')
    .all() as SqlRow[];

  return {
    generatedAt: new Date().toISOString(),
    mostWatchedVideos,
    trendingTopics,
    trendingCreators,
    popularMusicTracks,
    recommendationEngagement,
    recommendationPerformance: {
      totalImpressions,
      totalClicks,
      totalPositiveSignals,
      totalNegativeFeedback,
      overallCtrPct,
      positiveRatePct,
      negativeRatePct,
      activeWatchHistoryUsers: asNum(watchStatsRow?.active_users, 0),
      totalWatchEntries: asNum(watchStatsRow?.total_entries, 0),
    },
    contentReportsSummary: {
      openCount,
      reviewedCount,
      resolvedCount,
      byTargetType: byTypeRows.map((r) => ({
        targetType: asStr(r.target_type),
        count: asNum(r.cnt, 0),
      })),
      recentReports: recentReportRows.map((r) => ({
        id: asStr(r.id),
        targetType: asStr(r.target_type),
        targetId: asStr(r.target_id),
        reason: asStr(r.reason),
        status: asStr(r.status),
        createdAt: asStr(r.created_at),
      })),
    },
  };
}
