export function formatINR(amount: number): string {
  const rounded = Math.round(amount);
  return `₹${rounded.toLocaleString('en-IN')}`;
}

export function formatINRLakhs(amount: number): string {
  if (amount >= 100000) {
    return `₹${(amount / 100000).toFixed(2)}L`;
  }
  if (amount >= 1000) {
    return `₹${(amount / 1000).toFixed(1)}K`;
  }
  return formatINR(amount);
}

export function formatWeight(kg: number, unit: 'kg' | 'quintal' | 'L' = 'kg'): string {
  if (unit === 'quintal') {
    return `${(kg / 100).toFixed(1)} qtl`;
  }
  if (unit === 'L') {
    return `${kg.toLocaleString('en-IN')} L`;
  }
  return `${kg.toLocaleString('en-IN')} kg`;
}
