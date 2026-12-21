@echo off
setlocal EnableExtensions DisableDelayedExpansion
for /f "tokens=2 delims=:" %%a in ('chcp') do set "oldCP=%%a"
chcp 65001 >nul
pushd "%~dp0" || goto failed
where.exe node.exe >nul 2>&1 || goto missing
node.exe scripts\check-runtime.cjs || goto error
node.exe scripts\launch.mjs --open-browser
if errorlevel 1 goto error
popd
if defined oldCP chcp %oldCP% >nul
exit /b 0
:missing
echo 找不到 Node.js。请先安装 Node.js 22.14.0 或更高版本，再重新打开终端。
:error
popd
:failed
echo 启动失败。请检查上面的错误信息。
if not defined CI pause
if defined oldCP chcp %oldCP% >nul
exit /b 1
