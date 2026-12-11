// Ingest token check. Both values are hashed (SHA-256, passed in as a port) and the
// digests compared with an XOR loop, so the time taken does not depend on where they differ.

/**
 * presented: token from the request or null; expected: configured token;
 * sha256: async (string) => Uint8Array.
 */
export async function tokenMatches(presented, expected, sha256) {
  if (typeof expected !== "string" || expected === "" || typeof presented !== "string") return false;
  const [a, b] = await Promise.all([sha256(presented), sha256(expected)]);
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}
