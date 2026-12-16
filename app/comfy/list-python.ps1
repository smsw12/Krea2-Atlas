$rows = @(Get-CimInstance Win32_Process -Filter "Name='python.exe' OR Name='pythonw.exe'" |
  ForEach-Object {
    [pscustomobject]@{
      ProcessId      = [int]$_.ProcessId
      CommandLine    = [string]$_.CommandLine
      ExecutablePath = [string]$_.ExecutablePath
    }
  })
ConvertTo-Json -InputObject $rows -Compress
