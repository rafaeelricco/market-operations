import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";

function boundary(files, allowed, types = [], ignores = []) {
  const layers = ["lib", "domain", "server", "api", "desk", "ui"];
  const forbidden = layers.filter(
    (name) => !allowed.includes(name) && !types.includes(name),
  );
  const patterns = [
    { regex: "^(?:[.]|@/)", message: "Import from the owning layer alias." },
    {
      regex: "^@(" + forbidden.join("|") + ")/",
      message: "Import from a permitted layer.",
    },
  ];
  if (types.length) {
    patterns.push({
      regex: "^@(" + types.join("|") + ")/",
      allowTypeImports: true,
    });
  }
  return {
    files,
    ignores,
    rules: { "no-restricted-imports": ["error", { patterns }] },
  };
}

export default defineConfig([
  ...nextVitals,
  ...nextTypescript,
  {
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/no-unused-vars": [
        "warn",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
      ],
    },
  },
  boundary(["lib/**/*.{ts,tsx}"], ["lib"], [], ["lib/revenue.ts"]),
  boundary(["api/**/*.{ts,tsx}"], ["api", "lib"]),
  boundary(["domain/**/*.{ts,tsx}"], ["domain", "lib"], ["api"]),
  boundary(["components/ui/**/*.{ts,tsx}"], ["ui", "lib"], [], ["components/ui/native-select.tsx"]),
  boundary(
    ["components/desk/**/*.{ts,tsx}"],
    ["desk", "ui", "lib", "domain", "api"],
    ["server"],
    ["components/desk/board.tsx"],
  ),
  boundary(
    ["components/desk/board.tsx"],
    ["desk", "ui", "lib", "domain", "server"],
  ),
  boundary(
    ["server/**/*.{ts,tsx}"],
    ["server", "domain", "lib"],
    [],
    ["server/catalog.ts", "server/metrics.ts"],
  ),
  {
    files: ["server/catalog.ts", "server/metrics.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            { regex: "^(?:[.]|@(?:api|desk|ui)/|@/(?!data[.]json$))" },
          ],
        },
      ],
    },
  },
  {
    files: ["app/**/*.{ts,tsx}"],
    ignores: ["app/page.tsx"],
    rules: {
      "no-restricted-imports": ["error", { patterns: ["**/data.json"] }],
    },
  },
  globalIgnores([
    "reference/**",
    "design/**",
    "coverage/**",
    "playwright-report/**",
    "test-results/**",
  ]),
]);
