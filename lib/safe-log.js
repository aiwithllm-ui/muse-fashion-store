export function logServerError(label, error) {
  const name = typeof error?.name === 'string' ? error.name.slice(0, 80) : 'Error';
  const code = typeof error?.code === 'string' ? error.code.slice(0, 40) : undefined;
  console.error(label, { name, ...(code ? { code } : {}) });
}
