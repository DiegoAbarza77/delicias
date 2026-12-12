import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import security from "eslint-plugin-security";

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  security.configs.recommended,
  {
    rules: {
      // Falsos positivos masivos: las claves vienen de constantes internas, no de entrada del usuario
      // (la única entrada externa, el nombre de acción, se valida con Object.hasOwn en service.ts).
      "security/detect-object-injection": "off",
      // Las fotos son URLs firmadas o blobs locales ya comprimidos en el navegador; next/image no aplica.
      "@next/next/no-img-element": "off",
      "@typescript-eslint/no-unused-vars": ["warn", { varsIgnorePattern: "^_", argsIgnorePattern: "^_", ignoreRestSiblings: true }],
    },
  },
  {
    // Pruebas y scripts de desarrollo: expresiones y rutas de archivo salen de texto fijo o de argumentos del operador, no de entrada de usuarios.
    files: ["e2e/**", "scripts/**", "tests/**"],
    rules: { "security/detect-non-literal-regexp": "off", "security/detect-non-literal-fs-filename": "off" },
  },
  globalIgnores([".next/**", "out/**", "build/**", "next-env.d.ts", "test-results/**", "playwright-report/**"]),
]);
