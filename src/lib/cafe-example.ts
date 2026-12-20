// Source for the signed-out menu builder. No input is interpolated into executable code.
export type Cafe = { name: string; drinks: { name: string; price: string }[] };

export const sampleCafe: Cafe = {
  name: "Sunday Roast",
  drinks: [
    { name: "Filter coffee", price: "90" },
    { name: "Cardamom latte", price: "140" },
    { name: "Iced mocha", price: "165" },
  ],
};

function escapeText(value: string) {
  return value.trim().replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

export function cafeIssue(shop: Cafe) {
  if (!shop.name.trim()) return "Enter the café name.";
  const names = new Set<string>();
  for (const [index, drink] of shop.drinks.entries()) {
    const name = drink.name.trim().toLowerCase();
    if (!name) return `Enter a name for drink ${index + 1}.`;
    if (names.has(name)) return "Give each drink a different name.";
    names.add(name);
    if (!/^\d{1,5}$/.test(drink.price) || Number(drink.price) === 0)
      return `Enter a whole price from ₹1 to ₹99,999 for drink ${index + 1}.`;
  }
  return null;
}

export function cafeFiles(shop: Cafe) {
  const issue = cafeIssue(shop);
  if (issue) throw new Error(issue);
  const title = escapeText(shop.name);
  const items = shop.drinks
    .map(({ name, price }) => `<li><span>${escapeText(name)}</span> <b>₹${Number(price)}</b></li>`)
    .join("\n");
  const page = (menu: boolean) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${menu ? "Menu · " : ""}${title}</title>
<link rel="stylesheet" href="${menu ? "../" : ""}cafe.css"></head>
<body><main><small>☕ &nbsp; ${menu ? title : "Coffee house"}</small>
<h1>${menu ? "Our menu" : title}</h1>
${
  menu
    ? `<ul>\n${items}\n</ul><a href="../index.html">← Home</a>`
    : `<p>From ₹${Math.min(...shop.drinks.map((drink) => Number(drink.price)))} per cup</p><a href="pages/menu.html">View menu →</a>`
}
</main></body></html>`;
  return [
    { path: "index.html", content: page(false) },
    { path: "pages/menu.html", content: page(true) },
    {
      path: "cafe.css",
      content: `*{box-sizing:border-box}
body{margin:0;min-height:100svh;display:grid;place-items:center;padding:6vw;background:#efe6cc;color:#392613;font:18px/1.5 system-ui}
main{width:min(100%,620px);min-width:0;overflow-wrap:anywhere}
small{font:bold 14px monospace;text-transform:uppercase;letter-spacing:2px}
h1{font:normal clamp(44px,10vw,96px)/1 Georgia;letter-spacing:-.055em;margin:.45em 0}
ul{padding:0}
li{display:flex;justify-content:space-between;gap:16px;border-top:1px solid #9b866b;padding:14px 0}
a{display:inline-block;padding:12px 20px;background:#743112;color:white;border-radius:30px;text-decoration:none}
a:focus-visible{outline:3px solid #193d30;outline-offset:4px}`,
    },
  ];
}
