# Privacy / 隐私说明

Updated 2026-12-19 · 默认本机版 / Default local build

**正式记录前需要创建私人空间。** 同一站点、同一浏览器配置使用一个随机编号的空间，免注册。用相同昵称或打开同一个链接不会取得其他设备上的日记。获知口令或恢复密钥的人若同时拿到资料库或备份，可以解密。共用设备建议使用独立系统账户。

**A private space is required before writing.** Each origin and browser profile uses one random space ID. A link or display name carries no permission. Anyone with a copy of the vault or backup and either matching credential can decrypt it. Use separate OS accounts on a shared device.

## 数据与边界 / Scope

| 数据 / Data                                                                                | 默认行为 / Default behavior                                                                                                                                                                                                                                 |
| ------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 正文、标题、标签、补充、草稿、原则、定向、推进、分身记忆和索引 / Records and private state | 私人空间的 IndexedDB 和浏览器私有存储值加密。Private values are encrypted before storage.                                                                                                                                                                   |
| 图片、视频和音频 / Local attachments                                                       | 本机媒体内容加密。编号、类型、大小、时间等元数据仍可见。Encrypted bytes, visible object metadata.                                                                                                                                                           |
| 语言、动效、空间编号、密钥封装参数 / Preferences and key slots                             | 非私密偏好及密钥封装信息可见，解锁口令和恢复密钥不写入应用存储。Public preferences and wrapped keys remain visible.                                                                                                                                         |
| 备份 / Backup                                                                              | 新私人空间生成加密文件，含受支持的资料和引用的本机媒体。外部网址、模型密钥、临时缓存和未保存的输入不保证可恢复。Encrypted exports include supported records and referenced media. Do not rely on them for external resources, credentials or unsaved input. |
| 旧版副本 / Legacy copies                                                                   | 可能仍为明文。进入时不自动合并。仅在设置中主动导入，原件默认保留。旧资料无口令时无法自动验证归属。Legacy data may be readable. Import is optional. Ownership of unprotected data cannot be verified automatically.                                          |
| 模型密钥 / Model API key                                                                   | 默认仅本次会话。主动选择记住后，私人空间加密保存。Session by default, encrypted persistent storage only by choice.                                                                                                                                          |
| 演示 / Demo                                                                                | 使用示例和会话内临时内容，退出后清除演示状态。Temporary sample workspace outside the private vault.                                                                                                                                                         |

## 访问和恢复 / Access and recovery

- 选择保存或复制恢复密钥后自动进入。支持系统文件选择器时，写入并核对图片后进入。普通下载模式只能确认下载已发起，请检查下载结果。复制后请及时转存，剪贴板和图片均含完整明文密钥，应与备份分开保管。
- Saving or copying the recovery key opens your space automatically. With a native file picker, the app checks the saved image. For regular browser downloads it can only detect that the download started. Check your files. Clipboard contents are temporary. Store the complete plaintext key separately from backups.
- 旧资料只在「分身 → 设置与备份 → 隐私与口令」中主动导入。需验证原口令或确认无口令资料归属，再保存并核对加密迁移备份。合并不会自动删除旧副本。清理需要当前口令和对应备份。独立副本或未能核对的资料会保留。
- To import old records, open Avatar → Settings and backup → Privacy and passphrase. Verify the original passphrase or confirm ownership of unprotected data, then save and verify the encrypted migration backup. Merging retains the original. Separate cleanup requires the current passphrase and matching file. Independent or unverified copies stay in place.
- 在「分身 → 设置与备份」手动锁定，或等待 5 分钟闲置锁定。切到后台先遮挡，可选立即锁定。手动锁定通知其他活动页。浏览器挂起、系统任务预览、剪贴板、截图及设备备份仍可能留痕。未保存的表单可能丢失。
- Lock manually in Avatar settings or after five idle minutes. The app conceals background pages and offers immediate locking on hide. System previews, clipboard history, screenshots and device backups are outside its control. Unsaved forms may be lost.
- 在清理网站数据或换机前，保存加密备份并验证恢复。备份文件与恢复密钥分开存放。新设备需要备份文件和导出时的口令或恢复密钥。两种凭据都丢失无法恢复。更新口令不会改变旧文件的解锁方式。
- Verify a backup before clearing site data. Store the file and recovery key separately. A new device requires the file plus either credential valid when it was made. Old exports keep their original credentials. Loss of both credentials prevents recovery.
- 首次进入私人空间时会尝试申请浏览器持久存储，授权由浏览器决定。容量数值为站点估算，不能保证每次写入成功。手动清除网站数据仍会删除本机资料。
- 目录备份默认关闭。主动授权后，浏览器在本空间数据库保存用于再次访问的目录句柄，目录名和文件名可见，索引、媒体和备份状态加密。应用只在解锁使用期间按计划检查更改。关闭自动备份会移除应用保存的句柄，既有文件仍保留。如需撤销浏览器权限，请在浏览器网站设置中操作。
- 备份恢复时，选择文件夹会让页面读取该目录的文件列表。请单独使用 VECTOR 子文件夹。应用在本机处理备份，不主动上传。若选择了系统云盘目录，文件可能由系统同步。恢复密钥请独立保存。
- Browser persistence is requested on a best-effort basis. Folder backup is opt-in. The browser stores a directory handle. Names and timestamps are visible, while private contents and status are encrypted. Disabling automatic backups retains exported files. A system sync provider may copy a folder selected by the user.
- 浏览器可能回收本机存储。默认不启用云账号或云备份。已解锁设备、恶意扩展、脚本和受控部署超出本机加密的保护范围。详见[安全说明](SECURITY.md)。
- Browser storage may be evicted. Cloud accounts and backup are off by default. Compromised devices, extensions, scripts and deployments can access unlocked data. See [security notes](SECURITY.md).

## AI consent / AI 授权

Saving asks whether AI may access the record. Private, sampled, sealed/encrypted, inaccessible or time-locked sources are excluded from eligible context. Selected authorized content may be sent through the configured server to the chosen model provider. Check that provider's policy and your deployment configuration before sending sensitive information.

Permission changes abort in-flight client requests and reject stale responses. **Cancellation cannot retract content already sent or guarantee the provider stopped processing.** Source previews re-check current permissions and hide unavailable evidence. A true quotation does not prove a model's interpretation is correct. Review candidate memories before accepting them. Rejection leaves the original experience intact.

保存时由你选择 AI 可见性。私有、示例、封存/加密、不可访问或尚未解锁的来源不得作为可用上下文。经选择且已授权的内容可能通过服务端发往模型提供方；请了解实际部署及提供方政策。撤权会中止客户端请求并拒绝过时响应，**无法收回已发送内容，也不能保证提供方停止处理**。引用原文存在不等于模型推论正确，候选记忆需经人工审核。

## Accounts, diagnostics and deletion / 账号、诊断与删除

Accounts, billing, cloud snapshots and optional diagnostics exist in the codebase. Their availability and retention depend on the operator's configuration. Network traffic can include service availability checks. Sentry is optional. Operators must document enabled services, retention, subprocessors and a verified privacy contact before public deployment. This repository does not set an operator-wide retention promise.

账号、支付、云快照及可选诊断均有实现；是否启用和保留时长取决于部署方。本地优先不等于无联网或无中心账号。部署方应在公开上线前提供实际启用服务、保留期限、处理方及可核实的隐私联系方式。

Deleting local data does not delete exported backups or copies already held by remote services. Use the relevant account/provider deletion process for remote copies. Do not put real private records in public bug reports.

删除本地数据不会删除已导出的备份或远端副本；远端数据应通过对应账号/服务处理。不要在公开问题中提交真实隐私记录。
