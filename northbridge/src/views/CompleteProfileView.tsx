import React, { useState } from 'react';
import type { useAuthViewModel } from '../viewmodels/useAuthViewModel';
import type { PageId } from '../models/NavigationModel';
import { authViewStyles } from './components/AuthShared';
import { sanitizeName, MAX_NAME_LENGTH } from '../lib/authValidation';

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
      setValidationError('Please enter your first and last name.');
      return;
    }
    if (password && password.length < 8) {
      setValidationError('Password should be at least 8 characters.');
      return;
    }
    if (password && password !== confirmPassword) {
      setValidationError('Passwords do not match.');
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
              onChange={(e) => setFirstName(e.target.value)}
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
              onChange={(e) => setLastName(e.target.value)}
              maxLength={MAX_NAME_LENGTH}
              required
            />
          </div>
        </div>

        <label className="auth-label" htmlFor="profile-password">Password (optional)</label>
        <input
          id="profile-password"
          type="password"
          className="auth-input"
          placeholder="leave blank to keep using Google sign-in only"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />

        <label className="auth-label" htmlFor="profile-confirm-password">Confirm Password</label>
        <input
          id="profile-confirm-password"
          type="password"
          className="auth-input"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          disabled={!password}
        />

        {(validationError || authVM.authError) && (
          <p className="auth-error">{validationError ?? authVM.authError}</p>
        )}

        <button type="submit" className="auth-submit" disabled={submitting}>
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
