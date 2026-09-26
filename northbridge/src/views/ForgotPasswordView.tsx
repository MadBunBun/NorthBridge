import React, { useState } from 'react';
import type { useAuthViewModel } from '../viewmodels/useAuthViewModel';
import type { PageId } from '../models/NavigationModel';
import { authViewStyles } from './components/AuthShared';
import { RequirementChecklist } from './components/RequirementChecklist';
import { isValidEmail, EMAIL_REQUIREMENTS, AUTH_WARNINGS } from '../lib/authValidation';

interface ForgotPasswordViewProps {
  authVM: ReturnType<typeof useAuthViewModel>;
  navigateTo: (page: PageId) => void;
}

export const ForgotPasswordView: React.FC<ForgotPasswordViewProps> = ({ authVM, navigateTo }) => {
  const [email, setEmail] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    setValidationError(null);

    const trimmedEmail = email.trim();
    if (!isValidEmail(trimmedEmail)) {
      setValidationError(AUTH_WARNINGS.INVALID_EMAIL);
      return;
    }

    setSubmitting(true);
    const ok = await authVM.requestPasswordReset(trimmedEmail);
    setSubmitting(false);
    if (ok) navigateTo('verify-otp');
  };

  return (
    <div className="auth-view">
      <form className="auth-card" onSubmit={handleSubmit}>
        <h1 className="auth-title">Confirm Email</h1>
        <p className="auth-subtitle">Forgot password? Enter email to change password.</p>

        <label className="auth-label" htmlFor="forgot-email">Email</label>
        <input
          id="forgot-email"
          type="email"
          className="auth-input"
          placeholder="example@gmail.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
        <RequirementChecklist value={email} requirements={EMAIL_REQUIREMENTS} />

        {(validationError || authVM.authError) && (
          <p className="auth-error">{validationError ?? authVM.authError}</p>
        )}

        <button type="submit" className="auth-submit" disabled={submitting}>
          {submitting ? 'Sending code...' : 'Send Code'}
        </button>

        <p className="auth-switch">
          Remembered your password?{' '}
          <button type="button" className="link-btn" onClick={() => navigateTo('login')}>
            Log in
          </button>
        </p>
      </form>

      <style>{authViewStyles}</style>
    </div>
  );
};
