const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isValidEmail(email: string): boolean {
  return EMAIL_PATTERN.test(email.trim());
}

export const MAX_NAME_LENGTH = 100;

export function sanitizeName(name: string): string {
  return name.trim().slice(0, MAX_NAME_LENGTH);
}
