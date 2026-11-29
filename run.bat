@echo off
rem Starts Peptide Tracker and opens it in your browser. Extra arguments are passed through, e.g.:
rem   run.bat --db "D:\Data\peptides.sqlite"
python "%~dp0app.py" %*
if errorlevel 1 pause
