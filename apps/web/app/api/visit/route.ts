import { http } from '@/lib/runtime';

export const dynamic = 'force-dynamic';

/** A device's first page of the day. Header x-player-token; body { name? }. */
export const POST = (req: Request) => http().visit(req);
