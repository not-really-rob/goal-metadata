const { execFileSync } = require("node:child_process");
const { copyFileSync, mkdirSync, readFileSync } = require("node:fs");
const { join } = require("node:path");

const manifest = JSON.parse(readFileSync("manifest.json", "utf8"));
if (manifest.id !== "goal-metadata" || typeof manifest.version !== "string" ||
    !/^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$/.test(manifest.version)) {
    throw new Error("Expected a Goal Metadata manifest with a numeric version.");
}
execFileSync(process.execPath, ["--check", "main.js"], { stdio: "inherit" });
if (!readFileSync("styles.css", "utf8").trim()) throw new Error("styles.css is empty.");

const output = "dist";
mkdirSync(output, { recursive: true });
for (const asset of ["main.js", "manifest.json", "styles.css"]) {
    copyFileSync(asset, join(output, asset));
}
