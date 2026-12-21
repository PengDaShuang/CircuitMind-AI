@echo off
setlocal EnableExtensions DisableDelayedExpansion
for /f "tokens=2 delims=:" %%a in ('chcp') do set "oldCP=%%a"
chcp 65001 >nul
pushd "%~dp0" || goto failed
where.exe node.exe >nul 2>&1 || goto missing
where.exe npm.cmd >nul 2>&1 || goto missing
node.exe scripts\check-runtime.cjs || goto error
call npm.cmd ci --include=dev --no-audit --no-fund
if errorlevel 1 goto error
call npm.cmd run build
if errorlevel 1 goto error
if not defined CIRCUITMIND_INSTALL_FROM_START echo 构建完成。双击 start.cmd 启动。
popd
if defined oldCP chcp %oldCP% >nul
exit /b 0
:missing
echo 请先安装 Node.js 22.14.0 或更高版本及 npm，再重新打开终端。
:error
popd
:failed
echo 安装或构建失败。请检查上面的错误信息。
if not defined CI if not defined CIRCUITMIND_INSTALL_FROM_START pause
if defined oldCP chcp %oldCP% >nul
exit /b 1
