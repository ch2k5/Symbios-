/**
 * Algerian mobile numbers, client side.
 *
 * Mirrors backend/app/phone.py. The server is still the authority; this exists
 * so the field can correct and reject input before a round trip.
 *
 *   07 XX XX XX XX   06 XX XX XX XX   05 XX XX XX XX
 *   +213 7 XX XX XX XX  ·  00213 ...  ·  213 ...
 */

export const INVALID_PHONE =
  'Enter an Algerian mobile number: 05, 06 or 07 followed by 8 digits.'

const NATIONAL = /^0[567]\d{8}$/

/** Strip everything that is not a digit, keeping a leading +. */
function digits(raw: string): string {
  return raw.replace(/[^\d+]/g, '')
}

/** Normalise to `0XXXXXXXXX`, or return null when it cannot be one. */
export function normalizePhone(raw: string): string | null {
  let value = digits(raw ?? '')

  if (value.startsWith('+213')) value = '0' + value.slice(4)
  else if (value.startsWith('00213')) value = '0' + value.slice(5)
  else if (value.startsWith('213') && value.length === 12) value = '0' + value.slice(3)

  value = value.replace(/\+/g, '')

  if (value.length === 9 && '567'.includes(value[0])) value = '0' + value

  return NATIONAL.test(value) ? value : null
}

export function isValidPhone(raw: string): boolean {
  return normalizePhone(raw) !== null
}

/** What the field shows while typing: `07 12 34 56 78`. */
export function formatPhoneInput(raw: string): string {
  const d = digits(raw).replace(/\+/g, '').slice(0, 10)
  return d.replace(/(\d{2})(?=\d)/g, '$1 ').trim()
}

/** Pretty form of an already-normalised number. */
export function formatPhoneDisplay(national: string): string {
  const d = digits(national).replace(/\+/g, '')
  if (d.length !== 10) return national
  return `${d.slice(0, 2)} ${d.slice(2, 4)} ${d.slice(4, 6)} ${d.slice(6, 8)} ${d.slice(8, 10)}`
}

/** Progressive message: silent until the number could plausibly be complete. */
export function phoneError(raw: string): string | null {
  const d = digits(raw).replace(/\+/g, '')
  if (d.length === 0) return 'Enter your phone number.'
  if (isValidPhone(raw)) return null
  if (d.length < 10 && !d.startsWith('213')) {
    const head = d.slice(0, 2)
    if (head.length === 2 && !['05', '06', '07'].includes(head)) {
      return 'Algerian mobile numbers start with 05, 06 or 07.'
    }
    return 'The number is too short.'
  }
  return INVALID_PHONE
}
