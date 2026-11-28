/** "İçeriğe geç": klavye kullanıcıları için ilk odak. Hash yönlendirmesini bozmamak için düğmedir. */
export function SkipLink({ target, label = 'İçeriğe geç' }: { target: string; label?: string }) {
  return (
    <button
      type="button"
      onClick={() => {
        const el = document.getElementById(target);
        el?.focus();
        el?.scrollIntoView({ block: 'start' });
      }}
      className="sr-only fixed top-3 left-3 z-[70] rounded-[6px] bg-ink px-3 py-2 text-ui font-medium text-paper focus:not-sr-only"
    >
      {label}
    </button>
  );
}
