' toto desktop store - start start-toto-store.bat with no window (log: desktop-store\toto-store.log)
Dim fso, sh, here, q
Set fso = CreateObject("Scripting.FileSystemObject")
Set sh = CreateObject("WScript.Shell")
here = fso.GetParentFolderName(WScript.ScriptFullName)
q = Chr(34)
sh.CurrentDirectory = here
sh.Run "cmd.exe /c " & q & q & here & "\start-toto-store.bat" & q & " > " & q & fso.GetParentFolderName(here) & "\toto-store.log" & q & " 2>&1" & q, 0, False
