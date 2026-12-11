#Requires -Version 7
# Small self-test for New-IngestToken.ps1. Usage: pwsh scripts/Test-IngestToken.ps1 -TempRoot <folder>
# wrangler is replaced by a fake "npx" function; nothing touches the real Worker.
param([Parameter(Mandatory)][string]$TempRoot)

$ErrorActionPreference = 'Stop'
$script = Join-Path $PSScriptRoot 'New-IngestToken.ps1'
$fails = 0
function Check($name, $ok) {
    if ($ok) { Write-Host "ok   $name" } else { Write-Host "FAIL $name"; $script:fails++ }
}

$root = Join-Path $TempRoot ([guid]::NewGuid().ToString('N'))
[void][IO.Directory]::CreateDirectory($root)
try {
    # 1. Functions
    $env:LOADINGSCREEN_TOKEN_SCRIPT_TEST = '1'
    . $script -ServerData $root -WorkerUrl 'https://x.workers.dev'
    $env:LOADINGSCREEN_TOKEN_SCRIPT_TEST = $null

    $t1 = New-IngestTokenValue
    $t2 = New-IngestTokenValue
    Check 'token is base64url, 43 chars' ($t1 -match '^[A-Za-z0-9_-]{43}$')
    Check 'tokens differ' ($t1 -ne $t2)

    $path = Write-IngestConfig -ServerData $root -Url 'https://x.workers.dev' -Token $t1
    $bytes = [IO.File]::ReadAllBytes($path)
    Check 'no BOM' (-not ($bytes.Length -ge 3 -and $bytes[0] -eq 0xEF -and $bytes[1] -eq 0xBB))
    $cfg = [Text.Encoding]::UTF8.GetString($bytes) | ConvertFrom-Json
    Check 'config url and token' ($cfg.url -eq 'https://x.workers.dev' -and $cfg.token -eq $t1)

    # 2. Whole script with fake npx (stdin goes to a file, nothing printed)
    $fakeOut = Join-Path $root 'fake-stdin.txt'
    function npx { $input | Set-Content -LiteralPath $fakeOut -NoNewline; $global:LASTEXITCODE = 0 }
    $data = Join-Path $root 'data'
    [void][IO.Directory]::CreateDirectory($data)
    $out = & $script -ServerData $data -WorkerDir $root -WorkerUrl 'https://y.workers.dev' *>&1 | Out-String
    $cfg2 = Get-Content -Raw (Join-Path $data 'loadingscreen/config.json') | ConvertFrom-Json
    $stdin = Get-Content -Raw $fakeOut
    Check 'script: token reached stdin and matches config' ($stdin -eq $cfg2.token -and $stdin.Length -eq 43)
    Check 'script: token not in output' (-not $out.Contains($cfg2.token))

    # 3. Failing wrangler: no config, no token in error, exit code and a hint
    $data3 = Join-Path $root 'data3'
    [void][IO.Directory]::CreateDirectory($data3)
    function npx { $input | Out-Null; $global:LASTEXITCODE = 7 }
    $err = ''
    try { & $script -ServerData $data3 -WorkerDir $root -WorkerUrl 'https://y.workers.dev' *>&1 | Out-Null } catch { $err = $_.Exception.Message }
    Check 'failure: throws' ($err -ne '')
    Check 'failure: no config written' (-not (Test-Path (Join-Path $data3 'loadingscreen/config.json')))
    Check 'failure: message has no token-like string' ($err -notmatch '[A-Za-z0-9_-]{43}')
    Check 'failure: message names the wrangler exit code' ($err -match 'exit 7')
    Check 'failure: message gives a hint' ($err -match 'wrangler login')

    # 4. WorkerUrl is required (no placeholder default)
    $param = (Get-Command $script).Parameters['WorkerUrl']
    $mandatory = @($param.Attributes | Where-Object { $_ -is [System.Management.Automation.ParameterAttribute] -and $_.Mandatory }).Count -gt 0
    Check 'WorkerUrl is mandatory' $mandatory
    Check 'no REPLACE-ME placeholder in the script' (-not ((Get-Content -Raw $script) -match 'REPLACE-ME'))
} finally {
    Remove-Item -LiteralPath $root -Recurse -Force -ErrorAction SilentlyContinue
}
if ($fails -gt 0) { Write-Host "$fails failed"; exit 1 }
Write-Host 'all passed'
