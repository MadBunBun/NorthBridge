import React, { useState } from 'react';
import type { useAuthViewModel } from '../viewmodels/useAuthViewModel';
import type { PageId } from '../models/NavigationModel';
import { GoogleIcon, authViewStyles } from './components/AuthShared';
import { PasswordInput } from './components/PasswordInput';
import { RequirementChecklist, ConfirmPasswordFeedback } from './components/RequirementChecklist';
import {
  isValidEmail,
  isValidPassword,
  sanitizeName,
  MAX_NAME_LENGTH,
  PASSWORD_REQUIREMENTS,
  EMAIL_REQUIREMENTS,
  AUTH_WARNINGS
} from '../lib/authValidation';

interface SignupViewProps {
  authVM: ReturnType<typeof useAuthViewModel>;
  navigateTo: (page: PageId) => void;
}

export const SignupView: React.FC<SignupViewProps> = ({ authVM, navigateTo }) => {
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [agreed, setAgreed] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    setValidationError(null);

    const trimmedEmail = email.trim().toLowerCase();
    const trimmedFirstName = sanitizeName(firstName);
    const trimmedLastName = sanitizeName(lastName);

    if (!isValidEmail(trimmedEmail)) {
      setValidationError(AUTH_WARNINGS.INVALID_EMAIL);
      return;
    }
    if (!trimmedFirstName || !trimmedLastName) {
      setValidationError(AUTH_WARNINGS.MISSING_NAME);
      return;
    }
    if (!isValidPassword(password)) {
      setValidationError(AUTH_WARNINGS.PASSWORD_REQUIREMENTS);
      return;
    }
    if (!confirmPassword || password !== confirmPassword) {
      setValidationError(AUTH_WARNINGS.PASSWORDS_DONT_MATCH);
      return;
    }
    if (!agreed) {
      setValidationError(AUTH_WARNINGS.TERMS_REQUIRED);
      return;
    }

    setSubmitting(true);
    const ok = await authVM.signUp(trimmedEmail, password, trimmedFirstName, trimmedLastName);
    setSubmitting(false);
    if (ok) navigateTo('verify-otp');
  };

  return (
    <div className="auth-view">
      <form className="auth-card" onSubmit={handleSubmit}>
        <h1 className="auth-title">Welcome!</h1>
        <p className="auth-subtitle">create account for personalize experience!</p>

        <div className="auth-row">
          <div className="auth-field">
            <label className="auth-label" htmlFor="signup-first-name">First Name</label>
            <input
              id="signup-first-name"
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
            <label className="auth-label" htmlFor="signup-last-name">Last Name</label>
            <input
              id="signup-last-name"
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

        <label className="auth-label" htmlFor="signup-email">Email</label>
        <input
          id="signup-email"
          type="email"
          className="auth-input"
          placeholder="example@gmail.com"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            if (validationError) setValidationError(null);
            if (authVM.authError) authVM.clearAuthError();
          }}
          required
        />
        <RequirementChecklist value={email} requirements={EMAIL_REQUIREMENTS} />

        <label className="auth-label" htmlFor="signup-password">Password</label>
        <PasswordInput
          id="signup-password"
          placeholder="password should be at least 8 characters"
          value={password}
          onChange={(e) => {
            setPassword(e.target.value);
            if (validationError) setValidationError(null);
          }}
          required
        />
        <RequirementChecklist value={password} requirements={PASSWORD_REQUIREMENTS} />

        <label className="auth-label" htmlFor="signup-confirm-password">Confirm Password</label>
        <PasswordInput
          id="signup-confirm-password"
          placeholder="re-enter your password"
          value={confirmPassword}
          onChange={(e) => {
            setConfirmPassword(e.target.value);
            if (validationError) setValidationError(null);
          }}
          required
        />
        <ConfirmPasswordFeedback password={password} confirmPassword={confirmPassword} />

        <div className="auth-row-between">
          <label className="auth-checkbox-row">
            <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
            I agree to Terms of Service &amp; Privacy Policy.
          </label>
          <button type="button" className="link-btn" onClick={() => navigateTo('login')}>
            Already have an account? Log in
          </button>
        </div>

        {(validationError || authVM.authError) && (
          <p className="auth-error">{validationError ?? authVM.authError}</p>
        )}

        <button
          type="submit"
          className="auth-submit"
          disabled={
            submitting ||
            !agreed ||
            !isValidEmail(email) ||
            !isValidPassword(password) ||
            !confirmPassword ||
            password !== confirmPassword
          }
        >
          {submitting ? 'Sending code...' : 'Verify Email'}
        </button>

        <p className="auth-divider">or sign up using:</p>

        <button type="button" className="google-btn" onClick={authVM.signInWithGoogle} aria-label="Sign up with Google">
          <GoogleIcon />
        </button>
      </form>

      <style>{authViewStyles}</style>
    </div>
  );
};
