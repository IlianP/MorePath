/** Wortmarke: das S von „MorsePath“ steht in Morse da (drei Punkte). */
export function Wordmark({ class: cls }: { class?: string }) {
  return (
    <span class={`wm${cls ? ' ' + cls : ''}`} role="img" aria-label="MorsePath">
      <span aria-hidden="true">Mor</span>
      <span class="wm-s" aria-hidden="true">
        <span class="wm-dot" />
        <span class="wm-dot" />
        <span class="wm-dot" />
      </span>
      <span aria-hidden="true">ePath</span>
    </span>
  );
}
