# Registers a Windows Task Scheduler job that runs `npm run billing` every day at 6:00 am.
# The computer's clock must be on Georgia time (Eastern) for "6:00 am" to mean Georgia 6:00 am.
# Missed days are caught up by the next run. Remove it with:
#   Unregister-ScheduledTask -TaskName "RentalManagerBilling" -Confirm:$false
$project = Split-Path -Parent $PSScriptRoot
$npm = (Get-Command npm.cmd).Source
$action = New-ScheduledTaskAction -Execute $npm -Argument "run billing" -WorkingDirectory $project
$trigger = New-ScheduledTaskTrigger -Daily -At 6:00am
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -ExecutionTimeLimit (New-TimeSpan -Minutes 10)
Register-ScheduledTask -TaskName "RentalManagerBilling" -Action $action -Trigger $trigger -Settings $settings -Force
