import { z } from 'zod';
export const HTTP_ERROR =
  'Questa connessione utilizza HTTP e non protegge i dati durante il trasferimento. Per continuare devi autorizzare esplicitamente le connessioni HTTP non sicure.';
export const HTTP_WARNING =
  'Attenzione: la connessione HTTP non utilizza cifratura TLS. API Token e dati potrebbero essere intercettati. Utilizzala esclusivamente su reti locali o ambienti attendibili.';
export const connectionSchema = z
  .object({
    name: z.string().trim().min(1, 'Inserisci un nome').max(100),
    url: z
      .string()
      .url('Inserisci un URL completo')
      .max(500)
      .refine((v) => {
        const u = new URL(v);
        return (
          ['http:', 'https:'].includes(u.protocol) &&
          !u.username &&
          !u.password &&
          !u.search &&
          !u.hash
        );
      }, 'Usa un URL HTTP/HTTPS senza credenziali, query o frammenti'),
    token: z.string().max(4096).optional(),
    apiVersion: z.enum(['auto', 'v2', 'v3']).default('auto'),
    allowHttp: z.boolean().default(false),
    readOnly: z.boolean().default(false),
    timeout: z.coerce.number().int().min(1000).max(120000).default(15000),
    retries: z.coerce.number().int().min(0).max(4).default(2),
    baseId: z
      .string()
      .regex(/^[\w-]*$/)
      .max(100)
      .default(''),
    color: z
      .string()
      .regex(/^#[\da-fA-F]{6}$/)
      .default('#0d9488'),
    icon: z.enum(['database', 'server', 'cloud']).default('database'),
  })
  .superRefine((v, ctx) => {
    if (v.url.startsWith('http:') && !v.allowHttp)
      ctx.addIssue({ code: 'custom', path: ['allowHttp'], message: HTTP_ERROR });
  });
export type ConnectionInput = z.input<typeof connectionSchema>;
