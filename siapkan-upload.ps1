# Menyiapkan satu folder siap upload ke hosting (Netlify Drop dll.):
#   upload\            <- isi folder app (aplikasi HP)
#   upload\dashboard\  <- isi folder dashboard (dashboard laptop)
# Cara pakai (PowerShell):  powershell -ExecutionPolicy Bypass -File siapkan-upload.ps1
# Lalu seret folder "upload" ke https://app.netlify.com/drop
$here = $PSScriptRoot
$out = Join-Path $here 'upload'
if (Test-Path $out) { Remove-Item -Recurse -Force $out }
Copy-Item -Recurse (Join-Path $here 'app') $out
Copy-Item -Recurse (Join-Path $here 'dashboard') (Join-Path $out 'dashboard')
Write-Host "Siap: $out"
Write-Host "Aplikasi HP di alamat utama, dashboard di <alamat>/dashboard/"
