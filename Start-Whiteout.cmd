@echo off
cd /d "%~dp0"
title Whiteout - Indian Road Risk Atlas
node atlas.cjs %*
if errorlevel 1 pause
