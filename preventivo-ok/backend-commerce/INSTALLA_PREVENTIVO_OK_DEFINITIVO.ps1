# Installazione precommerciale: nessuna vendita, nessun servizio TOP modificato.
# Eseguire come lo stesso utente Windows che ha creato i segreti DPAPI.
$ErrorActionPreference = 'Stop'
$d = 'D:\MYTICS_PRIVATE\PREVENTIVO_OK_LIVE'
$stage = 'Prerequisiti'
function Check-PrivateAcl([string]$Path) {
    $allowed = @([Security.Principal.WindowsIdentity]::GetCurrent().User.Value,'S-1-5-18','S-1-5-32-544')
    $a = Get-Acl -LiteralPath $Path
    $owner = $a.GetOwner([Security.Principal.SecurityIdentifier]).Value
    if ($owner -notin $allowed) { throw 'Proprietario cartella non previsto' }
    foreach ($r in $a.GetAccessRules($true,$true,[Security.Principal.SecurityIdentifier])) {
        if ($r.AccessControlType -eq 'Allow' -and $r.IdentityReference.Value -notin $allowed) { throw 'ACL con accesso non previsto; revisione necessaria' }
    }
}
function Assert-PlainPath([string]$Path) {
    $i=Get-Item -LiteralPath $Path -Force
    if ($i.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'Percorso con junction o collegamento non consentito' }
}
try {
    if ([version]((& node.exe --version).TrimStart('v')) -lt [version]'22.16.0') { throw 'Node >= 22.16 richiesto per backup SQLite' }
    if (!(Test-Path -LiteralPath $d -PathType Container)) { throw 'Configurazione privata esistente non trovata' }
    $policy=Get-Content -LiteralPath (Join-Path $PSScriptRoot 'release-policy.json') -Raw | ConvertFrom-Json
    if ($policy.sales_allowed -ne $false -or $policy.product -ne 'PREVENTIVO OK') { throw 'Policy non bloccata' }
    $stage='Cifratura volume e ACL'
    Assert-PlainPath 'D:\MYTICS_PRIVATE'; Assert-PlainPath $d
    $volume=Get-BitLockerVolume -MountPoint 'D:' -ErrorAction Stop
    if ([string]$volume.ProtectionStatus -ne 'On' -or [string]$volume.VolumeStatus -ne 'FullyEncrypted') { throw 'Volume D non protetto integralmente; nessuna modifica automatica BitLocker' }
    Check-PrivateAcl $d
    # Verifica i contenuti privati, inclusi eventuali ACL espliciti. Non cambia i permessi esistenti.
    $pending=New-Object 'System.Collections.Generic.Stack[string]'
    $pending.Push($d)
    while($pending.Count -gt 0){
        $cur=$pending.Pop()
        foreach($item in Get-ChildItem -LiteralPath $cur -Force){
            Assert-PlainPath $item.FullName
            Check-PrivateAcl $item.FullName
            if($item.PSIsContainer){$pending.Push($item.FullName)}
        }
    }
    Write-Host 'PASS - VOLUME E ACL PRIVATE' -ForegroundColor Green
    $stage='Porta riservata'
    if (Get-NetTCPConnection -LocalPort 8788 -State Listen -ErrorAction SilentlyContinue) { throw 'Porta 8788 occupata. Arrestare solo il precedente PREVENTIVO OK identificato; nessun processo terminato automaticamente' }
    $stage='Configurazione e segreti esistenti'
    $required=@('PADDLE_CONFIG.json','PADDLE_API_LIVE.dpapi','PADDLE_CLIENT_TOKEN.dpapi','PADDLE_WEBHOOK_LIVE.dpapi','BREVO_API.dpapi')
    if(Test-Path -LiteralPath (Join-Path $d 'live-orders.db')){$required+=@('PO_IDENTITY_KEY.dpapi','PO_LEDGER_KEY.dpapi')}
    foreach($name in $required){if(!(Test-Path -LiteralPath (Join-Path $d $name) -PathType Leaf)){throw 'File di configurazione mancante'}}
    foreach($name in $required | Where-Object {$_ -like '*.dpapi'}){
        $secure=(Get-Content -LiteralPath (Join-Path $d $name) -Raw).Trim() | ConvertTo-SecureString
        try{if($secure.Length -lt 1){throw 'DPAPI non valida'}}finally{$secure.Dispose()}
    }
    $stage='Backup privato prima della migrazione'
    $backups=Join-Path $d 'backups'
    if(!(Test-Path -LiteralPath $backups)){New-Item -ItemType Directory -Path $backups | Out-Null}
    Assert-PlainPath $backups; Check-PrivateAcl $backups
    $dest=Join-Path $backups ((Get-Date).ToUniversalTime().ToString('yyyyMMddTHHmmssZ')+'-'+[guid]::NewGuid().ToString('N').Substring(0,8))
    New-Item -ItemType Directory -Path $dest | Out-Null
    Check-PrivateAcl $dest
    & node.exe (Join-Path $PSScriptRoot 'backup-private.mjs') $d $dest
    if($LASTEXITCODE -ne 0){throw 'Snapshot non riuscito'}
    foreach($name in ($required+@('legal-approved.json','PO_IDENTITY_KEY.dpapi','PO_LEDGER_KEY.dpapi') | Select-Object -Unique)){
        $src=Join-Path $d $name
        if(Test-Path -LiteralPath $src -PathType Leaf){Copy-Item -LiteralPath $src -Destination (Join-Path $dest $name)}
    }
    if(Test-Path -LiteralPath (Join-Path $d 'catalogs') -PathType Container){Copy-Item -LiteralPath (Join-Path $d 'catalogs') -Destination (Join-Path $dest 'catalogs') -Recurse}
    $manifest=@(Get-ChildItem -LiteralPath $dest -Recurse -File | ForEach-Object {[pscustomobject]@{file=$_.FullName.Substring($dest.Length+1);sha256=(Get-FileHash -LiteralPath $_.FullName -Algorithm SHA256).Hash}})
    ConvertTo-Json -InputObject $manifest -Depth 3 | Set-Content -LiteralPath (Join-Path $dest 'BACKUP_HASHES.json') -Encoding UTF8
    Write-Host 'PASS - BACKUP LOCALE VERIFICATO (non disaster recovery)' -ForegroundColor Green
    $stage='Avvio precommerciale'
    # Il launcher esistente effettua i controlli di configurazione LIVE in sola lettura.
    & (Join-Path $PSScriptRoot 'AVVIA_PREVENTIVO_OK_LIVE.ps1')
    if($LASTEXITCODE -ne 0){throw 'Avvio fallito'}
} catch {
    Write-Host "FAIL - FASE: $stage" -ForegroundColor Red
    # Messaggi di errore di questo script non includono credenziali; non stampare eccezioni provider.
    if($stage -in @('Prerequisiti','Cifratura volume e ACL','Porta riservata','Configurazione e segreti esistenti')){Write-Host 'Verificare prerequisiti, volume protetto, ACL, porta e account DPAPI. Nessuna modifica automatica alle protezioni.'}
    exit 1
}
