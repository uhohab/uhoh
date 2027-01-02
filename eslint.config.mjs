import js from "@eslint/js";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";
import jsxA11y from "eslint-plugin-jsx-a11y";
import { defineConfig, globalIgnores } from "eslint/config";

// None of these rules are about formatting, so they can't clash with Prettier.
export default defineConfig([
  globalIgnores([".wrangler/"]), // what the server saves
  js.configs.recommended,
  // Rules for Next.js, React and TypeScript. They also skip the built files.
  ...nextVitals,
  ...nextTypescript,
  // Next.js already loads this plugin with a few rules. This turns on the full recommended set.
  { rules: jsxA11y.flatConfigs.recommended.rules },
  // Text belongs in messages/, where every language has it.
  { rules: { "react/jsx-no-literals": "error" } },
  // What a page does takes a while, and a check that nobody waits for is never made. So everything in the browser tests
  // needs an `await`, except the few things that are done at once.
  {
    files: ["browser/**/*.ts"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector:
            "ExpressionStatement > CallExpression:not([callee.name='test'], [callee.property.name=/^(toBe|toEqual|toBeGreaterThan|toMatchSnapshot|on|push)$/])",
          message: "Put `await` before this.",
        },
      ],
    },
  },
  // Suppressing a rule that no longer complains is an error too, so exceptions never pile up.
  { linterOptions: { reportUnusedDisableDirectives: "error" } },
]);
