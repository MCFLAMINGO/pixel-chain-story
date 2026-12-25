# Pixel — first open for holding a verified copy of the one crowned Earth.
$ErrorActionPreference = "Stop"

$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$PinPath = Join-Path $Root "CROWNED.json"
$WantPrefix = "f1d193f62d54e982"
$ArchiveUrl = "https://github.com/MCFLAMINGO/pixel-chain-story/archive/refs/heads/main.zip"
$Work = if ($env:PIXEL_HOLD_WORK) { $env:PIXEL_HOLD_WORK } else { Join-Path $HOME "pixel-hold" }
$Src = if ($env:PIXEL_HOLD_SRC) { $env:PIXEL_HOLD_SRC } else { Join-Path $Work "pixel-chain-story" }
$Datadir = if ($env:PIXEL_HOLD_DATADIR) { $env:PIXEL_HOLD_DATADIR } else { Join-Path $Work "pixel-data" }
$BunHome = if ($env:PIXEL_HOLD_BUN_HOME) { $env:PIXEL_HOLD_BUN_HOME } elseif ($env:BUN_INSTALL) { $env:BUN_INSTALL } else { Join-Path $HOME ".bun" }
$BunBin = $null

if (Test-Path $PinPath) {
  $pin = Get-Content $PinPath -Raw | ConvertFrom-Json
  $WantPrefix = $pin.genesisPrefix
  $ArchiveUrl = $pin.archive
}

Write-Host "PIXEL — hold a verified copy"
Write-Host "Genesis $WantPrefix"
Write-Host ""

function Find-Bun {
  $cmd = Get-Command bun -ErrorAction SilentlyContinue
  if ($cmd) { return $cmd.Source }
  $local = Join-Path $BunHome "bin\bun.exe"
  if (Test-Path $local) { return $local }
  $localBare = Join-Path $BunHome "bin\bun"
  if (Test-Path $localBare) { return $localBare }
  return $null
}

function Get-BunReleaseAsset {
  $arch = $env:PROCESSOR_ARCHITECTURE
  if ($arch -eq "ARM64") { return "bun-windows-aarch64.zip" }
  return "bun-windows-x64.zip"
}

function Fetch-Bun {
  Write-Host "Fetching a helper this laptop needs…"
  $asset = Get-BunReleaseAsset
  $url = if ($env:PIXEL_HOLD_BUN_URL) { $env:PIXEL_HOLD_BUN_URL } else { "https://github.com/oven-sh/bun/releases/latest/download/$asset" }
  $tmp = Join-Path ([System.IO.Path]::GetTempPath()) ("pixel-hold-bun-" + [guid]::NewGuid().ToString("n"))
  New-Item -ItemType Directory -Force -Path $tmp | Out-Null
  $zip = Join-Path $tmp "bun.zip"
  try {
    Invoke-WebRequest -Uri $url -OutFile $zip
    Expand-Archive -Path $zip -DestinationPath (Join-Path $tmp "extract") -Force
    $found = Get-ChildItem -Path (Join-Path $tmp "extract") -Recurse -File |
      Where-Object { $_.Name -eq "bun.exe" -or $_.Name -eq "bun" } |
      Select-Object -First 1
    if (-not $found) { throw "missing bun" }
    $binDir = Join-Path $BunHome "bin"
    New-Item -ItemType Directory -Force -Path $binDir | Out-Null
    Copy-Item $found.FullName (Join-Path $binDir "bun.exe") -Force
  } catch {
    Write-Host "Could not fetch the helper this laptop needs. Check the internet and press the starter again."
    throw
  } finally {
    if (Test-Path $tmp) { Remove-Item -Recurse -Force $tmp }
  }
}

$BunBin = Find-Bun
if (-not $BunBin) {
  Fetch-Bun
  $BunBin = Find-Bun
  if (-not $BunBin) {
    Write-Host "Could not fetch the helper this laptop needs. Check the internet and press the starter again."
    exit 1
  }
}

New-Item -ItemType Directory -Force -Path $Work | Out-Null

$pkg = Join-Path $Src "package.json"
$hasHold = (Test-Path $pkg) -and ((Get-Content $pkg -Raw) -match '"hold"')
if ($hasHold) {
  Write-Host "Using Pixel folder $Src"
} else {
  Write-Host "Downloading Pixel…"
  $tmp = Join-Path ([System.IO.Path]::GetTempPath()) ("pixel-hold-" + [guid]::NewGuid().ToString("n"))
  New-Item -ItemType Directory -Force -Path $tmp | Out-Null
  $zip = Join-Path $tmp "pixel.zip"
  Invoke-WebRequest -Uri $ArchiveUrl -OutFile $zip
  Expand-Archive -Path $zip -DestinationPath $tmp -Force
  $extracted = Get-ChildItem $tmp -Directory | Select-Object -First 1
  if (Test-Path $Src) { Remove-Item -Recurse -Force $Src }
  Move-Item $extracted.FullName $Src
  Remove-Item -Recurse -Force $tmp
}

$pkg = Join-Path $Src "package.json"
if (-not ((Get-Content $pkg -Raw) -match '"hold"')) {
  Write-Host "This Pixel folder does not include the hold setup yet."
  exit 1
}

Set-Location $Src
Write-Host "Preparing the folder…"
& $BunBin install

if ($env:PIXEL_HOLD_PREPARE_ONLY -eq "1") {
  Write-Host "Ready. Genesis $WantPrefix"
  exit 0
}

Write-Host "Opening the buttons…"
& $BunBin run hold -- --datadir $Datadir
