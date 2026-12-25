Unicode true
!include "MUI2.nsh"
!include "x64.nsh"
Name "Omega Press PDF"
OutFile "OmegaPress-3.48.1-Setup-x64.exe"
InstallDir "$LOCALAPPDATA\Programs\Omega Press PDF"
RequestExecutionLevel user
SetCompressor zlib
Icon "Omega\resources\app\omega.ico"
UninstallIcon "Omega\resources\app\omega.ico"
VIProductVersion "3.48.1.0"
VIAddVersionKey "ProductName" "Omega Press PDF"
VIAddVersionKey "FileDescription" "Omega Press PDF Installer"
VIAddVersionKey "FileVersion" "3.48.1"
VIAddVersionKey "LegalCopyright" "Omega Press PDF contributors"
!define MUI_ABORTWARNING
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_COMPONENTS
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"
Function .onInit
 ${IfNot} ${RunningX64}
 MessageBox MB_OK "This release requires 64-bit Windows."
 Abort
 ${EndIf}
FunctionEnd
Section "Omega Press PDF (required)" App
 SectionIn RO
 SetShellVarContext current
 SetRegView 64
 SetOutPath "$INSTDIR"
 File /r "Omega\*.*"
 WriteUninstaller "$INSTDIR\Uninstall.exe"
 CreateShortcut "$SMPROGRAMS\Omega Press PDF.lnk" "$INSTDIR\OmegaPress.exe"
 WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\OmegaPressPDF" "DisplayName" "Omega Press PDF"
 WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\OmegaPressPDF" "DisplayVersion" "3.48.1"
 WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\OmegaPressPDF" "DisplayIcon" "$INSTDIR\OmegaPress.exe"
 WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\OmegaPressPDF" "UninstallString" '"$INSTDIR\Uninstall.exe"'
SectionEnd

!macro ExplorerCommands EXT
 !define OMEGAKEY "Software\Classes\SystemFileAssociations\.${EXT}\shell"
 WriteRegStr HKCU "${OMEGAKEY}\OmegaPress.Open" "" "Open with Omega Press PDF"
 WriteRegStr HKCU "${OMEGAKEY}\OmegaPress.Open" "Icon" '"$INSTDIR\OmegaPress.exe",0'
 WriteRegStr HKCU "${OMEGAKEY}\OmegaPress.Open" "MultiSelectModel" "Document"
 WriteRegStr HKCU "${OMEGAKEY}\OmegaPress.Open\command" "" '"$INSTDIR\OmegaPress.exe" -- "%1"'
 WriteRegStr HKCU "${OMEGAKEY}\OmegaPress.Combine" "" "Combine files in Omega Press PDF"
 WriteRegStr HKCU "${OMEGAKEY}\OmegaPress.Combine" "Icon" '"$INSTDIR\OmegaPress.exe",0'
 WriteRegStr HKCU "${OMEGAKEY}\OmegaPress.Combine" "MultiSelectModel" "Document"
 WriteRegStr HKCU "${OMEGAKEY}\OmegaPress.Combine\command" "" '"$INSTDIR\OmegaPress.exe" --omega-combine -- "%1"'
 !undef OMEGAKEY
!macroend
!macro RemoveExplorerCommands EXT
 DeleteRegKey HKCU "Software\Classes\SystemFileAssociations\.${EXT}\shell\OmegaPress.Open"
 DeleteRegKey HKCU "Software\Classes\SystemFileAssociations\.${EXT}\shell\OmegaPress.Combine"
!macroend
Section "Explorer right-click menus and Open with" Association
 SetRegView 64
 !insertmacro ExplorerCommands pdf
 !insertmacro ExplorerCommands jpg
 !insertmacro ExplorerCommands jpeg
 !insertmacro ExplorerCommands png
 !insertmacro ExplorerCommands bmp
 !insertmacro ExplorerCommands gif
 !insertmacro ExplorerCommands tif
 !insertmacro ExplorerCommands tiff
 !insertmacro ExplorerCommands webp
 !insertmacro ExplorerCommands avif
 !insertmacro ExplorerCommands jpe
 !insertmacro ExplorerCommands jfif
 !insertmacro ExplorerCommands svg
 !insertmacro ExplorerCommands ico
 !insertmacro ExplorerCommands cur
 SetRegView 64
 WriteRegStr HKCU "Software\Classes\OmegaPress.Document" "" "Omega Press PDF"
 WriteRegStr HKCU "Software\Classes\OmegaPress.Document\DefaultIcon" "" '"$INSTDIR\OmegaPress.exe",0'
 WriteRegStr HKCU "Software\Classes\OmegaPress.Document\shell\open\command" "" '"$INSTDIR\OmegaPress.exe" -- "%1"'
 WriteRegStr HKCU "Software\Classes\.pdf\OpenWithProgids" "OmegaPress.Document" ""
 WriteRegStr HKCU "Software\Classes\.jpg\OpenWithProgids" "OmegaPress.Document" ""
 WriteRegStr HKCU "Software\Classes\.jpeg\OpenWithProgids" "OmegaPress.Document" ""
 WriteRegStr HKCU "Software\Classes\.png\OpenWithProgids" "OmegaPress.Document" ""
 WriteRegStr HKCU "Software\Classes\.bmp\OpenWithProgids" "OmegaPress.Document" ""
 WriteRegStr HKCU "Software\Classes\.gif\OpenWithProgids" "OmegaPress.Document" ""
 WriteRegStr HKCU "Software\Classes\.tif\OpenWithProgids" "OmegaPress.Document" ""
 WriteRegStr HKCU "Software\Classes\.tiff\OpenWithProgids" "OmegaPress.Document" ""
 WriteRegStr HKCU "Software\Classes\Applications\OmegaPress.exe\SupportedTypes" ".pdf" ""
 WriteRegStr HKCU "Software\Classes\Applications\OmegaPress.exe\SupportedTypes" ".jpg" ""
 WriteRegStr HKCU "Software\Classes\Applications\OmegaPress.exe\SupportedTypes" ".jpeg" ""
 WriteRegStr HKCU "Software\Classes\Applications\OmegaPress.exe\SupportedTypes" ".png" ""
 WriteRegStr HKCU "Software\Classes\Applications\OmegaPress.exe\SupportedTypes" ".bmp" ""
 WriteRegStr HKCU "Software\Classes\Applications\OmegaPress.exe\SupportedTypes" ".gif" ""
 WriteRegStr HKCU "Software\Classes\Applications\OmegaPress.exe\SupportedTypes" ".tif" ""
 WriteRegStr HKCU "Software\Classes\Applications\OmegaPress.exe\SupportedTypes" ".tiff" ""
 WriteRegStr HKCU "Software\Classes\Applications\OmegaPress.exe\shell\open\command" "" '"$INSTDIR\OmegaPress.exe" -- "%1"'
 System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
SectionEnd
Section /o "Desktop shortcut" Desktop
 CreateShortcut "$DESKTOP\Omega Press PDF.lnk" "$INSTDIR\OmegaPress.exe"
SectionEnd
Section "Uninstall"
 SetShellVarContext current
 SetRegView 64
 !insertmacro RemoveExplorerCommands pdf
 !insertmacro RemoveExplorerCommands jpg
 !insertmacro RemoveExplorerCommands jpeg
 !insertmacro RemoveExplorerCommands png
 !insertmacro RemoveExplorerCommands bmp
 !insertmacro RemoveExplorerCommands gif
 !insertmacro RemoveExplorerCommands tif
 !insertmacro RemoveExplorerCommands tiff
 !insertmacro RemoveExplorerCommands webp
 !insertmacro RemoveExplorerCommands avif
 !insertmacro RemoveExplorerCommands jpe
 !insertmacro RemoveExplorerCommands jfif
 !insertmacro RemoveExplorerCommands svg
 !insertmacro RemoveExplorerCommands ico
 !insertmacro RemoveExplorerCommands cur
 Delete "$DESKTOP\Omega Press PDF.lnk"
 Delete "$SMPROGRAMS\Omega Press PDF.lnk"
 DeleteRegValue HKCU "Software\Classes\.pdf\OpenWithProgids" "OmegaPress.Document"
 DeleteRegValue HKCU "Software\Classes\.jpg\OpenWithProgids" "OmegaPress.Document"
 DeleteRegValue HKCU "Software\Classes\.jpeg\OpenWithProgids" "OmegaPress.Document"
 DeleteRegValue HKCU "Software\Classes\.png\OpenWithProgids" "OmegaPress.Document"
 DeleteRegValue HKCU "Software\Classes\.bmp\OpenWithProgids" "OmegaPress.Document"
 DeleteRegValue HKCU "Software\Classes\.gif\OpenWithProgids" "OmegaPress.Document"
 DeleteRegValue HKCU "Software\Classes\.tif\OpenWithProgids" "OmegaPress.Document"
 DeleteRegValue HKCU "Software\Classes\.tiff\OpenWithProgids" "OmegaPress.Document"
 DeleteRegKey HKCU "Software\Classes\OmegaPress.Document"
 DeleteRegKey HKCU "Software\Classes\Applications\OmegaPress.exe"
 DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\OmegaPressPDF"
 System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
 !include "manifest.nsh"
 Delete "$INSTDIR\Uninstall.exe"
 RMDir "$INSTDIR"
SectionEnd
