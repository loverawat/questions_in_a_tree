export const AUTH_COOKIE = "qit_auth";

async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

// The cookie stores a hash of the passcode rather than the passcode itself,
// so it isn't sent back and forth in plain text on every request.
export async function expectedToken(): Promise<string | null> {
  const passcode = process.env.APP_PASSCODE;
  if (!passcode) return null;
  return sha256Hex(passcode);
}

export async function isAuthorized(token: string | undefined): Promise<boolean> {
  if (!token) return false;
  const expected = await expectedToken();
  return expected !== null && token === expected;
}

export async function checkPasscode(input: string): Promise<boolean> {
  const passcode = process.env.APP_PASSCODE;
  return Boolean(passcode) && input === passcode;
}
