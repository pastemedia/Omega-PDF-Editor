# SPDX-License-Identifier: AGPL-3.0-or-later
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
Add-Type -AssemblyName System.Security
function Eligible($c) {
  $ku = $c.Extensions['2.5.29.15']
  $bc = $c.Extensions['2.5.29.19']
  return ($c.HasPrivateKey -and $c.NotBefore -le (Get-Date) -and $c.NotAfter -gt (Get-Date) -and
    (!$bc -or !$bc.CertificateAuthority) -and (!$ku -or ([int]$ku.KeyUsages -band 192)))
}
try {
  $q = [Console]::ReadLine() | ConvertFrom-Json
  switch ($q.op) {
    'list' {
      $items = @(foreach ($c in Get-ChildItem Cert:\CurrentUser\My) {
        if (Eligible $c) {
          @{id=$c.Thumbprint; name=$c.Subject; issuer=$c.Issuer; expires=$c.NotAfter.ToString('yyyy-MM-dd')}
        }
      })
      @{items=$items} | ConvertTo-Json -Compress -Depth 4
    }
    'sign' {
      $c = Get-Item -LiteralPath ('Cert:\CurrentUser\My\' + $q.id)
      if (!(Eligible $c)) { throw 'Certificate unavailable or no longer eligible.' }
      $raw = if ($q.file) { [IO.File]::ReadAllBytes($q.file) } else { [Convert]::FromBase64String($q.bytes) }
      $content = [Security.Cryptography.Pkcs.ContentInfo]::new($raw)
      $cms = [Security.Cryptography.Pkcs.SignedCms]::new($content,$true)
      $signer = [Security.Cryptography.Pkcs.CmsSigner]::new($c)
      $signer.DigestAlgorithm = [Security.Cryptography.Oid]::new('2.16.840.1.101.3.4.2.1')
      $signer.IncludeOption = 'ExcludeRoot'
      $cms.ComputeSignature($signer,$false)
      $cms.CheckSignature($true)
      @{cms=[Convert]::ToBase64String($cms.Encode())} | ConvertTo-Json -Compress
    }
    'trust' {
      $chain = [Security.Cryptography.X509Certificates.X509Chain]::new()
      $chain.ChainPolicy.RevocationMode = 'Online'
      $chain.ChainPolicy.RevocationFlag = 'ExcludeRoot'
      $chain.ChainPolicy.UrlRetrievalTimeout = [TimeSpan]::FromSeconds(10)
      foreach ($encoded in $q.extra) {
        $extraCert = [Security.Cryptography.X509Certificates.X509Certificate2]::new([Convert]::FromBase64String($encoded))
        [void]$chain.ChainPolicy.ExtraStore.Add($extraCert)
      }
      $leaf = [Security.Cryptography.X509Certificates.X509Certificate2]::new([Convert]::FromBase64String($q.bytes))
      $ok = $chain.Build($leaf)
      $flags = @($chain.ChainStatus | ForEach-Object {$_.Status.ToString()})
      @{trusted=$ok; flags=$flags} | ConvertTo-Json -Compress
    }
  }
} catch {
  @{error=$_.Exception.Message} | ConvertTo-Json -Compress
}
