# Instala o Codestudio (ou só o Orquestrador) no Windows, a partir dos
# Releases do GitHub. Uso (PowerShell):
#   irm https://raw.githubusercontent.com/HevertonMF/treino-entrevista/main/instalar.ps1 | iex
#   $env:CODESTUDIO_VARIANTE='orquestrador'; irm https://raw.githubusercontent.com/HevertonMF/treino-entrevista/main/instalar.ps1 | iex
$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$Repo = 'HevertonMF/treino-entrevista'
$Variante = if ($env:CODESTUDIO_VARIANTE) { $env:CODESTUDIO_VARIANTE } else { 'completo' }
switch ($Variante) {
    'completo'     { $Asset = 'Codestudio-Windows.exe';              $Nome = 'Codestudio' }
    'orquestrador' { $Asset = 'Codestudio-Orquestrador-Windows.exe'; $Nome = 'Codestudio Orquestrador' }
    default { throw "Variante desconhecida: $Variante (usa completo ou orquestrador)" }
}

$Base = "https://github.com/$Repo/releases/latest/download"
$Tmp = Join-Path ([IO.Path]::GetTempPath()) ("codestudio-instalar-" + [Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $Tmp | Out-Null
try {
    $Instalador = Join-Path $Tmp $Asset
    $Somas = Join-Path $Tmp 'SHA256SUMS.txt'
    Write-Host "A descarregar $Nome de $Base/$Asset ..."
    Invoke-WebRequest -Uri "$Base/$Asset" -OutFile $Instalador -UseBasicParsing
    Invoke-WebRequest -Uri "$Base/SHA256SUMS.txt" -OutFile $Somas -UseBasicParsing

    # Verificação: tamanho mínimo, magia MZ do .exe e SHA-256 da release.
    $Tamanho = (Get-Item $Instalador).Length
    if ($Tamanho -le 1000000) { throw "Download demasiado pequeno ($Tamanho bytes); abortado." }
    $Bytes = [IO.File]::ReadAllBytes($Instalador)
    if ($Bytes[0] -ne 0x4D -or $Bytes[1] -ne 0x5A) { throw 'O ficheiro descarregado não é um .exe válido; abortado.' }
    $Esperado = $null
    foreach ($Linha in Get-Content $Somas) {
        $Partes = $Linha -split '\s+'
        if ($Partes.Count -ge 2 -and $Partes[1].TrimStart('*') -eq $Asset) { $Esperado = $Partes[0].ToLower(); break }
    }
    if (-not $Esperado) { throw "SHA256SUMS.txt não traz $Asset; abortado." }
    $Obtido = (Get-FileHash -Algorithm SHA256 $Instalador).Hash.ToLower()
    if ($Obtido -ne $Esperado) { throw 'SHA-256 não confere; abortado sem instalar.' }

    Write-Host 'Download verificado. A abrir o instalador...'
    Write-Host 'Nota: o instalador ainda não tem assinatura digital; se o SmartScreen avisar, escolhe "Mais informações" > "Executar mesmo assim".'
    Start-Process -FilePath $Instalador -Wait
    Write-Host "$Nome instalado. Abre-o pelo menu Iniciar ou pelo atalho no ambiente de trabalho."
    if ($Variante -eq 'orquestrador') {
        Write-Host 'Nota: o Orquestrador usa os teus agentes (Claude Code/Codex/Gemini/Ollama) instalados e com login na tua conta; gasta a tua cota.'
    }
}
finally {
    Remove-Item -Recurse -Force $Tmp -ErrorAction SilentlyContinue
}
