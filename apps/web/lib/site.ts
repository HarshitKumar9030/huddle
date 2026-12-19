/**
 * Deployment identity. Huddle is a general product; the organisation running a campus is configuration.
 * The bundled demo campus is Zenith School of AI, so that is the default.
 */
export const site = {
  org: process.env.NEXT_PUBLIC_HUDDLE_ORG_NAME?.trim() || 'Zenith School of AI',
  product: 'Huddle',
} as const
