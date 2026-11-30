const { execFileSync } = require("node:child_process");
const { readFileSync } = require("node:fs");
const { extname } = require("node:path");
const { Linter } = require("eslint");
const postcss = require("postcss");
const { parseAllDocuments, visit } = require("yaml");

const linter = new Linter();
const config = {
    linterOptions: { noInlineConfig: true },
    languageOptions: {
        globals: {
            Buffer: "readonly",
            console: "readonly",
            document: "readonly",
            module: "readonly",
            process: "readonly",
            require: "readonly",
            URL: "readonly",
            window: "readonly",
        },
    },
    plugins: {
        local: {
            rules: {
                "no-comments": {
                    create(context) {
                        return {
                            Program() {
                                for (const comment of context.sourceCode.getAllComments()) {
                                    if (comment.type !== "Shebang") context.report({ loc: comment.loc, message: "Remove this comment." });
                                }
                            },
                        };
                    },
                },
            },
        },
    },
    rules: {
        "local/no-comments": "error",
        "no-dupe-keys": "error",
        "no-undef": "error",
        "no-unreachable": "error",
        "no-unused-vars": ["error", { args: "none", caughtErrors: "none" }],
    },
};

function report(file, message, line = 1) {
    process.stderr.write(`${file}:${line}: ${message}\n`);
    process.exitCode = 1;
}

const files = execFileSync("git", ["ls-files", "-z"], { encoding: "utf8" }).split("\0").filter(Boolean);
for (const file of files) {
    const extension = extname(file);
    if (![".js", ".cjs", ".mjs", ".css", ".json", ".yml", ".yaml", ".md", ".html", ".sh"].includes(extension) &&
        ![".github/CODEOWNERS", ".gitignore"].includes(file)) continue;
    const source = readFileSync(file, "utf8");
    try {
        if ([".js", ".cjs", ".mjs"].includes(extension)) {
            const sourceType = extension === ".mjs" ? "module" : "commonjs";
            const options = { ...config, languageOptions: { ...config.languageOptions, sourceType } };
            for (const issue of linter.verify(source, options)) report(file, issue.message, issue.line);
        } else if (extension === ".css") {
            const root = postcss.parse(source, { from: file });
            root.walkComments(comment => report(file, "Remove this comment.", comment.source.start.line));
        } else if (extension === ".json") {
            JSON.parse(source);
        } else if (extension === ".yml" || extension === ".yaml") {
            for (const document of parseAllDocuments(source)) {
                for (const issue of document.errors) report(file, issue.message, issue.linePos?.[0]?.line);
                visit(document, (_key, node) => {
                    if (node?.comment !== undefined || node?.commentBefore !== undefined) {
                        report(file, "Remove this YAML comment.");
                    }
                    if (node?.key?.value === "run" && typeof node.value?.value === "string" &&
                        /^\s*#(?!\!)/m.test(node.value.value)) report(file, "Remove this workflow script comment.");
                });
                if (document.comment !== null) report(file, "Remove this trailing YAML comment.");
            }
        } else {
            const comments = [".md", ".html"].includes(extension) ? /<!--/ : /^\s*#(?!\!)/;
            source.split("\n").forEach((text, index) => {
                if (comments.test(text)) report(file, "Remove this comment.", index + 1);
            });
        }
    } catch (error) {
        report(file, error.reason ?? error.message, error.line);
    }
}
