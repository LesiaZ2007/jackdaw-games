// Each cut shares the same turned foot. Negative space in the wing follows the profile.
const cuts = [
  '',
  'M16 51Q24 45 25 34Q17 30 21 20Q25 12 35 15Q41 16 42 22L50 26L42 28Q41 33 37 35Q38 44 48 51Z',
  'M12 51Q14 40 28 34L33 26Q25 30 18 29L6 34Q4 23 19 17L23 7L28 13L39 6L37 12Q57 18 52 51Z',
  'M13 51Q25 45 23 37Q14 32 20 21L30 8Q28 2 32 2Q37 2 34 8L40 15L30 28L44 19Q49 29 41 35L48 38L39 39Q40 46 51 51Z',
  'M13 51L19 44L19 27L12 22V9H21V16H27V9H37V16H43V9H52V22L45 27V44L51 51Z',
  'M14 51Q21 46 20 36L10 16L24 26L21 10L30 23L32 6L36 23L45 10L42 26L55 16L44 36Q43 46 50 51Z',
  'M13 51L20 41Q6 27 11 20Q17 14 29 22L29 13H23V8H29V2H35V8H41V13H35V22Q47 14 53 20Q58 27 44 41L51 51Z',
];
const feathers = [
  '',
  'M23 25Q34 22 36 35Q30 35 25 31M24 27L31 31',
  'M14 24L27 22M46 23Q50 40 24 45Q40 35 40 24M27 45Q40 42 45 33M18 49H45',
  'M22 33Q31 39 41 32M26 40L36 45L40 40M29 46L34 48',
  'M17 22H47M21 27H43M22 43H42M23 32L32 40L41 32L32 35Z',
  'M20 32Q32 27 44 32M23 42Q32 37 41 42M22 36L32 41L42 36',
  'M17 23Q21 32 31 34Q43 34 47 23M20 40Q32 35 44 40M25 43L32 48L39 43',
];
export function Bird({ v }: { v: number }) {
  const t = Math.abs(v),
    ink = v > 0 ? 'var(--ebony)' : 'var(--bone)',
    fill = v > 0 ? 'var(--bone)' : 'var(--ebony)';
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 64 64"
      fill={fill}
      stroke={ink}
      strokeWidth="2.7"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      <path d={cuts[t]} />
      {t === 5 &&
        [
          [10, 15],
          [21, 9],
          [32, 5],
          [45, 9],
          [55, 15],
        ].map(([x, y]) => <circle key={x} cx={x} cy={y} r="3" />)}
      <path d={feathers[t]} fill="none" strokeWidth="2" />
      {t < 4 ? (
        <circle cx={[0, 36, 25, 35][t]} cy={[0, 21, 19, 30][t]} r="2.3" fill={ink} stroke="none" />
      ) : (
        <g fill={ink} stroke="none">
          <circle cx="25" cy={t === 4 ? 31 : t === 5 ? 35 : 26} r="2" />
          <circle cx="39" cy={t === 4 ? 31 : t === 5 ? 35 : 26} r="2" />
          {t === 6 && <path d="M27 28H37L32 37Z" />}
        </g>
      )}
      <path d="M12 51H52L56 58V60H8V58Z" />
      <path d="M16 55H48" strokeWidth="1.6" />
    </svg>
  );
}
export function Folio() {
  return (
    <svg viewBox="0 0 320 112" fill="none" stroke="currentColor" strokeWidth="1.6">
      <path d="M7 85H91L104 91H216L229 85H313M31 80H86M234 80H289M64 96H109M211 96H256" />
      <path d="M95 70Q125 60 160 76Q190 60 225 70L239 97Q190 90 160 105Q130 90 81 97ZM160 76V105M100 74Q127 68 155 80M96 80Q127 73 155 85M92 87Q127 80 155 91M166 80Q192 67 220 75M166 85Q194 74 225 81M166 91Q195 80 229 87" />
      <path
        fill="currentColor"
        d="M85 67L134 38Q149 31 167 35Q176 12 194 24L212 31L193 34Q180 44 176 56Q166 69 142 59L133 73L129 71L133 57L104 67L119 57Z"
      />
      <path
        stroke="var(--paper)"
        d="M117 56Q155 30 165 43Q152 57 123 55M129 51L156 43M139 53L155 48M174 32Q173 41 183 41M184 28h4"
      />
      <path d="M153 58L161 72H173M161 71L153 74M22 64Q67 47 90 12Q51 14 36 51ZM36 51L77 23M47 40L52 27M54 36L70 34" />
    </svg>
  );
}
