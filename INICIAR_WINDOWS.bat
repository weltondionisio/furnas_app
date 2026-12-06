@echo off
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
  echo Node.js nao encontrado. Use: py -m http.server 5173 --directory site
  pause
  exit /b 1
)
echo Abra http://localhost:5173/ no seu navegador.
call npm run dev
pause
