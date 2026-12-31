# Pakai: powershell -ExecutionPolicy Bypass -File .\install.ps1 C:\path\proyek
param([Parameter(Mandatory=$true)][string]$Proyek)
$ErrorActionPreference = "Stop"
if (-not (Test-Path $Proyek -PathType Container)) { throw "Folder proyek tidak ditemukan: $Proyek" }
foreach ($base in ".claude\skills", ".agents\skills") {
  $target = Join-Path $Proyek $base
  New-Item -ItemType Directory -Force $target | Out-Null
  Get-ChildItem (Join-Path $PSScriptRoot "skills") -Directory | ForEach-Object {
    $d = Join-Path $target $_.Name
    if (Test-Path $d) { "lewati  $d" } else { Copy-Item $_.FullName $d -Recurse; "pasang  $d" }
  }
}
foreach ($f in "AGENTS.md", "CLAUDE.md") {
  $d = Join-Path $Proyek $f
  if (Test-Path $d) { "$f sudah ada: gabungkan secara manual" }
  else { Copy-Item (Join-Path $PSScriptRoot "AGENTS.md") $d }
}
