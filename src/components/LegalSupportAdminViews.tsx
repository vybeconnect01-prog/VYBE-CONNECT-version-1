import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Bell,
  Box,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Coins,
  Compass,
  Crown,
  Download,
  Eye,
  FileCheck2,
  FileText,
  Flag,
  Gift,
  HelpCircle,
  History,
  KeyRound,
  Lock,
  LogIn,
  LogOut,
  Mail,
  Music2,
  Pencil,
  PlayCircle,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Settings,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Sparkles,
  Trash2,
  TrendingUp,
  Upload,
  UserPlus,
  Users,
  Wifi,
} from 'lucide-react';
import {
  DEFAULT_ECONOMY_CONFIG,
  DEFAULT_GIFT_CATEGORY_CONFIGS,
  formatGiftValuation,
  formatKesAmount,
  formatKesCurrency,
  formatUsdAmount,
  formatVc,
  internalUnitToUsd,
} from '../data/giftCatalogue';
import {
  COMMUNITY_GUIDELINES_SUMMARY,
  PRIVACY_POLICY_SUMMARY,
  SUPPORT_EMAILS,
  TERMS_AND_CONDITIONS,
  TERMS_META,
} from '../data/legalDocuments';
import { COIN_PACKAGES, HELP_FAQS } from '../data/seedData';
import { uploadMediaWithFallback } from '../lib/mediaUpload';
import { adminSetUserVerifiedInFirestore } from '../lib/vybeFirestore';
import { VerifiedBadge } from './VerifiedBadge';
import { isOfficialVybeAccount } from '../utils/verification';
import {
  AdminAuditLogRecord,
  AdminDiscoveryAnalytics,
  AdminFinancialRangePreset,
  AdminFinancialReport,
  AdminPremiumOverview,
  AdminUserRecord,
  CoinPackage,
  EconomyConfig,
  GiftAnimationType,
  GiftCategoryConfig,
  GiftRarity,
  GiftSoundEffect,
  GiftTier,
  LedgerTransaction,
  ModerationReport,
  PremiumPlanConfig,
  ServerPaymentTransactionRecord,
  StoredPlatformSound,
  SupportTicket,
  UserProfile,
  UserSubscriptionState,
  VipLimitRequestRecord,
  VybePost,
  WithdrawalAuditLog,
  WithdrawalRecord,
  WithdrawalStatus,
  normalizeWithdrawalStatus,
} from '../types/vybe';
import { GiftArtwork } from './GiftArtwork';
import { VybePremiumBadge } from './VybePremiumBadge';

function renderTextWithClickableContacts(text: string): React.ReactNode {
  const tokenRe = /(vybepaymentshq@gmail\.com|vybeconnect01@gmail\.com|https:\/\/vybeconnect\.app)/gi;
  const parts = text.split(tokenRe);
  if (parts.length <= 1) return text;
  return parts.map((part, idx) => {
    const lower = part.toLowerCase();
    if (lower === 'vybepaymentshq@gmail.com') {
      return (
        <a
          key={idx}
          href={`mailto:${SUPPORT_EMAILS.payments}`}
          className="text-vybeCyan font-semibold underline hover:text-white"
        >
          {SUPPORT_EMAILS.payments}
        </a>
      );
    }
    if (lower === 'vybeconnect01@gmail.com') {
      return (
        <a
          key={idx}
          href={`mailto:${SUPPORT_EMAILS.general}`}
          className="text-vybeCyan font-semibold underline hover:text-white"
        >
          {SUPPORT_EMAILS.general}
        </a>
      );
    }
    if (lower === 'https://vybeconnect.app') {
      return (
        <a
          key={idx}
          href="https://vybeconnect.app"
          target="_blank"
          rel="noopener noreferrer"
          className="text-vybeCyan font-semibold underline hover:text-white"
        >
          {part}
        </a>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function withdrawalStatusBadgeClass(status: WithdrawalStatus): string {
  switch (status) {
    case 'completed':
      return 'bg-emerald-500/20 text-emerald-300 border-emerald-500/35';
    case 'processing':
      return 'bg-sky-500/20 text-sky-300 border-sky-500/35';
    case 'under_review':
      return 'bg-amber-500/20 text-amber-300 border-amber-500/35';
    case 'failed':
      return 'bg-red-500/20 text-red-300 border-red-500/35';
    case 'reversed':
      return 'bg-rose-500/20 text-rose-300 border-rose-500/35';
    default:
      return 'bg-purple-500/20 text-purple-200 border-purple-500/35';
  }
}

/* ================= 1. LEGAL & SAFETY PORTAL VIEW ================= */
export function LegalPortalView({
  embedded = false,
  initialDoc = 'terms',
}: {
  embedded?: boolean;
  initialDoc?: 'terms' | 'privacy' | 'guidelines' | 'monetisation';
}) {
  const [activeDoc, setActiveDoc] = useState<
    'terms' | 'privacy' | 'guidelines' | 'monetisation'
  >(initialDoc);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    setActiveDoc(initialDoc);
  }, [initialDoc]);

  const q = searchQuery.trim().toLowerCase();
  const filteredTerms = TERMS_AND_CONDITIONS.filter(
    (s) =>
      !q ||
      s.title.toLowerCase().includes(q) ||
      s.paragraphs.some((p) => p.toLowerCase().includes(q)) ||
      (s.bullets ?? []).some((b) => b.toLowerCase().includes(q))
  );

  const content = (
    <div className={embedded ? 'space-y-5' : 'max-w-4xl mx-auto space-y-5'}>
      {!embedded && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display font-extrabold text-xl lg:text-2xl text-white flex items-center gap-2">
              <Lock className="w-5 h-5 text-vybeCyan" />
              <span>Legal &amp; Safety Portal</span>
            </h1>
            <p className="text-xs text-zinc-400 mt-0.5">
              {TERMS_META.platform} · Version {TERMS_META.version} · Effective{' '}
              {TERMS_META.effectiveDate} · Governing Law: {TERMS_META.governingLaw}
            </p>
          </div>
          <div className="text-xs text-zinc-400 font-mono text-right space-y-0.5">
            <div>
              General Support:{' '}
              <a
                href={`mailto:${SUPPORT_EMAILS.general}`}
                className="text-vybeCyan underline hover:text-white"
              >
                {SUPPORT_EMAILS.general}
              </a>
            </div>
            <div>
              Payment Support:{' '}
              <a
                href={`mailto:${SUPPORT_EMAILS.payments}`}
                className="text-vybeCyan underline hover:text-white"
              >
                {SUPPORT_EMAILS.payments}
              </a>
            </div>
          </div>
        </div>
      )}

        {/* Policy Tabs */}
        <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
          {[
            { id: 'terms' as const, label: 'Terms & Conditions (28 Sections)' },
            { id: 'privacy' as const, label: 'Privacy Policy (DPA 2019)' },
            { id: 'guidelines' as const, label: 'Community Guidelines' },
            { id: 'monetisation' as const, label: 'Creator Monetisation (70/30)' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveDoc(tab.id)}
              className={`px-3.5 py-2 min-h-[38px] rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer transition ${
                activeDoc === tab.id
                  ? 'bg-vybePurple text-white'
                  : 'bg-card border border-white/10 text-zinc-300 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {activeDoc === 'terms' && (
          <div className="space-y-4">
            <div className="relative">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search Terms & Conditions (e.g. Vybe Coins, Kenya, Paystack, 18)..."
                className="w-full bg-card border border-white/10 rounded-xl py-2.5 pl-10 pr-4 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-vybeCyan"
              />
            </div>

            <div className="bg-card border border-white/10 rounded-2xl p-5 space-y-6">
              <div className="border-b border-white/10 pb-4">
                <h2 className="font-display font-extrabold text-base text-white">
                  VYBE CONNECT — TERMS AND CONDITIONS
                </h2>
                <p className="text-xs text-zinc-400 mt-1">
                  {TERMS_META.tagline} · Official Website:{' '}
                  {renderTextWithClickableContacts(TERMS_META.website)}
                </p>
              </div>

              {filteredTerms.map((sec) => (
                <article key={sec.number} className="space-y-2">
                  <h3 className="font-display font-bold text-sm text-vybeCyan">
                    {sec.number}. {sec.title}
                  </h3>
                  {sec.paragraphs.map((p, i) => (
                    <p key={i} className="text-xs text-zinc-200 leading-relaxed">
                      {renderTextWithClickableContacts(p)}
                    </p>
                  ))}
                  {sec.bullets && (
                    <ul className="list-disc list-inside space-y-1 text-xs text-zinc-300 pl-1">
                      {sec.bullets.map((b, i) => (
                        <li key={i}>{renderTextWithClickableContacts(b)}</li>
                      ))}
                    </ul>
                  )}
                </article>
              ))}

              <div className="pt-4 border-t border-white/10 text-xs text-zinc-300 space-y-1.5">
                <div className="font-bold text-white">FINAL USER ACCEPTANCE</div>
                <p>
                  By selecting the agreement checkbox and creating an account, you confirm that you have read these Terms and Conditions, agree to follow platform policies, meet the 18+ age requirement, and understand virtual currency and creator monetisation rules.
                </p>
                <p className="text-zinc-400 pt-1">
                  © 2026 VYBE CONNECT. ALL RIGHTS RESERVED. · General:{' '}
                  <a
                    href={`mailto:${SUPPORT_EMAILS.general}`}
                    className="text-vybeCyan underline hover:text-white"
                  >
                    {SUPPORT_EMAILS.general}
                  </a>{' '}
                  · Payments:{' '}
                  <a
                    href={`mailto:${SUPPORT_EMAILS.payments}`}
                    className="text-vybeCyan underline hover:text-white"
                  >
                    {SUPPORT_EMAILS.payments}
                  </a>
                </p>
              </div>
            </div>
          </div>
        )}

        {activeDoc === 'privacy' && (
          <div className="bg-card border border-white/10 rounded-2xl p-5 space-y-4">
            <h2 className="font-display font-bold text-base text-white">
              Privacy Policy &amp; Kenya Data Protection Act, 2019
            </h2>
            {PRIVACY_POLICY_SUMMARY.map((item) => (
              <div
                key={item.title}
                className="bg-surface border border-white/10 rounded-xl p-4"
              >
                <div className="text-xs font-bold text-vybeCyan">{item.title}</div>
                <p className="text-xs text-zinc-300 mt-1 leading-relaxed">
                  {renderTextWithClickableContacts(item.detail)}
                </p>
              </div>
            ))}
          </div>
        )}

        {activeDoc === 'guidelines' && (
          <div className="bg-card border border-white/10 rounded-2xl p-5 space-y-3">
            <h2 className="font-display font-bold text-base text-white">
              Community Guidelines
            </h2>
            <ul className="space-y-2.5">
              {COMMUNITY_GUIDELINES_SUMMARY.map((item) => (
                <li
                  key={item}
                  className="flex items-start gap-2.5 text-xs text-zinc-200 leading-relaxed"
                >
                  <CheckCircle2 className="w-4 h-4 text-vybeCyan shrink-0 mt-0.5" />
                  <span>{renderTextWithClickableContacts(item)}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {activeDoc === 'monetisation' && (
          <div className="bg-card border border-white/10 rounded-2xl p-5 space-y-3">
            <h2 className="font-display font-bold text-base text-white">
              Creator Monetisation Policy (70% Creator / 30% Vybe Connect)
            </h2>
            <p className="text-xs text-zinc-300 leading-relaxed">
              Eligible creators aged 18+ earn 70% of qualifying monetary virtual gift revenue calculated in KES using each gift&apos;s published valuation, while Vybe Connect retains 30% to support platform infrastructure, moderation, and payment processing. Purchased VC and Promotional Bonus VC are strictly non-withdrawable. For payout or billing queries, contact{' '}
              <a
                href={`mailto:${SUPPORT_EMAILS.payments}`}
                className="text-vybeCyan font-semibold underline hover:text-white"
              >
                {SUPPORT_EMAILS.payments}
              </a>
              .
            </p>
            <div className="bg-surface border border-white/10 rounded-xl p-4 text-xs text-zinc-200 space-y-1">
              <div className="font-bold text-vybeCyan">Illustrative Example (KES 10,000 Published Gift Value)</div>
              <div>Creator Share (70%): KES 7,000</div>
              <div>Vybe Connect Commission (30%): KES 3,000</div>
            </div>
          </div>
        )}
    </div>
  );

  if (embedded) return content;

  return (
    <section className="w-full h-full overflow-y-auto no-scrollbar bg-obsidian pt-5 pb-24 lg:pb-8 px-4 lg:px-8">
      {content}
    </section>
  );
}

/* ================= 2. SETTINGS & UNIFIED HELP & SAFETY VIEWS ================= */
interface HelpAndSafetyViewProps {
  initialTab?: 'support' | 'legal';
  initialLegalDoc?: 'terms' | 'privacy' | 'guidelines' | 'monetisation';
  tickets: SupportTicket[];
  onSubmitTicket: (payload: {
    category: string;
    subject: string;
    message: string;
  }) => void;
}

export function HelpAndSafetyView({
  initialTab = 'support',
  initialLegalDoc = 'terms',
  tickets,
  onSubmitTicket,
}: HelpAndSafetyViewProps) {
  const [tab, setTab] = useState<'support' | 'legal'>(initialTab);
  const [category, setCategory] = useState('Payment Assistance');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const handleTicketSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !message.trim()) return;
    onSubmitTicket({
      category,
      subject: subject.trim(),
      message: message.trim(),
    });
    setSubject('');
    setMessage('');
  };

  return (
    <section className="w-full h-full overflow-y-auto no-scrollbar bg-obsidian pt-5 pb-24 lg:pb-8 px-4 lg:px-8">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
          <div className="min-w-0">
            <h1 className="font-display font-extrabold text-xl lg:text-2xl text-white flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0" />
              <span>Help &amp; Safety</span>
            </h1>
            <p className="text-xs text-zinc-400 mt-0.5">
              Customer support tickets, FAQs, privacy policy, and platform legal terms · General:{' '}
              <a
                href={`mailto:${SUPPORT_EMAILS.general}`}
                className="text-vybeCyan underline hover:text-white"
              >
                {SUPPORT_EMAILS.general}
              </a>{' '}
              · Payments:{' '}
              <a
                href={`mailto:${SUPPORT_EMAILS.payments}`}
                className="text-vybeCyan underline hover:text-white"
              >
                {SUPPORT_EMAILS.payments}
              </a>
            </p>
          </div>

          <div
            className="inline-flex items-center gap-1 p-1 rounded-xl bg-card border border-white/10 shrink-0"
            role="tablist"
            aria-label="Help and Safety sections"
          >
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'support'}
              onClick={() => setTab('support')}
              className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition ${
                tab === 'support'
                  ? 'bg-vybePurple text-white'
                  : 'text-zinc-300 hover:text-white'
              }`}
            >
              <HelpCircle className="w-3.5 h-3.5 shrink-0" />
              <span>Support &amp; FAQs</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'legal'}
              onClick={() => setTab('legal')}
              className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition ${
                tab === 'legal'
                  ? 'bg-vybePurple text-white'
                  : 'text-zinc-300 hover:text-white'
              }`}
            >
              <Lock className="w-3.5 h-3.5 shrink-0" />
              <span>Legal &amp; Policies</span>
            </button>
          </div>
        </div>

        {tab === 'support' ? (
          <div className="space-y-5">
            {/* Contact Us Email Channels */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="bg-card border border-vybeCyan/30 rounded-2xl p-4 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-extrabold text-vybeCyan flex items-center gap-1.5">
                    <Coins className="w-4 h-4 shrink-0" />
                    <span>Payment &amp; Withdrawal Support</span>
                  </div>
                  <span className="text-[10px] font-bold text-emerald-300 uppercase">Billing Desk</span>
                </div>
                <p className="text-xs text-zinc-300 leading-relaxed">
                  For coin purchase issues, Paystack or PayPal failures, missing coins, wallet balance problems, refund requests, duplicate payments, and creator withdrawal payouts.
                </p>
                <a
                  href={`mailto:${SUPPORT_EMAILS.payments}?subject=${encodeURIComponent('Vybe Connect Payment Support')}`}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-vybeCyan/15 border border-vybeCyan/35 text-xs font-bold text-vybeCyan hover:bg-vybeCyan/25 transition"
                >
                  <Mail className="w-3.5 h-3.5 shrink-0" />
                  <span>{SUPPORT_EMAILS.payments}</span>
                </a>
              </div>

              <div className="bg-card border border-vybePurple/35 rounded-2xl p-4 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-extrabold text-white flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-vybePurple shrink-0" />
                    <span>General Complaints &amp; Safety Support</span>
                  </div>
                  <span className="text-[10px] font-bold text-zinc-300 uppercase">Customer Care</span>
                </div>
                <p className="text-xs text-zinc-300 leading-relaxed">
                  For account and login issues, profile problems, reporting users, harassment or content complaints, technical bugs, and general customer assistance.
                </p>
                <a
                  href={`mailto:${SUPPORT_EMAILS.general}?subject=${encodeURIComponent('Vybe Connect Customer Support')}`}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-vybePurple/20 border border-vybePurple/40 text-xs font-bold text-white hover:bg-vybePurple/30 transition"
                >
                  <Mail className="w-3.5 h-3.5 text-vybeCyan shrink-0" />
                  <span>{SUPPORT_EMAILS.general}</span>
                </a>
              </div>
            </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="bg-card border border-white/10 rounded-2xl p-5 space-y-3">
              <h2 className="font-display font-bold text-sm text-white">
                Frequently Asked Questions
              </h2>
              <div className="space-y-3">
                {HELP_FAQS.map((faq) => (
                  <div
                    key={faq.q}
                    className="bg-surface border border-white/10 rounded-xl p-3.5"
                  >
                    <div className="text-xs font-bold text-vybeCyan">{faq.q}</div>
                    <p className="text-xs text-zinc-300 mt-1 leading-relaxed">
                      {renderTextWithClickableContacts(faq.a)}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-4">
              <form
                onSubmit={handleTicketSubmit}
                className="bg-card border border-white/10 rounded-2xl p-5 space-y-3"
              >
                <h2 className="font-display font-bold text-sm text-white">
                  Submit Support Request or Complaint
                </h2>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full bg-surface border border-white/10 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-vybeCyan"
                >
                  <option value="Payment Assistance">Payment Assistance (Paystack / PayPal / Coins)</option>
                  <option value="Withdrawal Support">Creator Earnings &amp; Withdrawal Support</option>
                  <option value="Account Recovery">Account &amp; Login Recovery</option>
                  <option value="Harassment or Content Complaint">Harassment / User / Content Complaint</option>
                  <option value="Moderation Appeal">Moderation Appeal</option>
                  <option value="Technical Support">Technical Support</option>
                </select>
                {(() => {
                  const isPaymentCat =
                    category === 'Payment Assistance' || category === 'Withdrawal Support';
                  const directEmail = isPaymentCat
                    ? SUPPORT_EMAILS.payments
                    : SUPPORT_EMAILS.general;
                  return (
                    <div className="p-2.5 rounded-xl bg-surface border border-white/10 text-[11px] text-zinc-300">
                      Direct email desk for <strong>{category}</strong>:{' '}
                      <a
                        href={`mailto:${directEmail}?subject=${encodeURIComponent(
                          `[${category}] ${subject || 'Support Request'}`
                        )}`}
                        className="text-vybeCyan font-bold underline hover:text-white"
                      >
                        {directEmail}
                      </a>
                    </div>
                  );
                })()}
                <input
                  type="text"
                  required
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Subject..."
                  className="w-full bg-surface border border-white/10 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-vybeCyan"
                />
                <textarea
                  required
                  rows={3}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Describe your issue or appeal details..."
                  className="w-full bg-surface border border-white/10 rounded-xl p-3 text-xs text-white focus:outline-none focus:border-vybeCyan resize-none"
                />
                <button
                  type="submit"
                  className="w-full py-2.5 min-h-[42px] rounded-xl bg-vybePurple text-white font-extrabold text-xs cursor-pointer"
                >
                  Create Support Ticket
                </button>
              </form>

              {tickets.length > 0 && (
                <div className="bg-card border border-white/10 rounded-2xl p-4 space-y-2.5">
                  <h3 className="text-xs font-bold text-zinc-300">
                    Your Support Tickets
                  </h3>
                  {tickets.map((t) => (
                    <div
                      key={t.id}
                      className="bg-surface border border-white/10 rounded-xl p-3 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-white truncate">
                          {t.subject}
                        </div>
                        <div className="text-[11px] text-zinc-400 font-mono">
                          {t.referenceCode} · {t.category}
                        </div>
                      </div>
                      <span className="text-[11px] font-bold text-vybeCyan capitalize shrink-0">
                        {t.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
          </div>
        ) : (
          <LegalPortalView embedded initialDoc={initialLegalDoc} />
        )}
      </div>
    </section>
  );
}

export type LegalDocSection = 'terms' | 'privacy' | 'guidelines' | 'monetisation';

interface SettingsAndHelpViewProps {
  mode: 'settings' | 'help';
  user: UserProfile;
  isAuthenticated?: boolean;
  userEmail?: string | null;
  emailVerified?: boolean;
  onResendEmailVerification?: () => Promise<void> | void;
  onCheckEmailVerification?: () => Promise<void> | void;
  onSendPasswordReset?: (email: string) => Promise<{ ok: boolean; message: string }>;
  tickets: SupportTicket[];
  premiumState?: UserSubscriptionState | null;
  onOpenPremium?: () => void;
  gatewayHealth?: {
    paystackConfigured?: boolean;
    paypalConfigured?: boolean;
    googlePlayComingSoon?: boolean;
  } | null;
  biometricEnabled?: boolean;
  dataSaverEnabled?: boolean;
  storageUsageLabel?: string;
  onUpdatePrivacy: (patch: {
    allowMessagesFrom: UserProfile['allowMessagesFrom'];
    profileVisibility: UserProfile['profileVisibility'];
    language: string;
  }) => void;
  onSubmitTicket: (payload: {
    category: string;
    subject: string;
    message: string;
  }) => void;
  onOpenLegal: (doc?: LegalDocSection) => void;
  onOpenHelpAndSafety?: () => void;
  onOpenEditProfile?: () => void;
  onOpenBiometricSecurity?: () => void;
  onOpenNotifications?: () => void;
  onFreeUpSpace?: () => string | void;
  onToggleDataSaver?: (enabled: boolean) => void;
  onReportProblem?: () => void;
  onInviteFriends?: () => void;
  onOpenWatchHistory?: () => void;
  onOpenDiscoveryPreferences?: () => void;
  onClearWatchHistory?: () => void;
  onResetRecommendations?: () => void;
  watchHistoryPaused?: boolean;
  blockedAccountsCount?: number;
  onExportPrivacyData?: () => Promise<void> | void;
  onDeleteAccount?: () => Promise<void> | void;
  onOpenAuth?: () => void;
  onSignOut?: () => void;
}

export function SettingsAndHelpView({
  mode,
  user,
  isAuthenticated = false,
  userEmail = null,
  emailVerified = true,
  onResendEmailVerification,
  onCheckEmailVerification,
  onSendPasswordReset,
  tickets,
  premiumState = null,
  onOpenPremium,
  gatewayHealth = null,
  biometricEnabled = false,
  dataSaverEnabled = false,
  storageUsageLabel = 'Cached media & preferences',
  onUpdatePrivacy,
  onSubmitTicket,
  onOpenLegal,
  onOpenHelpAndSafety,
  onOpenEditProfile,
  onOpenBiometricSecurity,
  onOpenNotifications,
  onFreeUpSpace,
  onToggleDataSaver,
  onReportProblem,
  onInviteFriends,
  onOpenWatchHistory,
  onOpenDiscoveryPreferences,
  onClearWatchHistory,
  onResetRecommendations,
  watchHistoryPaused = false,
  blockedAccountsCount = 0,
  onExportPrivacyData,
  onDeleteAccount,
  onOpenAuth,
  onSignOut,
}: SettingsAndHelpViewProps) {
  const [allowMessagesFrom, setAllowMessagesFrom] = useState(user.allowMessagesFrom);
  const [profileVisibility, setProfileVisibility] = useState(user.profileVisibility);
  const [language, setLanguage] = useState(user.language);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [securityOpen, setSecurityOpen] = useState(false);
  const [freedLabel, setFreedLabel] = useState<string | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [privacyActionBusy, setPrivacyActionBusy] = useState(false);

  useEffect(() => {
    setAllowMessagesFrom(user.allowMessagesFrom);
    setProfileVisibility(user.profileVisibility);
    setLanguage(user.language);
  }, [user.allowMessagesFrom, user.profileVisibility, user.language]);

  if (mode === 'help') {
    return (
      <HelpAndSafetyView
        initialTab="support"
        tickets={tickets}
        onSubmitTicket={onSubmitTicket}
      />
    );
  }

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdatePrivacy({ allowMessagesFrom, profileVisibility, language });
    setPrivacyOpen(false);
  };

  const handleClearCache = () => {
    const res = onFreeUpSpace?.();
    if (typeof res === 'string' && res.trim()) {
      setFreedLabel(res);
    } else {
      setFreedLabel('Cache cleared');
    }
  };

  return (
    <section className="w-full h-full overflow-y-auto no-scrollbar bg-obsidian pt-5 pb-24 lg:pb-8 px-4 lg:px-8">
      <div className="max-w-2xl mx-auto space-y-5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h1 className="font-display font-extrabold text-xl lg:text-2xl text-white flex items-center gap-2">
              <Settings className="w-5 h-5 text-vybeCyan" />
              <span>Settings</span>
            </h1>
            <p className="text-xs text-zinc-400 mt-0.5">
              Account, privacy, policies, data usage, and quick actions
            </p>
          </div>
          {isAuthenticated && (
            <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/5 border border-white/10 text-[11px] text-zinc-300">
              <span className="font-semibold text-white truncate max-w-[140px]">
                {user.handle}
              </span>
              <VybePremiumBadge
                active={Boolean(premiumState?.entitlements?.isActive)}
                showBadge={Boolean(premiumState?.entitlements?.isActive)}
                size="xs"
              />
            </div>
          )}
        </div>

        {/* SECTION 1: ACCOUNT */}
        <div className="space-y-2">
          <h2 className="px-1 text-[11px] font-extrabold tracking-widest uppercase text-zinc-400">
            Account
          </h2>
          <div className="bg-card border border-white/10 rounded-2xl overflow-hidden divide-y divide-white/8">
            <button
              type="button"
              onClick={() => onOpenEditProfile?.()}
              className="w-full px-4 py-3.5 min-h-[54px] flex items-center justify-between gap-3 hover:bg-white/[0.03] transition cursor-pointer text-left"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-vybePurple/15 border border-vybePurple/30 flex items-center justify-center shrink-0">
                  <Pencil className="w-4 h-4 text-vybePurple" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white">Edit Profile</div>
                  <div className="text-[11px] text-zinc-400 truncate">
                    {user.name} · {user.handle}
                  </div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-zinc-500 shrink-0" />
            </button>

            <div>
              <button
                type="button"
                onClick={() => setSecurityOpen((o) => !o)}
                aria-expanded={securityOpen}
                className="w-full px-4 py-3.5 min-h-[54px] flex items-center justify-between gap-3 hover:bg-white/[0.03] transition cursor-pointer text-left"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0">
                    <KeyRound className="w-4 h-4 text-emerald-400" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white">Security</div>
                    <div className="text-[11px] text-zinc-400 truncate">
                      {biometricEnabled
                        ? 'Biometric passkey lock enabled'
                        : isAuthenticated
                        ? userEmail || 'Signed in with encrypted session'
                        : 'Sign in or configure passkey lock'}
                    </div>
                  </div>
                </div>
                <ChevronDown
                  className={`w-4 h-4 text-zinc-500 shrink-0 transition-transform ${
                    securityOpen ? 'rotate-180 text-vybeCyan' : ''
                  }`}
                />
              </button>

              {securityOpen && (
                <div className="px-4 pb-4 pt-2 bg-surface/60 border-t border-white/8 space-y-3">
                  {isAuthenticated && userEmail && (
                    <div className="text-[11px] text-zinc-300 flex items-center justify-between gap-2">
                      <span>Email Verification ({userEmail})</span>
                      <span
                        className={`font-bold ${
                          emailVerified ? 'text-emerald-400' : 'text-amber-300'
                        }`}
                      >
                        {emailVerified ? 'Verified' : 'Pending verification'}
                      </span>
                    </div>
                  )}
                  <div className="text-[11px] text-zinc-300 flex items-center justify-between gap-2">
                    <span>Biometric &amp; Passkey Lock</span>
                    <span
                      className={`font-bold ${
                        biometricEnabled ? 'text-emerald-400' : 'text-zinc-400'
                      }`}
                    >
                      {biometricEnabled ? 'Enabled' : 'Not configured'}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {isAuthenticated && !emailVerified && onResendEmailVerification && (
                      <button
                        type="button"
                        onClick={() => void onResendEmailVerification()}
                        className="px-3.5 py-2 min-h-[38px] rounded-xl bg-vybeCyan/15 border border-vybeCyan/35 text-xs font-bold text-vybeCyan hover:bg-vybeCyan/25 transition cursor-pointer"
                      >
                        Resend Verification Email
                      </button>
                    )}
                    {isAuthenticated && !emailVerified && onCheckEmailVerification && (
                      <button
                        type="button"
                        onClick={() => void onCheckEmailVerification()}
                        className="px-3.5 py-2 min-h-[38px] rounded-xl bg-white/10 border border-white/15 text-xs font-bold text-white hover:bg-white/15 transition cursor-pointer"
                      >
                        Refresh Verification Status
                      </button>
                    )}
                    {isAuthenticated && userEmail && onSendPasswordReset && (
                      <button
                        type="button"
                        onClick={() => void onSendPasswordReset(userEmail)}
                        className="px-3.5 py-2 min-h-[38px] rounded-xl bg-white/5 border border-white/10 text-xs font-bold text-zinc-200 hover:bg-white/10 transition cursor-pointer"
                      >
                        Send Password Reset Email
                      </button>
                    )}
                    {onOpenBiometricSecurity && (
                      <button
                        type="button"
                        onClick={onOpenBiometricSecurity}
                        className="px-3.5 py-2 min-h-[38px] rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-xs font-bold text-emerald-300 hover:bg-emerald-500/25 transition cursor-pointer"
                      >
                        Manage Biometric Security
                      </button>
                    )}
                    {onOpenAuth && (
                      <button
                        type="button"
                        onClick={onOpenAuth}
                        className="px-3.5 py-2 min-h-[38px] rounded-xl bg-white/5 border border-white/10 text-xs font-bold text-white hover:bg-white/10 transition cursor-pointer inline-flex items-center gap-1.5"
                      >
                        <LogIn className="w-3.5 h-3.5 text-vybeCyan" />
                        <span>{isAuthenticated ? 'Switch Account' : 'Log In / Sign Up'}</span>
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => onOpenNotifications?.()}
              className="w-full px-4 py-3.5 min-h-[54px] flex items-center justify-between gap-3 hover:bg-white/[0.03] transition cursor-pointer text-left"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-vybeCyan/15 border border-vybeCyan/30 flex items-center justify-center shrink-0">
                  <Bell className="w-4 h-4 text-vybeCyan" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white">Notifications</div>
                  <div className="text-[11px] text-zinc-400 truncate">
                    Activity alerts, DMs &amp; system notification sync
                  </div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-zinc-500 shrink-0" />
            </button>

            <div>
              <button
                type="button"
                onClick={() => setPrivacyOpen((o) => !o)}
                aria-expanded={privacyOpen}
                className="w-full px-4 py-3.5 min-h-[54px] flex items-center justify-between gap-3 hover:bg-white/[0.03] transition cursor-pointer text-left"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center shrink-0">
                    <Eye className="w-4 h-4 text-amber-300" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white">Privacy</div>
                    <div className="text-[11px] text-zinc-400 truncate">
                      {profileVisibility === 'public' ? 'Public profile' : 'Followers only'} · Messages:{' '}
                      {allowMessagesFrom} · {language}
                    </div>
                  </div>
                </div>
                <ChevronDown
                  className={`w-4 h-4 text-zinc-500 shrink-0 transition-transform ${
                    privacyOpen ? 'rotate-180 text-vybeCyan' : ''
                  }`}
                />
              </button>

              {privacyOpen && (
                <form
                  onSubmit={handleSaveSettings}
                  className="px-4 pb-4 pt-3 bg-surface/60 border-t border-white/8 space-y-3"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label
                        htmlFor="msg-privacy"
                        className="block text-[11px] font-semibold text-zinc-400 mb-1"
                      >
                        Who can message me
                      </label>
                      <select
                        id="msg-privacy"
                        value={allowMessagesFrom}
                        onChange={(e) =>
                          setAllowMessagesFrom(
                            e.target.value as UserProfile['allowMessagesFrom']
                          )
                        }
                        className="w-full bg-surface border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-vybeCyan"
                      >
                        <option value="everyone">Everyone (18+ Verified)</option>
                        <option value="followers">Followers Only</option>
                        <option value="nobody">Nobody</option>
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor="profile-vis"
                        className="block text-[11px] font-semibold text-zinc-400 mb-1"
                      >
                        Profile Visibility
                      </label>
                      <select
                        id="profile-vis"
                        value={profileVisibility}
                        onChange={(e) =>
                          setProfileVisibility(
                            e.target.value as UserProfile['profileVisibility']
                          )
                        }
                        className="w-full bg-surface border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-vybeCyan"
                      >
                        <option value="public">Public Creator Profile</option>
                        <option value="followers">Followers Only</option>
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor="lang-pref"
                        className="block text-[11px] font-semibold text-zinc-400 mb-1"
                      >
                        Preferred Language
                      </label>
                      <input
                        id="lang-pref"
                        type="text"
                        value={language}
                        onChange={(e) => setLanguage(e.target.value)}
                        className="w-full bg-surface border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-vybeCyan"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    className="px-4 py-2 min-h-[38px] rounded-xl bg-vybePurple text-white font-extrabold text-xs cursor-pointer hover:brightness-110 transition"
                  >
                    Save Privacy Settings
                  </button>
                </form>
              )}
            </div>

            {isAuthenticated && onExportPrivacyData && (
              <button
                type="button"
                disabled={privacyActionBusy}
                onClick={async () => {
                  setPrivacyActionBusy(true);
                  try {
                    await onExportPrivacyData();
                  } finally {
                    setPrivacyActionBusy(false);
                  }
                }}
                className="w-full px-4 py-3.5 min-h-[54px] flex items-center justify-between gap-3 hover:bg-white/[0.03] transition cursor-pointer text-left disabled:opacity-60"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-vybeCyan/15 border border-vybeCyan/30 flex items-center justify-center shrink-0">
                    <Download className="w-4 h-4 text-vybeCyan" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white">Download My Account Data</div>
                    <div className="text-[11px] text-zinc-400 truncate">
                      Export profile, wallet, messages, and privacy snapshot (JSON)
                    </div>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-zinc-500 shrink-0" />
              </button>
            )}

            {isAuthenticated && onDeleteAccount && (
              <div>
                <button
                  type="button"
                  onClick={() => setDeleteOpen((v) => !v)}
                  className="w-full px-4 py-3.5 min-h-[54px] flex items-center justify-between gap-3 hover:bg-rose-500/10 transition cursor-pointer text-left"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-rose-500/15 border border-rose-500/35 flex items-center justify-center shrink-0">
                      <Trash2 className="w-4 h-4 text-rose-300" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-rose-200">Delete Account &amp; Personal Data</div>
                      <div className="text-[11px] text-zinc-400 truncate">
                        Permanently erase private media, DMs, profile PII &amp; close account
                      </div>
                    </div>
                  </div>
                  <ChevronDown
                    className={`w-4 h-4 text-rose-400/70 shrink-0 transition-transform ${
                      deleteOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {deleteOpen && (
                  <div className="px-4 pb-4 pt-3 bg-rose-950/20 border-t border-rose-500/20 space-y-2.5">
                    <p className="text-[11px] text-rose-200/90 leading-relaxed">
                      This permanently deletes your private encrypted media, direct messages, social posts, and personal profile data. Required financial ledger references are anonymized for compliance. Type <strong>DELETE</strong> to confirm.
                    </p>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={deleteConfirmText}
                        onChange={(e) => setDeleteConfirmText(e.target.value)}
                        placeholder="Type DELETE"
                        className="flex-1 bg-black/40 border border-rose-500/35 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-rose-400"
                      />
                      <button
                        type="button"
                        disabled={privacyActionBusy || deleteConfirmText.trim() !== 'DELETE'}
                        onClick={async () => {
                          setPrivacyActionBusy(true);
                          try {
                            await onDeleteAccount();
                            setDeleteOpen(false);
                            setDeleteConfirmText('');
                          } finally {
                            setPrivacyActionBusy(false);
                          }
                        }}
                        className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold cursor-pointer disabled:opacity-40"
                      >
                        {privacyActionBusy ? 'Deleting...' : 'Confirm Delete'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* SECTION 1B: DISCOVERY & WATCH HISTORY */}
        {(onOpenWatchHistory || onOpenDiscoveryPreferences || onClearWatchHistory || onResetRecommendations) && (
          <div className="space-y-2">
            <h2 className="px-1 text-[11px] font-extrabold tracking-widest uppercase text-zinc-400">
              Discovery &amp; Watch History
            </h2>
            <div className="bg-card border border-white/10 rounded-2xl overflow-hidden divide-y divide-white/8">
              {onOpenDiscoveryPreferences && (
                <button
                  type="button"
                  onClick={onOpenDiscoveryPreferences}
                  className="w-full px-4 py-3.5 min-h-[54px] flex items-center justify-between gap-3 hover:bg-white/[0.03] transition cursor-pointer text-left"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-vybeCyan/15 border border-vybeCyan/30 flex items-center justify-center shrink-0">
                      <Sliders className="w-4 h-4 text-vybeCyan" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white">Manage Discovery Preferences</div>
                      <div className="text-[11px] text-zinc-400 truncate">
                        Personalization, Match visibility, music genres &amp; blocked/hidden ({blockedAccountsCount})
                      </div>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-zinc-500 shrink-0" />
                </button>
              )}

              {onOpenWatchHistory && (
                <button
                  type="button"
                  onClick={onOpenWatchHistory}
                  className="w-full px-4 py-3.5 min-h-[54px] flex items-center justify-between gap-3 hover:bg-white/[0.03] transition cursor-pointer text-left"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-vybePurple/15 border border-vybePurple/30 flex items-center justify-center shrink-0">
                      <History className="w-4 h-4 text-vybePurple" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white">Watch History (Private)</div>
                      <div className="text-[11px] text-zinc-400 truncate">
                        {watchHistoryPaused
                          ? 'History tracking is currently paused'
                          : 'View watched videos, resume clips, or delete entries'}
                      </div>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-zinc-500 shrink-0" />
                </button>
              )}

              {onClearWatchHistory && (
                <button
                  type="button"
                  onClick={onClearWatchHistory}
                  className="w-full px-4 py-3.5 min-h-[54px] flex items-center justify-between gap-3 hover:bg-white/[0.03] transition cursor-pointer text-left"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center shrink-0">
                      <Trash2 className="w-4 h-4 text-rose-300" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white">Clear Watch History</div>
                      <div className="text-[11px] text-zinc-400 truncate">
                        Remove all stored video watch history entries for your account
                      </div>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-zinc-500 shrink-0" />
                </button>
              )}

              {onResetRecommendations && (
                <button
                  type="button"
                  onClick={onResetRecommendations}
                  className="w-full px-4 py-3.5 min-h-[54px] flex items-center justify-between gap-3 hover:bg-white/[0.03] transition cursor-pointer text-left"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center shrink-0">
                      <RotateCcw className="w-4 h-4 text-amber-300" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white">Reset Recommendations</div>
                      <div className="text-[11px] text-zinc-400 truncate">
                        Clear recent recommendation tuning &amp; feedback signals
                      </div>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-zinc-500 shrink-0" />
                </button>
              )}
            </div>
          </div>
        )}

        {/* SECTION 2: SUPPORT AND ABOUT */}
        <div className="space-y-2">
          <h2 className="px-1 text-[11px] font-extrabold tracking-widest uppercase text-zinc-400">
            Support and About
          </h2>
          <div className="bg-card border border-white/10 rounded-2xl overflow-hidden divide-y divide-white/8">
            {onOpenPremium && (
              <button
                type="button"
                onClick={onOpenPremium}
                className="w-full px-4 py-3.5 min-h-[54px] flex items-center justify-between gap-3 hover:bg-white/[0.03] transition cursor-pointer text-left"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-[#A020F0]/20 border border-[#A020F0]/40 flex items-center justify-center shrink-0">
                    <Crown className="w-4 h-4 text-[#C084FC]" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-white">Vybe Premium</span>
                      <VybePremiumBadge
                        active={Boolean(premiumState?.entitlements?.isActive)}
                        showBadge={Boolean(premiumState?.entitlements?.isActive)}
                        size="xs"
                      />
                    </div>
                    <div className="text-[11px] text-zinc-400 truncate">
                      {premiumState?.entitlements?.isActive
                        ? `${premiumState.planId === 'vybe_plus_annual' ? 'VYBE+ Annual' : 'VYBE+ Monthly'} · ${gatewayHealth?.paypalConfigured === false ? 'Paystack' : 'PayPal & Paystack'}`
                        : 'Unlock VYBE+ benefits · PayPal & Paystack ready'}
                    </div>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-zinc-500 shrink-0" />
              </button>
            )}

            <button
              type="button"
              onClick={onOpenHelpAndSafety || (() => onOpenLegal('terms'))}
              className="w-full px-4 py-3.5 min-h-[54px] flex items-center justify-between gap-3 hover:bg-white/[0.03] transition cursor-pointer text-left"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-vybeCyan/15 border border-vybeCyan/30 flex items-center justify-center shrink-0">
                  <HelpCircle className="w-4 h-4 text-vybeCyan" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white">Help and Support</div>
                  <div className="text-[11px] text-zinc-400 truncate">
                    FAQs, billing help &amp; support tickets ({SUPPORT_EMAILS.general})
                  </div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-zinc-500 shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => onOpenLegal('terms')}
              className="w-full px-4 py-3.5 min-h-[54px] flex items-center justify-between gap-3 hover:bg-white/[0.03] transition cursor-pointer text-left"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center shrink-0">
                  <FileText className="w-4 h-4 text-zinc-300" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white">Terms and Conditions</div>
                  <div className="text-[11px] text-zinc-400 truncate">
                    Platform usage, virtual gifts &amp; monetisation terms
                  </div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-zinc-500 shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => onOpenLegal('privacy')}
              className="w-full px-4 py-3.5 min-h-[54px] flex items-center justify-between gap-3 hover:bg-white/[0.03] transition cursor-pointer text-left"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center shrink-0">
                  <Shield className="w-4 h-4 text-emerald-400" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white">Privacy Policy</div>
                  <div className="text-[11px] text-zinc-400 truncate">
                    Data protection &amp; Kenya DPA 2019 compliance
                  </div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-zinc-500 shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => onOpenLegal('guidelines')}
              className="w-full px-4 py-3.5 min-h-[54px] flex items-center justify-between gap-3 hover:bg-white/[0.03] transition cursor-pointer text-left"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center shrink-0">
                  <FileCheck2 className="w-4 h-4 text-amber-300" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white">Community Guidelines</div>
                  <div className="text-[11px] text-zinc-400 truncate">
                    Safety standards, moderation &amp; 18+ creator rules
                  </div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-zinc-500 shrink-0" />
            </button>
          </div>
        </div>

        {/* SECTION 3: DATA AND STORAGE */}
        <div className="space-y-2">
          <h2 className="px-1 text-[11px] font-extrabold tracking-widest uppercase text-zinc-400">
            Data and Storage
          </h2>
          <div className="bg-card border border-white/10 rounded-2xl overflow-hidden divide-y divide-white/8">
            <button
              type="button"
              onClick={handleClearCache}
              className="w-full px-4 py-3.5 min-h-[54px] flex items-center justify-between gap-3 hover:bg-white/[0.03] transition cursor-pointer text-left"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center shrink-0">
                  <Trash2 className="w-4 h-4 text-zinc-300" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white">Free Up Space</div>
                  <div className="text-[11px] text-zinc-400 truncate">
                    {freedLabel ? freedLabel : storageUsageLabel}
                  </div>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-lg bg-white/8 text-[11px] font-bold text-vybeCyan shrink-0">
                Clear
              </span>
            </button>

            <div className="px-4 py-3.5 min-h-[54px] flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-vybeCyan/15 border border-vybeCyan/30 flex items-center justify-center shrink-0">
                  <Wifi className="w-4 h-4 text-vybeCyan" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white">Data Saver</div>
                  <div className="text-[11px] text-zinc-400 truncate">
                    Reduce feed video preloading on cellular data
                  </div>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={dataSaverEnabled}
                aria-label="Toggle Data Saver"
                onClick={() => onToggleDataSaver?.(!dataSaverEnabled)}
                className={`relative w-11 h-6 rounded-full transition-colors cursor-pointer shrink-0 ${
                  dataSaverEnabled ? 'bg-vybeCyan' : 'bg-white/15'
                }`}
              >
                <span
                  className={`block w-4.5 h-4.5 rounded-full bg-white shadow transition-transform ${
                    dataSaverEnabled ? 'translate-x-5.5' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
          </div>
        </div>

        {/* SECTION 4: ACTIONS */}
        <div className="space-y-2">
          <h2 className="px-1 text-[11px] font-extrabold tracking-widest uppercase text-zinc-400">
            Actions
          </h2>
          <div className="bg-card border border-white/10 rounded-2xl overflow-hidden divide-y divide-white/8">
            <button
              type="button"
              onClick={onReportProblem || onOpenHelpAndSafety}
              className="w-full px-4 py-3.5 min-h-[54px] flex items-center justify-between gap-3 hover:bg-white/[0.03] transition cursor-pointer text-left"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center shrink-0">
                  <Flag className="w-4 h-4 text-amber-300" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white">Report a Problem</div>
                  <div className="text-[11px] text-zinc-400 truncate">
                    Submit a bug report, safety concern, or feedback
                  </div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-zinc-500 shrink-0" />
            </button>

            <button
              type="button"
              onClick={onInviteFriends}
              className="w-full px-4 py-3.5 min-h-[54px] flex items-center justify-between gap-3 hover:bg-white/[0.03] transition cursor-pointer text-left"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-vybePurple/15 border border-vybePurple/30 flex items-center justify-center shrink-0">
                  <UserPlus className="w-4 h-4 text-vybePurple" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white">Invite Friends</div>
                  <div className="text-[11px] text-zinc-400 truncate">
                    Share your Vybe Connect invite link
                  </div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-zinc-500 shrink-0" />
            </button>

            {isAuthenticated && onSignOut ? (
              <button
                type="button"
                onClick={onSignOut}
                className="w-full px-4 py-3.5 min-h-[54px] flex items-center justify-between gap-3 hover:bg-rose-500/10 transition cursor-pointer text-left"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-rose-500/15 border border-rose-500/35 flex items-center justify-center shrink-0">
                    <LogOut className="w-4 h-4 text-rose-300" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-rose-200">Log Out</div>
                    <div className="text-[11px] text-zinc-400 truncate">
                      Signed in as {user.name} ({user.handle})
                    </div>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-rose-400/70 shrink-0" />
              </button>
            ) : (
              onOpenAuth && (
                <button
                  type="button"
                  onClick={onOpenAuth}
                  className="w-full px-4 py-3.5 min-h-[54px] flex items-center justify-between gap-3 hover:bg-vybePurple/10 transition cursor-pointer text-left"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-vybePurple/20 border border-vybePurple/40 flex items-center justify-center shrink-0">
                      <LogIn className="w-4 h-4 text-white" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white">Log In / Create Account</div>
                      <div className="text-[11px] text-zinc-400 truncate">
                        Sync your profile, messages, and wallet
                      </div>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-zinc-500 shrink-0" />
                </button>
              )
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

/* ================= 3. ADMIN DASHBOARD VIEW ================= */
interface AdminDashboardViewProps {
  isAdmin: boolean;
  uid?: string | null;
  getAuthToken?: () => Promise<string | null>;
  posts: VybePost[];
  reports: ModerationReport[];
  withdrawals: WithdrawalRecord[];
  transactions: LedgerTransaction[];
  giftCatalog: GiftTier[];
  giftCategories?: GiftCategoryConfig[];
  coinPackages?: CoinPackage[];
  economyConfig: EconomyConfig;
  auditLogs: { id: string; action: string; targetId: string; time: string }[];
  onResolveReport: (reportId: string) => void;
  onRemoveVideo: (videoId: string) => void;
  onUpdateWithdrawalStatus: (
    withdrawalId: string,
    status: 'approved' | 'paid' | 'rejected'
  ) => void;
  onSaveEconomyConfig: (config: EconomyConfig) => void;
  onSaveCoinPackages?: (packages: CoinPackage[]) => void;
  onUpsertGift: (gift: GiftTier, isNew?: boolean) => void;
  onSaveGiftCategory?: (category: GiftCategoryConfig) => Promise<void> | void;
  onDeleteGiftCategory?: (id: string) => Promise<void> | void;
  onReconcileTransaction: (
    txId: string,
    status: 'refunded' | 'chargeback'
  ) => void;
}

export function AdminDashboardView({
  isAdmin,
  uid = null,
  getAuthToken,
  posts,
  reports,
  withdrawals,
  transactions,
  giftCatalog,
  giftCategories = DEFAULT_GIFT_CATEGORY_CONFIGS,
  coinPackages = COIN_PACKAGES,
  economyConfig,
  auditLogs,
  onResolveReport,
  onRemoveVideo,
  onUpdateWithdrawalStatus,
  onSaveEconomyConfig,
  onSaveCoinPackages,
  onUpsertGift,
  onSaveGiftCategory,
  onDeleteGiftCategory,
  onReconcileTransaction,
}: AdminDashboardViewProps) {
  const [tab, setTab] = useState<
    'moderation' | 'catalog' | 'economy' | 'financial' | 'users' | 'vybe_plus' | 'discovery' | 'logs'
  >('catalog');
  const [discoveryAnalytics, setDiscoveryAnalytics] = useState<AdminDiscoveryAnalytics | null>(null);
  const [discoveryAnalyticsLoading, setDiscoveryAnalyticsLoading] = useState(false);
  const [premiumOverview, setPremiumOverview] = useState<AdminPremiumOverview | null>(null);
  const [premiumPlanDraft, setPremiumPlanDraft] = useState<PremiumPlanConfig | null>(null);
  const [premiumLoading, setPremiumLoading] = useState(false);
  const [premiumActionMsg, setPremiumActionMsg] = useState<string | null>(null);
  const [premiumRefundingRef, setPremiumRefundingRef] = useState<string | null>(null);
  const [webhookLogs, setWebhookLogs] = useState<
    { id: string; event: string; reference: string; status: string; amountKes: number; receivedAt: string }[]
  >([]);
  const [serverReports, setServerReports] = useState<
    (ModerationReport & { source?: string; reporterHandle?: string })[]
  >([]);
  const [adminUsers, setAdminUsers] = useState<AdminUserRecord[]>([]);
  const [serverWithdrawals, setServerWithdrawals] = useState<WithdrawalRecord[]>([]);
  const [withdrawalAuditLogs, setWithdrawalAuditLogs] = useState<WithdrawalAuditLog[]>([]);
  const [withdrawalStatusFilter, setWithdrawalStatusFilter] = useState<'all' | WithdrawalStatus>('all');
  const [settlementRefs, setSettlementRefs] = useState<Record<string, string>>({});
  const [withdrawalActionNotice, setWithdrawalActionNotice] = useState<string | null>(null);
  const [suspiciousAlerts, setSuspiciousAlerts] = useState<
    { id: string; uid: string; handle: string; reason: string; severity: string; createdAt: string }[]
  >([]);
  const [adminSounds, setAdminSounds] = useState<StoredPlatformSound[]>([]);
  const [adminSoundBusyId, setAdminSoundBusyId] = useState<string | null>(null);
  const [healthStatus, setHealthStatus] = useState<{
    paystackConfigured: boolean;
    paypalConfigured: boolean;
    paypalKeyMismatch: boolean;
    paystackTransfersEnabled: boolean;
    paypalPayoutsEnabled: boolean;
    webrtcSignalingReady: boolean;
    googlePlayBillingComingSoon?: boolean;
  } | null>(null);
  const [draftPackages, setDraftPackages] = useState<CoinPackage[]>(coinPackages);
  const [packageSaveMessage, setPackageSaveMessage] = useState<string | null>(null);
  const [financialRange, setFinancialRange] = useState<AdminFinancialRangePreset>('30d');
  const [customFromDate, setCustomFromDate] = useState<string>(() =>
    new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
  );
  const [customToDate, setCustomToDate] = useState<string>(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [financialReport, setFinancialReport] = useState<AdminFinancialReport | null>(null);
  const [financialReportLoading, setFinancialReportLoading] = useState(false);
  const [serverAdminAuditLogs, setServerAdminAuditLogs] = useState<AdminAuditLogRecord[]>([]);
  const [ledgerIntegrity, setLedgerIntegrity] = useState<{
    walletLedgerCount: number;
    walletLedgerValid: boolean;
    adminAuditCount: number;
    adminAuditValid: boolean;
  } | null>(null);
  const [backupBusy, setBackupBusy] = useState(false);
  const [reviewActionNotice, setReviewActionNotice] = useState<string | null>(null);
  const [reviewBusyKey, setReviewBusyKey] = useState<string | null>(null);
  const [serverSummary, setServerSummary] = useState<{
    totalGiftsSent: number;
    totalGrossGiftKes: number;
    totalCreatorEarningsKes: number;
    totalPlatformCommissionKes: number;
    verifiedTopUpsKes: number;
    reversedTopUpsKes: number;
    totalCoinPurchasesCount: number;
    paystackTxCount: number;
    paypalTxCount: number;
    successfulPaymentsCount: number;
    failedPaymentsCount: number;
    pendingPaymentsCount: number;
    cancelledPaymentsCount: number;
    pendingWithdrawalsCount: number;
    pendingWithdrawalsKes: number;
    recentPaymentTransactions: ServerPaymentTransactionRecord[];
  } | null>(null);

  useEffect(() => {
    setDraftPackages(coinPackages);
  }, [coinPackages]);

  const buildFinancialQuery = (
    range: AdminFinancialRangePreset = financialRange,
    from: string = customFromDate,
    to: string = customToDate
  ) => {
    const params = new URLSearchParams({ range });
    if (range === 'custom') {
      if (from) params.set('from', `${from}T00:00:00.000Z`);
      if (to) params.set('to', `${to}T23:59:59.999Z`);
    }
    return params.toString();
  };

  useEffect(() => {
    if (!isAdmin || !getAuthToken) return;
    let cancelled = false;
    (async () => {
      try {
        const token = await getAuthToken();
        if (!token || cancelled) return;
        const headers = { Authorization: `Bearer ${token}` };
        setFinancialReportLoading(true);
        const finQuery = buildFinancialQuery(financialRange, customFromDate, customToDate);
        const [whRes, repRes, usrRes, finRes, wdRes, healthRes] = await Promise.all([
          fetch('/api/payments/webhooks', { headers }),
          fetch('/api/moderation/reports', { headers }),
          fetch('/api/admin/users', { headers }),
          fetch(`/api/admin/financial-report?${finQuery}`, { headers }),
          fetch('/api/admin/withdrawals', { headers }),
          fetch('/api/health'),
        ]);
        if (healthRes.ok && !cancelled) {
          const hData = (await healthRes.json()) as {
            paystackConfigured?: boolean;
            paypalConfigured?: boolean;
            paypalKeyMismatch?: boolean;
            paystackTransfersEnabled?: boolean;
            paypalPayoutsEnabled?: boolean;
            webrtcSignalingReady?: boolean;
          };
          setHealthStatus({
            paystackConfigured: Boolean(hData.paystackConfigured),
            paypalConfigured: Boolean(hData.paypalConfigured),
            paypalKeyMismatch: Boolean(hData.paypalKeyMismatch),
            paystackTransfersEnabled: Boolean(hData.paystackTransfersEnabled),
            paypalPayoutsEnabled: Boolean(hData.paypalPayoutsEnabled),
            webrtcSignalingReady: Boolean(hData.webrtcSignalingReady),
          });
        }
        if (wdRes.ok && !cancelled) {
          const wdData = (await wdRes.json()) as {
            withdrawals?: WithdrawalRecord[];
            auditLogs?: WithdrawalAuditLog[];
          };
          if (Array.isArray(wdData.withdrawals)) setServerWithdrawals(wdData.withdrawals);
          if (Array.isArray(wdData.auditLogs)) setWithdrawalAuditLogs(wdData.auditLogs);
        }
        if (whRes.ok && !cancelled) {
          const whData = (await whRes.json()) as {
            logs?: { id: string; event: string; reference: string; status: string; amountKes: number; receivedAt: string }[];
          };
          if (Array.isArray(whData.logs)) setWebhookLogs(whData.logs);
        }
        if (repRes.ok && !cancelled) {
          const repData = (await repRes.json()) as {
            reports?: (ModerationReport & { source?: string; reporterHandle?: string })[];
          };
          if (Array.isArray(repData.reports)) setServerReports(repData.reports);
        }
        if (usrRes.ok && !cancelled) {
          const usrData = (await usrRes.json()) as { users?: AdminUserRecord[] };
          if (Array.isArray(usrData.users)) setAdminUsers(usrData.users);
        }
        if (finRes.ok && !cancelled) {
          const finData = (await finRes.json()) as {
            summary?: {
              totalGiftsSent?: number;
              totalGrossGiftKes?: number;
              totalCreatorEarningsKes?: number;
              totalPlatformCommissionKes?: number;
              verifiedTopUpsKes?: number;
              reversedTopUpsKes?: number;
              totalCoinPurchasesCount?: number;
              paystackTxCount?: number;
              paypalTxCount?: number;
              successfulPaymentsCount?: number;
              failedPaymentsCount?: number;
              pendingPaymentsCount?: number;
              cancelledPaymentsCount?: number;
              pendingWithdrawalsCount?: number;
              pendingWithdrawalsKes?: number;
              recentPaymentTransactions?: ServerPaymentTransactionRecord[];
              suspiciousActivities?: {
                id: string;
                uid: string;
                handle: string;
                reason: string;
                severity: string;
                createdAt: string;
              }[];
            };
            report?: AdminFinancialReport;
          };
          if (finData.report) {
            setFinancialReport(finData.report);
            if (Array.isArray(finData.report.auditLogs)) {
              setServerAdminAuditLogs(finData.report.auditLogs);
            }
          }
          if (finData.summary) {
            setServerSummary({
              totalGiftsSent: Number(finData.summary.totalGiftsSent ?? 0),
              totalGrossGiftKes: Number(finData.summary.totalGrossGiftKes ?? 0),
              totalCreatorEarningsKes: Number(finData.summary.totalCreatorEarningsKes ?? 0),
              totalPlatformCommissionKes: Number(finData.summary.totalPlatformCommissionKes ?? 0),
              verifiedTopUpsKes: Number(finData.summary.verifiedTopUpsKes ?? 0),
              reversedTopUpsKes: Number(finData.summary.reversedTopUpsKes ?? 0),
              totalCoinPurchasesCount: Number(finData.summary.totalCoinPurchasesCount ?? 0),
              paystackTxCount: Number(finData.summary.paystackTxCount ?? 0),
              paypalTxCount: Number(finData.summary.paypalTxCount ?? 0),
              successfulPaymentsCount: Number(finData.summary.successfulPaymentsCount ?? 0),
              failedPaymentsCount: Number(finData.summary.failedPaymentsCount ?? 0),
              pendingPaymentsCount: Number(finData.summary.pendingPaymentsCount ?? 0),
              cancelledPaymentsCount: Number(finData.summary.cancelledPaymentsCount ?? 0),
              pendingWithdrawalsCount: Number(finData.summary.pendingWithdrawalsCount ?? 0),
              pendingWithdrawalsKes: Number(finData.summary.pendingWithdrawalsKes ?? 0),
              recentPaymentTransactions: Array.isArray(finData.summary.recentPaymentTransactions)
                ? finData.summary.recentPaymentTransactions
                : [],
            });
          }
          if (Array.isArray(finData.summary?.suspiciousActivities)) {
            setSuspiciousAlerts(finData.summary.suspiciousActivities);
          }
        }
        if (!cancelled) setFinancialReportLoading(false);
        if (tab === 'logs') {
          const [logsRes, intRes] = await Promise.all([
            fetch('/api/admin/audit-logs?limit=200', { headers }),
            fetch('/api/admin/security/integrity', { headers }),
          ]);
          if (logsRes.ok && !cancelled) {
            const logsData = (await logsRes.json()) as { auditLogs?: AdminAuditLogRecord[] };
            if (Array.isArray(logsData.auditLogs)) {
              setServerAdminAuditLogs(logsData.auditLogs);
            }
          }
          if (intRes.ok && !cancelled) {
            const intData = (await intRes.json()) as {
              walletLedgerCount: number;
              walletLedgerValid: boolean;
              adminAuditCount: number;
              adminAuditValid: boolean;
            };
            setLedgerIntegrity(intData);
          }
        }
        if (tab === 'moderation') {
          const sndRes = await fetch('/api/admin/sounds', { headers });
          if (sndRes.ok && !cancelled) {
            const sData = (await sndRes.json()) as { sounds?: StoredPlatformSound[] };
            if (Array.isArray(sData.sounds)) setAdminSounds(sData.sounds);
          }
        }
        if (tab === 'vybe_plus') {
          setPremiumLoading(true);
          const premRes = await fetch('/api/admin/premium/overview', { headers });
          if (premRes.ok && !cancelled) {
            const pData = (await premRes.json()) as {
              overview?: AdminPremiumOverview;
            };
            if (pData.overview) {
              setPremiumOverview(pData.overview);
              setPremiumPlanDraft(pData.overview.planConfig);
            }
          }
          if (!cancelled) setPremiumLoading(false);
        }
        if (tab === 'discovery') {
          setDiscoveryAnalyticsLoading(true);
          const discRes = await fetch('/api/admin/analytics/discovery', { headers });
          if (discRes.ok && !cancelled) {
            const dData = (await discRes.json()) as {
              analytics?: AdminDiscoveryAnalytics;
            };
            if (dData.analytics) {
              setDiscoveryAnalytics(dData.analytics);
            }
          }
          if (!cancelled) setDiscoveryAnalyticsLoading(false);
        }
      } catch {
        if (!cancelled) {
          setDiscoveryAnalyticsLoading(false);
          setFinancialReportLoading(false);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isAdmin, getAuthToken, tab, financialRange, customFromDate, customToDate]);

  // Economy & Fraud Form State
  const [draftConfig, setDraftConfig] = useState<EconomyConfig>(economyConfig);
  useEffect(() => {
    setDraftConfig(economyConfig);
  }, [economyConfig]);

  const sortedCategories = useMemo(
    () => [...giftCategories].sort((a, b) => a.sortOrder - b.sortOrder),
    [giftCategories]
  );

  // Gift Catalog & Category Management State
  const [giftSearch, setGiftSearch] = useState('');
  const [giftCatFilter, setGiftCatFilter] = useState('All');
  const [editingGift, setEditingGift] = useState<GiftTier | null>(null);
  const [creatingGift, setCreatingGift] = useState(false);
  const [creatingCategory, setCreatingCategory] = useState(false);
  const [editingCategory, setEditingCategory] = useState<GiftCategoryConfig | null>(null);
  const [newCategoryForm, setNewCategoryForm] = useState<GiftCategoryConfig>({
    id: '',
    name: '',
    description: '',
    icon: '✨',
    sortOrder: sortedCategories.length + 1,
    active: true,
  });
  const [newGiftForm, setNewGiftForm] = useState<GiftTier>({
    id: '',
    name: '',
    category: sortedCategories[0]?.name || 'Love & Romance',
    emoji: '🎁',
    artworkUrl: '',
    model3dUrl: '',
    minorRestricted: false,
    costVc: 200,
    kesValue: 260,
    usdValue: 2,
    rarity: 'Starter',
    animationType: 'lightweight',
    animationAsset: 'float-pulse-v1',
    soundEffect: 'chime',
    active: true,
    description: '',
  });

  // Transaction filter
  const [txStatusFilter, setTxStatusFilter] = useState<string>('all');

  const filteredGifts = useMemo(() => {
    const q = giftSearch.trim().toLowerCase();
    return giftCatalog.filter((g) => {
      const catOk = giftCatFilter === 'All' || g.category === giftCatFilter;
      const qOk =
        !q ||
        g.name.toLowerCase().includes(q) ||
        g.id.toLowerCase().includes(q) ||
        g.category.toLowerCase().includes(q);
      return catOk && qOk;
    });
  }, [giftCatalog, giftCatFilter, giftSearch]);

  const filteredTx = useMemo(() => {
    if (txStatusFilter === 'all') return transactions;
    return transactions.filter((t) => t.status === txStatusFilter);
  }, [transactions, txStatusFilter]);

  const revenueStats = useMemo(() => {
    const paystackVerifiedKes = transactions
      .filter(
        (t) =>
          (t.txType === 'coin_purchase' || t.txType === 'subscription') &&
          (t.status === 'verified' || t.status === 'completed')
      )
      .reduce((sum, t) => sum + t.amountKes, 0);
    const grossGiftKes = transactions
      .filter((t) => t.txType === 'gift_sent' && t.status === 'completed')
      .reduce((sum, t) => sum + t.amountKes, 0);
    const platformCommissionKes = transactions
      .filter((t) => t.txType === 'gift_sent' && t.status === 'completed')
      .reduce((sum, t) => sum + (t.platformCommissionKes ?? 0), 0);
    const creatorEarningsKes = Math.max(0, grossGiftKes - platformCommissionKes);
    const refundedOrChargebackKes = transactions
      .filter((t) => t.status === 'refunded' || t.status === 'chargeback')
      .reduce((sum, t) => sum + t.amountKes, 0);

    return {
      paystackVerifiedKes,
      grossGiftKes,
      platformCommissionKes,
      creatorEarningsKes,
      refundedOrChargebackKes,
    };
  }, [transactions]);

  const handleArtworkUpload = async (
    file: File | undefined,
    onLoaded: (dataUrl: string) => void
  ) => {
    if (!file) return;
    const uploaded = await uploadMediaWithFallback({
      file,
      folder: 'artwork',
      uid,
      fileName: file.name,
    });
    onLoaded(uploaded.url);
  };

  const handleModel3dUpload = async (
    file: File | undefined,
    onLoaded: (url: string) => void
  ) => {
    if (!file) return;
    const token = await getAuthToken?.();
    const uploaded = await uploadMediaWithFallback({
      file,
      folder: 'models3d',
      uid,
      fileName: file.name,
      authToken: token,
    });
    onLoaded(uploaded.url);
  };

  const handleExportRevenueCsv = async () => {
    if (getAuthToken) {
      try {
        const token = await getAuthToken();
        if (token) {
          const finQuery = buildFinancialQuery(financialRange, customFromDate, customToDate);
          const res = await fetch(`/api/admin/financial-report.csv?${finQuery}`, {
            headers: { Authorization: `Bearer ${token}` },
          });
          if (res.ok) {
            const csvText = await res.text();
            const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `vybe-connect-financial-report-${financialRange}-${new Date().toISOString().slice(0, 10)}.csv`;
            a.click();
            URL.revokeObjectURL(url);
            return;
          }
        }
      } catch {
        // Fallback below
      }
    }
    const headers = [
      'ID',
      'Type',
      'Coins (VC)',
      'Amount (USD)',
      'Platform Share (USD)',
      'Provider',
      'Status',
      'Reference',
      'Timestamp',
    ];
    const rows = transactions.map((t) => [
      t.id,
      t.txType,
      String(t.amountVc),
      String(t.usdAmount ?? internalUnitToUsd(t.amountKes, economyConfig).toFixed(2)),
      String(internalUnitToUsd(t.platformCommissionKes ?? 0, economyConfig).toFixed(2)),
      t.provider,
      t.status,
      t.reference,
      t.createdAt,
    ]);
    const csv = [headers, ...rows]
      .map((r) => r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vybe-connect-revenue-report-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleReviewHighValueDeposit = async (
    reference: string,
    decision: 'approved' | 'rejected'
  ) => {
    const token = await getAuthToken?.();
    if (!token) return;
    setReviewBusyKey(`dep:${reference}`);
    setReviewActionNotice(null);
    try {
      const res = await fetch(
        `/api/admin/deposits/${encodeURIComponent(reference)}/review`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ decision }),
        }
      );
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setReviewActionNotice(data.error || 'Unable to review deposit.');
        return;
      }
      setFinancialReport((prev) =>
        prev
          ? {
              ...prev,
              pendingDepositReviews: prev.pendingDepositReviews.filter(
                (d) => d.reference !== reference
              ),
              kpis: {
                ...prev.kpis,
                pendingHighValueDepositsCount: Math.max(
                  0,
                  prev.kpis.pendingHighValueDepositsCount - 1
                ),
              },
            }
          : prev
      );
      setReviewActionNotice(`Deposit ${reference} marked ${decision}.`);
    } finally {
      setReviewBusyKey(null);
    }
  };

  const handleReviewVipRequest = async (
    reqItem: VipLimitRequestRecord,
    decision: 'approved' | 'rejected'
  ) => {
    const token = await getAuthToken?.();
    if (!token) return;
    setReviewBusyKey(`vip:${reqItem.id}`);
    setReviewActionNotice(null);
    try {
      const res = await fetch(
        `/api/admin/vip-limit-requests/${encodeURIComponent(reqItem.id)}/review`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ decision }),
        }
      );
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setReviewActionNotice(data.error || 'Unable to review VIP limit request.');
        return;
      }
      setFinancialReport((prev) =>
        prev
          ? {
              ...prev,
              vipLimitRequests: prev.vipLimitRequests.map((r) =>
                r.id === reqItem.id ? { ...r, status: decision } : r
              ),
              kpis: {
                ...prev.kpis,
                pendingVipRequestsCount: Math.max(
                  0,
                  prev.kpis.pendingVipRequestsCount - (reqItem.status === 'pending' ? 1 : 0)
                ),
              },
            }
          : prev
      );
      setReviewActionNotice(
        `VIP deposit limit ($${reqItem.requestedMaxUsd.toLocaleString()}) for ${reqItem.handle} ${decision}.`
      );
    } finally {
      setReviewBusyKey(null);
    }
  };

  if (!isAdmin) {
    return (
      <section className="w-full h-full flex items-center justify-center p-6 bg-obsidian">
        <div className="max-w-md w-full bg-card border border-white/10 rounded-2xl p-6 text-center space-y-3">
          <Shield className="w-8 h-8 text-vybePink mx-auto" />
          <h1 className="font-display font-extrabold text-lg text-white">
            Admin Access Restricted
          </h1>
          <p className="text-xs text-zinc-400 leading-relaxed">
            Sign in with the verified platform administrator account (vybeconnect01@gmail.com) to access Gift Catalog Management, Economy &amp; Fraud Controls, Paystack Monitoring, and Moderation.
          </p>
        </div>
      </section>
    );
  }

  return (
    <section className="w-full h-full overflow-y-auto no-scrollbar bg-obsidian pt-5 pb-24 lg:pb-8 px-4 lg:px-8">
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display font-extrabold text-xl lg:text-2xl text-white flex items-center gap-2">
              <ShieldAlert className="w-5 h-5 text-vybeCyan" />
              <span>Admin Control Centre</span>
            </h1>
            <p className="text-xs text-zinc-400 mt-0.5">
              Gift catalogue, exchange &amp; commission controls, Paystack reconciliation, payouts, and audit logs
            </p>
          </div>
          <button
            type="button"
            onClick={handleExportRevenueCsv}
            className="min-h-[38px] px-3.5 py-2 rounded-xl bg-vybePurple text-white font-extrabold text-xs inline-flex items-center gap-1.5 cursor-pointer hover:brightness-110 transition"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export Revenue CSV</span>
          </button>
        </div>

        {/* Summary Metrics */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="bg-card border border-white/10 rounded-2xl p-4">
            <div className="text-xs text-zinc-400">Active Gifts in Catalog</div>
            <div className="font-display font-extrabold text-xl text-white mt-1 font-mono tabular-nums">
              {giftCatalog.filter((g) => g.active).length} / {giftCatalog.length}
            </div>
          </div>
          <div className="bg-card border border-white/10 rounded-2xl p-4">
            <div className="text-xs text-zinc-400">Verified Coin Purchases</div>
            <div className="font-display font-extrabold text-xl text-emerald-400 mt-1 font-mono tabular-nums">
              {formatKesCurrency(serverSummary?.verifiedTopUpsKes ?? revenueStats.paystackVerifiedKes)}
            </div>
            {serverSummary && (
              <div className="text-[10px] text-zinc-400 mt-0.5 font-mono">
                {serverSummary.totalCoinPurchasesCount} orders
              </div>
            )}
          </div>
          <div className="bg-card border border-white/10 rounded-2xl p-4">
            <div className="text-xs text-zinc-400">Platform Share ({economyConfig.platformSharePercent}%)</div>
            <div className="font-display font-extrabold text-xl text-vybeCyan mt-1 font-mono tabular-nums">
              {formatKesCurrency(serverSummary?.totalPlatformCommissionKes ?? revenueStats.platformCommissionKes)}
            </div>
            {serverSummary && (
              <div className="text-[10px] text-zinc-400 mt-0.5 font-mono">
                {serverSummary.totalGiftsSent} gifts sent
              </div>
            )}
          </div>
          <div className="bg-card border border-white/10 rounded-2xl p-4">
            <div className="text-xs text-zinc-400">Pending Withdrawals</div>
            <div className="font-display font-extrabold text-xl text-amber-300 mt-1 font-mono tabular-nums">
              {serverSummary?.pendingWithdrawalsCount ?? withdrawals.filter((w) => w.status === 'pending').length}
            </div>
            {serverSummary && (
              <div className="text-[10px] text-zinc-400 mt-0.5 font-mono">
                {formatKesCurrency(serverSummary.pendingWithdrawalsKes)}
              </div>
            )}
          </div>
          <div className="bg-card border border-white/10 rounded-2xl p-4 col-span-2 lg:col-span-1">
            <div className="text-xs text-zinc-400">Open Reports</div>
            <div className="font-display font-extrabold text-xl text-vybePink mt-1 font-mono tabular-nums">
              {reports.filter((r) => r.status === 'open').length}
            </div>
          </div>
        </div>

        {/* Live Platform Service Readiness */}
        {healthStatus && (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-zinc-900/80 border border-white/10 rounded-xl p-3 flex items-center justify-between gap-2">
              <div>
                <div className="text-[11px] font-bold text-zinc-400">Paystack Checkout</div>
                <div className={`text-xs font-extrabold mt-0.5 ${healthStatus.paystackConfigured ? 'text-emerald-400' : 'text-amber-300'}`}>
                  {healthStatus.paystackConfigured ? 'Connected' : 'Missing Secret Key'}
                </div>
              </div>
              <CheckCircle2 className={`w-4 h-4 shrink-0 ${healthStatus.paystackConfigured ? 'text-emerald-400' : 'text-zinc-600'}`} />
            </div>
            <div className="bg-zinc-900/80 border border-white/10 rounded-xl p-3 flex items-center justify-between gap-2">
              <div>
                <div className="text-[11px] font-bold text-zinc-400">PayPal Gateway</div>
                <div
                  className={`text-xs font-extrabold mt-0.5 ${
                    healthStatus.paypalConfigured
                      ? 'text-emerald-400'
                      : healthStatus.paypalKeyMismatch
                      ? 'text-amber-300'
                      : 'text-zinc-300'
                  }`}
                >
                  {healthStatus.paypalConfigured
                    ? 'Connected'
                    : healthStatus.paypalKeyMismatch
                    ? 'Paystack Key in PayPal Secret'
                    : 'Not Configured'}
                </div>
              </div>
              <AlertTriangle
                className={`w-4 h-4 shrink-0 ${
                  healthStatus.paypalConfigured
                    ? 'text-emerald-400'
                    : healthStatus.paypalKeyMismatch
                    ? 'text-amber-300'
                    : 'text-zinc-500'
                }`}
              />
            </div>
            <div className="bg-zinc-900/80 border border-white/10 rounded-xl p-3 flex items-center justify-between gap-2">
              <div>
                <div className="text-[11px] font-bold text-zinc-400">WebRTC Live &amp; Audio</div>
                <div className={`text-xs font-extrabold mt-0.5 ${healthStatus.webrtcSignalingReady ? 'text-vybeCyan' : 'text-zinc-400'}`}>
                  {healthStatus.webrtcSignalingReady ? 'Signaling Ready' : 'Offline'}
                </div>
              </div>
              <CheckCircle2 className="w-4 h-4 shrink-0 text-vybeCyan" />
            </div>
            <div className="bg-zinc-900/80 border border-white/10 rounded-xl p-3 flex items-center justify-between gap-2">
              <div>
                <div className="text-[11px] font-bold text-zinc-400">Creator Payout Rails</div>
                <div className={`text-xs font-extrabold mt-0.5 ${healthStatus.paystackTransfersEnabled || healthStatus.paypalPayoutsEnabled ? 'text-emerald-400' : 'text-zinc-300'}`}>
                  {healthStatus.paystackTransfersEnabled ? 'Paystack Live' : 'M-Pesa/Bank Queue'} · {healthStatus.paypalPayoutsEnabled ? 'PayPal Live' : 'PayPal Queue'}
                </div>
              </div>
              <CheckCircle2 className={`w-4 h-4 shrink-0 ${healthStatus.paystackTransfersEnabled || healthStatus.paypalPayoutsEnabled ? 'text-emerald-400' : 'text-zinc-400'}`} />
            </div>
          </div>
        )}

        {/* Tabs */}
        <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
          {[
            { id: 'catalog' as const, label: '3D Gift Universe & Categories' },
            { id: 'economy' as const, label: 'Economy & Fraud' },
            { id: 'financial' as const, label: 'Transactions & Payouts' },
            { id: 'users' as const, label: 'Users & Promos' },
            { id: 'vybe_plus' as const, label: 'VYBE+ Premium' },
            { id: 'discovery' as const, label: 'Discovery & Recs' },
            { id: 'moderation' as const, label: 'Content & Reports' },
            { id: 'logs' as const, label: 'Audit Logs' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer transition shrink-0 ${
                tab === t.id
                  ? 'bg-vybePurple text-white'
                  : 'bg-card border border-white/10 text-zinc-300 hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* TAB 1: GIFT CATALOG, 3D ASSETS & COLLECTIONS */}
        {tab === 'catalog' && (
          <div className="space-y-5">
            {/* Gift Collections / Categories Manager */}
            <div className="bg-card border border-white/10 rounded-2xl p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display font-bold text-sm text-white">
                    Gift Collections ({sortedCategories.filter((c) => c.active !== false).length} Active / {sortedCategories.length} Total)
                  </h2>
                  <p className="text-xs text-zinc-400">
                    Add, edit, toggle visibility, or reorder collections synced to Gift Store &amp; Live trays
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setEditingCategory(null);
                    setCreatingCategory(true);
                    setNewCategoryForm({
                      id: `cat_${Date.now().toString().slice(-5)}`,
                      name: '',
                      description: '',
                      icon: '✨',
                      sortOrder: sortedCategories.length + 1,
                      active: true,
                    });
                  }}
                  className="px-3 py-1.5 rounded-xl bg-vybeCyan/15 border border-vybeCyan/40 text-vybeCyan font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Category</span>
                </button>
              </div>

              {(creatingCategory || editingCategory) && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const cat = editingCategory ?? newCategoryForm;
                    if (!cat.name.trim()) return;
                    void onSaveGiftCategory?.({
                      ...cat,
                      id: cat.id || `cat_${Date.now().toString().slice(-5)}`,
                      name: cat.name.trim(),
                      icon: cat.icon.trim() || '🎁',
                      description: cat.description.trim(),
                      sortOrder: Math.max(1, Number(cat.sortOrder) || 1),
                    });
                    setCreatingCategory(false);
                    setEditingCategory(null);
                  }}
                  className="bg-surface border border-vybeCyan/35 rounded-xl p-3 grid grid-cols-1 sm:grid-cols-5 gap-2 items-center"
                >
                  {(() => {
                    const target = editingCategory ?? newCategoryForm;
                    const patchCat = (patch: Partial<GiftCategoryConfig>) => {
                      if (editingCategory) setEditingCategory({ ...editingCategory, ...patch });
                      else setNewCategoryForm({ ...newCategoryForm, ...patch });
                    };
                    return (
                      <>
                        <input
                          type="text"
                          required
                          placeholder="Category Name"
                          value={target.name}
                          onChange={(e) => patchCat({ name: e.target.value })}
                          className="bg-card border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-white"
                        />
                        <input
                          type="text"
                          placeholder="Icon (e.g. 👑)"
                          value={target.icon}
                          onChange={(e) => patchCat({ icon: e.target.value })}
                          className="bg-card border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-white"
                        />
                        <input
                          type="text"
                          placeholder="Description"
                          value={target.description}
                          onChange={(e) => patchCat({ description: e.target.value })}
                          className="bg-card border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-white sm:col-span-2"
                        />
                        <div className="flex items-center gap-1.5">
                          <input
                            type="number"
                            min={1}
                            value={target.sortOrder}
                            onChange={(e) => patchCat({ sortOrder: Number(e.target.value) || 1 })}
                            className="w-14 bg-card border border-white/10 rounded-lg px-2 py-1.5 text-xs text-white font-mono"
                            aria-label="Category sort order"
                          />
                          <button
                            type="submit"
                            className="px-3 py-1.5 rounded-lg bg-vybePurple text-white text-xs font-bold cursor-pointer"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setCreatingCategory(false);
                              setEditingCategory(null);
                            }}
                            className="px-2 py-1.5 rounded-lg bg-white/10 text-zinc-300 text-xs cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      </>
                    );
                  })()}
                </form>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {sortedCategories.map((cat) => (
                  <div
                    key={cat.id}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-surface border border-white/8"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white truncate">
                        {cat.icon} {cat.name}{' '}
                        <span className="text-[10px] font-mono text-zinc-400">#{cat.sortOrder}</span>
                      </div>
                      <div className="text-[10px] text-zinc-400 truncate">{cat.description}</div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setCreatingCategory(false);
                          setEditingCategory(cat);
                        }}
                        aria-label={`Edit ${cat.name}`}
                        className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 text-zinc-300 cursor-pointer"
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void onSaveGiftCategory?.({ ...cat, active: !cat.active })
                        }
                        className={`px-2 py-1 rounded-lg text-[10px] font-bold cursor-pointer ${
                          cat.active
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-zinc-700/50 text-zinc-400'
                        }`}
                      >
                        {cat.active ? 'Active' : 'Hidden'}
                      </button>
                      {onDeleteGiftCategory && (
                        <button
                          type="button"
                          onClick={() => void onDeleteGiftCategory(cat.id)}
                          aria-label={`Delete ${cat.name}`}
                          className="p-1.5 rounded-lg bg-red-500/15 hover:bg-red-500/25 text-red-300 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-card border border-white/10 rounded-2xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display font-bold text-sm text-white flex items-center gap-2">
                    <Gift className="w-4 h-4 text-vybeCyan" />
                    <span>Master Virtual Gift Catalogue ({filteredGifts.length})</span>
                  </h2>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    Create, edit prices, upload .glb/.gltf 3D models &amp; artwork, set 18+ limits, and activate or deactivate gifts
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setCreatingGift(true);
                    setEditingGift(null);
                    setNewGiftForm({
                      id: `gift_custom_${Date.now().toString().slice(-5)}`,
                      name: '',
                      category: sortedCategories[0]?.name || 'Love & Romance',
                      emoji: '🎁',
                      artworkUrl: '',
                      model3dUrl: '',
                      minorRestricted: false,
                      costVc: 2000,
                      kesValue: 2600,
                      usdValue: 20,
                      rarity: 'Gold',
                      animationType: 'animated_sound',
                      animationAsset: 'sparkle-burst-v1',
                      soundEffect: 'sparkle',
                      active: true,
                      description: 'Custom curated gift',
                    });
                  }}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-vybePurple text-white font-extrabold text-xs inline-flex items-center gap-1.5 cursor-pointer hover:brightness-110 transition"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add New Gift</span>
                </button>
              </div>

            {/* Create or Edit Gift Panel */}
            {(creatingGift || editingGift) && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const target = editingGift ?? newGiftForm;
                  if (!target.name.trim()) return;
                  const val = formatGiftValuation(target.costVc, economyConfig);
                  const finalized: GiftTier = {
                    ...target,
                    id: target.id || `gift_${Date.now()}`,
                    name: target.name.trim(),
                    kesValue: val.kes,
                    usdValue: Math.round(val.usd * 100) / 100,
                  };
                  onUpsertGift(finalized, creatingGift);
                  setCreatingGift(false);
                  setEditingGift(null);
                }}
                className="bg-surface border border-vybeCyan/35 rounded-2xl p-4 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-vybeCyan">
                    {editingGift ? `Edit Gift: ${editingGift.name}` : 'Create New Virtual Gift'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setCreatingGift(false);
                      setEditingGift(null);
                    }}
                    className="text-xs text-zinc-400 hover:text-white cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>

                {(() => {
                  const target = editingGift ?? newGiftForm;
                  const updateTarget = (patch: Partial<GiftTier>) => {
                    if (editingGift) setEditingGift({ ...editingGift, ...patch });
                    else setNewGiftForm({ ...newGiftForm, ...patch });
                  };

                  return (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <input
                        type="text"
                        required
                        placeholder="Gift Name"
                        value={target.name}
                        onChange={(e) => updateTarget({ name: e.target.value })}
                        className="bg-card border border-white/10 rounded-xl px-3 py-2 text-xs text-white"
                      />
                      <select
                        value={target.category}
                        onChange={(e) => updateTarget({ category: e.target.value })}
                        className="bg-card border border-white/10 rounded-xl px-3 py-2 text-xs text-white"
                      >
                        {sortedCategories.map((c) => (
                          <option key={c.id} value={c.name}>
                            {c.icon} {c.name}
                          </option>
                        ))}
                      </select>
                      <input
                        type="number"
                        min={economyConfig.minGiftVc}
                        required
                        placeholder="Price (VC Coins)"
                        value={target.costVc}
                        onChange={(e) => updateTarget({ costVc: Number(e.target.value) })}
                        className="bg-card border border-white/10 rounded-xl px-3 py-2 text-xs text-white font-mono"
                      />

                      <select
                        value={target.rarity}
                        onChange={(e) =>
                          updateTarget({ rarity: e.target.value as GiftRarity })
                        }
                        className="bg-card border border-white/10 rounded-xl px-3 py-2 text-xs text-white"
                      >
                        {(
                          [
                            'Starter',
                            'Silver',
                            'Gold',
                            'Premium',
                            'Elite',
                            'Royal',
                            'Legendary',
                          ] as const
                        ).map((r) => (
                          <option key={r} value={r}>
                            Tier: {r}
                          </option>
                        ))}
                      </select>

                      <select
                        value={target.animationType}
                        onChange={(e) =>
                          updateTarget({
                            animationType: e.target.value as GiftAnimationType,
                          })
                        }
                        className="bg-card border border-white/10 rounded-xl px-3 py-2 text-xs text-white"
                      >
                        <option value="lightweight">Anim: Lightweight</option>
                        <option value="animated_sound">Anim: Effects + Sound</option>
                        <option value="vip_effects">Anim: VIP Large FX</option>
                        <option value="cinematic">Anim: Cinematic</option>
                        <option value="ultra_fullscreen">Anim: Ultra Full-Screen</option>
                      </select>

                      <select
                        value={target.soundEffect}
                        onChange={(e) =>
                          updateTarget({ soundEffect: e.target.value as GiftSoundEffect })
                        }
                        className="bg-card border border-white/10 rounded-xl px-3 py-2 text-xs text-white"
                      >
                        <option value="none">Sound: None</option>
                        <option value="chime">Sound: Chime</option>
                        <option value="sparkle">Sound: Sparkle</option>
                        <option value="fanfare">Sound: Fanfare</option>
                        <option value="cinematic_boom">Sound: Cinematic Boom</option>
                        <option value="cosmic_anthem">Sound: Cosmic Anthem</option>
                      </select>

                      <input
                        type="text"
                        placeholder="Animation Asset ID (e.g. gold-rain-v2)"
                        value={target.animationAsset}
                        onChange={(e) => updateTarget({ animationAsset: e.target.value })}
                        className="bg-card border border-white/10 rounded-xl px-3 py-2 text-xs text-white font-mono"
                      />

                      <input
                        type="text"
                        placeholder="Emoji fallback (e.g. 🦁)"
                        value={target.emoji}
                        onChange={(e) => updateTarget({ emoji: e.target.value })}
                        className="bg-card border border-white/10 rounded-xl px-3 py-2 text-xs text-white"
                      />

                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          placeholder="Artwork URL or Upload ->"
                          value={target.artworkUrl ?? ''}
                          onChange={(e) => updateTarget({ artworkUrl: e.target.value })}
                          className="flex-1 bg-card border border-white/10 rounded-xl px-3 py-2 text-xs text-white"
                        />
                        <label className="px-2.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-[11px] font-semibold text-white cursor-pointer shrink-0 inline-flex items-center gap-1">
                          <Upload className="w-3.5 h-3.5" />
                          <span>Art</span>
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) =>
                              void handleArtworkUpload(e.target.files?.[0], (url) =>
                                updateTarget({ artworkUrl: url })
                              )
                            }
                          />
                        </label>
                      </div>

                      <div className="flex items-center gap-2 sm:col-span-2">
                        <input
                          type="text"
                          placeholder="3D Asset URL (.glb / .gltf) or Upload ->"
                          value={target.model3dUrl ?? ''}
                          onChange={(e) => updateTarget({ model3dUrl: e.target.value })}
                          className="flex-1 bg-card border border-white/10 rounded-xl px-3 py-2 text-xs text-white font-mono"
                        />
                        <label className="px-2.5 py-2 rounded-xl bg-vybeCyan/15 border border-vybeCyan/35 hover:bg-vybeCyan/25 text-[11px] font-semibold text-vybeCyan cursor-pointer shrink-0 inline-flex items-center gap-1">
                          <Box className="w-3.5 h-3.5" />
                          <span>3D GLB</span>
                          <input
                            type="file"
                            accept=".glb,.gltf,model/gltf-binary,model/gltf+json"
                            className="hidden"
                            onChange={(e) =>
                              void handleModel3dUpload(e.target.files?.[0], (url) =>
                                updateTarget({ model3dUrl: url })
                              )
                            }
                          />
                        </label>
                      </div>

                      <label className="flex items-center gap-2 bg-card border border-white/10 rounded-xl px-3 py-2 text-xs text-zinc-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(target.minorRestricted)}
                          onChange={(e) => updateTarget({ minorRestricted: e.target.checked })}
                          className="rounded border-white/20 accent-vybePurple"
                        />
                        <Lock className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                        <span>Minor Restricted (18+ Only)</span>
                      </label>
                    </div>
                  );
                })()}

                <div className="flex justify-end gap-2">
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-vybePurple text-white font-extrabold text-xs cursor-pointer"
                  >
                    {editingGift ? 'Save Gift Changes' : 'Create Gift'}
                  </button>
                </div>
              </form>
            )}

            <div className="flex flex-wrap gap-2.5">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={giftSearch}
                  onChange={(e) => setGiftSearch(e.target.value)}
                  placeholder="Search gift name, ID, or category..."
                  className="w-full bg-surface border border-white/10 rounded-xl py-2 pl-9 pr-3 text-xs text-white focus:outline-none focus:border-vybeCyan"
                />
              </div>
              <select
                value={giftCatFilter}
                onChange={(e) => setGiftCatFilter(e.target.value)}
                className="bg-surface border border-white/10 rounded-xl px-3 py-2 text-xs text-white"
              >
                <option value="All">All {sortedCategories.length} Collections</option>
                {sortedCategories.map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.icon} {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="divide-y divide-white/8 max-h-[460px] overflow-y-auto no-scrollbar">
              {filteredGifts.map((g) => {
                const val = formatGiftValuation(g.costVc, economyConfig);
                return (
                  <div
                    key={g.id}
                    className="py-3 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <GiftArtwork gift={g} size="sm" />
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-white truncate">
                          {g.name}{' '}
                          <span className="text-[10px] font-mono text-zinc-400">({g.id})</span>
                        </div>
                        <div className="text-[11px] text-zinc-400 truncate">
                          {g.category} · {g.rarity} · {g.animationAsset} · fx: {g.soundEffect}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <div className="text-right font-mono tabular-nums mr-2">
                        <div className="text-xs font-bold text-amber-300">
                          {g.costVc.toLocaleString()} VC
                        </div>
                        <div className="text-[10px] text-zinc-400">
                          {val.formattedUsd} USD
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setCreatingGift(false);
                          setEditingGift(g);
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-semibold text-white cursor-pointer"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => onUpsertGift({ ...g, active: !g.active }, false)}
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer ${
                          g.active
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-zinc-700/50 text-zinc-400'
                        }`}
                      >
                        {g.active ? 'Active' : 'Inactive'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
          </div>
        )}

        {/* TAB 2: ECONOMY & FRAUD CONTROLS */}
        {tab === 'economy' && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onSaveEconomyConfig(draftConfig);
            }}
            className="bg-card border border-white/10 rounded-2xl p-5 space-y-5"
          >
            <div className="flex items-center gap-2">
              <Sliders className="w-4 h-4 text-vybeCyan" />
              <h2 className="font-display font-bold text-sm text-white">
                Global Economy, Visibility &amp; Fraud Controls
              </h2>
            </div>

            {/* Platform Gift Visibility Switch */}
            <div className="p-4 rounded-2xl bg-surface border border-white/10 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs font-bold text-white">
                  Show Virtual Gifts on Go Live, Live Stream, Feed, Chat, Comments &amp; Shop
                </div>
                <div className="text-[11px] text-zinc-400 mt-0.5">
                  Currently {draftConfig.giftsVisible ? 'VISIBLE' : 'HIDDEN'} across public platform surfaces. Keep OFF to hide all gifts everywhere while keeping Coin Shop &amp; Wallet active.
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  setDraftConfig((c) => ({ ...c, giftsVisible: !c.giftsVisible }))
                }
                className={`px-4 py-2 rounded-xl text-xs font-extrabold cursor-pointer transition ${
                  draftConfig.giftsVisible
                    ? 'bg-vybePurple text-white'
                    : 'bg-zinc-700 text-zinc-200'
                }`}
              >
                {draftConfig.giftsVisible ? 'Gifts: VISIBLE' : 'Gifts: HIDDEN'}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs text-zinc-400 mb-1">
                  VC per $1 USD (Official: 100)
                </label>
                <input
                  type="number"
                  min={1}
                  value={draftConfig.vcPerUsd ?? 100}
                  onChange={(e) =>
                    setDraftConfig((c) => ({ ...c, vcPerUsd: Math.max(1, Number(e.target.value)) }))
                  }
                  className="w-full bg-surface border border-white/10 rounded-xl px-3 py-2 text-xs text-vybeCyan font-mono"
                />
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">
                  KES per $1 USD (Settlement Ref)
                </label>
                <input
                  type="number"
                  min={1}
                  value={draftConfig.kesPerUsd}
                  onChange={(e) =>
                    setDraftConfig((c) => ({ ...c, kesPerUsd: Number(e.target.value) }))
                  }
                  className="w-full bg-surface border border-white/10 rounded-xl px-3 py-2 text-xs text-white font-mono"
                />
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">
                  Unit Scale Ratio
                </label>
                <input
                  type="number"
                  step="0.1"
                  min={0.1}
                  value={draftConfig.coinToKesRate}
                  onChange={(e) =>
                    setDraftConfig((c) => ({
                      ...c,
                      coinToKesRate: Number(e.target.value),
                    }))
                  }
                  className="w-full bg-surface border border-white/10 rounded-xl px-3 py-2 text-xs text-white font-mono"
                />
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">
                  Creator Share (%)
                </label>
                <input
                  type="number"
                  min={10}
                  max={90}
                  value={draftConfig.creatorSharePercent}
                  onChange={(e) => {
                    const creator = Math.min(90, Math.max(10, Number(e.target.value)));
                    setDraftConfig((c) => ({
                      ...c,
                      creatorSharePercent: creator,
                      platformSharePercent: 100 - creator,
                    }));
                  }}
                  className="w-full bg-surface border border-white/10 rounded-xl px-3 py-2 text-xs text-white font-mono"
                />
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">
                  Vybe Connect Share (%)
                </label>
                <input
                  type="number"
                  readOnly
                  value={draftConfig.platformSharePercent}
                  className="w-full bg-surface/60 border border-white/10 rounded-xl px-3 py-2 text-xs text-zinc-400 font-mono"
                />
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">
                  Min Deposit (USD)
                </label>
                <input
                  type="number"
                  step="0.5"
                  min={0.5}
                  value={draftConfig.minDepositUsd ?? 1}
                  onChange={(e) =>
                    setDraftConfig((c) => ({ ...c, minDepositUsd: Number(e.target.value) }))
                  }
                  className="w-full bg-surface border border-white/10 rounded-xl px-3 py-2 text-xs text-white font-mono"
                />
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">
                  Standard Max Deposit (USD)
                </label>
                <input
                  type="number"
                  min={10}
                  value={draftConfig.standardMaxDepositUsd ?? 500}
                  onChange={(e) =>
                    setDraftConfig((c) => ({
                      ...c,
                      standardMaxDepositUsd: Number(e.target.value),
                    }))
                  }
                  className="w-full bg-surface border border-white/10 rounded-xl px-3 py-2 text-xs text-white font-mono"
                />
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">
                  High-Value Review Hold Above (USD)
                </label>
                <input
                  type="number"
                  min={10}
                  value={draftConfig.highValueDepositReviewUsd ?? 500}
                  onChange={(e) =>
                    setDraftConfig((c) => ({
                      ...c,
                      highValueDepositReviewUsd: Number(e.target.value),
                    }))
                  }
                  className="w-full bg-surface border border-white/10 rounded-xl px-3 py-2 text-xs text-amber-300 font-mono"
                />
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">
                  Voice Call Rate (VC/min)
                </label>
                <input
                  type="number"
                  step="0.1"
                  min={0.1}
                  value={draftConfig.voiceCallRateVcPerMin ?? 0.5}
                  onChange={(e) =>
                    setDraftConfig((c) => ({
                      ...c,
                      voiceCallRateVcPerMin: Number(e.target.value),
                    }))
                  }
                  className="w-full bg-surface border border-white/10 rounded-xl px-3 py-2 text-xs text-vybeCyan font-mono"
                />
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">
                  Discover Video Rate (VC/min)
                </label>
                <input
                  type="number"
                  step="0.5"
                  min={0.5}
                  value={draftConfig.discoverVideoRateVcPerMin ?? 2}
                  onChange={(e) =>
                    setDraftConfig((c) => ({
                      ...c,
                      discoverVideoRateVcPerMin: Number(e.target.value),
                    }))
                  }
                  className="w-full bg-surface border border-white/10 rounded-xl px-3 py-2 text-xs text-vybeCyan font-mono"
                />
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">
                  Discover Free Intro (Seconds)
                </label>
                <input
                  type="number"
                  min={0}
                  max={300}
                  value={draftConfig.discoverFreeSeconds ?? 30}
                  onChange={(e) =>
                    setDraftConfig((c) => ({
                      ...c,
                      discoverFreeSeconds: Number(e.target.value),
                    }))
                  }
                  className="w-full bg-surface border border-white/10 rounded-xl px-3 py-2 text-xs text-white font-mono"
                />
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">
                  Standard / Premium / VIP Video (VC/m)
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  <input
                    type="number"
                    step="0.5"
                    min={0.5}
                    aria-label="Standard Video VC/min"
                    value={draftConfig.standardVideoRateVcPerMin ?? 2}
                    onChange={(e) =>
                      setDraftConfig((c) => ({
                        ...c,
                        standardVideoRateVcPerMin: Number(e.target.value),
                      }))
                    }
                    className="w-full bg-surface border border-white/10 rounded-lg px-2 py-2 text-xs text-white font-mono"
                  />
                  <input
                    type="number"
                    step="0.5"
                    min={0.5}
                    aria-label="Premium Video VC/min"
                    value={draftConfig.premiumVideoRateVcPerMin ?? 3}
                    onChange={(e) =>
                      setDraftConfig((c) => ({
                        ...c,
                        premiumVideoRateVcPerMin: Number(e.target.value),
                      }))
                    }
                    className="w-full bg-surface border border-white/10 rounded-lg px-2 py-2 text-xs text-white font-mono"
                  />
                  <input
                    type="number"
                    step="0.5"
                    min={0.5}
                    aria-label="VIP Video VC/min"
                    value={draftConfig.vipVideoRateVcPerMin ?? 5}
                    onChange={(e) =>
                      setDraftConfig((c) => ({
                        ...c,
                        vipVideoRateVcPerMin: Number(e.target.value),
                      }))
                    }
                    className="w-full bg-surface border border-white/10 rounded-lg px-2 py-2 text-xs text-white font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">
                  Minimum Gift (VC Coins · 100 VC = $1)
                </label>
                <input
                  type="number"
                  min={100}
                  max={50000}
                  value={draftConfig.minGiftVc}
                  onChange={(e) =>
                    setDraftConfig((c) => ({ ...c, minGiftVc: Number(e.target.value) }))
                  }
                  className="w-full bg-surface border border-white/10 rounded-xl px-3 py-2 text-xs text-white font-mono"
                />
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">
                  Maximum Individual Gift (USD · max $500)
                </label>
                <input
                  type="number"
                  min={100}
                  max={500}
                  value={draftConfig.maxGiftUsd}
                  onChange={(e) =>
                    setDraftConfig((c) => ({ ...c, maxGiftUsd: Number(e.target.value) }))
                  }
                  className="w-full bg-surface border border-white/10 rounded-xl px-3 py-2 text-xs text-white font-mono"
                />
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">
                  High-Value Extra Confirmation (VC)
                </label>
                <input
                  type="number"
                  min={100}
                  value={draftConfig.highValueConfirmVc}
                  onChange={(e) =>
                    setDraftConfig((c) => ({
                      ...c,
                      highValueConfirmVc: Number(e.target.value),
                    }))
                  }
                  className="w-full bg-surface border border-white/10 rounded-xl px-3 py-2 text-xs text-white font-mono"
                />
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">
                  Daily Fraud Spending Cap (VC)
                </label>
                <input
                  type="number"
                  min={1000}
                  value={draftConfig.dailySpendingLimitVc}
                  onChange={(e) =>
                    setDraftConfig((c) => ({
                      ...c,
                      dailySpendingLimitVc: Number(e.target.value),
                    }))
                  }
                  className="w-full bg-surface border border-white/10 rounded-xl px-3 py-2 text-xs text-white font-mono"
                />
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">
                  Monthly Fraud Spending Cap (VC)
                </label>
                <input
                  type="number"
                  min={10000}
                  value={draftConfig.monthlySpendingLimitVc ?? 100000000}
                  onChange={(e) =>
                    setDraftConfig((c) => ({
                      ...c,
                      monthlySpendingLimitVc: Number(e.target.value),
                    }))
                  }
                  className="w-full bg-surface border border-white/10 rounded-xl px-3 py-2 text-xs text-white font-mono"
                />
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">
                  Min Withdrawal (KES)
                </label>
                <input
                  type="number"
                  min={50}
                  value={draftConfig.minWithdrawalKes ?? 500}
                  onChange={(e) =>
                    setDraftConfig((c) => ({ ...c, minWithdrawalKes: Number(e.target.value) }))
                  }
                  className="w-full bg-surface border border-white/10 rounded-xl px-3 py-2 text-xs text-amber-300 font-mono"
                />
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">
                  Max Withdrawal (KES)
                </label>
                <input
                  type="number"
                  min={500}
                  value={draftConfig.maxWithdrawalKes ?? 500000}
                  onChange={(e) =>
                    setDraftConfig((c) => ({ ...c, maxWithdrawalKes: Number(e.target.value) }))
                  }
                  className="w-full bg-surface border border-white/10 rounded-xl px-3 py-2 text-xs text-white font-mono"
                />
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">
                  M-Pesa Fee (KES)
                </label>
                <input
                  type="number"
                  min={0}
                  value={draftConfig.mpesaFeeKes ?? 25}
                  onChange={(e) =>
                    setDraftConfig((c) => ({ ...c, mpesaFeeKes: Number(e.target.value) }))
                  }
                  className="w-full bg-surface border border-white/10 rounded-xl px-3 py-2 text-xs text-white font-mono"
                />
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">
                  Kenyan Bank Fee (KES)
                </label>
                <input
                  type="number"
                  min={0}
                  value={draftConfig.bankFeeKes ?? 100}
                  onChange={(e) =>
                    setDraftConfig((c) => ({ ...c, bankFeeKes: Number(e.target.value) }))
                  }
                  className="w-full bg-surface border border-white/10 rounded-xl px-3 py-2 text-xs text-white font-mono"
                />
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">
                  PayPal Fee (%)
                </label>
                <input
                  type="number"
                  step="0.1"
                  min={0}
                  max={25}
                  value={draftConfig.paypalFeePercent ?? 2.5}
                  onChange={(e) =>
                    setDraftConfig((c) => ({ ...c, paypalFeePercent: Number(e.target.value) }))
                  }
                  className="w-full bg-surface border border-white/10 rounded-xl px-3 py-2 text-xs text-white font-mono"
                />
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">
                  Auto-Review Above (KES)
                </label>
                <input
                  type="number"
                  min={500}
                  value={draftConfig.requireAdminApprovalAboveKes ?? 10000}
                  onChange={(e) =>
                    setDraftConfig((c) => ({
                      ...c,
                      requireAdminApprovalAboveKes: Number(e.target.value),
                    }))
                  }
                  className="w-full bg-surface border border-white/10 rounded-xl px-3 py-2 text-xs text-white font-mono"
                />
              </div>

              <label className="flex items-center gap-2 bg-surface border border-white/10 rounded-xl px-3 py-2 text-xs text-zinc-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draftConfig.requireKycForWithdrawal ?? true}
                  onChange={(e) =>
                    setDraftConfig((c) => ({ ...c, requireKycForWithdrawal: e.target.checked }))
                  }
                  className="accent-vybePurple"
                />
                <span>Require 18+ KYC Before Withdrawals</span>
              </label>

              <label className="flex items-center gap-2 bg-surface border border-white/10 rounded-xl px-3 py-2 text-xs text-zinc-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(draftConfig.autoPayoutsEnabled)}
                  onChange={(e) =>
                    setDraftConfig((c) => ({ ...c, autoPayoutsEnabled: e.target.checked }))
                  }
                  className="accent-vybeCyan"
                />
                <span>Auto-Dispatch Live Provider Payouts</span>
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <button
                type="button"
                onClick={() => setDraftConfig(DEFAULT_ECONOMY_CONFIG)}
                className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-semibold text-zinc-300 cursor-pointer"
              >
                Reset to Official Defaults
              </button>
              <button
                type="submit"
                className="px-5 py-2.5 rounded-xl bg-vybePurple text-white font-extrabold text-xs cursor-pointer hover:brightness-110 transition"
              >
                Save Economy &amp; Fraud Config
              </button>
            </div>
          </form>
        )}

        {/* TAB 3: TRANSACTIONS, PAYSTACK MONITORING, REFUNDS & PAYOUTS */}
        {tab === 'financial' && (
          <div className="space-y-5">
            {/* Period Filter & Official Financial Intelligence KPIs */}
            <div className="bg-card border border-white/10 rounded-2xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display font-bold text-sm text-white flex items-center gap-2">
                    <BarChart3 className="w-4 h-4 text-vybeCyan" />
                    <span>Platform Financial Intelligence &amp; Reconciliation</span>
                  </h2>
                  <p className="text-[11px] text-zinc-400">
                    {financialReport
                      ? `Window: ${new Date(financialReport.fromIso).toLocaleDateString()} — ${new Date(financialReport.toIso).toLocaleDateString()}`
                      : 'Live server-authoritative ledger report'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: 'today', label: 'Today' },
                      { id: 'yesterday', label: 'Yesterday' },
                      { id: '7d', label: '7 Days' },
                      { id: '30d', label: '30 Days' },
                      { id: 'custom', label: 'Custom' },
                    ] as const
                  ).map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => setFinancialRange(preset.id)}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer transition ${
                        financialRange === preset.id
                          ? 'bg-vybePurple text-white'
                          : 'bg-surface border border-white/10 text-zinc-300 hover:text-white'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => void handleExportRevenueCsv()}
                    className="px-3 py-1.5 rounded-lg bg-vybeCyan text-obsidian text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer hover:brightness-110"
                  >
                    <Download className="w-3 h-3" />
                    <span>Download CSV</span>
                  </button>
                </div>
              </div>

              {financialRange === 'custom' && (
                <div className="flex flex-wrap items-center gap-2 p-3 rounded-xl bg-surface border border-white/10">
                  <label className="text-[11px] text-zinc-400">From:</label>
                  <input
                    type="date"
                    value={customFromDate}
                    onChange={(e) => setCustomFromDate(e.target.value)}
                    className="bg-obsidian border border-white/15 rounded-lg px-2.5 py-1 text-xs text-white font-mono"
                  />
                  <label className="text-[11px] text-zinc-400">To:</label>
                  <input
                    type="date"
                    value={customToDate}
                    onChange={(e) => setCustomToDate(e.target.value)}
                    className="bg-obsidian border border-white/15 rounded-lg px-2.5 py-1 text-xs text-white font-mono"
                  />
                </div>
              )}

              {reviewActionNotice && (
                <div className="p-2.5 rounded-xl bg-vybeCyan/10 border border-vybeCyan/30 text-xs text-vybeCyan font-semibold">
                  {reviewActionNotice}
                </div>
              )}

              {financialReportLoading && !financialReport ? (
                <div className="py-6 text-center text-xs text-zinc-400">
                  Loading server financial telemetry...
                </div>
              ) : financialReport ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 font-mono tabular-nums">
                  <div className="p-3 rounded-xl bg-surface border border-white/10">
                    <div className="text-[10px] font-sans text-zinc-400">Gross Revenue</div>
                    <div className="text-sm font-extrabold text-white mt-0.5">
                      {formatUsdAmount(financialReport.kpis.grossRevenueUsd)}
                    </div>
                    <div className="text-[10px] text-zinc-500">
                      {formatKesCurrency(financialReport.kpis.grossRevenueKes)}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-surface border border-vybeCyan/30">
                    <div className="text-[10px] font-sans text-zinc-400">
                      Vybe Share ({economyConfig.platformSharePercent}%)
                    </div>
                    <div className="text-sm font-extrabold text-vybeCyan mt-0.5">
                      {formatUsdAmount(financialReport.kpis.platformShareUsd)}
                    </div>
                    <div className="text-[10px] text-zinc-500">
                      {formatKesCurrency(financialReport.kpis.platformShareKes)}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-surface border border-emerald-500/30">
                    <div className="text-[10px] font-sans text-zinc-400">
                      Creator Share ({economyConfig.creatorSharePercent}%)
                    </div>
                    <div className="text-sm font-extrabold text-emerald-400 mt-0.5">
                      {formatUsdAmount(financialReport.kpis.creatorShareUsd)}
                    </div>
                    <div className="text-[10px] text-zinc-500">
                      {formatKesCurrency(financialReport.kpis.creatorShareKes)}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-surface border border-white/10">
                    <div className="text-[10px] font-sans text-zinc-400">Creator Payouts Settled</div>
                    <div className="text-sm font-extrabold text-white mt-0.5">
                      {formatUsdAmount(financialReport.kpis.creatorPayoutsUsd)}
                    </div>
                    <div className="text-[10px] text-zinc-500">
                      {formatKesCurrency(financialReport.kpis.creatorPayoutsKes)}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-surface border border-white/10">
                    <div className="text-[10px] font-sans text-zinc-400">VC Purchased / Spent</div>
                    <div className="text-sm font-extrabold text-amber-300 mt-0.5">
                      {formatVc(financialReport.kpis.vcPurchasedTotal)} / {formatVc(financialReport.kpis.vcSpentTotal)} VC
                    </div>
                    <div className="text-[10px] text-zinc-500">
                      Gifts: {formatVc(financialReport.kpis.vcSpentGifts)} · Calls: {formatVc(financialReport.kpis.vcSpentCalls)}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-surface border border-white/10">
                    <div className="text-[10px] font-sans text-zinc-400">DAU / Paying Users</div>
                    <div className="text-sm font-extrabold text-white mt-0.5">
                      {financialReport.kpis.dailyActiveUsers} / {financialReport.kpis.dailyPayingUsers}
                    </div>
                    <div className="text-[10px] text-zinc-500">Active / Paid in range</div>
                  </div>
                  <div className="p-3 rounded-xl bg-surface border border-white/10">
                    <div className="text-[10px] font-sans text-zinc-400">Discover &amp; Paid Call Mins</div>
                    <div className="text-sm font-extrabold text-vybeCyan mt-0.5">
                      {financialReport.kpis.discoverConnectionsCount} · {financialReport.kpis.paidCallMinutes}m
                    </div>
                    <div className="text-[10px] text-zinc-500">Discover matches · Billed mins</div>
                  </div>
                  <div className="p-3 rounded-xl bg-surface border border-rose-500/25">
                    <div className="text-[10px] font-sans text-zinc-400">Refunds &amp; Suspicious Alerts</div>
                    <div className="text-sm font-extrabold text-vybePink mt-0.5">
                      {financialReport.kpis.refundsAndChargebacksCount} ({formatUsdAmount(financialReport.kpis.refundsAndChargebacksUsd)})
                    </div>
                    <div className="text-[10px] text-zinc-500">
                      Alerts: {financialReport.kpis.suspiciousAlertsCount} · Holds: {financialReport.kpis.pendingHighValueDepositsCount}
                    </div>
                  </div>
                </div>
              ) : null}
            </div>

            {/* High-Value Deposit Review Queue & VIP Higher Limit Requests */}
            {financialReport && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <div className="bg-card border border-white/10 rounded-2xl p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display font-bold text-sm text-white">
                      High-Value Deposit Review Queue ({financialReport.pendingDepositReviews.length})
                    </h3>
                    <span className="text-[10px] text-amber-300 font-mono">
                      &gt;${economyConfig.highValueDepositReviewUsd ?? 500} Hold
                    </span>
                  </div>
                  {financialReport.pendingDepositReviews.length === 0 ? (
                    <p className="text-xs text-zinc-500 py-3">
                      No high-value deposits currently held for review.
                    </p>
                  ) : (
                    <div className="divide-y divide-white/8 max-h-[280px] overflow-y-auto no-scrollbar">
                      {financialReport.pendingDepositReviews.map((dep) => (
                        <div key={dep.id} className="py-3 flex flex-wrap items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-white">
                              ${(dep.usdAmount ?? 0).toFixed(2)} USD · {formatVc(dep.coinsPurchased)} VC
                            </div>
                            <div className="text-[11px] text-zinc-400 font-mono truncate">
                              {dep.provider.toUpperCase()} · {dep.reference} · UID: {dep.uid.slice(0, 10)}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              disabled={reviewBusyKey === `dep:${dep.reference}`}
                              onClick={() => void handleReviewHighValueDeposit(dep.reference, 'approved')}
                              className="px-2.5 py-1 rounded-lg bg-emerald-500/20 text-emerald-300 text-[11px] font-bold cursor-pointer disabled:opacity-50"
                            >
                              Approve Credit
                            </button>
                            <button
                              type="button"
                              disabled={reviewBusyKey === `dep:${dep.reference}`}
                              onClick={() => void handleReviewHighValueDeposit(dep.reference, 'rejected')}
                              className="px-2.5 py-1 rounded-lg bg-red-500/20 text-red-300 text-[11px] font-bold cursor-pointer disabled:opacity-50"
                            >
                              Reject
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="bg-card border border-white/10 rounded-2xl p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display font-bold text-sm text-white">
                      VIP Higher Deposit Limit Requests ({financialReport.vipLimitRequests.length})
                    </h3>
                    <span className="text-[10px] text-vybeCyan font-mono">
                      Std Max ${economyConfig.standardMaxDepositUsd ?? 500}
                    </span>
                  </div>
                  {financialReport.vipLimitRequests.length === 0 ? (
                    <p className="text-xs text-zinc-500 py-3">
                      No VIP higher deposit limit requests submitted.
                    </p>
                  ) : (
                    <div className="divide-y divide-white/8 max-h-[280px] overflow-y-auto no-scrollbar">
                      {financialReport.vipLimitRequests.map((reqItem) => (
                        <div key={reqItem.id} className="py-3 flex flex-wrap items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-white flex items-center gap-1.5">
                              <span>{reqItem.handle}</span>
                              <span className="text-vybeCyan font-mono">
                                → ${reqItem.requestedMaxUsd.toLocaleString()} USD
                              </span>
                              <span
                                className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                                  reqItem.status === 'approved'
                                    ? 'bg-emerald-500/20 text-emerald-300'
                                    : reqItem.status === 'rejected'
                                    ? 'bg-red-500/20 text-red-300'
                                    : 'bg-amber-500/20 text-amber-300'
                                }`}
                              >
                                {reqItem.status}
                              </span>
                            </div>
                            <div className="text-[11px] text-zinc-400 truncate">
                              {reqItem.reason}
                            </div>
                          </div>
                          {reqItem.status === 'pending' && (
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                disabled={reviewBusyKey === `vip:${reqItem.id}`}
                                onClick={() => void handleReviewVipRequest(reqItem, 'approved')}
                                className="px-2.5 py-1 rounded-lg bg-emerald-500/20 text-emerald-300 text-[11px] font-bold cursor-pointer disabled:opacity-50"
                              >
                                Approve
                              </button>
                              <button
                                type="button"
                                disabled={reviewBusyKey === `vip:${reqItem.id}`}
                                onClick={() => void handleReviewVipRequest(reqItem, 'rejected')}
                                className="px-2.5 py-1 rounded-lg bg-red-500/20 text-red-300 text-[11px] font-bold cursor-pointer disabled:opacity-50"
                              >
                                Reject
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Revenue & 70/30 Split Breakdown */}
            <div className="bg-card border border-white/10 rounded-2xl p-5 grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <div className="text-[11px] text-zinc-400">Gross Gift Volume</div>
                <div className="text-sm font-extrabold text-white font-mono tabular-nums mt-0.5">
                  {formatKesCurrency(serverSummary?.totalGrossGiftKes ?? revenueStats.grossGiftKes)}
                </div>
                <div className="text-[10px] text-zinc-500 mt-0.5 font-mono">
                  {serverSummary?.totalGiftsSent ?? 0} total gifts
                </div>
              </div>
              <div>
                <div className="text-[11px] text-zinc-400">Creator Earnings ({economyConfig.creatorSharePercent}%)</div>
                <div className="text-sm font-extrabold text-emerald-400 font-mono tabular-nums mt-0.5">
                  {formatKesCurrency(serverSummary?.totalCreatorEarningsKes ?? revenueStats.creatorEarningsKes)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-zinc-400">Vybe Revenue ({economyConfig.platformSharePercent}%)</div>
                <div className="text-sm font-extrabold text-vybeCyan font-mono tabular-nums mt-0.5">
                  {formatKesCurrency(serverSummary?.totalPlatformCommissionKes ?? revenueStats.platformCommissionKes)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-zinc-400">Refunds / Chargebacks</div>
                <div className="text-sm font-extrabold text-vybePink font-mono tabular-nums mt-0.5">
                  {formatKesCurrency(serverSummary?.reversedTopUpsKes ?? revenueStats.refundedOrChargebackKes)}
                </div>
              </div>
            </div>

            {/* Payment Gateway Analytics (Server Ledger) */}
            {serverSummary && (
              <div className="bg-card border border-white/10 rounded-2xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-display font-bold text-sm text-white">
                    Payment Gateway Telemetry (Paystack &amp; PayPal)
                  </h2>
                  <span className="text-[11px] text-zinc-400 font-mono">
                    Total Coin Purchases: {serverSummary.totalCoinPurchasesCount}
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                  <div className="bg-surface border border-white/10 rounded-xl p-3">
                    <div className="text-[10px] text-zinc-400">Paystack Tx</div>
                    <div className="text-base font-extrabold text-white font-mono mt-0.5">
                      {serverSummary.paystackTxCount}
                    </div>
                  </div>
                  <div className="bg-surface border border-white/10 rounded-xl p-3">
                    <div className="text-[10px] text-zinc-400">PayPal Tx</div>
                    <div className="text-base font-extrabold text-sky-300 font-mono mt-0.5">
                      {serverSummary.paypalTxCount}
                    </div>
                  </div>
                  <div className="bg-surface border border-white/10 rounded-xl p-3">
                    <div className="text-[10px] text-emerald-300">Successful</div>
                    <div className="text-base font-extrabold text-emerald-400 font-mono mt-0.5">
                      {serverSummary.successfulPaymentsCount}
                    </div>
                  </div>
                  <div className="bg-surface border border-white/10 rounded-xl p-3">
                    <div className="text-[10px] text-amber-300">Pending</div>
                    <div className="text-base font-extrabold text-amber-300 font-mono mt-0.5">
                      {serverSummary.pendingPaymentsCount}
                    </div>
                  </div>
                  <div className="bg-surface border border-white/10 rounded-xl p-3">
                    <div className="text-[10px] text-red-300">Failed</div>
                    <div className="text-base font-extrabold text-red-400 font-mono mt-0.5">
                      {serverSummary.failedPaymentsCount}
                    </div>
                  </div>
                  <div className="bg-surface border border-white/10 rounded-xl p-3">
                    <div className="text-[10px] text-zinc-400">Cancelled</div>
                    <div className="text-base font-extrabold text-zinc-300 font-mono mt-0.5">
                      {serverSummary.cancelledPaymentsCount}
                    </div>
                  </div>
                </div>

                {serverSummary.recentPaymentTransactions.length > 0 && (
                  <div className="divide-y divide-white/8 max-h-[280px] overflow-y-auto no-scrollbar border-t border-white/10 pt-2">
                    {serverSummary.recentPaymentTransactions.map((ptx) => (
                      <div
                        key={ptx.id}
                        className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-white truncate">
                            {ptx.provider.toUpperCase()} · {ptx.coinsPurchased.toLocaleString()} VC ({ptx.baseCoins.toLocaleString()} + {ptx.bonusCoins.toLocaleString()} bonus)
                          </div>
                          <div className="text-[11px] text-zinc-400 font-mono truncate">
                            {ptx.reference} · UID: {ptx.uid.slice(0, 12)} · {new Date(ptx.createdAt).toLocaleString()}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="font-bold text-white font-mono">
                            {formatKesCurrency(ptx.amountKes)}
                          </div>
                          <div
                            className={`text-[10px] font-bold uppercase ${
                              ptx.paymentStatus === 'successful'
                                ? 'text-emerald-400'
                                : ptx.paymentStatus === 'pending'
                                ? 'text-amber-300'
                                : ptx.paymentStatus === 'cancelled'
                                ? 'text-zinc-400'
                                : 'text-red-400'
                            }`}
                          >
                            {ptx.paymentStatus} · {ptx.verificationStatus}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Creator Withdrawal Approvals (6-State KES Lifecycle & Provider Reconciliation) */}
            {(() => {
              const effectiveWithdrawals =
                serverWithdrawals.length > 0 ? serverWithdrawals : withdrawals;
              const filteredWithdrawals =
                withdrawalStatusFilter === 'all'
                  ? effectiveWithdrawals
                  : effectiveWithdrawals.filter(
                      (w) => normalizeWithdrawalStatus(w.status) === withdrawalStatusFilter
                    );

              const handleAdminWdAction = async (
                w: WithdrawalRecord,
                action:
                  | 'under_review'
                  | 'dispatch_provider'
                  | 'confirm_manual_settlement'
                  | 'fail'
                  | 'reverse'
                  | 'reconcile'
              ) => {
                setWithdrawalActionNotice(null);
                const token = await getAuthToken?.();
                if (!token) return;
                if (action === 'reconcile') {
                  const res = await fetch(
                    `/api/payouts/reconcile/${encodeURIComponent(w.reference)}`,
                    {
                      method: 'POST',
                      headers: { Authorization: `Bearer ${token}` },
                    }
                  );
                  const data = (await res.json()) as {
                    receipt?: WithdrawalRecord;
                    error?: string;
                    message?: string;
                  };
                  if (!res.ok) {
                    setWithdrawalActionNotice(data.error || 'Reconciliation failed.');
                    return;
                  }
                  if (data.receipt) {
                    setServerWithdrawals((prev) =>
                      prev.map((x) => (x.reference === w.reference ? data.receipt! : x))
                    );
                  }
                  setWithdrawalActionNotice(
                    data.message || `Reconciled ${w.reference}: ${data.receipt?.status || w.status}`
                  );
                  return;
                }

                const manualRef = (settlementRefs[w.reference] || '').trim();
                const res = await fetch(
                  `/api/admin/payouts/${encodeURIComponent(w.reference)}`,
                  {
                    method: 'PATCH',
                    headers: {
                      'Content-Type': 'application/json',
                      Authorization: `Bearer ${token}`,
                    },
                    body: JSON.stringify({
                      action,
                      providerReference:
                        action === 'confirm_manual_settlement' ? manualRef : undefined,
                      note:
                        action === 'confirm_manual_settlement'
                          ? `Verified settlement ref ${manualRef}`
                          : undefined,
                    }),
                  }
                );
                const data = (await res.json()) as {
                  receipt?: WithdrawalRecord;
                  auditLog?: WithdrawalAuditLog;
                  error?: string;
                };
                if (!res.ok) {
                  setWithdrawalActionNotice(data.error || 'Unable to update withdrawal status.');
                  return;
                }
                if (data.receipt) {
                  setServerWithdrawals((prev) =>
                    prev.map((x) => (x.reference === w.reference ? data.receipt! : x))
                  );
                }
                if (data.auditLog) {
                  setWithdrawalAuditLogs((prev) => [data.auditLog!, ...prev]);
                }
                setWithdrawalActionNotice(`Updated ${w.reference} → ${data.receipt?.status}`);
              };

              return (
                <div className="bg-card border border-white/10 rounded-2xl p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="font-display font-bold text-sm text-white">
                        Creator Withdrawal &amp; Real-Money Payout Queue ({filteredWithdrawals.length})
                      </h2>
                      <p className="text-[11px] text-zinc-400">
                        Only mark Completed after verified Paystack/PayPal webhook or official settlement transaction reference.
                      </p>
                    </div>
                    <select
                      value={withdrawalStatusFilter}
                      onChange={(e) =>
                        setWithdrawalStatusFilter(e.target.value as 'all' | WithdrawalStatus)
                      }
                      className="bg-surface border border-white/10 rounded-xl px-3 py-1.5 text-xs text-white"
                    >
                      <option value="all">All 6 Statuses</option>
                      <option value="pending">Pending</option>
                      <option value="under_review">Under Review</option>
                      <option value="processing">Processing</option>
                      <option value="completed">Completed</option>
                      <option value="failed">Failed</option>
                      <option value="reversed">Reversed</option>
                    </select>
                  </div>

                  {withdrawalActionNotice && (
                    <div className="p-2.5 rounded-xl bg-vybeCyan/10 border border-vybeCyan/30 text-xs text-vybeCyan font-semibold">
                      {withdrawalActionNotice}
                    </div>
                  )}

                  {filteredWithdrawals.length === 0 ? (
                    <p className="text-xs text-zinc-500 py-3">
                      No withdrawal requests matching filter.
                    </p>
                  ) : (
                    <div className="divide-y divide-white/8 max-h-[420px] overflow-y-auto no-scrollbar">
                      {filteredWithdrawals.map((w) => {
                        const normStatus = normalizeWithdrawalStatus(w.status);
                        return (
                          <div key={w.id} className="py-3.5 space-y-2">
                            <div className="flex flex-wrap items-start justify-between gap-3">
                              <div className="min-w-0 space-y-0.5">
                                <div className="text-xs font-bold text-white flex flex-wrap items-center gap-2">
                                  <span className="font-mono text-vybeCyan">
                                    {formatKesCurrency(w.amountKes)}
                                  </span>
                                  <span className="text-[11px] text-zinc-400 font-mono">
                                    (Fee: {formatKesCurrency(w.feeKes ?? 0)} · Net: {formatKesCurrency(w.netAmountKes ?? w.amountKes)})
                                  </span>
                                  <span
                                    className={`px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase ${withdrawalStatusBadgeClass(
                                      normStatus
                                    )}`}
                                  >
                                    {normStatus.replace('_', ' ')}
                                  </span>
                                </div>
                                <div className="text-[11px] text-zinc-300 font-mono">
                                  {w.channel.toUpperCase()} → {w.destination}
                                  {w.channelDetails?.bankName ? ` (${w.channelDetails.bankName})` : ''}
                                </div>
                                <div className="text-[11px] text-zinc-400 font-mono">
                                  Ref: {w.reference} · UID: {(w.uid || 'unknown').slice(0, 14)} · {new Date(w.createdAt).toLocaleString()}
                                </div>
                                {w.providerReference && (
                                  <div className="text-[11px] text-emerald-300 font-mono">
                                    Provider Ref: {w.providerReference} ({w.providerStatus || w.providerMode})
                                  </div>
                                )}
                                {w.fraudFlags && w.fraudFlags.length > 0 && (
                                  <div className="flex flex-wrap gap-1 pt-0.5">
                                    {w.fraudFlags.map((flag) => (
                                      <span
                                        key={flag}
                                        className="px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/30 text-[10px] font-mono text-amber-300"
                                      >
                                        FLAG: {flag}
                                      </span>
                                    ))}
                                  </div>
                                )}
                              </div>

                              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                                {normStatus === 'pending' && (
                                  <button
                                    type="button"
                                    onClick={() => handleAdminWdAction(w, 'under_review')}
                                    className="px-2.5 py-1.5 rounded-lg bg-amber-500/20 text-amber-200 text-[11px] font-bold cursor-pointer"
                                  >
                                    Hold Review
                                  </button>
                                )}
                                {(normStatus === 'pending' || normStatus === 'under_review') && (
                                  <button
                                    type="button"
                                    onClick={() => handleAdminWdAction(w, 'dispatch_provider')}
                                    className="px-2.5 py-1.5 rounded-lg bg-sky-500/20 text-sky-200 text-[11px] font-bold cursor-pointer"
                                  >
                                    Dispatch Provider
                                  </button>
                                )}
                                {normStatus === 'processing' && (
                                  <button
                                    type="button"
                                    onClick={() => handleAdminWdAction(w, 'reconcile')}
                                    className="px-2.5 py-1.5 rounded-lg bg-vybeCyan/20 text-vybeCyan text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <RefreshCw className="w-3 h-3" />
                                    <span>Reconcile</span>
                                  </button>
                                )}
                                {(normStatus === 'pending' ||
                                  normStatus === 'under_review' ||
                                  normStatus === 'processing') && (
                                  <>
                                    <input
                                      type="text"
                                      value={settlementRefs[w.reference] ?? ''}
                                      onChange={(e) =>
                                        setSettlementRefs((prev) => ({
                                          ...prev,
                                          [w.reference]: e.target.value,
                                        }))
                                      }
                                      placeholder="Official TX ref..."
                                      className="bg-surface border border-white/15 rounded-lg px-2 py-1 text-[11px] text-white font-mono w-32"
                                    />
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleAdminWdAction(w, 'confirm_manual_settlement')
                                      }
                                      className="px-2.5 py-1.5 rounded-lg bg-emerald-500/20 text-emerald-300 text-[11px] font-bold cursor-pointer"
                                    >
                                      Confirm Settled
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleAdminWdAction(w, 'fail')}
                                      className="px-2.5 py-1.5 rounded-lg bg-red-500/20 text-red-300 text-[11px] font-semibold cursor-pointer"
                                    >
                                      Fail &amp; Refund
                                    </button>
                                  </>
                                )}
                                {(normStatus === 'processing' || normStatus === 'completed') && (
                                  <button
                                    type="button"
                                    onClick={() => handleAdminWdAction(w, 'reverse')}
                                    className="px-2.5 py-1.5 rounded-lg bg-rose-500/20 text-rose-300 text-[11px] font-semibold cursor-pointer"
                                  >
                                    Reverse
                                  </button>
                                )}
                                {!getAuthToken && w.status === 'pending' && (
                                  <button
                                    type="button"
                                    onClick={() => onUpdateWithdrawalStatus(w.id, 'approved')}
                                    className="px-2.5 py-1.5 rounded-lg bg-vybePurple text-white text-[11px] font-bold cursor-pointer"
                                  >
                                    Approve
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Wallet & Paystack Monitoring + Refund / Chargeback Reconciliation */}
            <div className="bg-card border border-white/10 rounded-2xl p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display font-bold text-sm text-white flex items-center gap-2">
                  <Coins className="w-4 h-4 text-amber-300" />
                  <span>Wallet &amp; Paystack Transactions ({filteredTx.length})</span>
                </h2>
                <select
                  value={txStatusFilter}
                  onChange={(e) => setTxStatusFilter(e.target.value)}
                  className="bg-surface border border-white/10 rounded-xl px-3 py-1.5 text-xs text-white"
                >
                  <option value="all">All Statuses</option>
                  <option value="verified">Verified</option>
                  <option value="completed">Completed</option>
                  <option value="pending">Pending</option>
                  <option value="refunded">Refunded</option>
                  <option value="chargeback">Chargeback</option>
                </select>
              </div>

              {filteredTx.length === 0 ? (
                <p className="text-xs text-zinc-500 py-4">No matching transactions.</p>
              ) : (
                <div className="divide-y divide-white/8 max-h-[380px] overflow-y-auto no-scrollbar">
                  {filteredTx.map((tx) => (
                    <div
                      key={tx.id}
                      className="py-3 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-white truncate">
                          {tx.description}
                        </div>
                        <div className="text-[11px] text-zinc-400 font-mono truncate">
                          {tx.reference} · {tx.provider} · {tx.status} ·{' '}
                          {formatUsdAmount(tx.usdAmount ?? internalUnitToUsd(tx.amountKes, economyConfig))}
                        </div>
                      </div>

                      {tx.status !== 'refunded' && tx.status !== 'chargeback' && (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => onReconcileTransaction(tx.id, 'refunded')}
                            className="px-2.5 py-1 rounded-lg bg-amber-400/15 hover:bg-amber-400/25 text-amber-300 text-[11px] font-semibold cursor-pointer"
                          >
                            Refund
                          </button>
                          <button
                            type="button"
                            onClick={() => onReconcileTransaction(tx.id, 'chargeback')}
                            className="px-2.5 py-1 rounded-lg bg-red-500/15 hover:bg-red-500/25 text-red-300 text-[11px] font-semibold cursor-pointer"
                          >
                            Chargeback
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Paystack Webhook Logs */}
            <div className="bg-card border border-white/10 rounded-2xl p-5 space-y-3">
              <h2 className="font-display font-bold text-sm text-white">
                Paystack Signed Webhook Events ({webhookLogs.length})
              </h2>
              {webhookLogs.length === 0 ? (
                <p className="text-xs text-zinc-500 py-3">
                  No Paystack webhook deliveries logged yet.
                </p>
              ) : (
                <div className="divide-y divide-white/8 max-h-[260px] overflow-y-auto no-scrollbar">
                  {webhookLogs.map((w) => (
                    <div key={w.id} className="py-2.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-white truncate">
                          {w.event} · {w.reference}
                        </div>
                        <div className="text-[11px] text-zinc-400 font-mono">
                          Status: {w.status} · {w.receivedAt}
                        </div>
                      </div>
                      <div className="text-xs font-bold text-vybeCyan font-mono tabular-nums shrink-0">
                        {formatKesAmount(w.amountKes, economyConfig)}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 3B: REGISTERED USERS, SUSPENSIONS, SUSPICIOUS ALERTS & PROMO COIN PACKAGES */}
        {tab === 'users' && (
          <div className="space-y-5">
            <div className="bg-card border border-white/10 rounded-2xl p-5 space-y-3">
              <h2 className="font-display font-bold text-sm text-white">
                Registered Accounts &amp; Suspension Controls ({adminUsers.length})
              </h2>
              {adminUsers.length === 0 ? (
                <p className="text-xs text-zinc-500 py-3">
                  No synced server user profiles recorded yet.
                </p>
              ) : (
                <div className="divide-y divide-white/8 max-h-[380px] overflow-y-auto no-scrollbar">
                  {adminUsers.map((u) => {
                    const isAgeVerified = u.ageVerified !== false;
                    const kycStatus = u.kycStatus || 'unverified';
                    const isOfficial = Boolean(
                      u.isOfficialAccount || isOfficialVybeAccount({ uid: u.uid })
                    );
                    const isVerifiedBadge = Boolean(u.verified || isOfficial);
                    return (
                      <div
                        key={u.uid}
                        className="py-3 flex flex-wrap items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-white truncate flex flex-wrap items-center gap-1.5">
                            <span className="inline-flex items-center gap-1 min-w-0">
                              <span className="truncate">{u.displayName}</span>
                              {isVerifiedBadge && (
                                <VerifiedBadge size="xs" isOfficial={isOfficial} />
                              )}
                              <span className="text-zinc-300 font-normal">({u.handle})</span>
                            </span>
                            {isOfficial && (
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-[#1D9BF0]/20 text-[#60C0FF]">
                                Official
                              </span>
                            )}
                            <span
                              className={
                                u.accountStatus === 'suspended' ? 'text-vybePink' : 'text-emerald-400'
                              }
                            >
                              · {u.accountStatus.toUpperCase()}
                            </span>
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                isAgeVerified
                                  ? 'bg-emerald-500/15 text-emerald-300'
                                  : 'bg-amber-500/15 text-amber-300'
                              }`}
                            >
                              {isAgeVerified ? '18+ Verified' : 'Minor (<18)'}
                            </span>
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                                kycStatus === 'verified'
                                  ? 'bg-emerald-500/15 text-emerald-300'
                                  : kycStatus === 'pending'
                                  ? 'bg-amber-500/15 text-amber-300'
                                  : kycStatus === 'rejected'
                                  ? 'bg-red-500/15 text-red-300'
                                  : 'bg-zinc-700/50 text-zinc-400'
                              }`}
                            >
                              KYC: {kycStatus}
                            </span>
                          </div>
                          <div className="text-[11px] text-zinc-400 font-mono truncate">
                            UID: {u.uid} · Paid: {u.purchasedCoins.toLocaleString()} VC · Bonus:{' '}
                            {u.bonusCoins.toLocaleString()} VC · Earnings:{' '}
                            {formatKesCurrency(u.availableEarningsKes)}
                            {u.kycLegalName ? ` · KYC Name: ${u.kycLegalName} (*${u.kycIdLast4 || ''})` : ''}
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {!isOfficial && (
                            <button
                              type="button"
                              onClick={async () => {
                                const token = await getAuthToken?.();
                                if (!token) return;
                                const nextVerified = !isVerifiedBadge;
                                const res = await fetch(
                                  `/api/admin/users/${encodeURIComponent(u.uid)}/verified`,
                                  {
                                    method: 'PATCH',
                                    headers: {
                                      'Content-Type': 'application/json',
                                      Authorization: `Bearer ${token}`,
                                    },
                                    body: JSON.stringify({ verified: nextVerified }),
                                  }
                                );
                                if (res.ok) {
                                  setAdminUsers((prev) =>
                                    prev.map((x) =>
                                      x.uid === u.uid ? { ...x, verified: nextVerified } : x
                                    )
                                  );
                                  await adminSetUserVerifiedInFirestore(u.uid, nextVerified);
                                }
                              }}
                              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer inline-flex items-center gap-1 transition ${
                                isVerifiedBadge
                                  ? 'bg-zinc-700/70 text-zinc-200 hover:bg-red-500/20 hover:text-red-300'
                                  : 'bg-[#1D9BF0]/20 text-[#60C0FF] hover:bg-[#1D9BF0]/30'
                              }`}
                            >
                              <VerifiedBadge size="xs" />
                              <span>{isVerifiedBadge ? 'Revoke Badge' : 'Verify Account'}</span>
                            </button>
                          )}
                          {(kycStatus === 'pending' || kycStatus === 'unverified') && (
                            <button
                              type="button"
                              onClick={async () => {
                                const token = await getAuthToken?.();
                                if (!token) return;
                                const res = await fetch(
                                  `/api/admin/users/${encodeURIComponent(u.uid)}/kyc`,
                                  {
                                    method: 'PATCH',
                                    headers: {
                                      'Content-Type': 'application/json',
                                      Authorization: `Bearer ${token}`,
                                    },
                                    body: JSON.stringify({ status: 'verified' }),
                                  }
                                );
                                if (res.ok) {
                                  setAdminUsers((prev) =>
                                    prev.map((x) =>
                                      x.uid === u.uid ? { ...x, kycStatus: 'verified' } : x
                                    )
                                  );
                                }
                              }}
                              className="px-2.5 py-1.5 rounded-lg bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30 text-[11px] font-bold cursor-pointer"
                            >
                              Approve KYC
                            </button>
                          )}
                          {kycStatus === 'pending' && (
                            <button
                              type="button"
                              onClick={async () => {
                                const token = await getAuthToken?.();
                                if (!token) return;
                                const res = await fetch(
                                  `/api/admin/users/${encodeURIComponent(u.uid)}/kyc`,
                                  {
                                    method: 'PATCH',
                                    headers: {
                                      'Content-Type': 'application/json',
                                      Authorization: `Bearer ${token}`,
                                    },
                                    body: JSON.stringify({
                                      status: 'rejected',
                                      reason: 'ID details could not be verified.',
                                    }),
                                  }
                                );
                                if (res.ok) {
                                  setAdminUsers((prev) =>
                                    prev.map((x) =>
                                      x.uid === u.uid ? { ...x, kycStatus: 'rejected' } : x
                                    )
                                  );
                                }
                              }}
                              className="px-2.5 py-1.5 rounded-lg bg-red-500/20 text-red-300 text-[11px] font-bold cursor-pointer"
                            >
                              Reject KYC
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={async () => {
                              const token = await getAuthToken?.();
                              if (!token) return;
                              const nextVerified = !isAgeVerified;
                              const res = await fetch(
                                `/api/admin/users/${encodeURIComponent(u.uid)}/age-verified`,
                                {
                                  method: 'PATCH',
                                  headers: {
                                    'Content-Type': 'application/json',
                                    Authorization: `Bearer ${token}`,
                                  },
                                  body: JSON.stringify({ ageVerified: nextVerified }),
                                }
                              );
                              if (res.ok) {
                                setAdminUsers((prev) =>
                                  prev.map((x) =>
                                    x.uid === u.uid ? { ...x, ageVerified: nextVerified } : x
                                  )
                                );
                              }
                            }}
                            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer ${
                              isAgeVerified
                                ? 'bg-amber-500/15 text-amber-300 hover:bg-amber-500/25'
                                : 'bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30'
                            }`}
                          >
                            {isAgeVerified ? 'Set Minor (<18)' : 'Verify 18+'}
                          </button>
                          {u.role !== 'admin' && (
                            <button
                              type="button"
                              onClick={async () => {
                                const token = await getAuthToken?.();
                                if (!token) return;
                                const nextStatus =
                                  u.accountStatus === 'suspended' ? 'active' : 'suspended';
                                const res = await fetch(
                                  `/api/admin/users/${encodeURIComponent(u.uid)}/status`,
                                  {
                                    method: 'PATCH',
                                    headers: {
                                      'Content-Type': 'application/json',
                                      Authorization: `Bearer ${token}`,
                                    },
                                    body: JSON.stringify({ accountStatus: nextStatus }),
                                  }
                                );
                                if (res.ok) {
                                  setAdminUsers((prev) =>
                                    prev.map((x) =>
                                      x.uid === u.uid ? { ...x, accountStatus: nextStatus } : x
                                    )
                                  );
                                }
                              }}
                              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                                u.accountStatus === 'suspended'
                                  ? 'bg-emerald-500/20 text-emerald-300'
                                  : 'bg-red-500/20 text-red-300'
                              }`}
                            >
                              {u.accountStatus === 'suspended' ? 'Reactivate' : 'Suspend'}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="bg-card border border-white/10 rounded-2xl p-5 space-y-3">
              <h2 className="font-display font-bold text-sm text-white">
                Suspicious Activity &amp; Anti-Abuse Alerts ({suspiciousAlerts.length})
              </h2>
              {suspiciousAlerts.length === 0 ? (
                <p className="text-xs text-zinc-500 py-3">
                  Zero suspicious wallet or burst gifting anomalies detected.
                </p>
              ) : (
                <div className="divide-y divide-white/8 max-h-[240px] overflow-y-auto no-scrollbar">
                  {suspiciousAlerts.map((a) => (
                    <div key={a.id} className="py-2.5 flex items-center justify-between gap-3">
                      <div>
                        <div className="text-xs font-bold text-vybePink">
                          [{a.severity.toUpperCase()}] {a.handle} · {a.reason}
                        </div>
                        <div className="text-[11px] text-zinc-400 font-mono">
                          UID: {a.uid} · {a.createdAt}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-card border border-white/10 rounded-2xl p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display font-bold text-sm text-white">
                    KES Coin Packages &amp; Promotional Bonus Coins ({draftPackages.length})
                  </h2>
                  <p className="text-[11px] text-zinc-400">
                    Edit Kenyan Shillings (KES) pricing, base coins, and bonus coins displayed in Buy Coins.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {packageSaveMessage && (
                    <span className="text-[11px] text-emerald-400 font-semibold">
                      {packageSaveMessage}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={async () => {
                      setPackageSaveMessage(null);
                      onSaveCoinPackages?.(draftPackages);
                      const token = await getAuthToken?.();
                      if (!token) return;
                      const res = await fetch('/api/admin/coin-packages', {
                        method: 'POST',
                        headers: {
                          'Content-Type': 'application/json',
                          Authorization: `Bearer ${token}`,
                        },
                        body: JSON.stringify({ coinPackages: draftPackages }),
                      });
                      setPackageSaveMessage(
                        res.ok ? 'Packages saved to server' : 'Failed to save packages'
                      );
                    }}
                    className="px-4 py-2 rounded-xl bg-vybePurple text-white font-extrabold text-xs cursor-pointer"
                  >
                    Save Coin Packages
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {draftPackages.map((pkg, i) => (
                  <div
                    key={pkg.id}
                    className="p-3 rounded-xl bg-surface border border-white/10 space-y-2.5"
                  >
                    <div className="flex items-center justify-between text-xs font-bold text-white">
                      <span>{pkg.name}</span>
                      <span className="text-amber-300 font-mono">
                        {formatKesCurrency(pkg.kes)} · {pkg.totalVc.toLocaleString()} VC
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label className="block text-[10px] text-zinc-400 mb-0.5">Price (KES)</label>
                        <input
                          type="number"
                          min={50}
                          value={pkg.kes}
                          onChange={(e) => {
                            const kes = Math.max(50, Number(e.target.value) || pkg.kes);
                            const usd =
                              Math.round((kes / Math.max(1, economyConfig.kesPerUsd)) * 100) / 100;
                            setDraftPackages((prev) =>
                              prev.map((p, idx) =>
                                idx === i
                                  ? {
                                      ...p,
                                      kes,
                                      usd,
                                      label: formatKesCurrency(kes),
                                    }
                                  : p
                              )
                            );
                          }}
                          className="w-full bg-card border border-white/10 rounded-lg px-2 py-1 text-xs text-amber-300 font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-zinc-400 mb-0.5">Paid VC</label>
                        <input
                          type="number"
                          min={1}
                          value={pkg.vc}
                          onChange={(e) => {
                            const vc = Math.max(1, Number(e.target.value) || pkg.vc);
                            setDraftPackages((prev) =>
                              prev.map((p, idx) =>
                                idx === i ? { ...p, vc, totalVc: vc + (p.bonusVc ?? 0) } : p
                              )
                            );
                          }}
                          className="w-full bg-card border border-white/10 rounded-lg px-2 py-1 text-xs text-white font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-vybeCyan mb-0.5">Bonus VC</label>
                        <input
                          type="number"
                          min={0}
                          value={pkg.bonusVc ?? 0}
                          onChange={(e) => {
                            const bonusVc = Math.max(0, Number(e.target.value) || 0);
                            setDraftPackages((prev) =>
                              prev.map((p, idx) =>
                                idx === i
                                  ? { ...p, bonusVc, totalVc: p.vc + bonusVc }
                                  : p
                              )
                            );
                          }}
                          className="w-full bg-card border border-white/10 rounded-lg px-2 py-1 text-xs text-vybeCyan font-mono"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: MODERATION */}
        {tab === 'moderation' && (
          <div className="space-y-5">
            <div className="bg-card border border-white/10 rounded-2xl p-5 space-y-3">
              <h2 className="font-display font-bold text-sm text-white">
                Server Safety &amp; Auto-Filter Moderation Queue ({serverReports.length})
              </h2>
              {serverReports.length === 0 ? (
                <p className="text-xs text-zinc-500 py-3">
                  No server auto-filtered or API reports in queue.
                </p>
              ) : (
                <div className="divide-y divide-white/8">
                  {serverReports.map((r) => (
                    <div
                      key={r.id}
                      className="py-3 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-white">
                          [{r.source || 'server'}] {r.targetType.toUpperCase()} · {r.targetId}
                        </div>
                        <div className="text-xs text-zinc-400">{r.reason}</div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {r.status !== 'resolved' ? (
                          <button
                            type="button"
                            onClick={async () => {
                              const token = await getAuthToken?.();
                              if (!token) return;
                              const res = await fetch(
                                `/api/moderation/reports/${encodeURIComponent(r.id)}`,
                                {
                                  method: 'PATCH',
                                  headers: {
                                    'Content-Type': 'application/json',
                                    Authorization: `Bearer ${token}`,
                                  },
                                  body: JSON.stringify({ status: 'resolved' }),
                                }
                              );
                              if (res.ok) {
                                setServerReports((prev) =>
                                  prev.map((x) =>
                                    x.id === r.id ? { ...x, status: 'resolved' } : x
                                  )
                                );
                              }
                            }}
                            className="px-3 py-1.5 rounded-lg bg-vybePurple text-white text-xs font-bold cursor-pointer"
                          >
                            Resolve
                          </button>
                        ) : (
                          <span className="text-xs text-emerald-400 font-semibold">
                            Resolved
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-card border border-white/10 rounded-2xl p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display font-bold text-sm text-white flex items-center gap-2">
                    <Music2 className="w-4 h-4 text-vybePink" />
                    <span>Music Copyright &amp; Track Moderation ({adminSounds.length})</span>
                  </h2>
                  <p className="text-[11px] text-zinc-400">
                    Review uploaded music, copyright claims, video reuse permissions, and restrictions
                  </p>
                </div>
              </div>
              {adminSounds.length === 0 ? (
                <p className="text-xs text-zinc-500 py-3">
                  No uploaded platform music tracks pending moderation.
                </p>
              ) : (
                <div className="divide-y divide-white/8 max-h-[340px] overflow-y-auto no-scrollbar">
                  {[...adminSounds]
                    .sort((a, b) => Number(Boolean(b.copyrightReported)) - Number(Boolean(a.copyrightReported)))
                    .map((snd) => {
                      const runSoundModeration = async (patch: {
                        moderationStatus?: 'active' | 'restricted' | 'removed';
                        allowReuse?: boolean;
                        copyrightReported?: boolean;
                      }) => {
                        if (!getAuthToken) return;
                        setAdminSoundBusyId(snd.id);
                        try {
                          const token = await getAuthToken();
                          if (!token) return;
                          const res = await fetch(
                            `/api/admin/sounds/${encodeURIComponent(snd.id)}/moderate`,
                            {
                              method: 'POST',
                              headers: {
                                'Content-Type': 'application/json',
                                Authorization: `Bearer ${token}`,
                              },
                              body: JSON.stringify(patch),
                            }
                          );
                          if (res.ok) {
                            const d = (await res.json()) as { sound?: StoredPlatformSound };
                            if (d.sound) {
                              setAdminSounds((prev) =>
                                prev.map((x) => (x.id === snd.id ? d.sound! : x))
                              );
                            }
                          }
                        } finally {
                          setAdminSoundBusyId(null);
                        }
                      };
                      const status = snd.moderationStatus || 'active';
                      return (
                        <div
                          key={snd.id}
                          className="py-3 flex flex-wrap items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-white flex flex-wrap items-center gap-2">
                              <span className="truncate">{snd.title}</span>
                              {snd.copyrightReported && (
                                <span className="px-2 py-0.5 rounded bg-rose-500/20 text-rose-300 text-[10px] font-extrabold">
                                  Copyright Reported
                                </span>
                              )}
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                                  status === 'active'
                                    ? 'bg-emerald-500/20 text-emerald-300'
                                    : status === 'restricted'
                                    ? 'bg-amber-500/20 text-amber-300'
                                    : 'bg-red-500/20 text-red-300'
                                }`}
                              >
                                {status}
                              </span>
                            </div>
                            <div className="text-[11px] text-zinc-400">
                              {snd.artist || snd.uploaderHandle} · {snd.genre || 'Music'} · Plays:{' '}
                              {snd.playsCount ?? 0} · Videos: {snd.usesCount ?? 0} · Reuse:{' '}
                              {snd.allowReuse !== false ? 'Allowed' : 'Disabled'}
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              disabled={adminSoundBusyId === snd.id}
                              onClick={() =>
                                void runSoundModeration({
                                  allowReuse: snd.allowReuse === false,
                                })
                              }
                              className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-zinc-200 text-[11px] font-bold cursor-pointer disabled:opacity-50"
                            >
                              {snd.allowReuse === false ? 'Enable Reuse' : 'Disable Reuse'}
                            </button>
                            {status !== 'restricted' && (
                              <button
                                type="button"
                                disabled={adminSoundBusyId === snd.id}
                                onClick={() =>
                                  void runSoundModeration({
                                    moderationStatus: 'restricted',
                                    allowReuse: false,
                                  })
                                }
                                className="px-2.5 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 text-[11px] font-bold cursor-pointer disabled:opacity-50"
                              >
                                Restrict
                              </button>
                            )}
                            {status !== 'removed' && (
                              <button
                                type="button"
                                disabled={adminSoundBusyId === snd.id}
                                onClick={() =>
                                  void runSoundModeration({
                                    moderationStatus: 'removed',
                                    allowReuse: false,
                                  })
                                }
                                className="px-2.5 py-1.5 rounded-lg bg-red-500/20 hover:bg-red-500/30 text-red-300 text-[11px] font-bold cursor-pointer disabled:opacity-50"
                              >
                                Remove Track
                              </button>
                            )}
                            {status !== 'active' && (
                              <button
                                type="button"
                                disabled={adminSoundBusyId === snd.id}
                                onClick={() =>
                                  void runSoundModeration({
                                    moderationStatus: 'active',
                                    allowReuse: true,
                                    copyrightReported: false,
                                  })
                                }
                                className="px-2.5 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 text-[11px] font-bold cursor-pointer disabled:opacity-50"
                              >
                                Restore Active
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                </div>
              )}
            </div>

            <div className="bg-card border border-white/10 rounded-2xl p-5 space-y-3">
              <h2 className="font-display font-bold text-sm text-white">
                Reported Content &amp; Safety Queue
              </h2>
              {reports.length === 0 ? (
                <p className="text-xs text-zinc-500 py-4">No open safety reports.</p>
              ) : (
                <div className="divide-y divide-white/8">
                  {reports.map((r) => (
                    <div
                      key={r.id}
                      className="py-3 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div>
                        <div className="text-xs font-bold text-white">
                          {r.targetType.toUpperCase()} · {r.targetId}
                        </div>
                        <div className="text-xs text-zinc-400">{r.reason}</div>
                      </div>
                      <div className="flex items-center gap-2">
                        {r.targetType === 'video' && (
                          <button
                            type="button"
                            onClick={() => onRemoveVideo(r.targetId)}
                            className="px-3 py-1.5 rounded-lg bg-red-500/20 text-red-300 text-xs font-semibold cursor-pointer"
                          >
                            Remove Video
                          </button>
                        )}
                        {r.status !== 'resolved' ? (
                          <button
                            type="button"
                            onClick={() => onResolveReport(r.id)}
                            className="px-3 py-1.5 rounded-lg bg-vybePurple text-white text-xs font-bold cursor-pointer"
                          >
                            Mark Resolved
                          </button>
                        ) : (
                          <span className="text-xs text-emerald-400 font-semibold">
                            Resolved
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 4B: VYBE+ PREMIUM SUBSCRIPTION MANAGEMENT */}
        {tab === 'vybe_plus' && (
          <div className="space-y-5">
            <div className="bg-[#121218] border border-[#A020F0]/40 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <Crown className="w-4 h-4 text-[#C084FC]" />
                  <h2 className="font-display font-extrabold text-base text-white">
                    VYBE+ Membership Operations
                  </h2>
                </div>
                <p className="text-xs text-zinc-400 mt-0.5">
                  PayPal (Preferred) &amp; Paystack verified subscriptions · Google Play Billing: Coming Soon
                </p>
              </div>
              <button
                type="button"
                disabled={premiumLoading || !getAuthToken}
                onClick={() => {
                  if (!getAuthToken) return;
                  setPremiumLoading(true);
                  void getAuthToken().then(async (token) => {
                    if (!token) return setPremiumLoading(false);
                    const res = await fetch('/api/admin/premium/overview', {
                      headers: { Authorization: `Bearer ${token}` },
                    });
                    if (res.ok) {
                      const d = (await res.json()) as { overview?: AdminPremiumOverview };
                      if (d.overview) {
                        setPremiumOverview(d.overview);
                        setPremiumPlanDraft(d.overview.planConfig);
                      }
                    }
                    setPremiumLoading(false);
                  });
                }}
                className="min-h-[38px] px-3.5 py-2 rounded-xl bg-black border border-white/15 hover:border-[#A020F0] text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${premiumLoading ? 'animate-spin' : ''}`} />
                <span>Refresh Overview</span>
              </button>
            </div>

            {premiumActionMsg && (
              <div className="rounded-xl bg-[#A020F0]/15 border border-[#A020F0]/45 px-4 py-2.5 text-xs text-white font-semibold">
                {premiumActionMsg}
              </div>
            )}

            {premiumOverview && (
              <>
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="bg-card border border-white/10 rounded-xl p-3.5">
                    <div className="text-[11px] text-zinc-400">Active Members</div>
                    <div className="font-mono tabular-nums font-extrabold text-xl text-white mt-1">
                      {premiumOverview.metrics.totalActiveMembers}
                    </div>
                    <div className="text-[10px] text-[#D8B4FE] font-mono">
                      {premiumOverview.metrics.monthlySubscribers} monthly · {premiumOverview.metrics.annualSubscribers} annual
                    </div>
                  </div>
                  <div className="bg-card border border-white/10 rounded-xl p-3.5">
                    <div className="text-[11px] text-zinc-400">Verified Revenue</div>
                    <div className="font-mono tabular-nums font-extrabold text-xl text-emerald-400 mt-1">
                      {formatKesCurrency(premiumOverview.metrics.totalRevenueKes)}
                    </div>
                    <div className="text-[10px] text-zinc-400 font-mono">
                      ~${premiumOverview.metrics.totalRevenueUsd.toFixed(2)} USD
                    </div>
                  </div>
                  <div className="bg-card border border-white/10 rounded-xl p-3.5">
                    <div className="text-[11px] text-zinc-400">Renewals / Failed / Canceled</div>
                    <div className="font-mono tabular-nums font-extrabold text-base text-white mt-1.5">
                      {premiumOverview.metrics.renewalsCount} / {premiumOverview.metrics.failedPaymentsCount} / {premiumOverview.metrics.canceledMembershipsCount}
                    </div>
                    <div className="text-[10px] text-zinc-400 font-mono">
                      {premiumOverview.metrics.expiredMembershipsCount} expired · {premiumOverview.metrics.refundRecordsCount} refunded
                    </div>
                  </div>
                  <div className="bg-card border border-white/10 rounded-xl p-3.5">
                    <div className="text-[11px] text-zinc-400">Conversion Rate</div>
                    <div className="font-mono tabular-nums font-extrabold text-xl text-[#C084FC] mt-1">
                      {premiumOverview.metrics.conversionRatePct}%
                    </div>
                    <div className="text-[10px] text-zinc-400">
                      Google Play Billing: Coming Soon
                    </div>
                  </div>
                </div>

                {/* Pricing, Boost Limits & 7 Benefit Gates Config */}
                {premiumPlanDraft && (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (!getAuthToken || !premiumPlanDraft) return;
                      setPremiumActionMsg(null);
                      const token = await getAuthToken();
                      if (!token) return;
                      const res = await fetch('/api/admin/premium/config', {
                        method: 'POST',
                        headers: {
                          'Content-Type': 'application/json',
                          Authorization: `Bearer ${token}`,
                        },
                        body: JSON.stringify(premiumPlanDraft),
                      });
                      const data = (await res.json()) as {
                        ok?: boolean;
                        overview?: AdminPremiumOverview;
                        error?: string;
                      };
                      if (res.ok && data.overview) {
                        setPremiumOverview(data.overview);
                        setPremiumPlanDraft(data.overview.planConfig);
                        setPremiumActionMsg('VYBE+ membership configuration saved.');
                      } else {
                        setPremiumActionMsg(data.error || 'Could not update VYBE+ config.');
                      }
                    }}
                    className="bg-card border border-white/10 rounded-2xl p-5 space-y-4"
                  >
                    <h3 className="font-display font-bold text-sm text-white">
                      Pricing, Boost Quota &amp; Benefit Feature Toggles
                    </h3>
                    <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
                      <div>
                        <label className="block text-[11px] text-zinc-400 mb-1">Monthly Price (KES)</label>
                        <input
                          type="number"
                          min={50}
                          value={premiumPlanDraft.monthlyPriceKes}
                          onChange={(e) =>
                            setPremiumPlanDraft({
                              ...premiumPlanDraft,
                              monthlyPriceKes: Number(e.target.value) || 300,
                            })
                          }
                          className="w-full bg-surface border border-white/10 rounded-xl px-3 py-2 text-xs text-white font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-zinc-400 mb-1">Annual Price (KES)</label>
                        <input
                          type="number"
                          min={100}
                          value={premiumPlanDraft.annualPriceKes}
                          onChange={(e) =>
                            setPremiumPlanDraft({
                              ...premiumPlanDraft,
                              annualPriceKes: Number(e.target.value) || 3000,
                            })
                          }
                          className="w-full bg-surface border border-white/10 rounded-xl px-3 py-2 text-xs text-white font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-zinc-400 mb-1">Free Boosts / Day</label>
                        <input
                          type="number"
                          min={0}
                          max={20}
                          value={premiumPlanDraft.freeDailyBoosts}
                          onChange={(e) =>
                            setPremiumPlanDraft({
                              ...premiumPlanDraft,
                              freeDailyBoosts: Number(e.target.value) || 0,
                            })
                          }
                          className="w-full bg-surface border border-white/10 rounded-xl px-3 py-2 text-xs text-white font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-zinc-400 mb-1">VYBE+ Bonus Boosts / Day</label>
                        <input
                          type="number"
                          min={0}
                          max={50}
                          value={premiumPlanDraft.additionalDailyBoosts}
                          onChange={(e) =>
                            setPremiumPlanDraft({
                              ...premiumPlanDraft,
                              additionalDailyBoosts: Number(e.target.value) || 0,
                            })
                          }
                          className="w-full bg-surface border border-white/10 rounded-xl px-3 py-2 text-xs text-white font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-zinc-400 mb-1">Currency</label>
                        <input
                          type="text"
                          value="KES"
                          readOnly
                          className="w-full bg-black border border-white/10 rounded-xl px-3 py-2 text-xs text-zinc-400 font-mono"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
                      {(
                        [
                          ['adFree', 'Ad-Free'],
                          ['discoverBoosts', 'Discover +5'],
                          ['profileCustomization', 'Profile Badge/Theme'],
                          ['creatorAnalytics', 'Creator Analytics'],
                          ['connectionPreferences', 'Friend Categories'],
                          ['communityFeatures', 'Community Themes'],
                          ['createStudioTools', 'Create Studio Tools'],
                        ] as const
                      ).map(([key, label]) => (
                        <label
                          key={key}
                          className="flex items-center gap-2 px-2.5 py-2 rounded-xl bg-surface border border-white/10 text-[11px] font-semibold text-zinc-200 cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={Boolean(premiumPlanDraft.benefits[key])}
                            onChange={(e) =>
                              setPremiumPlanDraft({
                                ...premiumPlanDraft,
                                benefits: {
                                  ...premiumPlanDraft.benefits,
                                  [key]: e.target.checked,
                                },
                              })
                            }
                            className="accent-[#A020F0]"
                          />
                          <span className="truncate">{label}</span>
                        </label>
                      ))}
                    </div>

                    <button
                      type="submit"
                      className="min-h-[40px] px-4 py-2 rounded-xl bg-[#A020F0] hover:bg-[#8E1BD8] text-white text-xs font-extrabold cursor-pointer"
                    >
                      Save VYBE+ Config
                    </button>
                  </form>
                )}

                {/* Subscribers Table */}
                <div className="bg-card border border-white/10 rounded-2xl p-5 space-y-3">
                  <h3 className="font-display font-bold text-sm text-white">
                    Memberships ({premiumOverview.subscribers.length})
                  </h3>
                  {premiumOverview.subscribers.length === 0 ? (
                    <p className="text-xs text-zinc-500">No subscription records yet.</p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-white/10 text-[11px] text-zinc-400">
                          <tr>
                            <th className="py-2 pr-3">User</th>
                            <th className="py-2 px-3">Plan</th>
                            <th className="py-2 px-3">Status</th>
                            <th className="py-2 px-3">Gateway</th>
                            <th className="py-2 px-3">Expires</th>
                            <th className="py-2 pl-3 text-right">Auto-Renew</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/8">
                          {premiumOverview.subscribers.map((sub) => (
                            <tr key={sub.uid}>
                              <td className="py-2.5 pr-3">
                                <div className="font-bold text-white">{sub.handle}</div>
                                <div className="text-[10px] text-zinc-500 font-mono">{sub.email}</div>
                              </td>
                              <td className="py-2.5 px-3 font-mono text-zinc-200">{sub.planId || 'free'}</td>
                              <td className="py-2.5 px-3 capitalize font-bold text-[#D8B4FE]">{sub.status}</td>
                              <td className="py-2.5 px-3 capitalize text-zinc-300">{sub.provider || '—'}</td>
                              <td className="py-2.5 px-3 font-mono text-zinc-400">
                                {sub.expirationDate ? new Date(sub.expirationDate).toLocaleDateString() : '—'}
                              </td>
                              <td className="py-2.5 pl-3 text-right font-mono text-white">
                                {sub.autoRenew ? 'On' : 'Off'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {/* Subscription Transactions + Refund Revocation */}
                <div className="bg-card border border-white/10 rounded-2xl p-5 space-y-3">
                  <h3 className="font-display font-bold text-sm text-white">
                    Subscription Transactions ({premiumOverview.transactions.length})
                  </h3>
                  {premiumOverview.transactions.length === 0 ? (
                    <p className="text-xs text-zinc-500">No subscription payment attempts yet.</p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-white/10 text-[11px] text-zinc-400">
                          <tr>
                            <th className="py-2 pr-3">Reference</th>
                            <th className="py-2 px-3">Plan / Gateway</th>
                            <th className="py-2 px-3">Amount</th>
                            <th className="py-2 px-3">Status</th>
                            <th className="py-2 pl-3 text-right">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/8">
                          {premiumOverview.transactions.map((tx) => (
                            <tr key={tx.reference}>
                              <td className="py-2.5 pr-3">
                                <div className="font-mono text-white">{tx.reference}</div>
                                <div className="text-[10px] text-zinc-400">
                                  {tx.uid.slice(0, 10)} · {new Date(tx.createdAt).toLocaleString()}
                                </div>
                              </td>
                              <td className="py-2.5 px-3">
                                <div className="text-white">{tx.planId}</div>
                                <div className="text-[10px] text-zinc-400 uppercase">{tx.provider}</div>
                              </td>
                              <td className="py-2.5 px-3 font-mono text-emerald-400">
                                {formatKesCurrency(tx.amountKes)}
                              </td>
                              <td className="py-2.5 px-3 capitalize text-zinc-200">{tx.status}</td>
                              <td className="py-2.5 pl-3 text-right">
                                {tx.status === 'successful' ? (
                                  <button
                                    type="button"
                                    disabled={premiumRefundingRef === tx.reference}
                                    onClick={async () => {
                                      if (!getAuthToken) return;
                                      setPremiumRefundingRef(tx.reference);
                                      setPremiumActionMsg(null);
                                      try {
                                        const token = await getAuthToken();
                                        if (!token) return;
                                        const res = await fetch('/api/admin/premium/refund', {
                                          method: 'POST',
                                          headers: {
                                            'Content-Type': 'application/json',
                                            Authorization: `Bearer ${token}`,
                                          },
                                          body: JSON.stringify({
                                            reference: tx.reference,
                                            reason: 'Admin manual refund and access revocation',
                                          }),
                                        });
                                        const d = (await res.json()) as {
                                          ok?: boolean;
                                          overview?: AdminPremiumOverview;
                                          error?: string;
                                        };
                                        if (res.ok && d.overview) {
                                          setPremiumOverview(d.overview);
                                          setPremiumActionMsg(`Refunded ${tx.reference} and revoked access immediately.`);
                                        } else {
                                          setPremiumActionMsg(d.error || 'Refund failed.');
                                        }
                                      } finally {
                                        setPremiumRefundingRef(null);
                                      }
                                    }}
                                    className="px-2.5 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/35 border border-rose-500/40 text-rose-200 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                  >
                                    <RotateCcw className="w-3 h-3" />
                                    <span>Refund &amp; Revoke</span>
                                  </button>
                                ) : (
                                  <span className="text-[11px] text-zinc-500">—</span>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {/* Subscription Audit Trail */}
                <div className="bg-card border border-white/10 rounded-2xl p-5 space-y-2.5">
                  <h3 className="font-display font-bold text-sm text-white">
                    VYBE+ Subscription Audit Trail ({premiumOverview.auditLogs.length})
                  </h3>
                  {premiumOverview.auditLogs.length === 0 ? (
                    <p className="text-xs text-zinc-500">No subscription audit logs recorded yet.</p>
                  ) : (
                    <div className="divide-y divide-white/8 max-h-60 overflow-y-auto no-scrollbar">
                      {premiumOverview.auditLogs.map((al) => (
                        <div key={al.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                          <div className="min-w-0 truncate">
                            <span className="font-bold text-[#D8B4FE]">{al.action}</span>
                            <span className="text-zinc-300">
                              {' '}· {al.targetUid ? `${al.targetUid.slice(0, 8)} · ` : ''}{JSON.stringify(al.details)}
                            </span>
                          </div>
                          <span className="text-[10px] font-mono text-zinc-500 shrink-0">
                            {new Date(al.createdAt).toLocaleString()}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        )}

        {/* TAB: DISCOVERY & RECOMMENDATION ANALYTICS (REAL SQLITE DATA ONLY) */}
        {tab === 'discovery' && (
          <div className="space-y-5">
            <div className="bg-card border border-white/10 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display font-bold text-sm text-white flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-vybeCyan" />
                  <span>Discovery &amp; Recommendation Analytics</span>
                </h2>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Verified SQLite engagement, watch history aggregates, music plays, and moderation telemetry.
                </p>
              </div>
              {discoveryAnalytics && (
                <span className="text-[11px] font-mono text-zinc-400">
                  Generated {new Date(discoveryAnalytics.generatedAt).toLocaleString()}
                </span>
              )}
            </div>

            {discoveryAnalyticsLoading ? (
              <div className="bg-card border border-white/10 rounded-2xl p-8 text-center text-xs text-zinc-400">
                Loading real-time discovery analytics...
              </div>
            ) : !discoveryAnalytics ? (
              <div className="bg-card border border-white/10 rounded-2xl p-8 text-center text-xs text-zinc-400">
                No activity recorded yet.
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                  {[
                    {
                      label: 'Impressions',
                      val: discoveryAnalytics.recommendationPerformance.totalImpressions,
                    },
                    {
                      label: 'Clicks',
                      val: discoveryAnalytics.recommendationPerformance.totalClicks,
                    },
                    {
                      label: 'CTR (%)',
                      val: `${discoveryAnalytics.recommendationPerformance.overallCtrPct}%`,
                    },
                    {
                      label: 'Positive Rate',
                      val: `${discoveryAnalytics.recommendationPerformance.positiveRatePct}%`,
                    },
                    {
                      label: 'Watch Entries',
                      val: discoveryAnalytics.recommendationPerformance.totalWatchEntries,
                    },
                    {
                      label: 'Active Watchers',
                      val: discoveryAnalytics.recommendationPerformance.activeWatchHistoryUsers,
                    },
                  ].map((kpi) => (
                    <div
                      key={kpi.label}
                      className="bg-card border border-white/10 rounded-2xl p-3.5"
                    >
                      <div className="text-[11px] text-zinc-400">{kpi.label}</div>
                      <div className="font-display font-extrabold text-lg text-white font-mono tabular-nums mt-1">
                        {kpi.val}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Surface Performance */}
                <div className="bg-card border border-white/10 rounded-2xl p-5 space-y-3">
                  <h3 className="font-display font-bold text-sm text-white flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-vybeCyan" />
                    <span>Recommendation Performance by Surface</span>
                  </h3>
                  {discoveryAnalytics.recommendationEngagement.length === 0 ? (
                    <p className="text-xs text-zinc-500">No activity recorded yet.</p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-white/10 text-[11px] text-zinc-400">
                          <tr>
                            <th className="py-2 pr-3">Surface</th>
                            <th className="py-2 px-3">Impressions</th>
                            <th className="py-2 px-3">Clicks</th>
                            <th className="py-2 px-3">Positive Signals</th>
                            <th className="py-2 px-3">Negative Signals</th>
                            <th className="py-2 pl-3">CTR (%)</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/8 font-mono tabular-nums">
                          {discoveryAnalytics.recommendationEngagement.map((s) => (
                            <tr key={s.surface}>
                              <td className="py-2 pr-3 font-sans font-bold text-white capitalize">
                                {s.surface.replace('_', ' ')}
                              </td>
                              <td className="py-2 px-3 text-zinc-200">{s.impressions}</td>
                              <td className="py-2 px-3 text-vybeCyan">{s.clicks}</td>
                              <td className="py-2 px-3 text-emerald-400">{s.positiveActions}</td>
                              <td className="py-2 px-3 text-rose-300">{s.negativeActions}</td>
                              <td className="py-2 pl-3 text-zinc-200">{s.ctrPct}%</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {/* Most Watched Videos & Popular Music */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <div className="bg-card border border-white/10 rounded-2xl p-5 space-y-3">
                    <h3 className="font-display font-bold text-sm text-white flex items-center gap-2">
                      <PlayCircle className="w-4 h-4 text-vybeCyan" />
                      <span>Most Watched Videos</span>
                    </h3>
                    {discoveryAnalytics.mostWatchedVideos.length === 0 ? (
                      <p className="text-xs text-zinc-500">No activity recorded yet.</p>
                    ) : (
                      <div className="divide-y divide-white/8">
                        {discoveryAnalytics.mostWatchedVideos.map((v) => (
                          <div key={v.postId} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                            <div className="min-w-0">
                              <div className="font-bold text-white truncate">{v.caption || v.postId}</div>
                              <div className="text-[11px] text-zinc-400 truncate">
                                {v.authorHandle} · {v.category}
                              </div>
                            </div>
                            <div className="text-right font-mono tabular-nums shrink-0">
                              <div className="text-vybeCyan font-bold">{v.watchEventsCount} watches</div>
                              <div className="text-[10px] text-zinc-400">
                                {v.totalWatchSec}s · {v.completionsCount} full
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="bg-card border border-white/10 rounded-2xl p-5 space-y-3">
                    <h3 className="font-display font-bold text-sm text-white flex items-center gap-2">
                      <Music2 className="w-4 h-4 text-vybeCyan" />
                      <span>Popular Music Tracks</span>
                    </h3>
                    {discoveryAnalytics.popularMusicTracks.length === 0 ? (
                      <p className="text-xs text-zinc-500">No activity recorded yet.</p>
                    ) : (
                      <div className="divide-y divide-white/8">
                        {discoveryAnalytics.popularMusicTracks.map((t) => (
                          <div key={t.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                            <div className="min-w-0">
                              <div className="font-bold text-white truncate">{t.title}</div>
                              <div className="text-[11px] text-zinc-400 truncate">
                                {t.artist} · {t.genre}
                              </div>
                            </div>
                            <div className="text-right font-mono tabular-nums shrink-0">
                              <div className="text-vybeCyan font-bold">{t.playsCount} plays</div>
                              <div className="text-[10px] text-zinc-400">
                                {t.usesCount} videos · {t.savesCount} saves
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Trending Topics & Trending Creators */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <div className="bg-card border border-white/10 rounded-2xl p-5 space-y-3">
                    <h3 className="font-display font-bold text-sm text-white flex items-center gap-2">
                      <TrendingUp className="w-4 h-4 text-vybeCyan" />
                      <span>Trending Topics</span>
                    </h3>
                    {discoveryAnalytics.trendingTopics.length === 0 ? (
                      <p className="text-xs text-zinc-500">No activity recorded yet.</p>
                    ) : (
                      <div className="divide-y divide-white/8">
                        {discoveryAnalytics.trendingTopics.map((tp) => (
                          <div key={tp.topic} className="py-2 flex items-center justify-between gap-2 text-xs">
                            <span className="font-semibold text-white">{tp.topic}</span>
                            <span className="font-mono tabular-nums text-zinc-300">
                              {tp.postsCount} posts · {tp.totalViews} views · {tp.totalLikes} likes
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="bg-card border border-white/10 rounded-2xl p-5 space-y-3">
                    <h3 className="font-display font-bold text-sm text-white flex items-center gap-2">
                      <Users className="w-4 h-4 text-vybeCyan" />
                      <span>Trending Creators</span>
                    </h3>
                    {discoveryAnalytics.trendingCreators.length === 0 ? (
                      <p className="text-xs text-zinc-500">No activity recorded yet.</p>
                    ) : (
                      <div className="divide-y divide-white/8">
                        {discoveryAnalytics.trendingCreators.map((cr) => (
                          <div key={cr.handle} className="py-2 flex items-center justify-between gap-2 text-xs">
                            <div className="min-w-0">
                              <span className="font-bold text-white">{cr.name}</span>{' '}
                              <span className="text-vybeCyan">{cr.handle}</span>
                            </div>
                            <span className="font-mono tabular-nums text-zinc-300 shrink-0">
                              {cr.followersCount} followers · {cr.totalViews} views
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Content Reports Summary */}
                <div className="bg-card border border-white/10 rounded-2xl p-5 space-y-2.5">
                  <h3 className="font-display font-bold text-sm text-white flex items-center gap-2">
                    <Compass className="w-4 h-4 text-rose-400" />
                    <span>Content Reports &amp; Feedback Signals</span>
                  </h3>
                  <div className="flex flex-wrap gap-4 text-xs text-zinc-300 font-mono tabular-nums">
                    <span>Open reports: <strong className="text-rose-300">{discoveryAnalytics.contentReportsSummary.openCount}</strong></span>
                    <span>Resolved reports: <strong className="text-emerald-400">{discoveryAnalytics.contentReportsSummary.resolvedCount}</strong></span>
                    <span>Negative feedback events: <strong className="text-amber-300">{discoveryAnalytics.recommendationPerformance.totalNegativeFeedback}</strong></span>
                    <span>Negative feedback rate: <strong className="text-vybeCyan">{discoveryAnalytics.recommendationPerformance.negativeRatePct}%</strong></span>
                  </div>
                  {discoveryAnalytics.contentReportsSummary.byTargetType.length === 0 ? (
                    <p className="text-xs text-zinc-500">No content reports recorded yet.</p>
                  ) : (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {discoveryAnalytics.contentReportsSummary.byTargetType.map((rt) => (
                        <span
                          key={rt.targetType}
                          className="px-2.5 py-1 rounded-lg bg-white/5 border border-white/10 text-[11px] font-mono text-zinc-300"
                        >
                          {rt.targetType}: {rt.count}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        )}

        {/* TAB 5: AUDIT LOGS */}
        {tab === 'logs' && (
          <div className="space-y-5">
            <div className="bg-card border border-white/10 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs font-bold text-white flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-400" />
                  <span>Cryptographic Ledger &amp; Audit Chain Integrity</span>
                </div>
                <div className="text-[11px] text-zinc-400 mt-0.5">
                  {ledgerIntegrity ? (
                    <>
                      Wallet Ledger ({ledgerIntegrity.walletLedgerCount} entries):{' '}
                      <strong className={ledgerIntegrity.walletLedgerValid ? 'text-emerald-300' : 'text-rose-400'}>
                        {ledgerIntegrity.walletLedgerValid ? 'HMAC Chain Valid' : 'Tamper Alert'}
                      </strong>{' '}
                      · Admin Audit ({ledgerIntegrity.adminAuditCount} entries):{' '}
                      <strong className={ledgerIntegrity.adminAuditValid ? 'text-emerald-300' : 'text-rose-400'}>
                        {ledgerIntegrity.adminAuditValid ? 'HMAC Chain Valid' : 'Tamper Alert'}
                      </strong>
                    </>
                  ) : (
                    'Verifying tamper-evident HMAC-SHA256 hash chain...'
                  )}
                </div>
              </div>
              <button
                type="button"
                disabled={backupBusy || !getAuthToken}
                onClick={async () => {
                  if (!getAuthToken) return;
                  setBackupBusy(true);
                  try {
                    const token = await getAuthToken();
                    if (!token) return;
                    const res = await fetch('/api/admin/security/backup', {
                      headers: { Authorization: `Bearer ${token}` },
                    });
                    if (!res.ok) return;
                    const blob = await res.blob();
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `vybe-connect-backup-${Date.now()}.vybenc.json`;
                    document.body.appendChild(a);
                    a.click();
                    a.remove();
                    URL.revokeObjectURL(url);
                  } finally {
                    setBackupBusy(false);
                  }
                }}
                className="px-3.5 py-2 rounded-xl bg-vybeCyan/15 hover:bg-vybeCyan/25 border border-vybeCyan/35 text-xs font-bold text-vybeCyan inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{backupBusy ? 'Encrypting...' : 'Encrypted DB Backup (.vybenc)'}</span>
              </button>
            </div>

            <div className="bg-card border border-white/10 rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display font-bold text-sm text-white">
                  Immutable Admin Action &amp; Financial Audit Trail ({serverAdminAuditLogs.length})
                </h2>
                <span className="text-[10px] text-zinc-400 font-mono">Append-Only Server Ledger</span>
              </div>
              {serverAdminAuditLogs.length === 0 ? (
                <p className="text-xs text-zinc-500 py-3">
                  No server admin financial or configuration audit events recorded yet.
                </p>
              ) : (
                <div className="divide-y divide-white/8 max-h-[340px] overflow-y-auto no-scrollbar">
                  {serverAdminAuditLogs.map((entry) => (
                    <div
                      key={entry.id}
                      className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="text-white font-semibold">
                          <span className="text-vybeCyan font-mono">{entry.action}</span> ·{' '}
                          {entry.targetType}:{' '}
                          <span className="font-mono text-zinc-200">{entry.targetId}</span>
                        </div>
                        <div className="text-[11px] text-zinc-400 font-mono truncate">
                          Actor: {entry.actorHandle} ({entry.actorUid.slice(0, 10)}) ·{' '}
                          {JSON.stringify(entry.details)}
                        </div>
                      </div>
                      <span className="text-zinc-500 font-mono text-[11px] shrink-0">
                        {new Date(entry.createdAt).toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-card border border-white/10 rounded-2xl p-5 space-y-3">
              <h2 className="font-display font-bold text-sm text-white">
                Immutable Creator Withdrawal Audit Trail ({withdrawalAuditLogs.length})
              </h2>
              {withdrawalAuditLogs.length === 0 ? (
                <p className="text-xs text-zinc-500 py-3">
                  No server withdrawal audit events recorded yet.
                </p>
              ) : (
                <div className="divide-y divide-white/8 max-h-[320px] overflow-y-auto no-scrollbar">
                  {withdrawalAuditLogs.map((al) => (
                    <div
                      key={al.id}
                      className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="text-white font-semibold">
                          <span className="text-vybeCyan font-mono">{al.reference}</span> ·{' '}
                          {al.fromStatus} → <strong className="text-emerald-300">{al.toStatus}</strong>
                        </div>
                        <div className="text-[11px] text-zinc-400">
                          {al.note} ({al.actorRole}: {al.actorUid.slice(0, 12)})
                        </div>
                      </div>
                      <span className="text-zinc-500 font-mono text-[11px] shrink-0">
                        {new Date(al.createdAt).toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-card border border-white/10 rounded-2xl p-5 space-y-3">
              <h2 className="font-display font-bold text-sm text-white">
                Security &amp; Administrative Session Audit Log
              </h2>
              {auditLogs.length === 0 ? (
                <p className="text-xs text-zinc-500 py-4">No admin audit actions recorded in this session yet.</p>
              ) : (
                <div className="divide-y divide-white/8">
                  {auditLogs.map((l) => (
                    <div
                      key={l.id}
                      className="py-2.5 flex items-center justify-between text-xs"
                    >
                      <span className="text-zinc-200">
                        {l.action} · <span className="text-vybeCyan font-mono">{l.targetId}</span>
                      </span>
                      <span className="text-zinc-500 font-mono">{l.time}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
