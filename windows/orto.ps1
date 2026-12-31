# Il mio orto: tiene aggiornata la copia su questo PC Windows.
#   installa.cmd            prima installazione (o riparazione)
#   orto.ps1 senza opzioni  aggiornamento, eseguito a ogni accesso a Windows
# Solo caratteri ASCII: Windows PowerShell 5.1 legge male gli accenti senza BOM.
param([switch]$Installa)

$Repo     = 'https://github.com/Lionjj/il-mio-orto.git'
$Copia    = Join-Path $env:USERPROFILE 'il-mio-orto'
$Servizio = Join-Path $env:LOCALAPPDATA 'IlMioOrto'
$Registro = Join-Path $Servizio 'registro.txt'

function Scrivi($testo) {
    $riga = '{0:yyyy-MM-dd HH:mm:ss}  {1}' -f (Get-Date), $testo
    Add-Content -LiteralPath $Registro -Value $riga -Encoding UTF8
    if ($Installa) { Write-Host $testo }
}

# Esegue git, annota quello che risponde e dice se e' andato a buon fine.
function Git-Ok {
    $script:Risposta = ''
    & git @args 2>&1 | ForEach-Object { $script:Risposta += "$_`n"; Scrivi "  git: $_" }
    return ($LASTEXITCODE -eq 0)
}

function Avvisa($testo) {
    Scrivi $testo
    if (-not $Installa) {
        # Finestra che si chiude da sola dopo 60 secondi (48 = icona di attenzione)
        [void](New-Object -ComObject WScript.Shell).Popup($testo, 60, 'Il mio orto', 48)
    }
}

function GitHub-Raggiungibile {
    $presa = New-Object System.Net.Sockets.TcpClient
    try { return ($presa.ConnectAsync('github.com', 443).Wait(5000) -and $presa.Connected) }
    catch { return $false }
    finally { $presa.Close() }
}

function Aggiorna {
    # Subito dopo l'accesso il Wi-Fi puo' non essere pronto: riprova per circa 2 minuti.
    for ($i = 1; -not (GitHub-Raggiungibile); $i++) {
        if ($i -ge 8) { Scrivi 'Internet non disponibile: resta la versione gia'' presente.'; return $true }
        Start-Sleep -Seconds 10
    }
    if ((& git -C $Copia rev-parse --abbrev-ref HEAD) -ne 'main') {
        Avvisa "Aggiornamento non applicato: la copia in $Copia non e' sul ramo main. Non ho toccato nulla."
        return $false
    }
    # Se la connessione resta ferma per 60 secondi, git rinuncia invece di restare appeso.
    if (-not (Git-Ok -C $Copia -c http.lowSpeedLimit=1000 -c http.lowSpeedTime=60 fetch --quiet origin main)) {
        if ($script:Risposta -notmatch 'Authentication failed|could not read Username|terminal prompts disabled|interactivity has been disabled|Repository not found|Invalid username|Permission denied|Bad credentials|(error:|HTTP) 40[13]') {
            Scrivi 'Download non riuscito: riprovo al prossimo accesso.'
            return $true
        }
        Avvisa 'Aggiornamento non riuscito: GitHub non ha dato accesso. Riesegui installa.cmd per accedere di nuovo.'
        return $false
    }
    $prima = & git -C $Copia rev-parse HEAD
    # --ff-only: se qui ci sono modifiche in conflitto si ferma, non cancella nulla.
    if (-not (Git-Ok -C $Copia merge --quiet --ff-only FETCH_HEAD)) {
        Avvisa "Aggiornamento non applicato, forse perche' i file in $Copia sono stati modificati su questo PC. Non ho toccato nulla. Dettagli in $Registro"
        return $false
    }
    $dopo = & git -C $Copia rev-parse HEAD
    if ($prima -eq $dopo) { Scrivi 'Gia'' aggiornato.' } else { Scrivi "Aggiornato: $prima -> $dopo" }
    return $true
}

function Collegamento($percorso, $programma, $argomenti, $stile, $icona) {
    $c = (New-Object -ComObject WScript.Shell).CreateShortcut($percorso)
    $c.TargetPath = $programma
    $c.Arguments = $argomenti
    $c.WindowStyle = $stile
    if ($icona -and (Test-Path -LiteralPath $icona)) { $c.IconLocation = "$icona,0" }
    $c.Save()
}

$env:LC_ALL = 'C'   # messaggi di git in inglese, per riconoscere gli errori di accesso
[void](New-Item -ItemType Directory -Force -Path $Servizio)

if (-not $Installa) {
    # In automatico: nessuna richiesta di password, meglio fallire e avvisare.
    $env:GIT_TERMINAL_PROMPT = '0'
    $env:GCM_INTERACTIVE = 'false'
    if (-not (Get-Command git -ErrorAction SilentlyContinue)) { Avvisa 'Git non trovato: riesegui installa.cmd.'; exit 1 }
    if (Aggiorna) { exit 0 } else { exit 1 }
}

# --- Installazione ---
if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
    if (-not (Get-Command winget -ErrorAction SilentlyContinue)) {
        Scrivi 'Manca Git. Installalo da https://git-scm.com/install/windows e riesegui installa.cmd.'; exit 1
    }
    Scrivi 'Installo Git: se Windows chiede conferma, accetta.'
    & winget install --id Git.Git -e --source winget
    $env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User')
    if (-not (Get-Command git -ErrorAction SilentlyContinue)) { Scrivi 'Git non risulta installato: riavvia il PC e riesegui installa.cmd.'; exit 1 }
}

if (Test-Path -LiteralPath (Join-Path $Copia '.git')) {
    # Anche se l'aggiornamento non riesce, sotto ripara comunque script e collegamenti.
    $Riuscito = Aggiorna
} else {
    $Riuscito = $true
    Scrivi 'Scarico il progetto...'
    if (-not (Git-Ok clone --quiet --branch main $Repo $Copia)) { Scrivi 'Download non riuscito: vedi il messaggio qui sopra.'; exit 1 }
}

try {
    $ErrorActionPreference = 'Stop'
    # Copia fuori dal repo: un aggiornamento scaricato non cambia da solo cio' che parte all'accesso.
    $Script = Join-Path $Servizio 'orto.ps1'
    if ($PSCommandPath -ne $Script) { Copy-Item -LiteralPath $PSCommandPath -Destination $Script -Force }
    $ps = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
    Collegamento (Join-Path ([Environment]::GetFolderPath('Startup')) 'Il mio orto - aggiorna.lnk') $ps "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$Script`"" 7
    Collegamento (Join-Path ([Environment]::GetFolderPath('Desktop')) 'Il mio orto.lnk') (Join-Path $Copia 'index.html') '' 1 (Join-Path $Copia 'windows\orto.ico')
} catch { Scrivi "Collegamenti non creati: $_"; exit 1 }
if (-not $Riuscito) { Scrivi 'Collegamenti a posto, ma il progetto NON e'' aggiornato: vedi il messaggio qui sopra.'; exit 1 }
Scrivi 'Fatto. Apri "Il mio orto" dal desktop: si aggiorna a ogni accesso a Windows.'
