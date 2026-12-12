import { notFound } from 'next/navigation';
import { LobbyCode } from '@jackdaw/engine';
import { TvLobby } from './tv-lobby';

export default async function TvPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const parsed = LobbyCode.safeParse(code);
  if (!parsed.success) notFound();
  return <TvLobby code={parsed.data} />;
}
