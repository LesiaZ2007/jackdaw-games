// Territory names as lettered on the map.

const SHORT: [RegExp, string][] = [
  [/^Great Britain$/, 'Britain'],
  [/^Northwest Territory$/, 'NW Terr.'],
  [/\bUnited States\b/, 'US'],
  [/^Northwest\b/, 'NW'],
  [/^Northeast\b/, 'NE'],
  [/^Southwest\b/, 'SW'],
  [/^Southeast\b/, 'SE'],
  [/^(?:Northern|North)\b/, 'N.'],
  [/^(?:Southern|South)\b/, 'S.'],
  [/^(?:Eastern|East)\b/, 'E.'],
  [/^(?:Western|West)\b/, 'W.'],
  [/^Central\b/, 'C.'],
];

/** A compact name for the TV map, where long names crowd each other ("W. Europe"). */
export function shortName(name: string): string {
  if (name.length < 11) return name;
  return SHORT.reduce((n, [re, to]) => n.replace(re, to), name);
}
