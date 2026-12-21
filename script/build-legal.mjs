#!/usr/bin/env node
// Regenerate the published legal/policy pages from their source of truth.
//
// The .md docs in taxy-ops/legal/ are the single source of truth (see that
// repo's README). This script lifts each one onto the site verbatim: it strips
// the non-rendering <!-- … --> headers and the leading H1 (the hero shows the
// title), rewrites absolute taxy.au cross-links to root-relative, fills any
// {{TOKEN}} fill fields with readable placeholders, and prepends the Jekyll
// front matter. Edit the source in taxy-ops, then re-run this.
//
// It reads taxy-ops/legal AS CHECKED OUT: whatever branch and uncommitted edits
// that repo has are what lands here.
//
// Adding a document: a page() call below, plus one entry in _data/legal.yml
// (the legal hub at /legal/ and the section nav on every legal page read it).
//
// Usage:   node script/build-legal.mjs
// Source:  override the source folder with  LEGAL_SRC=/path/to/legal node script/build-legal.mjs
//          (default: the sibling checkout, ../taxy-ops/legal from this repo's root;
//          from a worktree that doesn't resolve, so set LEGAL_SRC)
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const DST = resolve(dirname(fileURLToPath(import.meta.url)), ".."); // repo root
const SRC = process.env.LEGAL_SRC || resolve(DST, "../taxy-ops/legal");

if (!existsSync(SRC)) {
  console.error(`Source folder not found: ${SRC} (set LEGAL_SRC)`);
  process.exit(1);
}

// Transform a source .md body: strip HTML comments, drop the leading H1 (shown
// in the hero), rewrite absolute taxy.au cross-links to root-relative.
// "Whitespace" is spelled out as ASCII because the Perl original matched bytes;
// JS \s would also eat Unicode spaces and change the output.
const WS = "[ \\t\\n\\r\\f\\v]";
const LINKS =
  "legal/dpa|legal/subprocessors|legal/terms|legal/end-user-agreement|legal/iris-cover-page|legal/iris-order-form|privacy-policy|security|terms";

function body(text) {
  return text
    .replace(/<!--[\s\S]*?-->/g, "") // strip non-rendering comment headers
    .replace(new RegExp(`^${WS}*#[^\\n]*\\n+`), "") // drop the leading H1 (hero shows the title)
    .replace(new RegExp(`\\]\\(https://taxy\\.au/(${LINKS})\\)`, "g"), "](/$1/)")
    .replace(new RegExp(`^${WS}+`), "") // tidy leading whitespace
    .replace(new RegExp(`${WS}+$`), "\n"); // …and trailing: end on exactly one newline
}

// Fill fields. A source Iris renders (the Iris Order Form) carries {{TOKEN}}
// fields that Iris fills per practice. Jekyll's Liquid would swallow them
// silently, so each becomes a readable bracketed placeholder. A "$" in front
// of a token goes with it: "[price]" already stands for the amount. A token
// with no placeholder here stops the build.
function fill(text, fields, src) {
  return text.replace(/\$?\{\{\s*([A-Za-z0-9_]+)\s*\}\}/g, (m, token) => {
    if (!(token in fields)) throw new Error(`${src}: no placeholder for fill field ${m}`);
    return fields[token];
  });
}

// The date on the source's own "_Last updated: D Month YYYY._" line, as ISO,
// for the last_updated front matter the legal hub lists. The line itself stays
// in the page body. No line, no field (the hub then shows no date); a line that
// doesn't parse stops the build rather than publishing a wrong date.
const MONTHS = ["January", "February", "March", "April", "May", "June", "July",
  "August", "September", "October", "November", "December"];

function lastUpdated(text, src) {
  const line = text.match(/^_Last updated: ([^_\n]*)\._[ \t]*$/m);
  if (!line) return null;
  const m = line[1].match(/^(\d{1,2}) ([A-Z][a-z]+) (\d{4})$/);
  const month = m ? MONTHS.indexOf(m[2]) + 1 : 0;
  const day = m ? Number(m[1]) : 0;
  if (!month || day < 1 || day > 31) throw new Error(`${src}: can't read the date in "${line[0]}"`);
  return `${m[3]}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

// Front-matter strings are JSON strings, which YAML reads as double-quoted
// scalars: quotes and backslashes are escaped, everything else is as written.
const str = (s) => JSON.stringify(s);

// "Last updated" is NOT set here. It lives in the source .md, on its own line
// immediately after the H1 — one mechanism, one place, in the repo that owns the
// document. Bump it there when the content changes; this script just carries it
// (and copies its date into last_updated for the hub).
//
// opts: toc      — show the "On this page" contents list
//       fields   — { TOKEN: "[placeholder]" } for the source's {{TOKEN}} fill fields
//       subtitle — for a page outside the legal section (Security): it has no
//                  _data/legal.yml entry and no section nav, so its line under
//                  the title comes from here
// The line under a legal page's title is its _data/legal.yml description,
// which the legal layout reads.
function page(src, dst, permalink, title, heading, desc, opts = {}) {
  let text = body(readFileSync(join(SRC, src), "utf8"));
  if (opts.fields) text = fill(text, opts.fields, src);

  // Liquid syntax that survives into a page renders as nothing, silently.
  const liquid = text.match(/.*(\{\{|\{%).*/);
  if (liquid) throw new Error(`${src}: Liquid syntax would reach ${dst}: ${liquid[0].trim()}`);

  const date = lastUpdated(text, src);
  const fm =
    "---\n" +
    "layout: legal\n" +
    `title: ${str(title)}\n` +
    `heading: ${str(heading)}\n` +
    `description: ${str(desc)}\n` +
    `permalink: ${permalink}\n` +
    (date ? `last_updated: ${date}\n` : "") +
    (opts.toc ? "toc: true\n" : "") +
    (opts.subtitle ? `subtitle: ${str(opts.subtitle)}\nlegal_nav: false\n` : "") +
    "---\n\n";
  const out = join(DST, dst);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, fm + text);
  console.log(`wrote ${out}`);
}

try {
  page("privacy-policy.md", "privacy-policy.md", "/privacy-policy/",
    "Privacy Policy", "Privacy Policy",
    "How Taxy handles personal information across our website and platform — controller and processor roles, AI sub-processors, data residency and your rights.",
    { toc: true });

  page("security.md", "security.md", "/security/",
    "Security", "Security at Taxy",
    "How Taxy protects your clients' data — Australian data residency, encryption in transit and at rest, MFA and limited access, and our ISMS.",
    // Its own page, not part of the legal section: the security and trust
    // page, where ISO 27001 certification goes once the audit is done.
    { subtitle: "Where your clients' data is stored and how we protect it." });

  page("website-terms-of-use.md", "terms.md", "/terms/",
    "Website Terms of Use", "Website Terms of Use",
    "The terms governing use of the taxy.au marketing website. Use of the Taxy platform is governed separately by our Cloud Service Agreement.");

  page("iris-cover-page.md", "legal/iris-cover-page.md", "/legal/iris-cover-page/",
    "Iris Cover Page", "Iris Cover Page",
    "The Cloud Service Agreement Cover Page every practice agrees to in Iris. It holds the Key Terms and the terms for using Iris without fees.",
    { toc: true });

  page("iris-order-form.md", "legal/iris-order-form.md", "/legal/iris-order-form/",
    "Iris Order Form", "Iris Order Form",
    "The standard Order Form a practice agrees to in Iris when it starts a paid subscription.",
    {
      fields: {
        // "Customer" is the document's defined term, so the placeholder uses it.
        CUSTOMER_LEGAL_NAME: "[Customer's legal name]",
        CUSTOMER_ABN: "[ABN]",
        BASE_ALLOCATION: "[number]",
        PRICE_PER_CLIENT: "[price]",
      },
      toc: true,
    });

  page("standard-terms.md", "legal/terms.md", "/legal/terms/",
    // A no-break space keeps the dash at the end of the title's first line.
    "Cloud Service Agreement — Standard Terms", "Cloud Service Agreement\u00a0— Standard Terms",
    "Taxy's Cloud Service Agreement Standard Terms (v2.1, AU), governing use of the Taxy platform.",
    { toc: true });

  page("end-user-agreement.md", "legal/end-user-agreement.md", "/legal/end-user-agreement/",
    "End User Agreement", "End User Agreement",
    "The agreement for everyone who logs in to app.taxy.au and iris.taxy.au — firm staff and invited clients — covering acceptable use and account security.",
    { toc: true });

  page("dpa.md", "legal/dpa.md", "/legal/dpa/",
    "Data Processing Agreement", "Data Processing Agreement",
    "How Taxy processes Customer Personal Data as a processor or sub-processor under the Privacy Act, the APPs, and (where applicable) European data protection law.",
    { toc: true });

  page("subprocessors.md", "legal/subprocessors.md", "/legal/subprocessors/",
    "Sub-processors", "Sub-processors",
    "The sub-processors Taxy engages to provide the Taxy platform, the customer data each processes, and their locations.");

  page("data-attributions.md", "legal/attributions.md", "/legal/attributions/",
    "Data Attributions", "Data Attributions",
    "Third-party data used in Taxy products and the licence attribution each source requires — the TPB Public Register and the ABN Lookup web services.");
} catch (err) {
  console.error(`build-legal: ${err.message}`);
  process.exit(1);
}
