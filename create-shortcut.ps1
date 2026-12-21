# Creates a native Desktop shortcut for SignalDeck pointing to launch.vbs (windowless launcher)
$AppDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$Desktop = [Environment]::GetFolderPath("Desktop")
$ShortcutPath = Join-Path $Desktop "SignalDeck.lnk"
$IconPath = Join-Path $AppDir "assets\icon.ico"
$Launcher = Join-Path $AppDir "launch.vbs"

$WshShell = New-Object -ComObject WScript.Shell
$Shortcut = $WshShell.CreateShortcut($ShortcutPath)
$Shortcut.TargetPath = "wscript.exe"
$Shortcut.Arguments = "`"$Launcher`""
$Shortcut.WorkingDirectory = $AppDir
$Shortcut.Description = "SignalDeck — AI Benchmarks & Antigravity Tech News Mission Control"
if (Test-Path $IconPath) {
  $Shortcut.IconLocation = "$IconPath,0"
}
$Shortcut.Save()
Write-Host "Created Desktop shortcut: $ShortcutPath"
