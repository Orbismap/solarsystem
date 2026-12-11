import { stations } from './stations';
import type { ExtraFactory } from './types';

/** All extras by id; scenes refer to them in `extras`. */
export const EXTRAS: Record<string, ExtraFactory> = { stations };
