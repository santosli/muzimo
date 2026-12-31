// A long tool page becomes a few short ones. The controls keep their ids
// and their place in the document. Only the visible part changes, so
// nothing that listens to them has to know.
const chosen = new Map();
export function splitPanel(id, groups) {
  const panel = document.getElementById(id);
  const bar = document.createElement('div');
  bar.className = 'partbar';
  bar.setAttribute('role', 'group');
  bar.setAttribute('aria-label', '分类');
  // Look everything up first: a member may sit inside an earlier one.
  const found = groups.map(([, , members]) =>
    members.map((item) => document.getElementById(item) ?? panel.querySelector(item)).filter(Boolean)
  );
  const parts = groups.map(([key, label], i) => {
    const part = document.createElement('div');
    part.className = 'part';
    part.dataset.part = id + '-' + key;
    part.setAttribute('role', 'group');
    part.setAttribute('aria-label', label);
    part.append(...found[i]);
    const tab = document.createElement('button');
    tab.type = 'button';
    tab.textContent = label;
    tab.dataset.showPart = part.dataset.part;
    tab.onclick = () => showPart(id, key);
    bar.append(tab);
    return part;
  });
  // Rules only separated sections that no longer share a page.
  for (const rule of panel.querySelectorAll(':scope > hr')) rule.remove();
  panel.prepend(bar, ...parts);
  chosen.set(id, null);
  showPart(id, groups[0][0]);
}
export function showPart(id, key) {
  if (!chosen.has(id) || chosen.get(id) === key) return;
  chosen.set(id, key);
  const panel = document.getElementById(id);
  for (const part of panel.querySelectorAll(':scope > .part')) part.hidden = part.dataset.part !== id + '-' + key;
  for (const tab of panel.querySelectorAll(':scope > .partbar > button'))
    tab.setAttribute('aria-pressed', String(tab.dataset.showPart === id + '-' + key));
  const scroll = document.getElementById('scroll');
  if (!panel.hidden) scroll.scrollTop = 0;
}
