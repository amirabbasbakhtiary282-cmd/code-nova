// Generates the editorial blog cover assets (public/images/blog/*.svg).
//
// Covers are project-owned, procedurally generated SVG artwork: a per-category
// gradient + motif + deterministic decorative shapes derived from the slug.
// No external images, no stock photos, no licensing ambiguity. Re-run after
// adding an article:  node scripts/generate-blog-covers.mjs
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const contentDir = join(root, "src/content/blog-articles");
const outDir = join(root, "public/images/blog");
mkdirSync(outDir, { recursive: true });

const articles = [];
for (const file of readdirSync(contentDir).filter((f) => /^articles-part-\d+\.ts$/.test(f)).sort()) {
  const src = readFileSync(join(contentDir, file), "utf8");
  for (const match of src.matchAll(/slug:\s*"([^"]+)"[\s\S]*?category:\s*"([^"]+)"/g)) {
    articles.push({ slug: match[1], category: match[2] });
  }
}

const PALETTES = {
  ai: ["#0f766e", "#6366f1"],
  programming: ["#0369a1", "#0f766e"],
  career: ["#b45309", "#be185d"],
  security: ["#7c2d12", "#991b1b"],
  tools: ["#334155", "#0369a1"],
  hardware: ["#065f46", "#155e75"],
  future: ["#6d28d9", "#0f766e"],
  learning: ["#0e7490", "#65a30d"],
};

function hash(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function motif(category, seed) {
  const rnd = mulberry(seed);
  const dots = [];
  for (let i = 0; i < 26; i++) {
    dots.push(`<circle cx="${(rnd() * 1200).toFixed(0)}" cy="${(rnd() * 630).toFixed(0)}" r="${(2 + rnd() * 5).toFixed(1)}" fill="#ffffff" opacity="${(0.12 + rnd() * 0.3).toFixed(2)}"/>`);
  }
  const deco = dots.join("\n");
  const cx = 880, cy = 300;
  const stroke = 'fill="none" stroke="#ffffff" stroke-opacity="0.9"';
  switch (category) {
    case "ai": {
      const pts = [[0, -120], [-130, -40], [-70, 110], [120, 80], [140, -70], [0, 0]];
      const lines = pts.slice(1).map(([x, y]) => `<line x1="${cx}" y1="${cy}" x2="${cx + x}" y2="${cy + y}" stroke="#ffffff" stroke-opacity="0.55" stroke-width="3"/>`).join("");
      const nodes = pts.map(([x, y], i) => `<circle cx="${cx + x}" cy="${cy + y}" r="${i === 5 ? 26 : 16}" fill="#ffffff" opacity="0.95"/>`).join("");
      return lines + nodes;
    }
    case "programming":
      return `<text x="${cx}" y="${cy + 42}" text-anchor="middle" font-family="monospace" font-size="120" font-weight="700" fill="#ffffff" opacity="0.95">&lt;/&gt;</text>`;
    case "career":
      return [0, 1, 2, 3].map((i) => `<rect x="${cx - 180 + i * 100}" y="${cy + 90 - i * 62}" width="64" height="${80 + i * 62}" rx="10" fill="#ffffff" opacity="0.9"/>`).join("");
    case "security":
      return `<path d="M ${cx} ${cy - 150} L ${cx + 130} ${cy - 90} L ${cx + 130} ${cy + 30} Q ${cx + 130} ${cy + 130} ${cx} ${cy + 170} Q ${cx - 130} ${cy + 130} ${cx - 130} ${cy + 30} L ${cx - 130} ${cy - 90} Z" ${stroke} stroke-width="10"/><path d="M ${cx - 55} ${cy} l 38 38 l 78 -84" ${stroke} stroke-width="14" stroke-linecap="round" stroke-linejoin="round"/>`;
    case "tools":
      return [0, 1, 2].map((i) => `<rect x="${cx - 170}" y="${cy - 110 + i * 95}" width="340" height="26" rx="13" fill="#ffffff" opacity="0.35"/><circle cx="${cx - 120 + i * 130}" cy="${cy - 97 + i * 95}" r="30" fill="#ffffff"/>`).join("");
    case "hardware":
      return `<rect x="${cx - 180}" y="${cy - 120}" width="360" height="240" rx="18" fill="none" stroke="#ffffff" stroke-width="10" opacity="0.9"/><rect x="${cx - 220}" y="${cy + 125}" width="440" height="28" rx="14" fill="#ffffff"/><text x="${cx}" y="${cy + 32}" text-anchor="middle" font-family="monospace" font-size="64" font-weight="700" fill="#ffffff">&gt;_</text>`;
    case "future":
      return `<circle cx="${cx}" cy="${cy}" r="62" fill="#ffffff"/><ellipse cx="${cx}" cy="${cy}" rx="210" ry="66" fill="none" stroke="#ffffff" stroke-width="8" opacity="0.75" transform="rotate(-18 ${cx} ${cy})"/><circle cx="${cx + 185}" cy="${cy - 62}" r="18" fill="#ffffff"/>`;
    case "learning":
    default:
      return `<path d="M ${cx} ${cy - 110} L ${cx - 190} ${cy - 60} L ${cx - 190} ${cy + 120} L ${cx} ${cy + 175} Z" fill="#ffffff" opacity="0.9"/><path d="M ${cx} ${cy - 110} L ${cx + 190} ${cy - 60} L ${cx + 190} ${cy + 120} L ${cx} ${cy + 175} Z" fill="#ffffff" opacity="0.65"/><line x1="${cx}" y1="${cy - 110}" x2="${cx}" y2="${cy + 175}" stroke="#ffffff" stroke-width="6"/>`;
  }
}

function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

let generated = 0;
for (const { slug, category } of articles) {
  const [c1, c2] = PALETTES[category] ?? PALETTES.learning;
  const seed = hash(slug);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630" role="img" aria-label="">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${c1}"/>
      <stop offset="1" stop-color="${c2}"/>
    </linearGradient>
  </defs>
  <rect width="1200" height="630" fill="url(#g)"/>
  <circle cx="180" cy="90" r="340" fill="#ffffff" opacity="0.08"/>
  <circle cx="1080" cy="560" r="300" fill="#000000" opacity="0.12"/>
  ${motif(category, seed)}
</svg>
`;
  writeFileSync(join(outDir, `${slug}.svg`), svg);
  generated += 1;
}
console.log(`generated ${generated} covers in public/images/blog`);
