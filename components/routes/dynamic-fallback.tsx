'use client';

import { usePathname } from 'next/navigation';
import { lazy, useSyncExternalStore, type ReactNode } from 'react';
import { asRegulation } from '@/lib/coverage';

// Every page carries the not-found page with it, so the screens load only when one is needed.
const CampaignScreen = lazy(() => import('@/components/screens/campaign-screen').then((m) => ({ default: m.CampaignScreen })));
const ReportScreen = lazy(() => import('@/components/screens/report-screen').then((m) => ({ default: m.ReportScreen })));
const ReviewScreen = lazy(() => import('@/components/screens/review-screen').then((m) => ({ default: m.ReviewScreen })));
const ResponsesRoute = lazy(() => import('./responses-route').then((m) => ({ default: m.ResponsesRoute })));
const SupplierRoute = lazy(() => import('./supplier-route').then((m) => ({ default: m.SupplierRoute })));

function subscribe() {
  return () => {};
}

/**
 * Static export builds a file for every seeded supplier, request and report.
 * A request sent in the demo gets a new id that only exists in this browser,
 * so its address has no file and the host answers with 404.html. This picks
 * the screen from the address after load, so those pages still open.
 */
export function DynamicFallback({ notFound }: { notFound: ReactNode }) {
  const pathname = usePathname();
  const hydrated = useSyncExternalStore(subscribe, () => true, () => false);
  if (!hydrated) return null;

  const parts = (pathname ?? '').split('/').filter(Boolean).map(decodeURIComponent);
  const [section, id, sub] = parts;

  if (section === 'requests' && id && parts.length === 2) return <CampaignScreen id={id} />;
  if (section === 'requests' && id && parts.length === 3 && sub === 'responses') return <ResponsesRoute id={id} />;
  if (section === 'requests' && id && parts.length === 3 && sub === 'review') return <ReviewScreen id={id} />;
  if (section === 'suppliers' && id && parts.length === 2) return <SupplierRoute id={id} />;
  if (section === 'reports' && id && parts.length === 2) {
    const regulation = asRegulation(id);
    if (regulation) return <ReportScreen regulation={regulation} />;
  }
  return <>{notFound}</>;
}
