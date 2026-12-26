import type { Metadata } from 'next';
import { CampaignScreen } from '@/components/screens/campaign-screen';
import { seed } from '@/lib/seed';

export function generateStaticParams() {
  return seed.campaigns.map((campaign) => ({ id: campaign.id }));
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  return { title: seed.campaigns.find((campaign) => campaign.id === id)?.name };
}

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <CampaignScreen id={id} />;
}
