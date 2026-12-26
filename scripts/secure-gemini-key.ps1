$ErrorActionPreference = "Stop"
if ($env:OS -ne "Windows_NT") {
    throw "Windows DPAPI is required. On other systems, configure GEMINI_API_KEY privately."
}
$root = Split-Path $PSScriptRoot -Parent
$encryptedPath = Join-Path $root ".gemini-key.dpapi"
$tempPath = "$encryptedPath.$([Guid]::NewGuid().ToString('N')).tmp"
$secureValue = Read-Host "Enter a new Gemini API key" -AsSecureString

try {
    if ($secureValue.Length -eq 0) {
        throw "An API key is required."
    }
    $encryptedValue = ConvertFrom-SecureString -SecureString $secureValue
    [IO.File]::WriteAllText($tempPath, $encryptedValue, [Text.Encoding]::ASCII)
    Move-Item -LiteralPath $tempPath -Destination $encryptedPath -Force
}
finally {
    if (Test-Path -LiteralPath $tempPath) {
        Remove-Item -LiteralPath $tempPath -Force
    }
    $secureValue.Dispose()
}

Write-Output "Gemini key encrypted for this Windows account. Restart Mira to use it."
