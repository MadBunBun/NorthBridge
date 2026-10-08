/**
 * Utility helpers for formatting currency and numbers in NorthBridge.
 */

/**
 * Formats a numeric value into Philippine Peso currency string with the ₱ symbol,
 * comma thousand separators, and exactly 2 decimal places.
 * Example: 1000 -> "₱1,000.00", 1234567.8 -> "₱1,234,567.80"
 */
export function formatPeso(value: number | string | null | undefined): string {
  if (value === null || value === undefined) {
    return '₱0.00';
  }
  const num = typeof value === 'number' ? value : Number(value);
  if (isNaN(num)) {
    return '₱0.00';
  }
  const formatted = Math.abs(num).toLocaleString('en-PH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return num < 0 ? `-₱${formatted}` : `₱${formatted}`;
}

/**
 * Formats a numeric value into Philippine Peso number string with
 * comma thousand separators and exactly 2 decimal places (without the ₱ symbol).
 * Example: 1000 -> "1,000.00", 1234567.8 -> "1,234,567.80"
 */
export function formatPesoAmount(value: number | string | null | undefined): string {
  if (value === null || value === undefined) {
    return '0.00';
  }
  const num = typeof value === 'number' ? value : Number(value);
  if (isNaN(num)) {
    return '0.00';
  }
  const formatted = Math.abs(num).toLocaleString('en-PH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return num < 0 ? `-${formatted}` : formatted;
}

/**
 * Alias for formatPeso.
 */
export const formatPrice = formatPeso;
