-- Names: map display names from Enhanced Map Vote (data/enhancedmapvote/maps.json) and weapon names
-- (PrintName) for the classes that were hit. The rules for both live in logic.lua.
return function(ctx)
	local logic = ctx.logic

	local MAPS_FILE = "enhancedmapvote/maps.json"
	local MAPS_DELAY = 15 -- Enhanced Map Vote writes its file at map start
	local MAPS_RETRY_DELAY = 60
	local MAPS_MAX_RETRIES = 3

	-- PrintName of a weapon class as plain text, or nil. Many TTT weapons carry a language key
	-- (such as "crowbar_name"): it is translated when the server can, otherwise there is no name.
	function ctx.WeaponName(class)
		local stored = weapons.GetStored(class)
		if not istable(stored) then return nil end

		local name = stored.PrintName
		if not isstring(name) or name == "" then return nil end

		if string.find(name, "^[a-z0-9_]+$") and string.find(name, "_", 1, true) then
			local ok, translated = pcall(function()
				if LANG and LANG.GetTranslationFromLanguage then
					return LANG.GetTranslationFromLanguage(name, "english")
				end

				if LANG and LANG.TryTranslation then
					return LANG.TryTranslation(name)
				end

				return nil
			end)

			if ok and isstring(translated) and translated ~= "" and translated ~= name then return translated end

			return nil
		end

		return name
	end

	local function SendMaps(attempt)
		if not ctx.config then return end

		-- No file or an unreadable one means nothing to send; an empty list would wipe the names.
		if not file.Exists(MAPS_FILE, "DATA") then return end

		local list = logic.normalizeMaps(util.JSONToTable(file.Read(MAPS_FILE, "DATA") or "", false, true))

		if not list then
			ctx.Log("maps.json has no usable display names, maps not reported")

			return
		end

		list = logic.shrinkList(list, function(maps)
			return #util.TableToJSON({
				maps = maps
			})
		end, logic.LIMITS.bodyBytes - 1024)

		ctx.Post(util.TableToJSON({
			maps = list
		}), function(code)
			local verdict = logic.classifyResponse(code)
			if verdict == "ok" then return end

			ctx.Log("maps report " .. (verdict == "drop" and "rejected" or "failed") .. " (" .. code .. ")")

			if verdict == "retry" and attempt < MAPS_MAX_RETRIES then
				timer.Simple(MAPS_RETRY_DELAY, function()
					SendMaps(attempt + 1)
				end)
			end
		end)
	end

	ctx.init[#ctx.init + 1] = function()
		timer.Simple(MAPS_DELAY, function()
			SendMaps(1)
		end)
	end
end
