param(
    [string]$RepositoryUrl = "https://github.com/Aurora209/TimezoneManagerLite.git"
)

$ErrorActionPreference = "Stop"

if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
    throw "Git is not installed. Install Git for Windows first: https://git-scm.com/download/win"
}

if (-not (Test-Path ".\manifest.json")) {
    throw "Run this script from the extracted TimezoneManagerLite repository root (manifest.json must be present)."
}

Write-Host "Repository: $RepositoryUrl" -ForegroundColor Cyan
Write-Host "This script will push the current folder to the empty GitHub repository." -ForegroundColor Yellow

if (-not (Test-Path ".git")) {
    git init
}

$branch = (git branch --show-current).Trim()
if ($branch -ne "main") {
    git branch -M main
}

$remotes = git remote
if ($remotes -contains "origin") {
    git remote set-url origin $RepositoryUrl
} else {
    git remote add origin $RepositoryUrl
}

git add -A
$head = git rev-parse --verify HEAD 2>$null
if ($LASTEXITCODE -ne 0) {
    git commit -m "Initial import: Timezone Manager Lite v2.0.1"
} elseif (-not (git diff --cached --quiet)) {
    git commit -m "Prepare Timezone Manager Lite v2.0.1 release candidate"
}

Write-Host "Pushing main to GitHub. Complete GitHub sign-in if prompted." -ForegroundColor Cyan
git push -u origin main
if ($LASTEXITCODE -ne 0) {
    throw "Push failed. If the remote repository is not empty, do not force-push; inspect the remote first."
}

Write-Host "Push completed: $RepositoryUrl" -ForegroundColor Green
