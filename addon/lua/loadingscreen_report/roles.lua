-- Roles of TTT2: which roles are on (name, team, color, display names de and en) go to the service as
-- their own report {"roles": {...}}, so a rejected list never takes play time with it (Spec 005).
-- A report goes out after the map start, when a role ConVar changes (F1 menu, rcon), at a new round, when
-- the last human leaves and every 5 minutes, but only when the list differs from the last accepted or
-- rejected one. Only one report is in flight; a check meanwhile is repeated once after the answer.
-- Every rule lives in logic.lua. Display names come from the language files of the roles, read as text.
return function(ctx)
	local logic = ctx.logic

	local START_DELAY = 20
	local CHANGE_DELAY = 2 -- bundles several clicks in the menu; an idle server runs no timers at all
	local CHANGE_TIMER = "loadingscreen_report_roles_change"

	local names = {
		de = {},
		en = {}
	}

	local accepted, rejected -- fingerprints of the last list the service accepted or rejected
	local inflight, recheck = false, false
	local loggedDropped = false

	local function Available()
		return TTT2 and istable(roles) and type(roles.GetList) == "function"
	end

	local function ReadLang(path, known, target)
		local ok, text = pcall(file.Read, path, "LUA")
		if not ok or not isstring(text) then return end

		for name, label in pairs(logic.parseLangNames(text, known)) do
			if target[name] == nil then
				target[name] = label
			end
		end
	end

	-- The core files come first so that they win for the built-in roles.
	local function LoadNames()
		local known = {}

		for _, role in ipairs(roles.GetList()) do
			if istable(role) and isstring(role.name) then
				known[role.name] = true
			end
		end

		for _, lang in ipairs({"de", "en"}) do
			names[lang] = {}
			ReadLang("terrortown/lang/" .. lang .. ".lua", known, names[lang])

			local ok, files = pcall(file.Find, "terrortown/lang/" .. lang .. "/*.lua", "LUA")

			if ok and istable(files) then
				table.sort(files)

				for _, name in ipairs(files) do
					ReadLang("terrortown/lang/" .. lang .. "/" .. name, known, names[lang])
				end
			end
		end
	end

	-- The payload {mode, list} and the count of dropped roles, or nil without TTT2.
	local function Collect()
		if not Available() then return nil end

		local list = roles.GetList()
		if not istable(list) then return nil end

		local entries, byName = {}, {}

		for _, role in ipairs(list) do
			if istable(role) and isstring(role.name) then
				-- A role whose check fails counts as off. IsSelectable(true) is TTT2's own answer without
				-- the hook that other addons set per round.
				local ok, selectable = pcall(role.IsSelectable, role, true)
				local base

				if role.baserole then
					local found, baseRole = pcall(roles.GetByIndex, role.baserole)
					base = found and istable(baseRole) and isstring(baseRole.name) and baseRole.name or ""
				end

				entries[#entries + 1] = {
					name = role.name,
					selectable = ok and selectable == true,
					base = base
				}
				byName[role.name] = role
			end
		end

		local newRoles = GetConVar("ttt_newroles_enabled")
		local built = {}

		for _, name in ipairs(logic.activeRoles(entries, newRoles == nil or newRoles:GetBool())) do
			local role = byName[name]

			built[#built + 1] = {
				name = name,
				team = role.defaultTeam,
				color = role.color,
				de = names.de[name],
				en = names.en[name]
			}
		end

		local mode = istable(GAMEMODE) and logic.validName(GAMEMODE.Name, logic.LIMITS.mode) or "TTT2"

		return logic.buildRoles(mode, built)
	end

	local function Check()
		if not ctx.config then return end

		if inflight then
			recheck = true

			return
		end

		local ok, payload, dropped = pcall(Collect)

		if not ok then
			ctx.Log("roles not collected: " .. tostring(payload))

			return
		end

		-- Without TTT2 (or an unreadable list) nothing is sent: an empty list would wipe the stand.
		if not payload then return end

		if dropped and dropped > 0 and not loggedDropped then
			loggedDropped = true
			ctx.Log(dropped .. " roles not reported (invalid name or more than " .. logic.LIMITS.roles .. ")")
		end

		local fingerprint = logic.rolesFingerprint(payload)
		if logic.rolesDecision(fingerprint, accepted, rejected) == "skip" then return end

		inflight = true
		recheck = false

		ctx.Post(util.TableToJSON({
			roles = payload
		}), function(code)
			inflight = false

			local verdict = logic.classifyResponse(code)

			if verdict == "ok" then
				accepted = fingerprint
			else
				if verdict == "drop" then
					rejected = fingerprint
				end

				ctx.Log("roles report " .. (verdict == "drop" and "rejected" or "failed") .. " (" .. code .. ")")
			end

			-- A new check only when one was noted during the flight; a failure alone starts no loop.
			if recheck then
				recheck = false
				Check()
			end
		end)
	end

	local function OnChange()
		if not ctx.config then return end

		-- An empty server hibernates and runs no timer, so it reports at once.
		if #player.GetHumans() == 0 then
			Check()

			return
		end

		timer.Create(CHANGE_TIMER, CHANGE_DELAY, 1, Check)
	end

	local function Watch()
		local cvarNames = {"ttt_newroles_enabled"}

		for _, role in ipairs(roles.GetList()) do
			if istable(role) and logic.validRoleName(role.name) then
				cvarNames[#cvarNames + 1] = "ttt_" .. role.name .. "_enabled"
			end
		end

		for _, name in ipairs(cvarNames) do
			if GetConVar(name) ~= nil then
				cvars.AddChangeCallback(name, OnChange, "loadingscreen_report_roles")
			end
		end
	end

	-- GMod calls this hook while the leaving player is still in player.GetHumans(): he is not counted.
	hook.Add("PlayerDisconnected", "loadingscreen_report_roles_leave", function(ply)
		for _, human in ipairs(player.GetHumans()) do
			if human ~= ply then return end
		end

		Check()
	end)

	hook.Add("TTTPrepareRound", "loadingscreen_report_roles_round", function()
		Check()
	end)

	ctx.init[#ctx.init + 1] = function()
		if not Available() then
			ctx.Log("no TTT2 roles found, roles not reported")

			return
		end

		LoadNames()
		Watch()
		timer.Simple(START_DELAY, Check)
	end

	ctx.tick[#ctx.tick + 1] = Check
end
