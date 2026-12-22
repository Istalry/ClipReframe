@echo off
rem Command line of ClipReframe. A script waits for the app and passes on its result; typing
rem ClipReframe.exe in a terminal does neither.
setlocal
rem Some editors set this variable, which would start the app as plain Node.
set "ELECTRON_RUN_AS_NODE="
"%~dp0ClipReframe.exe" --cli %*
exit /b %ERRORLEVEL%
