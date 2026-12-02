import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

interface AuthSplitLayoutProps {
  children: ReactNode;
  maxWidthClass?: string;
}

export default function AuthSplitLayout({
  children,
  maxWidthClass = 'max-w-[440px]',
}: AuthSplitLayoutProps) {
  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-2 bg-[#fbfaf8]">
      {/* Left 50%: Brand Illustration */}
      <div className="bg-[#f2f1ed] border-b lg:border-b-0 lg:border-r border-[#e6e5e0] flex items-center justify-center p-8 sm:p-10 lg:p-16">
        <Link
          to="/"
          aria-label="Back to TJASF Home"
          className="flex flex-col items-center justify-center w-full max-w-[420px]"
        >
          <img
            src="/assets/images/tjasf_auth_illustration.png"
            alt="The Journal of Advanced Scientific Frontiers — TJASF"
            className="w-52 sm:w-64 lg:w-full max-w-[400px] h-auto object-contain select-none"
          />
        </Link>
      </div>

      {/* Right 50%: Form */}
      <div className="bg-[#fbfaf8] flex items-center justify-center px-6 py-10 sm:px-10 lg:px-16">
        <div className={`w-full ${maxWidthClass}`}>{children}</div>
      </div>
    </div>
  );
}
