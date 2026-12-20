param([string]$Destination = (Join-Path $PSScriptRoot '..\.lumi-local-dev'))
$ErrorActionPreference='Stop'
$root=Join-Path ([IO.Path]::GetFullPath($Destination)) 'tts'
New-Item -ItemType Directory -Force -Path $root | Out-Null
function Get-Asset([string]$Url,[string]$Filename,[string]$Sha){
  $path=Join-Path $root $Filename
  if (!(Test-Path $path) -or (Get-FileHash $path -Algorithm SHA256).Hash -ne $Sha) {
    $tmp="$path.download"
    & curl.exe --fail --location --retry 2 --connect-timeout 20 --max-time 900 $Url -o $tmp
    if($LASTEXITCODE -ne 0 -or (Get-FileHash $tmp -Algorithm SHA256).Hash -ne $Sha){throw "Download/checksum failed: $Filename"}
    Move-Item -LiteralPath $tmp -Destination $path -Force
  }
  & tar.exe -xf $path -C $root
  if($LASTEXITCODE -ne 0){throw "Extraction failed: $Filename"}
}
Get-Asset 'https://github.com/k2-fsa/sherpa-onnx/releases/download/v2.0.4/sherpa-onnx-v2.0.4-win-x64-shared-MD-Release.tar.bz2' 'sherpa-onnx-v2.0.4-win-x64-shared-MD-Release.tar.bz2' '5A1AD01F99CC4CCB4DFD2078D55BD96A3B22B369E9C55D293202F5851919A84A'
Get-Asset 'https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/kokoro-multi-lang-v1_0.tar.bz2' 'kokoro-multi-lang-v1_0.tar.bz2' '60703707BC05CCD48D60E1EB723F38B07D6E474795A0B6A588D7220400E0F7A4'
$exe=Get-ChildItem $root -Recurse -Filter sherpa-onnx-offline-tts.exe | Select-Object -First 1
if(!$exe -or !(Test-Path (Join-Path $root 'kokoro-multi-lang-v1_0\model.onnx'))){throw 'Local speech model installation incomplete.'}
$exe.FullName | Set-Content -Encoding UTF8 (Join-Path $root 'runtime-path.txt')
Write-Host 'Kokoro local speech installed (Chinese/English).'
