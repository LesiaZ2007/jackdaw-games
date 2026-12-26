import { bell, knock, play } from '@jackdaw/boards/solid';

/** Stone on stone, and a tower bell. */
export type Noise = 'set' | 'tap' | 'take' | 'check' | 'crown' | 'mate' | 'fall';

export function strike(ac: BaseAudioContext, out: AudioNode, kind: Noise, at: number) {
  switch (kind) {
    case 'tap':
      knock(ac, out, at, 520, 0.22);
      break;
    case 'set':
      knock(ac, out, at, 430, 0.42);
      break;
    case 'take':
      knock(ac, out, at, 640, 0.5);
      knock(ac, out, at + 0.24, 360, 0.4);
      knock(ac, out, at + 0.33, 470, 0.2);
      break;
    case 'check':
      bell(ac, out, at, 392, 1.5, 0.22);
      break;
    case 'crown':
      [523, 659, 784].forEach((hz, i) => bell(ac, out, at + i * 0.11, hz, 1.3, 0.14));
      break;
    case 'mate':
      bell(ac, out, at, 196, 3.6, 0.36);
      break;
    case 'fall':
      knock(ac, out, at, 210, 0.75);
      knock(ac, out, at + 0.13, 330, 0.3);
      knock(ac, out, at + 0.21, 290, 0.16);
      break;
  }
}

export const sound = (kind: Noise) => play(strike, kind);
