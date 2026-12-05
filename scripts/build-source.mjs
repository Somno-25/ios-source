#!/usr/bin/env node
// Builds the self-sign source (source.json in AltStore format) from the latest releases of the app
// repos listed in apps.json, plus icons/ and index.html. Run by .github/workflows/update.yml.
//   GH_TOKEN            token used by `gh` (the workflow passes GITHUB_TOKEN or a PAT)
//   GITHUB_REPOSITORY   owner/name of this repo (GitHub Actions sets it)
//   DRY_RUN=1           print what would be written, write nothing
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dryRun = process.env.DRY_RUN === '1';
const config = JSON.parse(fs.readFileSync(path.join(root, 'apps.json'), 'utf8'));
const slug = process.env.GITHUB_REPOSITORY || 'Somno-25/ios-source';
const base = `https://raw.githubusercontent.com/${slug}/main/`;

function gh(args) {
  return execFileSync('gh', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
}
function get(apiPath) {
  try {
    return { ok: true, data: JSON.parse(gh(['api', apiPath])) };
  } catch (error) {
    return { ok: false, error: String(error.stderr || error.message).trim().split('\n')[0] };
  }
}
function parseVersion(release) {
  const match = (release.tag_name || '').match(/(\d+)\.(\d+)\.(\d+)(?:\.(\d+))?$/);
  if (!match) return { version: release.tag_name || release.name || '0.0.0', build: '0' };
  return { version: `${match[1]}.${match[2]}.${match[3]}`, build: match[4] || '0' };
}
const esc = (text) => String(text ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const apps = [];
const unavailable = [];
const iconsDir = path.join(root, 'icons');
if (!dryRun) fs.mkdirSync(iconsDir, { recursive: true });

for (const app of config.apps) {
  const releases = get(`repos/${app.repo}/releases?per_page=30`);
  if (!releases.ok) {
    unavailable.push({ ...app, reason: `读取不到仓库（${releases.error}）` });
    continue;
  }
  const withIpa = releases.data.filter((r) => !r.draft && (r.assets || []).some((a) => a.name.toLowerCase().endsWith('.ipa')));
  if (withIpa.length === 0) {
    unavailable.push({ ...app, reason: '没有带安装包的 Release' });
    continue;
  }

  let hasIcon = false;
  try {
    const icon = gh(['api', `repos/${app.repo}/contents/${app.icon}`, '--jq', '.content']);
    if (!dryRun) fs.writeFileSync(path.join(iconsDir, `${app.id}.png`), Buffer.from(icon.replace(/\s+/g, ''), 'base64'));
    hasIcon = true;
  } catch (error) {
    console.warn(`! ${app.name}: 取不到图标，沿用已有的 icons/${app.id}.png（${String(error.stderr || error.message).split('\n')[0]}）`);
    hasIcon = fs.existsSync(path.join(iconsDir, `${app.id}.png`));
  }

  const versions = withIpa.slice(0, app.keep).map((release) => {
    const asset = release.assets.find((a) => a.name.toLowerCase().endsWith('.ipa'));
    const parsed = parseVersion(release);
    const description = (release.body || '').split('\n').map((l) => l.trim()).find((l) => l && !l.startsWith('**') && !l.startsWith('-')) || release.name;
    return {
      version: parsed.version,
      buildVersion: parsed.build,
      date: release.published_at,
      localizedDescription: description,
      downloadURL: asset.browser_download_url,
      size: asset.size,
    };
  });
  const latest = versions[0];
  apps.push({
    id: app.id,
    repo: app.repo,
    name: app.name,
    bundleIdentifier: app.bundleIdentifier,
    developerName: app.developerName,
    subtitle: app.subtitle,
    localizedDescription: app.localizedDescription,
    iconURL: hasIcon ? `${base}icons/${app.id}.png` : '',
    tintColor: app.tintColor,
    version: latest.version,
    versionDate: latest.date,
    versionDescription: latest.localizedDescription,
    downloadURL: latest.downloadURL,
    size: latest.size,
    versions,
  });
}

const source = {
  name: config.name,
  identifier: config.identifier,
  sourceURL: `${base}source.json`,
  iconURL: apps[0]?.iconURL || '',
  apps: apps.map(({ id, repo, ...entry }) => entry),
  news: [],
};

function write(file, content) {
  if (dryRun) return;
  fs.writeFileSync(path.join(root, file), content);
}
write('source.json', JSON.stringify(source, null, 2) + '\n');

const cards = apps.map((app) => `      <a class="app" href="${esc(app.downloadURL)}">
        <img src="icons/${esc(app.id)}.png" alt="" width="64" height="64">
        <div class="meta">
          <div class="name">${esc(app.name)} <span class="ver">v${esc(app.version)} (${esc(app.versions[0].buildVersion)})</span></div>
          <div class="sub">${esc(app.subtitle)}</div>
          <div class="desc">${esc(app.localizedDescription)}</div>
        </div>
      </a>`).join('\n');
const older = apps.flatMap((app) => app.versions.slice(1).map((v) =>
  `      <li><a href="${esc(v.downloadURL)}">${esc(app.name)} v${esc(v.version)} (${esc(v.buildVersion)})</a></li>`)).join('\n');
const missing = unavailable.map((app) => `      <li>${esc(app.name)}：<span class="note">${esc(app.reason)}</span></li>`).join('\n');
write('index.html', `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(config.name)}</title>
<style>
  body { margin: 0; padding: 32px 20px 48px; background: #fafafa; color: #171717; font: 15px/1.6 -apple-system, "PingFang SC", sans-serif; }
  main { max-width: 560px; margin: 0 auto; }
  h1 { font-size: 26px; margin: 0 0 6px; }
  p.note, span.note { color: #8f8f8f; font-size: 13px; }
  code { display: block; margin: 12px 0 24px; padding: 12px 14px; background: #f2f2f2; border-radius: 8px; font-size: 13px; word-break: break-all; }
  a.app { display: flex; gap: 16px; align-items: center; padding: 14px 0; border-top: 0.5px solid rgba(0,0,0,.08); color: inherit; text-decoration: none; }
  a.app img { border-radius: 12px; }
  .name { font-weight: 600; }
  .ver { color: #8f8f8f; font-weight: 400; font-size: 13px; }
  .sub { color: #6b6b6b; font-size: 13px; }
  .desc { color: #8f8f8f; font-size: 13px; }
  h2 { font-size: 13px; color: #8f8f8f; font-weight: 500; margin: 28px 0 8px; }
  ul { margin: 0; padding-left: 20px; font-size: 13px; }
  li { margin: 4px 0; }
</style>
</head>
<body>
<main>
  <h1>${esc(config.name)}</h1>
  <p class="note">在签名 app 里「添加软件源」，粘贴下面的地址。</p>
  <code id="source-url">${esc(source.sourceURL)}</code>
  <section>
${cards || '      <p class="note">还没有可用的 app。</p>'}
  </section>
${older ? `  <h2>历史版本</h2>\n  <ul>\n${older}\n  </ul>` : ''}
${missing ? `  <h2>暂未收录</h2>\n  <ul>\n${missing}\n  </ul>` : ''}
</main>
</body>
</html>
`);

console.log(dryRun ? '（试运行，没有写入文件）' : `已写入 source.json、index.html、icons/（共 ${apps.length} 个 app）`);
for (const app of apps) {
  console.log(`  ${app.name} v${app.version} (${app.versions[0].buildVersion}) · ${app.versions.length} 个版本 · ${app.repo}`);
}
for (const app of unavailable) {
  console.log(`  ! ${app.name}：${app.reason} · ${app.repo}`);
}
