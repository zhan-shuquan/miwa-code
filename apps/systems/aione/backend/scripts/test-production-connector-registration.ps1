$ErrorActionPreference = 'Stop'
# Exercise registration without creating a task or reading production secrets.
$configPath = [System.IO.Path]::GetTempFileName()
$registrationState = @{task=$null;existing=$false}
function Get-ScheduledTask { param($TaskName, $ErrorAction) if ($registrationState.existing) { return @{ TaskName=$TaskName } } }
function New-ScheduledTaskAction { param($Execute,$Argument,$WorkingDirectory) return @{Execute=$Execute;Arguments=$Argument;WorkingDirectory=$WorkingDirectory} }
function New-ScheduledTaskTrigger { param([switch]$AtLogOn,$User,[switch]$Once,$At,$RepetitionInterval) return @{User=$User;AtLogOn=$AtLogOn;Once=$Once;At=$At;RepetitionInterval=$RepetitionInterval} }
function New-ScheduledTaskPrincipal { param($UserId,$LogonType,$RunLevel) return @{UserId=$UserId;LogonType=$LogonType;RunLevel=$RunLevel} }
function New-ScheduledTaskSettingsSet { param($MultipleInstances,$RestartCount,$RestartInterval,$ExecutionTimeLimit,[switch]$StartWhenAvailable) return @{Enabled=$true;MultipleInstances=$MultipleInstances} }
function New-ScheduledTask { param($Action,$Trigger,$Principal,$Settings) return @{Action=$Action;Trigger=$Trigger;Principal=$Principal;Settings=$Settings} }
function Register-ScheduledTask { param($TaskName,$InputObject) $registrationState.task=$InputObject }
try {
    & (Join-Path $PSScriptRoot 'register-production-connector.ps1') -PrivateConfig $configPath
    $task=$registrationState.task
    $expected=Join-Path $env:WINDIR 'System32/WindowsPowerShell/v1.0/powershell.exe'
    if ($task.Action.Execute -ne $expected) { throw 'Task must use the stable Windows executable' }
    if ($task.Action.Arguments -notmatch '-ExecutionPolicy RemoteSigned ') { throw 'Task-local policy missing' }
    if ($task.Action.Arguments -notlike ('*-PrivateConfig "{0}"' -f $configPath)) { throw 'Config path must remain quoted' }
    if ($task.Settings.Enabled -ne $false) { throw 'New production task must remain disabled' }
    if ($task.Settings.MultipleInstances -ne 'IgnoreNew') { throw 'Recovery must not start duplicate connectors' }
    if ($task.Trigger.Count -ne 2 -or !$task.Trigger[0].AtLogOn -or !$task.Trigger[1].Once -or $task.Trigger[1].RepetitionInterval.TotalMinutes -ne 5) { throw 'Logon and five-minute recovery triggers required' }
    if ($task.Principal.RunLevel -ne 'Limited' -or $task.Principal.LogonType -ne 'Interactive') { throw 'Task privileges changed' }
    $registrationState.existing=$true
    $rejected=$false
    try { & (Join-Path $PSScriptRoot 'register-production-connector.ps1') -PrivateConfig $configPath } catch {
        if ($_.Exception.Message -notlike 'Existing task found*') { throw }
        $rejected=$true
    }
    if (!$rejected) { throw 'Existing task must not be overwritten' }
    Write-Output 'Production connector registration contract PASS (no scheduled tasks created)'
} finally { Remove-Item -LiteralPath $configPath }
