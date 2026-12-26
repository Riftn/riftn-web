/** Why a field is stopping you, right under it. */
export const FieldError = ({ text }: { text?: string | false }) =>
  text ? <p role="alert" className="mt-1.5 text-[13px] leading-snug text-red-400 [html:is([data-theme=light],[data-system-tone=light])_&]:text-red-800">{text}</p> : null;
