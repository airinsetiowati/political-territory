import React from 'react';
import { EventCardCenter } from '../components/EventCardCenter';

export const EventCardsPage: React.FC = () => {
  return (
    <div className="max-w-4xl mx-auto p-4 md:p-8 space-y-6 animate-in fade-in duration-300">
      <div className="bg-white rounded-3xl p-6 md:p-8 border border-[#EAE9E3] shadow-soft-sm">
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F8F5EC] text-xs font-extrabold text-[#253451] mb-2 border border-[#EAE9E3]">
          <span>✨ Event Cards Archive</span>
        </div>
        <h1 className="text-2xl md:text-3xl font-display font-black text-[#253451] tracking-tight">
          Event Card Center
        </h1>
        <p className="text-xs md:text-sm text-[#253451]/70 mt-1">
          Gunakan input kode kartu fisik untuk menjalankan Crisis, Mission, dan Opportunity Card.
        </p>
      </div>

      <EventCardCenter />
    </div>
  );
};
