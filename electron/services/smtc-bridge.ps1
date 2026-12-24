# Persistent Windows SMTC (GlobalSystemMediaTransportControls) JSON-lines bridge
# Invoked by electron/services/mediaBridge.js with UTF-8 stdin/stdout.
$ErrorActionPreference = 'SilentlyContinue'

[Console]::InputEncoding  = [System.Text.Encoding]::UTF8
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

Add-Type -AssemblyName System.Runtime.WindowsRuntime

$asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
  $_.Name -eq 'AsTask' -and
  $_.GetParameters().Count -eq 1 -and
  $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
})[0]

function Await-WinRT($WinRtTask, $ResultType) {
  $asTask = $asTaskGeneric.MakeGenericMethod($ResultType)
  $netTask = $asTask.Invoke($null, @($WinRtTask))
  if (-not $netTask.Wait(4000)) { return $null }
  return $netTask.Result
}

[Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType = WindowsRuntime] | Out-Null
[Windows.Storage.Streams.IRandomAccessStreamWithContentType, Windows.Storage.Streams, ContentType = WindowsRuntime] | Out-Null
[Windows.Storage.Streams.IInputStream, Windows.Storage.Streams, ContentType = WindowsRuntime] | Out-Null

$asStreamForReadMethod = [System.IO.WindowsRuntimeStreamExtensions].GetMethod('AsStreamForRead', [type[]]@([Windows.Storage.Streams.IInputStream]))

$mgr = Await-WinRT ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager])
if ($null -eq $mgr) {
  $err = @{ type = 'error'; message = 'SMTC manager unavailable' } | ConvertTo-Json -Compress
  [Console]::Out.WriteLine($err)
  [Console]::Out.Flush()
  exit 1
}

$thumbCache = @{}
$thumbOrder = New-Object 'System.Collections.Generic.Queue[string]'
$MAX_THUMBS = 8
$MAX_THUMB_BYTES = 262144
$sentThumbKeys = @{}
$cachedWindowHints = @()
$lastSessionHintSig = ''
$pollsSinceHints = 99
$pollingPaused = $false

function Detect-ImageMime([byte[]]$bytes) {
  if ($null -eq $bytes -or $bytes.Length -lt 12) { return 'image/png' }
  if ($bytes[0] -eq 0x89 -and $bytes[1] -eq 0x50 -and $bytes[2] -eq 0x4E -and $bytes[3] -eq 0x47) { return 'image/png' }
  if ($bytes[0] -eq 0xFF -and $bytes[1] -eq 0xD8 -and $bytes[2] -eq 0xFF) { return 'image/jpeg' }
  if ($bytes[0] -eq 0x47 -and $bytes[1] -eq 0x49 -and $bytes[2] -eq 0x46) { return 'image/gif' }
  if ($bytes[0] -eq 0x52 -and $bytes[1] -eq 0x49 -and $bytes[2] -eq 0x46 -and $bytes[3] -eq 0x46 -and $bytes[8] -eq 0x57 -and $bytes[9] -eq 0x45 -and $bytes[10] -eq 0x42 -and $bytes[11] -eq 0x50) { return 'image/webp' }
  return 'image/png'
}

function Get-ThumbnailDataUrl($sessionKey, $thumbRef) {
  if ($null -eq $thumbRef -or $null -eq $asStreamForReadMethod) { return $null }
  if ($thumbCache.ContainsKey($sessionKey)) { return $thumbCache[$sessionKey] }
  $netStream = $null
  $ms = $null
  try {
    $winrtStream = Await-WinRT ($thumbRef.OpenReadAsync()) ([Windows.Storage.Streams.IRandomAccessStreamWithContentType])
    if ($null -eq $winrtStream) { return $null }
    $netStream = $asStreamForReadMethod.Invoke($null, @($winrtStream))
    if ($null -eq $netStream) { return $null }
    $ms = New-Object System.IO.MemoryStream
    $netStream.CopyTo($ms)
    if ($ms.Length -le 0 -or $ms.Length -gt $MAX_THUMB_BYTES) { return $null }
    $bytes = $ms.ToArray()
    $ctype = Detect-ImageMime $bytes
    $b64 = [Convert]::ToBase64String($bytes)
    $dataUrl = "data:$ctype;base64,$b64"
    # Ring-evict oldest entries to cap memory cleanly
    while ($thumbCache.Count -ge $MAX_THUMBS -and $thumbOrder.Count -gt 0) {
      $evictKey = $thumbOrder.Dequeue()
      if ($thumbCache.ContainsKey($evictKey)) { $thumbCache.Remove($evictKey) }
      if ($sentThumbKeys.ContainsKey($evictKey)) { $sentThumbKeys.Remove($evictKey) }
    }
    $thumbCache[$sessionKey] = $dataUrl
    $thumbOrder.Enqueue($sessionKey)
    return $dataUrl
  } catch {
    return $null
  } finally {
    if ($null -ne $ms) { try { $ms.Dispose() } catch {} }
    if ($null -ne $netStream) { try { $netStream.Dispose() } catch {} }
  }
}

$enumWinCode = @'
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;

public static class SdWinHints {
  private delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);

  [DllImport("user32.dll")]
  private static extern bool EnumWindows(EnumWindowsProc enumProc, IntPtr lParam);

  [DllImport("user32.dll")]
  private static extern bool IsWindowVisible(IntPtr hWnd);

  [DllImport("user32.dll", CharSet = CharSet.Unicode)]
  private static extern int GetWindowText(IntPtr hWnd, StringBuilder lpString, int nMaxCount);

  [DllImport("user32.dll")]
  private static extern int GetWindowTextLength(IntPtr hWnd);

  [DllImport("user32.dll")]
  private static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);

  private static readonly HashSet<string> AllowedProcs = new HashSet<string>(StringComparer.OrdinalIgnoreCase) {
    "brave", "chrome", "msedge", "firefox", "opera", "vivaldi", "Spotify"
  };

  public static List<string[]> ListVisibleTitles() {
    var result = new List<string[]>();
    var procCache = new Dictionary<uint, string>();
    EnumWindows((hWnd, lParam) => {
      if (!IsWindowVisible(hWnd)) return true;
      int len = GetWindowTextLength(hWnd);
      if (len <= 0 || len > 512) return true;
      uint pid;
      GetWindowThreadProcessId(hWnd, out pid);
      string procName;
      if (!procCache.TryGetValue(pid, out procName)) {
        try { procName = Process.GetProcessById((int)pid).ProcessName; } catch { procName = ""; }
        procCache[pid] = procName;
      }
      if (!AllowedProcs.Contains(procName)) return true;
      var sb = new StringBuilder(len + 1);
      GetWindowText(hWnd, sb, sb.Capacity);
      string title = sb.ToString();
      if (!string.IsNullOrWhiteSpace(title)) {
        result.Add(new[] { procName, title });
      }
      return true;
    }, IntPtr.Zero);
    return result;
  }
}
'@
try { Add-Type -TypeDefinition $enumWinCode -ErrorAction SilentlyContinue | Out-Null } catch {}

function Get-BrowserWindowHints {
  $hints = @()
  try {
    if ([type]::GetType('SdWinHints', $false)) {
      $rows = [SdWinHints]::ListVisibleTitles()
      foreach ($row in $rows) {
        $hints += @{
          proc  = [string]$row[0]
          title = [string]$row[1]
        }
      }
      return $hints
    }
  } catch {}
  try {
    $procs = Get-Process -ErrorAction SilentlyContinue | Where-Object {
      $_.MainWindowTitle -and ($_.ProcessName -match '^(brave|chrome|msedge|firefox|opera|vivaldi|Spotify)$')
    }
    foreach ($p in $procs) {
      $hints += @{
        proc  = [string]$p.ProcessName
        title = [string]$p.MainWindowTitle
      }
    }
  } catch {}
  return $hints
}

function Build-Snapshot([bool]$forceHints = $false, [bool]$forceThumbs = $false) {
  $sessions = @()
  $anyPlaying = $false
  $currentSession = $null
  try { $currentSession = $mgr.GetCurrentSession() } catch {}
  $currentAppId = if ($currentSession) { [string]$currentSession.SourceAppUserModelId } else { '' }
  $allSessions = $null
  try { $allSessions = $mgr.GetSessions() } catch {}

  $hintSigParts = @()
  if ($forceThumbs) { $sentThumbKeys.Clear() }

  if ($allSessions) {
    $idx = 0
    foreach ($s in $allSessions) {
      $appId = [string]$s.SourceAppUserModelId
      $sid = "$appId#$idx"
      $idx++

      $props = $null
      try {
        $props = Await-WinRT ($s.TryGetMediaPropertiesAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties])
      } catch {}

      $pb = $null
      $tl = $null
      try { $pb = $s.GetPlaybackInfo() } catch {}
      try { $tl = $s.GetTimelineProperties() } catch {}

      $title  = if ($props -and $props.Title)  { [string]$props.Title }  else { '' }
      $artist = if ($props -and $props.Artist) { [string]$props.Artist } else { '' }
      $album  = if ($props -and $props.AlbumTitle) { [string]$props.AlbumTitle } else { '' }
      $status = if ($pb) { [string]$pb.PlaybackStatus } else { 'Closed' }
      if ($status -eq 'Playing') { $anyPlaying = $true }
      $controls = if ($pb) { $pb.Controls } else { $null }

      $posSec = if ($tl) { [math]::Round([math]::Max(0, $tl.Position.TotalSeconds), 1) } else { 0 }
      $endSec = if ($tl) { [math]::Round([math]::Max(0, $tl.EndTime.TotalSeconds), 1) } else { 0 }
      $startSec = if ($tl) { [math]::Round([math]::Max(0, $tl.StartTime.TotalSeconds), 1) } else { 0 }
      $durationSec = [math]::Max(0, ($endSec - $startSec))
      $elapsedSec  = [math]::Max(0, ($posSec - $startSec))

      $hintSigParts += "$appId|$title"
      $thumbKey = "$appId|$title|$artist|$album"
      $thumb = $null
      if ($props -and $props.Thumbnail -and (-not $sentThumbKeys.ContainsKey($thumbKey))) {
        $thumb = Get-ThumbnailDataUrl $thumbKey $props.Thumbnail
        if ($null -ne $thumb) {
          $sentThumbKeys[$thumbKey] = $true
        }
      }

      $sessions += @{
        id               = $sid
        appId            = $appId
        isCurrent        = ($appId -eq $currentAppId)
        status           = $status
        title            = $title
        artist           = $artist
        album            = $album
        positionSec      = [math]::Round($elapsedSec, 1)
        durationSec      = [math]::Round($durationSec, 1)
        canPlayPause     = if ($controls) { [bool]($controls.IsPauseEnabled -or $controls.IsPlayEnabled -or $controls.IsPlayPauseToggleEnabled) } else { $true }
        canNext          = if ($controls) { [bool]$controls.IsNextEnabled } else { $false }
        canPrev          = if ($controls) { [bool]$controls.IsPreviousEnabled } else { $false }
        canSeek          = if ($controls) { [bool]$controls.IsPlaybackPositionEnabled } else { $false }
        thumbnailKey     = $thumbKey
        thumbnailDataUrl = $thumb
      }
    }
  }

  # Refresh Get-Process browser hints only when active, and when sessions change, forced, or every ~6 polls
  if (-not $script:pollingPaused) {
    $hintSig = ($hintSigParts -join ';;')
    $script:pollsSinceHints++
    if ($forceHints -or ($hintSig -ne $script:lastSessionHintSig) -or ($script:pollsSinceHints -ge 6)) {
      $script:cachedWindowHints = @(Get-BrowserWindowHints)
      $script:lastSessionHintSig = $hintSig
      $script:pollsSinceHints = 0
    }
  }

  $payload = @{
    type        = 'state'
    timestamp   = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
    anyPlaying  = $anyPlaying
    sessions    = $sessions
    windowHints = $script:cachedWindowHints
  }
  return @{
    json       = ($payload | ConvertTo-Json -Depth 6 -Compress)
    anyPlaying = $anyPlaying
  }
}

function Find-Session($targetId) {
  $allSessions = $null
  try { $allSessions = $mgr.GetSessions() } catch { return $null }
  if (-not $allSessions -or $allSessions.Count -eq 0) { return $null }

  if ($targetId) {
    $idx = 0
    $appFallback = $null
    foreach ($s in $allSessions) {
      $appId = [string]$s.SourceAppUserModelId
      $sid = "$appId#$idx"
      if ($sid -eq $targetId) {
        return $s
      }
      if ($null -eq $appFallback -and $appId -eq $targetId) {
        $appFallback = $s
      }
      $idx++
    }
    if ($null -ne $appFallback) { return $appFallback }
  }
  try {
    $cur = $mgr.GetCurrentSession()
    if ($cur) { return $cur }
  } catch {}
  return $allSessions[0]
}

function Handle-Command($line) {
  if ([string]::IsNullOrWhiteSpace($line)) { return $true }
  try {
    $cmdObj = $line | ConvertFrom-Json
  } catch {
    return $true
  }
  $cmd = [string]$cmdObj.cmd
  if ($cmd -eq 'quit') { return @{ keepRunning = $false; forceEmit = $false } }
  if ($cmd -eq 'pausePoll') {
    $script:pollingPaused = $true
    return @{ keepRunning = $true; forceEmit = $false }
  }
  if ($cmd -eq 'resumePoll') {
    $script:pollingPaused = $false
    return @{ keepRunning = $true; forceEmit = $true }
  }
  if ($cmd -eq 'poll') { return @{ keepRunning = $true; forceEmit = $true } }

  $session = Find-Session ([string]$cmdObj.sessionId)
  if ($null -eq $session) { return @{ keepRunning = $true; forceEmit = $true } }

  try {
    switch ($cmd) {
      'playPause' { [void](Await-WinRT ($session.TryTogglePlayPauseAsync()) ([bool])) }
      'play'      { [void](Await-WinRT ($session.TryPlayAsync()) ([bool])) }
      'pause'     { [void](Await-WinRT ($session.TryPauseAsync()) ([bool])) }
      'next'      { [void](Await-WinRT ($session.TrySkipNextAsync()) ([bool])) }
      'prev'      { [void](Await-WinRT ($session.TrySkipPreviousAsync()) ([bool])) }
      'stop'      { [void](Await-WinRT ($session.TryStopAsync()) ([bool])) }
      'seek'      {
        $sec = [double]$cmdObj.seconds
        if ($sec -ge 0) {
          $tl = $session.GetTimelineProperties()
          $baseTicks = if ($tl) { $tl.StartTime.Ticks } else { [int64]0 }
          $targetTicks = $baseTicks + [int64]([math]::Round($sec * 10000000))
          [void](Await-WinRT ($session.TryChangePlaybackPositionAsync($targetTicks)) ([bool]))
        }
      }
    }
  } catch {}
  return @{ keepRunning = $true; forceEmit = $true }
}

# Initial emit
$initialSnap = Build-Snapshot $true $true
[Console]::Out.WriteLine($initialSnap.json)
[Console]::Out.Flush()

$readTask = [Console]::In.ReadLineAsync()
$lastPoll = [DateTime]::UtcNow
$lastAnyPlaying = [bool]$initialSnap.anyPlaying
$running = $true

while ($running) {
  $forceEmit = $false

  $waitMs = if ($script:pollingPaused) { 5000 } elseif ($lastAnyPlaying) { 500 } else { 1000 }
  try { [void]$readTask.Wait($waitMs) } catch {}

  if ($readTask.IsCompleted) {
    $line = $null
    try { $line = $readTask.Result } catch { break }
    if ($null -eq $line) { break }
    $cmdRes = Handle-Command $line
    $running = [bool]$cmdRes.keepRunning
    if (-not $running) { break }
    $forceEmit = [bool]$cmdRes.forceEmit
    $readTask = [Console]::In.ReadLineAsync()
    if ($forceEmit) { Start-Sleep -Milliseconds 60 }
  }

  $pollIntervalMs = if ($script:pollingPaused) { 15000 } elseif ($lastAnyPlaying) { 1500 } else { 3000 }
  $elapsed = ([DateTime]::UtcNow - $lastPoll).TotalMilliseconds
  if ($forceEmit -or $elapsed -ge $pollIntervalMs) {
    $snap = Build-Snapshot $forceEmit $false
    $lastAnyPlaying = [bool]$snap.anyPlaying
    [Console]::Out.WriteLine($snap.json)
    [Console]::Out.Flush()
    $lastPoll = [DateTime]::UtcNow
  }
}
