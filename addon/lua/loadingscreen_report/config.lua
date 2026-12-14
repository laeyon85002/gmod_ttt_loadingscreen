-- Configuration, logging and the one HTTP path to the service.
-- Config: garrysmod/data/loadingscreen/config.json ({"url": "...", "token": "..."}), never in the repo.
return function(ctx)
	local DATA_DIR = "loadingscreen"
	local CONFIG_FILE = DATA_DIR .. "/config.json"

	ctx.DATA_DIR = DATA_DIR

	function ctx.Log(msg)
		MsgN("[loadingscreen] " .. msg)
	end

	function ctx.LoadConfig()
		if not file.Exists(CONFIG_FILE, "DATA") then
			ctx.Log("no config.json in data/" .. DATA_DIR .. ", reporting disabled")

			return nil
		end

		local parsed = util.JSONToTable(file.Read(CONFIG_FILE, "DATA") or "")

		if not istable(parsed) or not isstring(parsed.url) or parsed.url == "" or not isstring(parsed.token) or parsed.token == "" then
			ctx.Log("config.json is invalid, reporting disabled")

			return nil
		end

		-- Only the real server reports (Leon 2026-12-14): MapForge smoke runs and other test servers start
		-- from the same install with the same config.json, but on another port.
		local wanted = tonumber(parsed.port) or 27015
		local hostport = GetConVar("hostport")
		local port = hostport and hostport:GetInt() or nil

		if port and port ~= wanted then
			ctx.Log("server port " .. port .. " is not the reporting port " .. wanted .. ", reporting disabled")

			return nil
		end

		return {
			url = string.TrimRight(parsed.url, "/"),
			token = parsed.token,
			-- Test switch for test runs only: bots count like humans (counters, distance, online).
			countBots = parsed.countBots == true
		}
	end

	-- The ID a player counts under (SteamID64, or a made-up one for bots with countBots), or nil.
	function ctx.PlayerId(ply)
		if not (IsValid(ply) and ply:IsPlayer()) then return nil end

		return ctx.logic.playerId(ply:SteamID64(), ply:IsBot(), ply:EntIndex(), ctx.config ~= nil and ctx.config.countBots)
	end

	-- Posts a JSON body to the ingest endpoint; onDone gets the HTTP code (0 when the request failed).
	-- A body over the service limit is never sent and counts as rejected (413).
	function ctx.Post(body, onDone)
		if #body > ctx.logic.LIMITS.bodyBytes then
			ctx.Log("report is " .. #body .. " bytes, over the limit, not sent")
			onDone(413)

			return
		end

		-- HTTP() answers false when the request cannot even be started; then neither callback ever runs,
		-- so the caller is told at once as for a failed request.
		local started = HTTP({
			url = ctx.config.url .. "/v1/ingest",
			method = "POST",
			body = body,
			type = "application/json",
			headers = {
				["Authorization"] = "Bearer " .. ctx.config.token
			},
			success = function(code)
				onDone(code)
			end,
			failed = function()
				onDone(0)
			end
		})

		if not started then
			onDone(0)
		end
	end
end
