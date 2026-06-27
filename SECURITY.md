# Security Policy

## Supported Versions

| Package | Supported |
|---------|-----------|
| @agstack/logger | 2.x |
| @agstack/plugin-sdk | 0.x |
| @agstack/storage-postgres | 1.x |
| @agstack/storage-file | 0.x |
| @agstack/storage-elasticsearch | 0.x |
| @agstack/notification-webhook | 0.x |
| @agstack/security | 0.x |

## Reporting a Vulnerability

Please report security vulnerabilities to **security@agstack.dev**.

Do not open public GitHub issues for security vulnerabilities.

You should receive a response within 48 hours. If the issue is confirmed, we will release a patch as soon as possible.

## Security Measures

All AGStack packages implement:
- Parameterized queries (no SQL injection)
- Input sanitization (sensitive field masking)
- No dynamic imports from user input
- No `eval()` or `Function()` constructors
- Safe path handling (no directory traversal)
- HTTPS/TLS support for all network connections
- Exponential backoff with jitter for retries
- Configurable request timeouts
