# Menjalankan aplikasi di laptop tanpa perlu memasang apa pun.
# Cara pakai (PowerShell):  powershell -ExecutionPolicy Bypass -File serve.ps1
# Lalu buka:
#   http://localhost:8080/            -> aplikasi HP
#   http://localhost:8080/dashboard/  -> dashboard laptop
# Keduanya satu alamat, jadi data demo dan login di browser yang sama ikut sama.
# Ganti port bila 8080 terpakai:  serve.ps1 -Port 8090
# Tambah -Dashboard agar alamat utama langsung membuka dashboard laptop
# (aplikasi HP tetap ada di /index.html).
param([int]$Port = 8080, [switch]$Dashboard)

$root = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot 'app'))
$dash = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot 'dashboard'))
$mime = @{
  '.html' = 'text/html; charset=utf-8'; '.js' = 'application/javascript; charset=utf-8'
  '.css' = 'text/css; charset=utf-8'; '.json' = 'application/json; charset=utf-8'
  '.webmanifest' = 'application/manifest+json'; '.svg' = 'image/svg+xml'
  '.png' = 'image/png'; '.jpg' = 'image/jpeg'; '.ico' = 'image/x-icon'
}

$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add("http://localhost:$Port/")
$listener.Start()
if ($Dashboard) { Write-Host "Aplikasi HP      : http://localhost:$Port/index.html" } else { Write-Host "Aplikasi HP      : http://localhost:$Port/" }
Write-Host "Dashboard laptop : http://localhost:$Port/dashboard/"
Write-Host "(tekan Ctrl+C untuk berhenti)"

try {
  while ($listener.IsListening) {
    $ctx = $listener.GetContext()
    $res = $ctx.Response
    try {
      $rel = [Uri]::UnescapeDataString($ctx.Request.Url.AbsolutePath).TrimStart('/')
      if ($Dashboard -and $rel -eq '') {
        # mode dashboard: alamat utama langsung ke dashboard laptop
        $res.StatusCode = 302
        $res.RedirectLocation = '/dashboard/'
        continue
      }
      if ($rel -eq 'dashboard') {
        # /dashboard tanpa garis miring -> arahkan ke /dashboard/ supaya alamat relatif benar
        $res.StatusCode = 301
        $res.RedirectLocation = '/dashboard/'
        continue
      }
      $base = $root
      if ($rel.StartsWith('dashboard/')) { $base = $dash; $rel = $rel.Substring(10) }
      if ([string]::IsNullOrEmpty($rel) -or $rel.EndsWith('/')) { $rel = $rel + 'index.html' }
      $file = [IO.Path]::GetFullPath((Join-Path $base $rel))
      if (-not $file.StartsWith($base) -or -not (Test-Path -LiteralPath $file -PathType Leaf)) {
        $res.StatusCode = 404
      } else {
        $bytes = [IO.File]::ReadAllBytes($file)
        $ext = [IO.Path]::GetExtension($file).ToLower()
        if ($mime.ContainsKey($ext)) { $res.ContentType = $mime[$ext] } else { $res.ContentType = 'application/octet-stream' }
        $res.Headers.Add('Cache-Control', 'no-cache')
        $res.ContentLength64 = $bytes.Length
        $res.OutputStream.Write($bytes, 0, $bytes.Length)
      }
    } catch {
      $res.StatusCode = 500
    } finally {
      $res.Close()
    }
  }
} finally {
  $listener.Stop()
}
