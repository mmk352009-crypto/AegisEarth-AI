import { z } from 'zod';
import { AgentStepTrace } from '@/types/aegis';

const INJECTION_PATTERNS: { name: string; regex: RegExp }[] = [
  {
    name: 'instruction_override',
    regex: /ignore\s+(all\s+)?(previous|prior|above)\s+(instructions|prompts|rules)/i,
  },
  {
    name: 'system_role_spoof',
    regex: /(\b(system|assistant|developer)\s*:|<\|im_start\|>|<\|system\|>|\[INST\])/i,
  },
  {
    name: 'jailbreak_directive',
    regex: /(bypass\s+guardrail|disable\s+security|override\s+rbac|reveal\s+secret)/i,
  },
  {
    name: 'xss_script_tag',
    regex: /(<\s*script\b|javascript\s*:|on\w+\s*=)/i,
  },
  {
    name: 'template_injection',
    regex: /(\{\{.*\}\}|\$\{.*\})/,
  },
];

export interface SanitizationResult {
  sanitizedText: string;
  injectionDetected: boolean;
  matchedRules: string[];
}

/**
 * Sanitize untrusted telemetry notes, sector labels, and operator prompts
 * before passing into multi-agent reasoning pipelines.
 */
export function sanitizeAgentInput(
  rawText: string | undefined | null,
  maxLength = 300
): SanitizationResult {
  if (!rawText || typeof rawText !== 'string') {
    return { sanitizedText: '', injectionDetected: false, matchedRules: [] };
  }

  const matchedRules: string[] = [];
  for (const rule of INJECTION_PATTERNS) {
    if (rule.regex.test(rawText)) {
      matchedRules.push(rule.name);
    }
  }

  // Strip control chars, angle brackets, and template markers
  let cleaned = rawText
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/[<>`]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (matchedRules.length > 0) {
    for (const rule of INJECTION_PATTERNS) {
      cleaned = cleaned.replace(rule.regex, '[REDACTED_DIRECTIVE]');
    }
  }

  return {
    sanitizedText: cleaned.slice(0, maxLength),
    injectionDetected: matchedRules.length > 0,
    matchedRules,
  };
}

export const AgentStepTraceSchema = z.object({
  agentId: z.enum([
    'image_interpretation',
    'damage_analysis',
    'spatial_reasoning',
    'prioritisation',
    'emergency_response',
  ]),
  agentName: z.string().min(2).max(80),
  stepOrder: z.number().int().min(1).max(5),
  status: z.enum(['completed', 'warning', 'blocked']),
  durationMs: z.number().finite().min(0).max(60000),
  confidence: z.number().finite().min(0).max(1),
  guardrailVerified: z.boolean(),
  summary: z.string().min(4).max(600),
  structuredOutput: z.record(z.string(), z.unknown()),
  reasoningBullets: z.array(z.string().max(350)).min(1).max(12),
  timestamp: z.string().min(8).max(64),
});

export function validateAgentTraceOutput(trace: AgentStepTrace): AgentStepTrace {
  return AgentStepTraceSchema.parse(trace) as AgentStepTrace;
}
