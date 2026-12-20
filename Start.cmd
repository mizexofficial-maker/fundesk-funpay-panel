@echo off
setlocal
cd /d "%~dp0"
where py >nul 2>nul
if errorlevel 1 goto plain
py -3 app.py
goto done
:plain
python app.py
:done
if not errorlevel 1 exit /b
echo Check Python 3.10 or newer, folder permissions and port 18341. See README.txt
pause
