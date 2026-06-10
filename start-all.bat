@echo off
echo Starting GetHelp Platform...

:: Secure current working directory to the script's directory
cd /d "%~dp0"

start "GetHelp Backend (Port 3000)" cmd /k "cd backend && npm run dev"
:: Delay using ping, avoiding timeout redirection errors
ping 127.0.0.1 -n 3 >nul

start "GetHelp Admin App (Port 3001)" cmd /k "cd admin && npm run dev"
start "GetHelp User Website (Port 3002)" cmd /k "cd website && npm run dev"
start "GetHelp Technician App (Port 3003)" cmd /k "cd technician && npm run dev"

echo All services are starting up in separate windows!
echo - Backend: http://localhost:3000
echo - Admin App: http://localhost:3001
echo - User Website: http://localhost:3002
echo - Technician App: http://localhost:3003