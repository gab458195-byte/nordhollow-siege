@echo off
title Nordhollow Siege
cd /d "%~dp0"
echo Demarrage du serveur local...
start "" "http://localhost:3458"
node server.js
