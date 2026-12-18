const grid = document.getElementById("clan-grid");
const searchInput = document.getElementById("search");
const gameFilter = document.getElementById("game-filter");
const createModal = document.getElementById("create-modal");
const detailModal = document.getElementById("detail-modal");
const createForm = document.getElementById("create-form");
const toast = document.getElementById("toast");
let clansCache = [];
let searchTimer;

function escapeText(value) {
  return String(value ?? "").replace(/[&<>"']/g, ch => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[ch]));
}
function initials(name) {
  return String(name || "C").trim().split(/\s+/).slice(0, 2).map(s => s[0]).join("").toUpperCase();
}
function showToast(message) {
  toast.textContent = message;
  toast.classList.add("show");
  setTimeout(() => toast.classList.remove("show"), 2800);
}
function openModal(modal) { modal.hidden = false; document.body.style.overflow = "hidden"; }
function closeModal(modal) { modal.hidden = true; document.body.style.overflow = ""; }

document.getElementById("open-create").addEventListener("click", () => openModal(createModal));
document.getElementById("hero-create").addEventListener("click", () => openModal(createModal));
document.getElementById("close-create").addEventListener("click", () => closeModal(createModal));
document.getElementById("close-detail").addEventListener("click", () => closeModal(detailModal));
[createModal, detailModal].forEach(modal => modal.addEventListener("click", e => {
  if (e.target === modal) closeModal(modal);
}));
document.addEventListener("keydown", e => {
  if (e.key === "Escape") { closeModal(createModal); closeModal(detailModal); }
});

function clanCard(clan) {
  const card = document.createElement("article");
  card.className = "clan-card";
  card.tabIndex = 0;
  card.setAttribute("role", "button");
  card.setAttribute("aria-label", `View ${clan.name}`);
  const accent = /^#[0-9a-f]{6}$/i.test(clan.accent) ? clan.accent : "#2684ff";
  card.innerHTML = `
    <div class="card-top">
      <div class="clan-avatar" style="background:linear-gradient(145deg,${accent},#102849)">${escapeText(initials(clan.name))}</div>
      <div class="clan-heading"><h3>${escapeText(clan.name)}</h3><p>LED BY ${escapeText(clan.owner_name)}</p></div>
      <span class="tag-pill">[${escapeText(clan.tag)}]</span>
    </div>
    <span class="game-pill">${escapeText(clan.game)}</span>
    <p class="clan-desc">${escapeText(clan.description)}</p>
    <div class="card-bottom"><span>◈ Community listing</span><strong>VIEW CLAN ↗</strong></div>`;
  card.addEventListener("click", () => showClan(clan.id));
  card.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); showClan(clan.id); } });
  return card;
}

async function loadClans() {
  const search = searchInput.value.trim();
  const game = gameFilter.value;
  grid.innerHTML = '<div class="empty-state">Loading clans<span class="loader"></span></div>';
  try {
    const params = new URLSearchParams();
    if (search) params.set("search", search);
    if (game) params.set("game", game);
    const response = await fetch(`/api/clans?${params}`);
    if (!response.ok) throw new Error("Could not load clans");
    const data = await response.json();
    clansCache = data.clans;
    document.getElementById("clan-total").textContent = data.total.toLocaleString();
    document.getElementById("result-count").textContent = `${data.clans.length} clan${data.clans.length === 1 ? "" : "s"} found`;
    grid.innerHTML = "";
    if (!data.clans.length) {
      grid.innerHTML = '<div class="empty-state">No clans found yet. Be the first to create one!</div>';
    } else {
      data.clans.forEach(clan => grid.appendChild(clanCard(clan)));
    }
    refreshGameOptions();
  } catch (error) {
    grid.innerHTML = '<div class="empty-state">Could not connect to ClanSpace. Refresh the page and try again.</div>';
    document.getElementById("result-count").textContent = "Connection error";
  }
}

function refreshGameOptions() {
  const selected = gameFilter.value;
  const games = [...new Set(clansCache.map(c => c.game))].sort((a,b) => a.localeCompare(b));
  gameFilter.innerHTML = '<option value="">All Roblox games</option>';
  games.forEach(game => {
    const option = document.createElement("option");
    option.value = game;
    option.textContent = game;
    gameFilter.appendChild(option);
  });
  if (games.includes(selected)) gameFilter.value = selected;
}

async function showClan(id) {
  try {
    const response = await fetch(`/api/clans/${id}`);
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Clan not found");
    const c = data.clan;
    const accent = /^#[0-9a-f]{6}$/i.test(c.accent) ? c.accent : "#2684ff";
    const links = [];
    if (c.roblox_url) links.push(`<a class="button button-primary" href="${escapeText(c.roblox_url)}" target="_blank" rel="noopener noreferrer">Roblox group ↗</a>`);
    if (c.discord_url) links.push(`<a class="button button-ghost" href="${escapeText(c.discord_url)}" target="_blank" rel="noopener noreferrer">Discord ↗</a>`);
    document.getElementById("detail-content").innerHTML = `
      <div class="eyebrow">CLAN PROFILE</div>
      <div class="detail-top"><div class="clan-avatar" style="background:linear-gradient(145deg,${accent},#102849)">${escapeText(initials(c.name))}</div><div><h2 id="detail-title">${escapeText(c.name)}</h2><div class="detail-tag">[${escapeText(c.tag)}]</div></div></div>
      <span class="game-pill">${escapeText(c.game)}</span>
      <p class="detail-description">${escapeText(c.description)}</p>
      <div class="detail-meta"><div class="meta-box"><span>Clan owner</span><strong>${escapeText(c.owner_name)}</strong></div><div class="meta-box"><span>Created</span><strong>${new Date(c.created_at).toLocaleDateString()}</strong></div></div>
      <div class="detail-links">${links.length ? links.join("") : '<span class="form-note">This clan has not added any external links yet.</span>'}</div>`;
    openModal(detailModal);
  } catch (error) {
    showToast(error.message);
  }
}

searchInput.addEventListener("input", () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(loadClans, 250);
});
gameFilter.addEventListener("change", loadClans);

createForm.addEventListener("submit", async event => {
  event.preventDefault();
  const button = document.getElementById("submit-clan");
  const errorBox = document.getElementById("form-error");
  errorBox.textContent = "";
  button.disabled = true;
  button.textContent = "Publishing...";
  const formData = new FormData(createForm);
  const payload = Object.fromEntries(formData.entries());
  try {
    const response = await fetch("/api/clans", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Could not publish clan.");
    closeModal(createModal);
    createForm.reset();
    createForm.elements.accent.value = "#2684ff";
    searchInput.value = "";
    gameFilter.value = "";
    await loadClans();
    showToast(`${data.clan.name} is now on ClanSpace!`);
    showClan(data.clan.id);
  } catch (error) {
    errorBox.textContent = error.message;
  } finally {
    button.disabled = false;
    button.innerHTML = 'Publish clan <span>↗</span>';
  }
});

loadClans();
