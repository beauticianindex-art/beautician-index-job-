param(
    [int]$Port = 8080,
    [switch]$OpenBrowser
)

$ErrorActionPreference = "Stop"
$RootFull = [System.IO.Path]::GetFullPath($PSScriptRoot).TrimEnd('\', '/')

$MimeTypes = @{
    ".html"  = "text/html; charset=utf-8"
    ".htm"   = "text/html; charset=utf-8"
    ".css"   = "text/css; charset=utf-8"
    ".js"    = "application/javascript; charset=utf-8"
    ".json"  = "application/json; charset=utf-8"
    ".svg"   = "image/svg+xml"
    ".png"   = "image/png"
    ".jpg"   = "image/jpeg"
    ".jpeg"  = "image/jpeg"
    ".webp"  = "image/webp"
    ".ico"   = "image/x-icon"
    ".woff2" = "font/woff2"
}

$listener = $null
$boundPort = $Port
foreach ($tryPort in $Port..($Port + 20)) {
    $candidate = New-Object System.Net.HttpListener
    $candidate.Prefixes.Add("http://localhost:$tryPort/")
    try {
        $candidate.Start()
        $listener = $candidate
        $boundPort = $tryPort
        break
    } catch {
        $candidate.Close()
    }
}

if ($null -eq $listener) {
    Write-Error "Could not bind to any port in range $Port..$($Port + 20)."
    exit 1
}

$url = "http://localhost:$boundPort/"
Write-Host ""
Write-Host "========================================" -ForegroundColor Magenta
Write-Host "  BeauticianIndex Jobs Server RUNNING" -ForegroundColor Green
Write-Host "  URL   : $url" -ForegroundColor Yellow
Write-Host "  Folder: $RootFull" -ForegroundColor Gray
Write-Host "  Press Ctrl+C to stop." -ForegroundColor Gray
Write-Host "========================================" -ForegroundColor Magenta
Write-Host ""

if ($OpenBrowser) {
    Start-Process $url
}

try {
    while ($listener.IsListening) {
        $context = $listener.GetContext()
        $request = $context.Request
        $response = $context.Response
        try {
            $rel = [System.Uri]::UnescapeDataString($request.Url.AbsolutePath).TrimStart('/')
            if ([string]::IsNullOrEmpty($rel)) { $rel = "index.html" }
            if ($rel -eq "favicon.ico") {
                $response.StatusCode = 204
                $response.OutputStream.Close()
                continue
            }

            $fullPath = [System.IO.Path]::GetFullPath((Join-Path $RootFull ($rel -replace '/', '\')))
            $prefix = $RootFull + [System.IO.Path]::DirectorySeparatorChar
            if (-not $fullPath.StartsWith($prefix, [System.StringComparison]::OrdinalIgnoreCase) -or
                -not (Test-Path -LiteralPath $fullPath -PathType Leaf)) {
                $bytes = [System.Text.Encoding]::UTF8.GetBytes("Not found: /$rel")
                $response.StatusCode = 404
                $response.ContentType = "text/plain; charset=utf-8"
                $response.ContentLength64 = $bytes.Length
                $response.OutputStream.Write($bytes, 0, $bytes.Length)
                $response.OutputStream.Close()
                continue
            }

            $ext = [System.IO.Path]::GetExtension($fullPath).ToLowerInvariant()
            $mime = if ($MimeTypes.ContainsKey($ext)) { $MimeTypes[$ext] } else { "application/octet-stream" }
            $bytes = [System.IO.File]::ReadAllBytes($fullPath)
            $response.StatusCode = 200
            $response.ContentType = $mime
            $response.Headers.Add("Cache-Control", "no-store")
            $response.ContentLength64 = $bytes.Length
            if ($request.HttpMethod -ne "HEAD") {
                $response.OutputStream.Write($bytes, 0, $bytes.Length)
            }
            $response.OutputStream.Close()
        } catch {
            try {
                $response.StatusCode = 500
                $response.OutputStream.Close()
            } catch {}
        }
    }
} finally {
    if ($listener.IsListening) { $listener.Stop() }
    $listener.Close()
}
