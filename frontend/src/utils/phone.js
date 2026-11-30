const INDIAN_MOBILE_REGEX = /^[6-9]\d{9}$/

/**
 * Validate and normalize an Indian mobile number to +91XXXXXXXXXX.
 * Returns { valid: true, normalized, digits } or { valid: false, error }.
 */
export function validateIndianPhone(rawInput) {
  const cleaned = (rawInput || '').trim().replace(/[\s\-().]+/g, '')
  if (!cleaned) {
    return { valid: false, error: 'Please enter your Indian mobile number.' }
  }

  let subscriber = cleaned
  if (cleaned.startsWith('+')) {
    if (!cleaned.startsWith('+91')) {
      return { valid: false, error: 'Only Indian phone numbers (+91) are supported.' }
    }
    subscriber = cleaned.slice(3)
  } else if (cleaned.startsWith('91') && cleaned.length === 12) {
    subscriber = cleaned.slice(2)
  } else if (cleaned.startsWith('0') && cleaned.length === 11) {
    subscriber = cleaned.slice(1)
  }

  if (!INDIAN_MOBILE_REGEX.test(subscriber)) {
    return {
      valid: false,
      error: 'Enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9.',
    }
  }

  return {
    valid: true,
    digits: subscriber,
    normalized: `+91${subscriber}`,
  }
}
