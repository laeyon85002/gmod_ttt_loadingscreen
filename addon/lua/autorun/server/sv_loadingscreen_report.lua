-- Reports play time, counters, minutes per map, the online list, map names and the staff list to the
-- loading screen service. Config: garrysmod/data/loadingscreen/config.json ({"url": "...", "token": "..."}),
-- never in the repo. The parts live in lua/loadingscreen_report/; logic.lua holds every rule and limit.
if not SERVER then return end

local logic = include("loadingscreen_report/logic.lua")

local REPORT_INTERVAL = 300

-- Shared by the parts. init, tick and shutdown are lists of functions the parts add to.
local ctx = {
	logic = logic,
	state = logic.newState(),
	config = nil,
	sessions = {}, -- [steamid64] = { mark, secs } for humans from the first spawn until they leave
	init = {},
	tick = {},
	shutdown = {}
}

for _, name in ipairs({"config", "minutes", "staff", "counters", "distance", "extras", "online", "names", "roles"}) do
	include("loadingscreen_report/" .. name .. ".lua")(ctx)
end

-- One failing part must not stop the others.
local function RunAll(list, what)
	for _, fn in ipairs(list) do
		local ok, err = pcall(fn)

		if not ok then
			ctx.Log(what .. " failed: " .. tostring(err))
		end
	end
end

hook.Add("ShutDown", "loadingscreen_report_shutdown", function()
	if not ctx.config then return end

	RunAll(ctx.shutdown, "shutdown")
end)

hook.Add("InitPostEntity", "loadingscreen_report_init", function()
	ctx.config = ctx.LoadConfig()
	if not ctx.config then return end

	-- Made-up bot IDs are accepted only while the test switch is on.
	ctx.state.allowBots = ctx.config.countBots == true

	RunAll(ctx.init, "init")

	timer.Create("loadingscreen_report", REPORT_INTERVAL, 0, function()
		RunAll(ctx.tick, "report")
	end)
end)
