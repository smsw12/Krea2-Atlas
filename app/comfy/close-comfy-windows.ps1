param([Parameter(Mandatory = $true)][string]$ProcessIds)

Add-Type @"
using System;
using System.Runtime.InteropServices;
using System.Collections.Generic;
public static class DshComfyWindowCloser {
  public delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);
  [DllImport("user32.dll")] static extern bool EnumWindows(EnumWindowsProc cb, IntPtr lParam);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr hWnd);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint pid);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowTextLength(IntPtr hWnd);
  [DllImport("user32.dll", SetLastError = true)] static extern bool PostMessage(IntPtr hWnd, uint msg, IntPtr wParam, IntPtr lParam);
  public static int Close(string csv) {
    var set = new HashSet<uint>();
    foreach (var part in csv.Split(new char[] { ',' }, StringSplitOptions.RemoveEmptyEntries)) {
      uint pid;
      if (uint.TryParse(part.Trim(), out pid)) set.Add(pid);
    }
    int count = 0;
    EnumWindows((h, l) => {
      if (!IsWindowVisible(h)) return true;
      uint pid;
      GetWindowThreadProcessId(h, out pid);
      if (!set.Contains(pid)) return true;
      if (GetWindowTextLength(h) == 0) return true;
      PostMessage(h, 0x0010, IntPtr.Zero, IntPtr.Zero);
      count++;
      return true;
    }, IntPtr.Zero);
    return count;
  }
}
"@

[Console]::Out.Write([DshComfyWindowCloser]::Close($ProcessIds))
