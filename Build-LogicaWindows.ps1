param()
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
$vswhere = Join-Path ${env:ProgramFiles(x86)} 'Microsoft Visual Studio\Installer\vswhere.exe'
$vs = & $vswhere -latest -products '*' -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath
if (!$vs) { throw 'Visual Studio C++ Build Tools were not found.' }
$devShell = Join-Path $vs 'Common7\Tools\Launch-VsDevShell.ps1'
& $devShell -Arch amd64 -HostArch amd64 -SkipAutomaticLocation
npm.cmd ci --ignore-scripts --no-audit --no-fund
if ($LASTEXITCODE) { throw 'Dependency installation failed. See npm output above.' }
# Electron's locked node-gyp predates Visual Studio major version 18.
if ($env:VSCMD_VER -match '^18\.') {
    $finder = 'node_modules/@electron/node-gyp/lib/find-visualstudio.js'
    $source = Get-Content -LiteralPath $finder -Raw
    if ($source -notmatch 'versionMajor\s*===\s*17' -or !$source.Contains("'v143'")) {
        throw 'The locked Visual Studio detector changed. Review the VS 18 compatibility patch.'
    }
    $source = $source -replace '((?:ret\.)?versionMajor)\s*===\s*17', '($1 === 17 || $1 === 18)'
    $source = $source.Replace("'v143'", "'v145'")
    [IO.File]::WriteAllText((Resolve-Path -LiteralPath $finder).Path, $source)
}
node node_modules/electron/install.js
if ($LASTEXITCODE) { throw 'Electron download failed.' }
npm.cmd run postinstall
if ($LASTEXITCODE) { throw 'Electron native rebuild failed.' }
npm.cmd run dist:win -- --config.npmRebuild=false
if ($LASTEXITCODE) { throw 'Windows packaging failed. See build output above.' }


