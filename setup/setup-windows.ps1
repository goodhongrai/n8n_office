# n8n Wrapper — Windows (Docker Desktop) 최초 셋업
# git clone 이후 한 번만 실행
# PowerShell에서: .\setup\setup-windows.ps1

$ErrorActionPreference = "Stop"
$ProjectDir = Split-Path $PSScriptRoot -Parent

Write-Host ""
Write-Host "======================================" -ForegroundColor Cyan
Write-Host "  n8n Wrapper — Windows 최초 셋업" -ForegroundColor Cyan
Write-Host "======================================" -ForegroundColor Cyan
Write-Host ""

# Docker 확인
try {
    $dockerVersion = docker version --format "{{.Server.Version}}" 2>$null
    Write-Host "[OK] Docker $dockerVersion" -ForegroundColor Green
} catch {
    Write-Host "[오류] Docker Desktop이 실행 중이지 않거나 설치되어 있지 않습니다." -ForegroundColor Red
    Write-Host "  https://www.docker.com/products/docker-desktop 에서 설치 후 재실행하세요."
    exit 1
}

# Node.js 확인 (선택 — custom-nodes 빌드용)
$nodeInstalled = $false
try {
    $nodeVer = node -e "console.log(process.version)" 2>$null
    $nodeMajor = [int]($nodeVer -replace "v(\d+)\..*", '$1')
    if ($nodeMajor -lt 18) {
        Write-Host "[경고] Node.js 18 이상 권장 (현재: $nodeVer). custom-nodes 빌드가 건너뛰어집니다." -ForegroundColor Yellow
    } else {
        Write-Host "[OK] Node.js $nodeVer" -ForegroundColor Green
        $nodeInstalled = $true
    }
} catch {
    Write-Host "[경고] Node.js 미설치. custom-nodes 빌드를 건너뜁니다." -ForegroundColor Yellow
    Write-Host "  https://nodejs.org 에서 설치하면 커스텀 노드를 빌드할 수 있습니다."
}

Write-Host ""

# .env 생성
$envFile = Join-Path $ProjectDir ".env"
$envExample = Join-Path $ProjectDir ".env.example"

if (-not (Test-Path $envFile)) {
    Copy-Item $envExample $envFile

    # N8N_ENCRYPTION_KEY 자동 생성
    $key = -join ((1..32) | ForEach-Object { '{0:x}' -f (Get-Random -Max 16) })
    (Get-Content $envFile) -replace "change-this-to-random-32-char-string", $key | Set-Content $envFile
    Write-Host "[OK] .env 파일 생성 완료 (N8N_ENCRYPTION_KEY 자동 설정)" -ForegroundColor Green
    Write-Host ""
    Write-Host "  사내 Docker mirror를 사용한다면 .env 파일의 N8N_IMAGE 값을 변경하세요:" -ForegroundColor Yellow
    Write-Host "    N8N_IMAGE=your-registry.company.com/n8nio/n8n:latest" -ForegroundColor Yellow
    Write-Host ""
    $answer = Read-Host "  .env 파일을 지금 편집하시겠습니까? [y/N]"
    if ($answer -match '^[Yy]$') {
        notepad $envFile
        Read-Host "  편집 완료 후 Enter를 누르세요"
    }
} else {
    Write-Host "[OK] .env 파일 확인됨" -ForegroundColor Green
}

Write-Host ""

# custom-nodes 빌드
if ($nodeInstalled) {
    Write-Host "[3/4] custom-nodes 빌드 중..." -ForegroundColor Cyan
    $nodesDir = Join-Path $ProjectDir "custom-nodes"
    Get-ChildItem $nodesDir -Directory | Where-Object { $_.Name -ne "_template" } | ForEach-Object {
        $pkgFile = Join-Path $_.FullName "package.json"
        $tscFile  = Join-Path $_.FullName "tsconfig.json"
        if ((Test-Path $pkgFile) -and (Test-Path $tscFile)) {
            Write-Host "  빌드: $($_.Name)" -NoNewline
            try {
                Push-Location $_.FullName
                npm install --ignore-scripts --silent 2>$null
                npm run build --silent 2>$null
                Write-Host " ✓" -ForegroundColor Green
            } catch {
                Write-Host " ✗ (건너뜀)" -ForegroundColor Yellow
            } finally {
                Pop-Location
            }
        }
    }
} else {
    Write-Host "[3/4] custom-nodes 빌드 건너뜀 (Node.js 없음)" -ForegroundColor Yellow
}

Write-Host ""

# n8n 시작
Write-Host "[4/4] n8n 컨테이너 시작 중..." -ForegroundColor Cyan
Set-Location $ProjectDir
docker compose up -d

# 응답 대기
Write-Host "      n8n 응답 대기 중..."
$envContent = Get-Content $envFile | Where-Object { $_ -match "^N8N_PORT=" }
$port = if ($envContent) { ($envContent -split "=")[1].Trim() } else { "8090" }
$url = "http://localhost:$port"

$ready = $false
for ($i = 1; $i -le 30; $i++) {
    try {
        $res = Invoke-WebRequest -Uri "$url/healthz" -UseBasicParsing -TimeoutSec 2 -ErrorAction SilentlyContinue
        if ($res.StatusCode -eq 200) { $ready = $true; break }
    } catch {}
    Start-Sleep -Seconds 2
}

if (-not $ready) {
    Write-Host "[오류] n8n이 응답하지 않습니다. 로그를 확인하세요:" -ForegroundColor Red
    Write-Host "  docker compose logs n8n"
    exit 1
}

Write-Host ""
Write-Host "======================================"  -ForegroundColor Cyan
Write-Host "  셋업 완료!" -ForegroundColor Green
Write-Host "  n8n UI: $url" -ForegroundColor Cyan
Write-Host "  ID: admin  /  PW: changeme (.env 참조)" -ForegroundColor Cyan
Write-Host "======================================" -ForegroundColor Cyan
Write-Host ""

$open = Read-Host "브라우저를 열까요? [Y/n]"
if ($open -notmatch '^[Nn]$') {
    Start-Process $url
}
