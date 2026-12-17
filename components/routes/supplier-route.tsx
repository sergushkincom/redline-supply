'use client';

import { useSearchParams } from 'next/navigation';
import { SupplierScreen } from '@/components/screens/supplier-screen';

/** Reads ?tab= in the browser. The page is a static file. */
export function SupplierRoute({ id }: { id: string }) {
  const tab = useSearchParams().get('tab');
  return <SupplierScreen id={id} tab={tab ?? 'activity'} />;
}
