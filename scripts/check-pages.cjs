'use strict';

// Check the repository setting before invoking configure-pages. A normal
// GITHUB_TOKEN can deploy an enabled site, but cannot enable Pages for a repo.
async function checkPages({ github, context, core }) {
  const { owner, repo } = context.repo;
  const settingsUrl = `${context.serverUrl || 'https://github.com'}/${owner}/${repo}/settings/pages`;

  async function skipDeployment(reason) {
    core.setOutput('ready', 'false');
    core.warning(`${reason} 网站已构建，但尚未发布。请打开 ${settingsUrl}，将 Source 设为 GitHub Actions，然后从默认分支重新运行工作流。`);
    await core.summary.addRaw([
      '## 构建成功，GitHub Pages 尚未部署',
      '',
      reason,
      '',
      '**本次构建尚未发布。** 请完成以下设置后重新部署：',
      '',
      `1. 打开仓库的 [Settings → Pages](${settingsUrl})，在 **Build and deployment → Source** 选择 **GitHub Actions**。`,
      '2. 打开 **Actions → Build and deploy Moye Reader → Run workflow**，选择仓库默认分支后运行。',
      '',
      '本次构建产物仍可在运行详情的 **Artifacts → moye-website** 下载。',
      '',
      '如果 Pages 设置不可用，请检查仓库权限、套餐和组织策略；免费账户通常需要使用公开仓库。',
      ''
    ].join('\n')).write();
    return false;
  }

  let site;
  try {
    const response = await github.rest.repos.getPages({ owner, repo });
    site = response.data;
  } catch (error) {
    if (error.status !== 404) throw error;
    return skipDeployment('GitHub 无法找到此仓库的 Pages 站点（HTTP 404）：可能尚未启用，或当前权限 / 套餐不允许访问。');
  }

  if (site.build_type !== 'workflow') {
    return skipDeployment('GitHub Pages 的发布来源尚未设为 GitHub Actions。');
  }

  core.setOutput('ready', 'true');
  core.info('GitHub Pages is enabled and configured to deploy from GitHub Actions.');
  return true;
}

module.exports = { checkPages };
