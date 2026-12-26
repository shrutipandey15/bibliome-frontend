const COMMON = ["gmail.com", "yahoo.com", "hotmail.com", "outlook.com", "icloud.com"];
// Real providers a letter or two away from those.
const REAL = ["ymail.com", "mail.com", "email.com", "gmx.com", "rocketmail.com"];

function distance(a, b) {
  let row = [...Array(b.length + 1).keys()];
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] !== b[j - 1]));
    }
    row = next;
  }
  return row[b.length];
}

/** "a@gmial.com" → "a@gmail.com", or null. Only ever a suggestion. We send no
 *  confirmation email, so a mistyped address is found out at the first forgotten
 *  password, when there is no longer a way back in. */
export function emailTypo(email) {
  const [name, domain, extra] = email.trim().toLowerCase().split("@");
  if (!name || !domain || extra !== undefined || COMMON.includes(domain) || REAL.includes(domain)) return null;
  const near = COMMON.find((c) => distance(domain, c) <= 2);
  return near ? `${name}@${near}` : null;
}
