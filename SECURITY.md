# Security policy

Orbit manages user-selected executables, game paths and mod archives; treat these features with care.

## Supported versions

No stable security-supported release exists yet. v0.1 is a development prototype.

## Reporting vulnerabilities

For early development, do not publish exploit details, private paths, passwords, or keys in an issue. Contact the repository maintainer privately through their GitHub profile and provide a minimal reproduction without copyrighted content. A dedicated private disclosure channel can be configured after the repository is published.

## Safe defaults

- No supplied or downloaded game images, firmware, BIOS or keys.
- No shell interpolation; process arguments are provided as an argument array.
- No automatic execution or extraction of imported mod packages.
- No remote telemetry or automatic diagnostic uploads.
- Official-project download links; automatic installers will require verification and user consent.
- No signing keys or authentication tokens in the repository.

A user-configured executable can perform arbitrary actions with that user's permissions; only choose trusted programs. Diagnostic exports should be reviewed before sharing.
