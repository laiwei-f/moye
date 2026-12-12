@echo off
setlocal
pushd "%~dp0"
set "MOYE_NODE="
for /f "delims=" %%N in ('where node.exe 2^>nul') do if not defined MOYE_NODE set "MOYE_NODE=%%N"
if not defined MOYE_NODE if exist "%USERPROFILE%\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin\node.exe" set "MOYE_NODE=%USERPROFILE%\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin\node.exe"
if not defined MOYE_NODE (
  echo Opening offline reader in your default browser...
  start "" "%~dp0index.html"
  popd
  exit /b
)
echo Moye Reader - http://127.0.0.1:4173
echo Keep this window open while reading. Press Ctrl+C to stop.
"%MOYE_NODE%" "%~dp0server.cjs" --open
if errorlevel 1 pause
popd
