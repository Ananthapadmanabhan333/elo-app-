import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatCurrency(amountInInr: number, region: 'IN' | 'EU'): string {
  if (region === 'IN') {
    return `₹${amountInInr.toLocaleString('en-IN')}`;
  }
  // Convert INR demo pricing to EUR equivalent (e.g. ₹699 -> €19, ₹1499 -> €39, ₹399 -> €9)
  const eurMap: Record<number, number> = {
    0: 0,
    399: 9,
    699: 19,
    1499: 39,
  };
  const eur = eurMap[amountInInr] ?? Math.round(amountInInr / 36);
  return `€${eur}`;
}
