import React from 'react';

export const LiveDot: React.FC<{ label?: string; isLive?: boolean }> = ({
  label = 'Live Connected',
  isLive = true,
}) => {
  return (
    <div className="inline-flex items-center gap-2 px-2.5 py-1 bg-emerald-50/80 border border-emerald-200/80 rounded-xs text-xs font-medium text-emerald-800">
      <span className="relative flex h-2 w-2">
        {isLive && (
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
        )}
        <span
          className={`relative inline-flex rounded-full h-2 w-2 ${
            isLive ? 'bg-emerald-600' : 'bg-gray-400'
          }`}
        ></span>
      </span>
      <span>{label}</span>
    </div>
  );
};
