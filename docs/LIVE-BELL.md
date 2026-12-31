# The lobby bell

Screens used to learn about a move only at their next poll, 1.5 to 3 seconds apart. The bell tells
them the moment something is saved, so a move shows on the other screens right away.

- **What it is.** One Durable Object per lobby (`apps/web/worker/lobby-bell.ts`, binding
  `LOBBY_BELL`) holding a WebSocket for each screen. After every save the server rings it with the
  new version number, and it passes that number on. It keeps no state and never sees the lobby, so
  nothing hidden can leak through it.
- **What a screen does.** On a number newer than its own it fetches its view as usual with
  `?want=N`, which skips a server cache older than version N. The view is still filtered per player
  on the server. (`apps/web/lib/bell.ts`, `apps/web/lib/transport.ts`)
- **It is only a nudge.** Polling goes on underneath, more slowly while the line is up. If the
  socket drops, polls go back to the usual pace and the line is retried. After several tries that
  never open, it stops trying.
- **Where it runs.** Only on the Cloudflare site (`NEXT_PUBLIC_LIVE=1`). Vercel and local dev have
  no bell and poll as before.
- **Cost.** Sockets hibernate, and keep-alives are answered without waking the object, so a quiet
  table costs nothing.

Saving also takes fewer trips to storage: the lock and the lobby are read together, and the save
and the unlock are one step.
