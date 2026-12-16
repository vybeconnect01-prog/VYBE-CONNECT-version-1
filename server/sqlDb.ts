import fs from 'fs';
import path from 'path';
import { DatabaseSync } from 'node:sqlite';

const DATA_DIR = path.resolve(process.cwd(), '.vybe-data');
const DEFAULT_DB_FILE = path.resolve(DATA_DIR, 'vybe.sqlite');

let dbInstance: DatabaseSync | null = null;
let dbInstancePath: string | null = null;
let txDepth = 0;

export function getSqlDbPath(): string {
  const override = process.env.VYBE_DB_PATH?.trim();
  return override ? path.resolve(override) : DEFAULT_DB_FILE;
}

function ensureColumnExists(
  db: DatabaseSync,
  tableName: string,
  columnName: string,
  columnDef: string
) {
  const cols = db.prepare(`PRAGMA table_info(${tableName})`).all() as Array<{ name?: string }>;
  if (!cols.some((c) => c.name === columnName)) {
    db.exec(`ALTER TABLE ${tableName} ADD COLUMN ${columnName} ${columnDef}`);
  }
}

export function getSqlDb(): DatabaseSync {
  const targetDbPath = getSqlDbPath();
  if (dbInstance && dbInstancePath === targetDbPath) return dbInstance;
  if (dbInstance) {
    try {
      dbInstance.close();
    } catch {
      // ignore previous handle close failure
    }
    dbInstance = null;
    txDepth = 0;
  }

  const targetDir = path.dirname(targetDbPath);
  if (!fs.existsSync(targetDir)) {
    fs.mkdirSync(targetDir, { recursive: true });
  }

  const db = new DatabaseSync(targetDbPath);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA synchronous = NORMAL;
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 5000;

    CREATE TABLE IF NOT EXISTS user_accounts (
      uid TEXT PRIMARY KEY,
      handle TEXT NOT NULL,
      display_name TEXT NOT NULL,
      email TEXT NOT NULL DEFAULT '',
      role TEXT NOT NULL DEFAULT 'user',
      account_status TEXT NOT NULL DEFAULT 'active',
      age_verified INTEGER NOT NULL DEFAULT 1,
      followers_count INTEGER NOT NULL DEFAULT 0,
      following_count INTEGER NOT NULL DEFAULT 0,
      kyc_status TEXT NOT NULL DEFAULT 'unverified',
      kyc_legal_name TEXT NOT NULL DEFAULT '',
      kyc_id_last4 TEXT NOT NULL DEFAULT '',
      kyc_phone TEXT NOT NULL DEFAULT '',
      kyc_country TEXT NOT NULL DEFAULT 'Kenya',
      kyc_submitted_at TEXT,
      kyc_verified_at TEXT,
      kyc_rejection_reason TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_user_accounts_handle ON user_accounts(lower(handle));

    CREATE TABLE IF NOT EXISTS wallets (
      uid TEXT PRIMARY KEY,
      handle TEXT NOT NULL,
      purchased_coins INTEGER NOT NULL DEFAULT 0,
      bonus_coins INTEGER NOT NULL DEFAULT 0,
      gift_spending_vc INTEGER NOT NULL DEFAULT 0,
      bonus_spending_vc INTEGER NOT NULL DEFAULT 0,
      total_earnings_kes REAL NOT NULL DEFAULT 0,
      pending_earnings_kes REAL NOT NULL DEFAULT 0,
      available_earnings_kes REAL NOT NULL DEFAULT 0,
      withdrawn_kes REAL NOT NULL DEFAULT 0,
      daily_spent_vc INTEGER NOT NULL DEFAULT 0,
      daily_reset_key TEXT NOT NULL,
      monthly_spent_vc INTEGER NOT NULL DEFAULT 0,
      monthly_reset_key TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_wallets_handle ON wallets(lower(handle));

    CREATE TABLE IF NOT EXISTS verified_paystack_refs (
      ref TEXT PRIMARY KEY,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS payment_credits (
      reference TEXT PRIMARY KEY,
      uid TEXT NOT NULL,
      provider TEXT NOT NULL,
      kind TEXT NOT NULL,
      package_id TEXT,
      purchased_vc INTEGER NOT NULL DEFAULT 0,
      bonus_vc INTEGER NOT NULL DEFAULT 0,
      amount_kes REAL NOT NULL DEFAULT 0,
      usd_amount REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL,
      created_at TEXT NOT NULL,
      reversed_at TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_payment_credits_uid ON payment_credits(uid);

    CREATE TABLE IF NOT EXISTS gift_transactions (
      id TEXT PRIMARY KEY,
      client_request_id TEXT NOT NULL,
      sender_uid TEXT NOT NULL,
      sender_handle TEXT NOT NULL,
      recipient_uid TEXT NOT NULL,
      recipient_handle TEXT NOT NULL,
      gift_id TEXT NOT NULL,
      gift_name TEXT NOT NULL,
      category TEXT NOT NULL,
      emoji TEXT NOT NULL,
      rarity TEXT NOT NULL,
      quantity INTEGER NOT NULL,
      funding_source TEXT NOT NULL,
      unit_cost_vc INTEGER NOT NULL,
      cost_vc INTEGER NOT NULL,
      gross_kes REAL NOT NULL,
      usd_value REAL NOT NULL,
      creator_share_kes REAL NOT NULL,
      platform_share_kes REAL NOT NULL,
      context_type TEXT NOT NULL,
      context_id TEXT NOT NULL,
      status TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_gift_tx_sender_req ON gift_transactions(sender_uid, client_request_id);
    CREATE INDEX IF NOT EXISTS idx_gift_tx_sender ON gift_transactions(sender_uid, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_gift_tx_recipient ON gift_transactions(recipient_uid, lower(recipient_handle));
    CREATE INDEX IF NOT EXISTS idx_gift_tx_created ON gift_transactions(created_at DESC);

    CREATE TABLE IF NOT EXISTS payout_receipts (
      id TEXT PRIMARY KEY,
      uid TEXT NOT NULL,
      reference TEXT NOT NULL UNIQUE,
      amount_kes REAL NOT NULL,
      fee_kes REAL NOT NULL DEFAULT 0,
      net_amount_kes REAL NOT NULL DEFAULT 0,
      channel TEXT NOT NULL,
      destination TEXT NOT NULL,
      status TEXT NOT NULL,
      provider_mode TEXT NOT NULL,
      provider_reference TEXT,
      provider_status TEXT,
      client_request_id TEXT,
      channel_details_json TEXT,
      fraud_flags_json TEXT,
      kyc_snapshot_json TEXT,
      reviewed_by_uid TEXT,
      reviewed_by_handle TEXT,
      reviewed_at TEXT,
      failure_reason TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_payout_receipts_uid ON payout_receipts(uid, created_at DESC);

    CREATE TABLE IF NOT EXISTS webhook_logs (
      id TEXT PRIMARY KEY,
      event TEXT NOT NULL,
      reference TEXT NOT NULL,
      status TEXT NOT NULL,
      amount_kes REAL NOT NULL,
      received_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_webhook_logs_received ON webhook_logs(received_at DESC);

    CREATE TABLE IF NOT EXISTS moderation_reports (
      id TEXT PRIMARY KEY,
      reporter_uid TEXT NOT NULL,
      reporter_handle TEXT NOT NULL,
      target_type TEXT NOT NULL,
      target_id TEXT NOT NULL,
      reason TEXT NOT NULL,
      status TEXT NOT NULL,
      source TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_moderation_reports_created ON moderation_reports(created_at DESC);

    CREATE TABLE IF NOT EXISTS live_game_history (
      id TEXT PRIMARY KEY,
      room_id TEXT NOT NULL,
      game_type TEXT NOT NULL,
      game_title TEXT NOT NULL,
      host_handle TEXT NOT NULL,
      winner_handle TEXT NOT NULL,
      winner_score INTEGER NOT NULL,
      players_count INTEGER NOT NULL,
      total_points INTEGER NOT NULL,
      ended_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_live_game_history_room ON live_game_history(room_id, ended_at DESC);

    CREATE TABLE IF NOT EXISTS suspicious_activities (
      id TEXT PRIMARY KEY,
      uid TEXT NOT NULL,
      handle TEXT NOT NULL,
      type TEXT NOT NULL,
      severity TEXT NOT NULL,
      detail TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_suspicious_created ON suspicious_activities(created_at DESC);

    CREATE TABLE IF NOT EXISTS social_posts (
      id TEXT PRIMARY KEY,
      author_uid TEXT NOT NULL,
      author_handle TEXT NOT NULL,
      author_name TEXT NOT NULL,
      caption TEXT NOT NULL,
      sound TEXT,
      visual_tag TEXT,
      theme_index INTEGER NOT NULL DEFAULT 0,
      media_url TEXT,
      poster_url TEXT,
      media_type TEXT,
      is_private INTEGER NOT NULL DEFAULT 0,
      category TEXT NOT NULL,
      hashtags_json TEXT NOT NULL DEFAULT '[]',
      likes INTEGER NOT NULL DEFAULT 0,
      views INTEGER NOT NULL DEFAULT 0,
      reposts INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_social_posts_created ON social_posts(created_at DESC);

    CREATE TABLE IF NOT EXISTS post_comments (
      id TEXT PRIMARY KEY,
      post_id TEXT NOT NULL REFERENCES social_posts(id) ON DELETE CASCADE,
      user_handle TEXT NOT NULL,
      text TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_post_comments_post ON post_comments(post_id, created_at ASC);

    CREATE TABLE IF NOT EXISTS direct_messages (
      id TEXT PRIMARY KEY,
      thread_id TEXT NOT NULL,
      conversation_id TEXT,
      sender_uid TEXT NOT NULL,
      sender_handle TEXT NOT NULL,
      recipient_uid TEXT,
      recipient_handle TEXT NOT NULL,
      text TEXT NOT NULL,
      delivery_status TEXT NOT NULL DEFAULT 'sent',
      read_status INTEGER NOT NULL DEFAULT 0,
      delivered_at TEXT,
      read_at TEXT,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_dm_thread ON direct_messages(thread_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_dm_sender ON direct_messages(sender_uid);

    CREATE TABLE IF NOT EXISTS follows (
      follower_uid TEXT NOT NULL,
      target_handle TEXT NOT NULL,
      created_at TEXT NOT NULL,
      PRIMARY KEY (follower_uid, target_handle)
    );
    CREATE INDEX IF NOT EXISTS idx_follows_follower ON follows(follower_uid);

    CREATE TABLE IF NOT EXISTS biometric_profiles (
      uid TEXT PRIMARY KEY,
      enabled INTEGER NOT NULL DEFAULT 0,
      protect_login INTEGER NOT NULL DEFAULT 1,
      protect_deposit INTEGER NOT NULL DEFAULT 1,
      protect_withdrawal INTEGER NOT NULL DEFAULT 1,
      credential_id TEXT,
      credential_label TEXT,
      rp_id TEXT,
      pin_hash TEXT,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS coin_packages (
      id TEXT PRIMARY KEY,
      sort_order INTEGER NOT NULL,
      package_no INTEGER NOT NULL,
      name TEXT NOT NULL,
      kes INTEGER NOT NULL,
      vc INTEGER NOT NULL,
      bonus_vc INTEGER NOT NULL DEFAULT 0,
      total_vc INTEGER NOT NULL,
      usd REAL NOT NULL,
      label TEXT NOT NULL,
      popular INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS idx_coin_packages_sort ON coin_packages(sort_order ASC);

    CREATE TABLE IF NOT EXISTS gift_overrides (
      id TEXT PRIMARY KEY,
      payload_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS gift_categories (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      description TEXT NOT NULL DEFAULT '',
      icon TEXT NOT NULL DEFAULT '✨',
      sort_order INTEGER NOT NULL DEFAULT 0,
      active INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_gift_categories_sort ON gift_categories(sort_order ASC);

    CREATE TABLE IF NOT EXISTS platform_settings (
      key TEXT PRIMARY KEY,
      value_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS platform_sounds (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      label TEXT NOT NULL,
      original_filename TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      file_path TEXT NOT NULL,
      size_bytes INTEGER NOT NULL,
      uploader_uid TEXT NOT NULL,
      uploader_handle TEXT NOT NULL,
      uses_count INTEGER NOT NULL DEFAULT 0,
      artist TEXT NOT NULL DEFAULT '',
      album TEXT NOT NULL DEFAULT '',
      cover_url TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      genre TEXT NOT NULL DEFAULT 'Afrobeats',
      tags_json TEXT NOT NULL DEFAULT '[]',
      duration_sec REAL NOT NULL DEFAULT 0,
      allow_reuse INTEGER NOT NULL DEFAULT 1,
      rights_declared INTEGER NOT NULL DEFAULT 1,
      plays_count INTEGER NOT NULL DEFAULT 0,
      unique_listeners_count INTEGER NOT NULL DEFAULT 0,
      saves_count INTEGER NOT NULL DEFAULT 0,
      moderation_status TEXT NOT NULL DEFAULT 'active',
      copyright_reported INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_platform_sounds_created ON platform_sounds(created_at DESC);

    CREATE TABLE IF NOT EXISTS sound_plays (
      id TEXT PRIMARY KEY,
      sound_id TEXT NOT NULL,
      listener_key TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_sound_plays_sound_listener ON sound_plays(sound_id, listener_key);

    CREATE TABLE IF NOT EXISTS sound_saves (
      sound_id TEXT NOT NULL,
      uid TEXT NOT NULL,
      created_at TEXT NOT NULL,
      PRIMARY KEY (sound_id, uid)
    );
    CREATE INDEX IF NOT EXISTS idx_sound_saves_uid ON sound_saves(uid, created_at DESC);

    CREATE TABLE IF NOT EXISTS creator_rewards_claims (
      id TEXT PRIMARY KEY,
      uid TEXT NOT NULL,
      handle TEXT NOT NULL,
      qualified_views INTEGER NOT NULL,
      rpm_usd REAL NOT NULL,
      earned_usd REAL NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_creator_rewards_uid ON creator_rewards_claims(uid, created_at DESC);

    CREATE TABLE IF NOT EXISTS promoted_posts (
      id TEXT PRIMARY KEY,
      post_id TEXT NOT NULL,
      uid TEXT NOT NULL,
      handle TEXT NOT NULL,
      tier_id TEXT NOT NULL,
      budget_usd REAL NOT NULL,
      coins_vc INTEGER NOT NULL,
      est_views INTEGER NOT NULL,
      impressions_added INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_promoted_posts_post ON promoted_posts(post_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_promoted_posts_uid ON promoted_posts(uid, created_at DESC);

    CREATE TABLE IF NOT EXISTS creator_fan_subscriptions (
      id TEXT PRIMARY KEY,
      subscriber_uid TEXT NOT NULL,
      subscriber_handle TEXT NOT NULL,
      creator_handle TEXT NOT NULL,
      tier_name TEXT NOT NULL,
      price_usd REAL NOT NULL,
      creator_share_usd REAL NOT NULL,
      platform_share_usd REAL NOT NULL,
      status TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_fan_sub_pair ON creator_fan_subscriptions(subscriber_uid, lower(creator_handle));

    CREATE TABLE IF NOT EXISTS creator_shop_items (
      id TEXT PRIMARY KEY,
      creator_uid TEXT NOT NULL,
      creator_handle TEXT NOT NULL,
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      price_usd REAL NOT NULL,
      commission_pct INTEGER NOT NULL DEFAULT 80,
      sales_count INTEGER NOT NULL DEFAULT 0,
      media_emoji TEXT NOT NULL DEFAULT '🛍️',
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_shop_items_active ON creator_shop_items(active, created_at DESC);

    CREATE TABLE IF NOT EXISTS shop_orders (
      id TEXT PRIMARY KEY,
      item_id TEXT NOT NULL,
      buyer_uid TEXT NOT NULL,
      buyer_handle TEXT NOT NULL,
      creator_handle TEXT NOT NULL,
      price_usd REAL NOT NULL,
      creator_commission_usd REAL NOT NULL,
      platform_fee_usd REAL NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_shop_orders_buyer ON shop_orders(buyer_uid, created_at DESC);

    CREATE TABLE IF NOT EXISTS brand_campaigns (
      id TEXT PRIMARY KEY,
      brand_name TEXT NOT NULL,
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      payout_usd REAL NOT NULL,
      min_views INTEGER NOT NULL DEFAULT 100,
      status TEXT NOT NULL DEFAULT 'open'
    );

    CREATE TABLE IF NOT EXISTS brand_submissions (
      id TEXT PRIMARY KEY,
      campaign_id TEXT NOT NULL,
      uid TEXT NOT NULL,
      handle TEXT NOT NULL,
      post_id TEXT NOT NULL,
      brand_name TEXT NOT NULL,
      payout_usd REAL NOT NULL,
      platform_fee_usd REAL NOT NULL,
      status TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_brand_sub_user_camp ON brand_submissions(uid, campaign_id);

    CREATE TABLE IF NOT EXISTS payment_transactions (
      id TEXT PRIMARY KEY,
      uid TEXT NOT NULL,
      provider TEXT NOT NULL,
      reference TEXT NOT NULL UNIQUE,
      gateway_order_id TEXT,
      kind TEXT NOT NULL,
      package_id TEXT,
      amount REAL NOT NULL,
      currency TEXT NOT NULL,
      base_coins INTEGER NOT NULL DEFAULT 0,
      bonus_coins INTEGER NOT NULL DEFAULT 0,
      coins_purchased INTEGER NOT NULL DEFAULT 0,
      amount_kes REAL NOT NULL DEFAULT 0,
      usd_amount REAL NOT NULL DEFAULT 0,
      payment_status TEXT NOT NULL,
      verification_status TEXT NOT NULL,
      processed INTEGER NOT NULL DEFAULT 0,
      failure_reason TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_pay_tx_uid ON payment_transactions(uid, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_pay_tx_order ON payment_transactions(gateway_order_id);
    CREATE INDEX IF NOT EXISTS idx_pay_tx_status ON payment_transactions(payment_status, created_at DESC);

    CREATE TABLE IF NOT EXISTS wallet_transactions (
      id TEXT PRIMARY KEY,
      uid TEXT NOT NULL,
      transaction_type TEXT NOT NULL,
      amount REAL NOT NULL DEFAULT 0,
      currency TEXT NOT NULL DEFAULT 'KES',
      coin_amount INTEGER NOT NULL DEFAULT 0,
      bonus_coin_amount INTEGER NOT NULL DEFAULT 0,
      reference TEXT NOT NULL,
      provider TEXT NOT NULL,
      status TEXT NOT NULL,
      description TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_wallet_tx_uid ON wallet_transactions(uid, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_wallet_tx_ref ON wallet_transactions(reference);

    CREATE TABLE IF NOT EXISTS friendships (
      id TEXT PRIMARY KEY,
      requester_uid TEXT NOT NULL,
      requester_handle TEXT NOT NULL,
      requester_name TEXT NOT NULL DEFAULT '',
      target_uid TEXT NOT NULL,
      target_handle TEXT NOT NULL,
      target_name TEXT NOT NULL DEFAULT '',
      target_city TEXT NOT NULL DEFAULT '',
      target_bio TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pending',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_friendships_req ON friendships(requester_uid, status);
    CREATE INDEX IF NOT EXISTS idx_friendships_tgt ON friendships(target_uid, status);
    CREATE INDEX IF NOT EXISTS idx_friendships_tgt_handle ON friendships(lower(target_handle), status);

    CREATE TABLE IF NOT EXISTS contact_hash_directory (
      uid TEXT PRIMARY KEY,
      handle TEXT NOT NULL,
      phone_hash TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_contact_hash_digest ON contact_hash_directory(phone_hash);

    CREATE TABLE IF NOT EXISTS creator_earnings_ledger (
      id TEXT PRIMARY KEY,
      uid TEXT NOT NULL,
      handle TEXT NOT NULL,
      source_type TEXT NOT NULL,
      source_ref_id TEXT NOT NULL UNIQUE,
      gift_id TEXT,
      gift_name TEXT,
      quantity INTEGER NOT NULL DEFAULT 1,
      published_valuation_kes REAL NOT NULL DEFAULT 0,
      gross_kes REAL NOT NULL DEFAULT 0,
      creator_share_kes REAL NOT NULL DEFAULT 0,
      platform_share_kes REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'credited',
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_creator_ledger_uid ON creator_earnings_ledger(uid, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_creator_ledger_gift ON creator_earnings_ledger(uid, gift_id);

    CREATE TABLE IF NOT EXISTS platform_revenue_ledger (
      id TEXT PRIMARY KEY,
      source_type TEXT NOT NULL,
      source_ref_id TEXT NOT NULL UNIQUE,
      creator_uid TEXT NOT NULL,
      gross_kes REAL NOT NULL DEFAULT 0,
      platform_share_kes REAL NOT NULL DEFAULT 0,
      fee_kes REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'credited',
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_platform_ledger_created ON platform_revenue_ledger(created_at DESC);

    CREATE TABLE IF NOT EXISTS withdrawal_audit_logs (
      id TEXT PRIMARY KEY,
      withdrawal_id TEXT NOT NULL,
      reference TEXT NOT NULL,
      uid TEXT NOT NULL,
      actor_uid TEXT NOT NULL,
      actor_role TEXT NOT NULL,
      from_status TEXT NOT NULL,
      to_status TEXT NOT NULL,
      note TEXT NOT NULL,
      metadata_json TEXT,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_wd_audit_ref ON withdrawal_audit_logs(reference, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_wd_audit_uid ON withdrawal_audit_logs(uid, created_at DESC);

    CREATE TABLE IF NOT EXISTS user_subscriptions (
      uid TEXT PRIMARY KEY,
      subscription_id TEXT NOT NULL,
      plan_id TEXT,
      billing_cycle TEXT,
      price_kes REAL NOT NULL DEFAULT 0,
      currency TEXT NOT NULL DEFAULT 'KES',
      provider TEXT,
      provider_reference TEXT,
      provider_subscription_code TEXT,
      play_purchase_token TEXT,
      start_date TEXT,
      renewal_date TEXT,
      expiration_date TEXT,
      status TEXT NOT NULL DEFAULT 'free',
      canceled_at TEXT,
      auto_renew INTEGER NOT NULL DEFAULT 0,
      show_badge INTEGER NOT NULL DEFAULT 1,
      profile_theme TEXT NOT NULL DEFAULT 'default',
      profile_effect TEXT NOT NULL DEFAULT 'none',
      custom_tagline TEXT NOT NULL DEFAULT '',
      connection_categories_json TEXT NOT NULL DEFAULT '{}',
      connection_prefs_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_user_subs_status ON user_subscriptions(status, expiration_date);

    CREATE TABLE IF NOT EXISTS subscription_transactions (
      id TEXT PRIMARY KEY,
      uid TEXT NOT NULL,
      subscription_id TEXT NOT NULL,
      plan_id TEXT NOT NULL,
      billing_cycle TEXT NOT NULL,
      amount_kes REAL NOT NULL DEFAULT 0,
      usd_amount REAL NOT NULL DEFAULT 0,
      currency TEXT NOT NULL DEFAULT 'KES',
      provider TEXT NOT NULL,
      reference TEXT NOT NULL UNIQUE,
      gateway_order_id TEXT,
      play_purchase_token TEXT,
      event_type TEXT NOT NULL,
      status TEXT NOT NULL,
      failure_reason TEXT,
      verified_at TEXT,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_sub_tx_uid ON subscription_transactions(uid, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_sub_tx_play_token ON subscription_transactions(play_purchase_token);

    CREATE TABLE IF NOT EXISTS discover_boost_usage (
      id TEXT PRIMARY KEY,
      uid TEXT NOT NULL,
      usage_date TEXT NOT NULL,
      boost_type TEXT NOT NULL,
      session_id TEXT,
      target_filter TEXT,
      client_request_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      UNIQUE (uid, client_request_id)
    );
    CREATE INDEX IF NOT EXISTS idx_boost_usage_uid_date ON discover_boost_usage(uid, usage_date, created_at DESC);

    CREATE TABLE IF NOT EXISTS subscription_notifications (
      id TEXT PRIMARY KEY,
      uid TEXT NOT NULL,
      kind TEXT NOT NULL,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_sub_notifs_uid ON subscription_notifications(uid, created_at DESC);

    CREATE TABLE IF NOT EXISTS subscription_audit_logs (
      id TEXT PRIMARY KEY,
      actor_uid TEXT NOT NULL,
      actor_role TEXT NOT NULL,
      target_uid TEXT,
      action TEXT NOT NULL,
      details_json TEXT,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_sub_audit_created ON subscription_audit_logs(created_at DESC);

    CREATE TABLE IF NOT EXISTS profile_views (
      id TEXT PRIMARY KEY,
      viewer_uid TEXT NOT NULL,
      viewer_handle TEXT NOT NULL,
      viewer_name TEXT NOT NULL,
      target_uid TEXT NOT NULL,
      target_handle TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_profile_views_target ON profile_views(target_uid, lower(target_handle), created_at DESC);

    CREATE TABLE IF NOT EXISTS watch_history (
      id TEXT PRIMARY KEY,
      uid TEXT NOT NULL,
      post_id TEXT NOT NULL,
      creator_uid TEXT NOT NULL DEFAULT '',
      creator_handle TEXT NOT NULL DEFAULT '',
      creator_name TEXT NOT NULL DEFAULT '',
      caption TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL DEFAULT 'Creators',
      sound TEXT NOT NULL DEFAULT '',
      sound_id TEXT,
      media_url TEXT,
      poster_url TEXT,
      media_type TEXT,
      duration_sec REAL NOT NULL DEFAULT 0,
      completed INTEGER NOT NULL DEFAULT 0,
      watched_at TEXT NOT NULL,
      UNIQUE (uid, post_id)
    );
    CREATE INDEX IF NOT EXISTS idx_watch_history_uid_watched ON watch_history(uid, watched_at DESC);
    CREATE INDEX IF NOT EXISTS idx_watch_history_post ON watch_history(post_id, watched_at DESC);

    CREATE TABLE IF NOT EXISTS user_discovery_preferences (
      uid TEXT PRIMARY KEY,
      preferred_topics_json TEXT NOT NULL DEFAULT '[]',
      preferred_genres_json TEXT NOT NULL DEFAULT '[]',
      preferred_languages_json TEXT NOT NULL DEFAULT '[]',
      preferred_city TEXT NOT NULL DEFAULT '',
      discovery_enabled INTEGER NOT NULL DEFAULT 1,
      watch_history_paused INTEGER NOT NULL DEFAULT 0,
      show_in_match INTEGER NOT NULL DEFAULT 1,
      match_goal TEXT NOT NULL DEFAULT 'all',
      location_scope TEXT NOT NULL DEFAULT 'global',
      reset_epoch INTEGER NOT NULL DEFAULT 0,
      search_history_json TEXT NOT NULL DEFAULT '[]',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS user_content_feedback (
      id TEXT PRIMARY KEY,
      uid TEXT NOT NULL,
      target_type TEXT NOT NULL,
      target_id TEXT NOT NULL,
      target_handle TEXT NOT NULL DEFAULT '',
      action TEXT NOT NULL,
      reason TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      UNIQUE (uid, target_type, target_id, action)
    );
    CREATE INDEX IF NOT EXISTS idx_content_feedback_uid_action ON user_content_feedback(uid, action, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_content_feedback_uid_handle ON user_content_feedback(uid, lower(target_handle));

    CREATE TABLE IF NOT EXISTS recommendation_events (
      id TEXT PRIMARY KEY,
      uid TEXT NOT NULL DEFAULT '',
      surface TEXT NOT NULL,
      item_type TEXT NOT NULL,
      item_id TEXT NOT NULL,
      event_type TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_rec_events_surface_type ON recommendation_events(surface, event_type, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_rec_events_item ON recommendation_events(item_type, item_id);

    CREATE INDEX IF NOT EXISTS idx_social_posts_cat_created ON social_posts(category, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_follows_target_handle ON follows(lower(target_handle));
  `);

  // Safe non-destructive column migrations for existing .vybe-data/vybe.sqlite files
  ensureColumnExists(db, 'user_accounts', 'kyc_status', "TEXT NOT NULL DEFAULT 'unverified'");
  ensureColumnExists(db, 'user_accounts', 'kyc_legal_name', "TEXT NOT NULL DEFAULT ''");
  ensureColumnExists(db, 'user_accounts', 'kyc_id_last4', "TEXT NOT NULL DEFAULT ''");
  ensureColumnExists(db, 'user_accounts', 'kyc_phone', "TEXT NOT NULL DEFAULT ''");
  ensureColumnExists(db, 'user_accounts', 'kyc_country', "TEXT NOT NULL DEFAULT 'Kenya'");
  ensureColumnExists(db, 'user_accounts', 'kyc_submitted_at', 'TEXT');
  ensureColumnExists(db, 'user_accounts', 'kyc_verified_at', 'TEXT');
  ensureColumnExists(db, 'user_accounts', 'kyc_rejection_reason', 'TEXT');
  ensureColumnExists(db, 'user_accounts', 'avatar_url', "TEXT NOT NULL DEFAULT ''");
  ensureColumnExists(db, 'user_accounts', 'cover_url', "TEXT NOT NULL DEFAULT ''");
  ensureColumnExists(db, 'user_accounts', 'bio', "TEXT NOT NULL DEFAULT ''");
  ensureColumnExists(db, 'user_accounts', 'location', "TEXT NOT NULL DEFAULT ''");
  ensureColumnExists(db, 'user_accounts', 'website_url', "TEXT NOT NULL DEFAULT ''");
  ensureColumnExists(db, 'user_accounts', 'social_link', "TEXT NOT NULL DEFAULT ''");
  ensureColumnExists(db, 'user_accounts', 'interests_json', "TEXT NOT NULL DEFAULT '[]'");
  ensureColumnExists(db, 'user_accounts', 'verified', 'INTEGER NOT NULL DEFAULT 0');

  ensureColumnExists(db, 'social_posts', 'author_avatar_url', 'TEXT');
  ensureColumnExists(db, 'social_posts', 'sound_id', 'TEXT');
  ensureColumnExists(db, 'social_posts', 'sound_start_sec', 'REAL DEFAULT 0');
  ensureColumnExists(db, 'social_posts', 'sound_end_sec', 'REAL DEFAULT 0');
  ensureColumnExists(db, 'social_posts', 'video_volume', 'REAL DEFAULT 1');
  ensureColumnExists(db, 'social_posts', 'music_volume', 'REAL DEFAULT 0.8');
  ensureColumnExists(db, 'social_posts', 'media_id', 'TEXT');
  ensureColumnExists(db, 'social_posts', 'storage_path', 'TEXT');
  ensureColumnExists(db, 'social_posts', 'original_storage_path', 'TEXT');
  ensureColumnExists(db, 'social_posts', 'mime_type', 'TEXT');
  ensureColumnExists(db, 'social_posts', 'video_codec', 'TEXT');
  ensureColumnExists(db, 'social_posts', 'audio_codec', 'TEXT');
  ensureColumnExists(db, 'social_posts', 'duration_sec', 'REAL');
  ensureColumnExists(db, 'social_posts', 'file_size_bytes', 'INTEGER');
  ensureColumnExists(db, 'social_posts', 'video_status', "TEXT DEFAULT 'ready'");
  ensureColumnExists(db, 'social_posts', 'client_request_id', 'TEXT');

  ensureColumnExists(db, 'platform_sounds', 'artist', "TEXT NOT NULL DEFAULT ''");
  ensureColumnExists(db, 'platform_sounds', 'album', "TEXT NOT NULL DEFAULT ''");
  ensureColumnExists(db, 'platform_sounds', 'cover_url', "TEXT NOT NULL DEFAULT ''");
  ensureColumnExists(db, 'platform_sounds', 'description', "TEXT NOT NULL DEFAULT ''");
  ensureColumnExists(db, 'platform_sounds', 'genre', "TEXT NOT NULL DEFAULT 'Afrobeats'");
  ensureColumnExists(db, 'platform_sounds', 'tags_json', "TEXT NOT NULL DEFAULT '[]'");
  ensureColumnExists(db, 'platform_sounds', 'duration_sec', 'REAL NOT NULL DEFAULT 0');
  ensureColumnExists(db, 'platform_sounds', 'allow_reuse', 'INTEGER NOT NULL DEFAULT 1');
  ensureColumnExists(db, 'platform_sounds', 'rights_declared', 'INTEGER NOT NULL DEFAULT 1');
  ensureColumnExists(db, 'platform_sounds', 'plays_count', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumnExists(db, 'platform_sounds', 'unique_listeners_count', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumnExists(db, 'platform_sounds', 'saves_count', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumnExists(db, 'platform_sounds', 'moderation_status', "TEXT NOT NULL DEFAULT 'active'");
  ensureColumnExists(db, 'platform_sounds', 'copyright_reported', 'INTEGER NOT NULL DEFAULT 0');

  ensureColumnExists(db, 'payout_receipts', 'fee_kes', 'REAL NOT NULL DEFAULT 0');
  ensureColumnExists(db, 'payout_receipts', 'net_amount_kes', 'REAL NOT NULL DEFAULT 0');
  ensureColumnExists(db, 'payout_receipts', 'client_request_id', 'TEXT');
  ensureColumnExists(db, 'payout_receipts', 'channel_details_json', 'TEXT');
  ensureColumnExists(db, 'payout_receipts', 'fraud_flags_json', 'TEXT');
  ensureColumnExists(db, 'payout_receipts', 'kyc_snapshot_json', 'TEXT');
  ensureColumnExists(db, 'payout_receipts', 'provider_status', 'TEXT');
  ensureColumnExists(db, 'payout_receipts', 'reviewed_by_uid', 'TEXT');
  ensureColumnExists(db, 'payout_receipts', 'reviewed_by_handle', 'TEXT');
  ensureColumnExists(db, 'payout_receipts', 'reviewed_at', 'TEXT');
  ensureColumnExists(db, 'payout_receipts', 'failure_reason', 'TEXT');
  ensureColumnExists(db, 'payout_receipts', 'updated_at', 'TEXT');

  ensureColumnExists(db, 'direct_messages', 'message_type', "TEXT NOT NULL DEFAULT 'text'");
  ensureColumnExists(db, 'direct_messages', 'media_url', 'TEXT');
  ensureColumnExists(db, 'direct_messages', 'mime_type', 'TEXT');
  ensureColumnExists(db, 'direct_messages', 'file_name', 'TEXT');
  ensureColumnExists(db, 'direct_messages', 'file_size', 'INTEGER');
  ensureColumnExists(db, 'direct_messages', 'duration_sec', 'REAL');
  ensureColumnExists(db, 'direct_messages', 'client_request_id', 'TEXT');

  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_social_posts_author_req
      ON social_posts(author_uid, client_request_id)
      WHERE client_request_id IS NOT NULL;

    CREATE TABLE IF NOT EXISTS media_assets (
      id TEXT PRIMARY KEY,
      owner_uid TEXT NOT NULL,
      visibility TEXT NOT NULL DEFAULT 'public',
      kind TEXT NOT NULL,
      storage_path TEXT NOT NULL,
      original_storage_path TEXT,
      playback_url TEXT NOT NULL,
      thumbnail_path TEXT,
      thumbnail_url TEXT,
      original_name TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      size_bytes INTEGER NOT NULL,
      sha256 TEXT NOT NULL,
      video_codec TEXT,
      audio_codec TEXT,
      width INTEGER,
      height INTEGER,
      duration_sec REAL,
      transcoded INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'ready',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_media_assets_owner_hash
      ON media_assets(owner_uid, sha256, visibility);
    CREATE INDEX IF NOT EXISTS idx_media_assets_playback_url
      ON media_assets(playback_url);

    CREATE TABLE IF NOT EXISTS media_blobs (
      storage_path TEXT PRIMARY KEY,
      data BLOB NOT NULL,
      mime_type TEXT NOT NULL,
      size_bytes INTEGER NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS wallet_ledger (
      id TEXT PRIMARY KEY,
      uid TEXT NOT NULL,
      wallet_bucket TEXT NOT NULL,
      entry_type TEXT NOT NULL,
      delta_amount REAL NOT NULL,
      balance_after REAL NOT NULL,
      usd_equivalent REAL NOT NULL DEFAULT 0,
      reference TEXT NOT NULL,
      idempotency_key TEXT NOT NULL UNIQUE,
      metadata_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_wallet_ledger_uid ON wallet_ledger(uid, created_at DESC);

    CREATE TABLE IF NOT EXISTS call_sessions (
      id TEXT PRIMARY KEY,
      caller_uid TEXT NOT NULL,
      caller_handle TEXT NOT NULL,
      recipient_uid TEXT NOT NULL,
      recipient_handle TEXT NOT NULL,
      call_type TEXT NOT NULL,
      rate_vc_per_min REAL NOT NULL,
      free_trial_sec INTEGER NOT NULL DEFAULT 0,
      consent_confirmed INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'ringing',
      started_at TEXT NOT NULL,
      connected_at TEXT,
      last_billed_at TEXT,
      ended_at TEXT,
      billed_seconds INTEGER NOT NULL DEFAULT 0,
      total_charged_vc REAL NOT NULL DEFAULT 0,
      creator_share_vc REAL NOT NULL DEFAULT 0,
      platform_share_vc REAL NOT NULL DEFAULT 0,
      end_reason TEXT,
      metadata_json TEXT NOT NULL DEFAULT '{}'
    );
    CREATE INDEX IF NOT EXISTS idx_call_sessions_caller ON call_sessions(caller_uid, started_at DESC);
    CREATE INDEX IF NOT EXISTS idx_call_sessions_recipient ON call_sessions(recipient_uid, started_at DESC);
    CREATE INDEX IF NOT EXISTS idx_call_sessions_status ON call_sessions(status, started_at DESC);

    CREATE TABLE IF NOT EXISTS call_billing_events (
      id TEXT PRIMARY KEY,
      session_id TEXT NOT NULL REFERENCES call_sessions(id) ON DELETE CASCADE,
      idempotency_key TEXT NOT NULL UNIQUE,
      payer_uid TEXT NOT NULL,
      recipient_uid TEXT NOT NULL,
      elapsed_from_sec INTEGER NOT NULL,
      elapsed_to_sec INTEGER NOT NULL,
      vc_charged REAL NOT NULL,
      paid_vc_deducted REAL NOT NULL,
      bonus_vc_deducted REAL NOT NULL,
      creator_share_kes REAL NOT NULL,
      platform_share_kes REAL NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_call_billing_session ON call_billing_events(session_id, created_at ASC);

    CREATE TABLE IF NOT EXISTS vip_limit_requests (
      id TEXT PRIMARY KEY,
      uid TEXT NOT NULL,
      handle TEXT NOT NULL,
      requested_max_usd REAL NOT NULL,
      reason TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pending',
      reviewed_by_uid TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_vip_limit_uid ON vip_limit_requests(uid, created_at DESC);

    CREATE TABLE IF NOT EXISTS admin_audit_logs (
      id TEXT PRIMARY KEY,
      actor_uid TEXT NOT NULL,
      actor_handle TEXT NOT NULL,
      action TEXT NOT NULL,
      target_type TEXT NOT NULL,
      target_id TEXT NOT NULL,
      details_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_admin_audit_created ON admin_audit_logs(created_at DESC);

    CREATE UNIQUE INDEX IF NOT EXISTS idx_payout_uid_req
    ON payout_receipts(uid, client_request_id)
    WHERE client_request_id IS NOT NULL;

    CREATE UNIQUE INDEX IF NOT EXISTS idx_dm_sender_req
    ON direct_messages(sender_uid, client_request_id)
    WHERE client_request_id IS NOT NULL;
  `);

  ensureColumnExists(db, 'payment_transactions', 'requires_review', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumnExists(db, 'payment_transactions', 'review_status', "TEXT NOT NULL DEFAULT 'none'");
  ensureColumnExists(db, 'payment_transactions', 'reviewed_by_uid', 'TEXT');
  ensureColumnExists(db, 'payment_transactions', 'reviewed_at', 'TEXT');
  ensureColumnExists(db, 'user_accounts', 'vip_deposit_limit_usd', 'REAL NOT NULL DEFAULT 500');
  ensureColumnExists(db, 'user_accounts', 'e2ee_public_key_jwk', 'TEXT');
  ensureColumnExists(db, 'user_accounts', 'e2ee_signing_key_jwk', 'TEXT');
  ensureColumnExists(db, 'user_accounts', 'e2ee_key_fingerprint', 'TEXT');

  ensureColumnExists(db, 'biometric_profiles', 'public_key_spki', 'TEXT');
  ensureColumnExists(db, 'biometric_profiles', 'public_key_alg', 'INTEGER');
  ensureColumnExists(db, 'biometric_profiles', 'failed_attempts', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumnExists(db, 'biometric_profiles', 'locked_until', 'TEXT');
  ensureColumnExists(db, 'biometric_profiles', 'totp_enabled', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumnExists(db, 'biometric_profiles', 'totp_secret_enc', 'TEXT');
  ensureColumnExists(db, 'biometric_profiles', 'totp_recovery_hashes_json', 'TEXT');

  ensureColumnExists(db, 'direct_messages', 'conversation_id', 'TEXT');
  ensureColumnExists(db, 'direct_messages', 'recipient_uid', 'TEXT');
  ensureColumnExists(db, 'direct_messages', 'delivery_status', "TEXT NOT NULL DEFAULT 'sent'");
  ensureColumnExists(db, 'direct_messages', 'read_status', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumnExists(db, 'direct_messages', 'delivered_at', 'TEXT');
  ensureColumnExists(db, 'direct_messages', 'read_at', 'TEXT');
  ensureColumnExists(db, 'direct_messages', 'e2ee_version', 'TEXT');
  ensureColumnExists(db, 'direct_messages', 'e2ee_sender_pub_jwk', 'TEXT');
  ensureColumnExists(db, 'direct_messages', 'e2ee_iv', 'TEXT');
  ensureColumnExists(db, 'direct_messages', 'e2ee_mac', 'TEXT');
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_dm_recipient_uid ON direct_messages(recipient_uid, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_dm_conversation_id ON direct_messages(conversation_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_dm_recipient_handle ON direct_messages(lower(recipient_handle));
  `);

  ensureColumnExists(db, 'wallet_ledger', 'prev_hash', 'TEXT');
  ensureColumnExists(db, 'wallet_ledger', 'entry_hash', 'TEXT');
  ensureColumnExists(db, 'admin_audit_logs', 'prev_hash', 'TEXT');
  ensureColumnExists(db, 'admin_audit_logs', 'entry_hash', 'TEXT');

  db.exec(`
    CREATE TABLE IF NOT EXISTS private_media_files (
      file_id TEXT PRIMARY KEY,
      owner_uid TEXT NOT NULL,
      owner_handle TEXT NOT NULL,
      thread_id TEXT,
      recipient_uid TEXT,
      recipient_handle TEXT,
      storage_filename TEXT NOT NULL,
      original_name TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      size_bytes INTEGER NOT NULL,
      e2ee_encrypted INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_private_media_owner ON private_media_files(owner_uid, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_private_media_thread ON private_media_files(thread_id);
  `);
  ensureColumnExists(db, 'private_media_files', 'recipient_uid', 'TEXT');

  dbInstance = db;
  dbInstancePath = targetDbPath;
  return db;
}

export function runInSqlTransaction<T>(fn: () => T): T {
  const db = getSqlDb();
  const isOuter = txDepth === 0;
  if (isOuter) {
    db.exec('BEGIN IMMEDIATE');
  }
  txDepth += 1;
  try {
    const result = fn();
    txDepth -= 1;
    if (isOuter) {
      db.exec('COMMIT');
    }
    return result;
  } catch (err) {
    txDepth -= 1;
    if (isOuter) {
      try {
        db.exec('ROLLBACK');
      } catch {
        // ignore rollback error
      }
    }
    throw err;
  }
}

export function resetSqlDbForTest() {
  if (dbInstance) {
    try {
      dbInstance.close();
    } catch {
      // ignore close error
    }
    dbInstance = null;
    txDepth = 0;
  }
}
