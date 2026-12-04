# SaffronClipper one-click installer for Windows (PowerShell 5.1+, no admin needed).
# What it does: checks your PC, installs what is missing (Python, FFmpeg), downloads SaffronClipper, builds a private
# Python environment, makes a desktop shortcut, starts the app and opens it in your browser.
# Everything lands in one folder (default: %LOCALAPPDATA%\SaffronClipper). Delete that folder to uninstall.
# Plain text on purpose: you can read every line before you run it.
param(
    [string]$InstallDir = (Join-Path $env:LOCALAPPDATA 'SaffronClipper'),
    [string]$ZipUrl = 'https://github.com/saffronstudio-dev/saffronclipper/archive/refs/heads/main.zip',
    [string]$SourceDir = '',          # developers: copy the app from a local folder instead of downloading
    [switch]$NoStart,                 # install only, do not start the app
    [switch]$Yes,                     # answer "yes" to the optional questions (GPU libraries, Ollama)
    [switch]$SkipOptional,            # answer "no" to the optional questions
    [switch]$NoShortcut               # do not create the Desktop shortcut (testing)
)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'      # much faster downloads in Windows PowerShell
try { [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12 } catch {}

function Say($m)  { Write-Host "  $m" }
function Step($m, [int]$pct = -1) {
    Write-Host ""
    if ($pct -ge 0) {
        Write-Host ("[{0,3}%] ==> {1}" -f $pct, $m) -ForegroundColor Cyan
        try { Write-Progress -Activity "SaffronClipper Setup" -Status $m -PercentComplete $pct } catch {}
    } else {
        Write-Host "==> $m" -ForegroundColor Cyan
    }
}
function Ok($m)   { Write-Host "  OK  $m" -ForegroundColor Green }
function Warn($m) { Write-Host "  !!  $m" -ForegroundColor Yellow }
function Ask($q) {
    if ($Yes) { return $true }
    if ($SkipOptional) { return $false }
    $a = Read-Host "  $q (y/n)"
    return ($a -match '^(y|Y|h|H)')
}
function Refresh-Path {
    $env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User')
}
function Real-Python {
    # a working python 3.10 to 3.13 (3.14+ has no wheels for some packages yet) that is NOT the Microsoft Store stub
    $cands = @()
    foreach ($n in @('python', 'python3')) {
        $c = Get-Command $n -ErrorAction SilentlyContinue
        if ($c -and $c.Source -notmatch 'WindowsApps') { $cands += $c.Source }
    }
    $cands += @(Get-ChildItem "$env:LOCALAPPDATA\Programs\Python\Python3*\python.exe" -ErrorAction SilentlyContinue | Sort-Object FullName -Descending | ForEach-Object FullName)
    $cands += @(Get-ChildItem "$env:ProgramFiles\Python3*\python.exe" -ErrorAction SilentlyContinue | Sort-Object FullName -Descending | ForEach-Object FullName)
    foreach ($p in $cands) {
        try {
            $v = & $p -c "import sys;print('%d.%d' % sys.version_info[:2])" 2>$null
            if ($LASTEXITCODE -eq 0 -and [version]$v -ge [version]'3.10' -and [version]$v -lt [version]'3.14') { return $p }
        } catch {}
    }
    return $null
}
function Download($url, $out) {
    Say "downloading $([IO.Path]::GetFileName($out)) ..."
    Invoke-WebRequest -UseBasicParsing -Uri $url -OutFile $out
}

New-Item -ItemType Directory -Force -Path $InstallDir | Out-Null
$log = Join-Path $InstallDir 'install.log'
try { Start-Transcript -Path $log -Append | Out-Null } catch {}

Write-Host ""
Write-Host "  SAFFRONCLIPPER SETUP" -ForegroundColor Magenta
Write-Host "  Paste a link, get captioned 9:16 clips. Free, local, open-source. By Krish"
Write-Host "  Install folder: $InstallDir"

try {
    # ---- 0. check the PC
    Step "Step 1/6 - Checking your system" 10
    if (-not [Environment]::Is64BitOperatingSystem) { throw "SaffronClipper requires 64-bit Windows." }
    $drive = (Get-Item $InstallDir).PSDrive
    $freeGB = [math]::Round($drive.Free / 1GB, 1)
    Say ("Windows: " + [Environment]::OSVersion.VersionString + " | free disk on " + $drive.Name + ": " + $freeGB + " GB")
    if ($freeGB -lt 6) { throw "At least 6 GB of free disk space is required (only $freeGB GB available). Please free up some space and try again." }
    $hasGpu = $false
    if (Get-Command nvidia-smi -ErrorAction SilentlyContinue) {
        $g = & nvidia-smi --query-gpu=name,memory.total --format=csv,noheader 2>$null
        if ($LASTEXITCODE -eq 0 -and $g) { $hasGpu = $true; Say "NVIDIA GPU: $g" }
    }
    if (-not $hasGpu) { Say "No NVIDIA GPU detected: running in CPU mode (slower, but fully functional)." }

    # ---- 1. python
    Step "Step 2/6 - Python" 25
    $py = Real-Python
    if ($py) { Ok "Found Python: $py" }
    else {
        Say "Python not found. Installing Python 3.12 (about 3 minutes)..."
        $done = $false
        if (Get-Command winget -ErrorAction SilentlyContinue) {
            try {
                & winget install -e --id Python.Python.3.12 --scope user --silent --accept-package-agreements --accept-source-agreements | Out-Null
                Refresh-Path; $py = Real-Python; if ($py) { $done = $true }
            } catch {}
        }
        if (-not $done) {
            $installer = Join-Path $env:TEMP 'python-3.12-installer.exe'
            Download 'https://www.python.org/ftp/python/3.12.8/python-3.12.8-amd64.exe' $installer
            Start-Process -FilePath $installer -ArgumentList '/quiet', 'InstallAllUsers=0', 'PrependPath=1', 'Include_test=0', 'Include_launcher=0' -Wait
            Refresh-Path; $py = Real-Python
        }
        if (-not $py) { throw "Python installation failed. Please install Python 3.12 from python.org and run this setup again." }
        Ok "Python installed: $py"
    }

    # ---- 2. ffmpeg (portable copy inside the install folder, no PATH changes)
    Step "Step 3/6 - FFmpeg (for video processing)" 40
    $ffbin = ''
    $ffOnPath = (Get-Command ffmpeg -ErrorAction SilentlyContinue) -and (Get-Command ffprobe -ErrorAction SilentlyContinue)
    $ownFf = Join-Path $InstallDir 'ffmpeg\bin'
    if (Test-Path (Join-Path $ownFf 'ffmpeg.exe')) { $ffbin = $ownFf; Ok "FFmpeg is already present in this folder." }
    elseif ($ffOnPath) { Ok "FFmpeg is already installed on this computer." }
    else {
        $zip = Join-Path $env:TEMP 'ffmpeg-essentials.zip'
        Download 'https://www.gyan.dev/ffmpeg/builds/ffmpeg-release-essentials.zip' $zip
        $tmp = Join-Path $env:TEMP 'ffmpeg-unpack'
        if (Test-Path $tmp) { Remove-Item $tmp -Recurse -Force }
        Expand-Archive -Path $zip -DestinationPath $tmp -Force
        $root = Get-ChildItem $tmp -Directory | Select-Object -First 1
        New-Item -ItemType Directory -Force -Path (Join-Path $InstallDir 'ffmpeg') | Out-Null
        Copy-Item (Join-Path $root.FullName 'bin') (Join-Path $InstallDir 'ffmpeg') -Recurse -Force
        Remove-Item $zip, $tmp -Recurse -Force -ErrorAction SilentlyContinue
        $ffbin = $ownFf; Ok "FFmpeg installed."
    }

    # ---- 2b. a JavaScript runtime: YouTube hides some video qualities and can block downloads without one (best effort)
    if (-not (Get-Command deno -ErrorAction SilentlyContinue) -and -not (Get-Command node -ErrorAction SilentlyContinue)) {
        if (Get-Command winget -ErrorAction SilentlyContinue) {
            Say "Installing Deno (lightweight JavaScript runtime for YouTube)..."
            try { & winget install -e --id DenoLand.Deno --scope user --silent --accept-package-agreements --accept-source-agreements | Out-Null; Refresh-Path } catch { Warn "Could not install Deno (optional; YouTube download quality may be limited on some videos)." }
        } else { Warn "winget not found: if YouTube download quality is limited, install Deno from deno.com." }
    }

    # ---- 3. the app
    Step "Step 4/6 - Downloading SaffronClipper" 55
    $app = Join-Path $InstallDir 'app'
    New-Item -ItemType Directory -Force -Path $app | Out-Null
    if ($SourceDir) {
        Get-ChildItem $SourceDir -Force | Where-Object { $_.Name -notin @('.venv', 'data', '__pycache__', '.git') } | ForEach-Object { Copy-Item $_.FullName $app -Recurse -Force }
    } else {
        $zip = Join-Path $env:TEMP 'saffronclipper-main.zip'
        Download $ZipUrl $zip
        $tmp = Join-Path $env:TEMP 'saffronclipper-unpack'
        if (Test-Path $tmp) { Remove-Item $tmp -Recurse -Force }
        Expand-Archive -Path $zip -DestinationPath $tmp -Force
        $root = Get-ChildItem $tmp -Directory | Select-Object -First 1
        Get-ChildItem $root.FullName -Force | ForEach-Object { Copy-Item $_.FullName $app -Recurse -Force }
        Remove-Item $zip, $tmp -Recurse -Force -ErrorAction SilentlyContinue
    }
    if (-not (Test-Path (Join-Path $app 'app.py'))) { throw "Application files not found (app.py is missing). Please check your internet connection." }
    try {
        $sha = (Invoke-WebRequest -UseBasicParsing -Uri 'https://api.github.com/repos/saffronstudio-dev/saffronclipper/commits/main' -Headers @{ Accept = 'application/vnd.github.sha'; 'User-Agent' = 'SaffronClipper-installer' } -TimeoutSec 10).Content
        if ($sha -is [byte[]]) { $sha = [Text.Encoding]::ASCII.GetString($sha) }
        $sha = ([string]$sha).Trim()
        if ($sha.Length -eq 40) { Set-Content -Path (Join-Path $app '.neon_version') -Value $sha -Encoding ASCII -NoNewline }
    } catch {}
    Ok "App files ready: $app"

    # ---- 4. private python environment
    Step "Step 5/6 - Installing Python packages (this takes 3-6 minutes)" 60
    $venvPy = Join-Path $app '.venv\Scripts\python.exe'
    if (-not (Test-Path $venvPy)) { & $py -m venv (Join-Path $app '.venv'); if ($LASTEXITCODE -ne 0) { throw "Failed to create Python virtual environment." } }
    & $venvPy -m pip install --upgrade pip --quiet 2>$null
    $reqs = Get-Content (Join-Path $app 'requirements.txt') | ForEach-Object { $_.Trim() } | Where-Object { $_ -and -not $_.StartsWith('#') }
    $totalReqs = [Math]::Max(1, $reqs.Count)
    for ($ri = 0; $ri -lt $reqs.Count; $ri++) {
        $pkg = $reqs[$ri]
        $pkgPct = 60 + [int](28 * ($ri + 1) / $totalReqs)
        try { Write-Progress -Activity "SaffronClipper Setup" -Status "Installing $pkg ($($ri+1)/$totalReqs)" -PercentComplete $pkgPct } catch {}
        Write-Host ("  [{0,3}%] ({1}/{2}) {3} ... " -f $pkgPct, ($ri + 1), $totalReqs, $pkg) -NoNewline
        $prevEap = $ErrorActionPreference
        $ErrorActionPreference = 'Continue'
        $out = & $venvPy -m pip install $pkg --disable-pip-version-check 2>&1
        $pipCode = $LASTEXITCODE
        $ErrorActionPreference = $prevEap
        if ($pipCode -ne 0) {
            Write-Host "FAILED" -ForegroundColor Red
            throw "Failed to install package '$pkg'. Please check your internet connection and run setup again."
        }
        $outText = ($out | Out-String)
        if ($outText -match 'Successfully installed') { Write-Host "Installed" -ForegroundColor Green }
        elseif ($outText -match 'Requirement already satisfied') { Write-Host "Already installed" -ForegroundColor DarkGreen }
        else { Write-Host "Installed" -ForegroundColor Green }
    }
    & $venvPy -c "import fastapi, uvicorn, yt_dlp, numpy, cv2, faster_whisper, PIL; print('imports ok')"
    if ($LASTEXITCODE -ne 0) {
        # most common cause: the Microsoft Visual C++ runtime is missing (ctranslate2.dll could not be loaded)
        Warn "Package import check failed. Installing Microsoft Visual C++ Runtime and retrying..."
        if (Get-Command winget -ErrorAction SilentlyContinue) { & winget install -e --id Microsoft.VCRedist.2015+.x64 --silent --accept-package-agreements --accept-source-agreements | Out-Null }
        else { $vc = Join-Path $env:TEMP 'vc_redist.x64.exe'; Download 'https://aka.ms/vs/17/release/vc_redist.x64.exe' $vc; Start-Process $vc -ArgumentList '/install','/quiet','/norestart' -Wait }
        & $venvPy -c "import fastapi, uvicorn, yt_dlp, numpy, cv2, faster_whisper, PIL; print('imports ok')"
        if ($LASTEXITCODE -ne 0) { throw "Packages could not be imported. Please restart Windows and run setup again, or share install.log on GitHub Issues." }
    }
    Ok "Packages ready."

    # ---- optional extras
    Step "Optional extras"
    if ($hasGpu -and (Ask "Install NVIDIA GPU libraries (~1.2 GB) for faster local transcription on Twitch/MP4 videos?")) {
        & $venvPy -m pip install nvidia-cublas-cu12 "nvidia-cudnn-cu12==9.*" --quiet
        if ($LASTEXITCODE -eq 0) { Ok "GPU libraries installed." } else { Warn "GPU libraries could not be installed (CPU mode will be used)." }
    }
    $hasOllama = [bool](Get-Command ollama -ErrorAction SilentlyContinue)
    $wantModel = $false
    if (-not $hasOllama) {
        if (-not $hasGpu) {
            Say "No dedicated NVIDIA GPU detected: Ollama runs on CPU (uses ~4-6 GB RAM and is slower)."
            Say "You can safely choose 'n' — clipping, captions, and facecam layouts still work without it, or you can add a free cloud AI key later in Settings."
        } else {
            Say "NVIDIA GPU detected: Ollama can generate AI titles, hooks, and moment scores fast locally."
        }
        if (Ask "Install optional Ollama + llama3.2:3b (~2.5 GB) for AI titles, hooks, and moment scoring?") {
            if (Get-Command winget -ErrorAction SilentlyContinue) {
                & winget install -e --id Ollama.Ollama --silent --accept-package-agreements --accept-source-agreements | Out-Null
                Refresh-Path
            } else { Warn "winget not found: please install Ollama from ollama.com, then run: ollama pull llama3.2:3b" }
            $hasOllama = [bool](Get-Command ollama -ErrorAction SilentlyContinue)
            $wantModel = $true
        } else { Say "Skipped Ollama: the app will still work with simple titles/hooks (you can install Ollama later)." }
    } else {
        $have = (& ollama list 2>$null) -join "`n"
        if ($have -match 'llama3\.2:3b') { Ok "Ollama and AI model are already installed." }
        elseif (Ask "Ollama detected. Download the llama3.2:3b AI model (~2 GB)?") { $wantModel = $true }
    }
    if ($wantModel -and $hasOllama) {
        try { & ollama pull llama3.2:3b; Ok "AI model ready." } catch { Warn "Could not download the model. You can run this later: ollama pull llama3.2:3b" }
    }

    # ---- start script + desktop shortcut
    Step "Step 6/6 - Creating shortcuts and launching" 95
    $startBat = Join-Path $InstallDir 'Start-SaffronClipper.bat'
    $pathLine = if ($ffbin) { "set `"PATH=$ffbin;%PATH%`"" } else { 'rem FFmpeg already on PATH' }
    $bat = @(
        '@echo off',
        'title SaffronClipper (close this window to stop)',
        'if not defined SAFFRONCLIPPER_PORT set SAFFRONCLIPPER_PORT=8770',
        $pathLine,
        'powershell -NoProfile -Command "try{Invoke-WebRequest -UseBasicParsing http://127.0.0.1:%SAFFRONCLIPPER_PORT%/healthz -TimeoutSec 2 | Out-Null; exit 0}catch{exit 1}"',
        'if %errorlevel%==0 (',
        '  start "" http://127.0.0.1:%SAFFRONCLIPPER_PORT%',
        '  exit /b 0',
        ')',
        "cd /d `"$app`"",
        'start "" /min powershell -NoProfile -WindowStyle Hidden -Command "for($i=0;$i -lt 90;$i++){try{Invoke-WebRequest -UseBasicParsing http://127.0.0.1:$env:SAFFRONCLIPPER_PORT/healthz -TimeoutSec 2 | Out-Null; Start-Process http://127.0.0.1:$env:SAFFRONCLIPPER_PORT; break}catch{Start-Sleep 1}}"',
        "`"$venvPy`" app.py"
    )
    Set-Content -Path $startBat -Value $bat -Encoding ASCII
    # same start script with the phone remote switched on (listens on the home network, PIN required; see README)
    $phoneBat = Join-Path $InstallDir 'Start-SaffronClipper-Phone.bat'
    Set-Content -Path $phoneBat -Value (@($bat[0], $bat[1], 'set SAFFRONCLIPPER_LAN=1') + $bat[2..($bat.Count - 1)]) -Encoding ASCII
    if (-not $NoShortcut) { try {
        $desk = [Environment]::GetFolderPath('Desktop')
        $sh = (New-Object -ComObject WScript.Shell).CreateShortcut((Join-Path $desk 'SaffronClipper.lnk'))
        $sh.TargetPath = $startBat; $sh.WorkingDirectory = $InstallDir; $sh.Description = 'SaffronClipper - Turn Any Video into Viral Shorts'
        $ico = Join-Path $app 'docs\icon.ico'
        if (Test-Path $ico) { $sh.IconLocation = "$ico,0" }
        $sh.Save()
        Ok "Created Desktop shortcut: 'SaffronClipper' (for phone remote, use Start-SaffronClipper-Phone.bat in $InstallDir)."
    } catch { Warn "Could not create Desktop shortcut. You can launch directly from: $startBat" } }

    Stop-Transcript | Out-Null
    Write-Host ""
    Write-Host "[100%] SETUP COMPLETE" -ForegroundColor Green
    try { Write-Progress -Activity "SaffronClipper Setup" -Completed } catch {}
    if ($NoShortcut) { Write-Host "  Next time: double-click $startBat to open in your browser (http://127.0.0.1:8770)." }
    else { Write-Host "  Next time: double-click 'SaffronClipper' on your Desktop to open (http://127.0.0.1:8770)." }
    Write-Host "  How to use: 1) Paste a video link  2) Click 'Make clips'  3) Preview and download MP4."
    Write-Host $(if ($NoShortcut) { "  Uninstall: delete the $InstallDir folder." } else { "  Uninstall: delete the $InstallDir folder and the Desktop shortcuts." })
    if (-not $NoStart) {
        Say "Starting SaffronClipper..."
        $env:Path = $(if ($ffbin) { "$ffbin;" } else { '' }) + $env:Path
        Start-Process -FilePath $startBat -WindowStyle Minimized
        Write-Host "  Your browser will open in a few seconds. If it does not open automatically, visit: http://127.0.0.1:8770"
    }
} catch {
    try { Stop-Transcript | Out-Null } catch {}
    Write-Host ""
    Write-Host "  SETUP FAILED" -ForegroundColor Red
    Write-Host "  Reason: $($_.Exception.Message)" -ForegroundColor Red
    Write-Host "  Log file: $log"
    Write-Host "  Help: share this log with an AI assistant or open an issue at: github.com/saffronstudio-dev/saffronclipper"
    exit 1
}
