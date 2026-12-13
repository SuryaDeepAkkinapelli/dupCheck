// A practical shape check (something@domain.tld), not full RFC 5322.
const EMAIL_PATTERN = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/;
const MAX_LENGTH = 254; // longest usable email address

/** Expects an already normalised value. */
export function isValidEmail(value) {
  return typeof value === 'string' && value.length <= MAX_LENGTH && EMAIL_PATTERN.test(value);
}
