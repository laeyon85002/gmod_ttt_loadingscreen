-- Online list: the humans in `ctx.sessions` (from the first spawn until they leave).
-- Every change is reported after 15 s without further change; every 5 minutes a sign of life as
-- long as someone is online. After a map start the addon stays quiet for 120 s (everybody reconnects),
-- then the first report goes out even when the list is empty. Nothing is sent in ShutDown.
return function(ctx)
	local logic = ctx.logic

	local DEBOUNCE = 15
	local START_DELAY = 120

	local ready = false

	local function Ids()
		local ids = {}

		for id in pairs(ctx.sessions) do
			ids[#ids + 1] = id
		end

		return logic.buildOnline(ids, ctx.state.allowBots)
	end

	-- A failed or rejected report is not repeated: the next change or sign of life carries the whole list.
	local function SendOnline()
		if not ctx.config then return end

		ctx.Post(util.TableToJSON({
			online = Ids()
		}), function(code)
			local verdict = logic.classifyResponse(code)
			if verdict == "ok" then return end

			ctx.Log("online report " .. (verdict == "drop" and "rejected" or "failed") .. " (" .. code .. ")")
		end)
	end

	local function Changed()
		if not ready then return end

		timer.Create("loadingscreen_report_online_change", DEBOUNCE, 1, SendOnline)
	end

	hook.Add("PlayerInitialSpawn", "loadingscreen_report_online_join", function(ply)
		if ctx.PlayerId(ply) then
			Changed()
		end
	end)

	hook.Add("PlayerDisconnected", "loadingscreen_report_online_leave", function(ply)
		if ctx.PlayerId(ply) then
			Changed()
		end
	end)

	ctx.init[#ctx.init + 1] = function()
		timer.Simple(START_DELAY, function()
			ready = true
			SendOnline()
		end)
	end

	ctx.tick[#ctx.tick + 1] = function()
		if ready and next(ctx.sessions) ~= nil then
			SendOnline()
		end
	end
end
