# Trusted HTTPS for a Windows laptop and phone

## Choose the right test

The existing private HTTP launcher can demonstrate the **Send** button and encrypted peer data on a trusted home network with disposable samples. HTTP setup and JavaScript delivery are exposed to anyone who can tamper with that network. A phone visiting the laptop's HTTP address does not have a trusted secure context for motion. Loopback is local to each device. Use **HTTPS** for a physical sensor trial.

The opt-in `-Https` launcher uses Python's TLS server context and Django's threaded development server on the same single Wi-Fi address and TCP 8001, with debug disabled, restricted host, no admin, CSRF middleware, Secure CSRF and session cookies and the existing secure-on-HTTPS participant cookie. The server receives TLS itself and sets the WSGI scheme from that channel. No forwarded header, TLS bypass, public tunnel or production deployment. Keep Windows Firewall enabled. The temporary rule still uses the selected interface, home subnet, Python program and Private profile. Other Private-profile rules can become active.

The automated TLS test creates a disposable loopback certificate, trusts it only in a single Python client context, verifies a secure cookie and rejects a mismatched hostname. No laptop or phone trust store was changed by this work. Physical trust and sensor behavior must be checked on the actual devices.

## Manual certificate setup

These are manual, security-sensitive steps for the owner of both devices. A trusted development CA can authenticate other sites too. Only use your own isolated CA, protect its key and remove the trust after testing. If you cannot establish trusted HTTPS, stay with manual sharing. Never accept certificate warnings or disable validation.

1. Save any downloads. In ordinary PowerShell, stop the existing launcher before switching schemes. Wait for network cleanup. Verify Wi-Fi is your trusted home network and the current address is correct. If it changes, reissue the leaf certificate for the new IP. Do not expose your network details publicly.

```powershell
Set-Location 'C:\Users\Vanni\Desktop\Projects\flick_share'
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\scripts\Start-PhonePairing.ps1 -Stop
Start-Sleep -Seconds 8
Get-NetIPConfiguration -InterfaceAlias 'Wi-Fi'
$ip = '192.168.100.66'
if (-not (Get-NetIPAddress -InterfaceAlias 'Wi-Fi' -IPAddress $ip -AddressState Preferred -ErrorAction SilentlyContinue)) { throw 'Use the current home Wi-Fi IPv4 address.' }
```

2. If you approve a local development CA, obtain the appropriate Windows binary yourself from the [official mkcert releases](https://github.com/FiloSottile/mkcert/releases). Verify its origin, rename it `mkcert.exe` and put it in your own `Downloads` folder. This optional tool is independent of the application's package dependencies. Use a private, non-synced folder under your Windows profile. The following creates a dedicated CA and leaf files outside Git. The explicit trust step comes later. See the [mkcert documentation on root keys and other devices](https://github.com/FiloSottile/mkcert#installing-the-ca-on-other-systems).

```powershell
$mkcert = Join-Path $HOME 'Downloads\mkcert.exe'
$tls = Join-Path $env:LOCALAPPDATA 'FlickShare\TLS'
$env:CAROOT = Join-Path $tls 'local-ca'
New-Item -ItemType Directory -Path $env:CAROOT -Force | Out-Null
$leaf = Join-Path $tls 'phone.pem'
$key = Join-Path $tls 'phone-key.pem'
if ((Test-Path $leaf) -or (Test-Path $key)) { throw 'Existing TLS files found. Check them before replacing anything.' }
& $mkcert -cert-file $leaf -key-file $key $ip
if ($LASTEXITCODE) { throw 'Certificate generation failed.' }
$public = Join-Path $tls 'FlickShare-Development-CA.cer'
certutil.exe -decode (Join-Path $env:CAROOT 'rootCA.pem') $public
if ($LASTEXITCODE) { throw 'Public CA conversion failed.' }
Get-FileHash -Algorithm SHA256 -LiteralPath $public
```

3. Check the public CA identity and the leaf's IP subject alternative name locally. Only after you decide to trust this CA, install **just the public CA** for your Windows sign-in with the commands below. Keep `rootCA-key.pem` and `phone-key.pem` on this laptop. Do not transfer them, paste them into chat or serve their directory.

```powershell
certutil.exe -dump $leaf
certutil.exe -dump $public
Import-Certificate -FilePath $public -CertStoreLocation Cert:\CurrentUser\Root | Out-Null
```

4. Transfer **only** `FlickShare-Development-CA.cer` through a trusted private channel to your own test phone. Check its SHA-256 fingerprint against the Windows public certificate before granting trust.
   - **iPhone** — Open the public certificate, install the downloaded profile in Settings → General → VPN & Device Management. Then open Settings → General → About → Certificate Trust Settings and enable full trust for **only** this development root. Follow [Apple’s manual trust guidance](https://support.apple.com/en-us/102390). If device management prevents this, do not bypass it.
   - **Android** — Settings → Security & privacy → More security settings → Encryption & credentials → Install a certificate → CA certificate. Select the public file. Names and browser trust policies vary. See [Google's certificate settings](https://support.google.com/pixelphone/answer/2844832?hl=en). A managed phone may reject user roots.
5. Restart the browsers and start the restricted HTTPS test. The first command is a dry run. Check the address, program, intended home subnet and Windows prompt. Leave the launcher running until you are done.

```powershell
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\scripts\Start-PhonePairing.ps1 -Address $ip -AllowHomeWifi -Https -UntilStopped -WhatIf
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\scripts\Start-PhonePairing.ps1 -Address $ip -AllowHomeWifi -Https -UntilStopped
```

6. On the phone open [Settings](https://192.168.100.66:8001/settings/) using the exact certified IP. On Windows open [Receive](https://192.168.100.66:8001/receive/). Require a valid browser connection with **no certificate warning** on both. Confirm **secure → Yes** under **Motion & animation diagnostics** on the phone. If there is a warning, stop and check CA trust, IP SAN, clock and expiry. Start a fresh invitation on HTTPS. Do not mix HTTP and HTTPS pages or reuse an earlier code. Continue with the [physical test checklist](PHASE_6_REPORT.md#phone-and-laptop).

## End the trial

Stop before switching Wi-Fi, from the same Windows sign-in and project folder. Check the original network category and the absence of the trial listener and rule. If cleanup was interrupted, see [the guard instructions](TESTING_STRATEGY.md#timed-alternative-and-shared-safeguards).

```powershell
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\scripts\Start-PhonePairing.ps1 -Stop
Start-Sleep -Seconds 8
Get-NetConnectionProfile -InterfaceAlias 'Wi-Fi' | Select-Object NetworkCategory
Get-NetTCPConnection -LocalPort 8001 -State Listen -ErrorAction SilentlyContinue
Get-NetFirewallRule -Name 'FlickShare-Phone-*' -ErrorAction SilentlyContinue
```

Remove the matching development profile from the iPhone or matching user CA from Android. On Windows open `certmgr.msc` → Trusted Root Certification Authorities → Certificates. Match the exact thumbprint of your dedicated public CA, then remove only that test root. Retire the local key material securely when it is no longer needed. Keep it out of source control and backups shared with others. Never delete another CA or the general trust store.
