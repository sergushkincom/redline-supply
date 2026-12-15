'use client';

import { useSearchParams } from 'next/navigation';
import { ResponsesScreen } from '@/components/screens/responses-screen';

/** Reads ?compare= in the browser. The page is a static file. */
export function ResponsesRoute({ id }: { id: string }) {
  const compare = useSearchParams().get('compare') ?? undefined;
  return <ResponsesScreen id={id} compare={compare} />;
}
