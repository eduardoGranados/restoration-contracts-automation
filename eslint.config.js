// @ts-check
import js from "@eslint/js";
import tseslint from "typescript-eslint";

export default tseslint.config(
  // .github/modernize/: lo crea una extensión de VS Code (GitHub Copilot app modernization), no es del proyecto.
  { ignores: ["dist/", "node_modules/", "data/", "coverage/", ".github/modernize/"] },
  js.configs.recommended,
  ...tseslint.configs.strict,
  {
    rules: {
      // Los datos de clientes nunca deben llegar a la consola (ADR-0004): solo el logger los filtra.
      "no-console": "error",
    },
  },
);
