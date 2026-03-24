import { forwardRef } from "react";

function cn(...classes) {
  return classes.filter(Boolean).join(" ");
}

/**
 * Apple-style input with a micro label on top.
 * Props: id, label, error, className, ...rest (all native input attrs)
 */
export const Input = forwardRef(function Input(
  { id, label, error, className, ...props },
  ref
) {
  return (
    <div className="flex flex-col gap-[5px]">
      {/* Field box */}
      <div
        className={cn(
          "flex flex-col px-[14px] pt-[10px] pb-[8px]",
          "bg-[#f5f5f7] rounded-[10px]",
          "border transition-all duration-150",
          error
            ? "border-[#ff3b30] focus-within:ring-2 focus-within:ring-[#ff3b30]/20"
            : "border-[#d2d2d7] focus-within:border-[#0071e3] focus-within:ring-2 focus-within:ring-[#0071e3]/15 focus-within:bg-white",
          className
        )}
      >
        {label && (
          <label
            htmlFor={id}
            className="text-[10.5px] font-semibold tracking-[0.45px] uppercase text-[#6e6e73] mb-[3px] cursor-text"
          >
            {label}
          </label>
        )}
        <input
          ref={ref}
          id={id}
          className="bg-transparent border-none outline-none text-[15px] text-[#1d1d1f] placeholder:text-[#aeaeb2] font-[-apple-system] w-full"
          {...props}
        />
      </div>

      {/* Error message */}
      {error && (
        <p className="text-[12px] text-[#ff3b30] pl-[2px] leading-snug">
          {error}
        </p>
      )}
    </div>
  );
});