@echo off
rem Une las dos partes del instalador de GeoTrack 3.19.0 en esta misma carpeta
cd /d "%~dp0"
copy /b GeoTrack-3.19.0-Instalador.parte0.bin+GeoTrack-3.19.0-Instalador.parte1.bin "GeoTrack-3.19.0-auditoria-Instalador.exe"
echo.
echo Comprobando el archivo...
certutil -hashfile "GeoTrack-3.19.0-auditoria-Instalador.exe" SHA256 | find /i "f1c8e2cd26196d58bc1edde58f9912580387878b92dc6fabdd667588d5316daf" >nul && echo Correcto: ya puedes ejecutar GeoTrack-3.19.0-auditoria-Instalador.exe || echo ERROR: falta alguna parte o esta danada. Vuelve a descargarlas.
pause
