; Included by electron-builder in the NSIS installer (see `nsis.include` in electron-builder.yml).

; Skip the "for me / for all users" page. An install for all users would need an admin prompt at
; every update.
!macro customInstallMode
  StrCpy $isForceCurrentInstall "1"
!macroend

; electron-builder has just stored this installer in the updater's cache: the next update is rebuilt
; from it. Drop the block map of the installer it replaced, which may come from a version that was
; downloaded and never installed; the app then fetches the one that matches.
!macro customInstall
  ${GetParent} "$LOCALAPPDATA\${APP_INSTALLER_STORE_FILE}" $R9
  Delete "$R9\current.blockmap"
!macroend

; The cache holds a full installer (~600 MB), so remove it with the app. An update also runs this
; uninstaller, from a setup that sits in that very folder: leave it alone then.
!macro customUnInstall
  ${ifNot} ${isUpdated}
    ${GetParent} "$LOCALAPPDATA\${APP_INSTALLER_STORE_FILE}" $R9
    RMDir /r "$R9"
  ${endIf}
!macroend
