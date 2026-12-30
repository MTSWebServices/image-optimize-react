import labegStyle from "@labeg/code-style";

/** @type {import("eslint").Linter.Config[]} */
export default [
    ...labegStyle,
    {
        files: ["**/*.{js,jsx,mjs,cjs,ts,tsx}"],
        rules: {
            "@stylistic/indent": ["error", 4, { SwitchCase: 1 }],
            "@stylistic/quotes": ["error", "double"],
            "@stylistic/jsx-quotes": ["error", "prefer-double"],
            "@stylistic/jsx-indent-props": ["error", 4],
            "@stylistic/max-len": ["error", { code: 120, comments: 120, tabWidth: 4 }]
        }
    }
];
