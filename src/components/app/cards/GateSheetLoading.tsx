/** A gate sheet while its plans arrive: name, plan, button. */
export function GateSheetLoading() {
  return (
    <div aria-hidden className="space-y-4 py-4">
      <div className="theme-skeleton mx-auto h-5 w-44 rounded" />
      <div className="theme-skeleton h-24 rounded-xl" />
      <div className="theme-skeleton h-11 rounded-[10px]" />
    </div>
  );
}
