@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo Iniciando Noctis Codex en modo RED LOCAL (visible para moviles en /mesa)...
where py >nul 2>nul
if %errorlevel%==0 (
  py app.py --host 0.0.0.0 --port 8765 %*
) else (
  python app.py --host 0.0.0.0 --port 8765 %*
)
if errorlevel 1 (
  echo.
  echo Hubo un error al iniciar el servidor. Asegurate de tener Python 3 instalado.
  pause
)
