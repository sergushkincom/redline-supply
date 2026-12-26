import type { Metadata } from 'next';
import { Suspense } from 'react';
import { SuppliersScreen } from '@/components/screens/suppliers-screen';

export const metadata: Metadata = { title: 'Suppliers' };

export default function Page() {
  return (
    <Suspense fallback={null}>
      <SuppliersScreen mode="suppliers" />
    </Suspense>
  );
}
