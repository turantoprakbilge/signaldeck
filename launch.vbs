Set WshShell = CreateObject("WScript.Shell")
Set FSO = CreateObject("Scripting.FileSystemObject")
AppDir = FSO.GetParentFolderName(WScript.ScriptFullName)
ElectronExe = AppDir & "\node_modules\electron\dist\electron.exe"
If FSO.FileExists(ElectronExe) Then
  WshShell.CurrentDirectory = AppDir
  WshShell.Run """" & ElectronExe & """ """ & AppDir & """", 1, False
Else
  WshShell.Run "cmd /c cd /d """ & AppDir & """ && npm start", 0, False
End If
