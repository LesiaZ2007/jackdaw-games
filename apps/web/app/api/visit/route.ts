import { http } from '@/lib/runtime';

export const dynamic = 'force-dynamic';

/** A device's first page of the day, then what it looked at. See packages/server/src/http.ts. */
export const POST = (req: Request) => http().visit(req);
