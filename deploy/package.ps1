$ErrorActionPreference='Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)
$stage = Join-Path (Get-Location) ('output/release-'+[Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory "$stage/node_modules/nodemailer","$stage/deploy","$stage/licenses" | Out-Null
Copy-Item -LiteralPath dist,server.mjs,db.mjs,notify.mjs,accounts.mjs,backup.mjs,README.md -Destination $stage -Recurse
Copy-Item -LiteralPath deploy/epistola.service,deploy/epistola-backup.service,deploy/epistola-backup.timer,deploy/Caddyfile.example,deploy/site.env.example -Destination "$stage/deploy"
Copy-Item -LiteralPath node_modules/nodemailer/dist,node_modules/nodemailer/package.json,node_modules/nodemailer/LICENSE -Destination "$stage/node_modules/nodemailer" -Recurse
foreach ($name in @('react','react-dom','lucide-react','@fontsource/cormorant-garamond','@fontsource/long-cang','@fontsource/ma-shan-zheng','scheduler')) {
  $src=if ($name -eq 'scheduler') { Get-ChildItem node_modules/.pnpm/scheduler@*/node_modules/scheduler/LICENSE | Select-Object -First 1 -ExpandProperty FullName } else {"node_modules/$name/LICENSE"}
  Copy-Item -LiteralPath $src -Destination ("$stage/licenses/"+(Split-Path $name -Leaf)+'.txt')
}
tar -czf output/epistola-release.tar.gz -C $stage .
if($LASTEXITCODE){throw 'Packaging failed'}
Get-FileHash output/epistola-release.tar.gz


