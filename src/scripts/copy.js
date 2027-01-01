export async function copy(button, text) {
  const was = [...button.childNodes];
  try {
    await navigator.clipboard.writeText(text);
    button.textContent = 'Copied';
  } catch {
    button.textContent = 'Press Ctrl+C';
  }
  setTimeout(() => button.replaceChildren(...was), 1400);
}
