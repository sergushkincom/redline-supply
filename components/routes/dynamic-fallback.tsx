'use client';

import { usePathname } from 'next/navigation';
import { useSyncExternalStore, type ReactNode } from 'react';
import { CampaignScreen } from '@/components/screens/campaign-screen';
import { ReportScreen } from '@/components/screens/report-screen';
import { ReviewScreen } from '@/components/screens/review-screen';
import { asRegulation } from '@/lib/coverage';
import { ResponsesRoute } from './responses-route';
import { SupplierRoute } from './supplier-route';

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
