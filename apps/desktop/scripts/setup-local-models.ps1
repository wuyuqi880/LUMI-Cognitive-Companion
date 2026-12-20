param(
  [string]$Destination = (Join-Path $PSScriptRoot '..\.lumi-local-dev'),
  [switch]$VoiceOnly
)
$ErrorActionPreference = 'Stop'
$Destination = [IO.Path]::GetFullPath($Destination)
function Get-VerifiedLocalAsset {
  param([string]$Url,[string]$Path,[string]$Sha256)
  if ((Test-Path $Path) -and (Get-FileHash $Path -Algorithm SHA256).Hash -eq $Sha256) {
    Write-Host "Already verified: $Path"
    return
  }
  $partial = "$Path.download"
  & curl.exe --fail --location --retry 2 --connect-timeout 15 --max-time 900 $Url -o $partial
  if ($LASTEXITCODE -ne 0) { throw "Download failed: $Url" }
  if ((Get-FileHash $partial -Algorithm SHA256).Hash -ne $Sha256) { throw "Checksum mismatch: $partial" }
  Move-Item -LiteralPath $partial -Destination $Path -Force
}
$voice = Join-Path $Destination 'voice'
New-Item -ItemType Directory -Path $voice -Force | Out-Null
$whisperZip = Join-Path $voice 'whisper-bin-x64.zip'
Get-VerifiedLocalAsset 'https://github.com/ggml-org/whisper.cpp/releases/download/v1.9.1/whisper-bin-x64.zip' $whisperZip '7D8BE46ECD31828E1EB7A2ECDD0D6B314FEAFD82163038AB6092594B0A063539'
Expand-Archive -LiteralPath $whisperZip -DestinationPath (Join-Path $voice 'runtime') -Force
Get-VerifiedLocalAsset 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base.bin' (Join-Path $voice 'ggml-base.bin') '60ED5BC3DD14EEA856493D334349B405782DDCAF0028D4B5DF4088345FBA2EFE'
if (-not $VoiceOnly) {
  $chat = Join-Path $Destination 'chat'
  New-Item -ItemType Directory -Path $chat -Force | Out-Null
  $llamaZip=Join-Path $chat 'llama-win.zip'
  Get-VerifiedLocalAsset 'https://github.com/ggml-org/llama.cpp/releases/download/b13526/llama-b13526-bin-win-cpu-x64.zip' $llamaZip '143BA3C139075CFF930F65B2A8A042E4FDFBB1494DF7D594E785D2D8A5477BE2'
  Expand-Archive -LiteralPath $llamaZip -DestinationPath (Join-Path $chat 'runtime') -Force
  Get-VerifiedLocalAsset 'https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF/resolve/main/qwen2.5-1.5b-instruct-q4_k_m.gguf' (Join-Path $chat 'qwen2.5-1.5b-instruct-q4_k_m.gguf') '6A1A2EB6D15622BF3C96857206351BA97E1AF16C30D7A74EE38970E434E9407E'
}
Write-Host "Local models installed in $Destination."
Write-Host "Set LUMI_LOCAL_MODELS_DIR to this path before launching LUMI if needed."
