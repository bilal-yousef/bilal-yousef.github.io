import { z } from 'astro/zod';

/** Rules every entry has to meet. A broken rule stops the build, so nothing half-finished goes live. */
export const writeupSchema = <I extends z.ZodType>(image: I) =>
  z
    .strictObject({
      title: z.string().min(1).max(80),
      summary: z.string().min(1).max(200),
      kind: z.enum(['writeup', 'report']).default('writeup'),
      platform: z.string().min(1).max(40),
      status: z.enum(['retired', 'public', 'own-lab', 'coursework'], {
        error: 'status must be retired, public, own-lab or coursework. Active labs may not be published.',
      }),
      published: z.coerce.date(),
      updated: z.coerce.date().optional(),
      draft: z.boolean().default(true),
      /** Set once names, numbers, paths and keys are gone. */
      sanitized: z.boolean().default(false),
      /** Teammates who agreed to be named. */
      team: z.array(z.string()).default([]),
      attack: z
        .array(
          z.strictObject({
            id: z.string().regex(/^T\d{4}(\.\d{3})?$/, 'ATT&CK ids look like T1059 or T1059.001'),
            name: z.string().min(1),
          }),
        )
        .default([]),
      /** Filled in from a picture called `cover` in the entry's folder. Without one, a fingerprint is drawn. */
      picture: image.optional(),
    })
    .refine((e) => e.draft || e.sanitized, {
      path: ['sanitized'],
      message: 'Check the entry for private data, then set sanitized: true.',
    });

export const certSchema = <I extends z.ZodType>(image: I) =>
  z.strictObject({
    credential: z.string(),
    short: z.string().max(12),
    issuer: z.string(),
    kind: z.enum(['exam', 'course']),
    issued: z.coerce.date(),
    expires: z.coerce.date().optional(),
    credentialId: z.string().optional(),
    nameOnDocument: z.string(),
    scope: z.string().max(200),
    hours: z.number().optional(),
    credly: z
      .string()
      .regex(/^https:\/\/www\.credly\.com\/badges\/[0-9a-f-]{36}(\/public_url)?\/?$/, 'Use the address of one Credly badge page.')
      .optional(),
    verify: z.strictObject({
      method: z.enum(['link', 'number', 'none']),
      url: z.url({ protocol: /^https$/ }).optional(),
    }),
    /** Filled in from a picture called `icon` in the entry's folder. */
    picture: image.optional(),
  });

/** Labs that are still active. Only the platform may be listed: the repository is public, so a name here would be a leak. */
export const sealedSchema = z.strictObject({ id: z.string().regex(/^[0-9a-f]{8}$/), platform: z.string().min(1).max(40) });

export const competitionSchema = z.strictObject({
  event: z.string().min(1).max(60),
  result: z.string().min(1).max(30),
  team: z.string().min(1).max(40),
  when: z.string().regex(/^\d{4}-\d{2}$/, 'Write the month as 2026-10'),
});
