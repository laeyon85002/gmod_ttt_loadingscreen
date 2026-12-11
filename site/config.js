/* Settings of the loading screen. No secrets here: this file is public. */
var CONFIG = {
  // Placeholder until the worker is deployed.
  serviceUrl: "https://loadingscreen.example.workers.dev",
  serverName: "SuperSport1988",
  slogan: "Mislead, confuse, survive - or plainly spectacularly fail at the attempt.",
  rules: [
    "Melons are delicious.",
    "Why is he dancing?",
    "Elevators, stairs and doorbusters.",
    "Wtf happened to..?",
    "Omg, what are you doing Micha..?"
  ],
  // ULX group -> role key (lang key is role_<key>); the order is the order on the page.
  staffGroups: { superadmin: "founder", admin: "admin" },
  gamemodeNames: { terrortown: "TTT2" },
  backgrounds: ["img/bg/bg01.jpg", "img/bg/bg02.jpg", "img/bg/bg03.jpg"],
  logo: "img/logo.jpg",
  backgroundMs: 8000,
  fadeMs: 1500,
  ruleMs: 3500,
  requestTimeoutMs: 3000
};

if (typeof module !== "undefined" && module.exports) {
  module.exports = CONFIG;
}
