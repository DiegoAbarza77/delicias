/** Error con mensaje seguro para mostrar al usuario (nunca incluye detalles internos). */
export class AppError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}
