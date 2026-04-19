@echo off
:: Windows → WSL2 포트포워딩 설정 (관리자 권한 필요)

net session >nul 2>&1
if %errorLevel% neq 0 (
    echo [ERROR] 관리자 권한으로 실행해주세요.
    echo 이 파일을 우클릭 후 "관리자 권한으로 실행" 선택
    pause
    exit /b 1
)

echo === WSL2 IP 조회 ===
for /f "tokens=*" %%i in ('wsl -e bash -c "ip addr show eth0 | grep 'inet ' | awk '{print $2}' | cut -d/ -f1"') do set WSL_IP=%%i
echo WSL2 IP: %WSL_IP%

echo === 기존 포트포워딩 제거 ===
netsh interface portproxy delete v4tov4 listenport=8090 listenaddress=0.0.0.0 >nul 2>&1

echo === 포트포워딩 설정 (0.0.0.0:8090 → %WSL_IP%:8090) ===
netsh interface portproxy add v4tov4 listenport=8090 listenaddress=0.0.0.0 connectport=8090 connectaddress=%WSL_IP%

echo === 방화벽 규칙 추가 ===
netsh advfirewall firewall delete rule name="n8n-8090" >nul 2>&1
netsh advfirewall firewall add rule name="n8n-8090" dir=in action=allow protocol=TCP localport=8090

echo.
echo 완료! 브라우저에서 접속: http://localhost:8090
echo.
pause
