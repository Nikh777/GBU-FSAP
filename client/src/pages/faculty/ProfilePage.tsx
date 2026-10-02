import React from 'react';
import { useAuth } from '../../context/AuthContext';
import { User, Mail, Phone, Building, Award, Shield } from 'lucide-react';

export const ProfilePage: React.FC = () => {
  const { user } = useAuth();

  if (!user) return null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-editorial font-bold text-[#1A1A1A]">Faculty Profile</h1>
        <p className="text-xs text-[#525252] mt-0.5">
          Official institutional identification and department credentials.
        </p>
      </div>

      <div className="bg-white border border-[#E5E5E5] rounded-xs p-6 shadow-xs max-w-2xl space-y-6">
        <div className="flex items-center gap-4 border-b border-[#F0F0F0] pb-6">
          <div className="w-16 h-16 rounded-full bg-gbu-maroon-100 text-gbu-maroon border border-gbu-maroon-200 flex items-center justify-center text-xl font-bold font-serif">
            {user.name.charAt(0)}
          </div>
          <div>
            <h2 className="text-lg font-bold text-[#1A1A1A]">{user.name}</h2>
            <p className="text-xs font-semibold text-gbu-maroon">{user.designation}</p>
            <p className="text-xs text-[#737373] mt-0.5">{user.department}</p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="p-3.5 bg-[#FAFAF9] border border-[#E5E5E5] rounded-xs space-y-1">
            <div className="flex items-center gap-1.5 text-xs text-[#737373]">
              <Shield className="w-3.5 h-3.5 text-gbu-maroon" />
              <span className="font-semibold uppercase text-[10px]">Faculty ID</span>
            </div>
            <span className="font-mono text-xs font-bold text-[#1A1A1A] block">{user.facultyId}</span>
          </div>

          <div className="p-3.5 bg-[#FAFAF9] border border-[#E5E5E5] rounded-xs space-y-1">
            <div className="flex items-center gap-1.5 text-xs text-[#737373]">
              <Mail className="w-3.5 h-3.5 text-gbu-maroon" />
              <span className="font-semibold uppercase text-[10px]">Official Email</span>
            </div>
            <span className="text-xs font-bold text-[#1A1A1A] block">{user.email}</span>
          </div>

          <div className="p-3.5 bg-[#FAFAF9] border border-[#E5E5E5] rounded-xs space-y-1">
            <div className="flex items-center gap-1.5 text-xs text-[#737373]">
              <Phone className="w-3.5 h-3.5 text-gbu-maroon" />
              <span className="font-semibold uppercase text-[10px]">Phone Number</span>
            </div>
            <span className="text-xs font-bold text-[#1A1A1A] block">{user.phoneNumber || '+91-XXXXXXXXXX'}</span>
          </div>

          <div className="p-3.5 bg-[#FAFAF9] border border-[#E5E5E5] rounded-xs space-y-1">
            <div className="flex items-center gap-1.5 text-xs text-[#737373]">
              <Building className="w-3.5 h-3.5 text-gbu-maroon" />
              <span className="font-semibold uppercase text-[10px]">Institution</span>
            </div>
            <span className="text-xs font-bold text-[#1A1A1A] block">Gautam Buddha University</span>
          </div>
        </div>

        <div className="p-3.5 bg-[#FDF2F2] border border-[#F5C6C6] rounded-xs text-xs text-[#737373]">
          <strong className="text-gbu-maroon font-semibold block mb-1">Notice on Profile Corrections:</strong>
          Official faculty details are synced directly with the academic registrar. To update your designation, phone number, or department, submit a Help & Support ticket.
        </div>
      </div>
    </div>
  );
};
