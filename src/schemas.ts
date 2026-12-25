import { z } from 'astro/zod';

/** Rules every entry has to meet. A broken rule stops the build, so nothing half-finished goes live. */
const shared = {
  title: z.string().max(80),
  summary: z.string().max(180),
  published: z.coerce.date(),
  updated: z.coerce.date().optional(),
  draft: z.boolean().default(true),
  sanitized: z.boolean().default(false),
  featured: z.boolean().default(false),
  tools: z.array(z.string()).default([]),
  tags: z.array(z.string()).default([]),
  attack: z
    .array(
      z.strictObject({
        id: z.string().regex(/^T\d{4}(\.\d{3})?$/, 'ATT&CK ids look like T1059 or T1059.001'),
        name: z.string(),
        evidence: z.string().optional(),
      }),
    )
    .default([]),
  source: z.strictObject({
    platform: z.string(),
    url: z.url().optional(),
    status: z.enum(['retired', 'public', 'own-lab', 'coursework'], {
      error: 'status must be retired, public, own-lab or coursework. Active labs may not be published.',
    }),
  }),
  credit: z
    .strictObject({
      kind: z.enum(['solo', 'team']),
      size: z.number().int().min(2).optional(),
      role: z.string().optional(),
      names: z.array(z.string()).default([]),
    })
    .default({ kind: 'solo', names: [] }),
};

type Shared = { draft: boolean; sanitized: boolean; credit: { kind: string; role?: string } };

const complete = (entry: Shared, ctx: z.RefinementCtx) => {
  if (!entry.draft && !entry.sanitized)
    ctx.addIssue({ code: 'custom', path: ['sanitized'], message: 'Check the entry for private data, then set sanitized: true.' });
  if (entry.credit.kind === 'team' && !entry.credit.role)
    ctx.addIssue({ code: 'custom', path: ['credit', 'role'], message: 'Team work needs your role.' });
};

/** `icon` is filled in automatically from the picture in the entry's folder. */
export const writeupSchema = <I extends z.ZodType>(icon: I) =>
  z
    .strictObject({ ...shared, category: z.string().max(24), icon: icon.optional() })
    .superRefine(complete);

export const severities = ['informational', 'low', 'medium', 'high', 'critical'] as const;

export const reportSchema = <I extends z.ZodType>(icon: I) =>
  z
    .strictObject({
      ...shared,
      id: z.string().regex(/^R-\d{3}$/, 'Report numbers look like R-001'),
      type: z.enum(['incident', 'forensic', 'detection', 'project']),
      severity: z.enum(severities),
      severityBasis: z.string().max(160),
      tlp: z.literal('CLEAR', { error: 'Only TLP:CLEAR may be shared on a public website.' }),
      timeline: z.array(z.strictObject({ time: z.string().max(20), event: z.string().max(90) })).default([]),
      query: z.strictObject({ language: z.string(), code: z.string() }).optional(),
      artifacts: z
        .array(z.strictObject({ kind: z.string(), value: z.string(), note: z.string().optional() }))
        .default([]),
      pdf: z.string().regex(/^\/files\/[\w.-]+\.pdf$/, 'Put the PDF in public/files and write /files/name.pdf').optional(),
      icon: icon.optional(),
    })
    .superRefine(complete);

export const certSchema = <I extends z.ZodType>(icon: I) =>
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
    icon: icon.optional(),
  });
