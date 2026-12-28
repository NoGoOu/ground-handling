@echo off
rem The commands of the test on the owner's laptop (README, "Szerver a sajat laptopon"):
rem   ops\laptop.cmd
rem The work is done by ops/laptop.sh, in the bash of Git for Windows.
setlocal
set "GIT_BASH="
for /f "delims=" %%G in ('where git 2^>nul') do if not defined GIT_BASH if exist "%%~dpG..\bin\bash.exe" set "GIT_BASH=%%~dpG..\bin\bash.exe"
if not defined GIT_BASH if exist "%ProgramFiles%\Git\bin\bash.exe" set "GIT_BASH=%ProgramFiles%\Git\bin\bash.exe"
if not defined GIT_BASH (
  echo A Git for Windows nem talalhato. Telepites: winget install Git.Git
  exit /b 1
)
"%GIT_BASH%" "%~dp0laptop.sh" %*
exit /b %ERRORLEVEL%
