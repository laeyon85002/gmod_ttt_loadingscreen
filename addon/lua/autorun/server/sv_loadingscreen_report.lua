-- Reports play time and the staff list to the loading screen service.
-- Config: garrysmod/data/loadingscreen/config.json ({"url": "...", "token": "..."}), never in the repo.
if not SERVER then return end

local DATA_DIR = "loadingscreen"
local CONFIG_FILE = DATA_DIR .. "/config.json"
local PENDING_FILE = DATA_DIR .. "/pending.json"
local REPORT_INTERVAL = 300
local MAX_BUFFER = 60 -- minutes per player kept while reports fail
local MAX_PLAYERS_PER_REQUEST = 64
local MAX_STAFF = 32
local STAFF_RETRY_DELAY = 60
local STAFF_MAX_RETRIES = 3

-- ULX groups reported as the team; every other group (user, vip, ...) stays private.
local STAFF_GROUPS = {
	superadmin = true,
	admin = true
}

local config = nil
local pending = {} -- [steamid64] = buffered whole minutes
local inflight = {} -- [steamid64] = minutes currently on the wire
local sessions = {} -- [steamid64] = { mark = os.time() of last accounting, secs = leftover seconds }

local function Log(msg)
	MsgN("[loadingscreen] " .. msg)
end

local function LoadConfig()
	if not file.Exists(CONFIG_FILE, "DATA") then
		Log("no config.json in data/" .. DATA_DIR .. ", reporting disabled")

		return nil
	end

	local parsed = util.JSONToTable(file.Read(CONFIG_FILE, "DATA") or "")

	if not istable(parsed) or not isstring(parsed.url) or parsed.url == "" or not isstring(parsed.token) or parsed.token == "" then
		Log("config.json is invalid, reporting disabled")

		return nil
	end

	return {
		url = string.TrimRight(parsed.url, "/"),
		token = parsed.token
	}
end

local function AddBuffered(id, minutes)
	if minutes <= 0 then return end

	pending[id] = math.min((pending[id] or 0) + minutes, MAX_BUFFER)
end

-- Moves the time since the last mark into the leftover seconds and whole minutes into the buffer.
local function Account(id)
	local session = sessions[id]
	if not session then return end

	local now = os.time()
	session.secs = session.secs + math.max(now - session.mark, 0)
	session.mark = now

	local whole = math.floor(session.secs / 60)
	session.secs = session.secs - whole * 60

	AddBuffered(id, whole)
end

local function AccountAll()
	for id in pairs(sessions) do
		Account(id)
	end
end

local function Post(body, onDone)
	HTTP({
		url = config.url .. "/v1/ingest",
		method = "POST",
		body = body,
		type = "application/json",
		headers = {
			["Authorization"] = "Bearer " .. config.token
		},
		success = function(code)
			onDone(code >= 200 and code < 300)
		end,
		failed = function()
			onDone(false)
		end
	})
end

-- Sends the buffered minutes in chunks; a failed chunk goes back into the buffer.
local function SendPlayers()
	if not config then return end

	local chunk = {}

	local function Flush()
		if #chunk == 0 then return end

		local sent = chunk
		chunk = {}

		for i = 1, #sent do
			inflight[sent[i].id] = (inflight[sent[i].id] or 0) + sent[i].minutes
		end

		Post(util.TableToJSON({
			players = sent
		}), function(ok)
			for i = 1, #sent do
				local id = sent[i].id
				local left = math.max((inflight[id] or 0) - sent[i].minutes, 0)
				inflight[id] = left > 0 and left or nil

				if not ok then
					AddBuffered(id, sent[i].minutes)
				end
			end

			if not ok then
				Log("player report failed, minutes stay buffered")
			end
		end)
	end

	for id, minutes in pairs(pending) do
		if minutes > 0 then
			chunk[#chunk + 1] = {
				id = id,
				minutes = math.min(minutes, MAX_BUFFER)
			}

			pending[id] = nil

			if #chunk >= MAX_PLAYERS_PER_REQUEST then
				Flush()
			end
		end
	end

	Flush()
end

local function Report()
	AccountAll()
	SendPlayers()
end

local function BuildStaff()
	if not (ULib and ULib.ucl and istable(ULib.ucl.users)) then return nil end

	local staff = {}

	for steamid, data in pairs(ULib.ucl.users) do
		local group = istable(data) and data.group or nil

		if isstring(group) and STAFF_GROUPS[group] then
			local id = util.SteamIDTo64(steamid)

			if id and id ~= "0" then
				staff[#staff + 1] = {
					id = id,
					group = group
				}
			end
		end
	end

	-- Stable order: founders first, then by group name and id.
	table.sort(staff, function(a, b)
		if a.group ~= b.group then
			if a.group == "superadmin" then return true end
			if b.group == "superadmin" then return false end

			return a.group < b.group
		end

		return a.id < b.id
	end)

	while #staff > MAX_STAFF do
		staff[#staff] = nil
	end

	return staff
end

local function SendStaff(attempt)
	if not config then return end

	local staff = BuildStaff()
	if not staff then return end

	Post(util.TableToJSON({
		players = {},
		staff = staff
	}), function(ok)
		if ok then return end

		Log("staff report failed")

		if attempt < STAFF_MAX_RETRIES then
			timer.Simple(STAFF_RETRY_DELAY, function()
				SendStaff(attempt + 1)
			end)
		end
	end)
end

-- pending.json is a list [{"id": "<SteamID64>", "minutes": n}], never a table keyed by SteamID64:
-- util.JSONToTable turns numeric string keys into numbers, and a SteamID64 does not fit a double.
local function LoadPending()
	if not file.Exists(PENDING_FILE, "DATA") then return end

	local parsed = util.JSONToTable(file.Read(PENDING_FILE, "DATA") or "", false, true)

	if not istable(parsed) then
		-- Keep the file: the next ShutDown with minutes to save overwrites it.
		Log("pending.json is unreadable, kept for inspection")

		return
	end

	local function Add(id, minutes)
		if isstring(id) and isnumber(minutes) and string.match(id, "^7656119%d%d%d%d%d%d%d%d%d%d$") then
			AddBuffered(id, math.floor(minutes))
		end
	end

	for key, entry in pairs(parsed) do
		if istable(entry) then
			Add(entry.id, entry.minutes)
		else
			-- Older format {"<SteamID64>": n}: readable only because ignoreConversions keeps the keys as strings.
			Add(key, entry)
		end
	end

	file.Delete(PENDING_FILE)
end

local function SavePending()
	AccountAll()

	-- Leftover seconds of connected players count as one minute from 30 s on.
	for id, session in pairs(sessions) do
		if session.secs >= 30 then
			AddBuffered(id, 1)
			session.secs = 0
		end
	end

	local out = {}

	for id, minutes in pairs(pending) do
		out[id] = minutes
	end

	-- Requests still on the wire may never arrive; keep their minutes.
	for id, minutes in pairs(inflight) do
		out[id] = math.min((out[id] or 0) + minutes, MAX_BUFFER)
	end

	-- A list with the id as a string value; see LoadPending.
	local list = {}

	for id, minutes in pairs(out) do
		list[#list + 1] = {
			id = id,
			minutes = minutes
		}
	end

	if #list == 0 then return end

	file.CreateDir(DATA_DIR)
	file.Write(PENDING_FILE, util.TableToJSON(list))
end

hook.Add("PlayerInitialSpawn", "loadingscreen_report_start", function(ply)
	if ply:IsBot() then return end

	sessions[ply:SteamID64()] = {
		mark = os.time(),
		secs = 0
	}
end)

hook.Add("PlayerDisconnected", "loadingscreen_report_stop", function(ply)
	if ply:IsBot() then return end

	local id = ply:SteamID64()
	local session = id and sessions[id]
	if not session then return end

	Account(id)

	-- The time since the last report goes into the buffer, rounded to the nearest minute.
	if session.secs >= 30 then
		AddBuffered(id, 1)
	end

	sessions[id] = nil
end)

hook.Add("ShutDown", "loadingscreen_report_shutdown", function()
	if not config then return end

	SavePending()
end)

hook.Add("InitPostEntity", "loadingscreen_report_init", function()
	config = LoadConfig()
	if not config then return end

	LoadPending()
	SendStaff(1)

	timer.Create("loadingscreen_report", REPORT_INTERVAL, 0, Report)

	-- Send minutes left over from before the restart without waiting for the first interval.
	timer.Simple(5, SendPlayers)
end)
