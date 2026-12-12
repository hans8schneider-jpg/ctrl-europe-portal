export const LOGIN_EMAIL_DOMAIN = 'users.ctrl.invalid'

export function normalizeUsername(value) {
  return String(value || '').trim().toLowerCase()
}

export function isValidUsername(username) {
  return /^[a-z0-9]+(?:\.[a-z0-9]+)+$/.test(username)
}

export function loginEmailForUsername(username) {
  return `${username}@${LOGIN_EMAIL_DOMAIN}`
}
