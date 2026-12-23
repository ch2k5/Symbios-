/**
 * Qatra visual language.
 *
 * Brand: foreground #0D0E11, background #FFD600, Roboto / Noto Sans Arabic.
 *
 * The one rule that shapes everything else: yellow is PAINT, not page, and
 * never text. A whole screen of #FFD600 leaves nothing to mark the thing worth
 * tapping, and no way to show depth. So the page is a quiet grey, content sits
 * on white plates, and the yellow is spent in three places only — the band
 * behind the title, the main action, and how full something is.
 *
 * Meaning colours are always paired with a word and an icon. Colour alone
 * never carries information: a van cab in daylight is the worst place to tell
 * one hue from another.
 */

export const colors = {
  // Brand
  foreground: '#0D0E11',
  background: '#FFD600',

  // Ink
  ink: '#0D0E11',
  inkMuted: '#5A5A62',
  inkFaint: '#8A8A93',

  // Paint
  paint: '#FFD600',
  paintPressed: '#EFC700',
  paintWash: '#FFF4BF',

  // Surfaces
  page: '#F2F2F3',
  plate: '#FFFFFF',
  raised: '#E4E4E7',
  hairline: '#DCDCE0',
  control: '#9A9AA2',

  // On ink
  onInk: '#FFFFFF',
  onInkMuted: '#B6B6BC',

  // Meaning
  urgent: '#B3261E',
  urgentWash: '#FDECEA',
  wait: '#8A4600',
  waitWash: '#FFF3E0',
  done: '#1D6A3A',
  doneWash: '#E4F3E8',

} as const

export const font = {
  regular: 'Roboto_400Regular',
  medium: 'Roboto_500Medium',
  bold: 'Roboto_700Bold',
} as const

/**
 * Litres and distances are the product, so the figure is the hero: it is read
 * at a glance and from further away than anything else on the screen.
 */
export const type = {
  hero: { fontFamily: font.bold, fontSize: 44, lineHeight: 46, letterSpacing: -1.2 },
  figure: { fontFamily: font.bold, fontSize: 28, lineHeight: 32, letterSpacing: -0.5 },
  title: { fontFamily: font.bold, fontSize: 24, lineHeight: 29, letterSpacing: -0.4 },
  section: { fontFamily: font.medium, fontSize: 18, lineHeight: 24, letterSpacing: -0.2 },
  body: { fontFamily: font.regular, fontSize: 16, lineHeight: 24 },
  bodyStrong: { fontFamily: font.medium, fontSize: 16, lineHeight: 24 },
  label: { fontFamily: font.medium, fontSize: 14, lineHeight: 19 },
  small: { fontFamily: font.regular, fontSize: 14, lineHeight: 19 },
  tiny: { fontFamily: font.medium, fontSize: 12, lineHeight: 16 },
  code: { fontFamily: font.bold, fontSize: 30, lineHeight: 36, letterSpacing: 8 },
} as const

export const space = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
} as const

/** Nested curves: a plate is rounder than the control inside it. */
export const radius = {
  sm: 8,
  md: 14,
  lg: 22,
  xl: 26,
  pill: 999,
} as const

/** One resting elevation, used on plates only. Nothing else casts a shadow. */
export const elevation = {
  shadowColor: '#0D0E11',
  shadowOpacity: 0.08,
  shadowRadius: 18,
  shadowOffset: { width: 0, height: 6 },
  elevation: 2,
} as const

/** Minimum touch target. A phone used with oily hands needs a big one. */
export const HIT = 52

/** Height of the tab dock, excluding the safe-area inset below it. */
export const DOCK = 64
