// typescript-eslint aún no soporta TypeScript 7 (https://github.com/typescript-eslint/typescript-eslint/issues/10940).
// Solo para las herramientas de lint, les damos TypeScript 6 como dependencia propia; el proyecto sigue usando TS 7 en `tsc`.
const TS_ESLINT = /^(typescript-eslint|@typescript-eslint\/.+)$/;

function readPackage(pkg) {
  if (TS_ESLINT.test(pkg.name)) {
    delete pkg.peerDependencies?.typescript;
    pkg.dependencies = { ...pkg.dependencies, typescript: "npm:typescript@6.0.3" };
  }
  return pkg;
}

module.exports = { hooks: { readPackage } };
