$ErrorActionPreference = 'Stop'
while ($true) {
  $memorySample = Get-CimInstance Win32_PerfFormattedData_PerfOS_Memory
  $diskSample = Get-CimInstance Win32_PerfFormattedData_PerfDisk_PhysicalDisk -Filter "Name='_Total'"
  @{
    at = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
    availableMiB = [double]$memorySample.AvailableMBytes
    pagesPerSecond = [double]$memorySample.PagesPersec
    diskBusyPercent = [double]$diskSample.PercentDiskTime
    diskQueue = [double]$diskSample.CurrentDiskQueueLength
    diskTransfersPerSecond = [double]$diskSample.DiskTransfersPersec
  } | ConvertTo-Json -Compress
  Start-Sleep -Milliseconds 500
}
