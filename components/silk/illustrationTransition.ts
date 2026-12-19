import { createContext, type RefObject } from 'react';

export type Illustration = 'review' | 'insight' | 'direction' | 'progress' | 'avatar';
export interface PreviousIllustration {
  shape: Illustration;
  leftAt: number;
}

// The page frame survives tab switches, while each empty screen is remounted.
export const IllustrationTransition = createContext<RefObject<PreviousIllustration | null> | null>(
  null,
);
