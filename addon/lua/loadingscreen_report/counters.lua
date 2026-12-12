-- Counters per SteamID64: kinds of death, first death of the round, teamkills, hits per weapon.
-- Only humans count, only in the running round. Which damage counts as what is decided in logic.lua.
return function(ctx)
	local logic = ctx.logic
	local state = ctx.state

	local FLAGS = {
		CLUB = DMG_CLUB,
		FALL = DMG_FALL,
		BLAST = DMG_BLAST,
		BLAST_SURFACE = DMG_BLAST_SURFACE,
		DROWN = DMG_DROWN,
		BULLET = DMG_BULLET,
		SLASH = DMG_SLASH,
		BURN = DMG_BURN,
		CRUSH = DMG_CRUSH
	}

	local DEATH_FIELDS = {
		crowbar = "deathsCrowbar",
		blast = "deathsBlast",
		fall = "deathsFall",
		drown = "deathsDrown"
	}

	local firstDeathDone = false
	local hitTick = -1
	local hitSeen = {}

	local function RoundActive()
		if gameloop and gameloop.GetRoundState then
			return gameloop.GetRoundState() == ROUND_ACTIVE
		end

		if GetRoundState then
			return GetRoundState() == ROUND_ACTIVE
		end

		return false
	end

	local function Human(ent)
		return IsValid(ent) and ent:IsPlayer() and not ent:IsBot()
	end

	local function ActiveClass(ply)
		if not (IsValid(ply) and ply:IsPlayer()) then return nil end

		local weapon = ply:GetActiveWeapon()

		return IsValid(weapon) and weapon:GetClass() or nil
	end

	-- Class of the weapon behind the damage: the inflictor if it is a weapon, else the attacker's active
	-- weapon when the attacker himself is the inflictor.
	local function WeaponClass(dmginfo, attacker)
		local inflictor = dmginfo:GetInflictor()
		if not IsValid(inflictor) then return nil end
		if inflictor:IsWeapon() then return inflictor:GetClass() end
		if inflictor == attacker then return ActiveClass(attacker) end

		return nil
	end

	hook.Add("TTTPrepareRound", "loadingscreen_report_prepare", function()
		firstDeathDone = false
	end)

	hook.Add("TTTBeginRound", "loadingscreen_report_begin", function()
		firstDeathDone = false
	end)

	hook.Add("DoPlayerDeath", "loadingscreen_report_death", function(ply, attacker, dmginfo)
		if not ctx.config or not RoundActive() then return end

		-- The first death of the round: a bot as first victim means nobody is the first this round.
		if not firstDeathDone then
			firstDeathDone = true

			if Human(ply) then
				logic.addCount(state, ply:SteamID64(), "firstDeaths", 1)
			end
		end

		if not Human(ply) then return end

		-- A bot involved in the death: no kind, no teamkill. The world and props are fine.
		if IsValid(attacker) and attacker:IsPlayer() and not Human(attacker) then return end

		local kind = logic.deathKind(dmginfo:GetDamageType(), WeaponClass(dmginfo, attacker), FLAGS)

		if kind then
			logic.addCount(state, ply:SteamID64(), DEATH_FIELDS[kind], 1)
		end

		if Human(attacker) and attacker ~= ply and attacker.IsInTeam and attacker:IsInTeam(ply) then
			logic.addCount(state, attacker:SteamID64(), "teamkills", 1)
		end
	end)

	hook.Add("PostEntityTakeDamage", "loadingscreen_report_hit", function(ent, dmginfo, took)
		if not took or not ctx.config or not RoundActive() then return end
		if not Human(ent) then return end

		local attacker = dmginfo:GetAttacker()
		if not Human(attacker) or attacker == ent then return end

		local inflictor = dmginfo:GetInflictor()
		local valid = IsValid(inflictor)

		local class = logic.hitWeapon(dmginfo:GetDamageType(), valid and inflictor:GetClass() or nil, valid and inflictor:IsWeapon(), ActiveClass(attacker), valid and inflictor == attacker, FLAGS)
		if not class then return end

		-- Pellets of one shot arrive in the same tick: the same pair and class counts once per tick.
		local tick = engine.TickCount()

		if tick ~= hitTick then
			hitTick = tick
			hitSeen = {}
		end

		local key = attacker:SteamID64() .. ">" .. ent:SteamID64() .. ">" .. class
		if hitSeen[key] then return end

		hitSeen[key] = true
		logic.addHit(state, attacker:SteamID64(), class, 1)
	end)
end
