import { Suspense } from 'react';
import { ResponsesRoute } from '@/components/routes/responses-route';
import { ResponsesScreen } from '@/components/screens/responses-screen';
import { seed } from '@/lib/seed';

export function generateStaticParams() {
  return seed.campaigns.map((campaign) => ({ id: campaign.id }));
}

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // Static export: the built file has no comparison open; ?compare= is read in the browser.
  return (
    <Suspense fallback={<ResponsesScreen id={id} />}>
      <ResponsesRoute id={id} />
    </Suspense>
  );
}
