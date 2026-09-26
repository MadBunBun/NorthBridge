import React, { useState } from 'react';
import type { useAuthViewModel } from '../viewmodels/useAuthViewModel';
import type { PageId } from '../models/NavigationModel';
import { GoogleIcon, authViewStyles } from './components/AuthShared';
import { PasswordInput } from './components/PasswordInput';
import { isValidEmail, AUTH_WARNINGS } from '../lib/authValidation';

interface LoginViewProps {
  authVM: ReturnType<typeof useAuthViewModel>;
  navigateTo: (page: PageId) => void;
}

export const LoginView: React.FC<LoginViewProps> = ({ authVM, navigateTo }) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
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
    const ok = await authVM.logIn(trimmedEmail, password);
    setSubmitting(false);
    if (ok) navigateTo('home');
  };

  return (
    <div className="auth-view login-view">
      <form className="auth-card" onSubmit={handleSubmit}>
        <h1 className="auth-title">Welcome back!</h1>
        <p className="auth-subtitle">use your NorthBridge account for personalize experience!</p>

        <label className="auth-label" htmlFor="login-email">Email</label>
        <input
          id="login-email"
          type="email"
          className="auth-input"
          placeholder="example@gmail.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />

        <label className="auth-label" htmlFor="login-password">Password</label>
        <PasswordInput
          id="login-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />

        <div className="auth-row-end">
          <button type="button" className="link-btn" onClick={() => navigateTo('forgot-password')}>
            Forgot Password?
          </button>
        </div>

        {(validationError || authVM.authError) && (
          <p className="auth-error">{validationError ?? authVM.authError}</p>
        )}

        <button type="submit" className="auth-submit" disabled={submitting}>
          {submitting ? 'Logging in...' : 'Log in'}
        </button>

        <p className="auth-divider">or log in using:</p>

        <button type="button" className="google-btn" onClick={authVM.signInWithGoogle} aria-label="Log in with Google">
          <GoogleIcon />
        </button>

        <p className="auth-switch">
          Don&apos;t have an account?{' '}
          <button type="button" className="link-btn" onClick={() => navigateTo('signup')}>
            Sign up
          </button>
        </p>
      </form>

      <style>{authViewStyles}</style>
    </div>
  );
};
