import { useId, type ReactNode } from "react";
import { Radio } from "@base-ui/react/radio";
import { RadioGroup } from "@base-ui/react/radio-group";
import { m as motion } from "motion/react";
import { cn } from "cn";

// Single-choice settings use radio semantics. Tabs are reserved for switching panels.
export function Segments<T extends string>({ label, value, onChange, options, wrap, compact }: {
  label: string;
  value: T;
  onChange: (value: T) => void;
  options: { value: T; label: ReactNode }[];
  wrap?: boolean;
  compact?: boolean;
}) {
  const id = useId();
  return (
    <RadioGroup<T> aria-label={label} value={value} onValueChange={onChange}
      className={cn("relative isolate inline-flex w-fit max-w-full rounded-lg bg-editor p-[3px]",
        wrap && "flex-wrap max-sm:grid max-sm:w-full max-sm:grid-cols-2")}>
      {options.map(option => (
        <Radio.Root key={option.value} value={option.value}
          className={cn("relative flex min-h-8 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-md px-2 text-sm font-medium whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring data-checked:text-foreground pointer-coarse:min-h-11 sm:px-3",
            compact && "px-1.5 text-xs sm:px-2", wrap && "max-sm:px-1 max-sm:text-xs sm:px-2.5")}>
          {option.value === value && <motion.span aria-hidden layoutId={id}
            transition={{ duration: 0.18, ease: "easeOut" }}
            className="absolute inset-0 -z-10 rounded-md bg-secondary forced-colors:border forced-colors:border-current" />}
          {option.label}
        </Radio.Root>
      ))}
    </RadioGroup>
  );
}
