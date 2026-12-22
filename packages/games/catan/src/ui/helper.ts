import type { GameHelper } from '@jackdaw/ui';
import type { catan } from '../rules';
import { waitingForYou } from '../trade';
type View = ReturnType<typeof catan.getPlayerView>;
type Table = ReturnType<typeof catan.getTableView>;
export const helper: GameHelper = {
  goal: 'Be the first to reach the point target by building on the island.',
  steps: [
    {
      text: 'Choose a corner beside numbered tiles for your first settlement, a small village. Add a road beside it.',
    },
    {
      text: 'On your turn, roll the dice. Buildings beside tiles with that number can earn cards for their owners.',
      at: '.ctn-hand',
    },
    {
      text: 'Trade cards to get what you need. Spend them on roads to reach new corners or on buildings for points.',
    },
    { text: 'A settlement is worth one point. Upgrading it to a city makes it worth two.' },
  ],
  now(v: View, me: string, table: Table) {
    switch (table.phase) {
      case 'over':
        return null;
      case 'discard':
        return table.discards[me]
          ? `Give back ${table.discards[me]} cards. Keep what you need for your next building.`
          : null;
      case 'pick':
        return table.owed[me]?.length
          ? 'Choose your reward. Check what you already have before picking.'
          : null;
      case 'robber':
        return table.robberBy === me
          ? 'Move the robber away from your buildings if possible. It stops a tile from giving out cards.'
          : null;
      case 'main':
        if (table.actor !== me)
          return waitingForYou(table.offers, me).length
            ? 'Review the trade. Check what you would give up before answering.'
            : null;
        return `You have ${v.points} of ${table.target} points. Check building costs before ending your turn.`;
    }
    if (table.actor !== me) return null;
    if (table.phase === 'setup')
      return table.setup?.corner
        ? table.sea
          ? 'Place a road or ship beside your building. Check the coastline for ship routes.'
          : 'Place a road beside your building. Aim toward an open corner.'
        : 'Pick a corner. Try to touch several different numbers.';
    if (table.phase === 'roadBuilding')
      return 'Build a free road if you can. Look for a route to an open corner.';
    return 'Roll the dice. Look for the total on tiles beside your buildings.';
  },
};
