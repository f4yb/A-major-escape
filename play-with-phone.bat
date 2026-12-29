@echo off
rem Hot or Cold: Escape WITH phone tracking (the player walks, the phone tracks them).
rem For keyboard-only play, play-game.bat still works.
cd /d "%~dp0"
where python >nul 2>nul && (python -m pip install -q -r requirements.txt & python app.py) || (py -m pip install -q -r requirements.txt & py app.py)
pause
