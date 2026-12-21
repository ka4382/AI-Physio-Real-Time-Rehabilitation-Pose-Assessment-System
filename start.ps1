[CmdletBinding()]
param()
$ErrorActionPreference = 'Stop'
Push-Location -LiteralPath $PSScriptRoot
try {
    $Python = Join-Path $PSScriptRoot '.studio\Scripts\python.exe'
    if (-not (Test-Path -LiteralPath $Python) -or -not (Test-Path -LiteralPath 'frontend/dist/index.html')) {
        throw 'Run .\setup.ps1 first.'
    }
    & $Python -u app.py
    if ($LASTEXITCODE) { throw 'AI-Physio stopped. See docs/TROUBLESHOOTING.md.' }
} finally {
    Pop-Location
}
