# Pixel — first open for holding a verified copy of the one crowned Earth.
$ErrorActionPreference = "Stop"

$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$PinPath = Join-Path $Root "CROWNED.json"
$WantPrefix = "f1d193f62d54e982"
$ArchiveUrl = "https://github.com/MCFLAMINGO/pixel-chain-story/archive/refs/heads/main.zip"
$Work = if ($env:PIXEL_HOLD_WORK) { $env:PIXEL_HOLD_WORK } else { Join-Path $HOME "pixel-hold" }
$Src = if ($env:PIXEL_HOLD_SRC) { $env:PIXEL_HOLD_SRC } else { Join-Path $Work "pixel-chain-story" }
$Datadir = if ($env:PIXEL_HOLD_DATADIR) { $env:PIXEL_HOLD_DATADIR } else { Join-Path $Work "pixel-data" }

if (Test-Path $PinPath) {
  $pin = Get-Content $PinPath -Raw | ConvertFrom-Json
  $WantPrefix = $pin.genesisPrefix
  $ArchiveUrl = $pin.archive
}

Write-Host "PIXEL — hold a verified copy"
Write-Host "Genesis $WantPrefix"
Write-Host ""

if (-not (Get-Command bun -ErrorAction SilentlyContinue)) {
  Write-Host "Bun is required. Install from https://bun.sh then run this starter again."
  Write-Host '  powershell -c "irm bun.sh/install.ps1 | iex"'
  exit 1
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
bun install

if ($env:PIXEL_HOLD_PREPARE_ONLY -eq "1") {
  Write-Host "Ready. Genesis $WantPrefix"
  exit 0
}

Write-Host "Opening the buttons…"
bun run hold -- --datadir $Datadir
