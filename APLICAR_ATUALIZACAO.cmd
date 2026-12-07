@echo off
setlocal
set "APP_FURNAS=C:\Users\Welton Dionisio\Desktop\Base de Dados\Projeto Furnas\furnas_app"
set "PACOTE_FURNAS=%~dp0"
if not exist "%APP_FURNAS%\package.json" (
 echo Pasta do app nao encontrada: "%APP_FURNAS%"
 echo Edite APP_FURNAS neste arquivo caso tenha movido o projeto.
 pause
 exit /b 1
)
for %%F in ("api\assistente.js" "server\assistente-core.js" "server\assistente-perimetros.js" "server\redacao-furnas.js" "site\assets\app.js" "site\assets\assistente.js" "site\assets\perimetros.js" "site\assets\redacao-furnas.js" "site\assets\texto-assistente.js" "site\index.html" "site\comparacao.html" "site\indicadores.html" "site\dados.html") do (
 if not exist "%PACOTE_FURNAS%%%~F" (
  echo Arquivo ausente no pacote: %%~F
  echo Extraia o ZIP inteiro antes de executar este instalador.
  pause
  exit /b 1
 )
)
if /I "%PACOTE_FURNAS%"=="%APP_FURNAS%\" goto instalado
set "BACKUP_FURNAS=%APP_FURNAS%\..\Backup_Furnas_Prosa3_%RANDOM%_%RANDOM%"
for %%F in ("api\assistente.js" "server\assistente-core.js" "server\assistente-perimetros.js" "server\redacao-furnas.js" "site\assets\app.js" "site\assets\assistente.js" "site\assets\perimetros.js" "site\assets\redacao-furnas.js" "site\assets\texto-assistente.js" "site\index.html" "site\comparacao.html" "site\indicadores.html" "site\dados.html") do (
 if exist "%APP_FURNAS%\%%~F" (
  for %%P in ("%BACKUP_FURNAS%\%%~F") do if not exist "%%~dpP" mkdir "%%~dpP"
  copy /Y "%APP_FURNAS%\%%~F" "%BACKUP_FURNAS%\%%~F" >nul
  if errorlevel 1 goto erro
 )
)
for %%F in ("api\assistente.js" "server\assistente-core.js" "server\assistente-perimetros.js" "server\redacao-furnas.js" "site\assets\app.js" "site\assets\assistente.js" "site\assets\perimetros.js" "site\assets\redacao-furnas.js" "site\assets\texto-assistente.js" "site\index.html" "site\comparacao.html" "site\indicadores.html" "site\dados.html") do (
 for %%P in ("%APP_FURNAS%\%%~F") do if not exist "%%~dpP" mkdir "%%~dpP"
 copy /Y "%PACOTE_FURNAS%%%~F" "%APP_FURNAS%\%%~F" >nul
 if errorlevel 1 goto erro
)
echo Backup: "%BACKUP_FURNAS%"
:instalado
echo.
echo Arquivos atualizados em "%APP_FURNAS%".
echo Envie os arquivos atualizados ao GitHub e faca um novo deploy na Vercel.
echo Para testar localmente, reinicie npm run dev na pasta do app.
echo Recarregue o navegador com Ctrl+F5 e use Limpar conversa.
pause
exit /b 0
:erro
echo.
echo Falha ao copiar um arquivo. Confira as permissoes da pasta.
echo Os arquivos anteriores estao em "%BACKUP_FURNAS%".
pause
exit /b 1
