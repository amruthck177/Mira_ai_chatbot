$ErrorActionPreference = "Stop"
$encryptedPath = Join-Path (Split-Path $PSScriptRoot -Parent) ".gemini-key.dpapi"
$encryptedValue = (Get-Content -LiteralPath $encryptedPath -Raw).Trim()
$secureValue = ConvertTo-SecureString -String $encryptedValue
$pointer = [IntPtr]::Zero

try {
    $pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secureValue)
    [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer)
}
finally {
    if ($pointer -ne [IntPtr]::Zero) {
        [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer)
    }
    $secureValue.Dispose()
}