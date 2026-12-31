// The lobby bell: one Durable Object per lobby that holds every screen's socket and says
// "version N is saved" to all of them, so they look right away instead of waiting for their next
// poll (docs/LIVE-BELL.md). It keeps no state and never sees a lobby: only its version number.
// Sockets hibernate, so a quiet table costs nothing.

/** A phone's keep-alive and the reply, answered by the platform without waking the object. */
const PING = 'ping';
const PONG = 'pong';
/** More sockets than a full table with TVs and spare tabs would ever open. */
const MAX_SOCKETS = 64;

export interface BellEnv {
  LOBBY_BELL?: CfDurableObjectNamespace;
}

export class LobbyBell {
  constructor(private readonly state: CfDurableObjectState) {
    state.setWebSocketAutoResponse(new WebSocketRequestResponsePair(PING, PONG));
  }

  async fetch(req: Request): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname === '/ring') {
      const version = url.searchParams.get('v') ?? '';
      for (const socket of this.state.getWebSockets()) {
        try {
          socket.send(version);
        } catch {
          // Already closing: that screen polls instead.
        }
      }
      return new Response(null, { status: 204 });
    }
    if (this.state.getWebSockets().length >= MAX_SOCKETS)
      return new Response('Full', { status: 503 });
    const pair = new WebSocketPair();
    this.state.acceptWebSocket(pair[1]);
    return new Response(null, { status: 101, webSocket: pair[0] } as CfResponseInit);
  }

  webSocketMessage(): void {
    // Screens have nothing to say here; moves go through the usual requests.
  }

  webSocketClose(socket: CfWebSocket, code: number): void {
    try {
      // 1005 and 1006 are never sent, only reported.
      socket.close(code === 1005 || code === 1006 ? 1000 : code);
    } catch {
      // Already closed.
    }
  }
}

/** Tell a lobby's screens that `version` is saved. Never throws: it's only a nudge. */
export async function ring(env: BellEnv, code: string, version: number): Promise<void> {
  const bells = env.LOBBY_BELL;
  if (!bells) return;
  try {
    await bells
      .get(bells.idFromName(code))
      .fetch(new Request(`https://bell.internal/ring?v=${version}`, { method: 'POST' }));
  } catch (e) {
    console.error('[jackdaw] the lobby bell failed', e);
  }
}
