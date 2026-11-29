@echo off
title n8n Inizitech - NO CIERRES ESTA VENTANA (cierrala para apagar n8n)
echo Prendiendo n8n... en unos segundos se abre el navegador.
echo Para apagar n8n, cierra esta ventana.
start "" cmd /c "timeout /t 25 /nobreak >nul & start http://localhost:5678"
call n8n
