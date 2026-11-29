// A text notice shown when data is missing, saved, or slow. It uses words and a
// visible box (not colour alone) and role="status" so screen readers announce it
// (SFDS 6.2 Error and Fallback Message).

interface FallbackNoticeProps {
  message: string;
  className?: string;
}

export function FallbackNotice({ message, className = "mt-8" }: FallbackNoticeProps) {
  return (
    <p
      role="status"
      className={`${className} rounded border border-amber-400 bg-amber-50 p-3 text-amber-900 dark:bg-amber-950 dark:text-amber-100`}
    >
      {message}
    </p>
  );
}
