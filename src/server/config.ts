// Configuración del servidor. Los errores mencionan NOMBRES de variables, nunca sus valores.
export interface AppConfig {
  dataStore: "memory" | "supabase";
  attendancePin: string;
  chefPin: string;
  sessionSecret: string;
  supabaseUrl: string | null;
  serviceRoleKey: string | null;
  production: boolean;
}

export class ConfigError extends Error {
  problems: string[];
  constructor(problems: string[]) {
    super(`Configuración inválida: ${problems.join("; ")}`);
    this.problems = problems;
  }
}

type Env = Record<string, string | undefined>;

export function loadConfig(env: Env): AppConfig {
  const problems: string[] = [];
  const production = env.NODE_ENV === "production";

  const secret = env.SESSION_SECRET ?? "";
  if (secret.length < 32) problems.push("SESSION_SECRET debe existir y tener al menos 32 caracteres");

  const pin = (name: string) => {
    const v = env[name] ?? "";
    if (!/^\d{6,12}$/.test(v)) problems.push(`${name} debe existir y tener entre 6 y 12 dígitos`);
    return v;
  };
  const attendancePin = pin("ATTENDANCE_PIN");
  const chefPin = pin("CHEF_PIN");
  if (attendancePin && attendancePin === chefPin) problems.push("ATTENDANCE_PIN y CHEF_PIN deben ser distintos");

  const raw = env.DATA_STORE;
  if (production && !raw) problems.push("DATA_STORE es obligatoria en producción (memory | supabase)");
  const dataStore = raw ?? "memory";
  if (dataStore !== "memory" && dataStore !== "supabase") problems.push("DATA_STORE debe ser memory o supabase");

  // En Vercel cada petición puede caer en una instancia distinta: la memoria no se comparte ni sobrevive.
  // Con memory se perderían pedidos y las sesiones fallarían al azar.
  if (env.VERCEL && dataStore === "memory") problems.push("En Vercel DATA_STORE debe ser supabase (memory perdería datos y sesiones)");

  let supabaseUrl: string | null = null;
  let serviceRoleKey: string | null = null;
  if (dataStore === "supabase") {
    supabaseUrl = env.NEXT_PUBLIC_SUPABASE_URL ?? null;
    serviceRoleKey = env.SUPABASE_SERVICE_ROLE_KEY ?? null;
    if (!supabaseUrl || !/^https:\/\//.test(supabaseUrl)) problems.push("NEXT_PUBLIC_SUPABASE_URL debe existir y empezar con https://");
    if (!serviceRoleKey) problems.push("SUPABASE_SERVICE_ROLE_KEY es obligatoria con DATA_STORE=supabase");
  }

  if (problems.length) throw new ConfigError(problems);
  return { dataStore: dataStore as AppConfig["dataStore"], attendancePin, chefPin, sessionSecret: secret, supabaseUrl, serviceRoleKey, production };
}
