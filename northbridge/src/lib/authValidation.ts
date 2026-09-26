const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isValidEmail(email: string): boolean {
  return EMAIL_PATTERN.test(email.trim());
}

export const MAX_NAME_LENGTH = 100;

export function sanitizeName(name: string): string {
  return name.trim().slice(0, MAX_NAME_LENGTH);
}

export interface FieldRequirement {
  key: string;
  label: string;
  test: (value: string) => boolean;
}

export const PASSWORD_REQUIREMENTS: FieldRequirement[] = [
  { key: 'length', label: 'At least 8 characters', test: (p) => p.length >= 8 },
  { key: 'uppercase', label: 'One uppercase letter', test: (p) => /[A-Z]/.test(p) },
  { key: 'lowercase', label: 'One lowercase letter', test: (p) => /[a-z]/.test(p) },
  { key: 'number', label: 'One number', test: (p) => /[0-9]/.test(p) },
  { key: 'symbol', label: 'One symbol (!@#$%...)', test: (p) => /[^A-Za-z0-9]/.test(p) }
];

export function isValidPassword(password: string): boolean {
  return PASSWORD_REQUIREMENTS.every((r) => r.test(password));
}

export const EMAIL_REQUIREMENTS: FieldRequirement[] = [
  { key: 'at', label: 'Contains @', test: (e) => e.includes('@') },
  { key: 'format', label: 'Valid format (name@example.com)', test: (e) => isValidEmail(e) }
];

export function doPasswordsMatch(password: string, confirm: string): boolean {
  return password.length > 0 && password === confirm;
}

export const AUTH_WARNINGS = {
  INVALID_EMAIL: 'Enter a valid email address.',
  MISSING_NAME: 'Please enter your first and last name.',
  PASSWORD_REQUIREMENTS: 'Password does not meet all requirements below.',
  PASSWORDS_DONT_MATCH: 'Passwords do not match.',
  TERMS_REQUIRED: 'You must agree to the Terms of Service & Privacy Policy.',
  EMAIL_ALREADY_EXISTS: 'An account with this email already exists. If you signed in with Google before, please use Google sign-in or log in.',
} as const;

