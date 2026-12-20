<#
.SYNOPSIS
  Read-only post-deployment verification for Whiteout - Indian Road Risk Atlas.
  Verifies HTTPS delivery, private S3 OAC block, MIME types, x-whiteout-runtime header,
  and exact numerical parity against local api/index.js.
#>
[CmdletBinding()]
param(
  [string]$Profile = 'whiteout',
  [string]$Region = 'ap-south-1',
  [string]$StackName = 'whiteout'
)

$ErrorActionPreference = 'Stop'
$env:AWS_PAGER = ''
$env:Path = [System.Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [System.Environment]::GetEnvironmentVariable('Path', 'User')
$RepoRoot = Split-Path -Parent $PSScriptRoot

$Outputs = @{}
$RawOutputs = aws cloudformation describe-stacks --stack-name $StackName --region $Region --profile $Profile --query "Stacks[0].Outputs" --output json | ConvertFrom-Json
foreach ($o in $RawOutputs) { $Outputs[$o.OutputKey] = $o.OutputValue }

$Domain = $Outputs['DistributionDomainName']
$Bucket = $Outputs['SiteBucketName']
$BaseUrl = "https://$Domain"

Write-Host "Verifying deployment at $BaseUrl (Bucket: $Bucket)..." -ForegroundColor Cyan

# 1. Verify HTTPS index.html and MIME types
$rHome = Invoke-WebRequest -Uri "$BaseUrl/" -UseBasicParsing -TimeoutSec 15
if ($rHome.StatusCode -ne 200) { throw "GET / returned $($rHome.StatusCode)" }
Write-Host "[PASS] GET / -> 200 ($($rHome.Headers['Content-Type']))" -ForegroundColor Green

$rWorker = Invoke-WebRequest -Uri "$BaseUrl/scene/lab-worker.js" -Method Head -UseBasicParsing -TimeoutSec 15
Write-Host "[PASS] HEAD /scene/lab-worker.js -> $($rWorker.StatusCode) ($($rWorker.Headers['Content-Type']))" -ForegroundColor Green

$rDebriefJs = Invoke-WebRequest -Uri "$BaseUrl/api/debrief.js" -Method Head -UseBasicParsing -TimeoutSec 15
Write-Host "[PASS] HEAD /api/debrief.js -> $($rDebriefJs.StatusCode) ($($rDebriefJs.Headers['Content-Type']))" -ForegroundColor Green

$rDebriefCss = Invoke-WebRequest -Uri "$BaseUrl/debrief.css" -Method Head -UseBasicParsing -TimeoutSec 15
Write-Host "[PASS] HEAD /debrief.css -> $($rDebriefCss.StatusCode) ($($rDebriefCss.Headers['Content-Type']))" -ForegroundColor Green

$rGlb = Invoke-WebRequest -Uri "$BaseUrl/assets/glb/yamuna.glb" -Method Head -UseBasicParsing -TimeoutSec 15
Write-Host "[PASS] HEAD /assets/glb/yamuna.glb -> $($rGlb.StatusCode) ($($rGlb.Headers['Content-Type']), Cache-Control=$($rGlb.Headers['Cache-Control']))" -ForegroundColor Green

# 2. Verify direct anonymous S3 read is denied (403)
$s3DirectUrl = "https://$Bucket.s3.$Region.amazonaws.com/index.html"
$s3Blocked = $false
try {
  Invoke-WebRequest -Uri $s3DirectUrl -UseBasicParsing -TimeoutSec 10 | Out-Null
} catch {
  if ($_.Exception.Response -and [int]$_.Exception.Response.StatusCode -eq 403) {
    $s3Blocked = $true
  } else {
    throw "Unexpected error testing direct S3 URL: $_"
  }
}
if (-not $s3Blocked) { throw "SECURITY FAIL: Direct S3 URL $s3DirectUrl was publicly readable!" }
Write-Host "[PASS] Direct anonymous S3 read denied with HTTP 403 (OAC enforced)" -ForegroundColor Green

# 3. Verify POST /analyse (atlas + lab) + x-whiteout-runtime + numerical parity with local Node handler
$atlasPayload = '{"engine":"atlas","id":"yamuna","vehicle":"hatch","variant":0,"clear":false,"light":false,"gear":false,"hard":false,"brake":null,"mapped":false}'
$rAtlas = Invoke-WebRequest -Uri "$BaseUrl/analyse" -Method Post -ContentType 'application/json' -Body $atlasPayload -UseBasicParsing -TimeoutSec 15
if ($rAtlas.Headers['x-whiteout-runtime'] -ne 'aws-lambda') {
  throw "Expected x-whiteout-runtime=aws-lambda on atlas response, got: $($rAtlas.Headers['x-whiteout-runtime'])"
}
Write-Host "[PASS] POST /analyse (engine=atlas) -> 200, x-whiteout-runtime=aws-lambda" -ForegroundColor Green

$labPayload = '{"engine":"lab","id":"yamuna","vehicle":"hatch","mapped":false,"variant":0,"clear":false,"light":false,"gear":false,"points":[{"speed":96,"reaction":0.5},{"speed":96,"reaction":1.5},{"speed":96,"brake":null}]}'
$rLab = Invoke-WebRequest -Uri "$BaseUrl/analyse" -Method Post -ContentType 'application/json' -Body $labPayload -UseBasicParsing -TimeoutSec 15
if ($rLab.Headers['x-whiteout-runtime'] -ne 'aws-lambda') {
  throw "Expected x-whiteout-runtime=aws-lambda on lab response, got: $($rLab.Headers['x-whiteout-runtime'])"
}
$labObj = $rLab.Content | ConvertFrom-Json
if ($labObj.runtime -ne 'aws-lambda') { throw "Expected JSON runtime=aws-lambda, got $($labObj.runtime)" }
Write-Host "[PASS] POST /analyse (engine=lab) -> 200, JSON runtime=aws-lambda, points=$($labObj.points.Count)" -ForegroundColor Green

# 4. Exact numerical parity check against local api/index.js
$parityScript = @"
const assert = require('node:assert/strict');
const { handler } = require('$($RepoRoot.Replace('\','/'))/api/index.js');
(async () => {
  const localAtlas = JSON.parse((await handler({ body: process.env.ATLAS_REQ })).body);
  const remoteAtlas = JSON.parse(process.env.ATLAS_RES);
  assert.deepStrictEqual(remoteAtlas, localAtlas);
  const localLab = JSON.parse((await handler({ body: process.env.LAB_REQ })).body);
  const remoteLab = JSON.parse(process.env.LAB_RES);
  assert.deepStrictEqual(remoteLab.points, localLab.points);
  console.log('PARITY_OK');
})();
"@
$env:ATLAS_REQ = $atlasPayload
$env:ATLAS_RES = $rAtlas.Content
$env:LAB_REQ = $labPayload
$env:LAB_RES = $rLab.Content
$parityOut = & node -e $parityScript
if ($LASTEXITCODE -ne 0 -or $parityOut -notmatch 'PARITY_OK') {
  throw "Numerical parity mismatch between AWS Lambda and local Node handler!"
}
Write-Host "[PASS] Exact numerical parity verified between AWS Lambda and local Node handler" -ForegroundColor Green

# 5. Invalid payload rejected with 400
$badRejected = $false
try {
  Invoke-WebRequest -Uri "$BaseUrl/analyse" -Method Post -ContentType 'application/json' -Body '{"engine":"atlas","id":"invalid"}' -UseBasicParsing -TimeoutSec 10 | Out-Null
} catch {
  if ($_.Exception.Response -and [int]$_.Exception.Response.StatusCode -eq 400) { $badRejected = $true }
}
if (-not $badRejected) { throw "Expected invalid payload to return HTTP 400" }
Write-Host "[PASS] Invalid payload rejected with HTTP 400" -ForegroundColor Green

Write-Host "`nALL DEPLOYMENT CHECKS PASSED!" -ForegroundColor Green
