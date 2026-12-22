; Included by electron-builder in the NSIS installer (see `nsis.include` in electron-builder.yml).

; Skip the "for me / for all users" page. An install for all users would need an admin prompt at
; every update.
!macro customInstallMode
  StrCpy $isForceCurrentInstall "1"
!macroend

; electron-builder keeps a copy of the ~575 MB installer for differential updates, which ClipReframe
; does not use.
!macro customInstall
  Delete "$LOCALAPPDATA\${APP_INSTALLER_STORE_FILE}"
!macroend
