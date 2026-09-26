import React, { useEffect, useState } from 'react';
import type { useAuthViewModel } from '../viewmodels/useAuthViewModel';
import type { PageId } from '../models/NavigationModel';
import { authViewStyles } from './components/AuthShared';
import { OtpInput } from './components/OtpInput';
import { PasswordInput } from './components/PasswordInput';
import { RequirementChecklist, ConfirmPasswordFeedback } from './components/RequirementChecklist';
import { OTP_LENGTH } from '../models/AuthModel';
import { isValidPassword, PASSWORD_REQUIREMENTS, AUTH_WARNINGS } from '../lib/authValidation';

interface VerifyOtpViewProps {
  authVM: ReturnType<typeof useAuthViewModel>;
  navigateTo: (page: PageId) => void;
}

const RESEND_COOLDOWN_SECONDS = 30;

export const VerifyOtpView: React.FC<VerifyOtpViewProps> = ({ authVM, navigateTo }) => {
  const [code, setCode] = useState('');
  const [otpError, setOtpError] = useState<string | null>(null);
  const [verified, setVerified] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);

  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [passwordError, setPasswordError] = useState<string | null>(null);

  useEffect(() => {
    if (resendCooldown === 0) return;
    const timer = setInterval(() => setResendCooldown((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(timer);
  }, [resendCooldown]);

  if (!authVM.pendingEmail || !authVM.otpFlow) {
    return (
      <div className="auth-view">
        <div className="auth-card">
          <h1 className="auth-title">Verify Email</h1>
          <p className="auth-subtitle">Your session expired. Please start over.</p>
          <button type="button" className="auth-submit" onClick={() => navigateTo('login')}>
            Back to Log in
          </button>
          <p className="auth-switch">
            <button type="button" className="link-btn" onClick={() => navigateTo('signup')}>
              Or sign up again
            </button>
          </p>
        </div>
        <style>{authViewStyles}</style>
      </div>
    );
  }

  const handleVerify = async (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    setOtpError(null);
    setSubmitting(true);
    const ok = await authVM.verifyOtp(code);
    setSubmitting(false);

    if (!ok) {
      setOtpError('Invalid code. Please try again.');
      return;
    }
    if (authVM.otpFlow === 'signup') {
      navigateTo('home');
    } else {
      setVerified(true);
    }
  };

  const handleResend = async () => {
    if (resendCooldown > 0) return;
    setOtpError(null);
    const ok = await authVM.resendOtp();
    if (ok) setResendCooldown(RESEND_COOLDOWN_SECONDS);
  };

  const handleChangePassword = async (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    setPasswordError(null);

    if (!isValidPassword(newPassword)) {
      setPasswordError(AUTH_WARNINGS.PASSWORD_REQUIREMENTS);
      return;
    }
    if (!confirmNewPassword || newPassword !== confirmNewPassword) {
      setPasswordError(AUTH_WARNINGS.PASSWORDS_DONT_MATCH);
      return;
    }

    setSubmitting(true);
    const ok = await authVM.updatePassword(newPassword);
    setSubmitting(false);
    if (ok) navigateTo('home');
  };

  if (verified) {
    return (
      <div className="auth-view">
        <form className="auth-card" onSubmit={handleChangePassword}>
          <h1 className="auth-title">Set New Password</h1>
          <p className="auth-subtitle">Your code was verified. Choose a new password below.</p>

          <label className="auth-label" htmlFor="new-password">New Password</label>
          <PasswordInput
            id="new-password"
            placeholder="password should be at least 8 characters"
            value={newPassword}
            onChange={(e) => {
              setNewPassword(e.target.value);
              if (passwordError) setPasswordError(null);
              if (authVM.authError) authVM.clearAuthError();
            }}
            required
          />
          <RequirementChecklist value={newPassword} requirements={PASSWORD_REQUIREMENTS} />

          <label className="auth-label" htmlFor="confirm-new-password">Confirm Password</label>
          <PasswordInput
            id="confirm-new-password"
            placeholder="re-enter your password"
            value={confirmNewPassword}
            onChange={(e) => {
              setConfirmNewPassword(e.target.value);
              if (passwordError) setPasswordError(null);
              if (authVM.authError) authVM.clearAuthError();
            }}
            required
          />
          <ConfirmPasswordFeedback password={newPassword} confirmPassword={confirmNewPassword} />

          {(passwordError || authVM.authError) && (
            <p className="auth-error">{passwordError ?? authVM.authError}</p>
          )}

          <button
            type="submit"
            className="auth-submit"
            disabled={
              submitting ||
              !isValidPassword(newPassword) ||
              !confirmNewPassword ||
              newPassword !== confirmNewPassword
            }
          >
            {submitting ? 'Changing password...' : 'Change Password'}
          </button>
        </form>
        <style>{authViewStyles}</style>
      </div>
    );
  }

  return (
    <div className="auth-view">
      <form className="auth-card auth-card--otp" onSubmit={handleVerify}>
        <h1 className="auth-title">Verify Email</h1>
        <p className="auth-subtitle">
          We have sent the OTP Verification code to your email address. Check your email and enter the code below
          {authVM.otpFlow === 'recovery' ? ' to change password.' : ' to verify your account.'}
        </p>

        <div className="otp-input-wrapper">
          <OtpInput length={OTP_LENGTH} value={code} onChange={setCode} disabled={submitting} />
        </div>

        {otpError && <p className="auth-error">{otpError}</p>}

        <p className="auth-switch">
          Didn&apos;t receive code?{' '}
          <button type="button" className="link-btn" onClick={handleResend} disabled={resendCooldown > 0}>
            {resendCooldown > 0 ? `Resend code (${resendCooldown}s)` : 'Resend code.'}
          </button>
        </p>

        <button type="submit" className="auth-submit" disabled={submitting || code.length !== OTP_LENGTH}>
          {submitting ? 'Verifying...' : authVM.otpFlow === 'recovery' ? 'Change Password' : 'Verify'}
        </button>
      </form>

      <style>{authViewStyles}</style>
      <style>{`
        .auth-card--otp {
          max-width: 600px;
        }

        .otp-input-wrapper {
          margin: 8px 0 20px;
        }
      `}</style>
    </div>
  );
};
