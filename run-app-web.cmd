@echo off
cd /d %~dp0
if not exist logs mkdir logs
npm run dev:web >> logs\kolapp-web.log 2>&1
