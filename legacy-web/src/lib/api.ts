import { NextResponse } from 'next/server';
import { ZodError } from 'zod';
import { AppError } from './errors';
export function failure(error: unknown) {
  if (error instanceof ZodError)
    return NextResponse.json(
      { error: error.issues.map((i) => i.message).join(' '), code: 'VALIDATION' },
      { status: 400 },
    );
  if (error instanceof AppError)
    return NextResponse.json({ error: error.message, code: error.code }, { status: error.status });
  if (process.env.LOG_LEVEL !== 'silent')
    console.error(
      JSON.stringify({
        event: 'internal_error',
        type: error instanceof Error ? error.name : 'Unknown',
      }),
    );
  return NextResponse.json(
    { error: 'Errore interno. Verifica la configurazione del server.', code: 'INTERNAL' },
    { status: 500 },
  );
}
export function publicConnection<T extends { encryptedToken: string }>(connection: T) {
  const { encryptedToken, ...safe } = connection;
  return { ...safe, hasToken: !!encryptedToken };
}
