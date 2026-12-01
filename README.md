# Steam Profile

自动统计 Steam 游戏数量、成就进度和常玩类型。GitHub Actions 每 6 小时抓一次数据，GitHub Pages 展示。

## 设置（只需一次）
1. 仓库 Settings → Secrets and variables → Actions → New repository secret，添加：
   - `STEAM_API_KEY`
   - `STEAM_ID`
2. Settings → Pages → Source 选 `Deploy from a branch`，Branch 选 `main` / `(root)`。
3. Actions 页面 → Update Steam data → Run workflow，手动跑第一次。
4. 网址：https://xiake0526.github.io/Steam-Profile/

Steam 隐私设置里的「游戏详情」必须是公开。游戏类型每次只补一部分，多跑几次会补齐。
