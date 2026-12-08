/**
 * Central, configurable policy for job suitability classification and readiness gating.
 * Keeping thresholds here avoids scattering magic percentages across services and UI.
 *
 * Note: These cut-offs are initial product policy defaults (not empirically calibrated
 * against historical hiring or interview-callback outcomes).
 */
export const JOB_MATCH_THRESHOLDS = {
  /** Minimum deterministic skill match score (0-100) for a Strong Match. */
  strongMatchMinScore: Number(process.env.JOB_STRONG_MATCH_MIN_SCORE) || 70,
  /** Minimum fraction (0-1) of required skills that must be evidenced for a Strong Match. */
  strongMatchMinRequiredCoverage: 0.6,
  /** Minimum deterministic skill match score (0-100) for a Potential Match. */
  potentialMatchMinScore: Number(process.env.JOB_POTENTIAL_MATCH_MIN_SCORE) || 45,
  /** Minimum deterministic skill match score (0-100) for a Stretch Opportunity. */
  stretchMinScore: Number(process.env.JOB_STRETCH_MIN_SCORE) || 20,
  /** Readiness score threshold highlighted for active job applications. */
  readinessGatePercent: Number(process.env.JOB_READINESS_GATE_PERCENT) || 70,
} as const;
