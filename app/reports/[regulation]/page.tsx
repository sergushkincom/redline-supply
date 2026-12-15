import { notFound } from 'next/navigation';
import { ReportScreen } from '@/components/screens/report-screen';
import { REGULATIONS, asRegulation } from '@/lib/coverage';

// Links use the lower-case name; the canonical spelling is built too.
export function generateStaticParams() {
  const names = new Set(REGULATIONS.flatMap((name) => [name.toLowerCase(), name]));
  return [...names].map((regulation) => ({ regulation }));
}

export default async function Page({ params }: { params: Promise<{ regulation: string }> }) {
  const { regulation } = await params;
  const parsed = asRegulation(regulation);
  if (!parsed) notFound();
  return <ReportScreen regulation={parsed} />;
}
