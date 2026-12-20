<#
.SYNOPSIS
  Deploys Whiteout - Indian Road Risk Atlas to AWS (ap-south-1) using profile 'whiteout'.
  DO NOT run until the deployment plan is approved.
#>
[CmdletBinding()]
param(
  [string]$Profile = 'whiteout',
  [string]$Region = 'ap-south-1',
  [string]$StackName = 'whiteout',
  [string]$AlertEmail = '',
  [ValidateSet('PriceClass_100', 'PriceClass_200', 'PriceClass_All')]
  [string]$PriceClass = 'PriceClass_200',
  [switch]$DryRun,
  [switch]$SkipBuild,
  [switch]$AutoApprove
)

$ErrorActionPreference = 'Stop'
$env:AWS_PAGER = ''
$env:Path = [System.Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [System.Environment]::GetEnvironmentVariable('Path', 'User')

$RepoRoot = Split-Path -Parent $PSScriptRoot
$TemplatePath = Join-Path $PSScriptRoot 'whiteout-atlas-cfn.yaml'
$SiteDir = Join-Path $RepoRoot 'release\atlas'
$ApiDir = Join-Path $RepoRoot 'api'
$BuildDir = Join-Path $PSScriptRoot '.build'

Write-Host "=== 1. Verify AWS project identity and selected Region ===" -ForegroundColor Cyan
$identity = aws sts get-caller-identity --profile $Profile --output json | ConvertFrom-Json
if ($LASTEXITCODE -ne 0) { throw "AWS authentication failed. Run: aws login --region $Region --profile $Profile" }
$AccountId = $identity.Account
Write-Host "Project AccountId : $AccountId"
Write-Host "Caller ARN        : $($identity.Arn)"
Write-Host "Region / Profile  : $Region / $Profile"

$ArtifactBucket = "whiteout-artifacts-$AccountId-$Region"

Write-Host "`n=== 2. Validate CloudFormation template ===" -ForegroundColor Cyan
aws cloudformation validate-template --template-body "file://$TemplatePath" --region $Region --profile $Profile | Out-Null
if ($LASTEXITCODE -ne 0) { throw "CloudFormation template validation failed." }
Write-Host "Template validated cleanly."

if (-not $SkipBuild) {
  Write-Host "`n=== 3. Build static site (node atlas.cjs --site) ===" -ForegroundColor Cyan
  Push-Location $RepoRoot
  try {
    & node atlas.cjs --site
    if ($LASTEXITCODE -ne 0) { throw "node atlas.cjs --site failed." }
  } finally {
    Pop-Location
  }
}

if (-not (Test-Path -LiteralPath $SiteDir)) {
  throw "Static site directory not found: $SiteDir"
}

Write-Host "`n=== 4. Package minimal Lambda zip (excluding legacy 3.68 MB api/index.html) ===" -ForegroundColor Cyan
if (Test-Path -LiteralPath $BuildDir) { Remove-Item -LiteralPath $BuildDir -Recurse -Force }
$StageDir = Join-Path $BuildDir 'lambda'
New-Item -ItemType Directory -Force -Path $StageDir | Out-Null

Get-ChildItem -LiteralPath $ApiDir | Where-Object { $_.Name -ne 'index.html' } | ForEach-Object {
  Copy-Item -LiteralPath $_.FullName -Destination (Join-Path $StageDir $_.Name) -Recurse -Force
}

$TempZip = Join-Path $BuildDir 'lambda-stage.zip'
Compress-Archive -Path (Join-Path $StageDir '*') -DestinationPath $TempZip -CompressionLevel Optimal -Force
$Hash = (Get-FileHash -LiteralPath $TempZip -Algorithm SHA256).Hash.Substring(0, 16).ToLowerInvariant()
$LambdaKey = "lambda/whiteout-replay-$Hash.zip"
$ZipPath = Join-Path $BuildDir "whiteout-replay-$Hash.zip"
Move-Item -LiteralPath $TempZip -Destination $ZipPath -Force
$ZipSizeKB = [Math]::Round((Get-Item -LiteralPath $ZipPath).Length / 1KB, 1)
Write-Host "Packaged $ZipPath ($ZipSizeKB KB) -> s3://$ArtifactBucket/$LambdaKey"

if ($DryRun) {
  Write-Host "`n[DryRun] Stopped before creating/uploading to AWS. No AWS changes were made." -ForegroundColor Yellow
  exit 0
}

Write-Host "`n=== 5. Ensure private deployment artifact bucket ($ArtifactBucket) ===" -ForegroundColor Cyan
$ErrorActionPreference = 'Continue'
aws s3api head-bucket --bucket $ArtifactBucket --region $Region --profile $Profile 2>$null
$BucketExists = ($LASTEXITCODE -eq 0)
$ErrorActionPreference = 'Stop'

if (-not $BucketExists) {
  Write-Host "Creating private artifact bucket $ArtifactBucket in $Region..."
  aws s3api create-bucket --bucket $ArtifactBucket --region $Region --create-bucket-configuration LocationConstraint=$Region --profile $Profile | Out-Null
  aws s3api put-public-access-block --bucket $ArtifactBucket --public-access-block-configuration "BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true" --region $Region --profile $Profile | Out-Null
  $Lifecycle = '{"Rules":[{"ID":"ExpireOldLambdaZips","Status":"Enabled","Filter":{"Prefix":"lambda/"},"Expiration":{"Days":14}}]}'
  $LifecycleFile = Join-Path $BuildDir 'lifecycle.json'
  [System.IO.File]::WriteAllText($LifecycleFile, $Lifecycle, [System.Text.UTF8Encoding]::new($false))
  aws s3api put-bucket-lifecycle-configuration --bucket $ArtifactBucket --lifecycle-configuration "file://$LifecycleFile" --region $Region --profile $Profile | Out-Null
}

aws s3 cp $ZipPath "s3://$ArtifactBucket/$LambdaKey" --region $Region --profile $Profile | Out-Null
if ($LASTEXITCODE -ne 0) { throw "Failed to upload Lambda package to S3." }

Write-Host "`n=== 6. Deploy CloudFormation stack ($StackName) ===" -ForegroundColor Cyan
$ParamOverrides = @(
  "ProjectName=$StackName",
  "LambdaCodeBucket=$ArtifactBucket",
  "LambdaCodeKey=$LambdaKey",
  "PriceClass=$PriceClass"
)
if ($AlertEmail) { $ParamOverrides += "AlertEmail=$AlertEmail" }

$DeployArgs = @(
  'cloudformation', 'deploy',
  '--template-file', $TemplatePath,
  '--stack-name', $StackName,
  '--region', $Region,
  '--profile', $Profile,
  '--capabilities', 'CAPABILITY_IAM',
  '--no-fail-on-empty-changeset',
  '--parameter-overrides'
) + $ParamOverrides

if (-not $AutoApprove) {
  Write-Host "Creating change set for review (--no-execute-changeset)..."
  & aws @DeployArgs --no-execute-changeset
  if ($LASTEXITCODE -ne 0) { throw "Change set creation failed." }
  $csName = aws cloudformation list-change-sets --stack-name $StackName --region $Region --profile $Profile --query "Summaries[?Status=='CREATE_COMPLETE'] | sort_by(@, &CreationTime) | [-1].ChangeSetName" --output text
  if ($csName -and $csName -ne 'None') {
    aws cloudformation describe-change-set --stack-name $StackName --change-set-name $csName --region $Region --profile $Profile --query "Changes[].ResourceChange.{Action:Action,LogicalId:LogicalResourceId,Type:ResourceType,Replacement:Replacement}" --output table
    $confirm = Read-Host "Execute this change set now? (yes/no)"
    if ($confirm -ne 'yes') {
      Write-Host "Aborted by user. Change set left unexecuted." -ForegroundColor Yellow
      exit 0
    }
    aws cloudformation execute-change-set --stack-name $StackName --change-set-name $csName --region $Region --profile $Profile | Out-Null
    Write-Host "Waiting for CloudFormation stack to finish (CloudFront creation takes ~3-5 minutes)..."
    $stackStatus = aws cloudformation describe-stacks --stack-name $StackName --region $Region --profile $Profile --query "Stacks[0].StackStatus" --output text
    if ($stackStatus -like '*UPDATE*') {
      aws cloudformation wait stack-update-complete --stack-name $StackName --region $Region --profile $Profile
    } else {
      aws cloudformation wait stack-create-complete --stack-name $StackName --region $Region --profile $Profile
    }
  } else {
    Write-Host "No stack changes to apply."
  }
} else {
  & aws @DeployArgs
  if ($LASTEXITCODE -ne 0) { throw "CloudFormation deploy failed." }
}

$Outputs = @{}
$RawOutputs = aws cloudformation describe-stacks --stack-name $StackName --region $Region --profile $Profile --query "Stacks[0].Outputs" --output json | ConvertFrom-Json
foreach ($o in $RawOutputs) { $Outputs[$o.OutputKey] = $o.OutputValue }

$SiteBucket = $Outputs['SiteBucketName']
$DistributionId = $Outputs['DistributionId']
$SiteUrl = $Outputs['SiteUrl']
Write-Host "`nStack Outputs:" -ForegroundColor Green
Write-Host "  SiteUrl        : $SiteUrl"
Write-Host "  SiteBucketName : $SiteBucket"
Write-Host "  DistributionId : $DistributionId"
Write-Host "  ApiEndpointUrl : $($Outputs['ApiEndpointUrl'])"

Write-Host "`n=== 7. Upload release/atlas with optimized Cache-Control and MIME types ===" -ForegroundColor Cyan
$ImmutableCache = 'public, max-age=604800, immutable'
$ShellCache = 'public, max-age=300, must-revalidate'

# Pass 1: Large immutable 3D assets and vendored Three.js
aws s3 sync (Join-Path $SiteDir 'assets') "s3://$SiteBucket/assets" --delete --cache-control $ImmutableCache --exclude "*.glb" --exclude "*.hdr" --region $Region --profile $Profile
aws s3 sync (Join-Path $SiteDir 'assets') "s3://$SiteBucket/assets" --exclude "*" --include "*.glb" --content-type "model/gltf-binary" --cache-control $ImmutableCache --region $Region --profile $Profile
aws s3 sync (Join-Path $SiteDir 'assets') "s3://$SiteBucket/assets" --exclude "*" --include "*.hdr" --content-type "application/octet-stream" --cache-control $ImmutableCache --region $Region --profile $Profile
aws s3 sync (Join-Path $SiteDir 'vendor') "s3://$SiteBucket/vendor" --delete --cache-control $ImmutableCache --exclude "*.js" --region $Region --profile $Profile
aws s3 sync (Join-Path $SiteDir 'vendor') "s3://$SiteBucket/vendor" --exclude "*" --include "*.js" --content-type "text/javascript; charset=utf-8" --cache-control $ImmutableCache --region $Region --profile $Profile

# Pass 2: App shell, JS, CSS, JSON, scene files, mapped roads
aws s3 sync $SiteDir "s3://$SiteBucket/" --delete --exclude "assets/*" --exclude "vendor/*" --exclude "*.html" --exclude "*.js" --exclude "*.css" --exclude "*.json" --exclude "*.rgb" --cache-control $ShellCache --region $Region --profile $Profile
aws s3 sync $SiteDir "s3://$SiteBucket/" --exclude "*" --include "*.html" --content-type "text/html; charset=utf-8" --cache-control $ShellCache --region $Region --profile $Profile
aws s3 sync $SiteDir "s3://$SiteBucket/" --exclude "*" --include "*.js" --exclude "vendor/*" --content-type "text/javascript; charset=utf-8" --cache-control $ShellCache --region $Region --profile $Profile
aws s3 sync $SiteDir "s3://$SiteBucket/" --exclude "*" --include "*.css" --content-type "text/css; charset=utf-8" --cache-control $ShellCache --region $Region --profile $Profile
aws s3 sync $SiteDir "s3://$SiteBucket/" --exclude "*" --include "*.json" --content-type "application/json; charset=utf-8" --cache-control $ShellCache --region $Region --profile $Profile
aws s3 sync $SiteDir "s3://$SiteBucket/" --exclude "*" --include "*.rgb" --content-type "application/octet-stream" --cache-control $ImmutableCache --region $Region --profile $Profile

Write-Host "`n=== 8. Invalidate CloudFront app shell (if CloudFront enabled) ===" -ForegroundColor Cyan
if ($DistributionId -and $DistributionId -ne 'NONE') {
  aws cloudfront create-invalidation --distribution-id $DistributionId --paths "/index.html" "/catalog.json" "/*.js" "/*.css" "/scene/*" "/api/*" --profile $Profile | Out-Null
} else {
  Write-Host "CloudFront disabled (direct API Gateway + Private S3 mode) - skipping invalidation."
}

Write-Host "`n=== 9. Run post-deployment verification ===" -ForegroundColor Cyan
& (Join-Path $PSScriptRoot 'verify.ps1') -Profile $Profile -Region $Region -StackName $StackName
