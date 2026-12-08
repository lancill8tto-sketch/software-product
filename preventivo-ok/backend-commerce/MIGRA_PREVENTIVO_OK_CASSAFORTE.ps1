# Migrazione privata esplicita, senza cancellazione o sovrascrittura.
$ErrorActionPreference='Stop'
$src='F:\MYTICS_PRIVATE\PREVENTIVO_OK_LIVE'
$parent='D:\MYTICS_PRIVATE'
$dest=Join-Path $parent 'PREVENTIVO_OK_LIVE'
$stage='Prerequisiti'
$current=[Security.Principal.WindowsIdentity]::GetCurrent().User
$allowed=@($current.Value,'S-1-5-18','S-1-5-32-544')
function Plain([string]$p){if((Get-Item -LiteralPath $p -Force).Attributes -band [IO.FileAttributes]::ReparsePoint){throw 'Collegamento non consentito'}}
function CheckAcl([string]$p){
    Plain $p
    $a=Get-Acl -LiteralPath $p
    if($a.GetOwner([Security.Principal.SecurityIdentifier]).Value -notin $allowed){throw 'Proprietario non consentito'}
    foreach($r in $a.GetAccessRules($true,$true,[Security.Principal.SecurityIdentifier])){if($r.AccessControlType -eq 'Allow' -and $r.IdentityReference.Value -notin $allowed){throw 'ACL non riservata'}}
}
function NewPrivateDir([string]$p){
    New-Item -ItemType Directory -Path $p | Out-Null
    $a=New-Object Security.AccessControl.DirectorySecurity
    $a.SetAccessRuleProtection($true,$false)
    $a.SetOwner($current)
    foreach($id in $allowed){
        $sid=New-Object Security.Principal.SecurityIdentifier($id)
        $rule=New-Object Security.AccessControl.FileSystemAccessRule($sid,'FullControl','ContainerInherit,ObjectInherit','None','Allow')
        $a.AddAccessRule($rule)
    }
    Set-Acl -LiteralPath $p -AclObject $a
    CheckAcl $p
}
function CopyVerified([string]$from,[string]$to){
    CheckAcl $from
    if(Test-Path -LiteralPath $to){throw 'Destinazione esistente'}
    Copy-Item -LiteralPath $from -Destination $to
    CheckAcl $to
    if((Get-FileHash -LiteralPath $from -Algorithm SHA256).Hash -ne (Get-FileHash -LiteralPath $to -Algorithm SHA256).Hash){throw 'Hash non corrispondente'}
}
function CopyTree([string]$from,[string]$to){
    CheckAcl $from
    NewPrivateDir $to
    foreach($item in Get-ChildItem -LiteralPath $from -Force){
        $target=Join-Path $to $item.Name
        if($item.PSIsContainer){CopyTree $item.FullName $target}else{CopyVerified $item.FullName $target}
    }
}
try {
    if([version]((& node.exe --version).TrimStart('v')) -lt [version]'22.16.0'){throw 'Node non compatibile'}
    $v=Get-BitLockerVolume -MountPoint 'D:'
    if([string]$v.VolumeStatus -ne 'FullyEncrypted' -or [string]$v.ProtectionStatus -ne 'On' -or [string]$v.LockStatus -ne 'Unlocked' -or (Get-Volume -DriveLetter D).FileSystem -ne 'NTFS'){throw 'Cassaforte non pronta'}
    if(Get-NetTCPConnection -LocalPort 8788 -State Listen -ErrorAction SilentlyContinue){throw 'Servizio attivo: arrestare solo PREVENTIVO OK prima di migrare'}
    if(!(Test-Path -LiteralPath $src -PathType Container)){throw 'Sorgente mancante'}
    Plain 'F:\MYTICS_PRIVATE'; CheckAcl $src
    if(Test-Path -LiteralPath $dest){throw 'Destinazione esistente: nessuna sovrascrittura'}
    $required=@('PADDLE_CONFIG.json','PADDLE_API_LIVE.dpapi','PADDLE_CLIENT_TOKEN.dpapi','PADDLE_WEBHOOK_LIVE.dpapi','BREVO_API.dpapi')
    $hasDb=Test-Path -LiteralPath (Join-Path $src 'live-orders.db') -PathType Leaf
    if($hasDb){$required+=@('PO_IDENTITY_KEY.dpapi','PO_LEDGER_KEY.dpapi')}
    foreach($name in $required){
        $p=Join-Path $src $name
        if(!(Test-Path -LiteralPath $p -PathType Leaf)){throw 'Configurazione mancante'}
        CheckAcl $p
        if($name -like '*.dpapi'){$s=(Get-Content -LiteralPath $p -Raw).Trim() | ConvertTo-SecureString;try{if($s.Length -lt 1){throw 'DPAPI non valida'}}finally{$s.Dispose()}}
    }
    $stage='Preparazione destinazione riservata'
    if(!(Test-Path -LiteralPath $parent)){NewPrivateDir $parent}else{CheckAcl $parent}
    $temp=Join-Path $parent ('PREVENTIVO_OK_MIGRATION_'+[guid]::NewGuid().ToString('N'))
    NewPrivateDir $temp
    $stage='Copia verificata'
    foreach($name in ($required+@('legal-approved.json','PO_IDENTITY_KEY.dpapi','PO_LEDGER_KEY.dpapi') | Select-Object -Unique)){
        $p=Join-Path $src $name
        if(Test-Path -LiteralPath $p -PathType Leaf){CopyVerified $p (Join-Path $temp $name)}
    }
    if(Test-Path -LiteralPath (Join-Path $src 'catalogs') -PathType Container){CopyTree (Join-Path $src 'catalogs') (Join-Path $temp 'catalogs')}
    if($hasDb){
        $stage='Snapshot SQLite coerente'
        CheckAcl (Join-Path $src 'live-orders.db')
        foreach($side in @('live-orders.db-wal','live-orders.db-shm')){if(Test-Path -LiteralPath (Join-Path $src $side)){CheckAcl (Join-Path $src $side)}}
        $module=Join-Path $PSScriptRoot 'backup-private.mjs'
        & node.exe --input-type=module -e 'import {pathToFileURL} from "node:url"; const {snapshot}=await import(pathToFileURL(process.argv[1]).href); await snapshot(process.argv[2],process.argv[3]);' $module (Join-Path $src 'live-orders.db') (Join-Path $temp 'live-orders.db')
        if($LASTEXITCODE -ne 0){throw 'Snapshot non riuscito'}
        CheckAcl (Join-Path $temp 'live-orders.db')
    }
    $stage='Conferma destinazione'
    if(Test-Path -LiteralPath $dest){throw 'Destinazione apparsa durante migrazione'}
    if(Get-NetTCPConnection -LocalPort 8788 -State Listen -ErrorAction SilentlyContinue){throw 'Servizio avviato durante migrazione'}
    [IO.Directory]::Move($temp,$dest)
    Write-Host 'PASS - DATI COPIATI IN D:; ORIGINALI F: CONSERVATI; VENDITE NON ATTIVATE' -ForegroundColor Green
}catch{
    Write-Host "FAIL - FASE: $stage. Nessuna cancellazione dei dati originali." -ForegroundColor Red
    if($temp -and (Test-Path -LiteralPath $temp)){Write-Host 'Copia parziale riservata lasciata su D:; non utilizzarla come configurazione operativa.'}
    exit 1
}
