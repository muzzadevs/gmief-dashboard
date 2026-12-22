import type { ReactNode } from "react";
import { ChevronRight } from "lucide-react";

type ModuleMenuCardProps = {
  title: string;
  description: string | null;
  colors: { bg: string; iconBg: string; iconText: string };
  icon: ReactNode;
  onClick: () => void;
};

export default function ModuleMenuCard({ title, description, colors, icon, onClick }: ModuleMenuCardProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="glass-card-solid p-0 overflow-hidden text-left hover:shadow-xl cursor-pointer group"
    >
      <div className={`h-1.5 bg-gradient-to-r ${colors.bg}`} />
      <div className="p-5 sm:p-6 flex items-start gap-4">
        <div className={`${colors.iconBg} ${colors.iconText} rounded-xl p-3 flex-shrink-0`} aria-hidden="true">
          {icon}
        </div>
        <div className="flex-1 min-w-0">
          <h3 className="font-bold text-lg text-slate-800 truncate group-hover:text-slate-900 transition-colors">
            {title}
          </h3>
          {description && <p className="text-sm text-slate-500 mt-1 line-clamp-2">{description}</p>}
        </div>
        <ChevronRight className="w-5 h-5 text-slate-400 flex-shrink-0 mt-1" aria-hidden="true" />
      </div>
    </button>
  );
}
