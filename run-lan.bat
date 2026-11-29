@echo off
rem Starts Peptide Tracker so a phone or another computer on your network can open it too.
rem Other devices need the private access link printed below (also under Settings > LAN access).
rem The first time, Windows may ask whether Python can use the network: allow it on private networks only.
python "%~dp0app.py" --lan %*
if errorlevel 1 pause
