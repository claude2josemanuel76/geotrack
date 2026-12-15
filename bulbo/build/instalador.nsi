; ============================================================
; GeoTrack Bulbo · instalador para Windows (NSIS 3, Unicode)
; ------------------------------------------------------------
; Instala la aplicación ya empaquetada (dist/win-unpacked) para
; el usuario, sin pedir permisos de administrador; crea los
; accesos directos, asocia los archivos .bulbo y deja el
; desinstalador en «Aplicaciones instaladas».
;
; Se compila con el makensis de Linux o de Windows, sin Wine:
;   makensis -DVERSION=1.0.0 -DSRC=<dist/win-unpacked> -DOUT=<instalador.exe> build/instalador.nsi
; ============================================================
Unicode true
SetCompressor /SOLID lzma
ManifestDPIAware true

!ifndef VERSION
  !error "Falta -DVERSION"
!endif
!ifndef SRC
  !error "Falta -DSRC (carpeta win-unpacked)"
!endif
!ifndef OUT
  !define OUT "GeoTrack-Bulbo-${VERSION}-Instalador.exe"
!endif

!define APP      "GeoTrack Bulbo"
!define EXE      "GeoTrack Bulbo.exe"
!define CLAVE    "GeoTrackBulbo"
!define TIPO     "GeoTrackBulbo.Anclaje"
!define AUTOR    "José Manuel Arnaiz Clemente"
!define DESINST  "Software\Microsoft\Windows\CurrentVersion\Uninstall\${CLAVE}"

Name "${APP} ${VERSION}"
OutFile "${OUT}"
InstallDir "$LOCALAPPDATA\Programs\${APP}"
InstallDirRegKey HKCU "Software\${CLAVE}" "Carpeta"
RequestExecutionLevel user
BrandingText "${APP} ${VERSION}"

VIProductVersion "${VERSION}.0"
VIAddVersionKey /LANG=1034 "ProductName" "${APP}"
VIAddVersionKey /LANG=1034 "ProductVersion" "${VERSION}"
VIAddVersionKey /LANG=1034 "FileVersion" "${VERSION}"
VIAddVersionKey /LANG=1034 "FileDescription" "Instalador de ${APP}"
VIAddVersionKey /LANG=1034 "CompanyName" "${AUTOR}"
VIAddVersionKey /LANG=1034 "LegalCopyright" "© 2026 ${AUTOR}"

!include "MUI2.nsh"
!include "x64.nsh"
!include "FileFunc.nsh"

!define MUI_ICON   "icon.ico"
!define MUI_UNICON "icon.ico"
!define MUI_ABORTWARNING
!define MUI_WELCOMEPAGE_TITLE "Instalación de ${APP}"
!define MUI_WELCOMEPAGE_TEXT "${APP} calcula el rozamiento del bulbo con el terreno en anclajes según la Guía para el diseño y la ejecución de anclajes al terreno en obras de carretera (DGC, 2001), y se enlaza con GeoTrack por archivos .bulbo.$\r$\n$\r$\nSe instala solo para este usuario y no hace falta ser administrador."
!define MUI_FINISHPAGE_RUN "$INSTDIR\${EXE}"
!define MUI_FINISHPAGE_RUN_TEXT "Abrir ${APP}"

!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "Spanish"

Function .onInit
  ${IfNot} ${RunningX64}
    MessageBox MB_ICONSTOP "${APP} necesita Windows de 64 bits."
    Abort
  ${EndIf}
FunctionEnd

Section "Instalar"
  SetOutPath "$INSTDIR"
  ; si la aplicación está abierta, los archivos no se pueden sustituir
  ClearErrors
  FileOpen $0 "$INSTDIR\${EXE}" a
  ${IfNot} ${Errors}
    FileClose $0
  ${ElseIf} ${FileExists} "$INSTDIR\${EXE}"
    MessageBox MB_ICONEXCLAMATION|MB_RETRYCANCEL "Cierra ${APP} antes de continuar." IDRETRY +2
    Abort
  ${EndIf}

  File /r "${SRC}\*.*"
  File "/oname=$INSTDIR\icono.ico" "icon.ico"
  WriteUninstaller "$INSTDIR\Desinstalar ${APP}.exe"

  CreateDirectory "$SMPROGRAMS\${APP}"
  CreateShortCut "$SMPROGRAMS\${APP}\${APP}.lnk" "$INSTDIR\${EXE}" "" "$INSTDIR\${EXE}" 0
  CreateShortCut "$SMPROGRAMS\${APP}\Desinstalar ${APP}.lnk" "$INSTDIR\Desinstalar ${APP}.exe"
  CreateShortCut "$DESKTOP\${APP}.lnk" "$INSTDIR\${EXE}" "" "$INSTDIR\${EXE}" 0

  ; archivos .bulbo
  WriteRegStr HKCU "Software\Classes\.bulbo" "" "${TIPO}"
  WriteRegStr HKCU "Software\Classes\${TIPO}" "" "Anclaje de ${APP}"
  WriteRegStr HKCU "Software\Classes\${TIPO}\DefaultIcon" "" "$INSTDIR\icono.ico"
  WriteRegStr HKCU "Software\Classes\${TIPO}\shell\open\command" "" '"$INSTDIR\${EXE}" "%1"'
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'

  ; «Aplicaciones instaladas»
  WriteRegStr HKCU "Software\${CLAVE}" "Carpeta" "$INSTDIR"
  WriteRegStr HKCU "${DESINST}" "DisplayName" "${APP}"
  WriteRegStr HKCU "${DESINST}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${DESINST}" "Publisher" "${AUTOR}"
  WriteRegStr HKCU "${DESINST}" "DisplayIcon" "$INSTDIR\${EXE}"
  WriteRegStr HKCU "${DESINST}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${DESINST}" "UninstallString" '"$INSTDIR\Desinstalar ${APP}.exe"'
  WriteRegDWORD HKCU "${DESINST}" "NoModify" 1
  WriteRegDWORD HKCU "${DESINST}" "NoRepair" 1
  ${GetSize} "$INSTDIR" "/S=0K" $0 $1 $2
  WriteRegDWORD HKCU "${DESINST}" "EstimatedSize" $0
SectionEnd

Section "Uninstall"
  Delete "$DESKTOP\${APP}.lnk"
  RMDir /r "$SMPROGRAMS\${APP}"
  ; solo se quita la asociación si sigue siendo la nuestra
  ReadRegStr $0 HKCU "Software\Classes\.bulbo" ""
  StrCmp $0 "${TIPO}" 0 +2
    DeleteRegKey HKCU "Software\Classes\.bulbo"
  DeleteRegKey HKCU "Software\Classes\${TIPO}"
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
  DeleteRegKey HKCU "${DESINST}"
  DeleteRegKey HKCU "Software\${CLAVE}"
  ; los archivos .bulbo del usuario no están aquí: no se tocan
  RMDir /r "$INSTDIR"
SectionEnd
