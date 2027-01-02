# Transfer benchmarks

## Conditions and procedure

30 December 2026, one Windows laptop, two isolated headless browser profiles, Chrome 159.0.8154.113 sender and Chrome 159.0.8154.113 or Edge 159.0.4402.78 receiver. Each browser reported **Direct** using local ICE candidates. Same-host traffic does not measure home Wi-Fi, WAN, a phone, TURN or production capacity. No bandwidth shaping. Normal background load varied. The earlier Phase 4 phone acknowledgement measured connectivity only.

Run from the repository root in PowerShell after [building assets and checking the dedicated test database](PHASE_5_REPORT.md#windows-verification). Use Node 24 and the installed Windows browsers. Run one benchmark at a time, with no other client in `test_flick_share_db`. Allow free disk for the generated file, browser storage, download and profiles. The 500 MB case needs several times its payload size in available resources.

```powershell
node .\scripts\benchmark-transfer.cjs --suite=1 --sizes=1,10,100
node .\scripts\benchmark-transfer.cjs --receiver=edge --suite=1 --sizes=1,10,100
node .\scripts\benchmark-transfer.cjs --sizes=1,10,100,500
node .\scripts\benchmark-transfer.cjs --sizes=1,10,100 --frame=16384 --high=262144 --low=65536
node .\scripts\benchmark-transfer.cjs --sizes=10,100 --frame=32768 --high=524288 --low=131072
node .\scripts\benchmark-transfer.cjs --sizes=10,100 --frame=65536 --high=524288 --low=131072
```

The script checks the isolated database and serves Django on an ephemeral loopback port. It creates temporary profiles and generated binary fixtures outside Git. It uses the browser debugging protocol only on those fresh profiles. Each run pairs by manual code in memory, checks a real peer test, selects actual files through the input, requires an offer decision and exercises binary RTCDataChannel sends. A repeatable block of random bytes generates each sample without a whole-file JS buffer. An independent Node reader compares every downloaded byte and SHA-256 with the original. Output contains aggregate measurements only. Normal shutdown removes the owned scratch directory.

`--suite=1` additionally tests safe rendering of a markup-like name, rejection with zero binary data, cancellation by each side while active, sequential transfers including an empty file, reuse of a single peer, progress before completion, explicit individual downloads and interruption by closing the actual binary channel. The narrow 375 px desktop viewport is layout coverage only.

## Final delivery-window results

A follow-up stress test sent a connection check while streaming. In one 10 MB run, progress continued while a heartbeat was overdue and the transfer interrupted. Browser queue occupancy alone did not bound delayed data. The engine now also bounds payload ahead of confirmed delivery, starts with 1 MiB and adapts within 256 KiB–6 MiB. Feedback flushes after 250 ms or at the final chunk. See the [delivery policy](FILE_TRANSFER_ARCHITECTURE.md#budgets-and-performance).

The same Windows browsers repeated the checks using 16 KiB frames and 256/64 KiB browser queue thresholds. Chrome ran `node .\scripts\benchmark-transfer.cjs --suite=1 --sizes=10,10,100` and the full size command above. Edge repeated the suite command above. All listed downloads matched byte for byte and passed independent SHA-256. The suites rejected a deliberately changed payload byte with no download, then transferred fresh files on the same peer. They also confirmed the rendered rate and ETA, control replies during the streaming trials, cancellation and interruption.

| Receiver and run | MB | Sender s | Confirmed MB/s | Receiver MB/s | Peak receiver MB/s | Receiver hash ms | JS heap MB S/R | Task seconds S/R |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- | --- |
| Chrome full | 1 | 0.318 | 3.145 | 3.169 | 3.223 | 84.4 | 1.66/1.83 | 0.21/0.16 |
| Chrome full | 10 | 1.426 | 7.013 | 7.000 | 9.538 | 373.7 | 2.15/2.00 | 0.45/0.52 |
| Chrome full | 100 | 11.988 | 8.342 | 8.340 | 11.438 | 2,540.5 | 2.27/2.19 | 4.19/3.98 |
| Chrome full | 500 | 53.642 | 9.321 | 9.321 | 14.243 | 15,498.5 | 1.63/2.09 | 17.95/20.95 |
| Chrome stress | 10 | 1.287 | 7.771 | 7.783 | 9.987 | 280.8 | 2.04/2.00 | 0.42/0.42 |
| Chrome stress | 10 | 1.382 | 7.239 | 7.252 | 9.222 | 279.6 | 2.37/2.23 | 0.47/0.48 |
| Chrome stress | 100 | 12.781 | 7.824 | 7.825 | 10.865 | 2,975.7 | 1.80/2.08 | 4.66/4.58 |
| Edge | 1 | 0.160 | 6.250 | 6.254 | — | 54.8 | 2.04/1.98 | 0.08/0.09 |
| Edge | 10 | 1.462 | 6.839 | 6.846 | 10.105 | 468.7 | 1.88/1.96 | 0.40/0.60 |
| Edge | 100 | 13.492 | 7.412 | 7.413 | 12.504 | 4,085.3 | 2.20/2.22 | 4.13/5.56 |

Setup to control readiness took 2.634 s for Chrome full, 2.856 s for Chrome stress and 1.244 s for Edge. The final Chrome full sequence had 39 HTTP POSTs totaling 2,335 bytes. Chrome stress had 26 totaling 2,357 bytes. Edge had 21 totaling 2,249 bytes. Maximum body size was 596 bytes in each run. The three-file sample in the stress suites took 0.118 s in Chrome and 0.199 s in Edge. These runs prioritize bounded delivery lag. Some elapsed times increased over the earlier baseline.

## Earlier baseline before delivery feedback tuning

All listed downloads matched in size, contents and SHA-256. MB denotes 1,000,000 bytes. Frames and queue thresholds use binary KiB. The default uses 16 KiB frames and 256/64 KiB high/low thresholds. The measured browser send queue stayed at or below 262,144 bytes. The full Chrome run reached both controls ready in 2.84 s. The repeat suite took 2.71 s to readiness and Edge took 3.10 s. Setup, waiting for consent and saving are excluded from transfer duration.

| Receiver and run | MB | Sender s | Confirmed MB/s | Receiver MB/s | Peak receiver MB/s | Receiver hash ms | JS heap MB S/R | Task seconds S/R |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- | --- |
| Chrome full | 1 | 0.207 | 4.822 | 4.871 | — | 39.0 | 1.59/1.68 | 0.12/0.10 |
| Chrome full | 10 | 1.060 | 9.433 | 9.442 | 12.903 | 280.7 | 2.01/1.83 | 0.37/0.40 |
| Chrome full | 100 | 11.796 | 8.477 | 8.479 | 13.927 | 2,953.7 | 2.04/2.12 | 4.09/4.33 |
| Chrome full | 500 | 53.281 | 9.384 | 9.384 | 14.366 | 14,562.6 | 1.62/1.99 | 18.11/20.35 |
| Chrome repeat | 1 | 0.139 | 7.215 | 6.974 | — | 26.2 | 1.95/1.99 | 0.08/0.05 |
| Chrome repeat | 10 | 1.062 | 9.417 | 9.438 | 12.810 | 263.2 | 2.10/2.03 | 0.38/0.38 |
| Chrome repeat | 100 | 10.701 | 9.345 | 9.346 | 14.456 | 2,937.7 | 2.09/2.31 | 3.71/4.08 |
| Edge | 1 | 0.192 | 5.216 | 5.241 | — | 37.7 | 1.64/1.93 | 0.10/0.07 |
| Edge | 10 | 1.196 | 8.364 | 8.371 | 13.132 | 428.0 | 2.07/1.96 | 0.38/0.54 |
| Edge | 100 | 11.688 | 8.556 | 8.557 | 13.802 | 3,724.6 | 2.37/2.21 | 3.58/4.85 |

The three-file batch contained 0, 131,073 and 1,000,000 bytes. Each item was separately downloaded and checked. Chrome took 0.234 s at 4.830 MB/s confirmed. Edge took 0.167 s at 6.757 MB/s. Both profiles stayed on one peer across subsequent batches until the intentional break.

The sender measures acceptance through receipt of ACK. The receiver measures acceptance through sending ACK. Both use local monotonic clocks. Rates use actual confirmed bytes divided by those local intervals. Receiver peak is a rolling estimate over about two seconds with 250 ms minimum observation. Shorter transfers have no peak sample. Hash time measures the independent receiver pass after reconstruction. Sender hashing overlaps source reads and transmission.

Heap figures are sampled peaks of browser `JSHeapUsedSize` around every 100 ms plus protocol latency. They exclude native ArrayBuffers, Blob backing, downloads, transport and OS allocations. Actual process peak memory was not measured. Task seconds are changes in browser `TaskDuration` over the run, an indicator of main-thread work. They do not measure process or system CPU percentage. A 500 MB Blob can still require substantial memory or disk. **1 GB skipped** because it exceeds the 512 MB desktop limit. No mobile limit has been physically validated.

## Physical trial

The developer separately confirmed a real iPhone Safari → Windows image download and verified status on both devices over home Wi-Fi. No size, elapsed time, selected candidate type or independent copy of the phone original was supplied. This result is functional evidence only.

## Initial configuration comparison

Separate Chrome runs with integrity and exact download comparison enabled. The two rates in each row are for 10 MB and 100 MB.

| Frame KiB | High/low KiB | Seconds | Confirmed MB/s | Peak receiver MB/s |
| ---: | ---: | --- | --- | --- |
| 16 | 256/64 | 0.737 / 10.719 | 13.565 / 9.330 | 18.298 / 18.088 |
| 32 | 512/128 | 9.950 / 10.744 | 1.005 / 9.307 | 4.878 / 13.612 |
| 64 | 512/128 | 7.798 / 12.191 | 1.282 / 8.203 | 4.138 / 13.044 |

The smaller frame and queue gave competitive sustained performance, lower queue occupancy and consistent repeat results. This experiment varied both parameters, so it cannot isolate the causal effect of either. The 5 MB/s target was met on the larger default runs. Short files and some other configurations missed it. The 20 and 50 MB/s sustained targets were not reached. Receiver hashing alone took about 27% of the 500 MB elapsed time. Evaluate a Worker and concurrent verification of bounded reconstructed parts on real devices before changing the default. Keep exact byte validation and cancellation.

## Failures and network checks

- Some simultaneous page loads failed to fetch scripts in the first benchmark server. Increasing its request backlog to 64 resolved those runs. The Django project server configuration was unchanged.
- Early 32 KiB frames with 1 MiB high water and 256 KiB low water gave 13.734 MB/s at 10 MB in one run. Another run interrupted and reconnected after 1 MB. A repeat showed late heartbeat traffic and the test's initial download size check failed after both pages reported verified. The exact cause of the interruption was not established. The harness now uses distinct download names and waits for full disk length before comparing bytes. The smaller default passed repeat trials. No skipped comparison or failed download counts as a pass.
- Network inspection checked POST routing, size, JSON and test metadata/control markers. A separate WSGI guard rejected non-JSON, non-pairing or oversized POSTs. The earlier baseline 611 MB Chrome sequence used **40 POSTs totaling 2,385 body bytes**, maximum 596. Chrome's repeat suite used 25 totaling 2,330 bytes. Edge used 27 totaling 2,383 bytes. No unexpected request bodies, external HTTP or page exceptions were detected in those runs. Binary payload counters increased by the exact sample sizes and no file went through Django. The benchmark records no request bodies or secrets.

## Phase 6 comparison

30–31 December 2026, same laptop and direct Chrome 159 profiles, default 16 KiB frame and 256 KiB buffered high water. Phase 5 above is the historical baseline. Phase 6 figures below begin at sender launch and include verification and final acknowledgement. Automatic mode also spends a separate offer round trip before launch. Disk saving is checked separately. Durations are seconds and speeds are decimal MB/s. Each cell is an observed run.

| MB | Phase 5 s / MB/s | Phase 6 review animated | Phase 6 review static | Phase 6 automatic animated |
| ---: | ---: | ---: | ---: | ---: |
| 1 | 0.318 / 3.145 | 0.235 / 4.255 | — | 0.113 / 8.818 |
| 10 | 1.426 / 7.013 | 1.387 / 7.211 | 1.250 / 7.999 | 1.348 / 7.416 |
| 100 | 11.988 / 8.342 | 10.172 / 9.831 | 11.013 / 9.080 | 12.310 / 8.124 |
| 500 | 53.642 / 9.321 | 57.780 / 8.654 | 66.493 / 7.520 | — |

The 500 MB animated speed fell 7.2% from Phase 5. Disabling animation in this build was slower still. Verification alone took 14.57 s animated and 14.80 s static. The 100 MB animated review run was faster than its baseline. Varying host load, short samples and separate runs prevent a causal conclusion. One busy 10 MB review repeat fell to 2.061 MB/s. Repeat in alternating order under controlled load before promising a performance threshold. No 1 GB or mobile throughput claim. No hash, delivery bound or transfer limit was relaxed. The large review runs preceded the later nearby and automatic pairing changes. Automatic receipt was exercised to 100 MB on desktop.

The 1–500 MB animated review run measured sender first frame 2.1–19.7 ms after launch, activation 1.6–7.3 ms, departure 318–321 ms and entry through rest 482–498 ms. One estimated missed 60 Hz frame across those four pairs. The 100 MB Chrome to Edge review run took 13.319 s at 7.508 MB/s. All files matched by byte and independent digest. The four-size Chrome run recorded 41 local POSTs totaling 2,361 body bytes, maximum 596. Inspection found no file data or transfer messages in HTTP.

In a 375 CSS pixel automatic-mode run the synthetic 90,000-byte flick produced a first frame in 15.7 ms, activation in 37.9 ms, 17 departure frames in 268.6 ms and 29 arrival frames in 469.3 ms. A 1,131,073-byte three-file bundle had 22 departure frames in 351.8 ms and 30 arrival frames in 515.0 ms. In the 100 MB automatic run, actual entry and departure durations were 486.8 and 320.4 ms, 30 and 20 frames, with 3,159.8 ms spent verifying. No late cue in these samples. Intervals around 16.7 ms were common. A loaded review bundle showed a 50.1 ms gap and six estimated missed frames. Frame counts are scheduling estimates, not display hardware measurements. A later busy Edge run with the new phone assets reached a 133.3 ms frame gap on arrival and only 13 frames over 498.1 ms. This missed the 60 fps preference. The earlier samples meet the provisional 100/150 ms first-frame and initiation targets and 200–400/300–600 ms duration bands. They cannot demonstrate exact continuity between physical devices.

### Current Windows runs

Use a dedicated idle test database and disposable profiles as described above. Run serially. The desktop harness permits downloads **only in its temporary profiles**. A normal browser can ask or block saves. No real phone permission is simulated outside the isolated test page.

```powershell
node .\scripts\benchmark-transfer.cjs --suite=1 --sizes=1,10
node .\scripts\benchmark-transfer.cjs --suite=1 --simulate=1 --plain=1 --sizes=1,10
node .\scripts\benchmark-transfer.cjs --receiver=edge --suite=1 --sizes=1,10,100
node .\scripts\benchmark-transfer.cjs --sizes=1,10,100,500
node .\scripts\benchmark-transfer.cjs --static=1 --sizes=10,100,500
node .\scripts\benchmark-transfer.cjs --quick=1 --simulate=1 --bundle=1 --damage=1 --sizes=1,10,100
node .\scripts\benchmark-transfer.cjs --quick=1 --stale=1 --simulate=1 --bundle=1 --damage=1 --sizes=1,10
node .\scripts\benchmark-transfer.cjs --receiver=edge --quick=1 --stale=1 --bundle=1 --damage=1 --sizes=1,10
```

`suite` exercises individual review, failure and reduced motion. `quick` exercises discovery, one pairing decision, automatic receipt and saving. Use these alternatives separately. `stale` deliberately removes the verification cookie in both disposable profiles on load and again before discovery. `damage` changes one generated payload byte. `simulate` supplies synthetic motion to a real transfer. `plain` adds a manual static sample and `static` selects the static path for all listed sizes. Application code has no test bypass.

### Selection and shake follow-up

With no app-level enable, training or arm step, a Chrome test injected a gentle forward, reverse and return motion after each of two selections. A single simulated platform grant covered both files. The 90,000-byte case took 27 ms to first frame and 42 ms to initiation. Both downloads matched independently. The Edge trial denied sensor access and verified manual sending and automatic saving. One heavily loaded arrival had a 166.7 ms frame gap. Physical testing is still needed. The review suite also passed interruption, cancellation, reduced motion and static preferences.

```powershell
node .\scripts\benchmark-transfer.cjs --quick=1 --simulate=1 --sizes=1,10
node .\scripts\benchmark-transfer.cjs --receiver=edge --quick=1 --deny=1 --stale=1 --bundle=1 --damage=1 --sizes=1,10
node .\scripts\benchmark-transfer.cjs --suite=1 --plain=1 --sizes=1,10
```
