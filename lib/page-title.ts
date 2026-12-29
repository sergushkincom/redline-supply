import { asRegulation } from './coverage';
import { t } from './i18n';
import type { SeedData, Locale } from './types';

type Names = Pick<SeedData, 'campaigns' | 'suppliers'>;

/** The name of the screen at an address, in the chosen language. Null for the home screen and unknown addresses. */
export function screenTitle(pathname: string, locale: Locale, data: Names): string | null {
  const [section, id, sub] = pathname.split('/').filter(Boolean).map(decodeURIComponent);
  if (section === 'suppliers') return id ? (data.suppliers.find((item) => item.id === id)?.name ?? null) : t(locale, 'suppliers');
  if (section === 'articles' && !id) return t(locale, 'articles');
  if (section === 'requests') {
    if (!id) return t(locale, 'requests');
    const name = data.campaigns.find((item) => item.id === id)?.name;
    if (!name) return null;
    if (sub === 'review') return t(locale, 'titleReview', { name });
    if (sub === 'responses') return t(locale, 'titleResponses', { name });
    return sub ? null : name;
  }
  if (section === 'reports' && id) {
    const name = asRegulation(id);
    return name ? t(locale, 'titleCoverage', { name }) : null;
  }
  return null;
}

/** What the browser tab says. */
export function tabTitle(pathname: string, locale: Locale, data: Names): string {
  const title = screenTitle(pathname, locale, data);
  return title ? `${title} · ${t(locale, 'product')}` : t(locale, 'product');
}
