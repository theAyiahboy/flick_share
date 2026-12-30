# Exercise the launcher's network decisions without starting a server or changing Windows.
$ErrorActionPreference = 'Stop'
$file = Join-Path $PSScriptRoot '..\scripts\Start-PhonePairing.ps1'
$tokens = $null
$parseErrors = $null
$script = [Management.Automation.Language.Parser]::ParseFile($file, [ref]$tokens, [ref]$parseErrors)
if ($parseErrors.Count) { throw 'The phone pairing launcher failed to parse.' }
foreach ($name in 'Get-PairingCategory', 'Get-WifiKey', 'Get-PairingLinkState') {
    $function = $script.Find({
        param($node)
        $node -is [Management.Automation.Language.FunctionDefinitionAst] -and $node.Name -eq $name
    }, $false)
    if (-not $function) { throw "Missing function $name" }
    . ([scriptblock]::Create($function.Extent.Text))
}

$homeProfile = [pscustomobject]@{ InstanceID = 'first'; Name = 'sample'; NetworkCategory = [uint32]1 }
$other = [pscustomobject]@{ InstanceID = 'second'; Name = 'sample'; NetworkCategory = [uint32]1 }
$expected = Get-WifiKey $homeProfile
function Assert-LinkState($Network, [bool]$HasAddress, [string]$State) {
    if ((Get-PairingLinkState $Network $expected $HasAddress) -ne $State) {
        throw "Expected $State for simulated network"
    }
}

Assert-LinkState $homeProfile $true 'Ready'
Assert-LinkState $null $false 'Offline'
Assert-LinkState $homeProfile $false 'Offline'
Assert-LinkState $homeProfile $true 'Ready'
Assert-LinkState $other $true 'Changed'
$homeProfile.NetworkCategory = 0
Assert-LinkState $homeProfile $true 'NotPrivate'
$homeProfile.NetworkCategory = 2
Assert-LinkState $homeProfile $true 'NotPrivate'
Write-Output 'Passed offline checks for the original network, an outage, reconnection, a changed network and non-private profiles.'
