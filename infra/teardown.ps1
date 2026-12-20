<#
.SYNOPSIS
  Destroys the Whiteout AWS stack and retained S3 buckets after judging.
  Requires -ConfirmDestroy to prevent accidental deletion.
#>
[CmdletBinding()]
param(
  [string]$Profile = 'whiteout',
  [string]$Region = 'ap-south-1',
  [string]$StackName = 'whiteout',
  [switch]$DeleteArtifactBucket,
  [switch]$ConfirmDestroy
)

$ErrorActionPreference = 'Stop'
$env:AWS_PAGER = ''
$env:Path = [System.Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [System.Environment]::GetEnvironmentVariable('Path', 'User')

if (-not $ConfirmDestroy) {
  Write-Host "Refusing to destroy resources without -ConfirmDestroy." -ForegroundColor Yellow
  exit 1
}

$identity = aws sts get-caller-identity --profile $Profile --output json | ConvertFrom-Json
$AccountId = $identity.Account
$ArtifactBucket = "whiteout-artifacts-$AccountId-$Region"

$Outputs = @{}
$RawOutputs = aws cloudformation describe-stacks --stack-name $StackName --region $Region --profile $Profile --query "Stacks[0].Outputs" --output json | ConvertFrom-Json
foreach ($o in $RawOutputs) { $Outputs[$o.OutputKey] = $o.OutputValue }
$SiteBucket = $Outputs['SiteBucketName']

Write-Host "Deleting CloudFormation stack $StackName in $Region..." -ForegroundColor Cyan
aws cloudformation delete-stack --stack-name $StackName --region $Region --profile $Profile
aws cloudformation wait stack-delete-complete --stack-name $StackName --region $Region --profile $Profile
Write-Host "Stack deleted." -ForegroundColor Green

if ($SiteBucket) {
  Write-Host "Emptying and removing retained site bucket $SiteBucket..." -ForegroundColor Cyan
  aws s3 rb "s3://$SiteBucket" --force --region $Region --profile $Profile
  Write-Host "Site bucket removed." -ForegroundColor Green
}

if ($DeleteArtifactBucket) {
  Write-Host "Emptying and removing artifact bucket $ArtifactBucket..." -ForegroundColor Cyan
  aws s3 rb "s3://$ArtifactBucket" --force --region $Region --profile $Profile
  Write-Host "Artifact bucket removed." -ForegroundColor Green
}
