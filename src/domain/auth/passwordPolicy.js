// The account password policy shared by registration and password change. The
// backend enforces it too, together with a 72 UTF-8 byte maximum.
export function meetsPasswordPolicy(password) {
  return password.length >= 8 && /[A-Z]/.test(password) && /[a-z]/.test(password) && /\d/.test(password);
}
