import { CampaignScreen } from '@/components/screens/campaign-screen';
import { seed } from '@/lib/seed';

export function generateStaticParams() {
  return seed.campaigns.map((campaign) => ({ id: campaign.id }));
}

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <CampaignScreen id={id} />;
}
