# Connects this Windows laptop to the owner's Telegram assistant. No administrator rights needed.
#
#   -Install -Server user@host   sets it up and starts it now and at every sign-in
#   -Remove                      stops it and removes everything it added
#   -Run                         keeps the connection (started by Windows, not by hand)
#
# The laptop opens the connection itself, so no port on it is open to anyone.
param([switch]$Install, [switch]$Remove, [switch]$Run, [string]$Server, [string]$HostKey,
      [string]$Ssh = 'ssh.exe', [string]$Driver, [switch]$Once)
$ErrorActionPreference = 'Stop'
$DriverVersion = '0.87.0'
# From the release's own SHA256SUMS. A new version needs its new sums here; any other file is refused.
$DriverSha256 = @{
    'windows-x86_64' = '3318de3886c23a0724a31b163daf24260e8ccce78384299cb0e58ad6ea4bd03b'
    'windows-arm64'  = '9f7c5beb86cb3dc838485ddb5a57bfaff46371f30893a62a574a2ca85da69eb0'
}
$AppData = if ($env:LOCALAPPDATA) { $env:LOCALAPPDATA } else { $env:HOME }
$Dir = Join-Path $AppData 'TelegramAssistant'
$Log = Join-Path $Dir 'link.log'
$PidFile = Join-Path $Dir 'link.pid'
$RunKey = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'

function Write-Log($Text) {
    if ((Test-Path $Log) -and (Get-Item $Log).Length -gt 1MB) { Move-Item $Log "$Log.old" -Force }
    Add-Content $Log "$(Get-Date -Format s) $Text"
}

function Start-Piped($File, $Arguments) {
    $info = New-Object System.Diagnostics.ProcessStartInfo $File, $Arguments
    $info.UseShellExecute = $false; $info.CreateNoWindow = $true
    $info.RedirectStandardInput = $true; $info.RedirectStandardOutput = $true
    $info.EnvironmentVariables['CUA_TELEMETRY_ENABLED'] = '0'
    $info.EnvironmentVariables['CUA_DRIVER_RS_TELEMETRY_ENABLED'] = '0'
    [System.Diagnostics.Process]::Start($info)
}

# Passes bytes both ways between the driver and the server until one of them ends.
function Connect-Once($Link, $Tool) {
    $ends = @(
        @{ From = $Link.StandardOutput.BaseStream; To = $Tool.StandardInput.BaseStream; Buffer = New-Object byte[] 65536 },
        @{ From = $Tool.StandardOutput.BaseStream; To = $Link.StandardInput.BaseStream; Buffer = New-Object byte[] 65536 })
    foreach ($e in $ends) { $e.Task = $e.From.ReadAsync($e.Buffer, 0, 65536) }
    while ($true) {
        $e = $ends[[System.Threading.Tasks.Task]::WaitAny(@($ends[0].Task, $ends[1].Task))]
        $count = $e.Task.GetAwaiter().GetResult()
        if ($count -eq 0) { return }
        $e.To.Write($e.Buffer, 0, $count); $e.To.Flush()
        $e.Task = $e.From.ReadAsync($e.Buffer, 0, 65536)
    }
}

# Once a day: what the assistant learned and remembers, so a lost server does not lose it. Keeps 14 copies.
function Save-Backup($SshArgs) {
    $folder = Join-Path $Dir 'backup'
    $file = Join-Path $folder "learned-$(Get-Date -Format yyyy-MM-dd).tar.gz"
    if (Test-Path $file) { return }
    New-Item $folder -ItemType Directory -Force | Out-Null
    $link = Start-Piped $Ssh "$SshArgs backup"
    $link.StandardInput.Close()
    $out = [IO.File]::Create("$file.part")
    try { $link.StandardOutput.BaseStream.CopyTo($out) } finally { $out.Dispose() }
    $link.WaitForExit()
    if ($link.ExitCode -ne 0 -or (Get-Item "$file.part").Length -eq 0) { throw "backup failed, code $($link.ExitCode)" }
    Move-Item "$file.part" $file -Force
    Get-ChildItem $folder -Filter 'learned-*.tar.gz' | Sort-Object Name -Descending | Select-Object -Skip 14 | Remove-Item
}

# Takes the driver straight from its release, because the vendor's install script runs further code from the internet.
function Install-Driver {
    $arch = if ($env:PROCESSOR_ARCHITECTURE -eq 'ARM64') { 'windows-arm64' } else { 'windows-x86_64' }
    $name = "cua-driver-rs-$DriverVersion-$arch-cli"
    $zip = Join-Path $Dir 'driver.zip'
    $folder = Join-Path $Dir 'driver'
    $ProgressPreference = 'SilentlyContinue'
    [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
    try {
        Invoke-WebRequest "https://github.com/trycua/cua/releases/download/cua-driver-rs-v$DriverVersion/$name.zip" -OutFile $zip -UseBasicParsing
        $sum = (Get-FileHash $zip -Algorithm SHA256).Hash
        if ($sum -ne $DriverSha256[$arch]) { throw "The driver file is not the expected one (sha256 $sum). Nothing was installed." }
        if (Test-Path $folder) { Remove-Item $folder -Recurse -Force }
        Expand-Archive $zip $folder
    } finally { if (Test-Path $zip) { Remove-Item $zip -Force } }
    Join-Path (Join-Path $folder $name) 'cua-driver.exe'
}

function Stop-Link {
    if (-not (Test-Path $PidFile)) { return }
    $old = Get-CimInstance Win32_Process -Filter "ProcessId=$([int](Get-Content $PidFile))"
    if ($old -and $old.CommandLine -like '*assistant-laptop.ps1*') {
        Get-CimInstance Win32_Process -Filter "ParentProcessId=$($old.ProcessId)" | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
        Stop-Process -Id $old.ProcessId -Force
    }
    Remove-Item $PidFile
}

if ($Run) {
    Set-Content $PidFile $PID
    $config = Get-Content (Join-Path $Dir 'config.json') -Raw | ConvertFrom-Json
    $sshArgs = '-T -i "{0}" -o IdentitiesOnly=yes -o BatchMode=yes -o StrictHostKeyChecking=yes -o UserKnownHostsFile="{1}" -o HostKeyAlias=assistant-server -o ServerAliveInterval=15 -o ServerAliveCountMax=3 -o ConnectTimeout=15 {2}' -f `
        (Join-Path $Dir 'key'), (Join-Path $Dir 'known_hosts'), $config.server
    $wait = 2
    while ($true) {
        try { Save-Backup $sshArgs } catch { Write-Log "backup: $($_.Exception.Message)" }
        $link = $null; $tool = $null; $started = Get-Date
        try {
            $link = Start-Piped $Ssh $sshArgs
            $tool = Start-Piped $config.driver 'mcp --foreground'
            Connect-Once $link $tool
            Write-Log 'connection ended'
        } catch { Write-Log "error: $($_.Exception.Message)" }
        finally {
            foreach ($p in $link, $tool) { if ($p -and -not $p.HasExited) { try { $p.Kill() } catch { Write-Log "could not stop $($p.Id)" } } }
        }
        if ($Once) { return }
        # Short wait after a connection that worked, longer while the server is off.
        $wait = if (((Get-Date) - $started).TotalSeconds -gt 30) { 3 } else { [Math]::Min($wait * 2, 60) }
        Start-Sleep $wait
    }
}

if ($Remove) {
    Stop-Link
    Remove-ItemProperty $RunKey TelegramAssistant -ErrorAction SilentlyContinue
    if (Test-Path $Dir) { Remove-Item $Dir -Recurse -Force }
    'Removed.'
    return
}

if ($Install) {
    if ($Server -notmatch '^[\w.-]+@[\w.:-]+$') { throw 'Give -Server user@host' }
    if ($HostKey -notmatch '^ssh-ed25519 [A-Za-z0-9+/=]+$') { throw 'Give -HostKey "ssh-ed25519 AAAA..." from the server' }
    New-Item $Dir -ItemType Directory -Force | Out-Null
    Stop-Link
    if (-not $Driver) {
        $Driver = Install-Driver
    }
    Copy-Item $PSCommandPath (Join-Path $Dir 'assistant-laptop.ps1') -Force
    @{ server = $Server; driver = $Driver } | ConvertTo-Json | Set-Content (Join-Path $Dir 'config.json') -Encoding UTF8
    Set-Content (Join-Path $Dir 'known_hosts') "assistant-server $HostKey" -Encoding ASCII
    $key = Join-Path $Dir 'key'
    if (-not (Test-Path $key)) { cmd /c "ssh-keygen -q -t ed25519 -N `"`" -C telegram-assistant-laptop -f `"$key`"" }
    $command = 'conhost.exe --headless powershell.exe -NoProfile -ExecutionPolicy Bypass -File "{0}" -Run' -f (Join-Path $Dir 'assistant-laptop.ps1')
    Set-ItemProperty $RunKey TelegramAssistant $command
    'Public key for the server:'
    Get-Content "$key.pub"
    "Start it now with: Start-Process conhost.exe '$($command.Substring(12))'"
}
