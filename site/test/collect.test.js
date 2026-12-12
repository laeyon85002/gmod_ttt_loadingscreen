"use strict";
var test = require("node:test");
var assert = require("node:assert");
var fs = require("node:fs");
var os = require("node:os");
var path = require("node:path");
var cp = require("node:child_process");
var CONFIG = require("../config.js");

var repo = path.join(__dirname, "..", "..");

function hasBash() {
  var r = cp.spawnSync("bash", ["-c", "echo ok"], { encoding: "utf8" });
  return !r.error && r.status === 0 && /ok/.test(r.stdout);
}

test("collect-site.sh delivers every music track", { skip: !hasBash() && "bash missing" }, function () {
  var base = "D:/Caches/runs/gmod_ttt_loadingscreen/collect-test";
  if (!fs.existsSync("D:/Caches/runs")) base = path.join(os.tmpdir(), "loadingscreen-collect-test");
  fs.mkdirSync(base, { recursive: true });
  var out = base + "/site-" + process.pid;
  try {
    var r = cp.spawnSync("bash", ["scripts/collect-site.sh", "site", out], { cwd: repo, encoding: "utf8" });
    assert.strictEqual(r.status, 0, r.stderr);
    CONFIG.music.tracks.forEach(function (tr) {
      assert.ok(fs.existsSync(path.join(out, tr.file)), tr.file + " missing in the artifact");
    });
    assert.ok(fs.existsSync(path.join(out, "index.html")));
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
});
