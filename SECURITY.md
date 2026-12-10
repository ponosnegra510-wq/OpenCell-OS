# Security Policy

## Supported Versions

Only the latest published release on GitHub Releases receives updates and
security patches.

| Version | Supported |
| :--- | :--- |
| `v0.1.0` (latest) | Yes |
| older | No — update via **Settings → System Software Update** or a fresh ISO |

## Verifying Your Download

Always verify the **SHA-256** checksum of the ISO against the value on the
[Latest Release](../../releases/latest) page.

**Windows (PowerShell):**
```powershell
Get-FileHash .\OpenCell-OS-x86_64.iso -Algorithm SHA256
```

**Linux / macOS:**
```bash
sha256sum OpenCell-OS-x86_64.iso
```

## Local API

`opencelld` binds to `127.0.0.1:8642` only and is reachable from the local
console session. Do not expose it to a network interface. Game launching is
restricted to paths inside the configured game directories.

## Reporting a Vulnerability

Open a private security advisory or an issue at:
`https://github.com/<your-account>/OpenCell-OS/issues`

Please include the ISO version, the output of `opencell-sysinfo`, and steps to
reproduce.
