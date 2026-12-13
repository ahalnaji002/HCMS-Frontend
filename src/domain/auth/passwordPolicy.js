// The account password policy shared by registration and password change. The
// backend enforces it too.
export function meetsPasswordPolicy(password) {
  return password.length >= 8 && /[A-Z]/.test(password) && /[a-z]/.test(password) && /\d/.test(password);
}

// The backend rejects longer passwords; the limit counts UTF-8 bytes.
export function exceedsPasswordByteLimit(password) {
  return new TextEncoder().encode(password).length > 72;
}
