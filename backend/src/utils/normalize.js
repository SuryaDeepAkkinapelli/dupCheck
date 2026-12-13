/**
 * Project matching rule: trim whitespace and lowercase the whole address.
 * Dots and "+tags" are kept, so a.b@x.com and ab@x.com are different entries.
 */
export function normalizeEmail(value) {
  if (typeof value !== 'string') throw new TypeError('Email must be a string');
  return value.trim().toLowerCase();
}
