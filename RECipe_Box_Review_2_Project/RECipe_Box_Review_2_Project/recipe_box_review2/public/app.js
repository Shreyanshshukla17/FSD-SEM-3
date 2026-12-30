const $ = id => document.getElementById(id);
let showingFavorites = false, showingSaved = false, recipes = [], communityRecipes = [], countries = [], currentUser = null, selectedContinent = "";
let profileUser = null, profileTab = "recipes", communityDetailId = null, discoverRecipe = null;
const emojis = { Vegetarian: "🥗", Breakfast: "🥞", "Main Course": "🍝", Dessert: "🍰", Soup: "🍲", Other: "🍲" };

async function api(url, options = {}) {
  const headers = { ...(options.body ? { "Content-Type": "application/json" } : {}), ...options.headers };
  const response = await fetch(url, { credentials: "same-origin", ...options, headers });
  const data = response.status === 204 ? {} : await response.json();
  if (!response.ok) throw new Error(data.error || "Something went wrong.");
  return data;
}
function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]));
}
function imageUrl(value) {
  const url = String(value || "");
  return /^(https?:\/\/|\/uploads\/)[^\s"'<>]+$/i.test(url) ? url : "";
}
function flag(country) { return countries.find(item => item.country === country)?.flag || "🌍"; }
function avatar(image, name) {
  const url = imageUrl(image);
  return `<span class="avatar">${url ? `<img src="${esc(url)}" alt="">` : esc((name || "?").slice(0, 1).toUpperCase())}</span>`;
}
function listLines(value) { return value.split("\n").map(item => item.trim()).filter(Boolean); }

async function loadPersonalRecipes() {
  const params = new URLSearchParams();
  const q = $("searchInput").value, category = $("categoryFilter").value;
  if (q) params.set("q", q);
  if (category !== "All") params.set("category", category);
  if (showingFavorites) params.set("favorite", "true");
  recipes = await api("/api/recipes?" + params);
  renderPersonalRecipes();
}
function renderPersonalRecipes() {
  $("recipeGrid").innerHTML = recipes.map(recipe => `<article class="recipe-card">
    <div class="card-art"><span class="category">${esc(recipe.category)}</span><button class="heart" aria-label="Toggle favourite" onclick="toggleFavorite(${recipe.id})">${recipe.is_favorite ? "♥" : "♡"}</button>${imageUrl(recipe.image_url) ? `<img src="${esc(imageUrl(recipe.image_url))}" alt="">` : (emojis[recipe.category] || "🍲")}</div>
    <div class="card-body"><h3>${esc(recipe.title)}</h3><p>${esc(recipe.description || "A recipe worth keeping in your collection.")}</p>
    <div class="meta"><span>◷ ${recipe.prep_time + recipe.cook_time} min</span><span>♧ ${recipe.servings} servings</span></div>
    <div class="card-actions"><button class="text-btn" onclick="showDetails(${recipe.id})">View recipe →</button><button class="text-btn" onclick="editRecipe(${recipe.id})">Edit</button></div></div></article>`).join("");
  $("emptyState").hidden = recipes.length > 0;
  $("recipeCount").textContent = recipes.length;
  $("favoriteCount").textContent = recipes.filter(recipe => recipe.is_favorite).length;
  $("favoritesBtn").classList.toggle("active", showingFavorites);
  $("favoritesBtn").textContent = showingFavorites ? "♥ Favourites" : "♡ Favourites";
}
window.toggleFavorite = async id => {
  try { await api(`/api/recipes/${id}/favorite`, { method: "PATCH" }); await loadPersonalRecipes(); }
  catch (error) { notify(error.message); }
};
window.showDetails = async id => {
  try {
    const recipe = await api(`/api/recipes/${id}`);
    $("detailContent").innerHTML = `<div class="detail"><div class="detail-top"><span class="eyebrow">FROM YOUR RECIPE BOX</span><button class="close" onclick="$('detailDialog').close()">×</button></div><h2>${esc(recipe.title)}</h2><p>${esc(recipe.description)}</p><div class="meta"><span>◷ ${recipe.prep_time} min prep</span><span>♨ ${recipe.cook_time} min cook</span><span>${recipe.servings} servings</span></div><h3>Ingredients</h3><ul>${recipe.ingredients.map(item => `<li>${esc(item)}</li>`).join("")}</ul><h3>Instructions</h3><ol>${recipe.instructions.map(item => `<li>${esc(item)}</li>`).join("")}</ol><div class="detail-buttons"><button class="outline" onclick="editRecipe(${recipe.id});$('detailDialog').close()">Edit recipe</button><button class="danger" onclick="deleteRecipe(${recipe.id})">Delete</button></div></div>`;
    $("detailDialog").showModal();
  } catch (error) { notify(error.message); }
};
window.deleteRecipe = async id => {
  if (!confirm("Delete this recipe permanently?")) return;
  try { await api(`/api/recipes/${id}`, { method: "DELETE" }); $("detailDialog").close(); await loadPersonalRecipes(); }
  catch (error) { notify(error.message); }
};
function clearPersonalForm() {
  $("recipeForm").reset(); $("recipeId").value = "";
  $("servings").value = 2; $("prepTime").value = 10; $("cookTime").value = 15;
  $("formError").textContent = ""; $("modalTitle").textContent = "Add a recipe";
}
$("addBtn").onclick = () => { clearPersonalForm(); $("recipeDialog").showModal(); };
$("closeDialog").onclick = $("cancelBtn").onclick = () => $("recipeDialog").close();
$("favoritesBtn").onclick = async () => { showingFavorites = !showingFavorites; await loadPersonalRecipes(); };
$("searchInput").oninput = () => loadPersonalRecipes().catch(error => notify(error.message));
$("categoryFilter").onchange = () => loadPersonalRecipes().catch(error => notify(error.message));
window.editRecipe = async id => {
  try {
    const recipe = await api(`/api/recipes/${id}`);
    clearPersonalForm(); $("modalTitle").textContent = "Edit recipe"; $("recipeId").value = recipe.id;
    $("title").value = recipe.title; $("description").value = recipe.description; $("category").value = recipe.category;
    $("servings").value = recipe.servings; $("prepTime").value = recipe.prep_time; $("cookTime").value = recipe.cook_time;
    $("ingredients").value = recipe.ingredients.join("\n"); $("instructions").value = recipe.instructions.join("\n");
    $("recipeDialog").showModal();
  } catch (error) { notify(error.message); }
};
$("recipeForm").onsubmit = async event => {
  event.preventDefault(); $("formError").textContent = "";
  const body = {
    title: $("title").value, description: $("description").value, category: $("category").value,
    servings: $("servings").value, prep_time: $("prepTime").value, cook_time: $("cookTime").value,
    ingredients: listLines($("ingredients").value), instructions: listLines($("instructions").value)
  };
  try {
    const id = $("recipeId").value;
    await api(id ? `/api/recipes/${id}` : "/api/recipes", { method: id ? "PUT" : "POST", body: JSON.stringify(body) });
    $("recipeDialog").close(); await loadPersonalRecipes();
  } catch (error) { $("formError").textContent = error.message; }
};

async function loadCountries() {
  countries = await api("/api/community/countries");
  $("countryGrid").innerHTML = countries.map(item => `<button class="country-card" data-country="${esc(item.country)}"><span class="country-flag">${item.flag}</span><span><strong>${esc(item.country)}</strong><small>${esc(item.cuisine)} · ${item.recipe_count} ${item.recipe_count === 1 ? "recipe" : "recipes"}</small></span></button>`).join("");
  $("countryFilter").innerHTML = `<option value="">All countries</option>${countries.map(item => `<option value="${esc(item.country)}">${item.flag} ${esc(item.country)}</option>`).join("")}`;
  $("shareCountry").innerHTML = countries.map(item => `<option value="${esc(item.country)}">${item.flag} ${esc(item.country)}</option>`).join("") + `<option value="Other">Other country</option>`;
  const cuisines = [...new Set(countries.map(item => item.cuisine))];
  $("cuisineFilter").innerHTML = `<option value="">All cuisines</option>${cuisines.map(cuisine => `<option value="${esc(cuisine)}">${esc(cuisine)}</option>`).join("")}`;
  $("countryGrid").querySelectorAll(".country-card").forEach(button => button.onclick = () => {
    $("countryFilter").value = button.dataset.country;
    selectedContinent = "";
    $("clearCountryBtn").hidden = false;
    $("countryGrid").querySelectorAll(".country-card").forEach(card => card.classList.toggle("selected", card === button));
    loadCommunity().catch(error => notify(error.message));
    $("communityGrid").scrollIntoView({ behavior: "smooth", block: "start" });
  });
  renderCuisineChips();
}
function renderCuisineChips() {
  const cuisineCounts = new Map(), continents = new Map();
  for (const country of countries) {
    cuisineCounts.set(country.cuisine, (cuisineCounts.get(country.cuisine) || 0) + country.recipe_count);
    continents.set(country.continent, (continents.get(country.continent) || 0) + country.recipe_count);
  }
  $("cuisineChips").innerHTML = [...cuisineCounts].sort((a, b) => b[1] - a[1]).map(([cuisine]) => `<button class="chip" data-cuisine="${esc(cuisine)}">${esc(cuisine)}</button>`).join("");
  renderContinentChips([...continents]);
  $("cuisineChips").querySelectorAll("[data-cuisine]").forEach(button => button.onclick = () => {
    $("cuisineFilter").value = button.dataset.cuisine; loadCommunity().catch(error => notify(error.message));
  });
}
function renderContinentChips(entries) {
  $("continentChips").innerHTML = entries.sort((a, b) => b[1] - a[1]).map(([continent, count]) => `<button class="chip ${selectedContinent === continent ? "selected" : ""}" data-continent="${esc(continent)}">${esc(continent)} · ${count}</button>`).join("");
  $("continentChips").querySelectorAll("[data-continent]").forEach(button => button.onclick = () => {
    selectedContinent = selectedContinent === button.dataset.continent ? "" : button.dataset.continent;
    $("countryFilter").value = "";
    $("clearCountryBtn").hidden = !selectedContinent;
    $("countryGrid").querySelectorAll(".country-card").forEach(card => card.classList.remove("selected"));
    loadCommunity().catch(error => notify(error.message));
  });
}
function recipeCard(recipe, compact = false) {
  const img = imageUrl(recipe.image_url);
  const contributor = recipe.contributor || {};
  const owner = currentUser && contributor.id === currentUser.id;
  return `<article class="community-card">
    <div class="community-art">${img ? `<img src="${esc(img)}" alt="${esc(recipe.title)}">` : (emojis[recipe.category] || flag(recipe.country))}<span class="category">${flag(recipe.country)} ${esc(recipe.country)}</span></div>
    <div class="community-body"><h3>${esc(recipe.title)}</h3><p>${esc(recipe.description || "A dish shared from a home kitchen.")}</p>
      <div class="contributor">${avatar(contributor.profile_image, contributor.name)}<span><button onclick="viewProfile(${contributor.id})">${esc(contributor.name || "RECipe Box community")}</button><small>${esc(contributor.country || recipe.country)} · ${esc(recipe.cuisine)}</small></span></div>
      <div class="meta"><span>◷ ${recipe.prep_time + recipe.cook_time} min</span><span>♧ ${recipe.servings} servings</span><span>♥ ${recipe.like_count}</span><span>▤ ${recipe.comment_count}</span></div>
      <div class="community-actions"><button class="text-btn" onclick="showCommunityDetails(${recipe.id})">Read recipe →</button>
        <button class="text-btn ${recipe.liked ? "liked" : ""}" onclick="toggleCommunityLike(${recipe.id},${recipe.liked})">${recipe.liked ? "♥" : "♡"} ${recipe.like_count}</button>
        <button class="text-btn ${recipe.saved ? "saved" : ""}" onclick="toggleSaved(${recipe.id},${recipe.saved})">${recipe.saved ? "▣ Saved" : "▢ Save"}</button>
        ${owner && !compact ? `<button class="text-btn" onclick="editCommunityRecipe(${recipe.id})">Edit</button>` : ""}
      </div>
    </div></article>`;
}
async function loadCommunity() {
  const params = new URLSearchParams();
  const q = $("communitySearch").value.trim(), country = $("countryFilter").value;
  if (q) params.set("q", q);
  if (country) params.set("country", country);
  if (selectedContinent) params.set("continent", selectedContinent);
  if ($("cuisineFilter").value) params.set("cuisine", $("cuisineFilter").value);
  params.set("sort", $("sortFilter").value);
  if (showingSaved) params.set("saved", "true");
  communityRecipes = await api(`/api/community/recipes?${params}`);
  $("communityGrid").innerHTML = communityRecipes.map(recipe => recipeCard(recipe)).join("");
  $("communityEmpty").hidden = communityRecipes.length > 0;
  $("communityCount").textContent = communityRecipes.length;
  $("savedBtn").classList.toggle("active", showingSaved);
  $("savedBtn").textContent = showingSaved ? "▣ Saved recipes" : "♡ Saved recipes";
  renderDiscover();
  renderContinentCounts();
  if (currentUser) await loadRecommendations();
}
function renderContinentCounts() {
  const counts = new Map();
  countries.forEach(item => counts.set(item.continent, (counts.get(item.continent) || 0) + item.recipe_count));
  renderContinentChips([...counts]);
}
function renderDiscover() {
  const choices = communityRecipes.length ? communityRecipes : [];
  discoverRecipe = choices[Math.floor(Math.random() * choices.length)] || null;
  $("discoverContent").innerHTML = discoverRecipe
    ? `<div class="discover-recipe"><div><strong>${flag(discoverRecipe.country)} ${esc(discoverRecipe.title)}</strong><p>${esc(discoverRecipe.country)} · ${esc(discoverRecipe.cuisine)}</p></div><button class="text-btn" onclick="showCommunityDetails(${discoverRecipe.id})">Explore →</button></div>`
    : `<p class="muted">A new table of recipes is on its way.</p>`;
}
async function loadRecommendations() {
  try {
    const data = await api("/api/community/recommendations");
    $("recommendationSection").hidden = !data.recipes.length;
    $("recommendationNote").textContent = `Based on ${data.based_on}`;
    $("recommendationGrid").innerHTML = data.recipes.map(recipe => recipeCard(recipe, true)).join("");
  } catch (error) { $("recommendationSection").hidden = true; }
}
window.toggleCommunityLike = async (id, liked) => {
  try {
    await api(`/api/community/recipes/${id}/like`, { method: liked ? "DELETE" : "POST" });
    await loadCommunity();
    if (!$("communityDetailDialog").open) return;
    await showCommunityDetails(id, false);
  } catch (error) { handleAuthError(error); }
};
window.toggleSaved = async (id, saved) => {
  try {
    await api(`/api/community/recipes/${id}/save`, { method: saved ? "DELETE" : "POST" });
    await loadCommunity();
    if ($("communityDetailDialog").open) await showCommunityDetails(id, false);
  } catch (error) { handleAuthError(error); }
};
function handleAuthError(error) {
  if (error.message.includes("sign in")) openAccount("login");
  else notify(error.message);
}
window.showCommunityDetails = async (id, open = true) => {
  communityDetailId = id;
  try {
    const recipe = await api(`/api/community/recipes/${id}`);
    const image = imageUrl(recipe.image_url);
    const ownerButtons = recipe.is_owner ? `<button class="outline" onclick="editCommunityRecipe(${recipe.id})">Edit recipe</button><button class="danger" onclick="deleteCommunityRecipe(${recipe.id})">Delete</button>` : "";
    $("communityDetailContent").innerHTML = `<div class="detail"><div class="detail-top"><span class="eyebrow">${flag(recipe.country)} ${esc(recipe.country)} · ${esc(recipe.cuisine)}</span><button class="close" onclick="$('communityDetailDialog').close()">×</button></div>
      ${image ? `<img class="community-detail-image" src="${esc(image)}" alt="${esc(recipe.title)}">` : ""}
      <h2>${esc(recipe.title)}</h2><p>${esc(recipe.description)}</p>
      <div class="contributor">${avatar(recipe.contributor?.profile_image, recipe.contributor?.name)}<span><button onclick="viewProfile(${recipe.contributor?.id})">${esc(recipe.contributor?.name || "RECipe Box community")}</button><small>${esc(recipe.contributor?.country || recipe.country)}</small></span></div>
      <div class="meta"><span>◷ ${recipe.prep_time} min prep</span><span>♨ ${recipe.cook_time} min cook</span><span>${recipe.servings} servings</span><span>♥ ${recipe.like_count} likes</span><span>▤ ${recipe.comment_count} comments</span></div>
      ${recipe.cultural_background ? `<h3>The story behind it</h3><div class="story">${esc(recipe.cultural_background)}</div>` : ""}
      <h3>Ingredients</h3><ul>${recipe.ingredients.map(item => `<li>${esc(item)}</li>`).join("")}</ul><h3>Instructions</h3><ol>${recipe.instructions.map(item => `<li>${esc(item)}</li>`).join("")}</ol>
      <div class="detail-buttons"><button class="outline" onclick="toggleCommunityLike(${recipe.id},${recipe.liked})">${recipe.liked ? "♥ Liked" : "♡ Like"} · ${recipe.like_count}</button><button class="outline ${recipe.saved ? "saved" : ""}" onclick="toggleSaved(${recipe.id},${recipe.saved})">${recipe.saved ? "▣ Saved" : "▢ Save"}</button>${ownerButtons}</div>
      <h3>Community notes (${recipe.comment_count})</h3><div id="commentsList" class="comment-list">${recipe.comments.map(renderComment).join("") || `<p class="muted">No comments yet. Start the conversation.</p>`}</div>
      <form class="comment-form" onsubmit="postComment(event,${recipe.id})"><label class="muted" for="commentBody">Add a comment</label><textarea id="commentBody" rows="3" maxlength="1000" placeholder="${currentUser ? "Share a thought or cooking tip..." : "Sign in to join the conversation"}" ${currentUser ? "" : "disabled"}></textarea><div class="modal-actions"><button class="primary small" ${currentUser ? "" : "type=button onclick=\"openAccount('login')\""}>${currentUser ? "Post comment" : "Sign in to comment"}</button></div></form>
    </div>`;
    if (open) $("communityDetailDialog").showModal();
  } catch (error) { notify(error.message); }
};
function renderComment(comment) {
  return `<article class="comment"><div class="comment-head">${avatar(comment.user?.profile_image, comment.user?.name)}<strong>${esc(comment.user?.name || "Cook")}</strong><small>${esc(comment.user?.country || "")}</small></div><p>${esc(comment.body)}</p>${comment.is_owner ? `<div class="comment-actions"><button onclick="editComment(${comment.id})">Edit</button><button onclick="deleteComment(${comment.id})">Delete</button></div>` : ""}</article>`;
}
window.postComment = async (event, id) => {
  event.preventDefault();
  const body = $("commentBody").value;
  try { await api(`/api/community/recipes/${id}/comments`, { method: "POST", body: JSON.stringify({ body }) }); await showCommunityDetails(id, false); await loadCommunity(); }
  catch (error) { handleAuthError(error); }
};
window.editComment = async id => {
  const replacement = prompt("Edit your comment:");
  if (replacement === null) return;
  try { await api(`/api/community/comments/${id}`, { method: "PUT", body: JSON.stringify({ body: replacement }) }); await showCommunityDetails(communityDetailId, false); await loadCommunity(); }
  catch (error) { notify(error.message); }
};
window.deleteComment = async id => {
  if (!confirm("Delete this comment?")) return;
  try { await api(`/api/community/comments/${id}`, { method: "DELETE" }); await showCommunityDetails(communityDetailId, false); await loadCommunity(); }
  catch (error) { notify(error.message); }
};
$("savedBtn").onclick = async () => {
  if (!currentUser) { openAccount("login"); return; }
  showingSaved = !showingSaved;
  try { await loadCommunity(); } catch (error) { notify(error.message); }
};
$("clearCountryBtn").onclick = () => {
  $("countryFilter").value = ""; selectedContinent = ""; $("clearCountryBtn").hidden = true;
  $("countryGrid").querySelectorAll(".country-card").forEach(card => card.classList.remove("selected"));
  loadCommunity().catch(error => notify(error.message));
};
$("countryFilter").onchange = () => {
  selectedContinent = "";
  $("clearCountryBtn").hidden = !$("countryFilter").value;
  $("countryGrid").querySelectorAll(".country-card").forEach(card => card.classList.toggle("selected", card.dataset.country === $("countryFilter").value));
  loadCommunity().catch(error => notify(error.message));
};
$("cuisineFilter").onchange = () => loadCommunity().catch(error => notify(error.message));
$("sortFilter").onchange = () => loadCommunity().catch(error => notify(error.message));
let searchTimer;
$("communitySearch").oninput = () => {
  clearTimeout(searchTimer); searchTimer = setTimeout(() => loadCommunity().catch(error => notify(error.message)), 220);
};

function resetShareForm() {
  $("shareForm").reset(); $("communityRecipeId").value = "";
  delete $("shareForm").dataset.image;
  $("shareError").textContent = ""; $("shareModalTitle").textContent = "Share your recipe";
  $("shareServings").value = 4; $("sharePrepTime").value = 15; $("shareCookTime").value = 30;
  $("shareCountry").value = currentUser?.country || countries[0]?.country || "";
  $("shareCuisine").value = countries.find(item => item.country === $("shareCountry").value)?.cuisine || "";
}
async function requireSignIn() {
  if (!currentUser) { openAccount("login"); return false; }
  return true;
}
$("shareBtn").onclick = async () => {
  if (!await requireSignIn()) return;
  resetShareForm(); $("shareDialog").showModal();
};
$("shareCountry").onchange = () => {
  const countryCuisine = countries.find(item => item.country === $("shareCountry").value)?.cuisine;
  if (countryCuisine) $("shareCuisine").value = countryCuisine;
};
document.querySelectorAll('[data-close="shareDialog"]').forEach(button => button.onclick = () => $("shareDialog").close());
async function uploadImage(file) {
  if (!file) return "";
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) throw new Error("Choose a JPG, PNG or WebP image.");
  if (file.size > 2 * 1024 * 1024) throw new Error("Images must be smaller than 2 MB.");
  const dataUrl = await new Promise((resolve, reject) => {
    const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.onerror = () => reject(new Error("Could not read the selected image.")); reader.readAsDataURL(file);
  });
  return (await api("/api/uploads/image", { method: "POST", body: JSON.stringify({ image: dataUrl }) })).url;
}
function sharedRecipeBody(image) {
  return {
    title: $("shareTitle").value, description: $("shareDescription").value, country: $("shareCountry").value,
    cuisine: $("shareCuisine").value, category: $("shareCategory").value, servings: $("shareServings").value,
    prep_time: $("sharePrepTime").value, cook_time: $("shareCookTime").value,
    ingredients: listLines($("shareIngredients").value), instructions: listLines($("shareInstructions").value),
    cultural_background: $("shareStory").value, image_url: image
  };
}
$("shareForm").onsubmit = async event => {
  event.preventDefault(); $("shareError").textContent = "";
  try {
    const id = $("communityRecipeId").value;
    const image = await uploadImage($("shareImage").files[0]);
    const body = sharedRecipeBody(image || $("shareForm").dataset.image || "");
    await api(id ? `/api/community/recipes/${id}` : "/api/community/recipes", { method: id ? "PUT" : "POST", body: JSON.stringify(body) });
    $("shareDialog").close(); await loadCountries(); await loadCommunity();
  } catch (error) { $("shareError").textContent = error.message; }
};
window.editCommunityRecipe = async id => {
  try {
    const recipe = await api(`/api/community/recipes/${id}`);
    if (!recipe.is_owner) throw new Error("You can only edit your own recipes.");
    resetShareForm();
    $("shareModalTitle").textContent = "Edit your recipe"; $("communityRecipeId").value = recipe.id;
    $("shareTitle").value = recipe.title; $("shareDescription").value = recipe.description;
    $("shareCountry").value = recipe.country; $("shareCuisine").value = recipe.cuisine; $("shareCategory").value = recipe.category;
    $("shareServings").value = recipe.servings; $("sharePrepTime").value = recipe.prep_time; $("shareCookTime").value = recipe.cook_time;
    $("shareIngredients").value = recipe.ingredients.join("\n"); $("shareInstructions").value = recipe.instructions.join("\n");
    $("shareStory").value = recipe.cultural_background; $("shareForm").dataset.image = recipe.image_url || "";
    $("communityDetailDialog").close(); $("shareDialog").showModal();
  } catch (error) { notify(error.message); }
};
window.deleteCommunityRecipe = async id => {
  if (!confirm("Delete your community recipe? This also removes its likes, saves and comments.")) return;
  try { await api(`/api/community/recipes/${id}`, { method: "DELETE" }); $("communityDetailDialog").close(); await loadCountries(); await loadCommunity(); }
  catch (error) { notify(error.message); }
};

function openAccount(mode = "login") {
  if (currentUser) { openProfile(currentUser.id); return; }
  renderAccount(mode); $("accountDialog").showModal();
}
function renderAccount(mode) {
  const register = mode === "register";
  const countryOptions = countries.map(item => `<option value="${esc(item.country)}">${item.flag} ${esc(item.country)}</option>`).join("") + `<option value="Other">Other</option>`;
  $("accountContent").innerHTML = `<form id="accountForm" class="auth-form"><div class="modal-head"><div><span class="eyebrow">RECipe BOX COMMUNITY</span><h2>${register ? "Join the table" : "Welcome back"}</h2></div><button type="button" class="close" onclick="$('accountDialog').close()">×</button></div>
    <div class="auth-switch"><button type="button" class="${register ? "outline" : "primary"}" onclick="renderAccount('login')">Sign in</button><button type="button" class="${register ? "primary" : "outline"}" onclick="renderAccount('register')">Create account</button></div>
    ${register ? `<label>Your name<input name="name" required maxlength="80" autocomplete="name"></label>` : ""}
    <label>Email<input name="email" type="email" required maxlength="254" autocomplete="email"></label>
    ${register ? `<label>Username<input name="username" required minlength="3" maxlength="24" pattern="[A-Za-z0-9_]+" autocomplete="username"></label>` : ""}
    <label>Password<input name="password" type="password" required ${register ? 'minlength="10" maxlength="128"' : ""} autocomplete="${register ? "new-password" : "current-password"}"></label>
    ${register ? `<label>Country<select name="country" required>${countryOptions}</select></label>` : ""}
    <p id="accountError" class="error"></p><div class="modal-actions"><button class="primary" type="submit">${register ? "Create account" : "Sign in"}</button></div></form>`;
  $("accountForm").onsubmit = async event => {
    event.preventDefault();
    const body = Object.fromEntries(new FormData(event.currentTarget).entries());
    try {
      const data = await api(register ? "/api/auth/register" : "/api/auth/login", { method: "POST", body: JSON.stringify(body) });
      currentUser = data.user; $("accountDialog").close(); updateAccountButton(); await loadCommunity();
    } catch (error) { $("accountError").textContent = error.message; }
  };
}
function updateAccountButton() {
  $("accountBtn").textContent = currentUser ? `@${currentUser.username}` : "Sign in";
  $("accountBtn").onclick = () => currentUser ? openProfile(currentUser.id) : openAccount("login");
  $("recommendationSection").hidden = !currentUser;
}
window.viewProfile = id => openProfile(id);
async function openProfile(id) {
  try {
    const data = await api(`/api/users/${id}`);
    profileUser = data.user; profileTab = currentUser?.id === profileUser.id ? "recipes" : "recipes";
    renderProfile(data); $("profileDialog").showModal();
  } catch (error) { notify(error.message); }
}
function profileRecipeList(items) {
  if (!items.length) return `<p class="muted">No recipes to show yet.</p>`;
  return `<div class="profile-recipe-list">${items.map(recipe => `<button class="profile-recipe" onclick="showCommunityDetails(${recipe.id});$('profileDialog').close()"><span><strong>${esc(recipe.title)}</strong><small>${flag(recipe.country)} ${esc(recipe.country)} · ${esc(recipe.cuisine)}</small></span><span>→</span></button>`).join("")}</div>`;
}
function renderProfile(data) {
  const own = currentUser?.id === data.user.id;
  const items = profileTab === "saved" ? data.saved_recipes : data.recipes;
  $("profileContent").innerHTML = `<div class="detail"><div class="detail-top"><span class="eyebrow">COOK'S PROFILE</span><button class="close" onclick="$('profileDialog').close()">×</button></div>
    <div class="profile-head">${data.user.profile_image ? `<img class="profile-avatar" src="${esc(imageUrl(data.user.profile_image))}" alt="">` : `<span class="profile-avatar">${esc(data.user.name.slice(0,1).toUpperCase())}</span>`}<div><h2>${esc(data.user.name)}</h2><span class="muted">@${esc(data.user.username)} · ${flag(data.user.country)} ${esc(data.user.country)}</span></div></div>
    <p>${esc(data.user.bio || "A member of the RECipe Box community.")}</p>
    ${own ? `<div class="profile-tabs"><button onclick="openProfileTab('recipes')">My recipes (${data.recipes.length})</button><button onclick="openProfileTab('saved')">Saved (${data.saved_recipes.length})</button></div>` : `<h3>Recipes shared (${data.recipes.length})</h3>`}
    ${own && profileTab === "edit" ? profileForm(data.user) : profileRecipeList(items)}
    ${own ? `<div class="detail-buttons"><button class="outline" onclick="openProfileTab('edit')">Edit profile</button><button class="outline" onclick="logout()">Sign out</button></div>` : ""}
    </div>`;
  if (own && profileTab === "edit") bindProfileForm();
}
function profileForm(user) {
  const options = countries.map(item => `<option value="${esc(item.country)}" ${item.country === user.country ? "selected" : ""}>${item.flag} ${esc(item.country)}</option>`).join("") + `<option value="Other" ${user.country === "Other" ? "selected" : ""}>Other</option>`;
  return `<form id="profileForm" class="profile-form"><label>Name<input name="name" required maxlength="80" value="${esc(user.name)}"></label><label>Country<select name="country">${options}</select></label><label>Introduction<textarea name="bio" maxlength="300" rows="3">${esc(user.bio || "")}</textarea></label><label>Profile picture<input name="picture" type="file" accept="image/png,image/jpeg,image/webp"><small>JPG, PNG or WebP, up to 2 MB.</small></label><p id="profileError" class="error"></p><button class="primary" type="submit">Save profile</button></form>`;
}
window.openProfileTab = async tab => {
  profileTab = tab;
  try { const data = await api(`/api/users/${profileUser.id}`); renderProfile(data); }
  catch (error) { notify(error.message); }
};
function bindProfileForm() {
  $("profileForm").onsubmit = async event => {
    event.preventDefault();
    const form = event.currentTarget;
    try {
      const file = form.elements.picture.files[0];
      const profileImage = file ? await uploadImage(file) : profileUser.profile_image || "";
      const data = await api("/api/profile", { method: "PATCH", body: JSON.stringify({
        name: form.elements.name.value, country: form.elements.country.value, bio: form.elements.bio.value, profile_image: profileImage
      }) });
      currentUser = data.user; profileUser = data.user; profileTab = "recipes"; updateAccountButton();
      await openProfile(currentUser.id);
    } catch (error) { $("profileError").textContent = error.message; }
  };
}
window.logout = async () => {
  try { await api("/api/auth/logout", { method: "POST" }); currentUser = null; showingSaved = false; updateAccountButton(); $("profileDialog").close(); await loadCommunity(); }
  catch (error) { notify(error.message); }
};
function notify(message) { window.alert(message); }

async function initialize() {
  try {
    await loadCountries();
    const auth = await api("/api/auth/me");
    currentUser = auth.user;
    updateAccountButton();
    await Promise.all([loadPersonalRecipes(), loadCommunity()]);
  } catch (error) {
    $("emptyState").hidden = false; $("emptyState").textContent = error.message;
    $("communityEmpty").hidden = false; $("communityEmpty").textContent = error.message;
  }
}
initialize();
