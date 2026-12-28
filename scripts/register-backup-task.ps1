# Registers a weekly (Sunday 2:00 am) Windows Task Scheduler job that runs `npm run backup`.
# Needs BACKUP_DIR, BACKUP_PASSWORD and ADMIN_DATABASE_URL in .env.local. Remove it with:
#   Unregister-ScheduledTask -TaskName "RentalManagerBackup" -Confirm:$false
$project = Split-Path -Parent $PSScriptRoot
$npm = (Get-Command npm.cmd).Source
$action = New-ScheduledTaskAction -Execute $npm -Argument "run backup" -WorkingDirectory $project
$trigger = New-ScheduledTaskTrigger -Weekly -DaysOfWeek Sunday -At 2:00am
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -ExecutionTimeLimit (New-TimeSpan -Minutes 30)
Register-ScheduledTask -TaskName "RentalManagerBackup" -Action $action -Trigger $trigger -Settings $settings -Force
