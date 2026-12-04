// Colours and type for the promo, taken from Mergelane's own design system: the Porcelain theme's
// dark seeds (app/src/shared/themes.ts), the icon's blue (design-system/mergelane/redesign/brand), and
// the app's bundled fonts. Nothing here is new branding.

export const COLOR = {
  /** Porcelain dark: the desk behind the window, and the window's ground. */
  desk: '#070B0E',
  window: '#151D22',
  ink: '#E8EEF2',
  ink2: 'rgba(232, 238, 242, 0.72)',
  ink3: 'rgba(232, 238, 242, 0.5)',
  line: 'rgba(232, 238, 242, 0.12)',
  /** The app icon's blue. */
  brand: '#1A8CFF',
  /** Porcelain dark's accent. */
  accent: '#86A8FF',
  wifi: '#C98CF0',
  usb: '#8CC43A',
  ethernet: '#2EC2B2',
  danger: '#FF7A7A',
  laneMark: 'rgba(232, 240, 245, 0.78)'
} as const

export const NETWORK_COLORS = [COLOR.wifi, COLOR.usb, COLOR.ethernet] as const

export const FONT = {
  sans: 'Archivo, system-ui, sans-serif',
  mono: '"Fragment Mono", ui-monospace, monospace'
} as const

/** Display type: tight tracking that grows tighter with size (Apple's size-specific tracking). */
export function tracking(px: number): string {
  if (px >= 120) return '-0.035em'
  if (px >= 64) return '-0.028em'
  if (px >= 32) return '-0.018em'
  return '-0.005em'
}

/** Line height that tightens as type grows. */
export function leading(px: number): number {
  if (px >= 120) return 0.98
  if (px >= 64) return 1.04
  if (px >= 32) return 1.15
  return 1.4
}
