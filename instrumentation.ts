// En la web el servidor va en hora UTC. TubeIQ calcula tus mejores horas y
// los días del calendario en tu hora, así que se fija al arrancar.
export function register() {
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.VERCEL) {
    process.env.TZ = process.env.APP_TIMEZONE || "America/Bogota";
  }
}
