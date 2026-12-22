# SPDX-License-Identifier: AGPL-3.0-or-later
# Self-sign Windows binaries (OmegaPress.exe / Setup.exe) using a local Code Signing cert.
# Note: A self-signed cert removes "Unknown" status on machines that explicitly trust the
# exported .cer file. Public SmartScreen reputation still requires a CA-issued OV/EV cert.
param(
  [string[]]$Files = @(),
  [string]$Subject = 'CN=Omega Press PDF',
  [string]$Thumbprint = '',
  [string]$ExportCer = '',
  [string]$TimestampServer = 'http://timestamp.digicert.com',
  [switch]$NoTimestamp,
  [switch]$NoCreate,
  [switch]$SelfCheck
)
$ErrorActionPreference = 'Stop'

function Get-SigningCert {
  if ($Thumbprint) {
    $cert = Get-Item -LiteralPath ('Cert:\CurrentUser\My\' + $Thumbprint.ToUpperInvariant()) -ErrorAction Stop
    if (-not $cert.HasPrivateKey) { throw "Certificate $Thumbprint has no private key." }
    return $cert
  }
  $now = Get-Date
  $existing = Get-ChildItem Cert:\CurrentUser\My |
    Where-Object {
      $_.Subject -eq $Subject -and
      $_.HasPrivateKey -and
      $_.NotBefore -le $now -and
      $_.NotAfter -gt $now -and
      ($_.EnhancedKeyUsageList | Where-Object { $_.ObjectId -eq '1.3.6.1.5.5.7.3.3' })
    } |
    Sort-Object NotAfter -Descending |
    Select-Object -First 1
  if ($existing) { return $existing }
  if ($NoCreate) { throw "No valid Code Signing certificate found for '$Subject'." }
  Write-Host "Creating self-signed Code Signing certificate: $Subject"
  return New-SelfSignedCertificate `
    -Type CodeSigningCert `
    -Subject $Subject `
    -KeyAlgorithm RSA `
    -KeyLength 2048 `
    -HashAlgorithm SHA256 `
    -NotAfter (Get-Date).AddYears(3) `
    -CertStoreLocation 'Cert:\CurrentUser\My'
}

function Sign-TargetFile([string]$Path, $Cert) {
  if (-not (Test-Path -LiteralPath $Path -PathType Leaf)) {
    throw "Target file not found: $Path"
  }
  $full = (Resolve-Path -LiteralPath $Path).Path
  $args = @{
    FilePath      = $full
    Certificate   = $Cert
    HashAlgorithm = 'SHA256'
  }
  if (-not $NoTimestamp -and $TimestampServer) {
    try {
      $sig = Set-AuthenticodeSignature @args -TimestampServer $TimestampServer
      if ($sig.Status -eq 'UnknownError' -or $sig.SignerCertificate -eq $null) {
        throw "Timestamp attempt returned $($sig.Status)"
      }
    } catch {
      Write-Warning "Timestamping failed ($($_.Exception.Message)); signing without timestamp."
      $sig = Set-AuthenticodeSignature @args
    }
  } else {
    $sig = Set-AuthenticodeSignature @args
  }
  $check = Get-AuthenticodeSignature -FilePath $full
  if (-not $check.SignerCertificate) {
    throw "Signing failed for $full (no signer certificate attached)."
  }
  $hash = (Get-FileHash -LiteralPath $full -Algorithm SHA256).Hash
  Write-Host ("Signed: {0}" -f $full)
  Write-Host ("  Status:     {0} ({1})" -f $check.Status, $check.StatusMessage)
  Write-Host ("  Thumbprint: {0}" -f $check.SignerCertificate.Thumbprint)
  Write-Host ("  SHA-256:    {0}" -f $hash)
  return $check
}

if ($SelfCheck) {
  $cert = New-SelfSignedCertificate -Type CodeSigningCert -Subject 'CN=OmegaSelfSignCheck' `
    -KeyAlgorithm RSA -KeyLength 2048 -HashAlgorithm SHA256 -NotAfter (Get-Date).AddDays(1) `
    -CertStoreLocation 'Cert:\CurrentUser\My'
  $tmp = Join-Path ([IO.Path]::GetTempPath()) ("omega-sign-check-" + [Guid]::NewGuid().ToString('N') + ".ps1")
  try {
    Set-Content -LiteralPath $tmp -Value "# self-sign verification" -Encoding UTF8
    $res = Sign-TargetFile -Path $tmp -Cert $cert
    if ($res.SignerCertificate.Thumbprint -ne $cert.Thumbprint) {
      throw "Signer thumbprint mismatch."
    }
    Write-Host "Self-check passed."
  } finally {
    if (Test-Path -LiteralPath $tmp) { Remove-Item -LiteralPath $tmp -Force -ErrorAction SilentlyContinue }
    Remove-Item -LiteralPath ('Cert:\CurrentUser\My\' + $cert.Thumbprint) -Force -ErrorAction SilentlyContinue
  }
  exit 0
}

$cert = Get-SigningCert
Write-Host ("Using certificate: {0} ({1}, expires {2})" -f $cert.Subject, $cert.Thumbprint, $cert.NotAfter.ToString('yyyy-MM-dd'))

if ($ExportCer) {
  $dir = Split-Path -Parent $ExportCer
  if ($dir -and -not (Test-Path -LiteralPath $dir)) {
    New-Item -ItemType Directory -Force -Path $dir | Out-Null
  }
  Export-Certificate -Cert $cert -FilePath $ExportCer -Force | Out-Null
  Write-Host ("Exported public certificate: {0}" -f (Resolve-Path -LiteralPath $ExportCer).Path)
  Write-Host "To trust locally (optional): certutil -user -addstore Root `"$ExportCer`""
}

if ($Files.Count -eq 0) {
  $candidates = @()
  if (Test-Path -LiteralPath 'Omega\OmegaPress.exe') { $candidates += 'Omega\OmegaPress.exe' }
  $candidates += @(Get-ChildItem -Path 'dist' -Filter '*.exe' -ErrorAction SilentlyContinue | ForEach-Object { $_.FullName })
  if ($candidates.Count -eq 0) {
    Write-Host "No target executables specified or found (Omega\OmegaPress.exe, dist\*.exe)."
    Write-Host "Usage: .\release\self-sign.ps1 -Files path\to\Setup.exe [-ExportCer dist\omega-self-sign.cer]"
    exit 0
  }
  $Files = $candidates
}

foreach ($f in $Files) {
  Sign-TargetFile -Path $f -Cert $cert | Out-Null
}
