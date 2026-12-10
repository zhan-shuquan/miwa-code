param([Parameter(Mandatory=$true)][string]$PrivateConfig)
$ErrorActionPreference = 'Stop'
$configPath = (Resolve-Path -LiteralPath $PrivateConfig).Path
$scriptPath = Join-Path $PSScriptRoot 'start-production-connector.ps1'
$taskName = 'MIWA-AIONE-ERP8081-ProductionConnector'
if (Get-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue) { throw 'Existing task found; inspect before updating it.' }
# Scheduled tasks outlive the shell that registers them. $PSHOME may point to
# a versioned application runtime that disappears on the next app update.
$shellPath = Join-Path $env:WINDIR 'System32/WindowsPowerShell/v1.0/powershell.exe'
if (!(Test-Path -LiteralPath $shellPath)) { throw 'Windows PowerShell is required for the persistent connector task.' }
# Scope policy to this approved local script process; do not change machine or
# user policy. RemoteSigned still requires signatures for downloaded scripts.
$action = New-ScheduledTaskAction -Execute $shellPath -Argument ('-NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy RemoteSigned -File "{0}" -PrivateConfig "{1}"' -f $scriptPath,$configPath) -WorkingDirectory $PSScriptRoot
$trigger = New-ScheduledTaskTrigger -AtLogOn -User ([System.Security.Principal.WindowsIdentity]::GetCurrent().Name)
$recoveryTrigger = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(5) -RepetitionInterval (New-TimeSpan -Minutes 5)
$principal = New-ScheduledTaskPrincipal -UserId ([System.Security.Principal.WindowsIdentity]::GetCurrent().Name) -LogonType Interactive -RunLevel Limited
$settings = New-ScheduledTaskSettingsSet -MultipleInstances IgnoreNew -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1) -ExecutionTimeLimit ([TimeSpan]::Zero) -StartWhenAvailable
$task = New-ScheduledTask -Action $action -Trigger @($trigger,$recoveryTrigger) -Principal $principal -Settings $settings
$task.Settings.Enabled = $false
Register-ScheduledTask -TaskName $taskName -InputObject $task | Out-Null
Write-Output 'Registered DISABLED. Enable/start only after approved production cutover. No ERP port is exposed.'
