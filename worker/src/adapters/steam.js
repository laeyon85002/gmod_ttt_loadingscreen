// Steam Web API adapter: ISteamUser/GetPlayerSummaries. Errors carry no key and no Steam text.

const ENDPOINT = "https://api.steampowered.com/ISteamUser/GetPlayerSummaries/v2/";

export function createSteam({ fetchFn, apiKey, timeoutMs = 2500 }) {
  return {
    /** ids (up to 100) -> raw `players` array; throws on any failure. */
    async getPlayerSummaries(ids) {
      if (!apiKey) throw new Error("steam: no api key");
      const url = `${ENDPOINT}?key=${encodeURIComponent(apiKey)}&steamids=${ids.join(",")}`;
      let res;
      try {
        res = await fetchFn(url, { signal: AbortSignal.timeout(timeoutMs), headers: { accept: "application/json" } });
      } catch {
        throw new Error("steam: request failed");
      }
      if (!res.ok) throw new Error(`steam: status ${res.status}`);
      let body;
      try {
        body = await res.json();
      } catch {
        throw new Error("steam: invalid json");
      }
      const players = body?.response?.players;
      if (!Array.isArray(players)) throw new Error("steam: unexpected answer");
      return players;
    },
  };
}
