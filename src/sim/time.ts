/** Time scales. Sim time is a JS timestamp (ms, UTC); ΔT (TT − UTC, about 70 s) is below what the scene can show. */
export const DAY_MS = 86_400_000;
export const J2000_MS = Date.UTC(2000, 0, 1, 12, 0, 0);

/** Days since J2000.0. */
export const daysJ2000 = (ms: number) => (ms - J2000_MS) / DAY_MS;
/** Julian centuries since J2000.0. */
export const centJ2000 = (ms: number) => daysJ2000(ms) / 36525;
