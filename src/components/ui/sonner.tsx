"use client";

import { Toaster as Sonner, type ToasterProps } from "sonner";
import { CheckCircle2, Info, AlertTriangle, XCircle } from "lucide-react";

export function Toaster({ ...props }: ToasterProps) {
  return (
    <Sonner
      theme="dark"
      position="bottom-center"
      offset={78}
      mobileOffset={{ bottom: 78 }}
      duration={2600}
      icons={{
        success: <CheckCircle2 className="h-4 w-4 text-[#D4FF00]" />,
        info: <Info className="h-4 w-4 text-[#38BDF8]" />,
        warning: <AlertTriangle className="h-4 w-4 text-amber-400" />,
        error: <XCircle className="h-4 w-4 text-[#FB7185]" />,
      }}
      toastOptions={{
        classNames: {
          toast:
            "!rounded-full !border !border-white/15 !bg-[#0F1624]/95 !px-4 !py-2.5 !text-xs !font-bold !text-white !shadow-2xl !backdrop-blur-md",
          title: "!text-xs !font-bold !text-white",
          description: "!text-[11px] !text-[#8B9BB4]",
        },
      }}
      {...props}
    />
  );
}
