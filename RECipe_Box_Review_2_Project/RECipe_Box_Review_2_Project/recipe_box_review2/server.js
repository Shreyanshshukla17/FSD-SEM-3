require("dotenv").config();
const express = require("express");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");
const { promisify } = require("util");
const Database = require("better-sqlite3");

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const dbFile = process.env.DB_FILE || "./data/recipebox.db";
const absoluteDb = path.resolve(dbFile);
fs.mkdirSync(path.dirname(absoluteDb), { recursive: true });
const db = new Database(absoluteDb);
const scrypt = promisify(crypto.scrypt);
const authSecret = process.env.AUTH_SECRET || crypto.randomBytes(32).toString("hex");
if (process.env.NODE_ENV === "production" && !process.env.AUTH_SECRET) throw new Error("AUTH_SECRET must be configured in production.");
if (!process.env.AUTH_SECRET) console.warn("AUTH_SECRET is unset; active login sessions will expire when the server restarts.");

db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");
db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  username TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT,
  country TEXT NOT NULL DEFAULT '',
  bio TEXT NOT NULL DEFAULT '',
  profile_image TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS recipes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  description TEXT DEFAULT '',
  category TEXT NOT NULL DEFAULT 'Other',
  prep_time INTEGER NOT NULL DEFAULT 0,
  cook_time INTEGER NOT NULL DEFAULT 0,
  servings INTEGER NOT NULL DEFAULT 1,
  ingredients TEXT NOT NULL DEFAULT '[]',
  instructions TEXT NOT NULL DEFAULT '[]',
  image_url TEXT DEFAULT '',
  is_favorite INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
`);

function ensureColumn(table, column, definition) {
  const columns = db.prepare(`PRAGMA table_info(${table})`).all();
  if (!columns.some(item => item.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

ensureColumn("recipes", "country", "TEXT NOT NULL DEFAULT ''");
ensureColumn("recipes", "cuisine", "TEXT NOT NULL DEFAULT ''");
ensureColumn("recipes", "contributor_id", "INTEGER REFERENCES users(id) ON DELETE SET NULL");
ensureColumn("recipes", "cultural_background", "TEXT NOT NULL DEFAULT ''");
ensureColumn("recipes", "is_community", "INTEGER NOT NULL DEFAULT 0");
ensureColumn("recipes", "updated_at", "TEXT NOT NULL DEFAULT ''");
db.exec("UPDATE recipes SET updated_at=created_at WHERE updated_at=''");

if (db.prepare("SELECT COUNT(*) AS n FROM recipes WHERE is_community=0").get().n === 0) {
  const legacyRecipes = [
    ["Paneer Tikka", "Smoky, spicy paneer starter.", "Vegetarian", 15, 20, 2, ["250 g paneer", "1/2 cup curd", "1 tbsp tikka masala", "1 capsicum", "1 onion"], ["Whisk curd with spices.", "Coat paneer and vegetables.", "Skewer and grill until lightly charred."], "", 1],
    ["Masala Oats", "A quick and wholesome breakfast.", "Breakfast", 5, 10, 1, ["1 cup oats", "1 tomato", "1/2 onion", "Mixed vegetables", "Salt and spices"], ["Saute onion and tomato.", "Add vegetables, oats and water.", "Cook until creamy and serve."], "", 0],
    ["Veg Fried Rice", "Simple rice tossed with vegetables.", "Main Course", 15, 12, 2, ["2 cups cooked rice", "1 cup mixed vegetables", "2 tbsp soy sauce", "Garlic", "Spring onion"], ["Heat oil and saute garlic.", "Add vegetables and stir fry.", "Toss in rice and soy sauce; garnish."], "", 0],
    ["Banana Pancakes", "Soft pancakes made with ripe banana.", "Dessert", 5, 10, 2, ["1 ripe banana", "1 cup flour", "3/4 cup milk", "1 tsp baking powder", "1 tbsp sugar"], ["Mash banana and mix wet ingredients.", "Fold in dry ingredients.", "Cook small pancakes on a greased pan."], "", 0]
  ];
  const insertLegacy = db.prepare(`INSERT INTO recipes(title,description,category,prep_time,cook_time,servings,ingredients,instructions,image_url,is_favorite)
    VALUES(?,?,?,?,?,?,?,?,?,?)`);
  const seedLegacy = db.transaction(rows => rows.forEach(row => insertLegacy.run(
    row[0], row[1], row[2], row[3], row[4], row[5], JSON.stringify(row[6]), JSON.stringify(row[7]), row[8], row[9]
  )));
  seedLegacy(legacyRecipes);
}

db.exec(`
CREATE TABLE IF NOT EXISTS likes (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  recipe_id INTEGER NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, recipe_id)
);
CREATE TABLE IF NOT EXISTS saved_recipes (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  recipe_id INTEGER NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, recipe_id)
);
CREATE TABLE IF NOT EXISTS comments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  recipe_id INTEGER NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_recipes_community_created ON recipes(is_community, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_recipes_country_cuisine ON recipes(country, cuisine);
CREATE INDEX IF NOT EXISTS idx_recipes_contributor ON recipes(contributor_id);
CREATE INDEX IF NOT EXISTS idx_likes_recipe ON likes(recipe_id);
CREATE INDEX IF NOT EXISTS idx_saved_user ON saved_recipes(user_id);
CREATE INDEX IF NOT EXISTS idx_comments_recipe_created ON comments(recipe_id, created_at);
`);

const countries = [
  { country: "India", cuisine: "Indian Cuisine", flag: "🇮🇳", continent: "Asia", dishes: ["Chana Masala"] },
  { country: "Italy", cuisine: "Italian Cuisine", flag: "🇮🇹", continent: "Europe", dishes: ["Risotto alla Milanese"] },
  { country: "Japan", cuisine: "Japanese Cuisine", flag: "🇯🇵", continent: "Asia", dishes: ["Okonomiyaki"] },
  { country: "Mexico", cuisine: "Mexican Cuisine", flag: "🇲🇽", continent: "North America", dishes: ["Mole Poblano"] },
  { country: "China", cuisine: "Chinese Cuisine", flag: "🇨🇳", continent: "Asia", dishes: ["Mapo Tofu"] },
  { country: "Thailand", cuisine: "Thai Cuisine", flag: "🇹🇭", continent: "Asia", dishes: ["Pad Thai"] },
  { country: "France", cuisine: "French Cuisine", flag: "🇫🇷", continent: "Europe", dishes: ["Ratatouille"] },
  { country: "Turkey", cuisine: "Turkish Cuisine", flag: "🇹🇷", continent: "Asia", dishes: ["Mercimek Çorbası"] },
  { country: "South Korea", cuisine: "Korean Cuisine", flag: "🇰🇷", continent: "Asia", dishes: ["Bibimbap"] },
  { country: "United States", cuisine: "American Cuisine", flag: "🇺🇸", continent: "North America", dishes: ["Louisiana Gumbo"] }
];

const globalRecipes = [
  { title: "Chana Masala", country: "India", category: "Main Course", description: "Chickpeas simmered in a warmly spiced tomato and onion gravy.", prep: 15, cook: 35, servings: 4, ingredients: ["2 cups cooked chickpeas", "2 onions, finely chopped", "3 tomatoes, chopped", "1 tbsp ginger-garlic paste", "1 tsp cumin seeds", "2 tsp ground coriander", "1 tsp garam masala", "Fresh coriander", "2 tbsp oil"], instructions: ["Warm the oil and toast cumin seeds until fragrant.", "Cook the onions until golden, then stir in ginger-garlic paste and ground spices.", "Add tomatoes and cook until soft and jammy.", "Stir in chickpeas and a cup of water; simmer for 20 minutes.", "Finish with garam masala and fresh coriander. Serve with rice or roti."], story: "A much-loved North Indian home-style curry, chana masala is served at family tables and celebrations alike. Spice blends and garnishes vary from kitchen to kitchen." },
  { title: "Risotto alla Milanese", country: "Italy", category: "Main Course", description: "Creamy northern Italian rice scented with saffron.", prep: 10, cook: 30, servings: 4, ingredients: ["320 g Carnaroli or Arborio rice", "1 small onion, finely diced", "Pinch of saffron threads", "1 litre warm vegetable stock", "100 ml dry white wine", "40 g butter", "50 g grated Parmigiano Reggiano", "2 tbsp olive oil"], instructions: ["Infuse the saffron in a ladle of warm stock.", "Soften the onion in olive oil and half the butter.", "Add rice and toast for two minutes, stirring; pour in the wine.", "Add warm stock a ladle at a time, stirring until absorbed before adding more.", "After about 18 minutes, fold in saffron, remaining butter and Parmesan. Rest briefly before serving."], story: "This golden risotto is associated with Milan in Lombardy. Saffron gives it its signature colour; slow stirring and gradual stock additions create its silky texture." },
  { title: "Okonomiyaki", country: "Japan", category: "Main Course", description: "A savoury Osaka-style cabbage pancake finished with classic toppings.", prep: 20, cook: 15, servings: 2, ingredients: ["250 g finely shredded cabbage", "120 g all-purpose flour", "2 eggs", "120 ml dashi or water", "2 spring onions, sliced", "Okonomiyaki sauce", "Japanese mayonnaise", "Aonori and bonito flakes (optional)", "Oil for the pan"], instructions: ["Whisk flour, eggs and dashi into a thick batter.", "Fold in cabbage and spring onions just until coated.", "Heat a lightly oiled pan and shape half the mixture into a thick round.", "Cook covered for 4–5 minutes per side until golden and cooked through.", "Brush with okonomiyaki sauce and finish with mayonnaise and optional toppings."], story: "Okonomiyaki means roughly 'cooked as you like it'. Osaka's version mixes ingredients into the batter, making it a popular, adaptable comfort food." },
  { title: "Mole Poblano", country: "Mexico", category: "Main Course", description: "A celebratory Puebla sauce layered with chiles, seeds and warm spices.", prep: 35, cook: 60, servings: 6, ingredients: ["3 dried ancho chiles, stemmed and seeded", "2 dried pasilla chiles, stemmed and seeded", "2 tomatoes, roasted", "1 small onion, roasted", "2 tbsp sesame seeds", "30 g almonds", "1 corn tortilla, toasted", "1/2 tsp cinnamon", "30 g dark Mexican chocolate", "3 cups chicken or vegetable stock", "Salt"], instructions: ["Toast the dried chiles briefly in a dry pan, then soak in hot water until soft.", "Toast sesame seeds and almonds; roast the tomatoes and onion until browned.", "Blend chiles, roasted vegetables, nuts, tortilla, cinnamon and a little stock until smooth.", "Simmer the sauce gently, adding stock to loosen, for about 40 minutes.", "Stir in chocolate and salt; serve over roasted vegetables or chicken with rice."], story: "Puebla is renowned for mole poblano, a dish often prepared for weddings and fiestas. Families keep their own balance of chiles, seeds, spices and chocolate." },
  { title: "Mapo Tofu", country: "China", category: "Main Course", description: "Silken tofu in a numbing, savoury Sichuan pepper and chile bean sauce.", prep: 15, cook: 15, servings: 3, ingredients: ["400 g soft tofu, cubed", "100 g minced pork or finely chopped mushrooms", "1 tbsp doubanjiang (fermented chile bean paste)", "1 tsp Sichuan peppercorns, toasted and ground", "2 garlic cloves, minced", "1 tsp grated ginger", "200 ml stock", "1 tsp soy sauce", "1 tsp cornstarch mixed with water", "Spring onions"], instructions: ["Warm a little oil and cook the pork or mushrooms until browned.", "Stir in doubanjiang, garlic and ginger; cook until fragrant.", "Add stock and soy sauce, then gently slide in the tofu cubes.", "Simmer softly for 5 minutes; stir in the cornstarch slurry to thicken.", "Finish with ground Sichuan pepper and sliced spring onions. Serve with steamed rice."], story: "Mapo tofu comes from Chengdu in Sichuan province. Its characteristic 'mala' sensation combines chile heat with the tingling aroma of Sichuan pepper." },
  { title: "Pad Thai", country: "Thailand", category: "Main Course", description: "Rice noodles tossed in a bright, balanced tamarind and lime sauce.", prep: 25, cook: 12, servings: 2, ingredients: ["180 g flat rice noodles", "150 g firm tofu, cubed", "2 eggs", "2 tbsp tamarind paste", "1 tbsp fish sauce or soy sauce", "1 tbsp palm or brown sugar", "1 cup bean sprouts", "2 spring onions, cut into lengths", "2 tbsp crushed roasted peanuts", "Lime wedges", "Neutral oil"], instructions: ["Soak the rice noodles in warm water until pliable, then drain.", "Mix tamarind, fish sauce or soy sauce, and sugar into a tangy sauce.", "Stir-fry tofu in a hot wok until golden; push aside and scramble the eggs.", "Add noodles and sauce; toss until tender and coated.", "Fold in bean sprouts and spring onions. Serve with peanuts and lime."], story: "Pad Thai became a popular national dish in the 20th century. Its signature balance of sour, salty, sweet and spicy flavours is adjusted at the table with lime and chilli." },
  { title: "Ratatouille", country: "France", category: "Vegetarian", description: "A Provençal medley of summer vegetables, olive oil and herbs.", prep: 25, cook: 50, servings: 4, ingredients: ["1 eggplant, cubed", "1 zucchini, cubed", "1 red bell pepper, chopped", "1 onion, sliced", "3 ripe tomatoes, chopped", "2 garlic cloves, minced", "3 tbsp olive oil", "1 tsp herbes de Provence", "Fresh basil", "Salt and black pepper"], instructions: ["Salt the eggplant lightly and set aside for 10 minutes; pat dry.", "Brown eggplant and zucchini separately in olive oil, then set aside.", "Soften onion and pepper; add garlic and tomatoes and simmer until saucy.", "Return the vegetables to the pan with herbs and simmer gently for 25 minutes.", "Season and scatter with fresh basil. Serve warm or at room temperature."], story: "Ratatouille is a rustic vegetable stew from Provence in southern France. Its ingredients celebrate the region's summer harvest and olive-oil cooking." },
  { title: "Mercimek Çorbası", country: "Turkey", category: "Soup", description: "A smooth red lentil soup brightened with lemon and paprika butter.", prep: 10, cook: 35, servings: 4, ingredients: ["1 cup red lentils, rinsed", "1 onion, diced", "1 carrot, diced", "1 tbsp tomato paste", "1 tsp ground cumin", "5 cups vegetable stock", "1 tbsp butter", "1 tsp paprika", "Lemon wedges", "Salt and pepper"], instructions: ["Soften onion and carrot in a pot with a little oil.", "Stir in tomato paste and cumin, then add lentils and stock.", "Bring to a boil, reduce heat and simmer for 25 minutes until lentils are soft.", "Blend until smooth and season to taste.", "Melt butter with paprika and drizzle over each bowl; serve with lemon."], story: "Red lentil soup is a staple across Turkey, served in homes and lokantas. A squeeze of lemon and a paprika-butter drizzle are familiar finishing touches." },
  { title: "Bibimbap", country: "South Korea", category: "Main Course", description: "A colourful rice bowl topped with seasoned vegetables and gochujang.", prep: 30, cook: 20, servings: 2, ingredients: ["2 cups cooked short-grain rice", "1 carrot, cut into matchsticks", "1 zucchini, cut into matchsticks", "150 g spinach", "100 g bean sprouts", "2 eggs", "2 tbsp gochujang", "1 tsp sesame oil", "1 tsp soy sauce", "Toasted sesame seeds"], instructions: ["Season gochujang with sesame oil and a splash of water to make a spoonable sauce.", "Quickly sauté carrot and zucchini separately; blanch and season spinach and sprouts.", "Fry the eggs sunny-side up.", "Divide warm rice between bowls and arrange vegetables in separate sections.", "Top with egg and sesame seeds. Mix with gochujang just before eating."], story: "Bibimbap means 'mixed rice'. The bowl brings together rice, seasonal namul, sauce and often an egg; regional versions use local produce and toppings." },
  { title: "Louisiana Gumbo", country: "United States", category: "Main Course", description: "A deeply flavoured Louisiana stew served over rice.", prep: 25, cook: 75, servings: 6, ingredients: ["1/2 cup flour", "1/2 cup neutral oil", "1 onion, diced", "1 green bell pepper, diced", "2 celery stalks, diced", "3 garlic cloves, minced", "1 litre chicken or vegetable stock", "300 g sliced okra", "1 tsp smoked paprika", "1 bay leaf", "Cooked rice", "Spring onion"], instructions: ["Cook flour and oil over medium-low heat, stirring constantly, until the roux is a deep peanut-butter brown.", "Add onion, pepper and celery; cook until softened, then stir in garlic and paprika.", "Slowly whisk in stock and add bay leaf and okra.", "Simmer gently for 45–60 minutes, stirring occasionally, until rich and thick.", "Season to taste and serve over rice with spring onion."], story: "Gumbo reflects Louisiana's Creole and Cajun foodways, bringing together African, French, Spanish and Indigenous influences. Roux and okra are two of its many traditional thickeners." }
];

const seedContributor = db.prepare(`
  INSERT INTO users(name,email,username,country,bio)
  VALUES(?,?,?,?,?)
  ON CONFLICT(username) DO NOTHING
`);
const getContributor = db.prepare("SELECT id FROM users WHERE username=?");
const insertGlobal = db.prepare(`
  INSERT INTO recipes(title,description,category,prep_time,cook_time,servings,ingredients,instructions,country,cuisine,contributor_id,cultural_background,is_community)
  SELECT ?,?,?,?,?,?,?,?,?,?,?,?,1
  WHERE NOT EXISTS (SELECT 1 FROM recipes WHERE is_community=1 AND title=? AND country=?)
`);
const seedTransaction = db.transaction(() => {
  const contributorNames = {
    India: ["Asha Mehta", "asha_mehta", "A home cook sharing the flavours I grew up with."],
    Italy: ["Luca Bianchi", "luca_bianchi", "Cooking the recipes and traditions of northern Italy."],
    Japan: ["Hana Sato", "hana_sato", "Sharing comforting Japanese home cooking."],
    Mexico: ["Lucía Reyes", "lucia_reyes", "Recipes and stories from Puebla, Mexico."],
    China: ["Wei Chen", "wei_chen", "A love for Sichuan flavours and family recipes."],
    Thailand: ["Nicha Chai", "nicha_chai", "Everyday Thai cooking, bright and balanced."],
    France: ["Camille Durand", "camille_durand", "Seasonal dishes inspired by Provence."],
    Turkey: ["Deniz Yılmaz", "deniz_yilmaz", "Traditional Turkish comfort food from my kitchen."],
    "South Korea": ["Min-ji Park", "minji_park", "Sharing the colours and flavours of Korean food."],
    "United States": ["Jordan Baptiste", "jordan_baptiste", "Louisiana cooking and the stories behind it."]
  };
  for (const dish of globalRecipes) {
    const [name, username, bio] = contributorNames[dish.country];
    seedContributor.run(name, `${username}@community.recipebox.invalid`, username, dish.country, bio);
    const contributorId = getContributor.get(username).id;
    const cuisine = countries.find(item => item.country === dish.country).cuisine;
    insertGlobal.run(dish.title, dish.description, dish.category, dish.prep, dish.cook, dish.servings,
      JSON.stringify(dish.ingredients), JSON.stringify(dish.instructions), dish.country, cuisine, contributorId,
      dish.story, dish.title, dish.country);
  }
});
seedTransaction();

app.use(express.json({ limit: "3mb" }));
app.use(express.static(path.join(__dirname, "public")));

function parseRecipe(row) {
  return {
    ...row,
    ingredients: JSON.parse(row.ingredients),
    instructions: JSON.parse(row.instructions),
    is_favorite: Boolean(row.is_favorite),
    is_community: Boolean(row.is_community)
  };
}
function publicUser(row) {
  return row && {
    id: row.id, name: row.name, username: row.username, country: row.country,
    bio: row.bio, profile_image: row.profile_image, created_at: row.created_at
  };
}
function cookieValue(req, name) {
  const entry = (req.headers.cookie || "").split(";").map(value => value.trim()).find(value => value.startsWith(`${name}=`));
  return entry ? decodeURIComponent(entry.slice(name.length + 1)) : "";
}
function signToken(payload) {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const signature = crypto.createHmac("sha256", authSecret).update(body).digest("base64url");
  return `${body}.${signature}`;
}
function readToken(token) {
  const [body, signature] = token.split(".");
  if (!body || !signature) return null;
  const expected = crypto.createHmac("sha256", authSecret).update(body).digest();
  let actual;
  try { actual = Buffer.from(signature, "base64url"); } catch { return null; }
  if (actual.length !== expected.length || !crypto.timingSafeEqual(actual, expected)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    return payload.exp > Date.now() ? payload : null;
  } catch { return null; }
}
function setAuthCookie(res, userId) {
  const token = signToken({ userId, exp: Date.now() + 7 * 24 * 60 * 60 * 1000 });
  res.cookie("recipebox_session", token, {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production",
    maxAge: 7 * 24 * 60 * 60 * 1000, path: "/"
  });
}
function optionalUser(req, res, next) {
  const payload = readToken(cookieValue(req, "recipebox_session"));
  req.user = payload ? db.prepare("SELECT id,name,email,username,country,bio,profile_image,created_at FROM users WHERE id=? AND password_hash IS NOT NULL").get(payload.userId) : null;
  next();
}
function requireUser(req, res, next) {
  optionalUser(req, res, () => {
    if (!req.user) return res.status(401).json({ error: "Please sign in to continue." });
    next();
  });
}
function validateRecipe(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) return "Recipe details are required.";
  if (!String(body.title || "").trim() || String(body.title).trim().length > 120) return "Recipe title is required (maximum 120 characters).";
  if (!Array.isArray(body.ingredients) || !body.ingredients.some(item => String(item).trim())) return "Add at least one ingredient.";
  if (!Array.isArray(body.instructions) || !body.instructions.some(item => String(item).trim())) return "Add at least one instruction.";
  if (body.ingredients.length > 60 || body.instructions.length > 60) return "A recipe can have up to 60 ingredients and steps.";
  if (!String(body.country || "").trim() || String(body.country).length > 80) return "Choose a country of origin.";
  if (!String(body.cuisine || "").trim() || String(body.cuisine).length > 100) return "Enter a cuisine.";
  if (body.image_url && !/^\/uploads\/[a-z0-9-]+\.(?:jpe?g|png|webp)$/i.test(String(body.image_url))) return "Recipe images must be uploaded as JPG, PNG or WebP.";
  return null;
}
function recipeValues(body) {
  const boundedNumber = (value, min, max, fallback) => {
    const number = Number(value);
    return Number.isFinite(number) ? Math.min(max, Math.max(min, Math.floor(number))) : fallback;
  };
  return [
    String(body.title).trim(),
    String(body.description || "").trim().slice(0, 500),
    String(body.category || "Main Course").trim().slice(0, 60),
    boundedNumber(body.prep_time, 0, 1440, 0),
    boundedNumber(body.cook_time, 0, 1440, 0),
    boundedNumber(body.servings, 1, 100, 1),
    JSON.stringify(body.ingredients.map(String).map(item => item.trim()).filter(Boolean)),
    JSON.stringify(body.instructions.map(String).map(item => item.trim()).filter(Boolean)),
    String(body.image_url || "").trim().slice(0, 2048),
    String(body.country).trim().slice(0, 80),
    String(body.cuisine).trim().slice(0, 100),
    String(body.cultural_background || "").trim().slice(0, 1200)
  ];
}
function communityRecipeSelect(where, params, userId = 0, order = "r.created_at DESC, r.id DESC") {
  return db.prepare(`
    SELECT r.*, u.name AS contributor_name, u.username AS contributor_username,
      u.country AS contributor_country, u.profile_image AS contributor_image,
      (SELECT COUNT(*) FROM likes l WHERE l.recipe_id=r.id) AS like_count,
      (SELECT COUNT(*) FROM comments c WHERE c.recipe_id=r.id) AS comment_count,
      EXISTS(SELECT 1 FROM likes l WHERE l.recipe_id=r.id AND l.user_id=?) AS liked,
      EXISTS(SELECT 1 FROM saved_recipes s WHERE s.recipe_id=r.id AND s.user_id=?) AS saved
    FROM recipes r LEFT JOIN users u ON u.id=r.contributor_id
    WHERE r.is_community=1 ${where}
    ORDER BY ${order}
  `).all(userId, userId, ...params).map(row => ({
    ...parseRecipe(row),
    like_count: Number(row.like_count),
    comment_count: Number(row.comment_count),
    liked: Boolean(row.liked),
    saved: Boolean(row.saved),
    contributor: row.contributor_id ? {
      id: row.contributor_id, name: row.contributor_name, username: row.contributor_username,
      country: row.contributor_country, profile_image: row.contributor_image
    } : null
  }));
}

app.get("/api/health", (req, res) => res.json({ status: "ok", database: "connected" }));

app.post("/api/auth/register", async (req, res, next) => {
  try {
    const { name, email, username, password, country } = req.body || {};
    if (!String(name || "").trim() || String(name).trim().length > 80) return res.status(400).json({ error: "Enter your name (up to 80 characters)." });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || "")) || String(email).length > 254) return res.status(400).json({ error: "Enter a valid email address." });
    if (!/^[a-zA-Z0-9_]{3,24}$/.test(String(username || ""))) return res.status(400).json({ error: "Username must be 3–24 letters, numbers or underscores." });
    if (typeof password !== "string" || password.length < 10 || password.length > 128) return res.status(400).json({ error: "Use a password between 10 and 128 characters." });
    if (!String(country || "").trim() || String(country).length > 80) return res.status(400).json({ error: "Choose your country." });
    const salt = crypto.randomBytes(16);
    const hash = await scrypt(password, salt, 64);
    const passwordHash = `${salt.toString("hex")}:${hash.toString("hex")}`;
    let result;
    try {
      result = db.prepare("INSERT INTO users(name,email,username,password_hash,country) VALUES(?,?,?,?,?)")
        .run(String(name).trim(), String(email).trim(), String(username).trim(), passwordHash, String(country).trim());
    } catch (error) {
      if (error.code === "SQLITE_CONSTRAINT_UNIQUE") return res.status(409).json({ error: "That email or username is already registered." });
      throw error;
    }
    const user = db.prepare("SELECT id,name,email,username,country,bio,profile_image,created_at FROM users WHERE id=?").get(result.lastInsertRowid);
    setAuthCookie(res, user.id);
    res.status(201).json({ user: publicUser(user) });
  } catch (error) { next(error); }
});
app.post("/api/auth/login", async (req, res, next) => {
  try {
    const { email, password } = req.body || {};
    const user = db.prepare("SELECT * FROM users WHERE email=? COLLATE NOCASE").get(String(email || "").trim());
    if (!user || !user.password_hash || typeof password !== "string") return res.status(401).json({ error: "Email or password is incorrect." });
    const [saltHex, hashHex] = user.password_hash.split(":");
    const expected = Buffer.from(hashHex, "hex");
    const actual = await scrypt(password, Buffer.from(saltHex, "hex"), expected.length);
    if (actual.length !== expected.length || !crypto.timingSafeEqual(actual, expected)) return res.status(401).json({ error: "Email or password is incorrect." });
    setAuthCookie(res, user.id);
    res.json({ user: publicUser(user) });
  } catch (error) { next(error); }
});
app.post("/api/auth/logout", (req, res) => {
  res.clearCookie("recipebox_session", { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/" });
  res.json({ status: "ok" });
});
app.get("/api/auth/me", optionalUser, (req, res) => res.json({ user: publicUser(req.user) }));
app.patch("/api/profile", requireUser, (req, res) => {
  const { name, country, bio, profile_image } = req.body || {};
  if (!String(name || "").trim() || String(name).trim().length > 80) return res.status(400).json({ error: "Name is required (up to 80 characters)." });
  if (!String(country || "").trim() || String(country).length > 80) return res.status(400).json({ error: "Country is required." });
  if (String(bio || "").length > 300) return res.status(400).json({ error: "Your introduction must be 300 characters or fewer." });
  if (profile_image && !/^\/uploads\/[a-z0-9-]+\.(?:jpe?g|png|webp)$/i.test(String(profile_image))) return res.status(400).json({ error: "Profile pictures must be uploaded as JPG, PNG or WebP." });
  db.prepare("UPDATE users SET name=?,country=?,bio=?,profile_image=? WHERE id=?").run(
    String(name).trim(), String(country).trim(), String(bio || "").trim(), String(profile_image || "").slice(0, 2048), req.user.id
  );
  res.json({ user: publicUser(db.prepare("SELECT * FROM users WHERE id=?").get(req.user.id)) });
});

app.post("/api/uploads/image", requireUser, (req, res) => {
  const match = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(req.body?.image || ""));
  if (!match) return res.status(400).json({ error: "Choose a JPG, PNG or WebP image." });
  const buffer = Buffer.from(match[2], "base64");
  if (!buffer.length || buffer.length > 2 * 1024 * 1024) return res.status(413).json({ error: "Images must be smaller than 2 MB." });
  const imagePath = path.join(__dirname, "public", "uploads");
  fs.mkdirSync(imagePath, { recursive: true });
  const filename = `${crypto.randomUUID()}.${match[1]}`;
  fs.writeFileSync(path.join(imagePath, filename), buffer, { flag: "wx" });
  res.status(201).json({ url: `/uploads/${filename}` });
});

app.get("/api/users/:id", optionalUser, (req, res) => {
  const user = db.prepare("SELECT id,name,username,country,bio,profile_image,created_at FROM users WHERE id=?").get(Number(req.params.id));
  if (!user) return res.status(404).json({ error: "Contributor not found." });
  const contributed = communityRecipeSelect("AND r.contributor_id=?", [user.id], req.user?.id || 0);
  const saved = req.user?.id === user.id
    ? communityRecipeSelect("AND EXISTS(SELECT 1 FROM saved_recipes s WHERE s.recipe_id=r.id AND s.user_id=?)", [user.id], user.id)
    : [];
  res.json({ user, recipes: contributed, saved_recipes: saved });
});

app.get("/api/community/countries", (req, res) => {
  const counts = db.prepare("SELECT country,COUNT(*) AS recipe_count FROM recipes WHERE is_community=1 GROUP BY country").all();
  const countMap = new Map(counts.map(row => [row.country, row.recipe_count]));
  res.json(countries.map(country => ({ ...country, recipe_count: countMap.get(country.country) || 0 })));
});
app.get("/api/community/recipes", optionalUser, (req, res) => {
  const filters = [];
  const params = [];
  const q = String(req.query.q || "").trim().slice(0, 100);
  const country = String(req.query.country || "").trim();
  const cuisine = String(req.query.cuisine || "").trim();
  if (q) {
    filters.push("(r.title LIKE ? OR r.description LIKE ? OR r.ingredients LIKE ? OR r.country LIKE ? OR r.cuisine LIKE ? OR u.name LIKE ?)");
    params.push(...Array(6).fill(`%${q}%`));
  }
  if (country) { filters.push("r.country=?"); params.push(country); }
  if (req.query.continent) {
    const matches = countries.filter(item => item.continent === String(req.query.continent)).map(item => item.country);
    if (!matches.length) filters.push("1=0");
    else { filters.push(`r.country IN (${matches.map(() => "?").join(",")})`); params.push(...matches); }
  }
  if (cuisine) { filters.push("r.cuisine=?"); params.push(cuisine); }
  if (req.query.saved === "true") {
    if (!req.user) return res.status(401).json({ error: "Sign in to see your saved recipes." });
    filters.push("EXISTS(SELECT 1 FROM saved_recipes s WHERE s.recipe_id=r.id AND s.user_id=?)");
    params.push(req.user.id);
  }
  const sort = req.query.sort === "trending" ? "(SELECT COUNT(*) FROM likes l WHERE l.recipe_id=r.id) DESC, r.created_at DESC" : "r.created_at DESC, r.id DESC";
  res.json(communityRecipeSelect(filters.length ? `AND ${filters.join(" AND ")}` : "", params, req.user?.id || 0, sort));
});
app.get("/api/community/recommendations", requireUser, (req, res) => {
  const preferences = db.prepare(`
    SELECT r.cuisine,COUNT(*) AS n FROM saved_recipes s JOIN recipes r ON r.id=s.recipe_id
    WHERE s.user_id=? AND r.is_community=1 GROUP BY r.cuisine ORDER BY n DESC
  `).all(req.user.id);
  const cuisine = preferences[0]?.cuisine;
  const recipes = communityRecipeSelect(cuisine ? "AND r.cuisine=? AND NOT EXISTS(SELECT 1 FROM saved_recipes s WHERE s.recipe_id=r.id AND s.user_id=?)" : "AND NOT EXISTS(SELECT 1 FROM saved_recipes s WHERE s.recipe_id=r.id AND s.user_id=?)",
    cuisine ? [cuisine, req.user.id] : [req.user.id], req.user.id);
  res.json({ based_on: cuisine || "popular recipes", recipes: recipes.slice(0, 6) });
});
app.get("/api/community/recipes/:id", optionalUser, (req, res) => {
  const [recipe] = communityRecipeSelect("AND r.id=?", [Number(req.params.id)], req.user?.id || 0);
  if (!recipe) return res.status(404).json({ error: "Community recipe not found." });
  const comments = db.prepare(`
    SELECT c.id,c.body,c.created_at,c.updated_at,u.id AS user_id,u.name,u.username,u.country,u.profile_image
    FROM comments c JOIN users u ON u.id=c.user_id WHERE c.recipe_id=? ORDER BY c.created_at ASC,c.id ASC
  `).all(recipe.id).map(comment => ({
    id: comment.id, body: comment.body, created_at: comment.created_at, updated_at: comment.updated_at,
    user: { id: comment.user_id, name: comment.name, username: comment.username, country: comment.country, profile_image: comment.profile_image },
    is_owner: req.user?.id === comment.user_id
  }));
  res.json({ ...recipe, comments, is_owner: req.user?.id === recipe.contributor?.id });
});
app.post("/api/community/recipes", requireUser, (req, res) => {
  const error = validateRecipe(req.body);
  if (error) return res.status(400).json({ error });
  const values = recipeValues(req.body);
  const result = db.prepare(`
    INSERT INTO recipes(title,description,category,prep_time,cook_time,servings,ingredients,instructions,image_url,country,cuisine,cultural_background,contributor_id,is_community)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,1)
  `).run(...values.slice(0, 9), values[9], values[10], values[11], req.user.id);
  const [recipe] = communityRecipeSelect("AND r.id=?", [result.lastInsertRowid], req.user.id);
  res.status(201).json(recipe);
});
app.put("/api/community/recipes/:id", requireUser, (req, res) => {
  const error = validateRecipe(req.body);
  if (error) return res.status(400).json({ error });
  const id = Number(req.params.id);
  const owned = db.prepare("SELECT id FROM recipes WHERE id=? AND contributor_id=? AND is_community=1").get(id, req.user.id);
  if (!owned) return res.status(404).json({ error: "Recipe not found or you do not own it." });
  const values = recipeValues(req.body);
  db.prepare(`UPDATE recipes SET title=?,description=?,category=?,prep_time=?,cook_time=?,servings=?,ingredients=?,instructions=?,image_url=?,country=?,cuisine=?,cultural_background=?,updated_at=CURRENT_TIMESTAMP WHERE id=?`)
    .run(...values, id);
  const [recipe] = communityRecipeSelect("AND r.id=?", [id], req.user.id);
  res.json(recipe);
});
app.delete("/api/community/recipes/:id", requireUser, (req, res) => {
  const result = db.prepare("DELETE FROM recipes WHERE id=? AND contributor_id=? AND is_community=1").run(Number(req.params.id), req.user.id);
  if (!result.changes) return res.status(404).json({ error: "Recipe not found or you do not own it." });
  res.json({ status: "deleted" });
});
app.post("/api/community/recipes/:id/like", requireUser, (req, res) => {
  const id = Number(req.params.id);
  if (!db.prepare("SELECT id FROM recipes WHERE id=? AND is_community=1").get(id)) return res.status(404).json({ error: "Community recipe not found." });
  db.prepare("INSERT OR IGNORE INTO likes(user_id,recipe_id) VALUES(?,?)").run(req.user.id, id);
  res.json({ liked: true, like_count: db.prepare("SELECT COUNT(*) AS n FROM likes WHERE recipe_id=?").get(id).n });
});
app.delete("/api/community/recipes/:id/like", requireUser, (req, res) => {
  const id = Number(req.params.id);
  db.prepare("DELETE FROM likes WHERE user_id=? AND recipe_id=?").run(req.user.id, id);
  res.json({ liked: false, like_count: db.prepare("SELECT COUNT(*) AS n FROM likes WHERE recipe_id=?").get(id).n });
});
app.post("/api/community/recipes/:id/save", requireUser, (req, res) => {
  const id = Number(req.params.id);
  if (!db.prepare("SELECT id FROM recipes WHERE id=? AND is_community=1").get(id)) return res.status(404).json({ error: "Community recipe not found." });
  db.prepare("INSERT OR IGNORE INTO saved_recipes(user_id,recipe_id) VALUES(?,?)").run(req.user.id, id);
  res.json({ saved: true });
});
app.delete("/api/community/recipes/:id/save", requireUser, (req, res) => {
  db.prepare("DELETE FROM saved_recipes WHERE user_id=? AND recipe_id=?").run(req.user.id, Number(req.params.id));
  res.json({ saved: false });
});
app.get("/api/community/recipes/:id/comments", optionalUser, (req, res) => {
  const id = Number(req.params.id);
  if (!db.prepare("SELECT id FROM recipes WHERE id=? AND is_community=1").get(id)) return res.status(404).json({ error: "Community recipe not found." });
  const comments = db.prepare(`
    SELECT c.id,c.body,c.created_at,c.updated_at,u.id AS user_id,u.name,u.username,u.country,u.profile_image
    FROM comments c JOIN users u ON u.id=c.user_id WHERE c.recipe_id=? ORDER BY c.created_at ASC,c.id ASC
  `).all(id).map(row => ({
    id: row.id, body: row.body, created_at: row.created_at, updated_at: row.updated_at,
    user: { id: row.user_id, name: row.name, username: row.username, country: row.country, profile_image: row.profile_image },
    is_owner: req.user?.id === row.user_id
  }));
  res.json(comments);
});
app.post("/api/community/recipes/:id/comments", requireUser, (req, res) => {
  const recipeId = Number(req.params.id);
  const body = String(req.body?.body || "").trim();
  if (!db.prepare("SELECT id FROM recipes WHERE id=? AND is_community=1").get(recipeId)) return res.status(404).json({ error: "Community recipe not found." });
  if (!body || body.length > 1000) return res.status(400).json({ error: "Write a comment of up to 1,000 characters." });
  const result = db.prepare("INSERT INTO comments(user_id,recipe_id,body) VALUES(?,?,?)").run(req.user.id, recipeId, body);
  res.status(201).json({ id: result.lastInsertRowid, body, user: publicUser(req.user), is_owner: true, created_at: new Date().toISOString() });
});
app.put("/api/community/comments/:id", requireUser, (req, res) => {
  const body = String(req.body?.body || "").trim();
  if (!body || body.length > 1000) return res.status(400).json({ error: "Write a comment of up to 1,000 characters." });
  const result = db.prepare("UPDATE comments SET body=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND user_id=?").run(body, Number(req.params.id), req.user.id);
  if (!result.changes) return res.status(404).json({ error: "Comment not found or you do not own it." });
  res.json({ id: Number(req.params.id), body, is_owner: true });
});
app.delete("/api/community/comments/:id", requireUser, (req, res) => {
  const result = db.prepare("DELETE FROM comments WHERE id=? AND user_id=?").run(Number(req.params.id), req.user.id);
  if (!result.changes) return res.status(404).json({ error: "Comment not found or you do not own it." });
  res.json({ status: "deleted" });
});

app.get("/api/recipes", (req, res) => {
  const q = String(req.query.q || "").trim();
  const category = String(req.query.category || "").trim();
  const favorite = req.query.favorite === "true";
  let sql = "SELECT * FROM recipes WHERE is_community=0", args = [];
  if (q) { sql += " AND (title LIKE ? OR description LIKE ? OR ingredients LIKE ?)"; args.push(`%${q}%`, `%${q}%`, `%${q}%`); }
  if (category && category !== "All") { sql += " AND category=?"; args.push(category); }
  if (favorite) sql += " AND is_favorite=1";
  sql += " ORDER BY created_at DESC,id DESC";
  res.json(db.prepare(sql).all(...args).map(parseRecipe));
});
app.get("/api/recipes/:id", (req, res) => {
  const row = db.prepare("SELECT * FROM recipes WHERE id=? AND is_community=0").get(Number(req.params.id));
  if (!row) return res.status(404).json({ error: "Recipe not found" });
  res.json(parseRecipe(row));
});
function validateLegacyRecipe(body) {
  if (!String(body?.title || "").trim()) return "Recipe title is required";
  if (!Array.isArray(body.ingredients) || !body.ingredients.some(item => String(item).trim())) return "Add at least one ingredient";
  if (!Array.isArray(body.instructions) || !body.instructions.some(item => String(item).trim())) return "Add at least one instruction";
  return null;
}
app.post("/api/recipes", (req, res) => {
  const error = validateLegacyRecipe(req.body);
  if (error) return res.status(400).json({ error });
  const body = req.body;
  const result = db.prepare(`INSERT INTO recipes(title,description,category,prep_time,cook_time,servings,ingredients,instructions,image_url)
    VALUES(?,?,?,?,?,?,?,?,?)`).run(
    String(body.title).trim(), String(body.description || ""), String(body.category || "Other"),
    Math.max(0, Number(body.prep_time) || 0), Math.max(0, Number(body.cook_time) || 0),
    Math.max(1, Number(body.servings) || 1), JSON.stringify(body.ingredients.map(String).filter(item => item.trim())),
    JSON.stringify(body.instructions.map(String).filter(item => item.trim())), String(body.image_url || "")
  );
  res.status(201).json(parseRecipe(db.prepare("SELECT * FROM recipes WHERE id=?").get(result.lastInsertRowid)));
});
app.put("/api/recipes/:id", (req, res) => {
  const error = validateLegacyRecipe(req.body);
  if (error) return res.status(400).json({ error });
  const body = req.body, id = Number(req.params.id);
  const result = db.prepare(`UPDATE recipes SET title=?,description=?,category=?,prep_time=?,cook_time=?,servings=?,ingredients=?,instructions=?,image_url=? WHERE id=? AND is_community=0`).run(
    String(body.title).trim(), String(body.description || ""), String(body.category || "Other"),
    Math.max(0, Number(body.prep_time) || 0), Math.max(0, Number(body.cook_time) || 0),
    Math.max(1, Number(body.servings) || 1), JSON.stringify(body.ingredients.map(String).filter(item => item.trim())),
    JSON.stringify(body.instructions.map(String).filter(item => item.trim())), String(body.image_url || ""), id
  );
  if (!result.changes) return res.status(404).json({ error: "Recipe not found" });
  res.json(parseRecipe(db.prepare("SELECT * FROM recipes WHERE id=?").get(id)));
});
app.patch("/api/recipes/:id/favorite", (req, res) => {
  const id = Number(req.params.id), row = db.prepare("SELECT * FROM recipes WHERE id=? AND is_community=0").get(id);
  if (!row) return res.status(404).json({ error: "Recipe not found" });
  db.prepare("UPDATE recipes SET is_favorite=? WHERE id=?").run(row.is_favorite ? 0 : 1, id);
  res.json(parseRecipe(db.prepare("SELECT * FROM recipes WHERE id=?").get(id)));
});
app.delete("/api/recipes/:id", (req, res) => {
  const result = db.prepare("DELETE FROM recipes WHERE id=? AND is_community=0").run(Number(req.params.id));
  if (!result.changes) return res.status(404).json({ error: "Recipe not found" });
  res.json({ message: "Recipe deleted" });
});

app.use((error, req, res, next) => {
  console.error(error);
  if (res.headersSent) return next(error);
  const status = Number(error.status || error.statusCode);
  if (status === 413) return res.status(413).json({ error: "Request body is too large." });
  if (status >= 400 && status < 500) return res.status(status).json({ error: "Invalid request body." });
  res.status(500).json({ error: "Something went wrong while processing your request." });
});
app.get("*", (req, res) => res.sendFile(path.join(__dirname, "public", "index.html")));
app.listen(PORT, () => console.log(`Recipe Box running at http://localhost:${PORT}`));
