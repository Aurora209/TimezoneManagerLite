# First push to GitHub

The GitHub repository `Aurora209/TimezoneManagerLite` has been verified as an empty public repository with default branch `main`.

1. Extract `TimezoneManagerLite_2.0.1_Repository.zip`.
2. Open PowerShell in the extracted `TimezoneManagerLite` folder (the folder containing `manifest.json`).
3. Run:
   ```powershell
   Set-ExecutionPolicy -Scope Process Bypass
   .\PUSH_TO_GITHUB.ps1
   ```
4. Complete GitHub authentication in Git Credential Manager if prompted.
5. Open https://github.com/Aurora209/TimezoneManagerLite and confirm the source files and `.github/workflows` directory are present.
6. Open the Actions tab and check that CI starts. If GitHub requires enabling Actions for the repository, enable it.

The script does not force-push. It is intended for the empty repository created for this project.
