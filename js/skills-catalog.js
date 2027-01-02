'use strict';

(async function() {
  const raw = 'https://raw.githubusercontent.com/aster-xu-lab/skills/main/';
  const repository = 'https://github.com/aster-xu-lab/skills';
  const grid = document.querySelector('[data-skill-grid]');
  const status = document.querySelector('[data-skill-status]');
  const template = document.querySelector('[data-skill-card]');

  async function request(file) {
    const response = await fetch(raw + file, {
      cache: 'no-cache',
      credentials: 'omit',
      signal: AbortSignal.timeout(8000)
    });
    if (!response.ok) throw new Error('GitHub request failed');
    return response;
  }

  function readMetadata(readme) {
    const rows = new Map();
    const tableRow = /^\|\s*\[([a-z0-9-]+)\]\(skills\/\1\/SKILL\.md\)\s*\|\s*(.+?)\s*\|\s*(.+?)\s*\|\s*$/;
    for (const line of readme.split(/\r?\n/)) {
      const match = line.match(tableRow);
      if (!match) continue;
      const [, name, summary, environment] = match;
      rows.set(name, {
        summary: summary.replaceAll('`', ''),
        environment: environment.replaceAll('`', '')
      });
    }

    // The README states the repository-wide license and any exceptions.
    const policy = readme.split(/^## 许可证\s*$/m)[1]?.split(/^## /m)[0] || '';
    const mit = policy.match(/^(?:除 (.+?) 外，)?本仓库(?:[^\n]*?Skill\s*均)?以\s*\[MIT(?:\s*许可)?\]\(LICENSE(?:-MIT)?\)\s*发布。?/m);
    if (mit) {
      const exceptions = new Set(Array.from((mit[1] || '').matchAll(/`([a-z0-9-]+)`/g), match => match[1]));
      for (const [name, metadata] of rows) {
        if (!exceptions.has(name)) metadata.license = 'mit';
        else if (policy.includes('`' + name + '` 尚未指定开放源代码许可证') ||
                 policy.includes('`' + name + '` 尚未指定开源许可证')) metadata.license = 'none';
      }
    }
    return rows;
  }

  function renderCard(name, version, metadata, index) {
    const card = template.content.cloneNode(true);
    card.querySelector('.ax-skill-card__index').textContent = String(index + 1).padStart(2, '0');
    card.querySelector('.ax-skill-card__name').textContent = name;

    const chip = card.querySelector('.ax-license-chip');
    chip.classList.add(metadata?.license === 'mit' ? 'ax-license-chip--mit' : 'ax-license-chip--none');
    chip.textContent = { mit: 'MIT', none: '许可未指定' }[metadata?.license] || '许可见仓库';

    if (metadata) {
      const summary = card.querySelector('.ax-skill-card__summary');
      summary.textContent = metadata.summary;
      summary.hidden = false;
    }

    const facts = card.querySelector('.ax-skill-card__facts');
    for (const [selector, value] of [
      ['[data-skill-version]', version],
      ['[data-skill-env]', metadata?.environment]
    ]) {
      if (typeof value !== 'string' || !value) continue;
      const fact = card.querySelector(selector);
      fact.querySelector('dd').textContent = value;
      fact.hidden = false;
      facts.hidden = false;
    }

    const link = card.querySelector('.ax-skill-card__repo');
    link.href = repository + '/blob/main/skills/' + encodeURIComponent(name) + '/SKILL.md';
    link.setAttribute('aria-label', '在 GitHub 查看 ' + name + ' 的 SKILL.md');
    return card;
  }

  function renderLicenseSummary(container, mitCount, unspecifiedCount, unknownCount) {
    const totalCount = mitCount + unspecifiedCount + unknownCount;
    if (totalCount === 0) {
      container.hidden = true;
      return;
    }
    if (mitCount === totalCount) {
      container.textContent = '全部 MIT 许可';
      container.hidden = false;
      return;
    }
    const parts = [
      [mitCount, ' 个 MIT'],
      [unspecifiedCount, ' 个未指定许可'],
      [unknownCount, ' 个许可见仓库']
    ].filter(([count]) => count > 0);
    const fragment = document.createDocumentFragment();
    parts.forEach(([count, label], index) => {
      if (index > 0) fragment.append(' · ');
      const num = document.createElement('span');
      num.className = 'ax-mono';
      num.textContent = count;
      fragment.append(num, label);
    });
    container.replaceChildren(fragment);
    container.hidden = false;
  }

  status.textContent = '正在读取 GitHub 上的 Skills 清单…';
  grid.setAttribute('aria-busy', 'true');
  try {
    const [manifestResult, readmeResult] = await Promise.allSettled([
      request('distribution-manifest.json').then(response => response.json()),
      request('README.md').then(response => response.text())
    ]);
    const manifest = manifestResult.value;
    if (!Array.isArray(manifest?.assets)) throw new Error('Invalid Skills manifest');
    const names = new Set(manifest.assets.flatMap(asset => {
      const match = typeof asset === 'string' && asset.match(/^skill:([a-z0-9]+(?:-[a-z0-9]+)*)$/);
      return match ? [match[1]] : [];
    }));

    const metadata = readMetadata(readmeResult.value || '');
    const order = [...new Set([...metadata.keys(), ...names])].filter(name => names.has(name));
    const cards = document.createDocumentFragment();
    const entries = [];
    let mitCount = 0;
    let unspecifiedCount = 0;
    order.forEach((name, index) => {
      const asset = metadata.get(name);
      const license = asset?.license || 'other';
      if (license === 'mit') mitCount++;
      if (license === 'none') unspecifiedCount++;
      const frag = renderCard(name, manifest.versions?.['skill:' + name], asset, index);
      const el = frag.firstElementChild;
      if (el) {
        entries.push({
          el,
          license,
          searchText: [name, asset?.summary || '', asset?.environment || ''].join(' ').toLowerCase()
        });
      }
      cards.append(frag);
    });
    grid.replaceChildren(cards);

    const filterInput = document.querySelector('[data-skill-filter]');
    const matchCountEl = document.querySelector('[data-skill-match-count]');

    function applyFilter() {
      const q = (filterInput?.value || '').trim().toLowerCase();
      let shown = 0;
      for (const entry of entries) {
        const visible = !q || entry.searchText.includes(q);
        entry.el.hidden = !visible;
        if (visible) shown++;
      }
      if (matchCountEl) {
        matchCountEl.textContent = q ? '显示 ' + shown + ' / ' + entries.length : '';
      }
      if (entries.length > 0 && shown === 0) {
        status.classList.remove('sr-only');
        status.textContent = '没有匹配的 Skill。';
      } else if (entries.length > 0) {
        status.classList.add('sr-only');
        status.textContent = '已加载 ' + order.length + ' 个 Skill。';
      }
    }

    if (filterInput) {
      filterInput.addEventListener('input', applyFilter);
    }

    const total = document.querySelector('[data-skill-total]');
    total.querySelector('[data-skill-count]').textContent = order.length;
    total.hidden = false;
    const licenses = document.querySelector('[data-skill-licenses]');
    const unknownCount = order.length - mitCount - unspecifiedCount;
    renderLicenseSummary(licenses, mitCount, unspecifiedCount, unknownCount);
    if (order.length === 0) status.textContent = '仓库当前没有已发布的 Skill。';
    else if (order.some(name => !metadata.has(name))) status.textContent = '部分 Skill 的用途和使用条件可在 GitHub 查看。';
    else {
      status.classList.add('sr-only');
      status.textContent = '已加载 ' + order.length + ' 个 Skill。';
    }
  } catch {
    status.textContent = '暂时无法读取 Skills 清单，可通过页头的仓库链接查看。';
  } finally {
    grid.removeAttribute('aria-busy');
  }
})();
