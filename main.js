async function api(path, opts = {}) {
  const res = await fetch(path, { credentials: 'include', ...opts });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

async function hydrateNav() {
  const area = document.getElementById('authArea');
  if (!area) return;
  const { ok, data } = await api('/api/wallet');
  if (ok && data.wallet) {
    area.innerHTML = `
      <span style="color:var(--cyan);font-weight:bold;margin-right:12px">${data.wallet.available_stars} Stars</span>
      <a href="dashboard.html" class="btn btn-outline">Dashboard</a>
      <a href="admin.html" class="btn btn-outline" style="margin-left:8px; border-color: var(--pink); color: var(--pink);">Admin</a>
    `;
  } else {
    area.innerHTML = `
      <a href="login.html" class="btn btn-outline">Sign In</a>
      <a href="register.html" class="btn btn-primary" style="margin-left:8px">Register</a>
    `;
  }
}

function toggleSupport() {
  document.getElementById('supportMenu')?.classList.toggle('active');
}

document.addEventListener('DOMContentLoaded', hydrateNav);
