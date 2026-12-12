-- Play time: sessions, minute buffer per player, reports to the service, pending.json.
-- Every rule (caps, minutes per map, responses) lives in logic.lua.
return function(ctx)
	local logic = ctx.logic
	local state = ctx.state
	local sessions = ctx.sessions -- [steamid64] = { mark = os.time() of last accounting, secs = leftover seconds }

	local PENDING_FILE = ctx.DATA_DIR .. "/pending.json"
	local MAX_PLAYERS_PER_REQUEST = 64
	local inflight = {} -- [steamid64] = minutes currently on the wire

	-- Minutes that arise now count for the player and for the current map.
	local function Book(id, minutes)
		logic.bookNewMinutes(state, id, minutes, game.GetMap())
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

		Book(id, whole)
	end

	local function AccountAll()
		for id in pairs(sessions) do
			Account(id)
		end
	end

	-- Sends the buffered minutes in chunks; a chunk that may be accepted later goes back into the buffer.
	local function SendPlayers()
		if not ctx.config then return end

		local chunk = {}

		local function Flush()
			if #chunk == 0 then return end

			local sent = chunk
			chunk = {}

			for i = 1, #sent do
				inflight[sent[i].id] = (inflight[sent[i].id] or 0) + sent[i].minutes
			end

			ctx.Post(util.TableToJSON({
				players = sent
			}), function(code)
				local verdict = logic.classifyResponse(code)

				for i = 1, #sent do
					local id = sent[i].id
					local left = math.max((inflight[id] or 0) - sent[i].minutes, 0)
					inflight[id] = left > 0 and left or nil

					if verdict == "retry" then
						logic.putBackMinutes(state, id, sent[i].minutes)
					end
				end

				if verdict == "drop" then
					ctx.Log("player report rejected (" .. code .. "), minutes dropped")
				elseif verdict == "retry" then
					ctx.Log("player report failed (" .. code .. "), minutes stay buffered")
				end
			end)
		end

		for id, minutes in pairs(state.pending) do
			if minutes > 0 and logic.acceptId(state, id) then
				chunk[#chunk + 1] = {
					id = id,
					minutes = math.min(minutes, logic.LIMITS.playerBuffer)
				}

				state.pending[id] = nil

				if #chunk >= MAX_PLAYERS_PER_REQUEST then
					Flush()
				end
			end
		end

		Flush()
	end

	-- pending.json is a list [{"id": "<SteamID64>", "minutes": n}], never a table keyed by SteamID64:
	-- util.JSONToTable turns numeric string keys into numbers, and a SteamID64 does not fit a double.
	local function LoadPending()
		if not file.Exists(PENDING_FILE, "DATA") then return end

		local parsed = util.JSONToTable(file.Read(PENDING_FILE, "DATA") or "", false, true)

		if not istable(parsed) then
			-- Keep the file: the next ShutDown with minutes to save overwrites it.
			ctx.Log("pending.json is unreadable, kept for inspection")

			return
		end

		-- These minutes came from an earlier map; the minutes per map were booked there.
		local function Add(id, minutes)
			if isstring(id) and isnumber(minutes) then
				logic.putBackMinutes(state, id, math.floor(minutes))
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
				Book(id, 1)
				session.secs = 0
			end
		end

		local out = {}

		for id, minutes in pairs(state.pending) do
			out[id] = minutes
		end

		-- Requests still on the wire may never arrive; keep their minutes.
		for id, minutes in pairs(inflight) do
			out[id] = math.min((out[id] or 0) + minutes, logic.LIMITS.playerBuffer)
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

		file.CreateDir(ctx.DATA_DIR)
		file.Write(PENDING_FILE, util.TableToJSON(list))
	end

	hook.Add("PlayerInitialSpawn", "loadingscreen_report_start", function(ply)
		if not ctx.PlayerId(ply) then return end

		sessions[ctx.PlayerId(ply)] = {
			mark = os.time(),
			secs = 0
		}
	end)

	hook.Add("PlayerDisconnected", "loadingscreen_report_stop", function(ply)
		if not ctx.PlayerId(ply) then return end

		local id = ctx.PlayerId(ply)
		local session = id and sessions[id]
		if not session then return end

		Account(id)

		-- The time since the last report goes into the buffer, rounded to the nearest minute.
		if session.secs >= 30 then
			Book(id, 1)
		end

		sessions[id] = nil
	end)

	ctx.init[#ctx.init + 1] = function()
		LoadPending()

		-- Send minutes left over from before the restart without waiting for the first interval.
		timer.Simple(5, SendPlayers)
	end

	ctx.tick[#ctx.tick + 1] = function()
		AccountAll()
		SendPlayers()
	end

	ctx.shutdown[#ctx.shutdown + 1] = SavePending
end
