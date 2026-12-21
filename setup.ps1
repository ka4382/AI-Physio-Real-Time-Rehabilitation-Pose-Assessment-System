[CmdletBinding()]
param([switch]$Dev, [switch]$BrowserTests)
$ErrorActionPreference = 'Stop'
Push-Location -LiteralPath $PSScriptRoot
try {
    $Python = Join-Path $PSScriptRoot '.studio\Scripts\python.exe'
    if (-not (Get-Command npm.cmd -ErrorAction SilentlyContinue)) {
        throw 'Install Node.js 24 LTS with npm, reopen PowerShell and run setup again.'
    }
    if (-not (Test-Path -LiteralPath $Python)) {
        if (Get-Command py.exe -ErrorAction SilentlyContinue) {
            py.exe -3.11 -m venv .studio
        } else {
            python.exe -m venv .studio
        }
        if ($LASTEXITCODE) { throw 'Install Python 3.11, including venv.' }
    }
    & $Python -c "import sys; sys.exit(sys.version_info[:2] != (3, 11))"
    if ($LASTEXITCODE) { throw 'Use a Python 3.11 virtual environment in .studio.' }
    $Dependencies = if ($Dev -or $BrowserTests) { 'backend/requirements-dev.txt' } else { 'backend/requirements.txt' }
    Write-Host 'Installing isolated Python packages...'
    & $Python -m pip install --disable-pip-version-check -r $Dependencies
    if ($LASTEXITCODE) { throw 'Python dependency installation failed.' }
    & $Python -m pip check
    if ($LASTEXITCODE) { throw 'Python package compatibility check failed.' }
    Write-Host 'Installing locked frontend packages...'
    npm.cmd --prefix frontend ci --include=dev --no-audit --no-fund
    if ($LASTEXITCODE) { throw 'npm ci failed. Check your Node version and network.' }
    & $Python scripts/assets.py
    if ($LASTEXITCODE) { throw 'Local vision assets could not be verified.' }
    npm.cmd --prefix frontend run build
    if ($LASTEXITCODE) { throw 'Frontend build failed.' }
    if ($BrowserTests) {
        & '.\frontend\node_modules\.bin\playwright.cmd' install chromium --only-shell
        if ($LASTEXITCODE) { throw 'Chromium installation failed.' }
    }
    Write-Host 'AI-Physio is ready. Run .\start.ps1'
} finally {
    Pop-Location
}
