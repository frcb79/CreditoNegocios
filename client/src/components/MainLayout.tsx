import Sidebar from "@/components/Sidebar";

interface MainLayoutProps {
  children: React.ReactNode;
}

export default function MainLayout({ children }: MainLayoutProps) {
  return (
    <div className="cn-workspace min-h-screen flex bg-background max-w-full overflow-x-clip">
      <Sidebar />
      <div className="cn-workspace-content flex-1 flex flex-col min-w-0 max-w-full">
        {children}
      </div>
    </div>
  );
}
