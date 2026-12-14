/* Settings of the loading screen. No secrets here: this file is public. */
var CONFIG = {
  // Placeholder until the worker is deployed.
  serviceUrl: "https://ls.klabz.de",
  serverName: "SuperSport1988",
  // One saying at a time in random order. The first five are Leon's old ones: word for word, same in both languages.
  sayings: [
    { de: "Melons are delicious.", en: "Melons are delicious." },
    { de: "Why is he dancing?", en: "Why is he dancing?" },
    { de: "Elevators, stairs and doorbusters.", en: "Elevators, stairs and doorbusters." },
    { de: "Wtf happened to..?", en: "Wtf happened to..?" },
    { de: "Omg, what are you doing Micha..?", en: "Omg, what are you doing Micha..?" },
    { de: "GMod lädt gerade ein paar Gigabyte. Genug Zeit für ein Alibi.", en: "GMod is loading a few gigabytes. Plenty of time for an alibi." },
    { de: "KOS auf den mit der Brechstange? Das sind alle.", en: "KOS on the guy with the crowbar? That's everyone." },
    { de: "Wer im Chat „bin inno“ schreibt, hat schon zu viel erklärt.", en: "Typing “I'm inno” in chat is already explaining too much." },
    { de: "Ein lila-schwarzes Schachbrett ist keine Map-Kunst. Da fehlt ein Addon.", en: "A purple and black checkerboard is not map art. You are missing an addon." },
    { de: "Der Detektiv hat einen Hut. Die Autorität kommt nicht automatisch mit.", en: "The detective has a hat. The authority is sold separately." },
    { de: "Die Leiche liegt seit drei Minuten im Flur. Niemand identifiziert sie. Typisch.", en: "The body has been in the hallway for three minutes. Nobody identifies it. Typical." },
    { de: "Traitor-Tipp: Einfach ganz normal hinter allen herlaufen. Ganz. Normal.", en: "Traitor tip: Just walk behind everyone, completely normal. Completely. Normal." },
    { de: "Wer am lautesten „Traitor!“ schreit, war's. Meistens.", en: "Whoever yells “Traitor!” the loudest did it. Usually." },
    { de: "Der Health Station trauen? Ja. Dem, der sie hingestellt hat? Eher nicht.", en: "Trust the health station? Sure. The guy who placed it? Not so much." },
    { de: "Prop-Surfing ist kein Beweis. Aber ein Talent.", en: "Prop surfing is no proof. But it is a talent." },
    { de: "Teamkill aus Versehen? Dein Karma hat ein sehr gutes Gedächtnis.", en: "Teamkill by accident? Your karma has a very good memory." },
    { de: "C4 piept schneller. Dein Puls auch.", en: "The C4 beeps faster. So does your pulse." },
    { de: "In TTT gibt es keine Zufälle. Nur schlechte Ausreden.", en: "There are no accidents in TTT. Only bad excuses." },
    { de: "Physik-Prop wackelt komisch? Gleich fliegst du.", en: "Physics prop wobbling oddly? You are about to fly." }
  ],
  // Conversions of the total playtime (texts: lang.js, fact_<key>). Exactly one of minutes, kmPerHour, perMinute per entry;
  // "share" marks Apollo: below its minutes a share in percent, from there trips to the moon (fact_apollo_moon).
  playtimeFacts: [
    { key: "lotr", minutes: 686 },
    { key: "snail", kmPerHour: 0.048 },
    { key: "titanic", minutes: 194 },
    { key: "football", minutes: 90 },
    { key: "flight", minutes: 510 },
    { key: "egg", minutes: 7 },
    { key: "pizza", minutes: 15 },
    { key: "bohemian", minutes: 5.9167 },
    { key: "heart", perMinute: 70 },
    { key: "apollo", minutes: 4560, share: true }
  ],
  // Walked distance as a route (texts: lang.js, route_<key>); ascending lengths in metres.
  routes: [
    { key: "pitch", meters: 105 },
    { key: "marathon", meters: 42195 },
    { key: "hamburg_bremen", meters: 120000 },
    { key: "berlin_hamburg", meters: 290000 },
    { key: "cologne_munich", meters: 575000 },
    { key: "rhine", meters: 1233000 },
    { key: "berlin_rome", meters: 1500000 },
    { key: "earth", meters: 40075000 }
  ],
  // Weapon class -> name on the page (before the name the server reports). Checked against the reported table after the deploy.
  weaponNames: {
    weapon_zm_improvised: { de: "Brechstange", en: "Crowbar" },
    weapon_zm_carry: { de: "Magneto-Stick", en: "Magneto-stick" },
    weapon_zm_pistol: { de: "Pistole", en: "Pistol" },
    weapon_zm_revolver: { de: "Deagle", en: "Deagle" },
    weapon_ttt_glock: { de: "Glock", en: "Glock" },
    weapon_ttt_m16: { de: "M16", en: "M16" },
    weapon_zm_mac10: { de: "MAC10", en: "MAC10" },
    weapon_zm_shotgun: { de: "Schrotflinte", en: "Shotgun" },
    weapon_zm_rifle: { de: "Gewehr", en: "Rifle" },
    weapon_zm_sledge: { de: "H.U.G.E-249", en: "H.U.G.E-249" },
    weapon_ttt_knife: { de: "Messer", en: "Knife" },
    weapon_ttt_c4: { de: "C4", en: "C4" },
    weapon_ttt_flaregun: { de: "Leuchtpistole", en: "Flare gun" },
    weapon_ttt_confgrenade: { de: "Discombobulator", en: "Discombobulator" },
    weapon_ttt_smokegrenade: { de: "Rauchgranate", en: "Smoke grenade" },
    weapon_zm_molotov: { de: "Brandgranate", en: "Incendiary grenade" },
    weapon_ttt_push: { de: "Newton-Werfer", en: "Newton launcher" },
    weapon_ttt_stungun: { de: "UMP-Prototyp", en: "UMP prototype" },
    weapon_ttt_sipistol: { de: "Schallpistole", en: "Silenced pistol" },
    weapon_ttt_phammer: { de: "Poltergeist", en: "Poltergeist" }
  },
  // Base roles of TTT2: first in their group on the roles tile (spec 005), in this order.
  roleBase: ["innocent", "detective", "traitor"],
  // Sources: img/bg/SOURCES.md. Entry: a path, or { src, x, zoom } to keep the motif left of the tile column on the right:
  // x = horizontal position in percent (0 left edge, 100 right edge), zoom = enlargement 1 to 1.35 around that point.
  // The first entry is also the CSS start image (style.css .bg-a, same x and zoom).
  backgrounds: [
    { src: "img/bg/gmod-collection.jpg", x: 100, zoom: 1.35 },
    { src: "img/bg/gmod-conclusion.jpg", x: 25 },
    "img/bg/gmod-forest.jpg",
    "img/bg/gmod-hope.jpg",
    { src: "img/bg/gmod-lightning.jpg", x: 95, zoom: 1.2 },
    { src: "img/bg/gmod-nicebacks.jpg", x: 95, zoom: 1.1 },
    "img/bg/gmod-singleback.jpg",
    "img/bg/manypoliceofficers.jpg",
    { src: "img/bg/operatorghettoblaster.jpg", x: 95, zoom: 1.1 },
    { src: "img/bg/wallpapercave-05.jpg", x: 100, zoom: 1.35 },
    { src: "img/bg/wallpapercave-11.jpg", x: 95, zoom: 1.1 },
    { src: "img/bg/wallpapercave-13.jpg", x: 100, zoom: 1.35 },
    { src: "img/bg/wallpapercave-14.jpg", x: 100, zoom: 1.35 },
    { src: "img/bg/wallpapercave-18.jpg", x: 100, zoom: 1.35 },
    { src: "img/bg/wallpapercave-22.jpg", x: 100, zoom: 1.2 },
    { src: "img/bg/wallpapercave-23.jpg", x: 100, zoom: 1.35 },
    { src: "img/bg/wallpapercave-25.jpg", x: 95, zoom: 1.1 },
    { src: "img/bg/wallpapercave-27.jpg", x: 100, zoom: 1.35 },
    { src: "img/bg/wallpapercave-28.jpg", x: 100, zoom: 1.2 },
    { src: "img/bg/wallpapercave-29.jpg", x: 100, zoom: 1.35 },
    { src: "img/bg/wallpapercave-33.jpg", x: 100, zoom: 1.2 },
    { src: "img/bg/wallpapercave-39.jpg", x: 95, zoom: 1.1 }
  ],
  logo: "img/logo.jpg",
  backgroundMs: 8000,
  fadeMs: 1500,
  sayingMs: 6000,
  factMs: 7000,
  fadeTextMs: 400,
  // At most this many places in the online list (four rows of five).
  onlineMax: 20,
  requestTimeoutMs: 3000,
  // Pranks (specs 004 and 006): players on this list (SteamID64 strings) get a music button and a volume slider that
  // are not what they seem, and they can not switch the music off. Everybody else gets one of three real sliders.
  // minGain: lowest share of the damped GMod volume for them; the pill runs away without end (when the mouse is
  // fleeNear px close it jumps at least twice that far, fleeEdge px margin to the window, it returns after
  // fleeReturnMs); muteMs: the expiring mute.
  troll: {
    steamIds: [
      "76561198142177237" // Eclipse (STEAM_0:1:90955754)
    ],
    minGain: 0.4,
    fleeNear: 80,
    fleeEdge: 16,
    fleeReturnMs: 4000,
    muteMs: 2000
  },
  // Mini scene on the loading bar (spec 008). Times in ms, positions in percent of the bar width: idleMs = standstill until
  // somebody looks around, walkMs = how long the walk lasts after a change, punchAt = real progress of the punch line
  // (the real bar never reaches 100, in the game it stops at 93), gapMax/gapMin = gap between the figures at 0 and 100 %.
  scene: {
    idleMs: 3000,
    walkMs: 700,
    punchAt: 90,
    gapMax: 12,
    gapMin: 3
  },
  // Bar events (spec 008): chance per load = min(max, base + step * n), n = loads since the last event.
  // says: how many sayings each event has (lang.js, event_<name>_says); restzeit: the number of parts of each sequence.
  events: {
    base: 0.1,
    step: 0.15,
    max: 0.9,
    storageKey: "loadingscreen.events",
    says: {
      rueckwaerts: 4,
      rueckschlag: 4,
      falschesende: 4,
      ueberlauf: 4,
      restzeit: [4, 3, 4, 3],
      schnitt: 4,
      stolpern: 4
    }
  },
  // Waiting music: damping times the GMod music volume, fadeMs for switching on and off. Credits: audio/CREDITS.md.
  music: {
    damping: 0.3,
    fadeMs: 500,
    storageKey: "loadingscreen.music",
    // The volume slider (0..1, standard 1), saved like the on/off choice.
    volumeKey: "loadingscreen.volume",
    tracks: [
      { file: "audio/bossa-nova.ogg", title: "Bossa Nova", artist: "Joth", license: "CC0" },
      { file: "audio/two-left-socks.ogg", title: "Two Left Socks", artist: "congusbongus", license: "CC0" },
      { file: "audio/sleepy.ogg", title: "Sleepy", artist: "congusbongus", license: "CC BY 4.0" },
      { file: "audio/local-forecast-elevator.ogg", title: "Local Forecast – Elevator", artist: "Kevin MacLeod", license: "CC BY 4.0" },
      { file: "audio/lobby-time.ogg", title: "Lobby Time", artist: "Kevin MacLeod", license: "CC BY 4.0" },
      { file: "audio/monkeys-spinning-monkeys.ogg", title: "Monkeys Spinning Monkeys", artist: "Kevin MacLeod", license: "CC BY 4.0" },
      { file: "audio/fluffing-a-duck.ogg", title: "Fluffing a Duck", artist: "Kevin MacLeod", license: "CC BY 4.0" },
      { file: "audio/sneaky-snitch.ogg", title: "Sneaky Snitch", artist: "Kevin MacLeod", license: "CC BY 4.0" },
      { file: "audio/pixel-peeker-polka.ogg", title: "Pixel Peeker Polka (faster)", artist: "Kevin MacLeod", license: "CC BY 4.0" },
      { file: "audio/samba-isobel.ogg", title: "Samba Isobel", artist: "Kevin MacLeod", license: "CC BY 4.0" },
      { file: "audio/jaunty-gumption.ogg", title: "Jaunty Gumption", artist: "Kevin MacLeod", license: "CC BY 4.0" },
      { file: "audio/carefree.ogg", title: "Carefree", artist: "Kevin MacLeod", license: "CC BY 4.0" }
    ]
  }
};

if (typeof module !== "undefined" && module.exports) {
  module.exports = CONFIG;
}
