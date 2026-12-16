$rows = @(Get-CimInstance Win32_Process -Filter "Name='Comfy Desktop.exe'" |
  Where-Object { $_.CommandLine -notmatch '--type=' } |
  ForEach-Object {
    [pscustomobject]@{
      ProcessId      = [int]$_.ProcessId
      ExecutablePath = $_.ExecutablePath
    }
  })
ConvertTo-Json -InputObject $rows -Compress
