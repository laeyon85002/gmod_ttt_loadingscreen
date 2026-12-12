-- The team (ULX groups superadmin and admin), reported once per map start.
return function(ctx)
	local logic = ctx.logic

	local MAX_STAFF = 32
	local STAFF_RETRY_DELAY = 60
	local STAFF_MAX_RETRIES = 3

	-- ULX groups reported as the team; every other group (user, vip, ...) stays private.
	local STAFF_GROUPS = {
		superadmin = true,
		admin = true
	}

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
		if not ctx.config then return end

		local staff = BuildStaff()
		if not staff then return end

		ctx.Post(util.TableToJSON({
			players = {},
			staff = staff
		}), function(code)
			local verdict = logic.classifyResponse(code)
			if verdict == "ok" then return end

			ctx.Log("staff report failed (" .. code .. ")")

			if verdict == "retry" and attempt < STAFF_MAX_RETRIES then
				timer.Simple(STAFF_RETRY_DELAY, function()
					SendStaff(attempt + 1)
				end)
			end
		end)
	end

	ctx.init[#ctx.init + 1] = function()
		SendStaff(1)
	end
end
