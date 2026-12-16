import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Fingerprint,
  KeyRound,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import {
  BiometricPurpose,
  BiometricSecurityStatus,
  disableTotp2fa,
  enableTotp2fa,
  enrollDeviceBiometrics,
  isPlatformBiometricAvailable,
  setupTotp2fa,
  updateBiometricPreferences,
  verifyWithBackupPin,
  verifyWithDevicePasskey,
  verifyWithTotpCode,
} from '../lib/biometricAuth';

interface BiometricChallengeModalProps {
  open: boolean;
  purpose: BiometricPurpose;
  title: string;
  description: string;
  status: BiometricSecurityStatus;
  getIdToken: () => Promise<string | null>;
  blocking?: boolean;
  onVerified: (proofToken: string) => void;
  onCancel?: () => void;
  onSignOutFallback?: () => void;
}

export function BiometricChallengeModal({
  open,
  purpose,
  title,
  description,
  status,
  getIdToken,
  blocking = false,
  onVerified,
  onCancel,
  onSignOutFallback,
}: BiometricChallengeModalProps) {
  const [busy, setBusy] = useState(false);
  const [pin, setPin] = useState('');
  const [totpInput, setTotpInput] = useState('');
  const [showPinEntry, setShowPinEntry] = useState(() => !status.hasPasskey && status.hasPin);
  const [showTotpEntry, setShowTotpEntry] = useState(
    () => !status.hasPasskey && !status.hasPin && Boolean(status.totpEnabled)
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setPin('');
      setTotpInput('');
      setErrorMsg(null);
      setShowPinEntry(!status.hasPasskey && status.hasPin);
      setShowTotpEntry(!status.hasPasskey && !status.hasPin && Boolean(status.totpEnabled));
    }
  }, [open, status.hasPasskey, status.hasPin, status.totpEnabled]);

  if (!open) return null;

  const handlePasskeyVerify = async () => {
    setBusy(true);
    setErrorMsg(null);
    try {
      const idToken = await getIdToken();
      if (!idToken) throw new Error('Please sign in again to verify biometrics.');
      const proof = await verifyWithDevicePasskey(idToken, purpose);
      onVerified(proof);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Biometric verification failed.';
      setErrorMsg(msg);
      if (status.hasPin) {
        setShowPinEntry(true);
      }
    } finally {
      setBusy(false);
    }
  };

  const handlePinVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(pin.trim())) {
      setErrorMsg('Enter your 6-digit Security PIN.');
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      const idToken = await getIdToken();
      if (!idToken) throw new Error('Please sign in again to verify your Security PIN.');
      const proof = await verifyWithBackupPin(idToken, purpose, pin.trim());
      onVerified(proof);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Incorrect Security PIN.');
    } finally {
      setBusy(false);
    }
  };

  const handleTotpVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!totpInput.trim()) {
      setErrorMsg('Enter your 6-digit Authenticator code or recovery code.');
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      const idToken = await getIdToken();
      if (!idToken) throw new Error('Please sign in again to verify 2FA.');
      const proof = await verifyWithTotpCode(idToken, purpose, totpInput.trim());
      onVerified(proof);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Incorrect 2FA code.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[85] bg-black/88 backdrop-blur-md flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="w-full max-w-sm bg-[#090B12] border border-vybeCyan/35 rounded-3xl p-6 shadow-2xl space-y-5 animate-slide-up">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-vybeCyan/15 border border-vybeCyan/40 flex items-center justify-center text-vybeCyan shrink-0 shadow-[0_0_24px_rgba(124,58,237,0.25)]">
              <Fingerprint className="w-6 h-6" />
            </div>
            <div>
              <div className="text-[10px] font-extrabold uppercase tracking-wider text-vybeCyan">
                Biometric Security Gate
              </div>
              <h2 className="font-display font-extrabold text-base text-white">{title}</h2>
            </div>
          </div>
          {!blocking && onCancel && (
            <button
              type="button"
              disabled={busy}
              onClick={onCancel}
              aria-label="Cancel biometric verification"
              className="w-8 h-8 rounded-full hover:bg-white/10 flex items-center justify-center text-zinc-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <p className="text-xs text-zinc-300 leading-relaxed">{description}</p>

        {status.hasPasskey && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void handlePasskeyVerify()}
            className="w-full py-3.5 min-h-[48px] rounded-2xl vybe-gradient-bg text-white font-display font-extrabold text-sm inline-flex items-center justify-center gap-2 cursor-pointer hover:brightness-110 transition disabled:opacity-60"
          >
            <Fingerprint className="w-5 h-5" />
            <span>
              {busy
                ? 'Checking Biometrics...'
                : `Verify with ${status.credentialLabel || 'Fingerprint / Face ID'}`}
            </span>
          </button>
        )}

        {status.hasPin && (showPinEntry || !status.hasPasskey) && (
          <form onSubmit={(e) => void handlePinVerify(e)} className="space-y-2.5">
            <label className="block text-[11px] font-bold text-zinc-400">
              {status.hasPasskey ? 'Or enter your 6-digit Security PIN' : 'Enter 6-digit Security PIN'}
            </label>
            <div className="flex gap-2">
              <input
                type="password"
                inputMode="numeric"
                pattern="[0-9]{6}"
                maxLength={6}
                autoFocus={!status.hasPasskey}
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="••••••"
                className="flex-1 min-h-[44px] bg-surface border border-white/15 rounded-xl px-3.5 py-2 text-center text-base tracking-[0.45em] font-mono font-bold text-white focus:outline-none focus:border-vybeCyan"
              />
              <button
                type="submit"
                disabled={busy || pin.length !== 6}
                className="px-4 min-h-[44px] rounded-xl bg-white/10 hover:bg-white/20 text-xs font-extrabold text-white cursor-pointer disabled:opacity-40"
              >
                Unlock
              </button>
            </div>
          </form>
        )}

        {status.totpEnabled && (showTotpEntry || (!status.hasPasskey && !status.hasPin)) && (
          <form onSubmit={(e) => void handleTotpVerify(e)} className="space-y-2.5">
            <label className="block text-[11px] font-bold text-zinc-400">
              Enter 6-digit Authenticator 2FA Code (or Recovery Code)
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                inputMode="text"
                maxLength={12}
                value={totpInput}
                onChange={(e) => setTotpInput(e.target.value.toUpperCase())}
                placeholder="123456 or ABCD-1234"
                className="flex-1 min-h-[44px] bg-surface border border-white/15 rounded-xl px-3.5 py-2 text-center text-sm tracking-[0.2em] font-mono font-bold text-white focus:outline-none focus:border-vybeCyan"
              />
              <button
                type="submit"
                disabled={busy || !totpInput.trim()}
                className="px-4 min-h-[44px] rounded-xl bg-white/10 hover:bg-white/20 text-xs font-extrabold text-white cursor-pointer disabled:opacity-40"
              >
                Verify 2FA
              </button>
            </div>
          </form>
        )}

        <div className="flex flex-wrap items-center justify-center gap-3">
          {status.hasPasskey && status.hasPin && !showPinEntry && (
            <button
              type="button"
              onClick={() => {
                setShowPinEntry(true);
                setShowTotpEntry(false);
              }}
              className="text-[11px] font-semibold text-zinc-400 hover:text-vybeCyan cursor-pointer"
            >
              Use 6-digit Security PIN
            </button>
          )}
          {status.totpEnabled && !showTotpEntry && (
            <button
              type="button"
              onClick={() => {
                setShowTotpEntry(true);
                setShowPinEntry(false);
              }}
              className="text-[11px] font-semibold text-zinc-400 hover:text-vybeCyan cursor-pointer"
            >
              Use Authenticator App (2FA)
            </button>
          )}
        </div>

        {errorMsg && (
          <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/35 text-xs text-red-200 flex items-start gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-red-300" />
            <span>{errorMsg}</span>
          </div>
        )}

        <div className="flex items-center justify-between pt-1 text-[11px] text-zinc-500">
          <span className="inline-flex items-center gap-1">
            <Lock className="w-3 h-3 text-emerald-400" />
            <span>Server-verified security lock</span>
          </span>
          {blocking && onSignOutFallback ? (
            <button
              type="button"
              onClick={onSignOutFallback}
              className="text-zinc-400 hover:text-white font-semibold cursor-pointer"
            >
              Sign out
            </button>
          ) : (
            onCancel && (
              <button
                type="button"
                onClick={onCancel}
                className="text-zinc-400 hover:text-white font-semibold cursor-pointer"
              >
                Cancel
              </button>
            )
          )}
        </div>
      </div>
    </div>
  );
}

interface BiometricSetupModalProps {
  open: boolean;
  uid: string;
  email: string;
  displayName: string;
  status: BiometricSecurityStatus;
  getIdToken: () => Promise<string | null>;
  onStatusChange: (nextStatus: BiometricSecurityStatus) => void;
  onRequestManageProof: (reason: string) => Promise<string | null>;
  onClose: () => void;
  onShowToast?: (msg: string, icon?: string) => void;
}

export function BiometricSetupModal({
  open,
  uid,
  email,
  displayName,
  status,
  getIdToken,
  onStatusChange,
  onRequestManageProof,
  onClose,
  onShowToast,
}: BiometricSetupModalProps) {
  const [platformSupported, setPlatformSupported] = useState(false);
  const [protectLogin, setProtectLogin] = useState(true);
  const [protectDeposit, setProtectDeposit] = useState(true);
  const [protectWithdrawal, setProtectWithdrawal] = useState(true);
  const [pinInput, setPinInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [totpDraft, setTotpDraft] = useState<{
    secret: string;
    otpauthUri: string;
    recoveryCodes: string[];
  } | null>(null);
  const [totpVerifyCode, setTotpVerifyCode] = useState('');

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    setPinInput('');
    setTotpDraft(null);
    setTotpVerifyCode('');
    setProtectLogin(status.enabled ? status.protectLogin : true);
    setProtectDeposit(status.enabled ? status.protectDeposit : true);
    setProtectWithdrawal(status.enabled ? status.protectWithdrawal : true);
    void isPlatformBiometricAvailable().then(setPlatformSupported);
  }, [open, status]);

  if (!open) return null;

  const handleEnroll = async (preferPasskey: boolean) => {
    setBusy(true);
    setErrorMsg(null);
    try {
      if (pinInput.trim() && !/^\d{6}$/.test(pinInput.trim())) {
        throw new Error('Security PIN must be exactly 6 digits.');
      }
      if (!preferPasskey && !/^\d{6}$/.test(pinInput.trim())) {
        throw new Error('Enter a 6-digit Security PIN to enable PIN protection.');
      }
      const idToken = await getIdToken();
      if (!idToken) throw new Error('Sign in first to configure biometric security.');

      let manageProof: string | undefined;
      if (status.enabled) {
        const verifiedProof = await onRequestManageProof(
          'Verify your current biometric lock before updating security credentials.'
        );
        if (!verifiedProof) {
          setBusy(false);
          return;
        }
        manageProof = verifiedProof;
      }

      const result = await enrollDeviceBiometrics({
        idToken,
        uid,
        email,
        displayName,
        pin: pinInput.trim() || undefined,
        protectLogin,
        protectDeposit,
        protectWithdrawal,
        manageProof,
        preferPasskey,
      });
      onStatusChange(result.status);
      onShowToast?.(
        result.status.hasPasskey
          ? 'Device biometric lock enabled for Login, Deposit & Withdrawal'
          : '6-digit Security PIN enabled for Login, Deposit & Withdrawal',
        '🛡️'
      );
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to configure biometric security.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveToggles = async () => {
    if (!status.enabled) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const idToken = await getIdToken();
      if (!idToken) throw new Error('Please sign in first.');
      const proof = await onRequestManageProof(
        'Verify your biometric lock before updating security preferences.'
      );
      if (!proof) {
        setBusy(false);
        return;
      }
      const next = await updateBiometricPreferences(
        idToken,
        { protectLogin, protectDeposit, protectWithdrawal },
        proof
      );
      onStatusChange(next);
      onShowToast?.('Biometric lock rules updated', '✓');
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update security preferences.');
    } finally {
      setBusy(false);
    }
  };

  const handleDisableAll = async () => {
    setBusy(true);
    setErrorMsg(null);
    try {
      const idToken = await getIdToken();
      if (!idToken) throw new Error('Please sign in first.');
      const proof = await onRequestManageProof(
        'Confirm with your current biometrics or PIN to disable security locks.'
      );
      if (!proof) {
        setBusy(false);
        return;
      }
      const next = await updateBiometricPreferences(idToken, { enabled: false }, proof);
      onStatusChange(next);
      onShowToast?.('Biometric security lock disabled', '🔓');
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to disable biometric lock.');
    } finally {
      setBusy(false);
    }
  };

  const handleStartTotpSetup = async () => {
    setBusy(true);
    setErrorMsg(null);
    try {
      const idToken = await getIdToken();
      if (!idToken) throw new Error('Sign in first to set up 2FA.');
      let manageProof: string | undefined;
      if (status.enabled && status.totpEnabled) {
        const verified = await onRequestManageProof(
          'Verify your current security lock before rotating 2FA.'
        );
        if (!verified) {
          setBusy(false);
          return;
        }
        manageProof = verified;
      }
      const data = await setupTotp2fa(idToken, manageProof);
      setTotpDraft(data);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to start 2FA setup.');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmTotpEnable = async () => {
    if (!/^\d{6}$/.test(totpVerifyCode.trim())) {
      setErrorMsg('Enter the 6-digit code from your Authenticator app.');
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      const idToken = await getIdToken();
      if (!idToken) throw new Error('Sign in first.');
      const res = await enableTotp2fa(idToken, totpVerifyCode.trim());
      onStatusChange(res.status);
      setTotpDraft(null);
      setTotpVerifyCode('');
      onShowToast?.('Authenticator 2FA enabled on your account', '🔐');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Invalid 2FA verification code.');
    } finally {
      setBusy(false);
    }
  };

  const handleDisableTotp = async () => {
    setBusy(true);
    setErrorMsg(null);
    try {
      const idToken = await getIdToken();
      if (!idToken) throw new Error('Sign in first.');
      const proof = await onRequestManageProof(
        'Verify your security lock or 2FA code to turn off Authenticator 2FA.'
      );
      if (!proof) {
        setBusy(false);
        return;
      }
      const next = await disableTotp2fa(idToken, { manageProof: proof });
      onStatusChange(next);
      onShowToast?.('Authenticator 2FA disabled', '🔓');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to disable 2FA.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[80] bg-black/85 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Biometric Security Center"
    >
      <div className="w-full max-w-md bg-[#090B12] border border-white/15 rounded-3xl p-6 shadow-2xl space-y-5 my-auto">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-vybeCyan/15 border border-vybeCyan/35 flex items-center justify-center text-vybeCyan shrink-0">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <h2 className="font-display font-extrabold text-lg text-white">
                Biometric Security Lock
              </h2>
              <p className="text-xs text-zinc-400">
                Protect sign-in sessions, coin deposits &amp; creator withdrawals
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close security settings"
            className="w-8 h-8 rounded-full hover:bg-white/10 flex items-center justify-center text-zinc-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Current Status Pill-less Card */}
        <div className="p-3.5 rounded-2xl bg-surface border border-white/10 flex items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="text-xs font-bold text-white">
              {status.enabled
                ? status.credentialLabel || 'Security Lock Active'
                : 'Biometric Lock Not Active'}
            </div>
            <div className="text-[11px] text-zinc-400">
              {status.enabled
                ? [
                    status.hasPasskey ? 'Device Passkey active' : null,
                    status.hasPin ? '6-digit PIN active' : null,
                    status.totpEnabled ? 'Authenticator 2FA active' : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')
                : platformSupported
                ? 'Fingerprint / Face ID / Screen Lock ready on this device'
                : 'Use Device Biometrics (standalone browser) or 6-digit Security PIN'}
            </div>
          </div>
          <span
            className={`px-2.5 py-1 rounded-lg text-[10px] font-extrabold ${
              status.enabled
                ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                : 'bg-white/8 text-zinc-400'
            }`}
          >
            {status.enabled ? 'PROTECTED' : 'OFF'}
          </span>
        </div>

        {/* Protection Gates */}
        <div className="space-y-2">
          <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
            Require Biometrics For
          </div>
          {(
            [
              {
                label: 'Security Login Lock',
                sub: 'Verify Fingerprint / Face ID when opening or signing into your account',
                val: protectLogin,
                set: setProtectLogin,
              },
              {
                label: 'Wallet Deposits (Paystack & PayPal)',
                sub: 'Confirm coin package and custom USD top-ups before checkout',
                val: protectDeposit,
                set: setProtectDeposit,
              },
              {
                label: 'Creator Withdrawals (PayPal & Bank)',
                sub: 'Authorize every USD payout before submission',
                val: protectWithdrawal,
                set: setProtectWithdrawal,
              },
            ] as const
          ).map((gate) => (
            <button
              key={gate.label}
              type="button"
              onClick={() => gate.set(!gate.val)}
              className="w-full p-3 rounded-2xl bg-surface border border-white/10 hover:border-white/20 flex items-center justify-between gap-3 text-left cursor-pointer"
            >
              <div>
                <div className="text-xs font-bold text-white">{gate.label}</div>
                <div className="text-[11px] text-zinc-400 mt-0.5">{gate.sub}</div>
              </div>
              <span
                className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                  gate.val
                    ? 'bg-vybePurple border-vybePurple text-white'
                    : 'border-white/25 bg-obsidian'
                }`}
              >
                {gate.val && <Check className="w-3.5 h-3.5 stroke-[3]" />}
              </span>
            </button>
          ))}
        </div>

        {/* Optional / Backup 6-Digit Security PIN */}
        <div className="space-y-1.5">
          <label className="text-xs font-bold text-white flex items-center gap-1.5">
            <KeyRound className="w-3.5 h-3.5 text-vybeCyan" />
            <span>
              {status.hasPin ? 'Update 6-Digit Backup PIN (Optional)' : '6-Digit Backup PIN (Recommended)'}
            </span>
          </label>
          <input
            type="password"
            inputMode="numeric"
            pattern="[0-9]{6}"
            maxLength={6}
            value={pinInput}
            onChange={(e) => setPinInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
            placeholder="Enter 6 digits (e.g. 482910)"
            className="w-full min-h-[42px] bg-surface border border-white/15 rounded-xl px-3.5 py-2 text-sm font-mono tracking-[0.35em] text-white placeholder:tracking-normal placeholder:font-sans placeholder:text-zinc-500 focus:outline-none focus:border-vybeCyan"
          />
          <p className="text-[11px] text-zinc-500">
            Stored securely with cryptographic salted hashing on the server so payouts stay protected even on devices without hardware biometrics.
          </p>
        </div>

        {/* Optional Authenticator App (RFC 6238 TOTP 2FA) */}
        <div className="p-3.5 rounded-2xl bg-surface border border-white/10 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-xs font-bold text-white flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-emerald-400" />
                <span>Authenticator App (2FA)</span>
              </div>
              <div className="text-[11px] text-zinc-400">
                {status.totpEnabled
                  ? 'Active with Google Authenticator / Authy + backup recovery codes'
                  : 'Add 6-digit TOTP codes for extra login & withdrawal security'}
              </div>
            </div>
            {status.totpEnabled ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleDisableTotp()}
                className="px-3 py-1.5 rounded-lg bg-red-500/15 hover:bg-red-500/25 border border-red-500/30 text-[11px] font-bold text-red-300 cursor-pointer shrink-0"
              >
                Disable 2FA
              </button>
            ) : !totpDraft ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleStartTotpSetup()}
                className="px-3 py-1.5 rounded-lg bg-vybeCyan/15 hover:bg-vybeCyan/25 border border-vybeCyan/35 text-[11px] font-bold text-vybeCyan cursor-pointer shrink-0"
              >
                Set Up 2FA
              </button>
            ) : null}
          </div>

          {totpDraft && (
            <div className="pt-2 border-t border-white/10 space-y-2.5">
              <div className="text-[11px] text-zinc-300">
                Add this secret key manually in Google Authenticator / Authy, save your backup recovery codes, then enter the 6-digit code below:
              </div>
              <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-black/40 border border-white/10 font-mono text-xs text-emerald-300">
                <span className="truncate">{totpDraft.secret}</span>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard?.writeText(totpDraft.secret);
                    onShowToast?.('2FA secret copied', '📋');
                  }}
                  className="text-zinc-400 hover:text-white cursor-pointer shrink-0"
                  title="Copy 2FA secret"
                >
                  <Copy className="w-3.5 h-3.5" />
                </button>
              </div>
              {totpDraft.recoveryCodes.length > 0 && (
                <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/25 space-y-1">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                    One-Time Recovery Codes (Save Offline)
                  </div>
                  <div className="grid grid-cols-2 gap-1 font-mono text-[11px] text-zinc-200">
                    {totpDraft.recoveryCodes.map((c) => (
                      <span key={c}>{c}</span>
                    ))}
                  </div>
                </div>
              )}
              <div className="flex gap-2">
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={totpVerifyCode}
                  onChange={(e) => setTotpVerifyCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="6-digit code"
                  className="flex-1 min-h-[38px] bg-black/40 border border-white/15 rounded-xl px-3 text-center text-sm font-mono tracking-[0.3em] text-white focus:outline-none focus:border-vybeCyan"
                />
                <button
                  type="button"
                  disabled={busy || totpVerifyCode.length !== 6}
                  onClick={() => void handleConfirmTotpEnable()}
                  className="px-3.5 min-h-[38px] rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-xs font-bold text-emerald-200 cursor-pointer disabled:opacity-40"
                >
                  Confirm 2FA
                </button>
              </div>
            </div>
          )}
        </div>

        {errorMsg && (
          <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/35 text-xs text-red-200">
            {errorMsg}
          </div>
        )}

        <div className="space-y-2.5 pt-1">
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleEnroll(true)}
            className="w-full py-3.5 min-h-[46px] rounded-2xl vybe-gradient-bg text-white font-display font-extrabold text-xs sm:text-sm inline-flex items-center justify-center gap-2 cursor-pointer hover:brightness-110 transition"
          >
            <Fingerprint className="w-5 h-5" />
            <span>
              {busy
                ? 'Configuring...'
                : status.hasPasskey
                ? 'Re-register Fingerprint / Face ID'
                : 'Enable Fingerprint / Face ID'}
            </span>
          </button>

          {pinInput.trim().length === 6 && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleEnroll(false)}
              className="w-full py-2.5 min-h-[40px] rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold text-white inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Smartphone className="w-3.5 h-3.5 text-vybeCyan" />
              <span>Save 6-Digit Security PIN Only</span>
            </button>
          )}

          {status.enabled && (
            <div className="flex gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleSaveToggles()}
                className="flex-1 py-2.5 rounded-xl bg-white/8 hover:bg-white/15 text-xs font-bold text-white cursor-pointer"
              >
                Save Rules
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleDisableAll()}
                className="px-4 py-2.5 rounded-xl bg-red-500/15 hover:bg-red-500/25 border border-red-500/30 text-xs font-bold text-red-300 cursor-pointer"
              >
                Disable Lock
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
