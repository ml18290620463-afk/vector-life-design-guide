# Security policy / 安全说明

The default local build requires a private space before writing. A browser profile at a given origin has one randomly identified space. A display name grants no access. See [PRIVACY.md](PRIVACY.md) for scope and limitations. The optional cloud account build has its own authentication and storage path. It requires separate deployment review.

默认本机版通过口令保护私人空间。浏览器配置与站点决定资料存放位置。共用设备时请分开系统账户。已解锁的设备、恶意脚本、浏览器扩展和受控部署仍可能读到内容。当前实现尚未接受独立安全审计。

## Cryptography and recovery / 加密与恢复

- A 256-bit random master key is wrapped separately with a passphrase and a random 192-bit recovery credential. Each slot uses PBKDF2-HMAC-SHA-256 with 600,000 iterations, a random 128-bit salt, AES-256-GCM with a 96-bit IV and authenticated space and slot metadata. Legacy password checks retain their original algorithms.
- HKDF-SHA-256 separates record keys and internal compatibility material. IndexedDB values and private browser storage values use XChaCha20-Poly1305 with fresh random 192-bit nonces and associated data binding the space, storage domain and key. The synchronous library allows existing IndexedDB transactions to remain atomic. Media uses AES-GCM bound to the space, media ID, MIME type, size and creation time.
- Backup payloads use AES-256-GCM with a fresh salt and IV and authenticated header. The wrapped key slots travel with the file. Store the file separately from recovery credentials. Losing both credentials removes access. A recovery key alone cannot reconstruct deleted records.
- Changing the passphrase or recovering a space replaces both key slots. Previously exported files still require their original credentials. Rewrapping cannot revoke a previously copied key, header or snapshot. Authenticated encryption detects changes to individual values but does not protect against deletion or replay of earlier valid storage.
- Regression tests use synthetic data. Before enabling cloud accounts, verify separate identities, authorization, deletion, quota errors and recovery in the target deployment. Use HTTPS outside localhost. No test suite substitutes for an independent security review.

## Reporting / 报告问题

Repository: <https://github.com/ml18290620463-afk/vector-life-design-guide>.

If GitHub's **Report a vulnerability** private advisory feature is enabled in this repository, use it for sensitive reports. Its availability has not been verified. Otherwise request a private contact from the maintainer without posting exploit details or private data publicly. There is no verified security email or guaranteed response/disclosure timeline in this release; do not infer one from package metadata.

如仓库已启用 GitHub 私密漏洞报告，请使用该入口（本次未验证是否启用）。否则先向维护者索取私密联络方式，不公开漏洞利用细节或隐私数据。本版本未提供经核实的安全邮箱，也未承诺固定响应或披露时限。

Include affected version, minimal synthetic reproduction, impact, and environment. Never attach passwords, tokens, real diaries, database dumps, or unredacted backups. Operators should keep dependencies current, configure HTTPS and server secrets, and verify deployment-specific security controls.
