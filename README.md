# Somno 自签源

把各个 iOS app 的未签名安装包汇总成一个软件源，签名 app 里添加一次就能看到全部 app 并收到更新。

## 订阅地址

```
https://raw.githubusercontent.com/Somno-25/ios-source/main/source.json
```

在签名 app 里「添加软件源」并粘贴上面的地址。安装包来自各 app 仓库的 Releases，都是未签名的 IPA，需要用 Apple ID 自签。

## 收录了哪些 app

在 `apps.json` 里配置，每项包括：仓库、显示名称、包名、一句话介绍、图标在仓库里的路径、保留几个历史版本。

当前收录：

| App | 仓库 | 说明 |
| --- | --- | --- |
| 烘豆 | `Somno-25/eroast-source`（只放安装包的公开仓库） | E-Meter 烘豆机伴侣（只读） |
| 豆卡 | `Somno-25/beancard-native` | 咖啡豆管理与热敏豆卡 |
| Brew Guide | `Somno-25/brew-guide` | 冲煮辅助与品鉴记录 |

## 怎么更新

- 每天自动刷新一次；修改 `apps.json` 或手动触发也会刷新。
- 刷新时读取每个仓库最新的 Releases，生成 `source.json`、`index.html` 和 `icons/`，有变化就提交到 `main`。
- 发布新版本后一般第二天出现在软件源里；想马上出现，在本仓库的 Actions 里手动运行一次 `update-source`。

## 收录私有仓库

签名 app 读取软件源和下载安装包时不需要登录，所以**被收录的仓库需要是公开的**，否则安装包链接打不开。

如果某个 app 仓库是私有的：

1. 在 GitHub 里创建一个只对该仓库有读取权限的 fine-grained personal access token。
2. 在本仓库的 Settings → Secrets and variables → Actions 里添加 `SOURCE_PAT`。
3. 这样刷新时能读到它的版本信息；但安装包链接仍然需要仓库公开才能下载。

读不到的仓库会列在首页的「暂未收录」里，不影响其他 app。

## 新增一个 app

1. 用 GitHub Actions 发布未签名 IPA 到 Releases（可以参考 `eroast-ios` 的 `.github/workflows/build.yml`）。
2. 在 `apps.json` 的 `apps` 里加一项。
3. 推送后自动刷新，或者在 Actions 里手动运行。

## 软件源格式

与 AltStore / 全能签通用的 `source.json` 格式一致（`apps` → `versions`），每个版本带 `version`、`buildVersion`、`date`、`downloadURL`、`size`。
