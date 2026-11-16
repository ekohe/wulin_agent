export async function api(path, body) {
  const response = await fetch(path, body === undefined ? {} : {
    method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body),
  });
  let value;
  try { value = await response.json(); }
  catch { if (response.ok) throw new Error('Unsupported server response'); }
  if (!response.ok) {
    const error = new Error(typeof value?.error === 'string' ? value.error : `HTTP ${response.status}`);
    error.status = response.status; throw error;
  }
  return value;
}
