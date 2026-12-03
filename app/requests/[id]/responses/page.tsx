import { ResponsesScreen } from '@/components/screens/responses-screen';

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ compare?: string | string[] }>;
}) {
  const { id } = await params;
  const query = await searchParams;
  const compare = Array.isArray(query.compare) ? query.compare[0] : query.compare;
  return <ResponsesScreen id={id} compare={compare} />;
}
