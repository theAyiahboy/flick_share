# Launch from an ordinary PowerShell window on a trusted home Wi-Fi network.
# The UAC process only manages the temporary network rule. Django stays unelevated.
[CmdletBinding(SupportsShouldProcess, DefaultParameterSetName='Timed')]
param(
    [Parameter(Mandatory,ParameterSetName='Timed')]
    [Parameter(Mandatory,ParameterSetName='Continuous')][ipaddress]$Address,
    [switch]$AllowHomeWifi,
    [switch]$Https,
    [Parameter(ParameterSetName='Timed')][ValidateRange(1,30)][int]$Minutes = 30,
    [Parameter(Mandatory,ParameterSetName='Continuous')][switch]$UntilStopped,
    [Parameter(Mandatory,ParameterSetName='Stop')][switch]$Stop,
    [ValidatePattern('^[A-F0-9]{64}$')][string]$ProfileKey,
    [int]$WatchProcess,
    [guid]$RuleId,
    [string]$Program
)
$ErrorActionPreference = 'Stop'
# Only the unelevated launcher listens for the current user's local stop signal.
# This does not expose a shutdown endpoint to devices on the Wi-Fi network.
$stopName = 'Local\FlickShare-Phone-' + [Security.Principal.WindowsIdentity]::GetCurrent().User.Value
if ($Stop) {
    if (-not $PSCmdlet.ShouldProcess('Flick Share', 'End the home Wi-Fi session')) { return }
    try { $eventHandle = [Threading.EventWaitHandle]::OpenExisting($stopName) }
    catch [Threading.WaitHandleCannotBeOpenedException] {
        Write-Output 'No Flick Share Wi-Fi launcher is running in this Windows session.'
        return
    }
    try { [void]$eventHandle.Set() } finally { $eventHandle.Dispose() }
    Write-Output 'Stop requested. Keep Wi-Fi connected while Windows restores the original profile.'
    return
}

function Test-PairingWindow([bool]$Continuous, [datetime]$Deadline, [double]$Elapsed, [int]$Limit) {
    return $Continuous -or ([DateTime]::UtcNow -lt $Deadline -and $Elapsed -lt $Limit)
}

$ip = $Address.IPAddressToString
if ($ip -notmatch '^(10\.|192\.168\.|172\.(1[6-9]|2[0-9]|3[01])\.)') {
    throw 'Use the laptop IPv4 address on a trusted private Wi-Fi network.'
}
if (-not $AllowHomeWifi) {
    throw 'Specify -AllowHomeWifi only on your trusted home Wi-Fi.'
}
$adapter = Get-NetIPAddress -IPAddress $ip -AddressFamily IPv4 -AddressState Preferred
if (@($adapter).Count -ne 1 -or $adapter.PrefixLength -lt 24 -or $adapter.PrefixLength -gt 30) {
    throw 'Choose a single active home interface with a subnet of /24 through /30.'
}
$index = $adapter.InterfaceIndex
function Get-PairingNetworkProfile([int]$InterfaceIndex) {
    # The filtered networking cmdlet can intermittently return no result.
    # Read the same Windows profile directly before treating it as a disconnect.
    try {
        $found = @(Get-NetConnectionProfile -InterfaceIndex $InterfaceIndex -ErrorAction Stop)
        if ($found.Count -eq 1) { return $found[0] }
    } catch { }
    try {
        $found = @(Get-CimInstance -Namespace root/StandardCimv2 -ClassName MSFT_NetConnectionProfile -Filter "InterfaceIndex=$InterfaceIndex" -ErrorAction Stop)
        if ($found.Count -eq 1) { return $found[0] }
    } catch { }
    return $null
}

function Get-PairingCategory($Connection) {
    # NetConnection returns an enum. The raw CIM provider returns a UInt32.
    if ($null -eq $Connection.NetworkCategory) { return 'Unknown' }
    switch ([int]$Connection.NetworkCategory) {
        0 { return 'Public' }
        1 { return 'Private' }
        default { return 'Other' }
    }
}

function Test-PairingAddress([string]$InterfaceId, [string]$Address) {
    try {
        foreach ($nic in [Net.NetworkInformation.NetworkInterface]::GetAllNetworkInterfaces()) {
            if ($nic.Id -eq $InterfaceId -and $nic.OperationalStatus -eq 'Up') {
                return $nic.GetIPProperties().UnicastAddresses.Address.IPAddressToString -contains $Address
            }
        }
    } catch [Net.NetworkInformation.NetworkInformationException] { return $false }
    return $false
}

$profile = Get-PairingNetworkProfile $index
if (@($profile).Count -ne 1 -or (Get-PairingCategory $profile) -notin @('Public','Private')) {
    throw 'A single non-domain network profile is required.'
}
function Get-WifiKey($Connection) {
    $sha = [System.Security.Cryptography.SHA256]::Create()
    try {
        $bytes = [Text.Encoding]::UTF8.GetBytes($Connection.InstanceID + '|' + $Connection.Name)
        return [BitConverter]::ToString($sha.ComputeHash($bytes)).Replace('-', '')
    } finally { $sha.Dispose() }
}
$key = Get-WifiKey $profile
if ($ProfileKey -and $key -ne $ProfileKey) { throw 'The selected network changed. Check the Wi-Fi address.' }
$interfaceId = (Get-NetAdapter -InterfaceIndex $index).InterfaceGuid
if (-not (Test-PairingAddress $interfaceId $ip)) { throw 'The selected Wi-Fi address is no longer active.' }

function Get-PairingLinkState($Connection, [string]$ExpectedKey, [bool]$HasAddress) {
    if (-not $Connection) { return 'Offline' }
    if ((Get-WifiKey $Connection) -ne $ExpectedKey) { return 'Changed' }
    if ((Get-PairingCategory $Connection) -ne 'Private') { return 'NotPrivate' }
    if (-not $HasAddress) { return 'Offline' }
    return 'Ready'
}

$bytes = $Address.GetAddressBytes()
$bytes[3] = $bytes[3] -band (256 - [Math]::Pow(2,32 - $adapter.PrefixLength))
$subnet = ($bytes -join '.') + '/' + $adapter.PrefixLength
$admin = [Security.Principal.WindowsPrincipal]::new([Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)

if ($WatchProcess) {
    # Never run Python or load project settings in this elevated branch.
    if (-not $admin -or -not $ProfileKey -or -not $RuleId -or $Program -notmatch '^[A-Za-z]:\\[^"*?]+\\python\.exe$') {
        throw 'Invalid network guard arguments.'
    }
    $owner = Get-Process -Id $WatchProcess
    # Count time spent waiting for the UAC prompt against the original window.
    $endUtc = $owner.StartTime.ToUniversalTime().AddMinutes($Minutes)
    if (-not (Test-PairingWindow $UntilStopped $endUtc 0 $Minutes)) { throw 'The requested time window has elapsed.' }
    $ruleName = "FlickShare-Phone-$RuleId"
    $changed = $false
    $created = $false
    $exitReason = 0
    $timer = [Diagnostics.Stopwatch]::StartNew()
    try {
        if ((Get-PairingCategory $profile) -eq 'Public') {
            Set-NetConnectionProfile -InputObject $profile -NetworkCategory Private
            $changed = $true
        }
        $current = Get-PairingNetworkProfile $index
        if ((Get-WifiKey $current) -ne $key -or (Get-PairingCategory $current) -ne 'Private') {
            throw 'Private network unavailable.'
        }
        $params = @{
            Name = $ruleName
            DisplayName = 'Flick Share - temporary home pairing'
            Direction = 'Inbound'
            Action = 'Allow'
            Profile = 'Private'
            InterfaceAlias = $adapter.InterfaceAlias
            Program = $Program
            Protocol = 'TCP'
            LocalPort = 8001
            LocalAddress = $ip
            RemoteAddress = $subnet
        }
        New-NetFirewallRule @params | Out-Null
        $created = $true
        $paused = $false
        $differentSince = $null
        while (-not $owner.HasExited -and (Test-PairingWindow $UntilStopped $endUtc $timer.Elapsed.TotalMinutes $Minutes)) {
            Start-Sleep -Seconds 1
            # A radio dropout is recoverable. Suspend only this trial's rule.
            $current = Get-PairingNetworkProfile $index
            $state = Get-PairingLinkState $current $key (Test-PairingAddress $interfaceId $ip)
            if ($state -ne 'Ready') {
                if (-not $paused) { Disable-NetFirewallRule -Name $ruleName | Out-Null }
                $paused = $true
                # Windows can report an unidentified profile before it recognizes
                # a returning network. Never allow traffic on that profile.
                if ($state -eq 'Changed' -or $state -eq 'NotPrivate') {
                    if ($null -eq $differentSince) { $differentSince = $timer.Elapsed.TotalSeconds }
                    if ($timer.Elapsed.TotalSeconds - $differentSince -ge 15) {
                        $exitReason = if ($state -eq 'Changed') { 21 } else { 22 }
                        break
                    }
                }
                continue
            }
            $differentSince = $null
            if ($paused) {
                $returning = Get-NetIPAddress -InterfaceIndex $index -IPAddress $ip -AddressState Preferred -ErrorAction SilentlyContinue
                if (-not $returning -or $returning.PrefixLength -ne $adapter.PrefixLength) { continue }
                if ($owner.HasExited -or -not (Test-PairingWindow $UntilStopped $endUtc $timer.Elapsed.TotalMinutes $Minutes)) { break }
                Enable-NetFirewallRule -Name $ruleName | Out-Null
                $paused = $false
            }
        }
    } catch {
        $exitReason = 100 + $_.InvocationInfo.ScriptLineNumber
    } finally {
        if ($created) { Remove-NetFirewallRule -Name $ruleName -ErrorAction Continue }
        if ($changed) {
            # A missing status read must not also skip restoration. Only touch
            # the original connected profile and retry transient Windows errors.
            $restored = $false
            for ($attempt = 0; $attempt -lt 60; $attempt++) {
                $current = Get-PairingNetworkProfile $index
                if ($current -and (Get-WifiKey $current) -eq $key) {
                    if ((Get-PairingCategory $current) -eq 'Public') { $restored = $true; break }
                    if ((Get-PairingCategory $current) -ne 'Private') { break }
                    try { Set-NetConnectionProfile -InputObject $current -NetworkCategory Public -ErrorAction Stop } catch { }
                }
                Start-Sleep -Seconds 1
            }
            if (-not $restored) { $exitReason = 24 }
        }
    }
    exit $exitReason
}

if ($admin) { throw 'Start from a non-administrator PowerShell window.' }
if ($Https) {
    foreach ($file in 'phone.pem','phone-key.pem') {
        if (-not (Test-Path -LiteralPath (Join-Path $env:LOCALAPPDATA "FlickShare\TLS\$file") -PathType Leaf)) {
            throw 'Prepare the trusted local certificate first. See docs/HTTPS_DEVICE_TESTING.md.'
        }
    }
}
$endUtc = (Get-Process -Id $PID).StartTime.ToUniversalTime().AddMinutes($Minutes)
$root = Split-Path -Parent $PSScriptRoot
$python = Join-Path $root '.venv\Scripts\python.exe'
$program = & $python -B -c 'import sys; print(sys._base_executable)'
if ($LASTEXITCODE -ne 0 -or -not (Test-Path -LiteralPath $program -PathType Leaf)) {
    throw 'The project virtual environment is unavailable.'
}
if (Get-NetTCPConnection -LocalPort 8001 -State Listen -ErrorAction SilentlyContinue) {
    throw 'Port 8001 is busy. Stop the previous phone trial first.'
}
$duration = if ($UntilStopped) { 'until stopped' } else { "for up to $Minutes minutes" }
if (-not $PSCmdlet.ShouldProcess($ip, "Allow Python TCP 8001 from $subnet on this Private profile $duration")) { return }
$createdNew = $false
$stopSignal = [Threading.EventWaitHandle]::new($false, [Threading.EventResetMode]::ManualReset, $stopName, [ref]$createdNew)
if (-not $createdNew) {
    $stopSignal.Dispose()
    throw 'Another Wi-Fi launcher is already active.'
}

$id = [guid]::NewGuid()
$arguments = @('-NoProfile', '-ExecutionPolicy', 'RemoteSigned', '-File', ('"' + $PSCommandPath + '"'),
    '-Address', $ip, '-AllowHomeWifi', '-ProfileKey', $key, '-WatchProcess', $PID,
    '-RuleId', $id, '-Program', ('"' + $program + '"'))
if ($UntilStopped) { $arguments += '-UntilStopped' } else { $arguments += @('-Minutes', $Minutes) }
$guard = Start-Process -FilePath "$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe" -Verb RunAs -WindowStyle Hidden -ArgumentList $arguments -PassThru
$timer = [Diagnostics.Stopwatch]::StartNew()
$ruleName = "FlickShare-Phone-$id"
$ready = $false
while ($timer.Elapsed.TotalSeconds -lt 30) {
    if (Get-NetFirewallRule -Name $ruleName -PolicyStore ActiveStore -ErrorAction SilentlyContinue) {
        $ready = $true
        break
    }
    if ($guard.HasExited) { break }
    Start-Sleep -Milliseconds 500
}
if (-not $ready) { throw 'The scoped firewall rule was not activated. Check the Windows administrator prompt.' }
$env:ALLOWED_HOSTS = $ip
$env:PAIRING_LAN_HOST = $ip
$env:DEBUG = 'False'
$scheme = if ($Https) { 'https' } else { 'http' }
$serverArgs = if ($Https) {
    @('-B', '-m', 'scripts.phone_https')
} else {
    @('-B', 'manage.py', 'runserver', ($ip + ':8001'), '--noreload', '--insecure')
}
$server = Start-Process -FilePath $python -WorkingDirectory $root -WindowStyle Hidden -PassThru -ArgumentList $serverArgs
$listener = $null
try {
    for ($attempt = 0; $attempt -lt 30; $attempt++) {
        if ($server.HasExited) { throw 'Django stopped before it was ready.' }
        $socket = Get-NetTCPConnection -LocalAddress $ip -LocalPort 8001 -State Listen -ErrorAction SilentlyContinue
        if ($socket) {
            $worker = Get-CimInstance Win32_Process -Filter "ProcessId = $($socket.OwningProcess)"
            if ($worker.ProcessId -ne $server.Id -and $worker.ParentProcessId -ne $server.Id) {
                throw 'Another process owns the phone port.'
            }
            $listener = Get-Process -Id $worker.ProcessId
            break
        }
        Start-Sleep -Milliseconds 500
    }
    if (-not $listener) { throw 'Django did not bind the selected Wi-Fi address.' }
    Write-Host "Laptop  ${scheme}://$($ip):8001/receive/"
    Write-Host "Phone   ${scheme}://$($ip):8001/send/"
    Write-Host "Home Wi-Fi access is active $duration. Press Ctrl+C here or run the launcher with -Stop to end it."
    while (Test-PairingWindow $UntilStopped ($endUtc.AddSeconds(-2)) $timer.Elapsed.TotalMinutes $Minutes) {
        if ($stopSignal.WaitOne(2000)) { break }
        if ($guard.HasExited) {
            # The guard counts time at the Windows prompt against the limit.
            if ($guard.ExitCode -eq 0) { break }
            throw "The network guard stopped (code $($guard.ExitCode)). Verify the Wi-Fi profile."
        }
        if ($listener.HasExited) { throw 'The Django server exited.' }
    }
} finally {
    $stopSignal.Dispose()
    if ($listener -and -not $listener.HasExited) { Stop-Process -InputObject $listener }
    if (-not $server.HasExited) { Stop-Process -InputObject $server -ErrorAction SilentlyContinue }
}
