export function param(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? '';
  return value ?? '';
}

function relName(value: unknown): string {
  if (value && typeof value === 'object' && 'name' in value) {
    return String((value as { name: unknown }).name ?? '');
  }
  return '';
}

function relField(value: unknown, field: string): string {
  if (value && typeof value === 'object' && field in value) {
    return String((value as Record<string, unknown>)[field] ?? '');
  }
  return '';
}

export { relName, relField };
