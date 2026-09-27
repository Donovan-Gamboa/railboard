const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

export function formatPrice(cents: number | null): string {
  return cents === null ? '' : usd.format(cents / 100);
}

export function digitsOnly(s: string): string {
  return s.replace(/\D/g, '');
}

export function formatPhone(phone: string): string {
  const d = digitsOnly(phone);
  return d.length === 10 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : phone;
}

export function formatDate(iso: string | null): string {
  if (!iso) return '';
  const [y, m, d] = iso.split('-');
  return `${m}/${d}/${y}`;
}
