// How bad it could get, from the mildest to the worst. Saved reports use these words, so never change one. What people
// read is under "Risk" in messages/.
export const risks = ["low", "medium", "high"] as const;
export type Risk = (typeof risks)[number];

// The answers that aren't for Uhoh. Nobody can send anything after them, and widget/Stop.tsx says where to turn instead.
// "happened" is for what is no longer only a risk.
export const stops = ["high", "happened"] as const;
export type Stop = (typeof stops)[number];
