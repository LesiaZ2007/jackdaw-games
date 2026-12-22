import type { CSSProperties } from 'react';
import { ANIMALS, animalOf } from '@jackdaw/engine';
import './portrait.css';

/** An animal's portrait, cut from the one sheet they all share. It fills whatever holds it. */
export function Portrait({ id }: { id: string }) {
  const animal = animalOf(id);
  if (!animal) return null;
  const n = ANIMALS.indexOf(animal);
  return (
    <span
      className="jd-portrait"
      aria-hidden="true"
      style={{ '--col': n % 5, '--row': Math.floor(n / 5) } as CSSProperties}
    />
  );
}
