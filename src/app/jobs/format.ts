const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

export function formatPrice(cents: number | null): string {
  return cents === null ? '' : usd.format(cents / 100);
}

export function digitsOnly(s: string): string {
  return s.replace(/\D/g, '');
}

/** Only a stored plain ten-digit number is dressed up; anything else shows as it was typed. */
export function formatPhone(phone: string): string {
  return /^\d{10}$/.test(phone) ? `(${phone.slice(0, 3)}) ${phone.slice(3, 6)}-${phone.slice(6)}` : phone;
}

/**
 * Spec §8: a plain ten-digit number (a leading 1 dropped) is stored as digits. Anything else is kept as typed,
 * so a short number or one with an extension is never turned into a different number.
 */
export function storedPhone(typed: string): string {
  const t = typed.trim();
  let digits = digitsOnly(t);
  if (digits.length === 11 && digits.startsWith('1')) digits = digits.slice(1);
  return digits.length === 10 && /^[\d\s().+-]*$/.test(t) ? digits : t;
}

export function formatDate(iso: string | null): string {
  if (!iso) return '';
  const [y, m, d] = iso.split('-');
  return `${m}/${d}/${y}`;
}
