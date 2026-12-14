-- Pure rules of the loadingscreen report: no GMod calls, no globals, no I/O, no clock.
-- GMod loads it with include() (LuaJIT, Lua 5.1); the tests load it in wasmoon (Lua 5.4), so only
-- the common subset is used: no goto, no bit operators, no integer division, no table.unpack,
-- no utf8 library. GMod constants such as DMG_CLUB arrive as arguments.
-- Limits: specs/002-bilanz-online/plan.md, "Gemeinsame Grenzen" (the service rejects every violation
-- with 400, so the addon keeps them before sending).
local M = {}

local LIMITS = {
	counter = 1000, -- each of the six counters per player and report
	distance = 100000, -- meters per player
	hits = 10000, -- hits per player and weapon class
	weaponHits = 8, -- weapon classes per player and report
	statsPerPart = 16, -- players per extras report
	mapMinutes = 16, -- maps per extras report
	minutesPerMap = 10000,
	weapons = 128, -- weapon names per report
	online = 64,
	maps = 256,
	playerBuffer = 60, -- minutes per player kept while reports fail
	tries = 3, -- failed attempts before extras are dropped
	bodyBytes = 131072, -- 128 KB
	className = 64,
	mapName = 64,
	weaponName = 48,
	displayName = 64,
	stepUnits = 600, -- longest accepted step per second (11.4 m)
	stepHeight = 64,
	roles = 64, -- Spec 005: roles per report
	roleName = 32,
	roleTeam = 32,
	roleLabel = 32, -- display name de or en
	mode = 16 -- game mode name
}

M.LIMITS = LIMITS

M.COUNT_FIELDS = {"firstDeaths", "deathsFall", "deathsDrown", "deathsBlast", "deathsCrowbar", "teamkills"}

local COUNT_FIELDS = M.COUNT_FIELDS
local COUNT_SET = {}

for _, field in ipairs(COUNT_FIELDS) do
	COUNT_SET[field] = true
end

local CROWBAR = "weapon_zm_improvised"
local UNIT_METERS = 0.01905 -- one Hammer unit is 1.905 cm

---------------------------------------------------------------------------------------------------
-- Damage rules

-- Bit test without bit operators: the DMG_ constants are powers of two.
local function hasFlag(mask, flag)
	if type(mask) ~= "number" or type(flag) ~= "number" or flag <= 0 then return false end

	return math.floor(mask / flag) % 2 == 1
end

M.hasFlag = hasFlag

local function isBlast(mask, flags)
	return hasFlag(mask, flags.BLAST) or hasFlag(mask, flags.BLAST_SURFACE)
end

-- Kind of death in the order crowbar, blast, fall, drown; nil for everything else.
-- A fall after a push stays a fall, whoever is entered as attacker or inflictor.
function M.deathKind(mask, weaponClass, flags)
	if hasFlag(mask, flags.CLUB) and weaponClass == CROWBAR then return "crowbar" end
	if isBlast(mask, flags) then return "blast" end
	if hasFlag(mask, flags.FALL) then return "fall" end
	if hasFlag(mask, flags.DROWN) then return "drown" end

	return nil
end

-- Weapon class a hit on another human counts for, or nil.
function M.hitWeapon(mask, inflictorClass, inflictorIsWeapon, activeClass, inflictorIsAttacker, flags)
	-- Fall, burn, crush and drown damage never count, whatever the inflictor says.
	if hasFlag(mask, flags.FALL) or hasFlag(mask, flags.BURN) or hasFlag(mask, flags.CRUSH) or hasFlag(mask, flags.DROWN) then return nil end

	if inflictorIsWeapon then
		if M.validClass(inflictorClass) then return inflictorClass end

		return nil
	end

	-- Explosions only count when the inflictor itself is a weapon.
	local melee = hasFlag(mask, flags.BULLET) or hasFlag(mask, flags.CLUB) or hasFlag(mask, flags.SLASH)

	if inflictorIsAttacker and melee and not isBlast(mask, flags) and M.validClass(activeClass) then return activeClass end

	return nil
end

-- Meters walked between two samples, or nil when the step does not count.
-- A sample is {x, y, z, ground}.
function M.acceptStep(prev, cur)
	if type(prev) ~= "table" or type(cur) ~= "table" then return nil end
	if not (prev.ground and cur.ground) then return nil end

	if type(prev.x) ~= "number" or type(prev.y) ~= "number" or type(prev.z) ~= "number" then return nil end
	if type(cur.x) ~= "number" or type(cur.y) ~= "number" or type(cur.z) ~= "number" then return nil end

	local dx, dy = cur.x - prev.x, cur.y - prev.y
	local units = math.sqrt(dx * dx + dy * dy)
	if units > LIMITS.stepUnits then return nil end

	-- Stairs and ramps count: the climb may be as long as the way walked (1:1) or at most 64 units.
	-- A big jump in height with little way walked is a teleport.
	local rise = math.abs(cur.z - prev.z)
	if rise > LIMITS.stepHeight and rise > units then return nil end

	return units * UNIT_METERS
end

---------------------------------------------------------------------------------------------------
-- Patterns, UTF-8 and names

function M.validSteamId(s)
	return type(s) == "string" and #s == 17 and string.sub(s, 1, 7) == "7656119" and not string.find(s, "%D")
end

-- The first real Steam account. Smaller IDs match the pattern but no account has them.
local FIRST_ACCOUNT_ID = "76561197960265728"

-- True for an ID below the first real account: a made-up bot ID of the test switch.
function M.isBotId(s)
	return M.validSteamId(s) and s < FIRST_ACCOUNT_ID
end

-- May this ID enter the state and a report? Bot IDs only when the state allows bots (countBots);
-- they never reach the service otherwise, not even from an old pending file (code review C1).
function M.acceptId(state, id)
	return M.validSteamId(id) and (state.allowBots == true or not M.isBotId(id))
end

-- The ID a player counts under, or nil when he does not count. Humans count by their SteamID64.
-- Bots count only in test runs (config.json countBots) and then under a made-up ID below the first
-- real account: 765611900000 and the entity index with five digits. Built by concatenation, no
-- 32-bit "long" in the way of string.format.
function M.playerId(steamId64, isBot, index, countBots)
	if not isBot then
		if M.validSteamId(steamId64) then return steamId64 end

		return nil
	end

	if countBots == true and type(index) == "number" and index >= 1 and index <= 99999 then
		return "765611900000" .. string.format("%05d", math.floor(index))
	end

	return nil
end

function M.validClass(s)
	return type(s) == "string" and #s >= 1 and #s <= LIMITS.className and not string.find(s, "[^A-Za-z0-9_]")
end

function M.validMap(s)
	return type(s) == "string" and #s >= 1 and #s <= LIMITS.mapName and not string.find(s, "[^A-Za-z0-9_.%-]")
end

-- The map name as stored and sent: valid and lower case, or nil.
function M.mapKey(s)
	if not M.validMap(s) then return nil end

	return string.lower(s)
end

-- Strict UTF-8 check (no overlong forms, no surrogates, nothing above U+10FFFF).
local function utf8Valid(s)
	local i, n = 1, #s

	while i <= n do
		local c = string.byte(s, i)

		if c < 0x80 then
			i = i + 1
		else
			local len, lo, hi

			if c >= 0xC2 and c <= 0xDF then
				len, lo, hi = 2, 0x80, 0xBF
			elseif c == 0xE0 then
				len, lo, hi = 3, 0xA0, 0xBF
			elseif c == 0xED then
				len, lo, hi = 3, 0x80, 0x9F
			elseif c >= 0xE1 and c <= 0xEF then
				len, lo, hi = 3, 0x80, 0xBF
			elseif c == 0xF0 then
				len, lo, hi = 4, 0x90, 0xBF
			elseif c == 0xF4 then
				len, lo, hi = 4, 0x80, 0x8F
			elseif c >= 0xF1 and c <= 0xF3 then
				len, lo, hi = 4, 0x80, 0xBF
			else
				return false
			end

			if i + len - 1 > n then return false end

			local second = string.byte(s, i + 1)
			if second < lo or second > hi then return false end

			for k = 2, len - 1 do
				local cont = string.byte(s, i + k)
				if cont < 0x80 or cont > 0xBF then return false end
			end

			i = i + len
		end
	end

	return true
end

-- Is `tail` the beginning of a multi-byte sequence that is cut off?
local function isCutSequence(tail)
	local lead = string.byte(tail, 1)
	local need

	if lead >= 0xF0 and lead <= 0xF4 then
		need = 4
	elseif lead >= 0xE0 and lead <= 0xEF then
		need = 3
	elseif lead >= 0xC2 and lead <= 0xDF then
		need = 2
	else
		return false
	end

	if need <= #tail then return false end

	for k = 2, #tail do
		local cont = string.byte(tail, k)
		if cont < 0x80 or cont > 0xBF then return false end
	end

	return true
end

-- A valid string stays; a sequence cut off at the end (up to 3 bytes) is removed; anything else is nil.
function M.repairUtf8(s)
	if type(s) ~= "string" then return nil end
	if utf8Valid(s) then return s end

	for cut = 1, 3 do
		if #s >= cut then
			local head, tail = string.sub(s, 1, #s - cut), string.sub(s, #s - cut + 1)

			if isCutSequence(tail) and utf8Valid(head) then return head end
		end
	end

	return nil
end

-- Whitespace the service trims too (JavaScript trim()), as UTF-8 byte strings.
local WHITESPACE = {" ", string.char(0xC2, 0xA0), string.char(0xE1, 0x9A, 0x80), string.char(0xE2, 0x80, 0xA8), string.char(0xE2, 0x80, 0xA9), string.char(0xE2, 0x80, 0xAF), string.char(0xE2, 0x81, 0x9F), string.char(0xE3, 0x80, 0x80), string.char(0xEF, 0xBB, 0xBF)}

for last = 0x80, 0x8A do
	WHITESPACE[#WHITESPACE + 1] = string.char(0xE2, 0x80, last)
end

local function trim(s)
	local changed = true

	while changed do
		changed = false

		for _, white in ipairs(WHITESPACE) do
			local len = #white

			if string.sub(s, 1, len) == white then
				s = string.sub(s, len + 1)
				changed = true
			end

			if #s >= len and string.sub(s, -len) == white then
				s = string.sub(s, 1, #s - len)
				changed = true
			end
		end
	end

	return s
end

-- A name for the service: repaired, trimmed, 1 to maxChars code points, without control characters
-- (C0, DEL, C1) and bidi controls; nil when it does not pass.
function M.validName(s, maxChars)
	local fixed = M.repairUtf8(s)
	if not fixed then return nil end

	local n = #fixed

	for i = 1, n do
		local c = string.byte(fixed, i)

		if c < 0x20 or c == 0x7F then return nil end

		if c == 0xC2 then
			local d = string.byte(fixed, i + 1)
			if d >= 0x80 and d <= 0x9F then return nil end
		elseif c == 0xE2 then
			local d, e = string.byte(fixed, i + 1), string.byte(fixed, i + 2)
			if d == 0x80 and e >= 0xAA and e <= 0xAE then return nil end
			if d == 0x81 and e >= 0xA6 and e <= 0xA9 then return nil end
		end
	end

	fixed = trim(fixed)
	local chars = 0

	for i = 1, #fixed do
		local c = string.byte(fixed, i)
		if c < 0x80 or c > 0xBF then chars = chars + 1 end
	end

	if chars < 1 or chars > maxChars then return nil end

	return fixed
end

---------------------------------------------------------------------------------------------------
-- Lists

function M.chunk(list, size)
	local parts = {}

	for i = 1, #list do
		local part = math.floor((i - 1) / size) + 1
		parts[part] = parts[part] or {}
		parts[part][#parts[part] + 1] = list[i]
	end

	return parts
end

local function prefix(list, n)
	local out = {}

	for i = 1, n do
		out[i] = list[i]
	end

	return out
end

-- The longest start of the list whose encoded size fits.
function M.shrinkList(list, encodedLen, maxBytes)
	if encodedLen(list) <= maxBytes then return list end

	local lo, hi = 0, #list - 1

	while lo < hi do
		local mid = math.floor((lo + hi + 1) / 2)

		if encodedLen(prefix(list, mid)) <= maxBytes then
			lo = mid
		else
			hi = mid - 1
		end
	end

	return prefix(list, lo)
end

-- The online list: valid, unique, sorted by ID, at most 64.
function M.buildOnline(ids, allowBots)
	local seen, out = {}, {}

	for _, id in ipairs(ids) do
		if M.validSteamId(id) and (allowBots == true or not M.isBotId(id)) and not seen[id] then
			seen[id] = true
			out[#out + 1] = id
		end
	end

	table.sort(out)

	return prefix(out, math.min(#out, LIMITS.online))
end

-- Display names from the parsed maps.json of Enhanced Map Vote: [{name, displayName}] in lower case,
-- sorted by name, the first of equal names wins, at most 256. nil when there is nothing to send:
-- an unreadable file or an empty list must never wipe the names in the service.
function M.normalizeMaps(parsed)
	if type(parsed) ~= "table" then return nil end

	local entries = {}

	for name, data in pairs(parsed) do
		if type(name) == "string" and type(data) == "table" and M.validMap(name) then
			local display = M.validName(data.displayName, LIMITS.displayName)

			if display then
				entries[#entries + 1] = {
					raw = name,
					name = string.lower(name),
					displayName = display
				}
			end
		end
	end

	table.sort(entries, function(a, b)
		if a.name ~= b.name then return a.name < b.name end

		return a.raw < b.raw
	end)

	local out, seen = {}, {}

	for _, entry in ipairs(entries) do
		if not seen[entry.name] then
			seen[entry.name] = true
			out[#out + 1] = {
				name = entry.name,
				displayName = entry.displayName
			}

			if #out >= LIMITS.maps then break end
		end
	end

	if #out == 0 then return nil end

	return out
end

-- "ok" (2xx), "drop" (400, 413: this content is never accepted) or "retry" (everything else).
function M.classifyResponse(code)
	if type(code) ~= "number" then return "retry" end
	if code >= 200 and code < 300 then return "ok" end
	if code == 400 or code == 413 then return "drop" end

	return "retry"
end

---------------------------------------------------------------------------------------------------
-- State: minutes, counters, hits, minutes per map

-- pending[id]: whole minutes not yet reported; stats[id]: counters of one player; maps[map]: minutes.
function M.newState()
	return {
		pending = {},
		stats = {},
		maps = {}
	}
end

local function newEntry()
	local entry = {
		distance = 0,
		hits = {},
		tries = 0
	}

	for _, field in ipairs(COUNT_FIELDS) do
		entry[field] = 0
	end

	return entry
end

local function positive(n)
	return type(n) == "number" and n > 0
end

local function addPending(state, id, n)
	state.pending[id] = math.min((state.pending[id] or 0) + n, LIMITS.playerBuffer)
end

-- Minutes that go back after a failed report or come from pending.json: the player only.
-- The minutes per map were booked when they arose (Delta D4).
function M.putBackMinutes(state, id, n)
	if not M.acceptId(state, id) or not positive(n) then return end

	addPending(state, id, n)
end

-- Minutes that arise now: the player and the map.
function M.bookNewMinutes(state, id, n, map)
	if not M.acceptId(state, id) or not positive(n) then return end

	addPending(state, id, n)

	-- Bots of a test run never count towards the minutes per map.
	local key = not M.isBotId(id) and M.mapKey(map) or nil
	if not key then return end

	local entry = state.maps[key] or {
		minutes = 0,
		tries = 0
	}

	entry.minutes = math.min(entry.minutes + n, LIMITS.minutesPerMap)
	state.maps[key] = entry
end

local function getEntry(state, id)
	local entry = state.stats[id]

	if not entry then
		entry = newEntry()
		state.stats[id] = entry
	end

	return entry
end

function M.addCount(state, id, field, n)
	if not M.acceptId(state, id) or not COUNT_SET[field] or not positive(n) then return end

	local entry = getEntry(state, id)
	entry[field] = math.min(entry[field] + math.floor(n), LIMITS.counter)
end

function M.addDistance(state, id, meters)
	if not M.acceptId(state, id) or not positive(meters) then return end

	local entry = getEntry(state, id)
	entry.distance = math.min(entry.distance + meters, LIMITS.distance)
end

function M.addHit(state, id, class, n)
	if n == nil then n = 1 end
	if not M.acceptId(state, id) or not M.validClass(class) or not positive(n) then return end

	local entry = getEntry(state, id)
	entry.hits[class] = math.min((entry.hits[class] or 0) + math.floor(n), LIMITS.hits)
end

-- The classes with the most hits (ties by class name): [{class, hits}].
function M.topWeapons(hits, limit)
	local list = {}

	for class, n in pairs(hits) do
		if M.validClass(class) and positive(n) then
			list[#list + 1] = {
				class = class,
				hits = math.min(math.floor(n), LIMITS.hits)
			}
		end
	end

	table.sort(list, function(a, b)
		if a.hits ~= b.hits then return a.hits > b.hits end

		return a.class < b.class
	end)

	return prefix(list, math.min(#list, limit))
end

-- The maps with the most minutes (ties by name): [{map, minutes}].
function M.capMapMinutes(maps, limit)
	local list = {}

	for map, entry in pairs(maps) do
		if M.validMap(map) and type(entry) == "table" and positive(entry.minutes) and math.floor(entry.minutes) >= 1 then
			list[#list + 1] = {
				map = map,
				minutes = math.min(math.floor(entry.minutes), LIMITS.minutesPerMap)
			}
		end
	end

	table.sort(list, function(a, b)
		if a.minutes ~= b.minutes then return a.minutes > b.minutes end

		return a.map < b.map
	end)

	return prefix(list, math.min(#list, limit))
end

local function hasContent(entry)
	for _, field in ipairs(COUNT_FIELDS) do
		if entry[field] > 0 then return true end
	end

	return entry.distance >= 1 or next(entry.hits) ~= nil
end

---------------------------------------------------------------------------------------------------
-- Extras: building, putting back, saving

-- Takes the extras out of the state and returns the reports: [{payload, stats, maps, names}].
-- payload is the table for the JSON body ({stats, mapMinutes, weapons}); stats and maps hold what
-- was taken (for putBackExtras and exportExtras); names the classes whose name rides along.
-- sentNames: classes already reported on this map. resolve(class) gives the raw weapon name or nil.
function M.buildExtras(state, sentNames, resolve)
	sentNames = sentNames or {}

	local ids = {}

	for id, entry in pairs(state.stats) do
		if hasContent(entry) and M.acceptId(state, id) then
			ids[#ids + 1] = id
		end
	end

	table.sort(ids)

	local groups = M.chunk(ids, LIMITS.statsPerPart)
	local mapList = M.capMapMinutes(state.maps, LIMITS.mapMinutes)

	if #groups == 0 and #mapList > 0 then
		groups[1] = {}
	end

	local parts = {}

	for index, group in ipairs(groups) do
		local part = {
			payload = {},
			stats = {},
			maps = {},
			names = {}
		}

		local items, classes = {}, {}

		for _, id in ipairs(group) do
			local entry = state.stats[id]
			local whole = math.floor(math.min(entry.distance, LIMITS.distance))

			local sent = {
				distance = whole,
				hits = {},
				tries = entry.tries
			}

			local item = {
				id = id
			}

			for _, field in ipairs(COUNT_FIELDS) do
				sent[field] = entry[field]
				item[field] = entry[field]
				entry[field] = 0
			end

			item.distanceM = whole
			item.weaponHits = {}

			for _, hit in ipairs(M.topWeapons(entry.hits, LIMITS.weaponHits)) do
				item.weaponHits[#item.weaponHits + 1] = {
					class = hit.class,
					hits = hit.hits
				}

				sent.hits[hit.class] = hit.hits
				entry.hits[hit.class] = nil
				classes[hit.class] = true
			end

			-- What is left (hits of further classes, the rest below one meter) waits for the next report.
			entry.distance = entry.distance - whole
			entry.tries = 0

			if entry.distance <= 0 and next(entry.hits) == nil then
				state.stats[id] = nil
			end

			part.stats[id] = sent
			items[#items + 1] = item
		end

		local classList = {}

		for class in pairs(classes) do
			classList[#classList + 1] = class
		end

		table.sort(classList)

		local weapons = {}

		for _, class in ipairs(classList) do
			if not sentNames[class] and resolve and #weapons < LIMITS.weapons then
				local name = M.validName(resolve(class), LIMITS.weaponName)

				if name and name ~= class then
					weapons[#weapons + 1] = {
						class = class,
						name = name
					}

					part.names[class] = true
				end
			end
		end

		-- The minutes per map ride along with the first report.
		local maps = {}

		if index == 1 then
			for _, row in ipairs(mapList) do
				maps[#maps + 1] = {
					map = row.map,
					minutes = row.minutes
				}

				part.maps[row.map] = {
					minutes = row.minutes,
					tries = state.maps[row.map].tries
				}

				state.maps[row.map] = nil
			end
		end

		if #items > 0 then
			part.payload.stats = items
		end

		if #maps > 0 then
			part.payload.mapMinutes = maps
		end

		if #weapons > 0 then
			part.payload.weapons = weapons
		end

		parts[#parts + 1] = part
	end

	return parts
end

-- Adds a taken entry back into the state. bump: this was a failed attempt, so the try counter
-- goes up; at the third try everything of that entry is dropped. Returns true when dropped.
local function mergeStat(state, id, sent, bump)
	local entry = state.stats[id] or newEntry()

	for _, field in ipairs(COUNT_FIELDS) do
		local n = sent[field]

		if positive(n) then
			entry[field] = math.min(entry[field] + math.floor(n), LIMITS.counter)
		end
	end

	if positive(sent.distance) then
		entry.distance = math.min(entry.distance + sent.distance, LIMITS.distance)
	end

	for class, n in pairs(sent.hits or {}) do
		if M.validClass(class) and positive(n) then
			entry.hits[class] = math.min((entry.hits[class] or 0) + math.floor(n), LIMITS.hits)
		end
	end

	entry.tries = math.max(entry.tries, sent.tries or 0) + (bump and 1 or 0)

	if entry.tries >= LIMITS.tries then
		state.stats[id] = nil

		return true
	end

	state.stats[id] = entry

	return false
end

local function mergeMap(state, map, sent, bump)
	local entry = state.maps[map] or {
		minutes = 0,
		tries = 0
	}

	if positive(sent.minutes) then
		entry.minutes = math.min(entry.minutes + math.floor(sent.minutes), LIMITS.minutesPerMap)
	end

	entry.tries = math.max(entry.tries, sent.tries or 0) + (bump and 1 or 0)

	if entry.tries >= LIMITS.tries then
		state.maps[map] = nil

		return true
	end

	state.maps[map] = entry

	return false
end

-- A report failed (retry): its values go back, the try counter per player and per map goes up.
-- Returns the number of entries dropped at the third try.
function M.putBackExtras(state, part)
	local dropped = 0

	for id, sent in pairs(part.stats or {}) do
		if M.acceptId(state, id) and mergeStat(state, id, sent, true) then
			dropped = dropped + 1
		end
	end

	for map, sent in pairs(part.maps or {}) do
		if M.validMap(map) and mergeMap(state, map, sent, true) then
			dropped = dropped + 1
		end
	end

	return dropped
end

-- A report was accepted: its weapon names count as reported on this map.
function M.markNamesSent(sentNames, part)
	for class in pairs(part.names or {}) do
		sentNames[class] = true
	end
end

-- The state plus the reports on the wire as plain lists for pending_stats.json.
function M.exportExtras(state, inflight)
	local merged = M.newState()

	for id, entry in pairs(state.stats) do
		mergeStat(merged, id, entry, false)
	end

	for map, entry in pairs(state.maps) do
		mergeMap(merged, map, entry, false)
	end

	for _, part in ipairs(inflight or {}) do
		for id, sent in pairs(part.stats or {}) do
			mergeStat(merged, id, sent, false)
		end

		for map, sent in pairs(part.maps or {}) do
			mergeMap(merged, map, sent, false)
		end
	end

	local ids = {}

	for id, entry in pairs(merged.stats) do
		if hasContent(entry) then
			ids[#ids + 1] = id
		end
	end

	table.sort(ids)

	local stats = {}

	for _, id in ipairs(ids) do
		local entry = merged.stats[id]

		local row = {
			id = id,
			distance = entry.distance,
			tries = entry.tries,
			hits = {}
		}

		for _, field in ipairs(COUNT_FIELDS) do
			row[field] = entry[field]
		end

		local classes = {}

		for class in pairs(entry.hits) do
			classes[#classes + 1] = class
		end

		table.sort(classes)

		for _, class in ipairs(classes) do
			row.hits[#row.hits + 1] = {
				class = class,
				hits = entry.hits[class]
			}
		end

		stats[#stats + 1] = row
	end

	local maps = {}

	for _, row in ipairs(M.capMapMinutes(merged.maps, LIMITS.maps)) do
		maps[#maps + 1] = {
			map = row.map,
			minutes = row.minutes,
			tries = merged.maps[row.map].tries
		}
	end

	return {
		stats = stats,
		maps = maps
	}
end

local function number(value)
	if type(value) == "number" and value > 0 then return value end

	return 0
end

-- Reads what exportExtras saved (values from a file are untrusted: validated and capped again).
function M.importExtras(state, parsed)
	if type(parsed) ~= "table" then return end

	if type(parsed.stats) == "table" then
		for _, row in ipairs(parsed.stats) do
			if type(row) == "table" and M.acceptId(state, row.id) and number(row.tries) < LIMITS.tries then
				local sent = {
					distance = number(row.distance),
					tries = math.floor(number(row.tries)),
					hits = {}
				}

				for _, field in ipairs(COUNT_FIELDS) do
					sent[field] = number(row[field])
				end

				if type(row.hits) == "table" then
					for _, hit in ipairs(row.hits) do
						if type(hit) == "table" and M.validClass(hit.class) then
							sent.hits[hit.class] = (sent.hits[hit.class] or 0) + number(hit.hits)
						end
					end
				end

				mergeStat(state, row.id, sent, false)
			end
		end
	end

	if type(parsed.maps) == "table" then
		for _, row in ipairs(parsed.maps) do
			local key = type(row) == "table" and M.mapKey(row.map) or nil

			if key and number(row.minutes) >= 1 and number(row.tries) < LIMITS.tries then
				mergeMap(state, key, {
					minutes = row.minutes,
					tries = math.floor(number(row.tries))
				}, false)
			end
		end
	end
end

---------------------------------------------------------------------------------------------------
-- Roles (Spec 005, plan "Server-Addon" and "Gemeinsame Grenzen")

local ROLE_PATTERN_BAD = "[^a-z0-9_]"
local GRAY = {91, 94, 99}
-- Base roles come first in a report and stay when the list is cut.
local ROLE_RANK = {
	innocent = 1,
	detective = 2,
	traitor = 3
}

-- ^[a-z0-9_]{1,32}$ without the utf8 library.
function M.validRoleName(s)
	return type(s) == "string" and #s >= 1 and #s <= LIMITS.roleName and not string.find(s, ROLE_PATTERN_BAD)
end

-- The team as sent: lower case, same pattern as a role name; nil for anything else.
function M.roleTeam(s)
	if type(s) ~= "string" then return nil end

	local lowered = string.lower(s)
	if #lowered < 1 or #lowered > LIMITS.roleTeam or string.find(lowered, ROLE_PATTERN_BAD) then return nil end

	return lowered
end

local function isNumber(v)
	return type(v) == "number" and v == v
end

local function channel(v)
	return math.floor(math.min(255, math.max(0, v)) + 0.5)
end

-- {r, g, b} as three whole numbers 0 to 255; gray when one of them is not a number.
function M.roleColor(r, g, b)
	if not (isNumber(r) and isNumber(g) and isNumber(b)) then return {GRAY[1], GRAY[2], GRAY[3]} end

	return {channel(r), channel(g), channel(b)}
end

-- Which roles are on, as a list of names in the order of `entries`. An entry is
-- { name, selectable, base } (base = name of the base role or nil). Rules in this order:
-- invalid name or none: out; innocent and traitor: always in; new roles off: only the detective, and
-- only if selectable; otherwise selectable must be true; a sub role of a base role other than
-- innocent or traitor needs that base role to be in. The second result counts the roles that would
-- be on but fall away for their invalid name (a role that is off anyway is not counted).
function M.activeRoles(entries, newRolesEnabled)
	local out, badNames = {}, 0
	if type(entries) ~= "table" then return out, badNames end

	local seen, passed, order = {}, {}, {}

	for _, e in ipairs(entries) do
		if type(e) == "table" and type(e.name) == "string" and not M.validRoleName(e.name) then
			if e.selectable == true and newRolesEnabled ~= false then
				badNames = badNames + 1
			end
		elseif type(e) == "table" and M.validRoleName(e.name) and e.name ~= "none" and not seen[e.name] then
			seen[e.name] = true
			local name = e.name
			local ok

			if name == "innocent" or name == "traitor" then
				ok = true
			elseif newRolesEnabled == false then
				ok = name == "detective" and e.selectable == true
			else
				ok = e.selectable == true
			end

			if ok then
				passed[name] = true
				order[#order + 1] = e
			end
		end
	end

	for _, e in ipairs(order) do
		local base = e.base

		if base == nil or base == "innocent" or base == "traitor" or passed[base] then
			out[#out + 1] = e.name
		end
	end

	return out, badNames
end

-- Name to display name from the text of a language file (never run it). Forms:
-- L[roles.<UPPER>.name], L[<UPPER>.name], L.<name>, L["<name>"] (also with '; spaces inside the
-- brackets are fine), the value in quotes without backslash, followed by a comment or by ";" and
-- the next assignment of the line. Block comments and long strings are skipped first. The first
-- hit per name wins. `known` is a set of role names (or a list of them).
local function langValue(rest)
	local quote = string.sub(rest, 1, 1)
	if quote ~= '"' and quote ~= "'" then return nil end

	local close = string.find(rest, quote, 2, true)
	if not close then return nil end

	local value = string.sub(rest, 2, close - 1)
	if value == "" or string.find(value, "\\", 1, true) then return nil end

	-- Behind the value: nothing, a comment, or ";" and then the next statement of the line.
	local tail = string.sub(rest, close + 1)
	local more = string.match(tail, "^%s*;%s*(.*)$")
	if more then return value, more end

	if string.match(tail, "^%s*$") or string.match(tail, "^%s*%-%-") then return value, "" end

	return nil
end

local function langKey(line)
	local key, rest = string.match(line, "^L%[%s*roles%.([A-Za-z0-9_]+)%.name%s*%]%s*=%s*(.*)$")
	if key then return string.lower(key), rest end

	key, rest = string.match(line, "^L%[%s*([A-Za-z0-9_]+)%.name%s*%]%s*=%s*(.*)$")
	if key then return string.lower(key), rest end

	key, rest = string.match(line, "^L%.([A-Za-z0-9_]+)%s*=%s*(.*)$")
	if key then return key, rest end

	local _
	_, key, rest = string.match(line, "^L%[%s*([\"'])([A-Za-z0-9_]+)%1%s*%]%s*=%s*(.*)$")
	if key then return key, rest end

	return nil
end

-- The end of a quoted string that starts at `start` (a quote): its closing quote, or the last
-- character before the end of the line when it never closes.
local function quotedEnd(text, start)
	local quote, i, n = string.sub(text, start, start), start + 1, #text

	while i <= n do
		local c = string.sub(text, i, i)

		if c == "\\" then
			i = i + 2
		elseif c == quote then
			return i
		elseif c == "\n" then
			return i - 1
		else
			i = i + 1
		end
	end

	return n
end

-- The text without block comments and long strings (they are code that never runs as a name), so
-- that the line by line reading does not see what stands inside them. Quoted strings and line
-- comments stay as they are; a long string becomes " 0 ", a block comment a space.
local function stripLong(text)
	local out, i, n = {}, 1, #text

	while i <= n do
		local s = string.find(text, "[\"'%-%[]", i)

		if not s then
			out[#out + 1] = string.sub(text, i)

			break
		end

		out[#out + 1] = string.sub(text, i, s - 1)
		local c = string.sub(text, s, s)
		local stop = s

		if c == '"' or c == "'" then
			stop = quotedEnd(text, s)
			out[#out + 1] = string.sub(text, s, stop)
		elseif c == "-" then
			local eq, after

			if string.sub(text, s + 1, s + 1) == "-" then
				eq, after = string.match(text, "^%[(=*)%[()", s + 2)
			end

			if eq then
				local _, closeAt = string.find(text, "]" .. eq .. "]", after, true)
				stop = closeAt or n
				out[#out + 1] = " "
			elseif string.sub(text, s + 1, s + 1) == "-" then
				stop = (string.find(text, "\n", s, true) or n + 1) - 1
				out[#out + 1] = string.sub(text, s, stop)
			else
				out[#out + 1] = "-"
			end
		else
			local eq, after = string.match(text, "^%[(=*)%[()", s)

			if eq then
				local _, closeAt = string.find(text, "]" .. eq .. "]", after, true)
				stop = closeAt or n
				out[#out + 1] = " 0 "
			else
				out[#out + 1] = "["
			end
		end

		i = stop + 1
	end

	return table.concat(out)
end

function M.parseLangNames(text, known)
	local names = {}
	if type(text) ~= "string" or type(known) ~= "table" then return names end

	local set = {}

	for k, v in pairs(known) do
		if type(k) == "string" and v then
			set[k] = true
		elseif type(k) == "number" and type(v) == "string" then
			set[v] = true
		end
	end

	if string.sub(text, 1, 3) == string.char(0xEF, 0xBB, 0xBF) then
		text = string.sub(text, 4)
	end

	for line in string.gmatch(stripLong(text) .. "\n", "([^\n]*)\n") do
		local statement = string.gsub(line, "^%s+", "")

		while statement ~= "" do
			local key, rest = langKey(statement)
			if not key then break end

			local value, more = langValue(rest)
			if not value then break end

			if set[key] and names[key] == nil then
				names[key] = value
			end

			statement = more
		end
	end

	return names
end

local function colorOf(c)
	if type(c) == "table" then
		if type(c.r) == "number" then return M.roleColor(c.r, c.g, c.b) end

		return M.roleColor(c[1], c[2], c[3])
	end

	return M.roleColor()
end

local function roleLess(a, b)
	local ra, rb = ROLE_RANK[a.name] or 4, ROLE_RANK[b.name] or 4
	if ra ~= rb then return ra < rb end

	return a.name < b.name
end

-- The payload { mode, list } for the service, or nil when the mode is invalid. `entries` are
-- { name, team, color, de, en } per active role. Every limit is kept here: invalid or duplicate
-- names fall away, a bad team or label only loses its key, at most 64 roles (base roles first,
-- then by name). The second result counts the roles that fell away.
function M.buildRoles(mode, entries)
	local fixedMode = M.validName(mode, LIMITS.mode)
	if not fixedMode then return nil end

	local seen, kept, dropped = {}, {}, 0

	for _, e in ipairs(type(entries) == "table" and entries or {}) do
		if type(e) == "table" and M.validRoleName(e.name) and not seen[e.name] then
			seen[e.name] = true
			kept[#kept + 1] = e
		else
			dropped = dropped + 1
		end
	end

	table.sort(kept, roleLess)

	local list = {}

	for i, e in ipairs(kept) do
		if i > LIMITS.roles then
			dropped = dropped + 1
		else
			list[#list + 1] = {
				name = e.name,
				team = M.roleTeam(e.team),
				de = M.validName(e.de, LIMITS.roleLabel),
				en = M.validName(e.en, LIMITS.roleLabel),
				color = colorOf(e.color)
			}
		end
	end

	return {
		mode = fixedMode,
		list = list
	}, dropped
end

-- A string that is equal for equal payloads whatever the order of the list.
function M.rolesFingerprint(payload)
	if type(payload) ~= "table" then return "" end

	local list = {}

	for _, e in ipairs(type(payload.list) == "table" and payload.list or {}) do
		list[#list + 1] = e
	end

	table.sort(list, function(a, b)
		return tostring(a.name) < tostring(b.name)
	end)

	local sep = string.char(31)
	local parts = {tostring(payload.mode)}

	for _, e in ipairs(list) do
		local c = type(e.color) == "table" and e.color or {}

		parts[#parts + 1] = table.concat({tostring(e.name), tostring(e.team or ""), tostring(e.de or ""), tostring(e.en or ""), string.format("%.0f", c[1] or -1), string.format("%.0f", c[2] or -1), string.format("%.0f", c[3] or -1)}, sep)
	end

	return table.concat(parts, "\n")
end

-- "skip" for a list the service accepted or rejected before, otherwise "send". `force` (round start,
-- first join) sends an accepted list again: another server of the same install may have overwritten it
-- in the service since (Spec 010). A rejected list stays unsent.
function M.rolesDecision(fingerprint, accepted, rejected, force)
	if fingerprint == nil then return "send" end
	if fingerprint == rejected then return "skip" end
	if fingerprint == accepted and force ~= true then return "skip" end

	return "send"
end

return M
