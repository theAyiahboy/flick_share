# Interactive administrator procedure for this development checkout only.
[CmdletBinding(SupportsShouldProcess)]
param()

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$python = Join-Path $root '.venv\Scripts\python.exe'
$sync = Join-Path $PSScriptRoot 'sync_db_password.py'
$psql = 'C:\Program Files\PostgreSQL\18\bin\psql.exe'
foreach ($file in @($psql, $python, $sync, (Join-Path $root '.env'))) {
    if (-not (Test-Path -LiteralPath $file -PathType Leaf)) {
        throw 'Missing local prerequisite. Check the project root and PostgreSQL 18 installation.'
    }
}
if (Test-Path Env:DB_PASSWORD) {
    throw 'Open a private shell without a DB_PASSWORD override first.'
}
if (-not $PSCmdlet.ShouldProcess('flick_share_user on 127.0.0.1:5432', 'Remove cluster privileges and prompt for a new password')) {
    return
}

$verifyTarget = @'
DO $$
BEGIN
    IF current_user <> 'postgres' OR
       (SELECT count(*) FROM pg_database
        WHERE datname IN ('flick_share_db', 'test_flick_share_db')
          AND datdba = 'flick_share_user'::regrole) <> 2 THEN
        RAISE EXCEPTION 'Unexpected cluster or owner. No changes made.';
    END IF;
END $$;
'@
$restrictRole = 'ALTER ROLE flick_share_user NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS LOGIN;'

Write-Host '1. First prompt: use the existing postgres administrator password.'
Write-Host '2. Next two prompts: enter a NEW unique password for flick_share_user twice.'
Write-Host '3. At the Python prompt: enter that same NEW application password once more.'
& $psql -X -W -h 127.0.0.1 -p 5432 -U postgres -d postgres -v ON_ERROR_STOP=1 -c $verifyTarget -c $restrictRole -c "SET password_encryption = 'scram-sha-256';" -c '\password flick_share_user'
if ($LASTEXITCODE -ne 0) {
    throw 'PostgreSQL stopped. Check the administrator login and the last completed step before retrying.'
}
& $python -B $sync
if ($LASTEXITCODE -ne 0) {
    throw 'Local sync did not complete. Retry sync_db_password.py with the new application password.'
}
