# One-off: record the remaining animals at 3am (owner 2026-12-03). Safe to delete afterwards.
# keep the PC from idle-sleeping while this script is alive (ends with the script; no settings changed)
$k = Add-Type -Name Awake -Namespace Night -PassThru -MemberDefinition '[DllImport("kernel32.dll")] public static extern uint SetThreadExecutionState(uint f);'
$k::SetThreadExecutionState([uint32]'0x80000001') | Out-Null
$root = 'E:\Z Current Projects\Gemini Terrain'
$log = "$root\gemini-videos\night-log.txt"
$at = [datetime]'2026-12-03 03:00'
while ((Get-Date) -lt $at) { Start-Sleep -Seconds 60 }
Set-Location $root
"started $(Get-Date)" | Out-File $log
try { Invoke-WebRequest http://localhost:8130/animal-sandbox.html -UseBasicParsing -TimeoutSec 20 | Out-Null }
catch { Start-Process python -ArgumentList 'serve.py','8130' -WorkingDirectory "$root\valley-clone" -WindowStyle Hidden; Start-Sleep -Seconds 8; "server started" | Out-File $log -Append }
$groups = [ordered]@{
  'rhinos' = 'rhino_rebuilt,rhino_walk,rhino_calf'
  'hippos' = 'hippo_a,hippo_b,hippo_calf'
  'zebra-gazelle' = 'zebra,gazelle'
  'big-cats' = 'lion_cotw,lion_walk,leopard'
  'alligators' = 'alligator_a,alligator_b'
  'baboon-flamingo-ostrich' = 'baboon,flamingo,ostrich'
}
foreach ($g in $groups.Keys) {
  "== $g $(Get-Date -Format HH:mm)" | Out-File $log -Append
  & node tools/record-animals.mjs $g $groups[$g] 2>&1 | Out-File $log -Append
}
"finished $(Get-Date)" | Out-File $log -Append
