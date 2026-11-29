@echo off
rem Starts Peptide Tracker in demo mode: random sample orders, inventory and doses in a temporary
rem database (deleted on exit). Your own database is not opened. Compounds come from the library.
python "%~dp0app.py" --demo %*
if errorlevel 1 pause
