export class AppError extends Error {
  constructor(
    public status: number,
    message: string,
    public code = 'APP_ERROR',
  ) {
    super(message);
  }
}
export function upstreamError(status: number) {
  const messages: Record<number, string> = {
    400: 'NocoDB ha rifiutato i dati della richiesta.',
    401: 'API Token non valido o scaduto.',
    403: 'Permessi insufficienti o funzionalità non inclusa nella licenza.',
    404: 'Risorsa non trovata o API non disponibile.',
    409: 'Il record è stato modificato da un altro client. Ricarica prima di salvare.',
    422: 'Valore non valido per il campo o operazione non compatibile.',
    429: 'Limite richieste NocoDB raggiunto. Riprova più tardi.',
  };
  return new AppError(
    status,
    messages[status] ?? 'Servizio NocoDB temporaneamente indisponibile.',
    'UPSTREAM',
  );
}
