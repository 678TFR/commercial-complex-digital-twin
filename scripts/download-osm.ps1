param([string]$Endpoint='https://ovp.dresel.systems/api-as/interpreter')
$ErrorActionPreference='Stop'
$directory=Join-Path $PSScriptRoot '../public/data'
$bounds=@(31.303,120.664,31.322,120.686)
$source=Get-Content (Join-Path $directory 'jinji-query.overpassql') -Raw
$selectors=@($source -split '\r?\n' | Where-Object {$_ -match '^\s*(way|rel)\['})
$headers=@{'User-Agent'='LocalJinjiLakeCityStudy/1.0';Accept='application/json'}
function Request-Overpass($query){
  $response=Invoke-WebRequest -Uri $Endpoint -Method Post -ContentType 'application/x-www-form-urlencoded' -Headers $headers -Body @{data=$query} -TimeoutSec 42
  $data=$response.Content|ConvertFrom-Json -Depth 100
  if($data.remark -or $null -eq $data.elements){throw "Incomplete Overpass response: $($data.remark)"}
  return $data
}
$probe=Request-Overpass '[out:json][timeout:8];way[building](31.313,120.674,31.314,120.675);out count;'
if($probe.elements[0].type -ne 'count'){throw 'The connection test returned unexpected data.'}
Write-Output "Overpass connected at $Endpoint"
$lookup=[ordered]@{}
$snapshots=[Collections.Generic.List[string]]::new()
$queries=[Collections.Generic.List[string]]::new()
function Get-Tile($selection,$south,$west,$north,$east,$depth){
  $bbox="$south,$west,$north,$east"
  $lines=($selection -join "`n").Replace('31.303,120.664,31.322,120.686',$bbox)
  $query="[out:json][timeout:26];(`n$lines`n);out geom;"
  try{$reply=Request-Overpass $query}
  catch{
    if($depth -ge 2){throw}
    $midLat=($south+$north)/2
    $midLon=($west+$east)/2
    if($depth -eq 0){
      Get-Tile $selection $south $west $north $midLon ($depth+1)
      Get-Tile $selection $south $midLon $north $east ($depth+1)
    }else{
      Get-Tile $selection $south $west $midLat $east ($depth+1)
      Get-Tile $selection $midLat $west $north $east ($depth+1)
    }
    return
  }
  foreach($feature in $reply.elements){$lookup["$($feature.type)/$($feature.id)"]=$feature}
  $stamp=$reply.osm3s.timestamp_osm_base
  $snapshots.Add($(if($stamp -is [DateTime]){$stamp.ToUniversalTime().ToString('o')}else{$stamp}))
  $queries.Add($query)
  Write-Output "Received $($reply.elements.Count) results in $bbox"
}
Get-Tile $selectors[0..1] @bounds 0
Get-Tile $selectors[2..2] @bounds 0
Get-Tile $selectors[3..($selectors.Length-1)] @bounds 0
$metadata=@{endpoint=$Endpoint;retrievedAt=[DateTimeOffset]::UtcNow.ToString('o');bbox=$bounds;snapshots=@($snapshots | Sort-Object -Unique);elements=$lookup.Count;requests=$queries.Count}
$raw=@{version=0.6;osm3s=@{timestamp_osm_base=$metadata.snapshots[0]};elements=@($lookup.Values)}
[IO.File]::WriteAllText((Join-Path $directory 'jinji-overpass.json'),($raw|ConvertTo-Json -Depth 100 -Compress))
[IO.File]::WriteAllText((Join-Path $directory 'jinji-download.json'),($metadata|ConvertTo-Json))
Write-Output "Downloaded $($lookup.Count) unique Overpass elements."
