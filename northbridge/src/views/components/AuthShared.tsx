import React from 'react';
import bgImage from '../../assets/main bg.png';

export const GoogleIcon: React.FC = () => (
  <svg width="24" height="24" viewBox="0 0 24 24">
    <path fill="#4285F4" d="M23.52 12.27c0-.85-.08-1.67-.22-2.45H12v4.64h6.47a5.54 5.54 0 0 1-2.4 3.63v3h3.88c2.27-2.09 3.57-5.17 3.57-8.82Z" />
    <path fill="#34A853" d="M12 24c3.24 0 5.96-1.07 7.95-2.9l-3.88-3.01c-1.08.72-2.46 1.15-4.07 1.15-3.13 0-5.78-2.11-6.73-4.96H1.26v3.11A12 12 0 0 0 12 24Z" />
    <path fill="#FBBC05" d="M5.27 14.28A7.2 7.2 0 0 1 4.89 12c0-.79.14-1.56.38-2.28V6.61H1.26A12 12 0 0 0 0 12c0 1.94.46 3.77 1.26 5.39l4.01-3.11Z" />
    <path fill="#EA4335" d="M12 4.76c1.76 0 3.34.6 4.58 1.79l3.44-3.44C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.69 1.26 6.61l4.01 3.11C6.22 6.87 8.87 4.76 12 4.76Z" />
  </svg>
);

export const authViewStyles = `
  .auth-view {
    position: relative;
    width: 100%;
    min-height: 100vh;
    display: flex;
    align-items: center;
    justify-content: center;
    color: #FFFFFF;
    box-sizing: border-box;
    padding: 96px 24px;
  }

  .auth-view::before {
    content: "";
    position: fixed;
    inset: 0;
    z-index: -1;
    background-image: url(${bgImage});
    background-size: cover;
    background-position: center;
    background-repeat: no-repeat;
  }

  .auth-card {
    width: 100%;
    max-width: 700px;
    background: linear-gradient(160deg, rgba(18, 0, 183, 0.35), rgba(94, 43, 79, 0.35)), #0B0714;
    border: 1px solid rgba(255, 255, 255, 0.12);
    border-radius: 24px;
    padding: 40px;
    box-sizing: border-box;
  }

  .auth-title {
    font-size: 32px;
    font-weight: 700;
    margin: 0 0 12px;
    text-align: center;
  }

  .auth-subtitle {
    font-size: 14px;
    font-weight: 400;
    color: rgba(255, 255, 255, 0.6);
    margin: 0 0 28px;
    text-align: center;
  }

  .auth-label {
    display: block;
    font-size: 12px;
    font-weight: 500;
    margin-bottom: 8px;
  }

  .auth-input {
    width: 100%;
    box-sizing: border-box;
    background: rgba(0, 0, 0, 0.3);
    border: 1px solid rgba(255, 255, 255, 0.15);
    border-radius: 999px;
    padding: 14px 20px;
    color: #FFFFFF;
    font-size: 14px;
    font-family: inherit;
    outline: none;
    margin-bottom: 18px;
  }

  .auth-input:focus {
    border-color: rgba(255, 255, 255, 0.4);
  }

  .auth-input::placeholder {
    color: rgba(255, 255, 255, 0.35);
  }

  .password-field {
    position: relative;
  }

  .password-field .auth-input {
    padding-right: 48px;
  }

  .password-toggle-btn {
    position: absolute;
    top: 0;
    bottom: 18px;
    right: 4px;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 40px;
    background: none;
    border: none;
    color: rgba(255, 255, 255, 0.45);
    cursor: pointer;
    padding: 0;
  }

  .password-toggle-btn:hover {
    color: rgba(255, 255, 255, 0.85);
  }

  .login-view .password-toggle-btn {
    color: #000000;
  }

  .login-view .password-toggle-btn:hover {
    color: #000000;
    opacity: 0.7;
  }

  .requirement-list {
    list-style: none;
    margin: -10px 0 18px;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .requirement-list li {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 12px;
    color: rgba(255, 255, 255, 0.45);
    transition: color 0.15s ease;
  }

  .requirement-list li.requirement-met {
    color: #4ADE80;
  }

  .requirement-list li.requirement-unmet {
    color: #FF6B6B;
  }

  .requirement-icon {
    width: 14px;
    text-align: center;
    font-size: 11px;
  }

  .auth-row {
    display: flex;
    gap: 16px;
  }

  .auth-row .auth-field {
    flex: 1;
    min-width: 0;
  }

  .auth-row-end {
    display: flex;
    justify-content: flex-end;
    margin-top: -10px;
    margin-bottom: 18px;
  }

  .auth-row-between {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 24px;
    gap: 12px;
  }

  .auth-checkbox-row {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 12px;
    color: rgba(255, 255, 255, 0.7);
  }

  .link-btn {
    background: none;
    border: none;
    color: rgba(255, 255, 255, 0.6);
    font-size: 12px;
    font-weight: 500;
    text-decoration: underline;
    cursor: pointer;
    padding: 0;
    font-family: inherit;
  }

  .link-btn:hover {
    color: #FFFFFF;
  }

  .auth-error {
    color: #ff6b6b;
    font-size: 13px;
    text-align: center;
    margin: -8px 0 16px;
  }

  .auth-submit {
    width: 100%;
    background: linear-gradient(135deg, #1200B7, #5E2B4F);
    color: #FFFFFF;
    border: none;
    padding: 16px;
    border-radius: 999px;
    font-family: inherit;
    font-size: 16px;
    font-weight: 700;
    cursor: pointer;
    transition: opacity 0.2s ease;
  }

  .auth-submit:hover:not(:disabled) {
    opacity: 0.88;
  }

  .auth-submit:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }

  .auth-divider {
    text-align: center;
    font-size: 12px;
    color: rgba(255, 255, 255, 0.5);
    margin: 24px 0 16px;
  }

  .google-btn {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 48px;
    height: 48px;
    margin: 0 auto;
    border-radius: 50%;
    border: none;
    background: #FFFFFF;
    cursor: pointer;
  }

  .auth-switch {
    text-align: center;
    font-size: 13px;
    color: rgba(255, 255, 255, 0.6);
    margin: 24px 0 0;
  }

  @media (max-width: 520px) {
    .auth-card {
      padding: 28px;
    }
    .auth-row {
      flex-direction: column;
      gap: 0;
    }
  }
`;
