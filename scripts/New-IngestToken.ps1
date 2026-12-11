#Requires -Version 7
<#
.SYNOPSIS
  Creates the ingest token, writes the server config and stores the token as the Worker secret.
.DESCRIPTION
  Writes <ServerData>/loadingscreen/config.json (url, token) and runs
  "npx wrangler secret put INGEST_TOKEN" in worker/ with the token on stdin.
  The token is never printed.
.PARAMETER ServerData
  Path to the server's garrysmod/data folder.
.PARAMETER WorkerUrl
  Base URL of the deployed Worker (written to config.json), e.g. https://ls.klabz.de
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory)][string]$ServerData,
    [Parameter(Mandatory)][string]$WorkerUrl,
    [string]$WorkerDir = (Join-Path (Split-Path -Parent $PSScriptRoot) 'worker')
)

$ErrorActionPreference = 'Stop'

function New-IngestTokenValue {
    $bytes = [byte[]]::new(32)
    $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
    try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
    return [Convert]::ToBase64String($bytes).TrimEnd('=').Replace('+', '-').Replace('/', '_')
}

function Write-IngestConfig {
    param([string]$ServerData, [string]$Url, [string]$Token)
    $dir = Join-Path $ServerData 'loadingscreen'
    [void][IO.Directory]::CreateDirectory($dir)
    $json = [ordered]@{ url = $Url; token = $Token } | ConvertTo-Json
    $utf8NoBom = [Text.UTF8Encoding]::new($false)
    $path = Join-Path $dir 'config.json'
    [IO.File]::WriteAllText($path, $json, $utf8NoBom)
    return $path
}

# Default secret writer: pipes the token to wrangler via stdin, output is discarded so it cannot leak.
function Set-WorkerSecret {
    param([string]$WorkerDir, [string]$Token)
    Push-Location $WorkerDir
    try {
        $Token | npx wrangler secret put INGEST_TOKEN *> $null
        # wrangler output stays hidden; the hint names what usually fails, never the token.
        if ($LASTEXITCODE -ne 0) {
            throw ("wrangler secret put failed (exit $LASTEXITCODE). Check 'npx wrangler login' and 'npx wrangler whoami' " +
                "in $WorkerDir, and that the Worker in wrangler.toml is deployed.")
        }
    } finally {
        Pop-Location
    }
}

# Allows tests to dot-source the functions without running the script body.
if ($env:LOADINGSCREEN_TOKEN_SCRIPT_TEST -eq '1') { return }

if (-not (Test-Path -LiteralPath $ServerData -PathType Container)) {
    throw "ServerData folder not found: $ServerData"
}

if (-not (Test-Path -LiteralPath $WorkerDir -PathType Container)) {
    throw "worker folder not found: $WorkerDir"
}

$token = New-IngestTokenValue
$secretPut = $false
try {
    # Secret first: if it fails, no config with an unknown token is left behind.
    Set-WorkerSecret -WorkerDir $WorkerDir -Token $token
    $secretPut = $true
    $path = Write-IngestConfig -ServerData $ServerData -Url $WorkerUrl -Token $token
    Write-Host "Config written: $path"
    Write-Host 'Worker secret INGEST_TOKEN set.'
} catch {
    # Message only, never the token.
    throw "Failed (secret set: $secretPut): $($_.Exception.Message)"
} finally {
    $token = $null
}
