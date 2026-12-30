@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo Iniciando Noctis Codex - Seguidor de Campana (Vampiro: la Mascarada)...
where py >nul 2>nul
if %errorlevel%==0 (
  py app.py %*
) else (
  python app.py %*
)
if errorlevel 1 (
  echo.
  echo Hubo un error al iniciar el servidor. Asegurate de tener Python 3 instalado.
  pause
)
