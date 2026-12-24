/** Subunits per tile. Every position in the simulation is a whole number of them. */
export const TILE = 256
export const TICKS_PER_SECOND = 20
/** One part per million: how every ratio in a map is written. */
export const PPM = 10_000
/** The tallest height difference a walker may step across; the validator uses the same rule. */
export { MAX_STEP } from '@wdw/mapkit'
/** How far a guard notices a hero, and how far it will follow one, in subunits. */
export const GUARD_AGGRO = 5 * TILE
export const GUARD_LEASH = 9 * TILE
/** The same two distances for a unit that hunts. */
export const CHASE_AGGRO = 8 * TILE
export const CHASE_LEASH = 16 * TILE
/** How close a hero must stand to pick an item up. */
export const PICKUP_RANGE = TILE / 2
/** How close a hero must stand to talk to someone. */
export const TALK_RANGE = 2 * TILE
