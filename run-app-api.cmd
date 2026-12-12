@echo off
cd /d %~dp0
if not exist logs mkdir logs
node apps\api\dist\main.js >> logs\kolapp-api.log 2>&1
