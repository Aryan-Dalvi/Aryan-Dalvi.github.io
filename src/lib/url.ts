/** Prefix an internal path with the deploy base (e.g. "/LePortfolio" on a GitHub project site). */
export function url(path: string): string {
  const base = import.meta.env.BASE_URL.replace(/\/$/, '');
  return `${base}${path.startsWith('/') ? path : `/${path}`}`;
}
