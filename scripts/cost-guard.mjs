import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// Fail a pull request if a visit would start a paid server function:
// middleware or proxy, force-dynamic SSR, an Edge OG image route, or
// Next image optimization without images.unoptimized.

const SKIP = new Set([
  "scripts/cost-guard.mjs",
  "package-lock.json",
  "pnpm-lock.yaml",
  "yarn.lock",
]);

const MIDDLEWARE_NAMES = ["middleware", "proxy"];
const MIDDLEWARE_EXTS = [".ts", ".tsx", ".js", ".jsx", ".mjs"];
const OG_CODE_NAMES = new Set([
  "opengraph-image.ts",
  "opengraph-image.tsx",
  "opengraph-image.js",
  "opengraph-image.jsx",
  "twitter-image.ts",
  "twitter-image.tsx",
  "twitter-image.js",
  "twitter-image.jsx",
]);

const SOURCE_EXT = /\.(ts|tsx|js|jsx|mjs|cjs)$/;

function trackedFiles(root) {
  const out = execSync("git ls-files -co --exclude-standard", {
    cwd: root,
    encoding: "utf8",
  });
  return out
    .split("\n")
    .map((file) => file.trim())
    .filter(Boolean)
    .filter((file) => {
      if (SKIP.has(file)) return false;
      if (file === "node_modules" || file.startsWith("node_modules/")) return false;
      if (file === ".next" || file.startsWith(".next/")) return false;
      if (file === "out" || file.startsWith("out/")) return false;
      return true;
    });
}

function readText(root, file) {
  const buffer = readFileSync(path.join(root, file));
  if (buffer.includes(0)) return null;
  return buffer.toString("utf8");
}

function nextConfigFile(root) {
  return ["next.config.ts", "next.config.mjs", "next.config.js", "next.config.cjs"].find((file) =>
    existsSync(path.join(root, file)),
  );
}

export function scanRepo(root = process.cwd()) {
  const hits = [];

  for (const dir of ["", "src", "app"]) {
    for (const name of MIDDLEWARE_NAMES) {
      for (const ext of MIDDLEWARE_EXTS) {
        const file = path.join(dir, `${name}${ext}`);
        if (existsSync(path.join(root, file))) {
          hits.push(`${file} runs on every visit. Remove it.`);
        }
      }
    }
  }

  const files = trackedFiles(root);
  let usesNextImage = false;

  for (const file of files) {
    const base = path.basename(file);
    if (OG_CODE_NAMES.has(base)) {
      hits.push(`${file} draws a share image on the server. Use a static PNG instead.`);
    }

    if (!SOURCE_EXT.test(file) && !file.startsWith("next.config.")) continue;
    const text = readText(root, file);
    if (text == null) continue;

    if (/\bforce-dynamic\b/.test(text)) {
      hits.push(`${file} sets force-dynamic. Keep every route static.`);
    }
    if (/from\s+['"]next\/og['"]/.test(text) || /\bImageResponse\b/.test(text)) {
      hits.push(`${file} uses an Edge OG image. Use a static PNG instead.`);
    }
    if (/runtime\s*[:=]\s*['"]edge['"]/.test(text)) {
      hits.push(`${file} sets the Edge runtime. Keep every route static.`);
    }
    if (/from\s+['"]next\/image['"]/.test(text)) {
      usesNextImage = true;
    }
  }

  const configFile = nextConfigFile(root);
  if (!configFile) {
    hits.push("Missing next.config. Keep output: \"export\" and images.unoptimized.");
  } else {
    const config = readFileSync(path.join(root, configFile), "utf8");
    if (!/output:\s*["']export["']/.test(config)) {
      hits.push(`${configFile} must keep output: "export".`);
    }
    const unoptimized = /unoptimized:\s*true/.test(config);
    if (!unoptimized) {
      hits.push(`${configFile} must set images.unoptimized so Next does not optimize images on the server.`);
    }
    if (usesNextImage && !unoptimized) {
      hits.push("next/image is used without images.unoptimized.");
    }
  }

  return hits;
}

function main() {
  const hits = scanRepo();
  if (hits.length === 0) {
    console.log("Cost guard passed. No middleware, proxy, force-dynamic SSR, Edge OG route, or unguarded image optimization.");
    return;
  }
  console.error("Cost guard failed:");
  for (const hit of hits) console.error(`- ${hit}`);
  process.exit(1);
}

const invokedDirectly =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (invokedDirectly) main();
