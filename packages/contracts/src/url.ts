export function isHttpUrl(value: string): boolean {
  try {
    const { protocol } = new URL(value);
    return protocol === 'http:' || protocol === 'https:';
  } catch {
    return false;
  }
}

export function isIsoDate(value: string): boolean {
  return !Number.isNaN(Date.parse(value));
}
