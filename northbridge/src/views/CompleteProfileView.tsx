import React, { useState } from 'react';
import type { useAuthViewModel } from '../viewmodels/useAuthViewModel';
import type { PageId } from '../models/NavigationModel';
import { authViewStyles } from './components/AuthShared';
import { PasswordInput } from './components/PasswordInput';
import { RequirementChecklist, ConfirmPasswordFeedback } from './components/RequirementChecklist';
import {
  sanitizeName,
  MAX_NAME_LENGTH,
  isValidPassword,
  PASSWORD_REQUIREMENTS,
  AUTH_WARNINGS
} from '../lib/authValidation';

interface CompleteProfileViewProps {
  authVM: ReturnType<typeof useAuthViewModel>;
  navigateTo: (page: PageId) => void;
}

export const CompleteProfileView: React.FC<CompleteProfileViewProps> = ({ authVM, navigateTo }) => {
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    setValidationError(null);

    const trimmedFirstName = sanitizeName(firstName);
    const trimmedLastName = sanitizeName(lastName);

    if (!trimmedFirstName || !trimmedLastName) {
      setValidationError(AUTH_WARNINGS.MISSING_NAME);
      return;
    }
    if (password && !isValidPassword(password)) {
      setValidationError(AUTH_WARNINGS.PASSWORD_REQUIREMENTS);
      return;
    }
    if (password && (!confirmPassword || password !== confirmPassword)) {
      setValidationError(AUTH_WARNINGS.PASSWORDS_DONT_MATCH);
      return;
    }

    setSubmitting(true);
    const ok = await authVM.completeProfile(trimmedFirstName, trimmedLastName, password || undefined);
    setSubmitting(false);
    if (ok) navigateTo('home');
  };

  return (
    <div className="auth-view">
      <form className="auth-card" onSubmit={handleSubmit}>
        <h1 className="auth-title">Almost there!</h1>
        <p className="auth-subtitle">
          You&apos;re signed in with Google. Add your name (and a password, if you&apos;d also like to log in
          with email later).
        </p>

        <div className="auth-row">
          <div className="auth-field">
            <label className="auth-label" htmlFor="profile-first-name">First Name</label>
            <input
              id="profile-first-name"
              type="text"
              className="auth-input"
              placeholder="John"
              value={firstName}
              onChange={(e) => {
                setFirstName(e.target.value);
                if (validationError) setValidationError(null);
                if (authVM.authError) authVM.clearAuthError();
              }}
              maxLength={MAX_NAME_LENGTH}
              required
            />
          </div>
          <div className="auth-field">
            <label className="auth-label" htmlFor="profile-last-name">Last Name</label>
            <input
              id="profile-last-name"
              type="text"
              className="auth-input"
              placeholder="Doe"
              value={lastName}
              onChange={(e) => {
                setLastName(e.target.value);
                if (validationError) setValidationError(null);
                if (authVM.authError) authVM.clearAuthError();
              }}
              maxLength={MAX_NAME_LENGTH}
              required
            />
          </div>
        </div>

        <label className="auth-label" htmlFor="profile-password">Password (optional)</label>
        <PasswordInput
          id="profile-password"
          placeholder="leave blank to keep using Google sign-in only"
          value={password}
          onChange={(e) => {
            setPassword(e.target.value);
            if (validationError) setValidationError(null);
            if (authVM.authError) authVM.clearAuthError();
          }}
        />
        {Boolean(password) && (
          <RequirementChecklist value={password} requirements={PASSWORD_REQUIREMENTS} />
        )}

        <label className="auth-label" htmlFor="profile-confirm-password">Confirm Password</label>
        <PasswordInput
          id="profile-confirm-password"
          placeholder="re-enter your password"
          value={confirmPassword}
          onChange={(e) => {
            setConfirmPassword(e.target.value);
            if (validationError) setValidationError(null);
            if (authVM.authError) authVM.clearAuthError();
          }}
          disabled={!password}
        />
        {Boolean(password) && (
          <ConfirmPasswordFeedback password={password} confirmPassword={confirmPassword} />
        )}

        {(validationError || authVM.authError) && (
          <p className="auth-error">{validationError ?? authVM.authError}</p>
        )}

        <button
          type="submit"
          className="auth-submit"
          disabled={
            submitting ||
            !firstName.trim() ||
            !lastName.trim() ||
            (Boolean(password) && (!isValidPassword(password) || !confirmPassword || password !== confirmPassword))
          }
        >
          {submitting ? 'Saving...' : 'Save and continue'}
        </button>

        <p className="auth-switch">
          <button type="button" className="link-btn" onClick={() => navigateTo('home')}>
            Skip for now
          </button>
        </p>
      </form>

      <style>{authViewStyles}</style>
    </div>
  );
};
