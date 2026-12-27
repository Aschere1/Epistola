# Epistola · 私人书信

为两位通信者准备的中文网站。浏览器与服务器共用同一个域名。无需安装 APP。

## 本机先看

源码首次运行先构建。Windows 用户完成构建后可双击 Open-Demo.cmd。请用 Node.js 24.16+ 和 pnpm 11 执行以下命令。

```powershell
pnpm install --frozen-lockfile
pnpm check
pnpm ui
pnpm demo
```

打开 http://127.0.0.1:4188/ 。演示只监听本机，使用 data/demo.sqlite，页尾或设置可切换角色。演示自动登录、能查看双方数据，请只填虚构内容，绝不能反向代理到外网。正式模式完全分库，无自动登录。pnpm ui 需要 Chrome，启动独立的临时演示库。测试端口为 45179、45180。

## 使用

- 手机用系统浏览器打开正式 HTTPS 地址，菜单里选择「添加到桌面」。华为鸿蒙 4 可在「添加至」里找「桌面」。微信内置浏览器与系统浏览器可能需要分别登录。
- 写信时正文与落款必填，标题可空。可独立选择信笺与邮票，装入信封后校阅，确认寄出。寄出的信不支持撤回。断线后在已打开页面可以继续写，恢复网络后再试。同一草稿重复寄出不会重复入库。离线冷启动未支持。
- 草稿默认存放在本机。可在草稿页或编辑器勾选「同步我的草稿」。电脑、手机分别开启，确认云端同步完成再切换。编辑冲突会保留副本。清理网站数据后重新登录并开启同步，即可取回已上传内容。退出登录不清除本机草稿。草稿在浏览器和服务器均为明文，服务端管理员可读取，请只使用信任的设备和服务器。
- 打开信件会自动向寄信人显示已拆阅，不展示时间。旧版本未公开的历史拆阅不追溯。盖章是额外的手动回执，只能发一次。收藏和书签仅本人可见。到期书签会出现在书桌，打开信后点提醒到期即可移除或重新设置。
- 设置里可以改称呼、开启夜间阅读、登录全退、下载文集和 JSON。导出文件未加密。新信和回执提醒各自可选，默认只在站内查看，前台约每 30 秒刷新一次。
- 网站由两位受邀者共用。每人凭一条独立邀请设置账号和密码，激活即失效，未使用前请保密。账号可填昵称或邮箱，邮箱仅作名称，不验证所有权，不用于找回。密码至少 8 字符，独立随机盐与 scrypt，数据库不存明文。默认会话最长 12 小时，勾选私人设备可保持 90 天。个人设置可改密码，改后全部设备退出。站点没有公开注册、第三个账户、追踪脚本、远程字体或 AI 服务。
- HTTPS 保护传输，数据库中的信件正文未做端到端加密。拥有服务器管理权限的人能读到已寄出信件、收藏和提醒。两人同意后再放真实信件。服务端一次加载全部历史文字，适合小规模双人使用。

## 发布包

在源码目录运行 pnpm check、pnpm ui 和 pwsh -File deploy/package.ps1。output/epistola-release.tar.gz 含构建产物、服务器、邮件依赖和部署模板，不含源码工作区、账户、信件或站点配置。目标为 Linux VPS、Node 24.16+、systemd、Caddy。无需安装 pnpm 或另装数据库。部署前确认目标服务器、域名、端口、现有反代和备份位置，不要覆盖已有站点。

### 首次部署

以下以全新路径为例，由有权限的管理员执行。先核对 node 路径与版本，若不在 /usr/bin/node ，相应修改两个 service 文件。单实例运行，不要多开通知进程。

```sh
node -v
command -v node
sudo useradd --system --home-dir /var/lib/epistola --shell /usr/sbin/nologin epistola
sudo install -d -m 0700 -o epistola -g epistola /var/lib/epistola
sudo mkdir /opt/epistola
sudo tar --no-same-owner -xzf epistola-release.tar.gz -C /opt/epistola
cd /opt/epistola
sudo install -m 0600 deploy/site.env.example /etc/epistola.env
sudoedit /etc/epistola.env
sudo -u epistola env DATA_DIR=/var/lib/epistola /usr/bin/node accounts.mjs
```

ORIGIN 必须是浏览器实际访问的 HTTPS 根地址，不带尾斜杠。最后一条命令仅在管理员终端显示两份一次性邀请码，分别私下交给本人，不要贴进聊天、日志或工单。重复执行不重置已有账户。丢失时可在该命令最后加空格和 1 或 2，重置对应账号，立即清除该人的账号密码和全部会话，保留信件并重新签发邀请。

```sh
sudo install -m 0644 deploy/epistola.service deploy/epistola-backup.service deploy/epistola-backup.timer /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now epistola
curl -fsS http://127.0.0.1:4189/api/state
```

预期只返回 {"demo":false}。将 deploy/Caddyfile.example 的域名替换为自有子域名，合并到已有 Caddy 配置，使用 caddy validate 检查再重载。域名 DNS 指向目标服务器，公网仅需 HTTP/HTTPS，后端固定监听 127.0.0.1。关闭对 API 的缓存和请求正文日志。若已有其他反代，只转发到 127.0.0.1:4189 并保留 Origin 即可。不要把应用目录作为静态站点根目录。

### 通知

可先不接任何渠道。需要站外通知时填写 /etc/epistola.env，重启 epistola 服务。凭据仅在服务端配置。

- PushPlus 使用 PUSHPLUS_TOKEN 和 PUSH_1、PUSH_2。本人填 self，另一人填对应好友令牌。确认平台实名、关注与好友绑定。先核对接收人映射，再由各自在设置中选微信并保存、试投。试投会真实发送。接口受理不代表手机已收到。
- 邮件使用 SMTP_HOST、SMTP_USER、SMTP_PASS 和 EMAIL_1、EMAIL_2。支持 TLS 465。使用授权码，发件人等于 SMTP_USER。
- 只发送通用文案与站点地址。通知任务持久化，失败最多尝试 5 次，之后用户在设置里手动重试。没有因为对方没回信而催促的逻辑。服务崩溃后外部通知可能重复，信件按草稿标识去重。

### 加密备份与恢复

为 /etc/epistola-backup.env 单独生成一个 BACKUP_KEY，必须与邀请码或密码分开保存。下面的命令只用于首次生成，不要覆盖旧密钥。

```sh
sudo sh -c 'set -C; umask 077; printf "BACKUP_KEY=%s\n" "$(openssl rand -hex 32)" > /etc/epistola-backup.env'
sudo systemctl start epistola-backup.service
sudo systemctl enable --now epistola-backup.timer
```

每天服务器时间 03:30 生成 SQLite 一致快照，使用独立盐值、scrypt 和 AES-256-GCM 加密，放在 /var/lib/epistola/backups。数据库快照在加密期间短暂存在于受限数据目录。另存密钥到密码管理器，定期异地复制 .enc 并监控容量。没有配置异地传输和自动清理。丢失备份密钥将无法恢复。

在隔离环境通过环境变量提供 BACKUP_KEY，执行以下命令。恢复目录必须不存在。

```sh
node backup.mjs /path/to/epistola-123.enc /path/to/new-directory
```

恢复会验证完整性，并清除历史登录会话、待发通知。离线核对信件数和内容后，停服并保留旧目录，切换 DATA_DIR 到已验证的新目录，确认服务账户有访问权限，同步调整备份任务路径，再启动。恢复旧快照可能恢复旧邀请码或密码，必要时重置两人密钥。不要把运行中的 SQLite 单文件直接覆盖。

### 上线验收

先用合成内容。两台手机分别在蜂窝网络和 Wi-Fi 下检查首开、添加桌面、登录保持、中文输入法、切后台、草稿恢复、回信、回执、站外通知与第三方跳转。再检查电脑登录、撤销会话、导出与加密恢复。确认无误后再开始私人通信。更新时先备份，用新的发行目录替换程序文件，保留数据目录和两份环境文件，重启服务并核查。不要运行演示模式。


## 信纸、音乐、名片

书写时可选六套插画纸品与六款简约信笺，独立切换横线、字体、邮票和四首原创配乐。收信人可选择纯净阅读。音乐默认不附，选择后随信保存曲目标识。阅读时尝试循环播放，浏览器阻止时手动播放。静音偏好保留在当前浏览器，离开页面停止。没有接入第三方音乐平台，没有读取会员缓存。
个人设置里分别保存名片和称呼。打开书桌的对方头像可看名片。在线状态需本人开启，只估计最近约两分钟是否打开前台网页，服务器不保存浏览历史。头像在设备上缩放为 192 像素方图再上传。
若用反向代理，确保其覆盖 X-Forwarded-Proto 并禁止客户端伪造来源头，公网只用 HTTPS。登录失败时先确认 HTTPS 正式域名，旧标签页应刷新后重试。
## 名片与纸品样本

在「个人设置 → 我的名片 → 最近在……」填写在读、在听、在想和天气。四项都可留空，保存后仅对方能在好友名片中看到。天气是自填文字，不请求定位。设置里的「信笺样本」可切换橄榄手札、山茶花笺、远海来信、星夜观测、紫藤庭院与雪松木屋，拆信后可切换长短正文、显示或隐藏横线。样本只使用合成文本，不会覆盖现有信纸或寄出。
## 开源与版本记录

代码采用 [MIT 许可](LICENSE)。纸品插画与器乐为本项目使用生成工具制作的演示素材，分别使用 ImageGen 与 Sound，随项目提供。字体由 Fontsource 分发，Cormorant Garamond、Long Cang 和 Ma Shan Zheng 适用各自的 SIL Open Font License。其他依赖保留其原始许可。

前六个版本按留存发布包的先后顺序补录，提交日期是整理时间。第 1 至 5 版只归档可核实的服务端源文件，不含早期前端构建包。第 6 版补齐保留的前端源码和配套资源，依赖清单按归档时环境重建。之后的提交记录正式信笺、字体、配乐、拆阅状态及跨设备草稿。请使用主分支最新版本运行。

仓库只包含合成样例。不提供公共信箱或共享账号。请在自己的服务器生成凭据，部署目录和数据目录分别管理。请勿公开数据库、配置、备份、真实信件或带登录信息的截图。
