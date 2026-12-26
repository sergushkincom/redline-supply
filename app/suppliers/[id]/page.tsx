import type { Metadata } from 'next';
import { Suspense } from 'react';
import { SupplierRoute } from '@/components/routes/supplier-route';
import { SupplierScreen } from '@/components/screens/supplier-screen';
import { seed } from '@/lib/seed';

export function generateStaticParams() {
  return seed.suppliers.map((supplier) => ({ id: supplier.id }));
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  return { title: seed.suppliers.find((supplier) => supplier.id === id)?.name };
}

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // Static export: the built file shows the default tab; ?tab= is read in the browser.
  return (
    <Suspense fallback={<SupplierScreen id={id} tab="activity" />}>
      <SupplierRoute id={id} />
    </Suspense>
  );
}
