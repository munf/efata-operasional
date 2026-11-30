<#
  Memindahkan FILE foto dan struk dari project Supabase lama ke project baru.
  (Datanya dipindah dengan supabase/ekspor-data.sql; skrip ini hanya filenya.)

  Langkah 1, di laptop pemilik LAMA, masuk dengan akun ADMIN project lama:
    powershell -ExecutionPolicy Bypass -File supabase\pindah-foto.ps1 -Arah Unduh `
      -Url https://<ref-lama>.supabase.co -Kunci <publishable key lama> -Email <email admin lama>
  Semua file tersimpan di folder Desktop\efata-foto (di luar repo). Zip folder itu dan serahkan.

  Langkah 2, di laptop pemilik BARU, dengan folder efata-foto di Desktop, masuk dengan akun ADMIN project baru:
    powershell -ExecutionPolicy Bypass -File supabase\pindah-foto.ps1 -Arah Unggah `
      -Url https://<ref-baru>.supabase.co -Kunci <publishable key baru> -Email <email admin baru>

  Kata sandi ditanyakan saat skrip berjalan dan tidak disimpan.
  Hanya kunci PUBLIK (sb_publishable_... / anon) yang dipakai; kunci rahasia ditolak.
  Aman dijalankan ulang: file yang sudah ada dilewati. Bila berhenti di tengah
  (mis. sesi login habis setelah 1 jam), jalankan lagi.
#>
param(
  [Parameter(Mandatory = $true)][ValidateSet('Unduh', 'Unggah')][string]$Arah,
  [Parameter(Mandatory = $true)][string]$Url,
  [Parameter(Mandatory = $true)][string]$Kunci,
  [Parameter(Mandatory = $true)][string]$Email,
  [string]$Folder = (Join-Path ([Environment]::GetFolderPath('Desktop')) 'efata-foto')
)

$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$Url = $Url.Trim().TrimEnd('/')
$Kunci = $Kunci.Trim()
$Buckets = @('project-photos', 'receipts')

if ($Kunci -match '^sb_secret_' -or $Kunci -match 'service_role') {
  throw 'Ini kunci RAHASIA. Pakai kunci publik (Publishable key, diawali sb_publishable_).'
}

# --- Masuk sebagai admin ---------------------------------------------------
$sandi = Read-Host "Kata sandi untuk $Email" -AsSecureString
$bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($sandi)
try {
  $body = @{ email = $Email; password = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr) } | ConvertTo-Json
} finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr) }
try {
  $tok = Invoke-RestMethod -Method Post -Uri "$Url/auth/v1/token?grant_type=password" `
    -Headers @{ apikey = $Kunci } -ContentType 'application/json' -Body ([Text.Encoding]::UTF8.GetBytes($body))
} catch { throw "Gagal masuk. Periksa alamat, kunci publik, email, dan kata sandi. ($($_.Exception.Message))" }
$body = $null
$H = @{ apikey = $Kunci; Authorization = "Bearer $($tok.access_token)" }
Write-Host "Masuk sebagai $Email"

function ConvertTo-PathUrl([string]$p) { (($p -split '/') | ForEach-Object { [Uri]::EscapeDataString($_) }) -join '/' }

function Get-BucketFiles([string]$bucket, [string]$prefix) {
  $out = New-Object System.Collections.Generic.List[string]
  $offset = 0
  do {
    $req = @{ prefix = $prefix; limit = 1000; offset = $offset; sortBy = @{ column = 'name'; order = 'asc' } } | ConvertTo-Json
    $items = @(Invoke-RestMethod -Method Post -Uri "$Url/storage/v1/object/list/$bucket" -Headers $H `
        -ContentType 'application/json' -Body ([Text.Encoding]::UTF8.GetBytes($req)))
    foreach ($it in $items) {
      if (-not $it.name -or $it.name -eq '.emptyFolderPlaceholder') { continue }
      $p = if ($prefix) { "$prefix/$($it.name)" } else { $it.name }
      if ($null -eq $it.id) { foreach ($x in (Get-BucketFiles $bucket $p)) { $out.Add($x) } } else { $out.Add($p) }
    }
    $offset += $items.Count
  } while ($items.Count -eq 1000)
  return , $out
}

function Get-ContentTypeFor([string]$name) {
  switch -regex ($name.ToLower()) {
    '\.jpe?g$' { 'image/jpeg'; break }
    '\.png$' { 'image/png'; break }
    '\.webp$' { 'image/webp'; break }
    default { 'application/octet-stream' }
  }
}

$ok = 0; $lewat = 0; $gagal = 0

if ($Arah -eq 'Unduh') {
  foreach ($bucket in $Buckets) {
    $files = Get-BucketFiles $bucket ''
    Write-Host "$bucket : $($files.Count) file"
    foreach ($f in $files) {
      $dest = Join-Path (Join-Path $Folder $bucket) ($f -replace '/', '\')
      if (Test-Path $dest) { $lewat++; continue }
      New-Item -ItemType Directory -Force -Path (Split-Path $dest) | Out-Null
      try {
        Invoke-WebRequest -UseBasicParsing -Uri "$Url/storage/v1/object/authenticated/$bucket/$(ConvertTo-PathUrl $f)" -Headers $H -OutFile $dest
        $ok++
      } catch {
        if (Test-Path $dest) { Remove-Item -Force $dest }
        Write-Warning "Gagal unduh $bucket/$f : $($_.Exception.Message)"; $gagal++
      }
    }
  }
  Write-Host "Selesai. Diunduh $ok, sudah ada $lewat, gagal $gagal. Folder: $Folder"
} else {
  foreach ($bucket in $Buckets) {
    $base = Join-Path $Folder $bucket
    if (-not (Test-Path $base)) { Write-Host "$bucket : folder tidak ada, dilewati"; continue }
    $base = (Resolve-Path $base).Path.TrimEnd('\')
    $files = @(Get-ChildItem -Recurse -File -Path $base)
    Write-Host "$bucket : $($files.Count) file"
    foreach ($file in $files) {
      $rel = $file.FullName.Substring($base.Length + 1) -replace '\\', '/'
      try {
        Invoke-WebRequest -UseBasicParsing -Method Post -Uri "$Url/storage/v1/object/$bucket/$(ConvertTo-PathUrl $rel)" `
          -Headers ($H + @{ 'x-upsert' = 'false' }) -ContentType (Get-ContentTypeFor $rel) -InFile $file.FullName | Out-Null
        $ok++
      } catch {
        $msg = "$($_.ErrorDetails.Message) $($_.Exception.Message)"
        if ($msg -match 'Duplicate|already exists|\(409\)') { $lewat++ }
        else { Write-Warning "Gagal unggah $bucket/$rel : $msg"; $gagal++ }
      }
    }
  }
  Write-Host "Selesai. Diunggah $ok, sudah ada $lewat, gagal $gagal."
}
if ($gagal -gt 0) { Write-Host 'Ada yang gagal. Jalankan lagi; file yang sudah berhasil dilewati.' }
