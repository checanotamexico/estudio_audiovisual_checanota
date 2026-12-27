# Reabre exclusivamente la instalación local aislada de F4.
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
Push-Location $root
try {
  if (!(Test-Path -LiteralPath 'dist/f4-master/env.json')) { throw 'Primero prepara la base aislada del maestro.' }
  foreach ($container in @('checa-master-db','checa-master-auth','checa-master-rest')) {
    $network = docker inspect --format '{{.HostConfig.NetworkMode}}' $container
    if ($network -ne 'checa-master') { throw "Red inesperada para $container" }
    if ((docker inspect --format '{{.State.Running}}' $container) -ne 'true') {
      docker start $container
      if ($LASTEXITCODE) { throw "No se pudo iniciar $container" }
    }
  }
  $node = (Get-Command node.exe).Source
  foreach ($service in @(
    @{Port=46200; Arguments=@('scripts/f4/f4-proxy.cjs','--master')},
    @{Port=46203; Arguments=@('scripts/f4/master-panel.cjs')}
  )) {
    $port = $service.Port
    if (!(Get-NetTCPConnection -LocalAddress 127.0.0.1 -LocalPort $port -State Listen -ErrorAction SilentlyContinue)) {
      Start-Process -FilePath $node -ArgumentList $service.Arguments -WorkingDirectory $root -WindowStyle Hidden -RedirectStandardOutput "dist/f4-master/$port.log" -RedirectStandardError "dist/f4-master/$port.err"
      for ($i=0; $i -lt 120; $i++) {
        Start-Sleep -Seconds 2
        if (Get-NetTCPConnection -LocalAddress 127.0.0.1 -LocalPort $port -State Listen -ErrorAction SilentlyContinue) {break}
      }
    }
  }
  node scripts/f4/verify-master.cjs --open
  if ($LASTEXITCODE) {throw 'No se pudo abrir la sesión local de revisión.'}
} finally { Pop-Location }
