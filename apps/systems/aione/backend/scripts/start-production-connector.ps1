param([Parameter(Mandatory=$true)][string]$PrivateConfig)
$ErrorActionPreference = 'Stop'
$settings = Get-Content -LiteralPath $PrivateConfig -Raw | ConvertFrom-Json
if ($settings.cutoverApproved -ne $true) { throw 'Formal connection has not been approved.' }
if ($settings.origin -ne 'https://aione.miwa-happyhouse.com' -or $settings.container -ne 'miwa-erp-dev-backend-1' -or $settings.site -ne 'miwa-dev.localhost') { throw 'Production connection target mismatch.' }
$secret = Import-Clixml -LiteralPath $settings.tokenFile
if ($secret -isnot [System.Security.SecureString]) { throw 'Expected a Windows user-encrypted SecureString token.' }
$env:AIONE_PRODUCTION_CONNECTOR_TOKEN = [System.Net.NetworkCredential]::new('', $secret).Password
$env:AIONE_CONNECTOR_ENV = 'production'
$env:AIONE_PRODUCTION_CONNECTOR_APPROVED = '1'
$env:AIONE_CLOUD_URL = $settings.origin
$env:AIONE_EMPLOYEE_AUTH_MANAGEMENT = 'true'
$env:AIONE_EMPLOYEE_PERMISSION_WRITEBACK = if ($settings.employeePermissionWritebackApproved -eq $true) { 'true' } else { 'false' }
$env:DOCKER_EXE = Join-Path $env:LOCALAPPDATA 'Programs/DockerDesktop/resources/bin/docker.exe'
$env:AIONE_PRODUCT_FILE_STATE = if ($settings.productFileState) { $settings.productFileState } else { Join-Path (Split-Path -Parent $PrivateConfig) 'product-file-state' }
$env:AIONE_CONNECTOR_LOG_DIR = Join-Path (Split-Path -Parent $PrivateConfig) 'connector-logs'
Remove-Item Env:AIONE_CONNECTOR_TOKEN -ErrorAction SilentlyContinue
Remove-Item Env:AIONE_CONNECTOR_ONCE -ErrorAction SilentlyContinue
$nodePath = Join-Path $env:ProgramFiles 'nodejs/node.exe'
if (!(Test-Path -LiteralPath $nodePath)) { throw 'Stable Node.js installation is required.' }
try {
    & $nodePath (Join-Path $PSScriptRoot 'local-erp-selection-connector.mjs')
    if ($LASTEXITCODE -ne 0) { throw 'Production connector stopped unexpectedly.' }
} finally {
    Remove-Item Env:AIONE_PRODUCTION_CONNECTOR_TOKEN -ErrorAction SilentlyContinue
}
