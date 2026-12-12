-- Walked distance per SteamID64: one sample per second, steps filtered in logic.acceptStep.
return function(ctx)
	local logic = ctx.logic
	local state = ctx.state

	local last = {} -- [steamid64] = last sample {x, y, z, ground}

	local function Sample()
		for _, ply in ipairs((ctx.config.countBots and player.GetAll() or player.GetHumans())) do
			local id = ctx.PlayerId(ply)
			local walking = ply.IsTerror and ply:IsTerror() and ply:GetMoveType() == MOVETYPE_WALK and not ply:InVehicle()

			if id and walking then
				local pos = ply:GetPos()

				local cur = {
					x = pos.x,
					y = pos.y,
					z = pos.z,
					ground = ply:OnGround()
				}

				local meters = logic.acceptStep(last[id], cur)

				if meters and meters > 0 then
					logic.addDistance(state, id, meters)
				end

				last[id] = cur
			elseif id then
				last[id] = nil
			end
		end
	end

	-- Spawn, death and leaving start a new reference point.
	local function Reset(ply)
		local id = ctx.PlayerId(ply)

		if id then
			last[id] = nil
		end
	end

	hook.Add("PlayerSpawn", "loadingscreen_report_distance_spawn", Reset)
	hook.Add("PostPlayerDeath", "loadingscreen_report_distance_death", Reset)
	hook.Add("PlayerDisconnected", "loadingscreen_report_distance_leave", Reset)

	ctx.init[#ctx.init + 1] = function()
		timer.Create("loadingscreen_report_distance", 1, 0, Sample)
	end
end
