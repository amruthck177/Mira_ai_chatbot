$ErrorActionPreference = "Stop"
$root = Split-Path $PSScriptRoot -Parent
$examplePath = Join-Path $root ".env.example"
$encryptedPath = Join-Path $root ".gemini-key.dpapi"
$apiKey = $null
$secureValue = $null

if (-not (Test-Path -LiteralPath $encryptedPath) -and (Test-Path -LiteralPath $examplePath)) {
    $keyLine = Get-Content -LiteralPath $examplePath | Where-Object { $_ -match '^GEMINI_API_KEY=' } | Select-Object -First 1
    if ($keyLine -match '^GEMINI_API_KEY=(.+)$' -and $Matches[1] -ne "your_gemini_api_key_here") {
        $apiKey = $Matches[1].Trim()
    }
}

if ($apiKey) {
    $secureValue = ConvertTo-SecureString -String $apiKey -AsPlainText -Force
    $apiKey = $null
}
else {
    $secureValue = Read-Host "Enter your Gemini API key" -AsSecureString
    if ($secureValue.Length -eq 0) {
        throw "An API key is required."
    }
}

try {
    $encryptedValue = ConvertFrom-SecureString -SecureString $secureValue
    [IO.File]::WriteAllText($encryptedPath, $encryptedValue, [Text.Encoding]::ASCII)
}
finally {
    $secureValue.Dispose()
}

if (Test-Path -LiteralPath $examplePath) {
    $example = [IO.File]::ReadAllText($examplePath)
    $safeExample = [regex]::Replace($example, '(?m)^GEMINI_API_KEY=.*$', 'GEMINI_API_KEY=your_gemini_api_key_here')
    [IO.File]::WriteAllText($examplePath, $safeExample, [Text.UTF8Encoding]::new($false))
}

Write-Output "Gemini key encrypted for this Windows account. Restart Mira to use it."