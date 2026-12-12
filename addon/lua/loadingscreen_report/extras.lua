-- Extras report: counters, hits and minutes per map in parts of 16 players, weapon names for the hit
-- classes. Kept apart from the play time so that a rejected extra can never cost minutes.
-- Responses: logic.classifyResponse; failed parts go back with a try counter (logic.putBackExtras).
return function(ctx)
	local logic = ctx.logic
	local state = ctx.state

	local PENDING_STATS_FILE = ctx.DATA_DIR .. "/pending_stats.json"

	local sentNames = {} -- classes whose name the service has accepted on this map
	local inflight = {} -- [part] = true while a report is on the wire

	local function SendPart(part)
		inflight[part] = true

		ctx.Post(util.TableToJSON(part.payload), function(code)
			inflight[part] = nil

			local verdict = logic.classifyResponse(code)

			if verdict == "ok" then
				logic.markNamesSent(sentNames, part)
			elseif verdict == "drop" then
				ctx.Log("extras report rejected (" .. code .. "), dropped")
			else
				local dropped = logic.putBackExtras(state, part)

				ctx.Log("extras report failed (" .. code .. "), values stay buffered" .. (dropped > 0 and ", " .. dropped .. " dropped after 3 tries" or ""))
			end
		end)
	end

	local function SendExtras()
		if not ctx.config then return end

		local parts = logic.buildExtras(state, sentNames, ctx.WeaponName)

		for _, part in ipairs(parts) do
			SendPart(part)
		end
	end

	-- Values still open and on the wire go into pending_stats.json (a report on the wire may never
	-- arrive; counting it twice is the lesser evil, see the spec, "Grenzen").
	local function SavePendingStats()
		local list = {}

		for part in pairs(inflight) do
			list[#list + 1] = part
		end

		local saved = logic.exportExtras(state, list)
		if #saved.stats == 0 and #saved.maps == 0 then return end

		file.CreateDir(ctx.DATA_DIR)
		file.Write(PENDING_STATS_FILE, util.TableToJSON(saved))
	end

	local function LoadPendingStats()
		if not file.Exists(PENDING_STATS_FILE, "DATA") then return end

		local parsed = util.JSONToTable(file.Read(PENDING_STATS_FILE, "DATA") or "", false, true)

		if not istable(parsed) then
			ctx.Log("pending_stats.json is unreadable, kept for inspection")

			return
		end

		logic.importExtras(state, parsed)
		file.Delete(PENDING_STATS_FILE)
	end

	ctx.init[#ctx.init + 1] = LoadPendingStats
	ctx.tick[#ctx.tick + 1] = SendExtras
	ctx.shutdown[#ctx.shutdown + 1] = SavePendingStats
end
