$ErrorActionPreference='Stop'
$packageRoot=$PSScriptRoot
$artifactRoot=Join-Path $PSScriptRoot '../../../../.aione/pc-extension-artifacts'
$files=@('manifest.json','background.js','popup.html','popup.js','popup.css','capture.js','opportunity-metadata.js','icons/mark-16.png','icons/mark-32.png','icons/mark-48.png','icons/mark-128.png')
$manifest=Get-Content -LiteralPath (Join-Path $packageRoot 'manifest.json') -Raw | ConvertFrom-Json
if($manifest.host_permissions.Count -ne 1 -or $manifest.host_permissions[0] -ne 'https://aione.miwa-happyhouse.com/*'){throw 'Unexpected host permission'}
foreach($file in $files){
 if($file.EndsWith('.png')){continue}
 $content=Get-Content -LiteralPath (Join-Path $packageRoot $file) -Raw
 if($content -match 'dv_[A-Za-z0-9_-]{20,}' -or $content -match 'Bearer\s+[A-Za-z0-9_-]{20,}'){throw "Credential-like literal in $file"}
}
New-Item -ItemType Directory -Force -Path $artifactRoot | Out-Null
$archive=Join-Path $artifactRoot ('AIONE-PC-'+$manifest.version+'-candidate.zip')
Add-Type -AssemblyName System.IO.Compression.FileSystem
$stream=[IO.File]::Open($archive,[IO.FileMode]::Create)
$writer=[IO.Compression.ZipArchive]::new($stream,[IO.Compression.ZipArchiveMode]::Create)
try{foreach($file in $files){[IO.Compression.ZipFileExtensions]::CreateEntryFromFile($writer,(Join-Path $packageRoot $file),$file)|Out-Null}}finally{$writer.Dispose();$stream.Dispose()}
$zip=[IO.Compression.ZipFile]::OpenRead($archive)
try{$entries=@($zip.Entries | ForEach-Object {$_.FullName});if((($entries | Sort-Object) -join ',') -ne (($files | Sort-Object) -join ',')){throw 'Unexpected ZIP entries'}}finally{$zip.Dispose()}
$result=[ordered]@{version=$manifest.version;status='candidate-not-business-accepted';sha256=(Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash.ToLower();file=(Split-Path $archive -Leaf);entries=$files;personalCredentialsIncluded=$false;storePublished=$false}
$result | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath (Join-Path $artifactRoot 'package-manifest.json') -Encoding utf8
$result | ConvertTo-Json -Depth 4

