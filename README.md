# 充值比价小助手

> 充值之前等一等，用充值比价小助手，按品类寻找当前更划算的购买入口。

公开、只读的 Agent Skill。面向视频会员、音乐会员、办公创作、健身会员、游戏加速器、平台会员六类数字权益，实时查询当前价格，并仅在规格一致时比价。

| 品类 | API 值 |
| --- | --- |
| 视频会员 | `video` |
| 音乐会员 | `music-audio` |
| 办公创作 | `office-creator` |
| 健身会员 | `fitness` |
| 游戏加速器 | `gaming-accelerator` |
| 平台会员 | `platform-membership` |

每一次查询都会请求独立后端；商品、价格、库存与购买地址不写入仓库，也不由模型凭记忆生成。Skill 只原样输出服务端 `renderedText`。

## 使用

```text
充值比价
深度比价 QQ音乐 豪华绿钻 月卡
视频会员
音乐会员
办公创作
健身会员
游戏加速器
平台会员
QQ音乐年卡哪里便宜
腾讯视频 SVIP 年卡比价
WPS 月卡多少钱
找最便宜的 Keep 季卡
```

命令行可按品类查询，例如 `pnpm query -- --category music-audio --limit 5`；也可用 `pnpm query -- --keyword QQ音乐 --duration 年卡`。明确同规格比价时加 `--compare`，例如：`pnpm query -- --brand QQ音乐 --tier 豪华绿钻 --duration 年卡 --compare`。

不同等级、时长、终端范围或产品线不能直接当作同一商品比较；规格不足时，Skill 只会追问一个必要条件。

## Codex 安装

```powershell
git clone https://github.com/xiaojingfan-11/recharge-price-skill.git $env:USERPROFILE\.codex\skills\recharge-price-comparison
```

重启或刷新 Codex 后使用。若已部署到其他地址，设置当前进程环境变量：

```powershell
$env:RECHARGE_API_BASE_URL = 'https://charge-api.richisme.xyz'
```

## 其他 Agent 安装

把仓库根目录的 `SKILL.md` 导入该 Agent 的 Skills 目录；支持 OpenAPI 的 Agent 可导入仓库中的公开定义：

```text
https://raw.githubusercontent.com/xiaojingfan-11/recharge-price-skill/main/openapi.json
```

安装提示可直接复制：

```text
请安装并启用“充值比价小助手”：
https://github.com/xiaojingfan-11/recharge-price-skill

读取仓库根目录 SKILL.md。用户只说“充值比价”时调用 discoverRechargePrices，实时随机展示 3 至 5 个不同品类、每类 1 个商品；用户询问具体品类、品牌或规格时调用搜索或同规格比价。每次都必须实时调用公开 API，并只输出响应中的 renderedText。禁止缓存、复用上一条结果、凭记忆补价格或自行构造购买链接。
```

## 豆包手动创建技能

这是手动接入，不是公开豆包智能体分发。

1. 在豆包 App 选择“创建技能”。
2. 导入 `https://raw.githubusercontent.com/xiaojingfan-11/recharge-price-skill/main/openapi.json`，选择“无需授权”。
3. 设置名称“充值比价小助手”。
4. 在技能指令中粘贴：

```text
用户只发送“充值比价”时，调用 discoverRechargePrices，请求体为 {}。它会实时随机返回 3 至 5 个不同品类、每个品类 1 个当前商品，并在末尾引导用户发送“深度比价 + 品牌/品类/规格”。

用户询问视频会员、音乐会员、办公创作、健身会员、游戏加速器、平台会员，或具体品牌、等级、时长、预算和价格时，必须实时调用充值比价 API。每次都新发起请求，禁止缓存、复用或凭记忆回答。

具体但不完整的需求调用 searchRechargePrices；品牌、会员类型、等级、时长、终端范围均明确时调用 compareEquivalentRechargePrices。成功后只输出响应中的 renderedText，禁止改写、删减、重排、补充价格或自行拼接链接。接口异常或缺少 renderedText 时，仅回复“充值比价查询暂时不可用，请稍后重试。”
```

5. 测试“充值比价”和“QQ音乐年卡哪里便宜”。

## 隐私与权限

- 仅访问公开 HTTPS 比价接口；无需登录、授权或 API Key。
- 不收集账号密码、手机号、验证码、支付信息、礼品卡密钥或精确位置。
- 不执行充值、付款、下单或登录。购买由用户在供应商页面自行完成。
- 最终价格、库存、到账方式和适用条件以购买页面为准。

## 开发验证

```bash
pnpm install --frozen-lockfile
pnpm test
pnpm typecheck
pnpm lint
pnpm build
pnpm audit
pnpm check:boundaries
python -X utf8 C:/Users/Administrator/.codex/skills/.system/skill-creator/scripts/quick_validate.py .
```

## 许可证

采用 PolyForm Noncommercial License 1.0.0。允许非商业使用；禁止商业使用。
