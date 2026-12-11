/* Texts of the loading screen, one key per text. Slogan and rules live in config.js (they stay English). */
var LANG = {
  de: {
    page_title: "SuperSport1988 – Ladebildschirm",
    kicker: "Du betrittst",
    meta_mode: "Modus",
    meta_slots: "Plätze",
    meta_server: "Server",
    status_waiting: "Verbindung zum Server wird aufgebaut …",
    welcome_back: "Willkommen zurück, {name}",
    welcome_new: "Willkommen, {name}! Du bist zum ersten Mal hier. Sei nett zu den Melonen.",
    player_fallback: "Spieler",
    played: "{time} gespielt · zuletzt {last}",
    played_only: "{time} gespielt",
    durMinutes: "{n} min",
    durHours: "{n} h",
    today: "heute",
    yesterday: "gestern",
    daysAgo: "vor {n} Tagen",
    spark_left: "Letzte 4 Wochen",
    spark_right: "Spielzeit je Tag",
    team_title: "Team",
    role_founder: "Gründer",
    role_admin: "Admin",
    rule_heading: "Regel {n} von {total}"
  },
  en: {
    page_title: "SuperSport1988 – Loading screen",
    kicker: "Now entering",
    meta_mode: "Mode",
    meta_slots: "Slots",
    meta_server: "Server",
    status_waiting: "Connecting to the server …",
    welcome_back: "Welcome back, {name}",
    welcome_new: "Welcome, {name}! This is your first time here. Be kind to the melons.",
    player_fallback: "Player",
    played: "{time} played · last seen {last}",
    played_only: "{time} played",
    durMinutes: "{n} min",
    durHours: "{n} h",
    today: "today",
    yesterday: "yesterday",
    daysAgo: "{n} days ago",
    spark_left: "Last 4 weeks",
    spark_right: "Playtime per day",
    team_title: "Team",
    role_founder: "Founder",
    role_admin: "Admin",
    rule_heading: "Rule {n} of {total}"
  }
};

if (typeof module !== "undefined" && module.exports) {
  module.exports = LANG;
}
