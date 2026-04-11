import { NextResponse } from 'next/server';

import { DEMO_FEED_ITEMS } from '@/features/service-worker-demo/model/content';
import type { DemoFeedResponse } from '@/features/service-worker-demo/model/types';

export const dynamic = 'force-dynamic';

export async function GET() {
  const payload: DemoFeedResponse = {
    generatedAt: new Date().toISOString(),
    items: DEMO_FEED_ITEMS,
  };

  return NextResponse.json(payload, {
    headers: {
      'cache-control': 'no-store',
    },
  });
}
