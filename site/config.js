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
  // Sources: img/bg/SOURCES.md. The first entry is also the CSS start image (style.css .bg-a).
  backgrounds: [
    "img/bg/gmod-collection.jpg", "img/bg/gmod-common.jpg", "img/bg/gmod-conclusion.jpg",
    "img/bg/gmod-forest.jpg", "img/bg/gmod-hope.jpg", "img/bg/gmod-lightning.jpg",
    "img/bg/gmod-nicebacks.jpg", "img/bg/gmod-singleback.jpg", "img/bg/manypoliceofficers.jpg",
    "img/bg/operatorghettoblaster.jpg", "img/bg/wallpapercave-05.jpg", "img/bg/wallpapercave-11.jpg",
    "img/bg/wallpapercave-13.jpg", "img/bg/wallpapercave-14.jpg", "img/bg/wallpapercave-18.jpg",
    "img/bg/wallpapercave-22.jpg", "img/bg/wallpapercave-23.jpg", "img/bg/wallpapercave-25.jpg",
    "img/bg/wallpapercave-27.jpg", "img/bg/wallpapercave-28.jpg", "img/bg/wallpapercave-29.jpg",
    "img/bg/wallpapercave-33.jpg", "img/bg/wallpapercave-39.jpg"
  ],
  logo: "img/logo.jpg",
  backgroundMs: 8000,
  fadeMs: 1500,
  ruleMs: 3500,
  requestTimeoutMs: 3000
};

if (typeof module !== "undefined" && module.exports) {
  module.exports = CONFIG;
}
