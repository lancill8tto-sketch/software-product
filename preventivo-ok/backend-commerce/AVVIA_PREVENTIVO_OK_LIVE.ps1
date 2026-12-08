$ErrorActionPreference = 'Stop'
$d = 'D:\MYTICS_PRIVATE\PREVENTIVO_OK_LIVE'
$stage = 'Prerequisiti'
function Unlock-PO([string]$name) {
    $s = (Get-Content -LiteralPath (Join-Path $d $name) -Raw).Trim() | ConvertTo-SecureString
    $ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($s)
    try { [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr) } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr); $s.Dispose() }
}
try {
    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
    if ([version]((& node.exe --version).TrimStart('v')) -lt [version]'22.13.0') { throw 'Node.js non compatibile' }
    if (Get-NetTCPConnection -LocalPort 8788 -State Listen -ErrorAction SilentlyContinue) { throw 'Porta 8788 occupata; nessun processo terminato' }
    $stage = 'Cassaforte digitale'
    if (!(Test-Path -LiteralPath $d -PathType Container)) { throw 'Cassaforte non disponibile' }
    $vault = Get-BitLockerVolume -MountPoint 'D:' -ErrorAction Stop
    if ([string]$vault.ProtectionStatus -ne 'On' -or [string]$vault.VolumeStatus -ne 'FullyEncrypted' -or [string]$vault.LockStatus -ne 'Unlocked') { throw 'Cassaforte non protetta o bloccata' }
    Set-Location -LiteralPath $PSScriptRoot
    $stage = 'Dipendenze esistenti'
    if (!(Test-Path -LiteralPath 'node_modules\playwright\package.json')) { npm.cmd install --no-audit --no-fund; if ($LASTEXITCODE -ne 0) { throw 'Installazione dipendenze fallita' } }
    $stage = 'Microsoft Edge'
    'import { chromium } from "playwright"; const b=await chromium.launch({channel:"msedge",headless:true,chromiumSandbox:true,timeout:30000}); try {const p=await b.newPage(); await p.setContent("<h1>PREVENTIVO OK</h1>"); const pdf=await p.pdf(); if(pdf.subarray(0,5).toString()!=="%PDF-")throw Error("PDF"); console.log("PASS - EDGE PDF");} finally {await b.close()}' | node.exe --input-type=module -
    if ($LASTEXITCODE -ne 0) { throw 'Edge non disponibile o generazione PDF non riuscita' }
    $stage='Collaudo locale blocco commerciale'
    node.exe --test tests/live-lock.test.mjs tests/connection.test.mjs tests/p06.test.mjs
    if ($LASTEXITCODE -ne 0) { throw 'Collaudo locale non superato' }
    Write-Host 'PASS - BLOCCO COMMERCIALE E SICUREZZA LOCALE' -ForegroundColor Green
    $stage = 'Credenziali DPAPI'
    $c = Get-Content -LiteralPath "$d\PADDLE_CONFIG.json" -Raw | ConvertFrom-Json
    $env:PO_MODE='live'; $env:PO_CONFIRM='LIVE_CONFIGURATION_ONLY'; $env:PO_ENABLE_SALES='NO'; $env:PO_ORIGIN='https://preventivo.myticssolution.com'; $env:PO_PORT='8788'; $env:PO_PRIVATE_DIR=$d
    $env:PO_PADDLE_PRODUCT_ID=$c.PO_PADDLE_PRODUCT_ID; $env:PO_PADDLE_PRICE_ID=$c.PO_PADDLE_PRICE_ID
    $env:PO_PADDLE_API_KEY=Unlock-PO 'PADDLE_API_LIVE.dpapi'; $env:PO_PADDLE_CLIENT_TOKEN=Unlock-PO 'PADDLE_CLIENT_TOKEN.dpapi'; $env:PO_PADDLE_WEBHOOK_SECRET=Unlock-PO 'PADDLE_WEBHOOK_LIVE.dpapi'; $env:PO_BREVO_API_KEY=Unlock-PO 'BREVO_API.dpapi'
    foreach ($n in @('PO_IDENTITY_KEY','PO_LEDGER_KEY')) {
        $path=Join-Path $d "$n.dpapi"
        if (!(Test-Path -LiteralPath $path)) {
            if (Test-Path -LiteralPath "$d\live-orders.db") { throw 'Chiave database mancante: ripristino necessario' }
            $b=New-Object byte[] 32; $rng=[Security.Cryptography.RandomNumberGenerator]::Create()
            try { $rng.GetBytes($b) } finally { $rng.Dispose() }
            $hex=[BitConverter]::ToString($b).Replace('-','').ToLowerInvariant()
            ConvertTo-SecureString $hex -AsPlainText -Force | ConvertFrom-SecureString | Set-Content -LiteralPath $path
            Remove-Variable hex,b
        }
        [Environment]::SetEnvironmentVariable($n,(Unlock-PO "$n.dpapi"),'Process')
    }
    $stage = 'Brevo'
    $senders=@((Invoke-RestMethod -Uri 'https://api.brevo.com/v3/senders' -Headers @{'api-key'=$env:PO_BREVO_API_KEY} -Method Get -TimeoutSec 20).senders | Where-Object {$_.active -eq $true})
    if ($senders.Count -eq 1) { $env:PO_BREVO_SENDER=$senders[0].email }
    elseif ($senders.Count -gt 1) { $senders | Select-Object email | Format-Table; $env:PO_BREVO_SENDER=(Read-Host 'Mittente esistente').Trim(); if ($env:PO_BREVO_SENDER -notin $senders.email) {throw 'Mittente non autorizzato'} }
    else { throw 'Nessun mittente attivo' }
    $stage='Avvio server'
    Write-Host 'AVVIO PREVENTIVO OK LIVE - VENDITE BLOCCATE' -ForegroundColor Yellow
    node.exe runtime.mjs
    if ($LASTEXITCODE -ne 0) { throw 'Avvio server fallito' }
} catch {
    Write-Host "FAIL - FASE: $stage" -ForegroundColor Red
    exit 1
} finally {
    Get-ChildItem Env:PO_* | ForEach-Object { Remove-Item "Env:$($_.Name)" -ErrorAction SilentlyContinue }
}
