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
    { de: "Physik-Prop wackelt komisch? Gleich fliegst du.", en: "Physics prop wobbling oddly? You are about to fly." },
    { de: "Der Jackal sucht einen Sidekick. Bewerbungen nimmt er per Kugel entgegen.", en: "The jackal is hiring a sidekick. Applications are accepted by bullet." },
    { de: "Der Hitman hat einen Auftrag. Du hoffst, dass du es nicht bist. Du bist es.", en: "The hitman has a contract. You hope it isn't you. It's you." },
    { de: "Als Innocent weißt du gar nichts. Das hält dich nicht davon ab, alle zu verdächtigen.", en: "As an innocent you know nothing. That has never stopped anyone from accusing everyone." },
    { de: "Der Detektiv besitzt einen DNA-Scanner. Benutzt hat er ihn zuletzt im März.", en: "The detective owns a DNA scanner. He last used it in March." },
    { de: "Zwei Traitor treffen sich im selben Raum. Beide tun so, als hätten sie sich nie gesehen.", en: "Two traitors meet in the same room. Both act like they have never met." },
    { de: "Im Traitor-Chat herrscht echter Teamgeist. Bis einer den falschen Chat erwischt.", en: "Traitor chat is full of real team spirit. Until someone types into the wrong chat." },
    { de: "Der Detektiv ist tot. Ab jetzt ist jeder ein Detektiv.", en: "The detective is dead. Now everyone is a detective." },
    { de: "Der Detektiv ruft: „Alle zu mir!“ Der Traitor sagt danke.", en: "The detective shouts: “Everyone to me!” The traitor says thanks." },
    { de: "RDM ist kein Spielstil. Manche spielen ihn trotzdem sehr konsequent.", en: "RDM is not a playstyle. Some people are still very committed to it." },
    { de: "„Er hat zuerst geschossen“ ist die älteste Ausrede in TTT. Sie stimmt fast nie.", en: "“He shot first” is the oldest excuse in TTT. It is almost never true." },
    { de: "Ein KOS wirkt besser, wenn man den Namen richtig schreibt.", en: "A KOS works better when you spell the name right." },
    { de: "Ein Bodycheck dauert drei Sekunden. Die Diskussion danach dauert drei Minuten.", en: "Searching a body takes three seconds. The argument afterwards takes three minutes." },
    { de: "Die Leiche war Innocent. Das hat der Schütze auch gerade erst erfahren.", en: "The body was innocent. The shooter just found out as well." },
    { de: "Im Voice-Chat schwört jeder, er sei unschuldig. Die Leichen sehen das anders.", en: "On voice chat everyone swears they are innocent. The bodies disagree." },
    { de: "Das C4 liegt perfekt versteckt. Leider steht der Traitor direkt daneben.", en: "The C4 is perfectly hidden. Sadly, the traitor is standing right next to it." },
    { de: "Am C4 ist genau ein Draht der richtige. Die anderen fünf melden sich lautstark.", en: "Exactly one wire on the C4 is the right one. The other five let you know loudly." },
    { de: "In der Vorbereitung schießen alle auf Melonen. Das ist hier Tradition.", en: "During prep time everybody shoots melons. It is a local tradition." },
    { de: "Wer ungefragt „Ich war's nicht“ sagt, war es.", en: "Whoever says “It wasn't me” without being asked did it." },
    { de: "Mit 1000 Karma bist du ein Vorbild. Mit 600 bist du Gesprächsthema.", en: "At 1000 karma you are a role model. At 600 you are a topic of conversation." },
    { de: "Jede Map hat genau eine sichere Ecke. Dort liegt schon eine Leiche.", en: "Every map has exactly one safe corner. There is already a body in it." },
    { de: "Die letzten zwei Überlebenden starren sich an. Einer von beiden blinzelt zuerst.", en: "The last two survivors stare at each other. One of them blinks first." },
    { de: "Die Zeit läuft ab, und die Innocents gewinnen. Den Traitor haben sie nie gefunden.", en: "Time runs out and the innocents win. They never found the traitor." },
    { de: "Der Traitor teleportiert sich in Sicherheit. Er landet direkt vor dem Detektiv.", en: "The traitor teleports to safety. He lands right in front of the detective." },
    { de: "Der Discombobulator ist kein Angriff. Er ist eine Meinungsverschiedenheit mit der Physik.", en: "The discombobulator is not an attack. It is a disagreement with physics." },
    { de: "Wer mit dem Magneto-Stick eine Leiche herumträgt, hat einiges zu erklären.", en: "Carrying a body around with the magneto-stick takes a lot of explaining." },
    { de: "Der Funk meldet: „Ich bin mit Lisa zusammen.“ Lisa ist seit zwei Minuten tot.", en: "The radio says: “I'm with Lisa.” Lisa has been dead for two minutes." },
    { de: "„Verdächtig“ im Schnellchat heißt übersetzt: Ich habe keine Ahnung.", en: "“Suspicious” in quick chat translates to: I have no idea." },
    { de: "Die Leiche hat noch Credits dabei. Der Detektiv nimmt sie mit, als Beweismittel.", en: "The body still has credits on it. The detective takes them. As evidence." },
    { de: "Erst fällt ein Schuss, dann wird es still. Natürlich hat danach keiner etwas gehört.", en: "A shot rings out, then silence. Naturally, nobody heard a thing." },
    { de: "Ein rotes ERROR steht mitten im Raum. Es wirkt trotzdem weniger verdächtig als du.", en: "A big red ERROR is standing in the room. It still looks less suspicious than you." },
    { de: "Das Fass liegt ganz still. Dann berührt es jemand, und es fliegt durch drei Wände.", en: "The barrel sits perfectly still. Then someone touches it and it goes through three walls." },
    { de: "Die Physik in GMod kennt nur zwei Zustände: Ruhe und Erdumlaufbahn.", en: "GMod physics has exactly two states: at rest and in orbit." },
    { de: "Ein Stuhl hat hier schon mehr Leute erledigt als mancher Traitor.", en: "A chair has taken out more people here than some traitors." },
    { de: "Eine Tür im falschen Winkel ist in GMod eine Waffe.", en: "In GMod, a door at the wrong angle is a weapon." },
    { de: "Wenn GMod beim Laden einfriert, denkt es nur nach. Manchmal sehr gründlich.", en: "When GMod freezes while loading, it is only thinking. Sometimes very thoroughly." },
    { de: "Der Workshop lädt 300 Addons herunter. Benutzt werden davon vier.", en: "The workshop downloads 300 addons. Four of them get used." },
    { de: "Wer in der T-Pose steht, ist nicht tot. Er ist nur sehr selbstbewusst.", en: "A player in a T-pose is not dead. He is just very confident." },
    { de: "Die Melone hat die Runde wieder überlebt. Sie ist die eigentliche Siegerin.", en: "The melon survived the round again. It is the real winner." },
    { de: "Deine Ragdoll dreht nach dem Tod noch eine Ehrenrunde. Das Spiel nennt das Physik.", en: "Your ragdoll does a victory lap after you die. The game calls that physics." },
    { de: "Ein Prop klemmt in der Tür. Der Raum ist damit offiziell ein Bunker.", en: "A prop is stuck in the door. The room is now officially a bunker." },
    { de: "Die Source-Engine ist älter als manche Spieler hier. Sie benimmt sich auch so.", en: "The Source engine is older than some players here. It acts like it, too." },
    { de: "Ein Lua-Fehler heißt nur, dass ein Addon eine Meinung hat.", en: "A Lua error just means an addon has an opinion." },
    { de: "Die Konsole ist voller roter Zeilen. Das Spiel läuft trotzdem weiter, aus Prinzip.", en: "The console is full of red lines. The game keeps running out of pure spite." },
    { de: "Jemand steckt halb in der Wand. Das ist kein Glitch, das ist Tarnung.", en: "Someone is stuck halfway into a wall. That's not a glitch. That's camouflage." },
    { de: "Der Ladebalken steht still. Er sammelt nur Kraft für die letzten zwei Prozent.", en: "The loading bar has stopped. It is gathering strength for the last two percent." },
    { de: "Du lädst noch. Die anderen sterben schon ohne dich.", en: "You are still loading. The others have started dying without you." },
    { de: "Beim Laden lernst du Geduld. In der ersten Runde vergisst du sie wieder.", en: "Loading teaches you patience. The first round makes you forget it again." },
    { de: "Die Dateien kommen gleich. Eine nach der anderen, wie Innocents in eine Falle.", en: "The files are on their way. One by one, like innocents walking into a trap." },
    { de: "Vielleicht ist die Runde vorbei, bevor du fertig bist. Als Zuschauer erschießt dich wenigstens keiner.", en: "The round might be over before you finish loading. At least nobody shoots spectators." },
    { de: "Diese Musik spielt nur, bis du drin bist. Danach hörst du vor allem Schüsse.", en: "This music only plays until you are in. After that it is mostly gunfire." },
    { de: "Die Ladezeit eignet sich gut zum Dehnen. Beim ersten Piepen verkrampfst du ohnehin.", en: "Loading is a great time to stretch. You will tense up at the first beep anyway." },
    { de: "Wer diesen Text liest, hat mehr gelesen als die meisten Detektive in ihrer Karriere.", en: "Reading this means you have read more than most detectives in their whole career." },
    { de: "Der Server wartet auf dich. Die Traitor auch.", en: "The server is waiting for you. So are the traitors." },
    { de: "Gleich bist du drin. Ob du lange lebst, steht auf einem anderen Blatt.", en: "You are almost in. Whether you will live long is another story." },
    { de: "Noch ein paar Sekunden. Dann darfst du wieder allen misstrauen.", en: "Just a few more seconds. Then you can go back to distrusting everyone." },
    { de: "Der Admin hat gesagt, es dauert nicht lange. Das sagt der Admin immer.", en: "The admin said this won't take long. The admin always says that." },
    { de: "Der Admin sieht alles. Nur den eigenen Teamkill hat er übersehen.", en: "The admin sees everything. Except his own teamkill." },
    { de: "Der Admin ist nicht allmächtig. Er hat nur einen Knopf für Slay.", en: "The admin is not almighty. He just has a slay button." },
    { de: "Der Bodyguard beschützt seinen Schützling mit dem Leben. Meistens mit seinem eigenen.", en: "The bodyguard protects his client with his life. Usually his own." },
    { de: "Der Bodyguard weicht seinem Schützling nicht von der Seite. Man könnte ihn auch Stalker nennen.", en: "The bodyguard never leaves his client's side. You could also call him a stalker." },
    { de: "Der Bodyguard hätte die Kugel abgefangen. Er stand nur gerade auf der falschen Seite.", en: "The bodyguard would have taken the bullet. He was just standing on the wrong side." },
    { de: "Der Sidekick wurde nie gefragt. Er wurde angeschossen und eingestellt.", en: "The sidekick was never asked. He was shot and hired." },
    { de: "Der Jackal und sein Sidekick sind ein starkes Team. Leider spielen alle anderen gegen sie.", en: "The jackal and his sidekick make a great team. Sadly, everyone else is playing against them." },
    { de: "Der Hitman bekommt Geld für sein Ziel. Alle anderen erledigt er umsonst.", en: "The hitman gets paid for his target. Everyone else he does for free." },
    { de: "Der Hitman erledigt sein Ziel lautlos. Danach erledigt er versehentlich drei weitere.", en: "The hitman takes out his target silently. Then he accidentally takes out three more." },
    { de: "Der Traitor hat seine Credits für etwas Großes gespart. Am Ende kauft er doch wieder Körperpanzer.", en: "The traitor saved his credits for something big. In the end he buys body armor again." },
    { de: "Der Detektiv trägt einen Hut. So finden ihn die Traitor auch von Weitem.", en: "The detective wears a hat. That way the traitors can spot him from far away." },
    { de: "Der Innocent hat die Leiche gefunden. Jetzt ist er der Hauptverdächtige.", en: "The innocent found the body. Now he is the prime suspect." },
    { de: "Der Innocent folgt dem Detektiv überallhin. Der Traitor tut das auch.", en: "The innocent follows the detective everywhere. So does the traitor." }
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
