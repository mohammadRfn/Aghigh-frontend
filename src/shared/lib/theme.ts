export function changeTheme() {
  const values = ['system', 'light', 'dark'];
  const next =
    values[(values.indexOf(localStorage.getItem('aghigh.theme') ?? 'system') + 1) % 3] ?? 'system';
  localStorage.setItem('aghigh.theme', next);
  document.documentElement.dataset.theme = next;
}
